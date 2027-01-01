import { describe, expect, it } from "vitest";

import { hasRoom } from "@/lib/map-room";

const map = (clientWidth: number, clientHeight: number) => ({ getContainer: () => ({ clientWidth, clientHeight }) });

describe("hasRoom", () => {
  it("لا تأطيرَ لخريطةٍ بلا حجم", () => {
    expect(hasRoom(null)).toBe(false);
    expect(hasRoom(map(0, 300))).toBe(false);
    expect(hasRoom(map(360, 0))).toBe(false);
    expect(hasRoom(map(360, 300))).toBe(true);
  });
});
