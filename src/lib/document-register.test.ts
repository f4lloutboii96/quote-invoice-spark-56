import { describe, expect, test } from "vitest";
import { filterAndSortDocuments, mapRegisterRow, type RegisterRow, type RegisterSource } from "./document-register";
import { createDocumentsWorkbook } from "./document-register-export";

const source: RegisterSource = { id: "invoice", number: "INV10001", issue_date: "2026-10-01", subtotal: 100, discount_total: 10, vat_total: 18, total: 108, status: "sent", due_date: "2026-10-15", customer: { name: "Customer", company: "Company" }, job: { number: "10000" } };
const rows: RegisterRow[] = [
  mapRegisterRow(source, "Invoice", "2026-11-13"),
  mapRegisterRow({ ...source, id: "quote", number: "PRO10001", issue_date: "2026-10-31" }, "Pro-forma"),
  mapRegisterRow({ ...source, id: "credit", number: "CR10001", issue_date: "2026-11-01", invoice: { job: { number: "10000" } } }, "Credit Note"),
];
const filters = { type: "all", start: "", end: "", search: "" };
describe("Documents register", () => {
  test("all document types are included by default", () => expect(filterAndSortDocuments(rows, filters, "date", "asc")).toHaveLength(3));
  test("type filter includes only invoices", () => expect(filterAndSortDocuments(rows, { ...filters, type: "Invoice" }, "date", "asc").map(row => row.id)).toEqual(["invoice"]));
  test("October calendar range includes both boundaries", () => expect(filterAndSortDocuments(rows, { ...filters, start: "2026-10-01", end: "2026-10-31" }, "date", "asc").map(row => row.id)).toEqual(["invoice", "quote"]));
  test("date and document type filters combine", () => expect(filterAndSortDocuments(rows, { ...filters, type: "Credit Note", end: "2026-10-31" }, "date", "asc")).toHaveLength(0));
  test("clearing dates restores all documents", () => expect(filterAndSortDocuments(rows, { ...filters, start: "", end: "" }, "date", "asc")).toHaveLength(3));
  test("search finds job and customer relationships", () => expect(filterAndSortDocuments(rows, { ...filters, search: "Company" }, "date", "asc")).toHaveLength(3));
  test("net value excludes VAT and includes existing discount", () => expect(rows[0].net).toBe(90));
  test("VAT and total retain stored values", () => { expect(rows[0].vat).toBe(18); expect(rows[0].total).toBe(108); });
  test("credit job resolves through original invoice", () => expect(rows[2].jobNumber).toBe("10000"));
  test("payment status uses existing overdue calculation only for invoices", () => { expect(rows[0].paymentStatus).toBe("overdue"); expect(rows[1].paymentStatus).toBe(""); expect(rows[2].paymentStatus).toBe(""); });
  test("numeric columns sort numerically", () => expect(filterAndSortDocuments([{ ...rows[0], total: 20 }, { ...rows[1], total: 9 }], filters, "total", "asc").map(row => row.total)).toEqual([9, 20]));
  test("Excel includes the entire filtered, sorted register with numeric and date cells", async () => {
    const filtered = filterAndSortDocuments(rows, { ...filters, end: "2026-10-31" }, "date", "desc");
    const workbook = await createDocumentsWorkbook(filtered, "GBP");
    const bytes = await workbook.xlsx.writeBuffer();
    const { default: ExcelJS } = await import("exceljs");
    const loaded = new ExcelJS.Workbook();
    await loaded.xlsx.load(bytes);
    const sheet = loaded.getWorksheet("Documents");
    expect(sheet?.rowCount).toBe(3);
    expect(sheet?.getCell("B2").value).toBe("PRO10001");
    expect(sheet?.getCell("B3").value).toBe("INV10001");
    expect(sheet?.getCell("F2").value).toBe(90);
    expect(sheet?.getCell("G2").value).toBe(18);
    expect(sheet?.getCell("H2").value).toBe(108);
    expect(sheet?.getCell("F2").numFmt).toContain("GBP");
    expect(sheet?.getCell("E2").value).toBeInstanceOf(Date);
    expect(sheet?.getCell("E2").numFmt).toBe("dd mmm yyyy");
  });
});