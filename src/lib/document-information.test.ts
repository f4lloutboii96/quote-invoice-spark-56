import { describe, expect, test, vi } from "vitest";
import type jsPDF from "jspdf";

const produced: jsPDF[] = [];
vi.mock("jspdf", async (load) => {
  const actual = await load<typeof import("jspdf")>();
  class CapturedPdf extends actual.default {
    constructor(...args: ConstructorParameters<typeof actual.default>) {
      super(...args);
      this.save = (() => { produced.push(this); return this; }) as never;
    }
  }
  return { ...actual, default: CapturedPdf };
});
import { customerFacingTerms, documentInformationFields } from "./document-information";
import { generateDocumentPdf } from "./pdf";

const information = { number: "INV-2026-0001", issue_date: "2026-11-23", job_number: "10000", created_by: "0001" };

describe("saved customer order references", () => {
  test("uses the reference recorded on the document, not a changed job", () => {
    const doc = { ...information, customer_order_number: "PO-ORIGINAL" };
    const job = { customer_order_number: "PO-ORIGINAL" };
    job.customer_order_number = "PO-UPDATED";
    expect(documentInformationFields(doc).find(f => f.label === "Customer Order No.")?.value).toBe("PO-ORIGINAL");
    expect(documentInformationFields({ ...information, customer_order_number: job.customer_order_number }).find(f => f.label === "Customer Order No.")?.value).toBe("PO-UPDATED");
  });
  test("omits an absent or cleared order reference", () => {
    for (const reference of [null, "", "   "]) {
      expect(documentInformationFields({ ...information, customer_order_number: reference }).some(f => f.label === "Customer Order No.")).toBe(false);
    }
  });
});

describe("customer-facing document content", () => {
  test("excludes legacy job notes without removing payment terms", () => {
    const doc = { kind: "Invoice", notes: "INTERNAL-DO-NOT-SEND", terms: "Agreed terms" };
    expect(customerFacingTerms(doc, null)).toBe("Agreed terms");
  });
  test("allows a separately recorded credit reason, never invoice notes", () => {
    expect(customerFacingTerms({ kind: "Credit", credit_reason: "Returned part" }, null)).toBe("Returned part");
    expect(customerFacingTerms({ kind: "Invoice", credit_reason: "INTERNAL-DO-NOT-SEND" }, null)).toBe("");
  });
  test.each(["Invoice", "Pro-forma Invoice", "Credit"] as const)("actual %s PDF excludes internal notes and includes the saved reference", async kind => {
    produced.length = 0;
    const doc = { ...information, kind, customer_order_number: "PO-2026-12345", notes: "INTERNAL-DO-NOT-SEND", line_items: [], subtotal: 0, discount_total: 0, vat_total: 0, total: 0 };
    {
      await generateDocumentPdf(doc, { business_name: "Test Business" }, { name: "Test Customer" });
      const pdf = produced.at(-1);
      if (!pdf) throw new Error("No PDF produced");
      const content = pdf.output();
      expect(content).toContain("PO-2026-12345");
      expect(content).not.toContain("INTERNAL-DO-NOT-SEND");
    }
  });
});