import { Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { emptyLine, type LineItem, lineTotals } from "@/lib/calc";
import { formatMoney } from "@/lib/format";

interface Props {
  items: LineItem[];
  onChange: (items: LineItem[]) => void;
  currency: string;
}

export function LineItemsEditor({ items, onChange, currency }: Props) {
  function update(i: number, patch: Partial<LineItem>) {
    const next = items.slice();
    next[i] = { ...next[i], ...patch };
    onChange(next);
  }
  function remove(i: number) {
    onChange(items.filter((_, idx) => idx !== i));
  }
  function add() { onChange([...items, emptyLine()]); }

  return (
    <div className="space-y-3">
      {/* Desktop header */}
      <div className="hidden md:grid grid-cols-[1fr_80px_110px_80px_80px_110px_40px] gap-2 text-xs font-medium text-muted-foreground px-1">
        <div>Description</div>
        <div className="text-right">Qty</div>
        <div className="text-right">Unit price</div>
        <div className="text-right">Disc %</div>
        <div className="text-right">VAT %</div>
        <div className="text-right">Total</div>
        <div />
      </div>

      {items.map((l, i) => {
        const t = lineTotals(l);
        return (
          <div key={l.id} className="rounded-xl border p-3 md:p-2 md:border-0 md:rounded-none">
            <div className="md:grid md:grid-cols-[1fr_80px_110px_80px_80px_110px_40px] md:gap-2 md:items-start space-y-2 md:space-y-0">
              <Textarea
                placeholder="Description"
                rows={1}
                value={l.description}
                onChange={(e) => update(i, { description: e.target.value })}
                className="md:min-h-9 resize-none"
              />
              <div className="grid grid-cols-2 gap-2 md:contents">
                <label className="md:hidden text-xs text-muted-foreground">Qty</label>
                <Input type="number" inputMode="decimal" step="1" min="0" value={l.quantity}
                  onChange={(e) => update(i, { quantity: parseFloat(e.target.value) || 0 })}
                  className="md:text-right" />
                <label className="md:hidden text-xs text-muted-foreground">Unit price</label>
                <Input type="number" inputMode="decimal" step="0.01" min="0" value={l.unit_price}
                  onChange={(e) => update(i, { unit_price: parseFloat(e.target.value) || 0 })}
                  className="md:text-right" />
                <label className="md:hidden text-xs text-muted-foreground">Discount %</label>
                <Input type="number" inputMode="decimal" step="0.1" min="0" max="100" value={l.discount}
                  onChange={(e) => update(i, { discount: parseFloat(e.target.value) || 0 })}
                  className="md:text-right" />
                <label className="md:hidden text-xs text-muted-foreground">VAT %</label>
                <Input type="number" inputMode="decimal" step="0.1" min="0" value={l.vat_rate}
                  onChange={(e) => update(i, { vat_rate: parseFloat(e.target.value) || 0 })}
                  className="md:text-right" />
              </div>
              <div className="flex items-center justify-between md:justify-end md:pt-2 font-semibold">
                <span className="md:hidden text-xs text-muted-foreground font-normal">Line total</span>
                {formatMoney(t.total, currency)}
              </div>
              <div className="flex justify-end md:pt-1">
                <Button variant="ghost" size="icon" onClick={() => remove(i)} aria-label="Remove line">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        );
      })}

      <Button variant="outline" size="sm" onClick={add}>
        <Plus className="h-4 w-4 mr-2" /> Add line item
      </Button>
    </div>
  );
}
