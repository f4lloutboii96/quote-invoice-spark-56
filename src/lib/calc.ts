export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  discount: number; // percent
  vat_rate: number; // percent
  invoiced?: boolean; // locked once included on an invoice
  deleted?: boolean; // soft-deleted, retained for history
  selected?: boolean; // include on the next generated document
}

export function emptyLine(): LineItem {
  return { id: crypto.randomUUID(), description: "", quantity: 1, unit_price: 0, discount: 0, vat_rate: 20, invoiced: false, deleted: false, selected: true };
}

export function lineTotals(l: LineItem) {
  const gross = l.quantity * l.unit_price;
  const discount = gross * (l.discount / 100);
  const net = gross - discount;
  const vat = net * (l.vat_rate / 100);
  return { gross, discount, net, vat, total: net + vat };
}

export function documentTotals(items: LineItem[]) {
  let subtotal = 0, discount_total = 0, vat_total = 0, total = 0;
  for (const l of items) {
    const t = lineTotals(l);
    subtotal += t.gross;
    discount_total += t.discount;
    vat_total += t.vat;
    total += t.total;
  }
  return {
    subtotal: round(subtotal),
    discount_total: round(discount_total),
    vat_total: round(vat_total),
    total: round(total),
  };
}

function round(n: number) { return Math.round(n * 100) / 100; }
