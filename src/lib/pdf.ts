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
  const margin = 10;
  const contentW = pageW - margin * 2;
  const gap = 2;

  const setBorder = () => pdf.setDrawColor(20).setLineWidth(0.25);
  const setLightBorder = () => pdf.setDrawColor(160).setLineWidth(0.15);

  function ensureSpace(y: number, needed: number): number {
    if (y + needed > pageH - margin - 8) {
      pdf.addPage();
      return margin;
    }
    return y;
  }

  function drawTitledBox(x: number, y: number, w: number, h: number, title: string) {
    setBorder();
    pdf.rect(x, y, w, h);
    pdf.setFillColor(238, 238, 238);
    pdf.rect(x, y, w, 5, "F");
    setBorder();
    pdf.line(x, y + 5, x + w, y + 5);
    pdf.setFont("helvetica", "bold").setFontSize(7.5).setTextColor(30);
    pdf.text(title.toUpperCase(), x + 2, y + 3.6);
    pdf.setTextColor(20);
  }

  function drawBox(x: number, y: number, w: number, h: number) {
    setBorder();
    pdf.rect(x, y, w, h);
  }

  let y = margin;
  const leftX = margin;

  // ======= HEADER: FROM (left) | INVOICE meta (right) — equal heights =======
  const headerH = 38;
  const headerLeftW = contentW * 0.55 - gap / 2;
  const headerRightW = contentW * 0.45 - gap / 2;
  const headerRightX = margin + headerLeftW + gap;

  drawTitledBox(leftX, y, headerLeftW, headerH, "From");
  drawBox(headerRightX, y, headerRightW, headerH);

  // FROM content
  let fx = leftX + 3;
  const fyTop = y + 8;
  if (profile.logo_url) {
    const data = await loadImageDataUrl(profile.logo_url);
    if (data) {
      try {
        pdf.addImage(data, "PNG", fx, fyTop, 14, 14, undefined, "FAST");
        fx += 17;
      } catch { /* ignore */ }
    }
  }
  pdf.setFont("helvetica", "bold").setFontSize(13).setTextColor(20);
  pdf.text(profile.business_name || "Your Business", fx, fyTop + 3.5);
  pdf.setFont("helvetica", "normal").setFontSize(8).setTextColor(20);
  const bizLines = [
    profile.address,
    profile.phone ? `Tel: ${profile.phone}` : null,
    profile.email,
    profile.website,
  ].filter(Boolean) as string[];
  bizLines.forEach((t, i) => pdf.text(String(t), fx, fyTop + 8 + i * 3.6));
  // VAT number line at bottom of FROM box
  pdf.setFont("helvetica", "bold").setFontSize(7.5).setTextColor(80);
  pdf.text("VAT Number", leftX + 3, y + headerH - 2.5);
  pdf.setFont("helvetica", "normal").setTextColor(20);
  pdf.text(
    profile.vat_registered && profile.vat_number ? profile.vat_number : "—",
    leftX + headerLeftW - 3,
    y + headerH - 2.5,
    { align: "right" },
  );

  // RIGHT: big heading + meta
  const headingText = doc.kind === "Pro-forma Invoice"
    ? "PRO-FORMA INVOICE"
    : doc.kind === "Invoice" ? "INVOICE" : "QUOTE";
  pdf.setFont("helvetica", "bold").setFontSize(headingText.length > 10 ? 18 : 24).setTextColor(20);
  pdf.text(headingText, headerRightX + headerRightW - 3, y + 10, { align: "right" });

  const metaRight = headerRightX + headerRightW - 3;
  const metaLabelX = headerRightX + 3;
  let my = y + 17;
  const metaRows: [string, string][] = [
    [`${doc.kind === "Quote" ? "Quote" : "Invoice"} Number`, doc.number || "—"],
    [`${doc.kind === "Quote" ? "Quote" : "Invoice"} Date`, formatDate(doc.issue_date)],
  ];
  if (doc.end_date) metaRows.push([doc.end_label === "Expires" ? "Expiry Date" : "Due Date", formatDate(doc.end_date)]);
  if (customer?.account_number) metaRows.push(["Account Code", customer.account_number]);
  pdf.setFontSize(8.5);
  metaRows.forEach(([k, v]) => {
    pdf.setFont("helvetica", "bold").setTextColor(80);
    pdf.text(k, metaLabelX, my);
    pdf.setFont("helvetica", "normal").setTextColor(20);
    pdf.text(String(v), metaRight, my, { align: "right" });
    my += 4.4;
  });

  y += headerH + gap;

  // ======= BILL TO | INVOICE DETAILS =======
  const custLines: string[] = [];
  if (customer) {
    if (customer.company) custLines.push(customer.company);
    if (customer.name) custLines.push(customer.name);
    if (customer.address) {
      String(customer.address).split(/\r?\n/).forEach((l) => l.trim() && custLines.push(l.trim()));
    }
    if (customer.phone) custLines.push(`Tel: ${customer.phone}`);
    if (customer.email) custLines.push(customer.email);
  } else {
    custLines.push("—");
  }
  const acctType = customer?.account_type === "credit" ? "Trade Credit Account" : customer ? "Cash Account" : "—";
  const payTerms = customer?.payment_terms != null ? `${customer.payment_terms} days` : "On receipt";
  const acctCode = customer?.account_number || "—";

  const billLineCount = custLines.length + 3; // + account type/terms/code
  const invRows: [string, string][] = [];
  invRows.push([`${doc.kind === "Quote" ? "Quote" : "Invoice"} Number`, doc.number || "—"]);
  if (doc.job_number) invRows.push(["Job Number", doc.job_number]);
  if (doc.kind === "Pro-forma Invoice") invRows.push(["Pro-forma Number", doc.number || "—"]);
  invRows.push(["Purchase Order", "—"]);
  invRows.push(["VAT Number", profile.vat_registered && profile.vat_number ? profile.vat_number : "—"]);
  invRows.push(["Currency", currency]);

  const infoH = Math.max(
    9 + billLineCount * 3.8 + 2,
    9 + invRows.length * 4.2 + 2,
    32,
  );
  const infoLeftW = contentW * 0.58 - gap / 2;
  const infoRightW = contentW * 0.42 - gap / 2;
  const infoRightX = margin + infoLeftW + gap;

  drawTitledBox(leftX, y, infoLeftW, infoH, "Bill To");
  drawTitledBox(infoRightX, y, infoRightW, infoH, "Invoice Details");

  // Bill To content
  const cx = leftX + 3;
  let cy = y + 8.5;
  pdf.setFont("helvetica", "bold").setFontSize(10).setTextColor(20);
  pdf.text(custLines[0] || "—", cx, cy);
  cy += 4;
  pdf.setFont("helvetica", "normal").setFontSize(8.5);
  custLines.slice(1).forEach((t) => { pdf.text(t, cx, cy); cy += 3.6; });
  cy += 1.5;
  const kv: [string, string][] = [
    ["Account Type", acctType],
    ["Payment Terms", payTerms],
    ["Account Code", acctCode],
  ];
  pdf.setFontSize(8);
  kv.forEach(([k, v]) => {
    pdf.setFont("helvetica", "bold").setTextColor(80);
    pdf.text(`${k}:`, cx, cy);
    pdf.setFont("helvetica", "normal").setTextColor(20);
    pdf.text(v, cx + 26, cy);
    cy += 3.8;
  });

  // Invoice details content
  const ix = infoRightX + 3;
  const iRight = infoRightX + infoRightW - 3;
  let iy = y + 8.5;
  pdf.setFontSize(8.5);
  invRows.forEach(([k, v]) => {
    pdf.setFont("helvetica", "bold").setTextColor(80);
    pdf.text(k, ix, iy);
    pdf.setFont("helvetica", "normal").setTextColor(20);
    pdf.text(String(v), iRight, iy, { align: "right" });
    iy += 4.2;
  });

  y += infoH + gap;

  // ======= LINE ITEMS TABLE (auto-sized) =======
  const cols = {
    desc: { x: margin, w: contentW * 0.5 },
    qty: { x: 0, w: contentW * 0.08 },
    unit: { x: 0, w: contentW * 0.16 },
    vat: { x: 0, w: contentW * 0.09 },
    total: { x: 0, w: contentW * 0.17 },
  };
  cols.qty.x = cols.desc.x + cols.desc.w;
  cols.unit.x = cols.qty.x + cols.qty.w;
  cols.vat.x = cols.unit.x + cols.unit.w;
  cols.total.x = cols.vat.x + cols.vat.w;

  const headerRowH = 6.5;
  const drawTableHeader = (yy: number) => {
    setBorder();
    pdf.setFillColor(238, 238, 238);
    pdf.rect(margin, yy, contentW, headerRowH, "FD");
    pdf.setFont("helvetica", "bold").setFontSize(8.5).setTextColor(20);
    pdf.text("Description", cols.desc.x + 2, yy + 4.3);
    pdf.text("Qty", cols.qty.x + cols.qty.w - 2, yy + 4.3, { align: "right" });
    pdf.text("Unit Price", cols.unit.x + cols.unit.w - 2, yy + 4.3, { align: "right" });
    pdf.text("VAT", cols.vat.x + cols.vat.w - 2, yy + 4.3, { align: "right" });
    pdf.text("Line Total", cols.total.x + cols.total.w - 2, yy + 4.3, { align: "right" });
  };

  let tableTop = y;
  drawTableHeader(y);
  let rowY = y + headerRowH;

  pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor(20);
  let zebra = false;
  for (const l of doc.line_items) {
    const t = lineTotals(l);
    const descLines = pdf.splitTextToSize(l.description || "—", cols.desc.w - 4);
    const rowH = Math.max(descLines.length * 4 + 2.5, 6.5);

    if (rowY + rowH > pageH - margin - 10) {
      setBorder();
      pdf.rect(margin, tableTop, contentW, rowY - tableTop);
      [cols.qty.x, cols.unit.x, cols.vat.x, cols.total.x].forEach((vx) =>
        pdf.line(vx, tableTop, vx, rowY),
      );
      pdf.addPage();
      y = margin;
      tableTop = y;
      drawTableHeader(y);
      rowY = y + headerRowH;
    }

    if (zebra) {
      pdf.setFillColor(248, 248, 248);
      pdf.rect(margin, rowY, contentW, rowH, "F");
    }
    zebra = !zebra;

    pdf.setTextColor(20);
    pdf.text(descLines, cols.desc.x + 2, rowY + 4);
    pdf.text(String(l.quantity), cols.qty.x + cols.qty.w - 2, rowY + 4, { align: "right" });
    pdf.text(formatMoney(l.unit_price, currency), cols.unit.x + cols.unit.w - 2, rowY + 4, { align: "right" });
    pdf.text(`${l.vat_rate}%`, cols.vat.x + cols.vat.w - 2, rowY + 4, { align: "right" });
    pdf.text(formatMoney(t.total, currency), cols.total.x + cols.total.w - 2, rowY + 4, { align: "right" });

    setLightBorder();
    pdf.line(margin, rowY + rowH, margin + contentW, rowY + rowH);

    rowY += rowH;
  }

  setBorder();
  pdf.rect(margin, tableTop, contentW, rowY - tableTop);
  [cols.qty.x, cols.unit.x, cols.vat.x, cols.total.x].forEach((vx) =>
    pdf.line(vx, tableTop, vx, rowY),
  );
  y = rowY + gap;

  // ======= VAT SUMMARY | TOTALS =======
  const vatMap = new Map<number, { net: number; vat: number }>();
  for (const l of doc.line_items) {
    const t = lineTotals(l);
    const cur = vatMap.get(l.vat_rate) || { net: 0, vat: 0 };
    cur.net += t.net;
    cur.vat += t.vat;
    vatMap.set(l.vat_rate, cur);
  }
  const vatRows = Array.from(vatMap.entries()).sort((a, b) => a[0] - b[0]);

  const sumH = Math.max(28, 11 + Math.max(vatRows.length, 1) * 4.4 + 4);
  y = ensureSpace(y, sumH + gap);
  const vatW = contentW * 0.55 - gap / 2;
  const totW = contentW * 0.45 - gap / 2;
  const totX = margin + vatW + gap;

  drawTitledBox(leftX, y, vatW, sumH, "VAT Summary");
  const vsx = leftX + 3;
  const vsRight = leftX + vatW - 3;
  let vsy = y + 8.5;
  pdf.setFont("helvetica", "bold").setFontSize(8).setTextColor(80);
  pdf.text("Rate", vsx, vsy);
  pdf.text("Net", vsx + (vatW - 6) * 0.45, vsy, { align: "right" });
  pdf.text("VAT", vsRight, vsy, { align: "right" });
  vsy += 2.5;
  setLightBorder();
  pdf.line(vsx, vsy, vsRight, vsy);
  vsy += 3.5;
  pdf.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(20);
  if (vatRows.length === 0) {
    pdf.text("—", vsx, vsy);
  } else {
    vatRows.forEach(([rate, v]) => {
      pdf.text(`${rate}%`, vsx, vsy);
      pdf.text(formatMoney(v.net, currency), vsx + (vatW - 6) * 0.45, vsy, { align: "right" });
      pdf.text(formatMoney(v.vat, currency), vsRight, vsy, { align: "right" });
      vsy += 4.2;
    });
  }

  drawTitledBox(totX, y, totW, sumH, "Totals");
  const tsx = totX + 3;
  const tsRight = totX + totW - 3;
  let tsy = y + 9;
  pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor(20);
  pdf.text("Subtotal", tsx, tsy);
  pdf.text(formatMoney(doc.subtotal, currency), tsRight, tsy, { align: "right" });
  tsy += 4.4;
  if (doc.discount_total > 0) {
    pdf.text("Discount", tsx, tsy);
    pdf.text(`-${formatMoney(doc.discount_total, currency)}`, tsRight, tsy, { align: "right" });
    tsy += 4.4;
  }
  pdf.text("VAT", tsx, tsy);
  pdf.text(formatMoney(doc.vat_total, currency), tsRight, tsy, { align: "right" });
  // Grand total black bar
  pdf.setFillColor(20, 20, 20);
  pdf.rect(totX, y + sumH - 8, totW, 8, "F");
  pdf.setFont("helvetica", "bold").setFontSize(11).setTextColor(255);
  pdf.text("GRAND TOTAL", totX + 3, y + sumH - 2.5);
  pdf.text(formatMoney(doc.total, currency), tsRight, y + sumH - 2.5, { align: "right" });
  pdf.setTextColor(20);

  y += sumH + gap;

  // ======= PAYMENT INFORMATION =======
  const payH = 20;
  y = ensureSpace(y, payH + gap);
  drawTitledBox(leftX, y, contentW, payH, "Payment Information");
  const px = leftX + 3;
  const halfW = contentW / 2;
  const py0 = y + 9;
  const dueDate = doc.kind !== "Quote" && doc.end_date ? formatDate(doc.end_date) : "—";
  const payRows: [string, string][] = [
    ["Payment Terms", payTerms],
    ["Payment Due Date", dueDate],
    ["Accepted Methods", "Bank Transfer, Card, Cash"],
    ["Bank Details", "Available on request"],
  ];
  pdf.setFontSize(8.5);
  payRows.forEach((r, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const rx = px + col * halfW;
    const ry = py0 + row * 4.6;
    pdf.setFont("helvetica", "bold").setTextColor(80);
    pdf.text(r[0], rx, ry);
    pdf.setFont("helvetica", "normal").setTextColor(20);
    pdf.text(r[1], rx + 30, ry);
  });
  y += payH + gap;

  // ======= NOTES =======
  if (doc.notes && doc.notes.trim()) {
    pdf.setFont("helvetica", "normal").setFontSize(9);
    const notesLines = pdf.splitTextToSize(doc.notes, contentW - 6);
    const notesH = 8 + notesLines.length * 3.8 + 2;
    y = ensureSpace(y, notesH + gap);
    drawTitledBox(leftX, y, contentW, notesH, "Notes");
    pdf.setTextColor(20);
    pdf.text(notesLines, leftX + 3, y + 8.5);
    y += notesH + gap;
  }

  // ======= TERMS =======
  if (doc.terms && doc.terms.trim()) {
    pdf.setFont("helvetica", "normal").setFontSize(8.5);
    const termsLines = pdf.splitTextToSize(doc.terms, contentW - 6);
    const termsH = 8 + termsLines.length * 3.6 + 2;
    y = ensureSpace(y, termsH + gap);
    drawTitledBox(leftX, y, contentW, termsH, "Terms & Conditions");
    pdf.setTextColor(20);
    pdf.text(termsLines, leftX + 3, y + 8.5);
    y += termsH + gap;
  }

  // Footer + Pro-forma watermark
  const pageCount = pdf.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    pdf.setPage(i);
    if (doc.kind === "Pro-forma Invoice") {
      const gs = (pdf as unknown as { GState: new (o: { opacity: number }) => unknown; setGState: (g: unknown) => void });
      try { gs.setGState(new gs.GState({ opacity: 0.12 })); } catch { /* ignore */ }
      pdf.setFont("helvetica", "bold").setFontSize(64).setTextColor(20);
      pdf.text("THIS IS NOT AN INVOICE", pageW / 2, pageH / 2, { align: "center", angle: 32 });
      try { gs.setGState(new gs.GState({ opacity: 1 })); } catch { /* ignore */ }
      pdf.setTextColor(20);
    }
    pdf.setFont("helvetica", "normal").setFontSize(7).setTextColor(120);
    pdf.text(
      `${profile.business_name || ""}  ·  ${doc.kind} ${doc.number}${doc.job_number ? "  ·  Job " + doc.job_number : ""}`,
      margin,
      pageH - 4,
    );
    pdf.text(`Page ${i} of ${pageCount}`, pageW - margin, pageH - 4, { align: "right" });
  }

  pdf.save(`${doc.kind}-${doc.number}.pdf`);
}
