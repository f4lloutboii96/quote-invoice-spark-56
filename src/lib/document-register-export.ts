import { REGISTER_COLUMNS, type RegisterRow } from "./document-register";

export async function createDocumentsWorkbook(rows: RegisterRow[], currency: string) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TradeLedger";
  const sheet = workbook.addWorksheet("Documents", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = REGISTER_COLUMNS.map(column => ({ header: column.label, key: column.key, width: column.width }));
  sheet.autoFilter = "A1:I1";
  const currencyFormat = `"${currency.replace(/[^A-Z]/g, "")}" #,##0.00;[Red]-"${currency.replace(/[^A-Z]/g, "")}" #,##0.00`;
  rows.forEach(row => {
    const date = new Date(`${row.date}T00:00:00Z`);
    sheet.addRow({ ...row, date: Number.isNaN(date.getTime()) ? null : date, paymentStatus: row.paymentStatus ? row.paymentStatus[0].toUpperCase() + row.paymentStatus.slice(1) : "—" });
  });
  ["net", "vat", "total"].forEach(key => { sheet.getColumn(key).numFmt = currencyFormat; });
  sheet.getColumn("date").numFmt = "dd mmm yyyy";
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).height = 24;
  sheet.eachRow(row => { row.alignment = { vertical: "middle" }; });
  return workbook;
}

export async function exportDocuments(rows: RegisterRow[], currency: string) {
  const workbook = await createDocumentsWorkbook(rows, currency);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([new Uint8Array(buffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `TradeLedger_Documents_${new Date().toISOString().slice(0, 10)}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}