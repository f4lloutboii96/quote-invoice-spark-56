import { useEffect, useRef, useState } from "react";
import { Trash2, Plus, Check, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { emptyLine, type LineItem, lineTotals } from "@/lib/calc";
import { formatMoney } from "@/lib/format";
import { toast } from "sonner";

const MAX_LINES = 15;

interface Props {
  items: LineItem[];
  onChange: (items: LineItem[]) => void;
  currency: string;
}

type Draft = LineItem & { _isNew?: boolean };

export function LineItemsEditor({ items, onChange, currency }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const descRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (draft) descRef.current?.focus();
  }, [draft?.id]);

  function startNew() {
    if (items.length >= MAX_LINES) {
      toast.error(`Maximum ${MAX_LINES} work lines per job`);
      return;
    }
    setDraft({ ...emptyLine(), _isNew: true });
  }

  function editRow(l: LineItem) {
    if (l.invoiced) {
      toast.info("This work line has been invoiced and is locked.");
      return;
    }
    setDraft({ ...l });
  }

  function updateDraft(patch: Partial<LineItem>) {
    if (!draft) return;
    setDraft({ ...draft, ...patch });
  }

  function saveDraft() {
    if (!draft) return;
    if (!draft.description.trim()) {
      toast.error("Enter a description");
      descRef.current?.focus();
      return;
    }
    const { _isNew, ...clean } = draft;
    if (_isNew) {
      onChange([...items, clean]);
    } else {
      onChange(items.map((l) => (l.id === clean.id ? clean : l)));
    }
    setDraft(null);
  }

  function deleteDraft() {
    if (!draft) return;
    if (draft.invoiced) {
      toast.error("Invoiced work lines cannot be deleted.");
      return;
    }
    if (!draft._isNew) {
      onChange(items.filter((l) => l.id !== draft.id));
    }
    setDraft(null);
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      saveDraft();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setDraft(null);
    }
  }

  const editingId = draft && !draft._isNew ? draft.id : null;
  const nextLineNumber = draft?._isNew
    ? items.length + 1
    : draft
      ? items.findIndex((l) => l.id === draft.id) + 1
      : items.length + 1;

  return (
    <div className="space-y-4">
      {/* Editor */}
      {draft ? (
        <div className="rounded-2xl border-2 border-foreground bg-card p-4 space-y-4">
          <div className="flex items-end gap-3">
            <div className="flex-shrink-0">
              <Label className="text-xs">Line</Label>
              <div className="h-10 w-12 rounded-md border bg-muted flex items-center justify-center font-bold text-lg">
                {nextLineNumber}
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <Label htmlFor="wl-desc" className="text-xs">Description</Label>
              <Input
                id="wl-desc"
                ref={descRef}
                value={draft.description}
                onChange={(e) => updateDraft({ description: e.target.value })}
                onKeyDown={handleKey}
                placeholder="e.g. Supply and fit front brake pads and brake discs"
                className="text-base"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <Label className="text-xs">Quantity</Label>
              <Input
                type="number" inputMode="decimal" step="1" min="0"
                value={draft.quantity}
                onChange={(e) => updateDraft({ quantity: parseFloat(e.target.value) || 0 })}
                onKeyDown={handleKey}
              />
            </div>
            <div>
              <Label className="text-xs">Unit Price</Label>
              <Input
                type="number" inputMode="decimal" step="0.01" min="0"
                value={draft.unit_price}
                onChange={(e) => updateDraft({ unit_price: parseFloat(e.target.value) || 0 })}
                onKeyDown={handleKey}
              />
            </div>
            <div>
              <Label className="text-xs">Discount %</Label>
              <Input
                type="number" inputMode="decimal" step="0.1" min="0" max="100"
                value={draft.discount}
                onChange={(e) => updateDraft({ discount: parseFloat(e.target.value) || 0 })}
                onKeyDown={handleKey}
              />
            </div>
            <div>
              <Label className="text-xs">VAT %</Label>
              <Input
                type="number" inputMode="decimal" step="0.1" min="0"
                value={draft.vat_rate}
                onChange={(e) => updateDraft({ vat_rate: parseFloat(e.target.value) || 0 })}
                onKeyDown={handleKey}
              />
            </div>
            <div>
              <Label className="text-xs">Line Total</Label>
              <div className="h-10 rounded-md border bg-muted flex items-center justify-end px-3 font-bold">
                {formatMoney(lineTotals(draft).total, currency)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
            <div className="text-xs text-muted-foreground">
              Press <kbd className="px-1 py-0.5 border rounded text-[10px]">Enter</kbd> to save ·{" "}
              <kbd className="px-1 py-0.5 border rounded text-[10px]">Esc</kbd> to cancel
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={deleteDraft}>
                <Trash2 className="h-4 w-4 mr-2" />
                {draft._isNew ? "Cancel" : "Delete Line"}
              </Button>
              <Button onClick={saveDraft}>
                <Check className="h-4 w-4 mr-2" /> Save Line
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <Button
          variant="outline"
          onClick={startNew}
          disabled={items.length >= MAX_LINES}
          className="w-full sm:w-auto"
        >
          <Plus className="h-4 w-4 mr-2" />
          Add Work Line {items.length >= MAX_LINES ? `(max ${MAX_LINES})` : `(${items.length}/${MAX_LINES})`}
        </Button>
      )}

      {/* Summary table */}
      <div className="rounded-xl border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left px-3 py-2 w-12">Line</th>
                <th className="text-left px-3 py-2">Description</th>
                <th className="text-right px-3 py-2 w-16">Qty</th>
                <th className="text-right px-3 py-2 w-24">Unit Price</th>
                <th className="text-right px-3 py-2 w-20">Discount</th>
                <th className="text-right px-3 py-2 w-16">VAT</th>
                <th className="text-right px-3 py-2 w-28">Line Total</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-muted-foreground py-8">
                    No work lines yet. Click "Add Work Line" to begin.
                  </td>
                </tr>
              ) : (
                items.map((l, idx) => {
                  const t = lineTotals(l);
                  const isEditing = editingId === l.id;
                  const locked = !!l.invoiced;
                  return (
                    <tr
                      key={l.id}
                      onClick={() => editRow(l)}
                      title={locked ? "Invoiced — locked" : undefined}
                      className={`border-t transition-colors ${
                        locked
                          ? "bg-muted/30 text-muted-foreground cursor-not-allowed"
                          : isEditing
                            ? "bg-foreground/5 ring-1 ring-foreground/20 cursor-pointer"
                            : "hover:bg-muted/40 cursor-pointer"
                      }`}
                    >
                      <td className="px-3 py-2 font-bold">{idx + 1}</td>
                      <td className="px-3 py-2 truncate max-w-0">
                        <span className="inline-flex items-center gap-2 max-w-full">
                          {locked && <Lock className="h-3 w-3 shrink-0" />}
                          <span className="truncate">{l.description || <span className="text-muted-foreground italic">(no description)</span>}</span>
                          {locked && (
                            <span className="shrink-0 text-[10px] uppercase tracking-wider border rounded px-1 py-0.5">Invoiced</span>
                          )}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{l.quantity}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(l.unit_price, currency)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{l.discount}%</td>
                      <td className="px-3 py-2 text-right tabular-nums">{l.vat_rate}%</td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold">{formatMoney(t.total, currency)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
