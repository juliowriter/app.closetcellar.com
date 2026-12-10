import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/db", () => ({ db: {} }));

import { checkEmail, checkSyntax, correctDomain, isDisposableDomain, isSuspiciousMx, isTypoDomain, normalizeDomain, suggestion } from "@/server/email-check";

const okMx = async () => [{ exchange: "mx.example.org", priority: 10 }];
const deliverable = async () => true;
const deps = { mx: okMx, rexset: deliverable, cache: false };

describe("typo domains (Tayon rules)", () => {
  it("maps common typos to the real provider", () => {
    expect(correctDomain("gmial.com")).toBe("gmail.com");
    expect(correctDomain("hotmial.com")).toBe("hotmail.com");
    expect(correctDomain("gmail.con")).toBe("gmail.com");
    expect(correctDomain("yahooo.com")).toBe("yahoo.com");
    expect(correctDomain(normalizeDomain("gmail,com"))).toBe("gmail.com");
    expect(correctDomain("hotmailcombr")).toBe("hotmail.com.br");
  });
  it("leaves real and protected look-alike domains alone", () => {
    for (const d of ["gmail.com", "ymail.com", "gmx.com", "yopmail.com", "closetcellar.com", "outlook.es"]) expect(isTypoDomain(d)).toBe(false);
  });
  it("suggests the corrected address", () => {
    expect(suggestion("ana@gmial.com")).toBe("ana@gmail.com");
    expect(suggestion("ana@gmail.com")).toBe("");
  });
});

describe("syntax", () => {
  it("accepts normal addresses", () => {
    for (const e of ["a@b.co", "first.last+tag@example.com", "x_y@sub.example.org"]) expect(checkSyntax(e)).toBe(true);
  });
  it("rejects bad ones", () => {
    for (const e of ["@b.co", "a@b", "a..b@c.com", "a b@c.com", "a@-b.com", "a@b.com.", "a@b.com-", "á@b.com", "a@b_c.com", `${"x".repeat(65)}@b.com`]) expect(checkSyntax(e)).toBe(false);
  });
});

describe("disposable and MX", () => {
  const list = new Set(["mailinator.com"]);
  it("matches the domain and its parents", () => {
    expect(isDisposableDomain("mailinator.com", list)).toBe(true);
    expect(isDisposableDomain("x.mailinator.com", list)).toBe(true);
    expect(isDisposableDomain("gmail.com", list)).toBe(false);
  });
  it("flags suspicious mail servers, never outlook/yahoo", () => {
    expect(isSuspiciousMx("mx.h-email.net")).toBe(true);
    expect(isSuspiciousMx("park-mx.above.com")).toBe(true);
    expect(isSuspiciousMx("example-com.mail.protection.outlook.com")).toBe(false);
  });
});

describe("checkEmail", () => {
  it("passes a good address", async () => {
    expect(await checkEmail(" Ana@Example.org ", deps)).toEqual({ ok: true, email: "ana@example.org" });
  });
  it("rejects typo with a suggestion, before any network call", async () => {
    const mx = vi.fn(okMx);
    expect(await checkEmail("ana@gmial.com", { ...deps, mx })).toEqual({ ok: false, reason: "typo", suggestion: "ana@gmail.com" });
    expect(mx).not.toHaveBeenCalled();
  });
  it("rejects disposable (real list)", async () => {
    expect(await checkEmail("ana@mailinator.com", deps)).toMatchObject({ ok: false, reason: "disposable" });
  });
  it("rejects no MX, suspicious MX and undeliverable", async () => {
    expect(await checkEmail("ana@nomx.org", { ...deps, mx: async () => [] })).toMatchObject({ reason: "no_mx" });
    expect(await checkEmail("ana@nomx.org", { ...deps, mx: async () => { throw new Error("ENOTFOUND"); } })).toMatchObject({ reason: "no_mx" });
    expect(await checkEmail("ana@sq.org", { ...deps, mx: async () => [{ exchange: "mx.h-email.net", priority: 1 }] })).toMatchObject({ reason: "suspicious_mx" });
    expect(await checkEmail("ana@example.org", { ...deps, rexset: async () => false })).toMatchObject({ reason: "undeliverable" });
  });
  it("fails open when Rexset can't answer", async () => {
    expect(await checkEmail("ana@example.org", { ...deps, rexset: async () => null })).toMatchObject({ ok: true });
  });
});
