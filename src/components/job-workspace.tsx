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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CustomerPicker } from "@/components/customer-picker";
import { LineItemsEditor } from "@/components/line-items-editor";
import { documentTotals } from "@/lib/calc";
import { formatMoney, formatDate } from "@/lib/format";
import { useProfile } from "@/hooks/use-profile";
import {
  fetchJobDocuments,
  generateJobDocument,
  regenerateDocumentPdf,
  saveJob,
  JOB_STATUS_LABEL,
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
    status: "draft",
    notes: "",
    line_items: [],
  };
}

export function JobWorkspace({ initial }: { initial?: JobRow }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: profile } = useProfile();
  const currency = profile?.currency ?? "GBP";
  const [job, setJob] = useState<JobRow>(initial ?? emptyJob());
  const [busy, setBusy] = useState<null | "save" | "proforma" | "invoice">(null);

  useEffect(() => {
    if (initial) setJob(initial);
  }, [initial]);

  const totals = useMemo(() => documentTotals(job.line_items), [job.line_items]);

  const docsQuery = useQuery({
    queryKey: ["job-docs", job.id],
    queryFn: () => fetchJobDocuments(job.id!),
    enabled: !!job.id,
  });

  async function handleSave() {
    if (!job.title.trim()) {
      toast.error("Give the job a title");
      return;
    }
    setBusy("save");
    try {
      const saved = await saveJob(job);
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
    if (!job.title.trim()) {
      toast.error("Give the job a title before generating documents");
      return;
    }
    if (!job.customer_id) {
      toast.error("Select a customer first");
      return;
    }
    if (job.line_items.length === 0) {
      toast.error("Add at least one line item");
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
          <Button variant="outline" onClick={() => handleGenerate("quote")} disabled={busy !== null}>
            {busy === "proforma" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <FileText className="h-4 w-4 mr-2" />}
            Generate Pro-forma
          </Button>
          <Button variant="outline" onClick={() => handleGenerate("invoice")} disabled={busy !== null}>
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
        <StatCard label="Status" value={JOB_STATUS_LABEL[job.status]} />
        <StatCard label="Scheduled" value={job.scheduled_date ? formatDate(job.scheduled_date) : "—"} />
        <StatCard label="Total" value={formatMoney(totals.total, currency)} dark />
      </div>

      <Tabs defaultValue="details" className="w-full">
        <TabsList>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="items">Line Items</TabsTrigger>
          <TabsTrigger value="documents" disabled={!job.id}>
            Documents{docsQuery.data ? ` (${docsQuery.data.length})` : ""}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="details" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="p-4 rounded-2xl border bg-card space-y-3">
              <div>
                <Label>Job title</Label>
                <Input value={job.title} onChange={(e) => setJob({ ...job, title: e.target.value })} placeholder="Bathroom refit, van service…" />
              </div>
              <div>
                <Label>Customer</Label>
                <CustomerPicker value={job.customer_id} onChange={(v) => setJob({ ...job, customer_id: v })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Status</Label>
                  <Select value={job.status} onValueChange={(v) => setJob({ ...job, status: v as JobStatus })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(Object.keys(JOB_STATUS_LABEL) as JobStatus[]).map((s) => (
                        <SelectItem key={s} value={s}>{JOB_STATUS_LABEL[s]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Scheduled date</Label>
                  <Input type="date" value={job.scheduled_date ?? ""} onChange={(e) => setJob({ ...job, scheduled_date: e.target.value || null })} />
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl border bg-card space-y-3">
              <div>
                <Label>Site address</Label>
                <Textarea rows={3} value={job.site_address ?? ""} onChange={(e) => setJob({ ...job, site_address: e.target.value })} placeholder="Where the work is happening" />
              </div>
              <div>
                <Label>Description of work</Label>
                <Textarea rows={4} value={job.description ?? ""} onChange={(e) => setJob({ ...job, description: e.target.value })} />
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl border bg-card">
            <Label>Internal notes</Label>
            <Textarea rows={3} value={job.notes ?? ""} onChange={(e) => setJob({ ...job, notes: e.target.value })} placeholder="Only visible to you" />
          </div>
        </TabsContent>

        <TabsContent value="items">
          <div className="p-4 rounded-2xl border bg-card">
            <LineItemsEditor items={job.line_items} onChange={(items) => setJob({ ...job, line_items: items })} currency={currency} />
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
    status: (r.status as JobStatus) ?? "draft",
    notes: (r.notes as string) ?? null,
    line_items: (r.line_items as never) ?? [],
  };
}
