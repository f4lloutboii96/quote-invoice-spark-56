import jsPDF from "jspdf";
import { formatDate, formatMoney } from "./format";
import type { LineItem } from "./calc";
import { lineTotals } from "./calc";
import type { PreparedLogo } from "./org-logo";
import { buildDocumentHeader, drawDocumentHeader, DOCUMENT_HEADER, formatPaymentTerms } from "./document-header";
import { documentInformationFields, customerFacingTerms } from "./document-information";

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
  accepted_payment_methods?: string | null;
  bank_details?: string | null;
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
  account_code?: string | null;
  id?: string | null;
}

interface DocData {
  kind: "Quote" | "Invoice" | "Pro-forma Invoice" | "Credit";
  original_ref?: string | null;
  credit_type?: "Full Credit" | "Partial Credit" | null;
  number: string;
  issue_date: string;
  generated_date?: string;
  created_by?: string | null;
  end_date?: string | null;
  end_label?: string;
  line_items: LineItem[];
  subtotal: number;
  discount_total: number;
  vat_total: number;
  total: number;
  credit_reason?: string | null;
  terms?: string | null;
  status?: string;
  quote_ref?: string | null;
  job_number?: string | null;
  customer_order_number?: string | null;
  /** Prepared organisation logo, shared by invoices, pro-formas and credits. */
  logo?: PreparedLogo | null;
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
  const setLightBorder = () => pdf.setDrawColor(170).setLineWidth(0.12);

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

  const leftX = margin;

  // Fixed printed-form coordinates. These sections never move based on work-line count.
  const headerY = margin + 8;
  const headerH = DOCUMENT_HEADER.height;
  const infoY = headerY + headerH + gap;
  const infoH = 14;
  const tableY = infoY + infoH + gap;
  const tableH = 120;
  const tableBottomY = tableY + tableH;
  const summaryY = tableBottomY + gap;
  const summaryH = 28;
  const paymentY = summaryY + summaryH + gap;
  const paymentH = 18;
  const termsY = paymentY + paymentH + gap;
  const termsH = 24;

  const tableHeaderH = 7;
  const rowH = 7.5;
  const rowsPerPage = Math.floor((tableH - tableHeaderH) / rowH);

  const headingText = doc.kind === "Pro-forma Invoice"
    ? "PRO-FORMA INVOICE"
    : doc.kind === "Invoice" ? "INVOICE" : doc.kind === "Credit" ? "CREDIT NOTE" : "QUOTE";
  const cols = {
    no: { x: margin, w: contentW * 0.07 },
    desc: { x: 0, w: contentW * 0.43 },
    qty: { x: 0, w: contentW * 0.08 },
    unit: { x: 0, w: contentW * 0.16 },
    vat: { x: 0, w: contentW * 0.09 },
    total: { x: 0, w: contentW * 0.17 },
  };
  cols.desc.x = cols.no.x + cols.no.w;
  cols.qty.x = cols.desc.x + cols.desc.w;
  cols.unit.x = cols.qty.x + cols.qty.w;
  cols.vat.x = cols.unit.x + cols.unit.w;
  cols.total.x = cols.vat.x + cols.vat.w;
  const verticalLines = [cols.desc.x, cols.qty.x, cols.unit.x, cols.vat.x, cols.total.x];

  const payTerms = formatPaymentTerms(customer?.payment_terms);

  const vatMap = new Map<number, { net: number; vat: number }>();
  for (const line of doc.line_items) {
    const totals = lineTotals(line);
    const existing = vatMap.get(line.vat_rate) || { net: 0, vat: 0 };
    existing.net += totals.net;
    existing.vat += totals.vat;
    vatMap.set(line.vat_rate, existing);
  }
  const vatRows = Array.from(vatMap.entries()).sort((a, b) => a[0] - b[0]);

  const logo = doc.logo ?? null;

  const clampText = (value: string, maxWidth: number) => {
    if (pdf.getTextWidth(value) <= maxWidth) return value;
    let clipped = value;
    while (clipped.length > 1 && pdf.getTextWidth(`${clipped}…`) > maxWidth) clipped = clipped.slice(0, -1);
    return `${clipped}…`;
  };

  const headerScene = buildDocumentHeader(profile, customer, logo);
  const drawHeaderAndDetails = () => {
    pdf.setFont("helvetica", "bold").setFontSize(14).setTextColor(20);
    pdf.text(headingText, margin, margin + 5);
    drawDocumentHeader(pdf, headerScene, margin, headerY);
    setBorder();
    pdf.rect(margin, infoY, contentW, infoH);
    const fields = documentInformationFields(doc);
    const weight = fields.reduce((sum, field) => sum + field.weight, 0);
    let offset = 0;
    fields.forEach((field, index) => {
      const fieldW = contentW * field.weight / weight;
      const x = margin + offset;
      offset += fieldW;
      if (index > 0) pdf.line(x, infoY, x, infoY + infoH);
      if (!field.value) return;
      pdf.setFont("helvetica", "bold").setFontSize(7).setTextColor(80);
      pdf.text(field.label, x + 3, infoY + 4.2);
      pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor(20);
      let size = 9;
      let lines = pdf.splitTextToSize(field.value, fieldW - 6) as string[];
      while (lines.length > 2 && size > 6) {
        size -= 0.25;
        pdf.setFontSize(size);
        lines = pdf.splitTextToSize(field.value, fieldW - 6) as string[];
      }
      pdf.text(lines.slice(0, 2).map(line => clampText(line, fieldW - 6)), x + 3, infoY + (lines.length > 1 ? 8 : 10), { lineHeightFactor: 1.05 });
    });
  };

  const drawWorkLinesTable = (pageItems: LineItem[], startIndex: number) => {
    setBorder();
    pdf.rect(margin, tableY, contentW, tableH);
    pdf.setFillColor(238, 238, 238);
    pdf.rect(margin, tableY, contentW, tableHeaderH, "F");
    setBorder();
    pdf.line(margin, tableY + tableHeaderH, margin + contentW, tableY + tableHeaderH);
    verticalLines.forEach((x) => pdf.line(x, tableY, x, tableBottomY));

    pdf.setFont("helvetica", "bold").setFontSize(8).setTextColor(20);
    pdf.text("No.", cols.no.x + 2, tableY + 4.6);
    pdf.text("Description", cols.desc.x + 2, tableY + 4.6);
    pdf.text("Qty", cols.qty.x + cols.qty.w - 2, tableY + 4.6, { align: "right" });
    pdf.text("Unit Price", cols.unit.x + cols.unit.w - 2, tableY + 4.6, { align: "right" });
    pdf.text("VAT", cols.vat.x + cols.vat.w - 2, tableY + 4.6, { align: "right" });
    pdf.text("Line Total", cols.total.x + cols.total.w - 2, tableY + 4.6, { align: "right" });

    for (let row = 0; row < rowsPerPage; row++) {
      const rowY = tableY + tableHeaderH + row * rowH;
      const rowBottomY = row === rowsPerPage - 1 ? tableBottomY : rowY + rowH;
      const item = pageItems[row];

      if (item && row % 2 === 1) {
        pdf.setFillColor(248, 248, 248);
        pdf.rect(margin + 0.1, rowY + 0.1, contentW - 0.2, rowBottomY - rowY - 0.2, "F");
      }

      setLightBorder();
      pdf.line(margin, rowBottomY, margin + contentW, rowBottomY);

      if (!item) continue;

      const totals = lineTotals(item);
      const descriptionWidth = cols.desc.w - 4;
      const descriptionLines = (pdf.splitTextToSize(item.description || "—", descriptionWidth) as string[]).slice(0, 2);
      if (descriptionLines.length === 2) descriptionLines[1] = clampText(descriptionLines[1], descriptionWidth - 2);

      pdf.setFont("helvetica", "normal").setFontSize(8).setTextColor(20);
      pdf.text(String(startIndex + row + 1), cols.no.x + 2, rowY + 4.5);
      pdf.text(descriptionLines, cols.desc.x + 2, rowY + 3.6);
      pdf.text(String(item.quantity), cols.qty.x + cols.qty.w - 2, rowY + 4.5, { align: "right" });
      pdf.text(formatMoney(item.unit_price, currency), cols.unit.x + cols.unit.w - 2, rowY + 4.5, { align: "right" });
      pdf.text(`${item.vat_rate}%`, cols.vat.x + cols.vat.w - 2, rowY + 4.5, { align: "right" });
      pdf.text(formatMoney(totals.total, currency), cols.total.x + cols.total.w - 2, rowY + 4.5, { align: "right" });
    }

    setBorder();
    pdf.rect(margin, tableY, contentW, tableH);
    verticalLines.forEach((x) => pdf.line(x, tableY, x, tableBottomY));
  };

  const drawFinalSections = () => {
    const vatW = contentW * 0.55 - gap / 2;
    const totalsW = contentW * 0.45 - gap / 2;
    const totalsX = margin + vatW + gap;
    drawTitledBox(leftX, summaryY, vatW, summaryH, "VAT Summary");
    drawTitledBox(totalsX, summaryY, totalsW, summaryH, "Totals");

    const vatX = leftX + 3;
    const vatRight = leftX + vatW - 3;
    let vatY = summaryY + 8.3;
    pdf.setFont("helvetica", "bold").setFontSize(7.8).setTextColor(80);
    pdf.text("Rate", vatX, vatY);
    pdf.text("Net", vatX + (vatW - 6) * 0.45, vatY, { align: "right" });
    pdf.text("VAT", vatRight, vatY, { align: "right" });
    vatY += 2.2;
    setLightBorder();
    pdf.line(vatX, vatY, vatRight, vatY);
    vatY += 3.4;
    pdf.setFont("helvetica", "normal").setFontSize(8).setTextColor(20);
    if (vatRows.length === 0) {
      pdf.text("—", vatX, vatY);
    } else {
      vatRows.slice(0, 4).forEach(([rate, value]) => {
        pdf.text(`${rate}%`, vatX, vatY);
        pdf.text(formatMoney(value.net, currency), vatX + (vatW - 6) * 0.45, vatY, { align: "right" });
        pdf.text(formatMoney(value.vat, currency), vatRight, vatY, { align: "right" });
        vatY += 3.9;
      });
    }

    const totalsTextX = totalsX + 3;
    const totalsRight = totalsX + totalsW - 3;
    let totalsY = summaryY + 8.7;
    pdf.setFont("helvetica", "normal").setFontSize(8.4).setTextColor(20);
    pdf.text("Subtotal", totalsTextX, totalsY);
    pdf.text(formatMoney(doc.subtotal, currency), totalsRight, totalsY, { align: "right" });
    totalsY += 4.2;
    if (doc.discount_total > 0) {
      pdf.text("Discount", totalsTextX, totalsY);
      pdf.text(`-${formatMoney(doc.discount_total, currency)}`, totalsRight, totalsY, { align: "right" });
      totalsY += 4.2;
    }
    pdf.text("VAT", totalsTextX, totalsY);
    pdf.text(formatMoney(doc.vat_total, currency), totalsRight, totalsY, { align: "right" });

    pdf.setFillColor(20, 20, 20);
    pdf.rect(totalsX, summaryY + summaryH - 8, totalsW, 8, "F");
    pdf.setFont("helvetica", "bold").setFontSize(10.5).setTextColor(255);
    pdf.text(doc.kind === "Credit" ? "TOTAL CREDIT" : "GRAND TOTAL", totalsX + 3, summaryY + summaryH - 2.5);
    pdf.text(formatMoney(doc.total, currency), totalsRight, summaryY + summaryH - 2.5, { align: "right" });
    pdf.setTextColor(20);

    drawTitledBox(leftX, paymentY, contentW, paymentH, "Payment Information");
    const paymentRows: [string, string][] = [];
    if (doc.kind !== "Credit" && payTerms) paymentRows.push(["Payment Terms", payTerms]);
    if (doc.end_date) paymentRows.push([doc.kind === "Quote" || doc.kind === "Pro-forma Invoice" ? "Valid Until" : "Due Date", formatDate(doc.end_date)]);
    if (profile.accepted_payment_methods) paymentRows.push(["Accepted Methods", profile.accepted_payment_methods]);
    if (profile.bank_details) paymentRows.push(["Bank Details", profile.bank_details]);
    pdf.setFontSize(7.9);
    paymentRows.forEach(([label, value], index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const x = leftX + 3 + col * (contentW / 2);
      const y = paymentY + 8.2 + row * 4.2;
      pdf.setFont("helvetica", "bold").setTextColor(80);
      pdf.text(label, x, y);
      pdf.setFont("helvetica", "normal").setTextColor(20);
      pdf.text(clampText(value, contentW / 2 - 34), x + 30, y);
    });

    drawTitledBox(leftX, termsY, contentW, termsH, "Terms & Conditions");
    const creditReference = doc.kind === "Credit" && doc.original_ref ? `Original Invoice: ${doc.original_ref}${doc.credit_type ? ` · ${doc.credit_type}` : ""}` : null;
    const termsText = [creditReference, customerFacingTerms(doc, payTerms)].filter(Boolean).join("\n").trim()
      || (doc.kind === "Credit"
        ? "This credit note has been raised against the original invoice shown above. The original invoice remains a permanent record and is unchanged."
        : "All goods and services remain subject to the agreed payment terms. Please quote the invoice number with payment.");
    const termsLines = (pdf.splitTextToSize(termsText, contentW - 6) as string[]).slice(0, 4);
    pdf.setFont("helvetica", "normal").setFontSize(7.8).setTextColor(20);
    pdf.text(termsLines, leftX + 3, termsY + 8.2);
  };

  const pageCountForLines = Math.max(1, Math.ceil(doc.line_items.length / rowsPerPage));
  const pageLineChunks = Array.from({ length: pageCountForLines }, (_, index) =>
    doc.line_items.slice(index * rowsPerPage, (index + 1) * rowsPerPage),
  );

  pageLineChunks.forEach((pageItems, pageIndex) => {
    if (pageIndex > 0) pdf.addPage();
    drawHeaderAndDetails();
    drawWorkLinesTable(pageItems, pageIndex * rowsPerPage);
    if (pageIndex === pageLineChunks.length - 1) drawFinalSections();
  });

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
      profile.business_name || "",
      margin,
      pageH - 4,
    );
    pdf.text(`Page ${i} of ${pageCount}`, pageW - margin, pageH - 4, { align: "right" });
  }

  pdf.save(`${doc.kind}-${doc.number}.pdf`);
}