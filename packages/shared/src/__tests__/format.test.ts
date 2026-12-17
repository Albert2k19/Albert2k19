import { describe, expect, it } from "vitest";
import { dayLongLabel, formatRupiah, formatRupiahShort, jakartaDateKey, weekKeys } from "../format";

describe("format", () => {
  it("formats rupiah with dot separators", () => {
    expect(formatRupiah(129000)).toBe("Rp129.000");
    expect(formatRupiah(99000)).toBe("Rp99.000");
    expect(formatRupiah(0)).toBe("Rp0");
    expect(formatRupiah(-3100000)).toBe("-Rp3.100.000");
    expect(formatRupiah(105907038)).toBe("Rp105.907.038");
  });

  it("formats short rupiah", () => {
    expect(formatRupiahShort(129000)).toBe("Rp129 rb");
    expect(formatRupiahShort(1500000)).toBe("Rp1,5 jt");
    expect(formatRupiahShort(2000000)).toBe("Rp2 jt");
  });

  it("uses WIB for date keys", () => {
    // 17:30 UTC = 00:30 WIB next day
    expect(jakartaDateKey(new Date("2026-09-27T17:30:00Z"))).toBe("2026-09-28");
    expect(jakartaDateKey(new Date("2026-09-27T16:59:00Z"))).toBe("2026-09-27");
  });

  it("builds a Monday-first week", () => {
    const keys = weekKeys(new Date("2026-10-01T05:00:00Z")); // Kamis
    expect(keys[0]).toBe("2026-09-28");
    expect(keys[6]).toBe("2026-10-04");
    expect(dayLongLabel("2026-09-28")).toBe("Senin, 28 Sep");
  });
});
