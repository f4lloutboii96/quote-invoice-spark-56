import jsPDF from "jspdf";
import type { PreparedLogo } from "./org-logo";

/** Millimetres, shared by the printed header and its live SVG preview. */
export const DOCUMENT_HEADER = { width: 190, height: 48, gap: 2, sideWidth: 73, logoWidth: 40, padding: 3 };
export interface HeaderParty {
  name?: string | null;
  company?: string | null;
  business_name?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  vat_registered?: boolean;
  vat_number?: string | null;
  account_type?: string | null;
  account_code?: string | null;
  account_number?: string | null;
}
export interface HeaderText { text: string; x: number; y: number; size: number; bold: boolean }
export interface HeaderBox { x: number; width: number }
export interface HeaderScene {
  boxes: HeaderBox[];
  texts: HeaderText[];
  logo: { x: number; y: number; width: number; height: number; dataUrl: string } | null;
}

export function formatPaymentTerms(value: string | number | null | undefined): string | null {
  if (value == null || String(value).trim() === "") return null;
  const text = String(value).trim();
  const days = text.match(/^(\d+)\s*(?:days?\s*)*$/i);
  return days ? `${days[1]} days` : text;
}

export function buildDocumentHeader(business: HeaderParty, customer: HeaderParty | null, logo: PreparedLogo | null): HeaderScene {
  const { sideWidth, logoWidth, gap, height, padding } = DOCUMENT_HEADER;
  const logoX = sideWidth + gap;
  const businessX = logoX + logoWidth + gap;
  const scene: HeaderScene = { boxes: [{ x: 0, width: sideWidth }, { x: logoX, width: logoWidth }, { x: businessX, width: sideWidth }], texts: [], logo: null };
  const metric = new jsPDF();
  function party(x: number, title: string, name: string, details: string[]) {
    scene.texts.push({ text: title, x: x + padding, y: 3.6, size: 7.5, bold: true });
    const lines = [{ text: name, bold: true }, ...details.filter(Boolean).map(text => ({ text, bold: false }))];
    let size = 8.2;
    const wrap = () => lines.flatMap(line => {
      metric.setFont("helvetica", line.bold ? "bold" : "normal").setFontSize(size);
      return (metric.splitTextToSize(line.text, sideWidth - padding * 2) as string[]).map(text => ({ text, bold: line.bold }));
    });
    let wrapped = wrap();
    while (wrapped.length * size * 0.42 > height - 10 && size > 6) { size -= 0.2; wrapped = wrap(); }
    const step = size * 0.42;
    const capacity = Math.floor((height - 10) / step);
    wrapped.slice(0, capacity).forEach((line, index) => {
      scene.texts.push({ ...line, text: index === capacity - 1 && wrapped.length > capacity ? `${line.text.slice(0, -3)}…` : line.text, x: x + padding, y: 9 + index * step, size, bold: line.bold });
    });
  }
  const addresses = (value?: string | null) => (value ?? "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const customerName = customer?.company || customer?.name || "";
  const accountCode = customer?.account_code || customer?.account_number;
  party(0, "CUSTOMER DETAILS", customerName, [
    customer?.company && customer.name && customer.name !== customer.company ? customer.name : "",
    ...addresses(customer?.address), customer?.phone ? `Tel: ${customer.phone}` : "", customer?.email || "",
    customer?.account_type ? customer.account_type === "credit" ? "Trade Credit Account" : "Cash Account" : "",
    accountCode ? `Account Code: ${accountCode}` : "",
  ]);
  party(businessX, "BUSINESS DETAILS", business.business_name || business.name || "", [
    ...addresses(business.address), business.phone ? `Tel: ${business.phone}` : "", business.email || "",
    business.vat_registered && business.vat_number ? `VAT No: ${business.vat_number}` : "",
  ]);
  if (logo && Number.isFinite(logo.aspect) && logo.aspect > 0) {
    const width = Math.min(logo.widthMm, logoWidth - padding * 2, (height - padding * 2) * logo.aspect);
    const logoHeight = width / logo.aspect;
    scene.logo = { dataUrl: logo.dataUrl, x: logoX + (logoWidth - width) / 2, y: (height - logoHeight) / 2, width, height: logoHeight };
  }
  return scene;
}

export function drawDocumentHeader(pdf: jsPDF, scene: HeaderScene, x: number, y: number) {
  for (const box of scene.boxes) {
    pdf.setDrawColor(20).setLineWidth(0.25);
    if (box.width === DOCUMENT_HEADER.sideWidth) {
      pdf.setFillColor(238, 238, 238).rect(x + box.x, y, box.width, 5, "F");
      pdf.line(x + box.x, y + 5, x + box.x + box.width, y + 5);
    }
    pdf.rect(x + box.x, y, box.width, DOCUMENT_HEADER.height);
  }
  for (const text of scene.texts) {
    pdf.setFont("helvetica", text.bold ? "bold" : "normal").setFontSize(text.size).setTextColor(20);
    pdf.text(text.text, x + text.x, y + text.y);
  }
  if (scene.logo) {
    const l = scene.logo;
    try { pdf.addImage(l.dataUrl, "PNG", x + l.x, y + l.y, l.width, l.height, undefined, "FAST"); }
    catch { /* Keep all three boxes when an image cannot be decoded. */ }
  }
}