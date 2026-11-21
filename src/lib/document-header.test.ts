import { describe, expect, test } from "vitest";
import { formatPaymentTerms } from "./document-header";

describe("payment term normalization", () => {
  test("normalizes a configured 14 Days term without adding days twice", () => {
    expect(formatPaymentTerms("14 Days")).toBe("14 days");
    expect(formatPaymentTerms("14 Days days")).toBe("14 days");
    expect(formatPaymentTerms(14)).toBe("14 days");
  });
  test("omits unconfigured payment terms", () => {
    expect(formatPaymentTerms(null)).toBeNull();
    expect(formatPaymentTerms(" ")).toBeNull();
  });
});