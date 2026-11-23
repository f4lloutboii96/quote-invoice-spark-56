import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileText, Receipt, Save, Loader2, Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CustomerPicker } from "@/components/customer-picker";
import { LineItemsEditor } from "@/components/line-items-editor";
import { documentTotals } from "@/lib/calc";
import { formatMoney, formatDate } from "@/lib/format";
import { useProfile } from "@/hooks/use-profile";
import { useOrg } from "@/hooks/use-org";
import {
  fetchJobDocuments,
  generateJobDocument,
  regenerateDocumentPdf,
  saveJob,
  JOB_STATUS_LABEL,
  computeJobStatus,
  uninvoicedLines,

  type JobRow,
  type JobStatus,
} from "@/lib/jobs";

function emptyJob(): JobRow {
  return {
    number: null,
    title: "",
    customer_id: null,
    description: "",
    site_address: "",
    scheduled_date: null,
    customer_order_number: null,
    status: "open",
    notes: "",
    line_items: [],
  };
}

export function JobWorkspace({ initial }: { initial?: JobRow }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: profile } = useProfile();
  const { can } = useOrg();
  const currency = profile?.currency ?? "GBP";
  const [job, setJob] = useState<JobRow>(initial ?? emptyJob());
  const [busy, setBusy] = useState<null | "save" | "proforma" | "invoice">(null);
  const [savedIds, setSavedIds] = useState<string[]>(() => (initial?.line_items ?? []).map((l) => l.id));

  useEffect(() => {
    if (initial) {
      setJob(initial);
      setSavedIds(initial.line_items.map((l) => l.id));
    }
  }, [initial]);

  const totals = useMemo(() => documentTotals(job.line_items), [job.line_items]);
  const derivedStatus = useMemo(() => computeJobStatus(job.line_items), [job.line_items]);
  const pendingLines = useMemo(() => uninvoicedLines(job.line_items), [job.line_items]);
  const nothingToInvoice = pendingLines.length === 0;


  const docsQuery = useQuery({
    queryKey: ["job-docs", job.id],
    queryFn: () => job.id ? fetchJobDocuments(job.id) : Promise.resolve([]),
    enabled: !!job.id,
  });

  async function handleSave() {
    setBusy("save");
    try {
      const saved = await saveJob(job);
      setSavedIds(saved.line_items.map((l) => l.id));
      toast.success(`Job ${saved.number} saved`);
      qc.invalidateQueries({ queryKey: ["jobs"] });
      navigate({ to: "/jobs" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setBusy(null);
    }
  }

  async function handleGenerate(kind: "quote" | "invoice") {
    if (!job.customer_id) {
      toast.error("Select a customer first");
      return;
    }
    if (job.line_items.length === 0) {
      toast.error("Add at least one work line");
      return;
    }
    setBusy(kind === "quote" ? "proforma" : "invoice");
    try {
      const { documentNumber } = await generateJobDocument(job, kind);
      toast.success(`${kind === "quote" ? "Pro-forma" : "Invoice"} ${documentNumber} generated`);
      qc.invalidateQueries({ queryKey: ["jobs"] });
      qc.invalidateQueries({ queryKey: ["quotes"] });
      qc.invalidateQueries({ queryKey: ["invoices"] });
      navigate({ to: "/jobs" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to generate document");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Job</div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight truncate">
            {job.number ? `#${job.number}` : "New Job"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {job.number ? "" : "Number allocated on first save or document generation."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => handleGenerate("quote")}
            disabled={busy !== null || nothingToInvoice}
            title={nothingToInvoice ? "No open work lines are ticked for the next document" : undefined}
          >
            {busy === "proforma" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <FileText className="h-4 w-4 mr-2" />}
            Generate Pro-forma
          </Button>
          <Button
            variant="outline"
            onClick={() => handleGenerate("invoice")}
            disabled={busy !== null || nothingToInvoice}
            title={nothingToInvoice ? "No open work lines are ticked for the next document" : undefined}
          >
            {busy === "invoice" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Receipt className="h-4 w-4 mr-2" />}
            Generate Invoice
          </Button>

          <Button onClick={handleSave} disabled={busy !== null}>
            {busy === "save" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Save
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Job Number" value={job.number ?? "—"} />
        <StatCard label="Status" value={JOB_STATUS_LABEL[derivedStatus]} />
        <StatCard label="Scheduled" value={job.scheduled_date ? formatDate(job.scheduled_date) : "—"} />
        <StatCard label="Total" value={formatMoney(totals.total, currency)} dark />
      </div>

      <Tabs defaultValue="details" className="w-full">
        <TabsList>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="documents" disabled={!job.id}>
            Documents{docsQuery.data ? ` (${docsQuery.data.length})` : ""}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="details" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="p-4 rounded-2xl border bg-card space-y-4">
              <div className="space-y-2">
                <Label>Customer</Label>
                <CustomerPicker value={job.customer_id} onChange={(v) => setJob({ ...job, customer_id: v })} />
              </div>
              <div className="min-w-0 space-y-2">
                <Label htmlFor="customer-order-number">Customer Order Number</Label>
                <Input id="customer-order-number" value={job.customer_order_number ?? ""} disabled={!can("jobs", true)} onChange={(e) => setJob({ ...job, customer_order_number: e.target.value || null })} />
              </div>
              <div className="min-w-0 space-y-2">
                <Label>Scheduled date</Label>
                <Input type="date" className="w-full h-10" value={job.scheduled_date ?? ""} onChange={(e) => setJob({ ...job, scheduled_date: e.target.value || null })} />
              </div>
            </div>

            <div className="p-4 rounded-2xl border bg-card space-y-4">
              <div className="space-y-2">
                <Label>Site address</Label>
                <Textarea rows={3} value={job.site_address ?? ""} onChange={(e) => setJob({ ...job, site_address: e.target.value })} placeholder="Where the work is happening" />
              </div>
              <div className="space-y-2">
                <Label>Internal notes</Label>
                <Textarea rows={3} value={job.notes ?? ""} onChange={(e) => setJob({ ...job, notes: e.target.value })} placeholder="Only visible to you" />
              </div>
            </div>
          </div>


          <div className="p-4 rounded-2xl border bg-card space-y-3">
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Work Lines</div>
            <LineItemsEditor items={job.line_items} onChange={(items) => setJob({ ...job, line_items: items })} currency={currency} savedIds={savedIds} />
          </div>
        </TabsContent>


        <TabsContent value="documents">
          <div className="rounded-2xl border bg-card overflow-hidden">
            {(docsQuery.data ?? []).length === 0 ? (
              <div className="p-8 text-sm text-muted-foreground text-center">
                No documents yet. Generate a Pro-forma or Invoice to build the audit trail.
              </div>
            ) : (
              (docsQuery.data ?? []).map((d) => (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 p-4 border-b last:border-b-0">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{d.kind} · {d.number}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatDate(d.created_at)} · Job #{job.number}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="font-semibold">{formatMoney(d.total, currency)}</div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        try {
                          await regenerateDocumentPdf(d, job.number);
                        } catch (e) {
                          toast.error(e instanceof Error ? e.message : "Failed");
                        }
                      }}
                    >
                      <Download className="h-4 w-4 mr-2" /> PDF
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function StatCard({ label, value, dark }: { label: string; value: string; dark?: boolean }) {
  return (
    <div className={`p-4 rounded-2xl border ${dark ? "bg-foreground text-background" : "bg-card"}`}>
      <div className={`text-xs ${dark ? "text-background/60" : "text-muted-foreground"}`}>{label}</div>
      <div className="text-lg font-bold tracking-tight mt-1 truncate">{value}</div>
    </div>
  );
}

export async function loadJob(id: string): Promise<JobRow | null> {
  const { data, error } = await supabase.from("jobs").select("*").eq("id", id).maybeSingle();
  if (error || !data) return null;
  const r = data as Record<string, unknown>;
  return {
    id: r.id as string,
    number: (r.number as string) ?? null,
    title: (r.title as string) ?? "",
    customer_id: (r.customer_id as string) ?? null,
    description: (r.description as string) ?? null,
    site_address: (r.site_address as string) ?? null,
    scheduled_date: (r.scheduled_date as string) ?? null,
    customer_order_number: (r.customer_order_number as string) ?? null,
    status: (r.status as JobStatus) ?? "open",
    notes: (r.notes as string) ?? null,
    line_items: (r.line_items as never) ?? [],
  };
}
