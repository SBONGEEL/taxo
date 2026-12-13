"""كباتنُ اختبار الحِمل خارجَ «متّصل» ببابِ التطبيق نفسِه (`POST /drivers/me/offline`) — حساباتُ التجربة وحدَها، ولا يُطبع رمز.

**لماذا**: إن وقف المولّدُ فجأةً (وقفٌ تلقائيّ، أو نفادُ ذاكرةٍ أو انقطاع) بقي كباتنُه «متّصلين» في القاعدة (قِيس ١٣/١٢: ٣ ثمّ ١٢ ثمّ ٧٥).
"""
import json
import sys

import httpx

rows = json.load(open(sys.argv[1], encoding="utf-8"))
api = sys.argv[2] if len(sys.argv) > 2 else "https://api.tajora.ly/api/v1"
codes: dict[int, int] = {}
with httpx.Client(base_url=api, timeout=30) as client:
    for row in rows:
        if row["role"] != "driver":
            continue
        try:
            status = client.post("/drivers/me/offline", headers={"Authorization": f"Bearer {row['access']}"}).status_code
        except httpx.HTTPError:
            status = 0
        codes[status] = codes.get(status, 0) + 1
print("offline calls:", codes)
