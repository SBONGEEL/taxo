import { describe, expect, it } from "vitest";

import { roomyPadding } from "@/lib/map-room";

const map = (clientWidth: number, clientHeight: number) => ({ getContainer: () => ({ clientWidth, clientHeight }) });

describe("roomyPadding", () => {
  it("لا تأطيرَ لخريطةٍ بلا حجم", () => {
    expect(roomyPadding(null, 40)).toBeNull();
    expect(roomyPadding(map(0, 300), 40)).toBeNull();
    expect(roomyPadding(map(360, 0), 40)).toBeNull();
  });
  it("الهامشُ كما طُلب حين يسع", () => {
    expect(roomyPadding(map(360, 640), { top: 120, bottom: 376, left: 60, right: 60 })).toEqual({ top: 120, bottom: 376, left: 60, right: 60 });
  });
  it("هامشان بارتفاع الخريطة أو أكثر يتركان لها مكاناً — شرطُ العطل بعينه", () => {
    for (const [height, top, bottom] of [[500, 0, 500], [500, 120, 380], [500, 120, 900], [1, 120, 376]]) {
      const got = roomyPadding(map(360, height), { top, bottom, left: 180, right: 180 })!;
      expect(height - got.top - got.bottom).toBeGreaterThan(0);
      expect(360 - got.left - got.right).toBeGreaterThan(0);
    }
  });
  it("قيمةٌ ليست رقماً تُقرأ صفراً", () => {
    expect(roomyPadding(map(360, 640), { top: NaN, bottom: 40, left: 0, right: 0 })).toEqual({ top: 0, bottom: 40, left: 0, right: 0 });
  });
});
