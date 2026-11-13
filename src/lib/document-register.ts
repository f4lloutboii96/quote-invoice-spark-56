import { invoiceStatus } from "./payments";

export type DocumentType = "Invoice" | "Pro-forma" | "Credit Note";
export interface RegisterRow {
  id: string;
  jobNumber: string;
  number: string;
  type: DocumentType;
  customerName: string;
  date: string;
  net: number;
  vat: number;
  total: number;
  paymentStatus: string;
}
export type SortColumn = Exclude<keyof RegisterRow, "id">;
export interface RegisterFilters { type: string; start: string; end: string; search: string }
export const REGISTER_COLUMNS: { key: SortColumn; label: string; numeric?: boolean; width: number }[] = [
  { key: "jobNumber", label: "Job Number", width: 16 },
  { key: "number", label: "Document Number", width: 23 },
  { key: "type", label: "Document Type", width: 19 },
  { key: "customerName", label: "Customer Name", width: 32 },
  { key: "date", label: "Document Date", width: 20 },
  { key: "net", label: "Net Value", numeric: true, width: 19 },
  { key: "vat", label: "VAT", numeric: true, width: 19 },
  { key: "total", label: "Total Value", numeric: true, width: 19 },
  { key: "paymentStatus", label: "Payment Status", width: 19 },
];

interface RelatedCustomer { name: string | null; company: string | null }
interface RelatedJob { number: string | null }
export interface RegisterSource {
  id: string; number: string; issue_date: string; subtotal: number; discount_total: number; vat_total: number; total: number;
  status?: string; due_date?: string | null;
  customer?: RelatedCustomer | null;
  job?: RelatedJob | null;
  invoice?: { job: RelatedJob | null } | null;
}

export function mapRegisterRow(row: RegisterSource, type: DocumentType, today?: string): RegisterRow {
  return {
    id: row.id, number: row.number, type,
    jobNumber: (type === "Credit Note" ? row.invoice?.job?.number : row.job?.number) ?? "",
    customerName: row.customer?.company || row.customer?.name || "",
    date: row.issue_date,
    net: Math.round((Number(row.subtotal) - Number(row.discount_total)) * 100) / 100,
    vat: Number(row.vat_total), total: Number(row.total),
    paymentStatus: type === "Invoice" ? invoiceStatus({ status: row.status ?? "draft", due_date: row.due_date ?? null }, today) : "",
  };
}

export function filterAndSortDocuments(rows: RegisterRow[], filters: RegisterFilters, column: SortColumn, direction: "asc" | "desc") {
  const search = filters.search.trim().toLowerCase();
  return rows.filter(row =>
    (filters.type === "all" || row.type === filters.type) &&
    (!filters.start || row.date >= filters.start) &&
    (!filters.end || row.date <= filters.end) &&
    (!search || [row.number, row.jobNumber, row.customerName, row.type, row.paymentStatus].some(value => value.toLowerCase().includes(search)))
  ).sort((a, b) => {
    const left = a[column], right = b[column];
    const order = typeof left === "number" && typeof right === "number" ? left - right : String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: "base" });
    return (order || a.number.localeCompare(b.number, undefined, { numeric: true })) * (direction === "asc" ? 1 : -1);
  });
}