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
  account_type?: string | null;
  payment_terms?: number | string | null;
  account_number?: string | null;
  id?: string | null;
}

interface DocData {
  kind: "Quote" | "Invoice" | "Pro-forma Invoice";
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
  quote_ref?: string | null;
  job_number?: string | null;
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
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 12;
  const contentW = pageW - margin * 2;
  const gap = 3;

  // Style helpers
  const setBorder = () => pdf.setDrawColor(20).setLineWidth(0.25);
  const setLightBorder = () => pdf.setDrawColor(150).setLineWidth(0.15);

  function ensureSpace(y: number, needed: number): number {
    if (y + needed > pageH - margin) {
      pdf.addPage();
      return margin;
    }
    return y;
  }

  function drawBox(x: number, y: number, w: number, h: number, title?: string) {
    setBorder();
    pdf.rect(x, y, w, h);
    if (title) {
      // Title bar
      pdf.setFillColor(240, 240, 240);
      pdf.rect(x, y, w, 5.5, "F");
      setBorder();
      pdf.line(x, y + 5.5, x + w, y + 5.5);
      pdf.setFont("helvetica", "bold").setFontSize(8).setTextColor(30);
      pdf.text(title.toUpperCase(), x + 2, y + 3.9);
    }
    pdf.setTextColor(20);
  }

  function boxTextLines(lines: (string | null | undefined)[], x: number, y: number, opts?: { bold?: boolean }) {
    const arr = lines.filter(Boolean) as string[];
    pdf.setFont("helvetica", opts?.bold ? "bold" : "normal").setFontSize(9);
    arr.forEach((t, i) => pdf.text(String(t), x, y + i * 4.2));
    return arr.length * 4.2;
  }

  let y = margin;

  // ======= HEADER ROW: Business (left) | Invoice meta (right) =======
  const headerH = 42;
  const leftW = contentW * 0.58 - gap / 2;
  const rightW = contentW * 0.42 - gap / 2;
  const leftX = margin;
  const rightX = margin + leftW + gap;

  drawBox(leftX, y, leftW, headerH);
  drawBox(rightX, y, rightW, headerH);

  // Business (left)
  let bx = leftX + 3;
  let by = y + 4;
  if (profile.logo_url) {
    const data = await loadImageDataUrl(profile.logo_url);
    if (data) {
      try {
        pdf.addImage(data, "PNG", bx, by, 18, 18, undefined, "FAST");
        bx += 22;
      } catch { /* ignore */ }
    }
  }
  pdf.setFont("helvetica", "bold").setFontSize(13).setTextColor(20);
  pdf.text(profile.business_name || "Your Business", bx, by + 4);
  pdf.setFont("helvetica", "normal").setFontSize(8.5);
  const bizLines = [
    profile.address,
    profile.phone ? `Tel: ${profile.phone}` : null,
    profile.email,
    profile.website,
  ].filter(Boolean) as string[];
  bizLines.forEach((t, i) => pdf.text(String(t), bx, by + 9 + i * 3.8));

  // Invoice heading (right)
  pdf.setFont("helvetica", "bold").setFontSize(22).setTextColor(20);
  pdf.text(doc.kind.toUpperCase(), rightX + rightW - 3, y + 9, { align: "right" });

  // Meta table inside right box
  const metaX = rightX + 3;
  const metaColW = rightW - 6;
  let my = y + 14;
  const metaRows: [string, string][] = [
    [`${doc.kind} No.`, doc.number || "—"],
    ["Date", formatDate(doc.issue_date)],
  ];
  if (doc.end_date) metaRows.push([doc.end_label || "Due", formatDate(doc.end_date)]);
  if (customer?.account_number) metaRows.push(["Account", customer.account_number]);
  else if (customer?.id) metaRows.push(["Account", customer.id.slice(0, 8).toUpperCase()]);

  pdf.setFontSize(8.5);
  metaRows.forEach(([k, v]) => {
    pdf.setFont("helvetica", "bold").setTextColor(80);
    pdf.text(k, metaX, my);
    pdf.setFont("helvetica", "normal").setTextColor(20);
    pdf.text(String(v), metaX + metaColW, my, { align: "right" });
    my += 4.6;
  });

  y += headerH + gap;

  // ======= CUSTOMER | INVOICE DETAILS =======
  const infoH = 38;
  drawBox(leftX, y, leftW, infoH, "Bill To");
  drawBox(rightX, y, rightW, infoH, doc.kind === "Invoice" ? "Invoice Details" : "Quote Details");

  // Customer content
  const cx = leftX + 3;
  const cy = y + 9;
  const custLines = customer
    ? [
        customer.company || customer.name,
        customer.company ? customer.name : null,
        customer.address,
        customer.phone ? `Tel: ${customer.phone}` : null,
        customer.email,
      ]
    : ["—"];
  pdf.setFont("helvetica", "bold").setFontSize(9.5).setTextColor(20);
  pdf.text(String(custLines[0] || "—"), cx, cy);
  pdf.setFont("helvetica", "normal").setFontSize(8.5);
  (custLines.slice(1).filter(Boolean) as string[]).forEach((t, i) =>
    pdf.text(String(t), cx, cy + 4 + i * 3.8),
  );
  // Account type / payment terms footer
  if (customer) {
    const acct = customer.account_type === "credit" ? "Trade Credit Account" : "Cash Account";
    const terms = customer.payment_terms != null ? `${customer.payment_terms} days` : "—";
    pdf.setFont("helvetica", "bold").setFontSize(8).setTextColor(80);
    pdf.text(`Account Type: `, cx, y + infoH - 8);
    pdf.setFont("helvetica", "normal").setTextColor(20);
    pdf.text(acct, cx + 22, y + infoH - 8);
    pdf.setFont("helvetica", "bold").setTextColor(80);
    pdf.text(`Payment Terms: `, cx, y + infoH - 4);
    pdf.setFont("helvetica", "normal").setTextColor(20);
    pdf.text(terms, cx + 24, y + infoH - 4);
  }

  // Invoice detail rows
  const ix = rightX + 3;
  const iRightX = rightX + rightW - 3;
  let iy = y + 9;
  const invRows: [string, string][] = [
    [`${doc.kind} Number`, doc.number || "—"],
    ["Job Number", doc.job_number || "—"],
    ["Quote Reference", doc.quote_ref || "—"],
    ["Purchase Order", "—"],
    ["VAT Number", profile.vat_registered && profile.vat_number ? profile.vat_number : "—"],
    ["Currency", currency],
  ];
  pdf.setFontSize(8.5);
  invRows.forEach(([k, v]) => {
    pdf.setFont("helvetica", "bold").setTextColor(80);
    pdf.text(k, ix, iy);
    pdf.setFont("helvetica", "normal").setTextColor(20);
    pdf.text(String(v), iRightX, iy, { align: "right" });
    iy += 4.2;
  });

  y += infoH + gap;

  // ======= LINE ITEMS =======
  // Column layout
  const cols = {
    desc: { x: margin, w: contentW * 0.48 },
    qty: { x: 0, w: contentW * 0.09 },
    unit: { x: 0, w: contentW * 0.15 },
    vat: { x: 0, w: contentW * 0.1 },
    total: { x: 0, w: contentW * 0.18 },
  };
  cols.qty.x = cols.desc.x + cols.desc.w;
  cols.unit.x = cols.qty.x + cols.qty.w;
  cols.vat.x = cols.unit.x + cols.unit.w;
  cols.total.x = cols.vat.x + cols.vat.w;

  const headerRowH = 7;
  const drawTableHeader = (yy: number) => {
    setBorder();
    pdf.setFillColor(230, 230, 230);
    pdf.rect(margin, yy, contentW, headerRowH, "FD");
    pdf.setFont("helvetica", "bold").setFontSize(8.5).setTextColor(20);
    pdf.text("Description", cols.desc.x + 2, yy + 4.6);
    pdf.text("Qty", cols.qty.x + cols.qty.w - 2, yy + 4.6, { align: "right" });
    pdf.text("Unit Price", cols.unit.x + cols.unit.w - 2, yy + 4.6, { align: "right" });
    pdf.text("VAT", cols.vat.x + cols.vat.w - 2, yy + 4.6, { align: "right" });
    pdf.text("Line Total", cols.total.x + cols.total.w - 2, yy + 4.6, { align: "right" });
    // Vertical separators in header
    setLightBorder();
    [cols.qty.x, cols.unit.x, cols.vat.x, cols.total.x].forEach((vx) =>
      pdf.line(vx, yy, vx, yy + headerRowH),
    );
  };

  drawTableHeader(y);
  let rowY = y + headerRowH;

  pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor(20);
  let zebra = false;
  for (const l of doc.line_items) {
    const t = lineTotals(l);
    const descLines = pdf.splitTextToSize(l.description || "—", cols.desc.w - 4);
    const rowH = Math.max(descLines.length * 4.2 + 3, 7);

    if (rowY + rowH > pageH - margin - 8) {
      // page break: close bottom border
      setBorder();
      pdf.rect(margin, y, contentW, rowY - y);
      pdf.addPage();
      y = margin;
      drawTableHeader(y);
      rowY = y + headerRowH;
    }

    if (zebra) {
      pdf.setFillColor(248, 248, 248);
      pdf.rect(margin, rowY, contentW, rowH, "F");
    }
    zebra = !zebra;

    pdf.setTextColor(20);
    pdf.text(descLines, cols.desc.x + 2, rowY + 4.2);
    pdf.text(String(l.quantity), cols.qty.x + cols.qty.w - 2, rowY + 4.2, { align: "right" });
    pdf.text(formatMoney(l.unit_price, currency), cols.unit.x + cols.unit.w - 2, rowY + 4.2, { align: "right" });
    pdf.text(`${l.vat_rate}%`, cols.vat.x + cols.vat.w - 2, rowY + 4.2, { align: "right" });
    pdf.text(formatMoney(t.total, currency), cols.total.x + cols.total.w - 2, rowY + 4.2, { align: "right" });

    // Row separator
    setLightBorder();
    pdf.line(margin, rowY + rowH, margin + contentW, rowY + rowH);
    [cols.qty.x, cols.unit.x, cols.vat.x, cols.total.x].forEach((vx) =>
      pdf.line(vx, rowY, vx, rowY + rowH),
    );

    rowY += rowH;
  }

  // Outer border for full table
  setBorder();
  pdf.rect(margin, y, contentW, rowY - y);
  y = rowY + gap;

  // ======= VAT SUMMARY | TOTALS =======
  // Group VAT by rate
  const vatMap = new Map<number, { net: number; vat: number }>();
  for (const l of doc.line_items) {
    const t = lineTotals(l);
    const key = l.vat_rate;
    const cur = vatMap.get(key) || { net: 0, vat: 0 };
    cur.net += t.net;
    cur.vat += t.vat;
    vatMap.set(key, cur);
  }
  const vatRows = Array.from(vatMap.entries()).sort((a, b) => a[0] - b[0]);

  const sumH = Math.max(30, 12 + vatRows.length * 4.5);
  y = ensureSpace(y, sumH + gap);
  const vatW = contentW * 0.55 - gap / 2;
  const totW = contentW * 0.45 - gap / 2;
  const vatX = margin;
  const totX = margin + vatW + gap;

  drawBox(vatX, y, vatW, sumH, "VAT Summary");
  // VAT table
  const vsx = vatX + 3;
  const vsRight = vatX + vatW - 3;
  let vsy = y + 9;
  pdf.setFont("helvetica", "bold").setFontSize(8).setTextColor(80);
  pdf.text("Rate", vsx, vsy);
  pdf.text("Net", vsx + (vatW - 6) * 0.4, vsy, { align: "right" });
  pdf.text("VAT", vsRight, vsy, { align: "right" });
  vsy += 3.5;
  setLightBorder();
  pdf.line(vsx, vsy - 1.5, vsRight, vsy - 1.5);
  pdf.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(20);
  if (vatRows.length === 0) {
    pdf.text("—", vsx, vsy + 3);
  } else {
    vatRows.forEach(([rate, v]) => {
      pdf.text(`${rate}%`, vsx, vsy + 3);
      pdf.text(formatMoney(v.net, currency), vsx + (vatW - 6) * 0.4, vsy + 3, { align: "right" });
      pdf.text(formatMoney(v.vat, currency), vsRight, vsy + 3, { align: "right" });
      vsy += 4.5;
    });
  }

  drawBox(totX, y, totW, sumH, "Totals");
  const tsx = totX + 3;
  const tsRight = totX + totW - 3;
  let tsy = y + 10;
  pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor(20);
  pdf.text("Subtotal", tsx, tsy);
  pdf.text(formatMoney(doc.subtotal, currency), tsRight, tsy, { align: "right" });
  tsy += 4.6;
  if (doc.discount_total > 0) {
    pdf.text("Discount", tsx, tsy);
    pdf.text(`-${formatMoney(doc.discount_total, currency)}`, tsRight, tsy, { align: "right" });
    tsy += 4.6;
  }
  pdf.text("VAT", tsx, tsy);
  pdf.text(formatMoney(doc.vat_total, currency), tsRight, tsy, { align: "right" });
  tsy += 3;
  setBorder();
  pdf.line(tsx, tsy, tsRight, tsy);
  tsy += 5.5;
  // Grand total emphasised
  pdf.setFillColor(20, 20, 20);
  pdf.rect(totX, y + sumH - 9, totW, 9, "F");
  pdf.setFont("helvetica", "bold").setFontSize(11).setTextColor(255);
  pdf.text("GRAND TOTAL", totX + 3, y + sumH - 3);
  pdf.text(formatMoney(doc.total, currency), tsRight, y + sumH - 3, { align: "right" });
  pdf.setTextColor(20);

  y += sumH + gap;

  // ======= PAYMENT INFORMATION =======
  const payH = 26;
  y = ensureSpace(y, payH + gap);
  drawBox(leftX, y, contentW, payH, "Payment Information");
  const px = leftX + 3;
  const halfW = contentW / 2;
  let py = y + 9;
  pdf.setFontSize(8.5);
  const paymentTerms = customer?.payment_terms != null ? `${customer.payment_terms} days` : "On receipt";
  const dueDate = doc.kind === "Invoice" && doc.end_date ? formatDate(doc.end_date) : "—";
  const rows: [string, string][] = [
    ["Payment Terms", paymentTerms],
    ["Payment Due Date", dueDate],
    ["Accepted Methods", "Bank Transfer, Card, Cash"],
    ["Bank Details", "Available on request"],
  ];
  rows.forEach((r, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const rx = px + col * halfW;
    const ry = py + row * 5;
    pdf.setFont("helvetica", "bold").setTextColor(80);
    pdf.text(r[0], rx, ry);
    pdf.setFont("helvetica", "normal").setTextColor(20);
    pdf.text(r[1], rx + 32, ry);
  });
  y += payH + gap;

  // ======= NOTES =======
  if (doc.notes) {
    pdf.setFont("helvetica", "normal").setFontSize(9);
    const notesLines = pdf.splitTextToSize(doc.notes, contentW - 6);
    const notesH = Math.max(16, 10 + notesLines.length * 4);
    y = ensureSpace(y, notesH + gap);
    drawBox(leftX, y, contentW, notesH, "Notes");
    pdf.setTextColor(20);
    pdf.text(notesLines, leftX + 3, y + 9);
    y += notesH + gap;
  }

  // ======= TERMS =======
  if (doc.terms) {
    pdf.setFont("helvetica", "normal").setFontSize(8.5);
    const termsLines = pdf.splitTextToSize(doc.terms, contentW - 6);
    const termsH = Math.max(16, 10 + termsLines.length * 3.8);
    y = ensureSpace(y, termsH + gap);
    drawBox(leftX, y, contentW, termsH, "Terms & Conditions");
    pdf.setTextColor(20);
    pdf.text(termsLines, leftX + 3, y + 9);
    y += termsH + gap;
  }

  // Footer page numbers + Pro-forma watermark
  const pageCount = pdf.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    pdf.setPage(i);
    if (doc.kind === "Pro-forma Invoice") {
      // Diagonal watermark across page centre
      const gs = (pdf as unknown as { GState: new (o: { opacity: number }) => unknown; setGState: (g: unknown) => void });
      try { gs.setGState(new gs.GState({ opacity: 0.14 })); } catch { /* ignore */ }
      pdf.setFont("helvetica", "bold").setFontSize(70).setTextColor(20);
      pdf.text("THIS IS NOT AN INVOICE", pageW / 2, pageH / 2, { align: "center", angle: 32 });
      try { gs.setGState(new gs.GState({ opacity: 1 })); } catch { /* ignore */ }
      pdf.setTextColor(20);
    }
    pdf.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(120);
    pdf.text(
      `${profile.business_name || ""}  ·  ${doc.kind} ${doc.number}${doc.job_number ? "  ·  Job " + doc.job_number : ""}`,
      margin,
      pageH - 5,
    );
    pdf.text(`Page ${i} of ${pageCount}`, pageW - margin, pageH - 5, { align: "right" });
  }
  // Suppress unused var lint for boxTextLines helper
  void boxTextLines;

  pdf.save(`${doc.kind}-${doc.number}.pdf`);
}
