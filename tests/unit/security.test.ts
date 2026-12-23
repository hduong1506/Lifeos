import { describe, expect, it } from "vitest";
import { evaluatePassword, meetsPolicy } from "@/lib/security/password";
import { isSameOrigin, safeRedirectPath } from "@/lib/security/origin";

describe("password policy", () => {
  it("rejects short or weak passwords", () => {
    expect(meetsPolicy("short1A")).toBe(false);
    expect(meetsPolicy("alllowercase123")).toBe(false);
    expect(meetsPolicy("ALLUPPERCASE123")).toBe(false);
    expect(meetsPolicy("NoDigitsHereAA")).toBe(false);
    expect(evaluatePassword("password123").score).toBeLessThanOrEqual(2);
  });

  it("accepts strong passwords meeting all requirements", () => {
    expect(meetsPolicy("LifeOS2026!Secure")).toBe(true);
    expect(evaluatePassword("LifeOS2026!Secure").score).toBe(4);
  });

  it("flags common passwords as score 0", () => {
    expect(evaluatePassword("password").score).toBe(0);
    expect(evaluatePassword("aaaaaaaaaa").score).toBe(0);
  });
});

describe("CSRF origin check", () => {
  it("allows matching host or siteUrl", () => {
    expect(isSameOrigin("https://lifeos.app", "lifeos.app")).toBe(true);
    expect(isSameOrigin("http://localhost:3000", "other:3000", "http://localhost:3000")).toBe(true);
  });

  it("rejects missing, malformed, or foreign origins", () => {
    expect(isSameOrigin(null, "lifeos.app")).toBe(false);
    expect(isSameOrigin("not-a-url", "lifeos.app")).toBe(false);
    expect(isSameOrigin("https://evil.example", "lifeos.app", "https://lifeos.app")).toBe(false);
  });
});

describe("safeRedirectPath", () => {
  it("keeps safe internal paths", () => {
    expect(safeRedirectPath("/tasks?filter=today")).toBe("/tasks?filter=today");
  });

  it("blocks open redirects", () => {
    expect(safeRedirectPath("https://evil.example")).toBe("/overview");
    expect(safeRedirectPath("//evil.example")).toBe("/overview");
    expect(safeRedirectPath("/\\evil.example")).toBe("/overview");
    expect(safeRedirectPath("/ok\r\nLocation: https://evil.example")).toBe("/overview");
  });
});
