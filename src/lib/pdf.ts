import jsPDF from "jspdf";
import { formatDate, formatMoney } from "./format";
import type { LineItem } from "./calc";
import { lineTotals } from "./calc";

interface Profile {
  business_name?: string | null;
  contact_name?: string | null;
  email?: string | null;
  address?: string | null;
  phone?: string | null;
  website?: string | null;
  vat_number?: string | null;
  vat_registered?: boolean;
  currency?: string | null;
  logo_url?: string | null;
}

interface Customer {
  name?: string | null;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
}

interface DocData {
  kind: "Quote" | "Invoice";
  number: string;
  issue_date: string;
  end_date?: string | null;
  end_label?: string;
  line_items: LineItem[];
  subtotal: number;
  discount_total: number;
  vat_total: number;
  total: number;
  notes?: string | null;
  terms?: string | null;
  status?: string;
}

async function loadImageDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onloadend = () => resolve(r.result as string);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch { return null; }
}

export async function generateDocumentPdf(doc: DocData, profile: Profile, customer: Customer | null) {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const currency = profile.currency ?? "GBP";
  const pageW = pdf.internal.pageSize.getWidth();
  const margin = 15;
  let y = margin;

  // Logo
  if (profile.logo_url) {
    const data = await loadImageDataUrl(profile.logo_url);
    if (data) {
      try { pdf.addImage(data, "PNG", margin, y, 30, 30, undefined, "FAST"); } catch {}
    }
  }

  // Business info (right)
  pdf.setFontSize(20).setFont("helvetica", "bold");
  pdf.text(doc.kind.toUpperCase(), pageW - margin, y + 6, { align: "right" });
  pdf.setFontSize(10).setFont("helvetica", "normal");
  pdf.text(`# ${doc.number}`, pageW - margin, y + 12, { align: "right" });
  pdf.text(`Date: ${formatDate(doc.issue_date)}`, pageW - margin, y + 18, { align: "right" });
  if (doc.end_date) pdf.text(`${doc.end_label ?? "Due"}: ${formatDate(doc.end_date)}`, pageW - margin, y + 24, { align: "right" });

  y += 36;

  // From / To
  pdf.setFont("helvetica", "bold").setFontSize(9).text("FROM", margin, y);
  pdf.setFont("helvetica", "bold").setFontSize(9).text("BILL TO", pageW / 2 + 5, y);
  pdf.setFont("helvetica", "normal").setFontSize(10);
  const fromLines = [
    profile.business_name || "Your Business",
    profile.contact_name,
    profile.address,
    profile.phone,
    profile.email,
    profile.website,
    profile.vat_registered && profile.vat_number ? `VAT: ${profile.vat_number}` : null,
  ].filter(Boolean) as string[];
  const toLines = customer ? [
    customer.company || customer.name,
    customer.company ? customer.name : null,
    customer.address,
    customer.phone,
    customer.email,
  ].filter(Boolean) as string[] : ["—"];
  fromLines.forEach((t, i) => pdf.text(String(t), margin, y + 5 + i * 5));
  toLines.forEach((t, i) => pdf.text(String(t), pageW / 2 + 5, y + 5 + i * 5));
  y += 5 + Math.max(fromLines.length, toLines.length) * 5 + 8;

  // Items table
  const cols = { desc: margin, qty: 105, price: 125, disc: 150, total: pageW - margin };
  pdf.setDrawColor(0).setLineWidth(0.2).line(margin, y, pageW - margin, y);
  y += 5;
  pdf.setFont("helvetica", "bold").setFontSize(9);
  pdf.text("Description", cols.desc, y);
  pdf.text("Qty", cols.qty, y, { align: "right" });
  pdf.text("Unit", cols.price, y, { align: "right" });
  pdf.text("Disc", cols.disc, y, { align: "right" });
  pdf.text("Total", cols.total, y, { align: "right" });
  y += 3;
  pdf.line(margin, y, pageW - margin, y);
  y += 5;
  pdf.setFont("helvetica", "normal").setFontSize(10);

  for (const l of doc.line_items) {
    if (y > 260) { pdf.addPage(); y = margin; }
    const t = lineTotals(l);
    const descLines = pdf.splitTextToSize(l.description || "—", 85);
    pdf.text(descLines, cols.desc, y);
    pdf.text(String(l.quantity), cols.qty, y, { align: "right" });
    pdf.text(formatMoney(l.unit_price, currency), cols.price, y, { align: "right" });
    pdf.text(l.discount ? `${l.discount}%` : "—", cols.disc, y, { align: "right" });
    pdf.text(formatMoney(t.total, currency), cols.total, y, { align: "right" });
    y += Math.max(descLines.length * 5, 6) + 2;
  }

  y += 4;
  pdf.line(pageW / 2, y, pageW - margin, y);
  y += 6;
  const labelX = pageW - margin - 45;
  const valX = pageW - margin;
  pdf.setFont("helvetica", "normal");
  pdf.text("Subtotal", labelX, y); pdf.text(formatMoney(doc.subtotal, currency), valX, y, { align: "right" }); y += 5;
  if (doc.discount_total > 0) {
    pdf.text("Discount", labelX, y); pdf.text(`-${formatMoney(doc.discount_total, currency)}`, valX, y, { align: "right" }); y += 5;
  }
  pdf.text("VAT", labelX, y); pdf.text(formatMoney(doc.vat_total, currency), valX, y, { align: "right" }); y += 5;
  pdf.setFont("helvetica", "bold").setFontSize(12);
  pdf.text("Total", labelX, y + 2); pdf.text(formatMoney(doc.total, currency), valX, y + 2, { align: "right" });
  y += 12;

  pdf.setFont("helvetica", "normal").setFontSize(9);
  if (doc.notes) {
    pdf.setFont("helvetica", "bold").text("Notes", margin, y); y += 4;
    pdf.setFont("helvetica", "normal");
    const notes = pdf.splitTextToSize(doc.notes, pageW - margin * 2);
    pdf.text(notes, margin, y); y += notes.length * 4 + 4;
  }
  if (doc.terms) {
    pdf.setFont("helvetica", "bold").text("Terms & Conditions", margin, y); y += 4;
    pdf.setFont("helvetica", "normal");
    const terms = pdf.splitTextToSize(doc.terms, pageW - margin * 2);
    pdf.text(terms, margin, y);
  }

  pdf.save(`${doc.kind}-${doc.number}.pdf`);
}
