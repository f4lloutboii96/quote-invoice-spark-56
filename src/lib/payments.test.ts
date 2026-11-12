import { describe, expect, test } from "vitest";
import { invoiceStatus, outstandingAmount, paymentSummary, type PaymentInvoice } from "./payments";
const invoice: PaymentInvoice = { id: "one", status: "sent", total: 1000, issue_date: "2026-10-10", due_date: "2026-10-31", paid_date: null };
describe("payment tracking", () => {
  test("draft stays draft after due date", () => expect(invoiceStatus({ ...invoice, status: "draft" }, "2026-11-11")).toBe("draft"));
  test("sent remains sent on due date", () => expect(invoiceStatus(invoice, "2026-10-31")).toBe("sent"));
  test("unpaid becomes overdue after due date", () => expect(invoiceStatus(invoice, "2026-11-01")).toBe("overdue"));
  test("paid remains paid after due date", () => expect(invoiceStatus({ ...invoice, status: "paid" }, "2026-11-11")).toBe("paid"));
  test("overdue is calculated rather than permanent", () => expect(invoiceStatus({ ...invoice, status: "overdue" }, "2026-10-20")).toBe("sent"));
  test("unpaid October invoice is grey October value", () => expect(paymentSummary([invoice], [], "2026-11-11").months.find(m => m.key === "2026-10")?.unpaid).toBe(1000));
  test("October invoice paid November counted once on payment date", () => {
    const summary = paymentSummary([{ ...invoice, status: "paid", paid_date: "2026-11-11" }], [], "2026-11-11");
    expect(summary.months.find(m => m.key === "2026-11")?.paid).toBe(1000);
    expect(summary.months.find(m => m.key === "2026-10")?.paid).toBe(0);
    expect(summary.months.find(m => m.key === "2026-10")?.unpaid).toBe(0);
    expect(summary.outstanding).toBe(0);
    expect(summary.overdue).toBe(0);
  });
  test("credits reduce outstanding without becoming payments", () => {
    const summary = paymentSummary([invoice], [{ invoice_id: "one", total: 200, issue_date: "2026-11-01" }], "2026-11-11");
    expect(summary.outstanding).toBe(800);
    expect(summary.months.reduce((s,m) => s + m.unpaid, 0)).toBe(800);
    expect(summary.paidTotal).toBe(0);
  });
  test("paid revenue less credits preserves credit issue month", () => {
    const summary = paymentSummary([{ ...invoice, status: "paid", paid_date: "2026-10-15" }], [{ invoice_id: "one", total: 200, issue_date: "2026-11-01" }], "2026-11-11");
    expect(summary.months.find(m => m.key === "2026-10")?.paid).toBe(1000);
    expect(summary.months.find(m => m.key === "2026-11")?.paid).toBe(-200);
    expect(summary.months.reduce((s,m) => s + m.paid, 0)).toBe(800);
  });
  test("fully credited invoice has no outstanding", () => expect(outstandingAmount(invoice, 1000)).toBe(0));
  test("draft and cancelled invoices are excluded", () => {
    const summary = paymentSummary([{ ...invoice, status: "draft" }, { ...invoice, id: "two", status: "cancelled" }], [], "2026-11-11");
    expect(summary.outstanding).toBe(0);
    expect(summary.months.reduce((s,m) => s + m.paid + m.unpaid, 0)).toBe(0);
  });
});