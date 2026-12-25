// رئيسيّةُ الزبون وصفحةُ المتجر بأسلوب «إكس» (من عائلة ٢٥/١٢، وبإصلاحات المالك في الأمر الخامس). البياناتُ والأسعارُ هنا وحدَها: ما يظهر في شاشةٍ هو نفسُه في الأخرى.
var TM = (function () {
  var B = {/*BLOBS*/};
  function I(n) { return B[n] || 'a/' + n + '.webp'; }
  var SEC = [['all', 'الكل', ''], ['eat', 'TaxoEat', 'burger'], ['grocery', 'بقالة', 'basket'], ['cafe', 'قهوة', 'cup'], ['bakery', 'مخابز', 'loaf'], ['sweets', 'حلويات', 'cake'], ['produce', 'خضار', 'apple'], ['other', 'متاجر', 'shop']];
  // المتجر: الاسم، القسم، صورتُه (فارغةٌ = بلا صورة)، دقائقُ الوصول، رسمُ التوصيل، القائمة [القسم، [الصنف، السعر، الصورة، نفد؟]…]
  var ST = [
    { n: 'مطعم الديوان', s: 'eat', p: 'd-shawarma', m: 25, f: 1, menu: [
      ['الأكثر طلباً', [['شاورما عربي', 3.5, 'd-shawarma'], ['برغر لحم بالجبنة', 2.75, 'd-burger'], ['مشاوي مشكّلة', 5.25, 'd-grill'], ['منسف باللحم البلدي', 6.5, 'd-mansaf', 1]]],
      ['مقبلات', [['حمّص بالزيت البلدي', 1.25, 'd-hummus'], ['فلافل بالطحينية', 1, 'd-falafel'], ['فتّوش', 1.75, 'd-fattoush'], ['بطاطا مقلية بالبهارات', 1, '']]],
      ['مشروبات', [['عصير برتقال طازج', 1.5, 'd-juice'], ['قهوة لاتيه', 1.75, 'd-coffee']]]] },
    { n: 'مخبز الصباح للمعجنات والمناقيش الطازجة', s: 'bakery', p: 'd-manakish', m: 20, f: 0.75, menu: [
      ['من الفرن الآن', [['مناقيش زعتر', 1.25, 'd-manakish'], ['كرواسون بالزبدة', 1, 'd-croissant'], ['خبز بلدي', 0.5, '']]],
      ['مع الفطور', [['قهوة لاتيه', 1.75, 'd-coffee'], ['حمّص بالزيت البلدي', 1.25, 'd-hummus']]]] },
    { n: 'بقالة الحيّ', s: 'grocery', p: '', m: 15, f: 0.5, menu: [
      ['حاجات البيت', [['سلّة الفطور', 4.75, 'd-grocery'], ['حليب طازج', 1.1, ''], ['بيض بلدي 12 حبّة', 2.2, '']]],
      ['طازج اليوم', [['فواكه مشكّلة', 3, 'd-fruit'], ['خضار مشكّلة', 2.5, 'd-veg']]]] },
    { n: 'حلويات الياسمين', s: 'sweets', p: 'd-knafeh', m: 30, f: 1, menu: [
      ['الأكثر طلباً', [['كنافة ناعمة', 2.25, 'd-knafeh'], ['بقلاوة بالفستق', 3.75, 'd-baklava']]],
      ['مشروبات', [['قهوة لاتيه', 1.75, 'd-coffee'], ['عصير برتقال طازج', 1.5, 'd-juice']]]] },
    { n: 'مطعم الدار للمأكولات الشعبية الأردنية', s: 'eat', p: '', m: 35, f: 1.25, menu: [
      ['أطباق اليوم', [['منسف باللحم البلدي', 6.5, 'd-mansaf'], ['مقلوبة بالدجاج', 4.5, ''], ['فتّوش', 1.75, 'd-fattoush']]],
      ['مقبلات', [['حمّص بالزيت البلدي', 1.25, 'd-hummus'], ['فلافل بالطحينية', 1, 'd-falafel']]]] },
    { n: 'قهوة الزاوية', s: 'cafe', p: 'd-coffee', m: 15, f: 0.75, menu: [
      ['قهوة', [['قهوة لاتيه', 1.75, 'd-coffee'], ['قهوة عربية', 1.25, '']]],
      ['مع القهوة', [['كرواسون بالزبدة', 1, 'd-croissant'], ['بقلاوة بالفستق', 3.75, 'd-baklava']]]] },
    { n: 'مشاوي البستان', s: 'eat', p: 'd-grill', m: 35, f: 1, menu: [
      ['من الفحم', [['مشاوي مشكّلة', 5.25, 'd-grill'], ['شاورما عربي', 3.5, 'd-shawarma']]],
      ['مقبلات', [['حمّص بالزيت البلدي', 1.25, 'd-hummus'], ['فتّوش', 1.75, 'd-fattoush']]]] },
    { n: 'خضار الربيع', s: 'produce', p: 'd-veg', m: 25, f: 0.75, menu: [
      ['طازج اليوم', [['خضار مشكّلة', 2.5, 'd-veg'], ['فواكه مشكّلة', 3, 'd-fruit'], ['ليمون بلدي', 0.9, '']]]] },
    { n: 'مكتبة الهدايا', s: 'other', p: '', m: 30, f: 1, shut: 'يفتح 10:00', menu: [['هدايا', [['دفتر ملاحظات', 1.5, ''], ['علبة ألوان', 2.75, '']]]] }
  ];
  // طلباتٌ معتادة (المتجر، القسم، الصنف) — والسعرُ من القائمة نفسِها
  var USUAL = [[0, 0, 0], [5, 0, 0], [1, 0, 0]], FEAT = [[6, 0, 0], [3, 0, 0], [0, 0, 0], [1, 0, 0]];
  // بُعدُ المتجر بالكيلومتر، ومدّةُ الوصول مدىً واحدٌ يُقرأ في كلِّ الشاشات (عند الخادم: eta_min وeta_max)
  [1.1, 1.4, 0.6, 3.2, 4.1, 0.9, 3.8, 2.4, 1.9].forEach(function (k, i) { ST[i].k = k; });
  function eta(s) { return '<bdi class="n" dir="ltr">' + s.m + '–' + (s.m + 10) + '</bdi>'; }
  var REQ = { '0-0-0': 1 }; // صنفٌ له مجموعةُ خياراتٍ إلزاميّة
  var L = {
    rides: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 15V8a3 3 0 0 1 6 0v8a3 3 0 0 0 6 0V9', wallet: 'M4 7a2 2 0 0 1 2-2h11a1 1 0 0 1 1 1v2M4 7v10a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H6a2 2 0 0 1-2-1zM16 13.5h.01',
    home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1v-8z', offers: 'M4 4h7l9 9-7 7-9-9V4zM8.5 8.5h.01', account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20a8 8 0 0 1 16 0',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', arrow: 'M19 12H5M11 6l-6 6 6 6', back: 'M9 5l7 7-7 7', next: 'M15 5l-7 7 7 7', bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16zM10 20a2 2 0 0 0 4 0', swap: 'M7 7h11l-3-3M17 17H6l3 3',
    sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8', moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z', plus: 'M12 5v14M5 12h14', place: 'M5 10.5l7-6 7 6V19a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8.500zM10 20v-5h4v5', bag: 'M6 8h12l1 12H5L6 8zM9 10V7a3 3 0 0 1 6 0v3', shop: 'M4 10l1.500-5h13L20 10M5 10v10h14V10M4 10h16M10 20v-5h4v5'
  };
  function ic(n, s, f) { return '<svg class="ic" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="' + (f ? 'currentColor' : 'none') + '" stroke="' + (f ? 'none' : 'currentColor') + '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' + L[n] + '"/></svg>'; }
  function m2(x) { return x.toFixed(2); }
  function money(x) { return '<span class="mo"><b class="n">' + m2(x) + '</b> د.أ</span>'; }
  function img(n, c) { return '<img class="' + (c || '') + '" src="' + I(n) + '" alt="">'; }
  // علامةُ X: شريطا الشعار نفساهما (rotate ±40) — و«زائد» هو العلامةُ مدارة
  function xm(s, c) { return '<svg class="xm ' + (c || '') + '" width="' + s + '" height="' + s + '" viewBox="0 0 20 20"><rect class="a" x="7.8" y="-.3" width="4.4" height="20.6" rx="2.2"/><rect class="b" x="7.8" y="-.3" width="4.4" height="20.6" rx="2.2"/></svg>'; }
  function logo() { return '<div class="logo"><div class="lw"><span>TA</span><svg viewBox="0 0 20 18" width="21" height="19"><rect class="lb" x="7.6" y="-1.5" width="4.8" height="21" rx="2.4" transform="rotate(40 10 9)"/><rect class="lf" x="7.6" y="-1.5" width="4.8" height="21" rx="2.4" transform="rotate(-40 10 9)"/></svg><span>O</span></div><small>MARKET</small></div>'; }

  /* ——— الغرزة (النسخة ٣): كلُّ غرزةٍ علامةُ X بشريطَين ——— */
  var PAL = { w: ['#FFD2B8', '#FFFFFF'], k: ['#3A3D45', '#14161A'], l: ['#FFA877', '#FFC6A3'], o: ['#C93C0B', '#F05A28'], n: ['#38507F', '#1F3157'], t: ['#C9CFDA', '#D9DEE7'] };
  // خليّاتٌ {x,y,c} ⇒ رسم. waves: تُقسَم موجاتٍ قطريّةً لتُطرَّز غرزةً بعد غرزة
  function stitch(cells, w, h, waves, cls) {
    var g = {}, W = 0;
    cells.forEach(function (c) { var k = waves ? Math.floor((c.x + c.y) / 2) : 0; W = Math.max(W, k); (g[k] = g[k] || {}); var q = (g[k][c.c] = g[k][c.c] || ['', '']); q[0] += 'M' + (c.x + .24) + ' ' + (c.y + .24) + 'l.52 .52'; q[1] += 'M' + (c.x + .76) + ' ' + (c.y + .24) + 'l-.52 .52'; });
    var s = '';
    for (var k = 0; k <= W; k++) if (g[k]) { s += '<g' + (waves ? ' class="sw" style="animation-delay:' + (k * 34) + 'ms"' : '') + '>'; for (var c in g[k]) s += '<path d="' + g[k][c][0] + '" stroke="' + PAL[c][0] + '"/><path d="' + g[k][c][1] + '" stroke="' + PAL[c][1] + '"/>'; s += '</g>'; }
    return '<svg class="stx ' + (cls || '') + '" viewBox="0 0 ' + w + ' ' + h + '" fill="none" stroke-width=".34" stroke-linecap="round">' + s + '</svg>';
  }
  // **نقشةُ المتجر**: تُولَّد من رقمه — ثماني جهاتٍ متناظرة كنقوش التطريز، ولا يتشابه متجران
  function cellsOf(seed, pal, R) {
    var h = (seed * 2654435761 + 12345) >>> 0, out = [], put = {};
    function rnd() { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; }
    for (var i = 0; i < 9; i++) rnd();
    for (var a = 0; a <= R; a++) for (var b = 0; b <= a; b++) {
      var d = a + b; if (d > R) continue;
      var on = d === R || d === 0 || (d === R - 1 ? false : rnd() < .66), c = pal[d === R ? 0 : (d + Math.floor(rnd() * 2)) % pal.length];
      if (!on) continue;
      [[a, b], [b, a]].forEach(function (p) { [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (s) { var x = R + p[0] * s[0], y = R + p[1] * s[1], k = x + ',' + y; if (!put[k]) { put[k] = 1; out.push({ x: x, y: y, c: c }); } }); });
    }
    return out;
  }
  // وردةٌ مستديرةٌ حول الطبق — مفرشُه المطرَّز، من رقم المتجر أو القسم
  function rose(seed, pal) {
    var c = [], R = 9;
    for (var y = -R; y <= R; y++) for (var x = -R; x <= R; x++) {
      var a = Math.abs(x), b = Math.abs(y), hi = Math.max(a, b), lo = Math.min(a, b), d = Math.sqrt(a * a + b * b); if (d > 9.1 || d < 4.6) continue;
      var q = (hi * 7 + lo * 13 + seed * 5) % 11, ch = d > 8.1 ? ((hi + lo + seed) % 3 ? pal[0] : pal[1]) : d > 7.2 ? (lo % 2 === seed % 2 ? '' : pal[2]) : q < 7 ? pal[(hi + lo + seed) % 2 ? 0 : 1] : '';
      if (ch) c.push({ x: x + R, y: y + R, c: ch });
    }
    return stitch(c, 19, 19, 1, 'rose');
  }
  function emblem(i, pal, waves, cls) { return stitch(cellsOf(i + 3, pal, 6), 13, 13, waves, cls); }

  /* ——— قطعٌ مشتركة: من رئيسيّة الراكب بمقاساتها ——— */
  var BARS = [['rides', 'طلباتي'], ['wallet', 'المحفظة'], ['home', 'الرئيسية'], ['offers', 'عروضي'], ['account', 'حسابي']];
  function bar() { return '<nav class="bar"><div class="bs"><i></i><svg viewBox="0 0 120 63" width="120" height="63"><path d="M0 0C12 0 17 3 21 11 28 26 41 33 60 33S92 26 99 11C103 3 108 0 120 0V63H0Z"/></svg><i></i></div><div class="bt">' + BARS.map(function (b) { return b[0] === 'home' ? '<button class="on" data-a="top"><span class="orb">' + ic('home', 24, 1) + '</span>' + b[1] + '</button>' : '<button data-a="later" data-go="' + b[0] + '">' + ic(b[0], 23) + b[1] + '</button>'; }).join('') + '</div></nav>'; }
  function top() { return '<div class="sb"><b class="n">9:41</b><span class="bat"></span></div><div class="top">' + logo() + '<span class="f1"></span><button class="hib" data-a="theme" aria-label="المظهر"><span class="mn">' + ic('moon', 21) + '</span><span class="sn">' + ic('sun', 21) + '</span></button><button class="hib" data-a="later" data-go="notes" aria-label="الإشعارات">' + ic('bell', 21) + '<i class="dot"></i></button><button class="hib usr" data-a="later" data-go="account" aria-label="حسابي">س</button></div>'; }
  function search() { return '<label class="wb">' + ic('search', 22) + '<input type="text" placeholder="ماذا تطلب اليوم؟" enterkeyhint="search"><span class="go">' + ic('arrow', 22) + '</span></label>'; }
  function strip(sel) { return '<div class="secs"><div class="sr">' + SEC.map(function (s) { return '<button class="sv' + (s[0] === sel ? ' on' : '') + '" data-a="sec" data-k="' + s[0] + '"><span class="svi' + (s[2] ? '' : ' all') + '">' + (s[2] ? img('i-' + s[2]) : '<i></i><i></i><i></i><i></i>') + '</span><span class="svn' + (s[0] === 'eat' ? ' en' : '') + '">' + s[1] + '</span></button>'; }).join('') + '</div></div>'; }
  function mins(s) { return s.shut ? '<span class="tm shut">' + s.shut + '</span>' : '<span class="tm"><i></i>' + eta(s) + ' د</span>'; }
  function fee(s) { return '<span class="fe">التوصيل ' + money(s.f) + '</span>'; }
  function item(p) { return ST[p[0]].menu[p[1]][1][p[2]]; }
  function key(p) { return p.join('-'); }
  // زرُّ الإضافة: في ١ علامةُ X، وفي ٢ زائدٌ بحبر الراكب، وفي ٣ زائدٌ من خمس غرز
  function add(v, p, c) { var it = item(p); if (it[3]) return '<span class="out">نفد اليوم</span>'; return '<button class="ad ' + (c || '') + '" data-a="add" data-p="' + key(p) + '" aria-label="أضف ' + it[0] + '"><span class="pl">' + (v === '1' ? xm(20) : v === '2' ? ic('plus', 21) : stitch([[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]].map(function (c) { return { x: c[0], y: c[1], c: 'k' }; }), 3, 3, 0, 'pst')) + '</span><b class="n qt"></b></button>'; }
  function ribs() { return '<span class="rb ra"></span><span class="rb rz"></span>'; }
  function face(s, i, c) { return s.p ? img(s.p, c) : '<span class="nf ' + c + '">' + img('i-' + (SEC.filter(function (x) { return x[0] === s.s; })[0][2])) + '</span>'; }

  /* ——— بطاقاتُ المتاجر ——— */
  function card(v, i) {
    var s = ST[i], a = '<button class="st s' + v + (s.shut ? ' shutc' : '') + '" data-a="open" data-i="' + i + '">';
    if (v === '1') return a + '<span class="stage">' + ribs() + face(s, i, 'pt') + '</span><span class="tx"><b class="nm">' + s.n + '</b><span class="mt">' + mins(s) + '<span class="km"><b class="n">' + s.k.toFixed(1) + '</b> كم</span></span>' + fee(s) + '</span></button>';
    if (v === '2') return a + '<span class="ph">' + face(s, i, 'pt') + '</span><span class="tx"><b class="nm">' + s.n + '</b><span class="lane"><i class="pinh"></i><i class="dash"></i>' + (s.shut ? '' : '<img class="mc" src="' + I('car-top') + '" alt="" style="right:' + (8 + s.m * 1.9) + '%">') + '<i class="pins"></i></span></span><span class="rt">' + mins(s) + '<small>التوصيل <b class="n">' + m2(s.f) + '</b></small></span></button>';
    var col = i % 3; // قماشُ البطاقة: برتقاليّ، حبر، أبيض
    var pal = [['w', 'k', 'l'], ['o', 'w', 'l'], ['o', 'n', 'l']][col];
    return a + '<span class="cl c' + col + '">' + emblem(i, pal, 0, s.p ? 'emb' : 'emb big') + (s.p ? img(s.p, 'pt') : '') + '</span><span class="tx"><b class="nm">' + s.n + '</b><span class="mt">' + mins(s) + '<span class="fe">' + money(s.f) + '</span></span></span></button>';
  }
  function list(v, sec, q, o) { o = o || { by: 'k', open: 0 };
    var ix = ST.map(function (_, i) { return i; }).filter(function (i) { var s = ST[i]; if (sec !== 'all' && s.s !== sec) return false; if (!q) return true; return (s.n + ' ' + s.menu.map(function (g) { return g[1].map(function (x) { return x[0]; }).join(' '); }).join(' ')).indexOf(q) >= 0; });
    var t = sec === 'all' ? 'المتاجر القريبة' : SEC.filter(function (x) { return x[0] === sec; })[0][1];
    var h = '<div class="h2"><h2' + (sec === 'eat' ? ' class="en"' : '') + '>' + t + '</h2><span class="cnt n">' + ix.length + '</span></div>';
    if (v === '1' && ix.length > 6) h += '<div class="srt">' + [['k', 'الأقرب'], ['m', 'الأسرع']].map(function (x) { return '<button class="' + (o.by === x[0] ? 'on' : '') + '" data-a="by" data-k="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '<i></i><button class="' + (o.open ? 'on' : '') + '" data-a="openf"><u></u>المفتوح الآن</button></div>';
    if (v === '1') { if (o.open) ix = ix.filter(function (i) { return !ST[i].shut; }); ix.sort(function (a, b) { return (ST[a].shut ? 1 : 0) - (ST[b].shut ? 1 : 0) || ST[a][o.by] - ST[b][o.by] || ST[a].k - ST[b].k; }); }
    if (!ix.length) return h + '<div class="none">' + img('i-basket') + '<b>لا نتيجة لهذا الاسم</b><button data-a="clear">اعرض كلّ المتاجر</button></div>';
    return h + '<div class="ls l' + v + '">' + ix.map(function (i) { return card(v, i); }).join('') + '</div>';
  }
  function openN(sec) { return ST.filter(function (s) { return !s.shut && (sec === 'all' || s.s === sec); }).length; }
  function heroA(k) { var p = FEAT[k], s = ST[p[0]], it = item(p); return '<div class="htx"><h1 class="hnm">' + it[0] + '</h1><span class="heta"><i></i>' + s.n.split(' ').slice(0, 2).join(' ') + '، ' + eta(s) + ' د</span><button class="hsw ha" data-a="add" data-p="' + key(p) + '">' + xm(17) + '<span>' + (REQ[key(p)] ? 'اختر' : 'أضف') + ' ' + money(it[1]) + '</span></button></div><div class="xs">' + ribs() + img(it[2], 'pt') + '</div>'; }
  function heroC(sec) { var t = { all: 'كلّ المتاجر', eat: 'مطاعم', grocery: 'بقالة', cafe: 'قهوة', bakery: 'مخابز', sweets: 'حلويات', produce: 'خضار', other: 'متاجر' }[sec], n = openN(sec); return '<div class="htx"><h1 class="hnm">' + t + '</h1><span class="heta"><i></i>' + (n === 0 ? 'مغلقة الآن' : n === 1 ? 'واحد مفتوح الآن' : n === 2 ? 'اثنان مفتوحان' : n + ' مفتوحة الآن') + '</span><button class="hsw" data-a="later">' + ic('place', 16) + 'إلى المنزل</button></div><div class="rx">' + rose(SEC.map(function (x) { return x[0]; }).indexOf(sec), ['w', 'k', 'l']) + (sec === 'other' ? '<span class="nf pt">' + img('i-shop') + '</span>' : img({ all: 'd-mansaf', eat: 'd-burger', grocery: 'd-grocery', cafe: 'd-coffee', bakery: 'd-croissant', sweets: 'd-knafeh', produce: 'd-fruit' }[sec], 'pt')) + '</div>'; }
  function home(v) {
    var hero = v === '1' ? heroA(0) : v === '3' ? heroC('all') : '<div class="htx"><h1 class="hnm">إلى المنزل</h1><span class="heta"><i></i>أسرع متجر 15 د</span><button class="hsw" data-a="later">' + ic('swap', 15) + 'غيّر العنوان</button></div><div class="cr"><span class="beam"></span><span class="gs"></span>' + img('car34', 'car') + img('bag', 'bg b1') + img('bag', 'bg b2') + '</div>';
    var extra = '';
    if (v === '2') extra = '<div class="duo"><button class="big" data-a="open" data-i="0"><span class="bgx">' + img('d-burger', 'p1') + '</span><b class="en">TaxoEat</b><span class="mchip"><i></i>' + openN('eat') + ' مطاعم قريبة</span></button><div class="ul">' + USUAL.map(function (p) { var it = item(p); return '<button class="ur" data-a="add" data-p="' + key(p) + '" data-go="1">' + img(it[2]) + '<span class="f1 ut"><b>' + it[0] + '</b>' + money(it[1]) + '</span><span class="up">' + ic('plus', 15) + '</span></button>'; }).join('') + '</div></div>';
    if (v === '3') { var p = USUAL[0], u = item(p); extra = '<div class="again"><span class="agi">' + img(u[2]) + '</span><span class="f1 agt"><small>اطلب ثانيةً</small><b>' + u[0] + '</b></span><span class="agp">' + money(u[1]) + '</span>' + add('3', p) + '</div>'; }
    return '<section class="scr home"><header class="hd"><div class="hbg">' + (v === '3' ? '<span class="weave"></span>' : '') + '</div>' + top() + '<div class="hero">' + hero + '</div></header>' + search() + '<div class="sc"><div class="ext"><div>' + extra + '</div></div>' + strip('all') + '<div class="lst">' + list(v, 'all', '') + '</div></div>' + bar() + '</section>';
  }

  /* ——— صفحةُ المتجر ——— */
  function store(v, i) {
    var s = ST[i], back = '<button class="hib" data-a="back" aria-label="رجوع">' + ic('back', 22) + '</button>';
    var tabs = '<div class="tb">' + s.menu.map(function (g, k) { return '<button class="' + (k ? '' : 'on') + '" data-a="tab" data-k="' + k + '">' + g[0] + '</button>'; }).join('') + '</div>';
    var meta = '<span class="heta"><i></i>' + (s.shut || 'يصلك خلال ' + eta(s) + ' د') + '</span><span class="hsw">التوصيل ' + money(s.f) + '</span>';
    var pal = ['w', 'k', 'l'], art = v === '1' ? '<div class="xs">' + ribs() + face(s, i, 'pt') + '</div>' : v === '2' ? '<div class="sp">' + face(s, i, 'pt') + '</div>' : '<div class="rx">' + rose(i + 11, pal) + (s.p ? face(s, i, 'pt') : '<span class="nf pt em">' + emblem(i, ['o', 'n', 'l'], 1, '') + '</span>') + '</div>';
    var route = v === '2' ? '<div class="route"><span class="re">' + ic('shop', 17) + '</span><span class="rl"><i></i>' + img('sedan-side', 'rc') + '</span><span class="re">' + ic('place', 17) + '</span></div>' : '';
    var body = s.menu.map(function (g, k) {
      var cells = g[1].map(function (it, j) {
        var p = [i, k, j], pt = it[2] ? img(it[2], 'pt') : '<span class="nf pt">' + (v === '3' ? emblem(i * 31 + k * 7 + j, ['o', 'n', 'l'], 0, 'mini') : img('i-bag3')) + '</span>';
        return '<div class="it' + (it[3] ? ' sold' : '') + '"><span class="ip">' + (v === '1' ? ribs() : v === '3' ? emblem(i, ['t', 'l', 't'], 0, 'bk') : '') + pt + '</span><b class="in">' + it[0] + '</b><span class="pr">' + (REQ[key(p)] ? 'من ' : '') + money(it[1]) + '</span>' + add(v, p) + '</div>';
      }).join('');
      return '<div class="gr" data-g="' + k + '"><h3>' + g[0] + '</h3><div class="gi g' + v + '">' + cells + '</div></div>';
    }).join('');
    return '<header class="hd"><div class="hbg">' + (v === '3' ? '<span class="weave"></span>' : '') + '</div><div class="sb"><b class="n">9:41</b><span class="bat"></span></div><div class="top">' + back + '<span class="f1"></span><button class="hib" data-a="theme" aria-label="المظهر"><span class="mn">' + ic('moon', 21) + '</span><span class="sn">' + ic('sun', 21) + '</span></button></div><div class="hero"><div class="htx"><h1 class="hnm' + (s.n.length > 22 ? ' lg' : '') + '">' + s.n + '</h1>' + meta + '</div>' + art + '</div></header><div class="wb tbw">' + (route || tabs) + '</div>' + (v === '2' ? '<div class="tb2">' + tabs + '</div>' : '') + '<div class="sc">' + body + '</div>';
  }
  function cart(v) { return '<button class="cart" data-a="cart"><span class="ci">' + (v === '2' ? '<span class="road"></span>' + img('sedan-side', 'cc') + img('bag', 'cb') : v === '3' ? '<span class="thr"></span>' + img('i-bag3', 'cb3') : img('i-bag3', 'cb3')) + '<b class="n cn"></b></span><span class="ct"><b>السلة</b></span><span class="mo cs"></span><span class="go">' + ic('arrow', 22) + '</span></button><div class="toast"></div>'; }
  function html(v, at) { return home(v) + '<section class="scr store">' + store(v, at || 0) + '</section>' + cart(v); }

  function mount(r, v, at) {
    if (r.__m) return; r.__m = 1;
    var S = r.__S = { sec: 'all', q: '', st: at || 0, cart: {}, cs: null, f: 0, o: { by: 'k', open: 0 }, dn: 0, tt: 0 }, $ = function (q) { return r.querySelector(q); }, tt;
    function toast(t) { var e = $('.toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { e.classList.remove('on'); }, 1900); }
    function count() { var n = 0, s = 0; for (var k in S.cart) { n += S.cart[k]; s += S.cart[k] * item(k.split('-').map(Number))[1]; } return [n, s]; }
    function sync() {
      var c = count(), e = $('.cart'); e.classList.toggle('on', c[0] > 0); r.classList.toggle('hc', c[0] > 0);
      if (c[0]) { $('.cn').textContent = c[0]; $('.cs').innerHTML = '<b class="n">' + m2(c[1]) + '</b> د.أ'; e.style.setProperty('--k', Math.min(c[0], 6)); if ($('.thr')) $('.thr').innerHTML = stitch([].concat.apply([], Array.apply(null, Array(Math.min(c[0], 9))).map(function (_, u) { return cellsOf(3 + S.cs, ['o', 'w'], 2).map(function (z) { return { x: z.x + u * 6, y: z.y, c: z.c }; }); })), 54, 5, 0, ''); }
      [].forEach.call(r.querySelectorAll('.ad[data-p]'), function (b) { var q = S.cart[b.dataset.p] || 0; b.classList.toggle('has', q > 0); b.querySelector('.qt').textContent = q || ''; });
    }
    function fly(from, src) {
      if (!src || !from.getBoundingClientRect || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
      var a = from.getBoundingClientRect(), z = r.getBoundingClientRect(), t = $('.cart .ci').getBoundingClientRect(), k = z.width / r.offsetWidth || 1, e = document.createElement('img');
      e.src = src; e.className = 'fly'; r.appendChild(e);
      var x0 = (a.left - z.left) / k + a.width / k / 2 - 34, y0 = (a.top - z.top) / k + a.height / k / 2 - 34, x1 = (t.left - z.left) / k + t.width / k / 2 - 34, y1 = r.offsetHeight - (r.classList.contains('at') ? 48 : 134) - 34;
      e.animate([{ transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(1.15) rotate(0)', opacity: 1 }, { transform: 'translate(' + (x0 + x1) / 2 + 'px,' + (Math.min(y0, y1) - 70) + 'px) scale(.9) rotate(200deg)', opacity: 1, offset: .5 }, { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(.3) rotate(400deg)', opacity: .9 }], { duration: 620, easing: 'cubic-bezier(.3,.1,.3,1)' }).onfinish = function () { e.remove(); var c = $('.cart'); c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit'); };
    }
    function put(b) {
      var p = b.dataset.p, st = +p.split('-')[0];
      if (REQ[p]) { r.__go('item'); return; }
      if (S.cs !== null && S.cs !== st && count()[0]) { r.__ask(st, function () { S.cart = {}; S.cs = null; put(b); }); return; }
      S.cs = st; S.cart[p] = (S.cart[p] || 0) + 1;
      b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin');
      var it = item(p.split('-').map(Number)), im = (b.closest('.it,.again,.hero,.ur') || b).querySelector('.ip .pt,.agi img,.xs .pt,img'); sync(); fly(im || b, it[2] ? I(it[2]) : I('i-bag3'));
    }
    function draw() { $('.lst').innerHTML = list(v, S.sec, S.q, S.o); }
    function hero(h) { var e = $('.home .hero'); e.classList.add('sw0', 'hold'); setTimeout(function () { e.innerHTML = h; e.classList.remove('sw0'); }, v === '1' ? 260 : 120); setTimeout(function () { e.classList.remove('hold'); }, 900); }
    function go(i) { S.st = i; $('.store').innerHTML = store(v, i); bind(); sync(); r.classList.add('at'); }
    function bind() { var sc = $('.store .sc'); if (!sc) return; sc.addEventListener('scroll', function () { r.classList.toggle('sm2', sc.scrollTop > 36); var gs = sc.querySelectorAll('.gr'), k = 0; [].forEach.call(gs, function (g, j) { if (g.offsetTop - sc.scrollTop < 90) k = j; }); if (sc.scrollTop + sc.clientHeight > sc.scrollHeight - 4) k = gs.length - 1; if (S.lock) return; [].forEach.call(r.querySelectorAll('.store .tb button'), function (b, j) { b.classList.toggle('on', j === k); }); }); }
    r.addEventListener('pointerdown', function () { S.dn = 1; S.tt = Date.now(); }, true); ['pointerup', 'pointercancel'].forEach(function (e) { window.addEventListener(e, function () { S.dn = 0; S.tt = Date.now(); }, true); });
    r.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-a]'); if (!b || !r.contains(b)) return; var a = b.dataset.a;
      if (a === 'theme') { var d = r.classList.contains('dark'); r.classList.toggle('dark', !d); r.classList.toggle('light', d); }
      else if (a === 'sec') { S.sec = b.dataset.k; S.q = ''; $('.home input').value = ''; [].forEach.call(r.querySelectorAll('.sv'), function (x) { x.classList.toggle('on', x === b); }); b.parentNode.scrollTo({ left: b.offsetLeft - b.parentNode.clientWidth / 2 + 31, behavior: 'smooth' }); draw(); if (v === '3') hero(heroC(S.sec)); var l = $('.lst'); l.classList.remove('in'); void l.offsetWidth; l.classList.add('in'); }
      else if (a === 'by') { S.o.by = b.dataset.k; draw(); }
      else if (a === 'openf') { S.o.open = S.o.open ? 0 : 1; draw(); }
      else if (a === 'open') { if (ST[+b.dataset.i].shut) r.__go('closed'); else { r.classList.remove('inp'); go(+b.dataset.i); } }
      else if (a === 'back') { r.classList.remove('at'); r.classList.remove('sm2'); }
      else if (a === 'add') put(b);
      else if (a === 'tab') { var g = r.querySelectorAll('.store .gr')[+b.dataset.k]; S.lock = 1; clearTimeout(S.lt); S.lt = setTimeout(function () { S.lock = 0; }, 700); [].forEach.call(r.querySelectorAll('.store .tb button'), function (x) { x.classList.toggle('on', x === b); }); $('.store .sc').scrollTo({ top: +b.dataset.k ? g.offsetTop - 12 : 0, behavior: 'smooth' }); }
      else if (a === 'top') $('.home .sc').scrollTo({ top: 0, behavior: 'smooth' });
      else if (a === 'clear') { S.q = ''; $('.home input').value = ''; S.sec = 'all'; [].forEach.call(r.querySelectorAll('.sv'), function (x, j) { x.classList.toggle('on', j === 0); }); draw(); }
      else if (a === 'cart') r.__go('cart');
      else r.__go(b.dataset.go || 'home');
    });
    $('.home input').addEventListener('input', function () { S.q = this.value.trim(); draw(); r.classList.add('sm'); });
    var hs = $('.home .sc'); hs.addEventListener('scroll', function () { var y = hs.scrollTop; if (y > 60) r.classList.add('sm'); else if (y < 4) r.classList.remove('sm'); });
    if (v === '1') setInterval(function () { if (r.classList.contains('at') || r.classList.contains('sm') || document.hidden || !r.offsetWidth || S.dn || Date.now() - S.tt < 10000 || r.classList.contains('asking') || r.classList.contains('inp')) return; S.f = (S.f + 1) % FEAT.length; hero(heroA(S.f)); }, 7000);
    r.__sync = sync; r.__open = go; bind(); sync(); if (at !== undefined) r.classList.add('at');
  }
  return { html: html, mount: mount, ST: ST, item: item, ic: ic, L: L, img: img, xm: xm, logo: logo, bar: bar, money: money, m2: m2, add: add, card: card, eta: eta };
})();
