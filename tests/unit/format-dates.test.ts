import { describe, expect, it } from "vitest";
import { parseAmount, percentChange } from "@/lib/format";
import { fromDateKey, toDateKey } from "@/lib/dates";
import { between, normalizeTag } from "@/lib/utils";

describe("format & amount parsing", () => {
  it("parses VND formatted amounts", () => {
    expect(parseAmount("1.250.000", "VND")).toBe(1250000);
    expect(parseAmount("500,000", "VND")).toBe(500000);
    expect(parseAmount("", "VND")).toBeNull();
  });

  it("parses USD decimal amounts", () => {
    expect(parseAmount("1,250.75", "USD")).toBe(1250.75);
    expect(parseAmount("42.50", "USD")).toBe(42.5);
  });

  it("handles zero baseline in percentChange", () => {
    expect(percentChange(10, 0)).toBeNull();
    expect(percentChange(0, 0)).toBe(0);
    expect(percentChange(15, 10)).toBeCloseTo(0.5);
  });
});

describe("date keys & utilities", () => {
  it("roundtrips local calendar dates without timezone drift", () => {
    const d = fromDateKey("2026-12-22");
    expect(toDateKey(d)).toBe("2026-12-22");
  });

  it("computes fractional indices and normalizes tags", () => {
    expect(between(1000, 2000)).toBe(1500);
    expect(between(undefined, 1000)).toBe(0);
    expect(normalizeTag(" #Deep Work ")).toBe("deep-work");
  });
});
