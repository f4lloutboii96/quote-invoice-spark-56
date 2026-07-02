import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { FileText, Receipt, Users } from "lucide-react";

interface Result { type: "customer" | "quote" | "invoice"; id: string; primary: string; secondary?: string; }

export function GlobalSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    const term = q.trim();
    let cancelled = false;
    (async () => {
      if (!term) {
        const [c, qs, iv] = await Promise.all([
          supabase.from("customers").select("id,name,company").order("updated_at", { ascending: false }).limit(5),
          supabase.from("quotes").select("id,number,status").order("updated_at", { ascending: false }).limit(5),
          supabase.from("invoices").select("id,number,status").order("updated_at", { ascending: false }).limit(5),
        ]);
        if (cancelled) return;
        setResults([
          ...(c.data ?? []).map((x) => ({ type: "customer" as const, id: x.id, primary: x.name, secondary: x.company ?? undefined })),
          ...(qs.data ?? []).map((x) => ({ type: "quote" as const, id: x.id, primary: `Quote ${x.number}`, secondary: x.status })),
          ...(iv.data ?? []).map((x) => ({ type: "invoice" as const, id: x.id, primary: `Invoice ${x.number}`, secondary: x.status })),
        ]);
        return;
      }
      const pat = `%${term}%`;
      const [c, qs, iv] = await Promise.all([
        supabase.from("customers").select("id,name,company,email").or(`name.ilike.${pat},company.ilike.${pat},email.ilike.${pat}`).limit(8),
        supabase.from("quotes").select("id,number,status").ilike("number", pat).limit(8),
        supabase.from("invoices").select("id,number,status").ilike("number", pat).limit(8),
      ]);
      if (cancelled) return;
      setResults([
        ...(c.data ?? []).map((x) => ({ type: "customer" as const, id: x.id, primary: x.name, secondary: x.company ?? x.email ?? undefined })),
        ...(qs.data ?? []).map((x) => ({ type: "quote" as const, id: x.id, primary: `Quote ${x.number}`, secondary: x.status })),
        ...(iv.data ?? []).map((x) => ({ type: "invoice" as const, id: x.id, primary: `Invoice ${x.number}`, secondary: x.status })),
      ]);
    })();
    return () => { cancelled = true; };
  }, [q, open]);

  function go(r: Result) {
    onOpenChange(false);
    setQ("");
    if (r.type === "customer") navigate({ to: "/customers" });
    else if (r.type === "quote") navigate({ to: "/quotes/$id", params: { id: r.id } });
    else navigate({ to: "/invoices/$id", params: { id: r.id } });
  }

  const grouped = {
    customer: results.filter((r) => r.type === "customer"),
    quote: results.filter((r) => r.type === "quote"),
    invoice: results.filter((r) => r.type === "invoice"),
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search…" value={q} onValueChange={setQ} />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        {grouped.customer.length > 0 && (
          <CommandGroup heading="Customers">
            {grouped.customer.map((r) => (
              <CommandItem key={r.id} onSelect={() => go(r)}>
                <Users className="h-4 w-4 mr-2" /> {r.primary}
                {r.secondary && <span className="ml-2 text-xs text-muted-foreground">{r.secondary}</span>}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {grouped.quote.length > 0 && (
          <CommandGroup heading="Quotes">
            {grouped.quote.map((r) => (
              <CommandItem key={r.id} onSelect={() => go(r)}>
                <FileText className="h-4 w-4 mr-2" /> {r.primary}
                {r.secondary && <span className="ml-2 text-xs text-muted-foreground capitalize">{r.secondary}</span>}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {grouped.invoice.length > 0 && (
          <CommandGroup heading="Invoices">
            {grouped.invoice.map((r) => (
              <CommandItem key={r.id} onSelect={() => go(r)}>
                <Receipt className="h-4 w-4 mr-2" /> {r.primary}
                {r.secondary && <span className="ml-2 text-xs text-muted-foreground capitalize">{r.secondary}</span>}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}
