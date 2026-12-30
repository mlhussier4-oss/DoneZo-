import { describe, expect, it } from "vitest";
import { applicationFeeCents, formatFeePercent } from "./fees";

describe("HomeHire card fee", () => {
  it("is the set percentage of the payment, to the cent (3% today; 10% checks the math)", () => {
    expect(applicationFeeCents(6500, 1000)).toBe(650);
    expect(applicationFeeCents(999, 1000)).toBe(100); // 99.9 rounds to 100
    expect(applicationFeeCents(1, 1000)).toBe(0);
    expect(applicationFeeCents(12345, 1000)).toBe(1235); // 1234.5 rounds up
  });
  it("is 3% at today's rate (owner decision 2026-12-29)", () => {
    expect(applicationFeeCents(10000, 300)).toBe(300);
    expect(applicationFeeCents(12000, 300)).toBe(360);
    expect(formatFeePercent(300)).toBe("3%");
  });
  it("rejects nonsense amounts", () => {
    expect(() => applicationFeeCents(0, 1000)).toThrow();
    expect(() => applicationFeeCents(100.5, 1000)).toThrow();
    expect(() => applicationFeeCents(100, -1)).toThrow();
  });
  it("formats the rate for people", () => {
    expect(formatFeePercent(1000)).toBe("10%");
    expect(formatFeePercent(875)).toBe("8.75%");
  });
});
