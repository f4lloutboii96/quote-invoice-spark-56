import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Briefcase, FileText, Receipt, Users } from "lucide-react";

interface Result {
  type: "customer" | "quote" | "invoice" | "job";
  id: string;
  jobId?: string | null;
  primary: string;
  secondary?: string;
}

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
        const [jobs, c, qs, iv] = await Promise.all([
          supabase.from("jobs").select("id,number,title,customer:customers(name,company)").order("updated_at", { ascending: false }).limit(6),
          supabase.from("customers").select("id,name,company").order("updated_at", { ascending: false }).limit(4),
          supabase.from("quotes").select("id,number,job_id").order("updated_at", { ascending: false }).limit(4),
          supabase.from("invoices").select("id,number,job_id").order("updated_at", { ascending: false }).limit(4),
        ]);
        if (cancelled) return;
        setResults([
          ...(jobs.data ?? []).map((x) => {
            const cust = (x as unknown as { customer: { name?: string; company?: string } | null }).customer;
            return { type: "job" as const, id: x.id, jobId: x.id, primary: `#${x.number ?? "—"} ${x.title || ""}`.trim(), secondary: cust?.company || cust?.name || undefined };
          }),
          ...(c.data ?? []).map((x) => ({ type: "customer" as const, id: x.id, primary: x.name, secondary: x.company ?? undefined })),
          ...(qs.data ?? []).map((x) => ({ type: "quote" as const, id: x.id, jobId: x.job_id, primary: `Pro-forma ${x.number}` })),
          ...(iv.data ?? []).map((x) => ({ type: "invoice" as const, id: x.id, jobId: x.job_id, primary: `Invoice ${x.number}` })),
        ]);
        return;
      }
      const pat = `%${term}%`;
      const [jobs, c, qs, iv] = await Promise.all([
        supabase.from("jobs").select("id,number,title,customer:customers(name,company)").or(`number.ilike.${pat},title.ilike.${pat}`).limit(8),
        supabase.from("customers").select("id,name,company,email,phone,account_code").or(`name.ilike.${pat},company.ilike.${pat},email.ilike.${pat},phone.ilike.${pat},account_code.ilike.${pat}`).limit(6),
        supabase.from("quotes").select("id,number,job_id").ilike("number", pat).limit(6),
        supabase.from("invoices").select("id,number,job_id").ilike("number", pat).limit(6),
      ]);
      if (cancelled) return;
      setResults([
        ...(jobs.data ?? []).map((x) => {
          const cust = (x as unknown as { customer: { name?: string; company?: string } | null }).customer;
          return { type: "job" as const, id: x.id, jobId: x.id, primary: `#${x.number ?? "—"} ${x.title || ""}`.trim(), secondary: cust?.company || cust?.name || undefined };
        }),
        ...(c.data ?? []).map((x) => ({ type: "customer" as const, id: x.id, primary: x.name, secondary: [x.account_code, x.company ?? x.email ?? x.phone].filter(Boolean).join(" · ") || undefined })),
        ...(qs.data ?? []).map((x) => ({ type: "quote" as const, id: x.id, jobId: x.job_id, primary: `Pro-forma ${x.number}`, secondary: x.job_id ? "→ Job" : undefined })),
        ...(iv.data ?? []).map((x) => ({ type: "invoice" as const, id: x.id, jobId: x.job_id, primary: `Invoice ${x.number}`, secondary: x.job_id ? "→ Job" : undefined })),
      ]);
    })();
    return () => { cancelled = true; };
  }, [q, open]);

  function go(r: Result) {
    onOpenChange(false);
    setQ("");
    if (r.type === "customer") navigate({ to: "/customers" });
    else if (r.type === "job") navigate({ to: "/jobs/$id", params: { id: r.id } });
    else if (r.jobId) navigate({ to: "/jobs/$id", params: { id: r.jobId } });
    else if (r.type === "quote") navigate({ to: "/quotes/$id", params: { id: r.id } });
    else navigate({ to: "/invoices/$id", params: { id: r.id } });
  }

  const grouped = {
    job: results.filter((r) => r.type === "job"),
    customer: results.filter((r) => r.type === "customer"),
    quote: results.filter((r) => r.type === "quote"),
    invoice: results.filter((r) => r.type === "invoice"),
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search jobs, customers, invoices…" value={q} onValueChange={setQ} />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        {grouped.job.length > 0 && (
          <CommandGroup heading="Jobs">
            {grouped.job.map((r) => (
              <CommandItem key={`j-${r.id}`} onSelect={() => go(r)}>
                <Briefcase className="mr-2 h-4 w-4" />
                <div className="flex-1 min-w-0"><div className="truncate">{r.primary}</div>{r.secondary && <div className="text-xs text-muted-foreground truncate">{r.secondary}</div>}</div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {grouped.customer.length > 0 && (
          <CommandGroup heading="Customers">
            {grouped.customer.map((r) => (
              <CommandItem key={`c-${r.id}`} onSelect={() => go(r)}>
                <Users className="mr-2 h-4 w-4" />
                <div className="flex-1 min-w-0"><div className="truncate">{r.primary}</div>{r.secondary && <div className="text-xs text-muted-foreground truncate">{r.secondary}</div>}</div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {grouped.quote.length > 0 && (
          <CommandGroup heading="Pro-formas">
            {grouped.quote.map((r) => (
              <CommandItem key={`q-${r.id}`} onSelect={() => go(r)}>
                <FileText className="mr-2 h-4 w-4" />
                <div className="flex-1 min-w-0"><div className="truncate">{r.primary}</div>{r.secondary && <div className="text-xs text-muted-foreground truncate">{r.secondary}</div>}</div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {grouped.invoice.length > 0 && (
          <CommandGroup heading="Invoices">
            {grouped.invoice.map((r) => (
              <CommandItem key={`i-${r.id}`} onSelect={() => go(r)}>
                <Receipt className="mr-2 h-4 w-4" />
                <div className="flex-1 min-w-0"><div className="truncate">{r.primary}</div>{r.secondary && <div className="text-xs text-muted-foreground truncate">{r.secondary}</div>}</div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}
