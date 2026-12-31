# أمرُ المالك ٣١/١٢/٢٠٢٦ (الثالث) — عرضا الدعوة في تطبيق الراكب

**بعد بند دوران الطلب، ولا يلغي الأوامرَ السارية.** النصُّ حرفاً:

أمر جديد: عرضان في تطبيق الراكب" in l:
        for s in texts(json.loads(l)):
            if "أمر جديد: عرضان في تطبيق الراكب" in s and "البند 3. أي إضافة" in s: found=s
i=found.index("أمر جديد: عرضان"); t=re.sub(r"</?pasted_content[^>]*>.*","",found[i:],flags=re.S).strip()
p=pathlib.Path.home()/"prj/TAXO-srv3/design/OWNER-2026-12-31-INVITE-OFFERS.md"; p.write_text("# أمرُ المالك ٣١/١٢/٢٠٢٦ (الثالث) — عرضا الدعوة في تطبيق الراكب\n\n**بعد بند دوران الطلب، ولا يلغي الأوامرَ السارية.** النصُّ حرفاً:\n\n"+t+"\n",encoding="utf-8"); print(len(t),t[-80:])
E
cat > C:/Users/loly3/AppData/Local/Temp/claude/s/419425791209/scratchpad/q22.sh <<'E'
python3 /mnt/c/Users/loly3/AppData/Local/Temp/claude/s/419425791209/scratchpad/ord33.py; cd ~/prj/TAXO-srv3/admin-panel; wc -l src/screens/Home.tsx; sed -n 1,420p src/screens/Home.tsx
E
MSYS_NO_PATHCONV=1 timeout 60 wsl.exe -d Ubuntu-24.04 bash /mnt/c/Users/loly3/AppData/Local/Temp/claude/s/419425791209/scratchpad/q22.sh </dev/null
