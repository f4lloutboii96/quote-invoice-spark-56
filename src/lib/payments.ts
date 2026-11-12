export interface PaymentInvoice {
  id: string;
  status: string;
  total: number;
  issue_date: string;
  due_date: string | null;
  paid_date?: string | null;
}
export interface PaymentCredit { invoice_id: string; total: number; issue_date: string }

export function todayDate() {
  return new Date().toISOString().slice(0, 10);
}

export function invoiceStatus(invoice: Pick<PaymentInvoice, "status" | "due_date">, today = todayDate()) {
  if (invoice.status !== "sent" && invoice.status !== "overdue") return invoice.status;
  return invoice.due_date && invoice.due_date < today ? "overdue" : "sent";
}

export function outstandingAmount(invoice: Pick<PaymentInvoice, "status" | "total">, credited = 0) {
  return ["sent", "overdue"].includes(invoice.status) ? Math.max(0, Number(invoice.total) - credited) : 0;
}

export function paymentSummary(invoices: PaymentInvoice[], credits: PaymentCredit[], today = todayDate()) {
  const [year, month] = today.split("-").map(Number);
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 6 + i, 1));
    return { key: d.toISOString().slice(0, 7), label: d.toLocaleDateString(undefined, { month: "short", timeZone: "UTC" }), paid: 0, unpaid: 0, credits: 0 };
  });
  const creditByInvoice: Record<string, number> = {};
  for (const credit of credits) creditByInvoice[credit.invoice_id] = (creditByInvoice[credit.invoice_id] ?? 0) + Number(credit.total);
  let outstanding = 0, overdue = 0, paidTotal = 0;
  for (const invoice of invoices) {
    const amount = outstandingAmount(invoice, creditByInvoice[invoice.id]);
    outstanding += amount;
    if (invoiceStatus(invoice, today) === "overdue") overdue += amount;
    if (invoice.status === "paid") paidTotal += Number(invoice.total);
    const key = (invoice.status === "paid" ? invoice.paid_date ?? invoice.issue_date : invoice.issue_date).slice(0, 7);
    const bucket = months.find((m) => m.key === key);
    if (!bucket) continue;
    if (invoice.status === "paid") bucket.paid += Number(invoice.total);
    else if (["sent", "overdue"].includes(invoice.status)) bucket.unpaid += Number(invoice.total);
  }
  // Credits remain recognised on their own issue date, once only, against
  // the corresponding invoice's current paid/unpaid revenue category.
  for (const credit of credits) {
    const bucket = months.find((m) => m.key === credit.issue_date.slice(0, 7));
    if (!bucket) continue;
    bucket.credits += Number(credit.total);
    const invoice = invoices.find((iv) => iv.id === credit.invoice_id);
    if (invoice?.status === "paid") bucket.paid -= Number(credit.total);
    else if (invoice && ["sent", "overdue"].includes(invoice.status)) bucket.unpaid -= Number(credit.total);
  }
  return { months, outstanding, overdue, paidTotal, creditedTotal: credits.reduce((s, c) => s + Number(c.total), 0) };
}