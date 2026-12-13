#!/usr/bin/env bash
# monitor_remote.sh <seconds> <interval> — يُشغَّل على الخادم عبر اتصال ssh واحد (`ssh … 'bash -s' < monitor_remote.sh`)
# ويطبع سطراً CSV كلَّ <interval> ثانية — **قراءةٌ وحدَها** (SPEC §٧٥): المعالجُ والذاكرةُ والقرصُ وحاوياتُ الخدمة واتصالاتُ القاعدة
# وطابورُ المهامّ وما عالجه Redis من بثّ الموقع (عددُ أوامر GEOADD منذ تشغيله) — **وسطرُ «STOP» حين يبلغ حدّاً من حدود المالك**
# (ذاكرةٌ حرّةٌ تحت ١٠٪، أو قرصٌ فوق ٩٥٪، أو القاعدةُ ترفض الاتصال).
set -u
DURATION="${1:-600}"
INTERVAL="${2:-10}"
END=$(( $(date +%s) + DURATION ))
read_cpu() { awk '/^cpu /{print $2+$3+$4+$5+$6+$7+$8, $5+$6}' /proc/stat; }
# **Redis الإنتاج بكلمة مرور** (`--requirepass`) — و`redis-cli` بلا مصادقةٍ يردّ `NOAUTH` **فتُقرأ أعمدتُه أصفاراً صامتة** (قِيس على
# مكدّس التطوير ٢٠٢٦-١٠-١٣). **فالكلمةُ من بيئة الحاوية نفسِها** (`REDISCLI_AUTH`) — لا تمرّ بهذا السكربت ولا بسجلّه
rcli() { docker exec taxo-redis sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli "$@"' _ "$@"; }
echo "ts,cpu_busy_pct,load1,mem_total_mb,mem_avail_mb,mem_avail_pct,disk_used_pct,backend_cpu,backend_mem_mb,worker_cpu,db_cpu,db_mem_mb,redis_cpu,pg_conns,pg_active,celery_queue,geoadd_calls,redis_ops_per_sec,redis_clients,refused,backend_fds,backend_procs,places_cpu,real_activity"
# **نشاطٌ حقيقيٌّ كلَّ دقيقة** (أمرُ المالك ٢٠٢٦-١٢-١٣: «قبل البدء وكلَّ دقيقة: لا رحلةَ حقيقيّةً نشطةً ولا طلبَ مستخدمٍ حقيقيّ — وإلا
# يقف الاختبارُ فوراً»): رحلاتُ راكبٍ أو كبتنٍ غيرِ موسومٍ في حالٍ حيّة، أو طُلبت في الدقيقتين الأخيرتين. **عددٌ لا هويّة**
REAL_SQL="SELECT count(*) FROM rides r JOIN users u ON u.id = r.rider_id LEFT JOIN drivers d ON d.id = r.driver_id LEFT JOIN users du ON du.id = d.user_id WHERE (NOT u.is_test OR (du.id IS NOT NULL AND NOT du.is_test)) AND (r.status::text IN ('requested','searching','accepted','arrived','in_progress','at_stop') OR r.created_at > now() - interval '2 minutes')"
MAXC=$(docker exec taxo-db psql -U taxo -d taxo -tAc "SHOW max_connections" 2>/dev/null | tr -dc '0-9')
REAL=0
HOT=0
TICK=0
read -r T0 I0 < <(read_cpu)
while [ "$(date +%s)" -lt "$END" ]; do
  sleep "$INTERVAL"
  TICK=$((TICK + 1))
  if [ $(( (TICK - 1) % (60 / INTERVAL > 0 ? 60 / INTERVAL : 1) )) -eq 0 ]; then
    REAL=$(docker exec taxo-db psql -U taxo -d taxo -tAc "$REAL_SQL" 2>/dev/null | tr -dc '0-9')
    REAL=${REAL:-x}
  fi
  read -r T1 I1 < <(read_cpu)
  CPU=$(awk -v t0="$T0" -v i0="$I0" -v t1="$T1" -v i1="$I1" 'BEGIN{dt=t1-t0; di=i1-i0; if(dt>0) printf "%.1f", 100*(dt-di)/dt; else print 0}')
  T0=$T1; I0=$I1
  LOAD=$(cut -d' ' -f1 /proc/loadavg)
  read -r MT MA < <(awk '/MemTotal/{t=$2} /MemAvailable/{a=$2} END{print int(t/1024), int(a/1024)}' /proc/meminfo)
  MAP=$(awk -v a="$MA" -v t="$MT" 'BEGIN{printf "%.1f", 100*a/t}')
  DISK=$(df --output=pcent / | tail -1 | tr -dc '0-9')
  STATS=$(docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}' taxo-backend taxo-worker taxo-db taxo-redis taxo-places-search 2>/dev/null)
  PC=$(echo "$STATS" | awk '$1=="taxo-places-search"{gsub("%","",$2); print $2}')
  BC=$(echo "$STATS" | awk '$1=="taxo-backend"{gsub("%","",$2); print $2}')
  BM=$(echo "$STATS" | awk '$1=="taxo-backend"{print $3}')
  WC=$(echo "$STATS" | awk '$1=="taxo-worker"{gsub("%","",$2); print $2}')
  DC=$(echo "$STATS" | awk '$1=="taxo-db"{gsub("%","",$2); print $2}')
  DM=$(echo "$STATS" | awk '$1=="taxo-db"{print $3}')
  RC=$(echo "$STATS" | awk '$1=="taxo-redis"{gsub("%","",$2); print $2}')
  PG=$(docker exec taxo-db psql -U taxo -d taxo -tAc "SELECT count(*), count(*) FILTER (WHERE state='active') FROM pg_stat_activity WHERE datname='taxo'" 2>/dev/null)
  REFUSED=0
  [ -z "$PG" ] && REFUSED=1
  PGC=$(echo "$PG" | cut -d'|' -f1); PGA=$(echo "$PG" | cut -d'|' -f2)
  QUEUE=$(rcli LLEN celery 2>/dev/null | tr -dc '0-9')
  GEO=$(rcli INFO commandstats 2>/dev/null | awk -F'[=,:]' '/^cmdstat_geoadd/{print $3}' | tr -dc '0-9')
  OPS=$(rcli INFO stats 2>/dev/null | awk -F: '/instantaneous_ops_per_sec/{print $2}' | tr -dc '0-9')
  CLI=$(rcli INFO clients 2>/dev/null | awk -F: '/^connected_clients/{print $2}' | tr -dc '0-9')
  # **ملفّاتُ الخلفية المفتوحة وعمليّاتُها** (§٧٥-هـ) — حدُّ كلِّ عمليّةٍ صار ٦٥٥٣٦، والعددُ يُقرأ مجموعاً
  FDS=$(docker exec taxo-backend sh -c 'n=0; for p in /proc/[0-9]*; do c=$(ls $p/fd 2>/dev/null | wc -l); n=$((n+c)); done; echo $n' 2>/dev/null | tr -dc '0-9')
  PROCS=$(docker exec taxo-backend sh -c 'grep -l "pytho[n]" /proc/[0-9]*/cmdline 2>/dev/null | wc -l' 2>/dev/null | tr -dc '0-9')  # عمليّاتُ بايثون: المشرفُ وعمّالُه — والنمطُ لا يطابق نفسَه
  echo "$(date -u +%H:%M:%S),$CPU,$LOAD,$MT,$MA,$MAP,$DISK,$BC,$BM,$WC,$DC,$DM,$RC,$PGC,$PGA,${QUEUE:-0},${GEO:-0},${OPS:-0},${CLI:-0},$REFUSED,${FDS:-0},${PROCS:-0},${PC:-0},$REAL"
  if awk -v p="$MAP" 'BEGIN{exit !(p < 10)}' || [ "${DISK:-0}" -ge 95 ] || [ "$REFUSED" = 1 ]; then
    echo "STOP,mem_avail_pct=$MAP,disk=$DISK,db_refused=$REFUSED"
  fi
  # **ونشاطٌ حقيقيّ** — أو تعذّرت قراءتُه (لا يُفترض الغياب)
  if [ "$REAL" != "0" ]; then
    echo "STOP,real_activity=$REAL"
  fi
  # **والمعالجُ قرب حدِّه ثلاثين ثانية** (ثلاثُ قراءاتٍ متتالية ≥ ٩٠٪)، **واتصالاتُ القاعدة ≥ ٩٠٪ من حدِّها**
  if awk -v c="$CPU" 'BEGIN{exit !(c >= 90)}'; then HOT=$((HOT + 1)); else HOT=0; fi
  if [ "$HOT" -ge 3 ]; then
    echo "STOP,cpu_busy_pct=$CPU,for=$((HOT * INTERVAL))s"
  fi
  if [ -n "$MAXC" ] && [ -n "$PGC" ] && [ $(( PGC * 100 )) -ge $(( MAXC * 90 )) ]; then
    echo "STOP,pg_conns=$PGC,max=$MAXC"
  fi
done
