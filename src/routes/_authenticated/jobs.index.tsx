import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Search, Briefcase } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { JOB_STATUS_LABEL, computeJobStatus, type JobStatus } from "@/lib/jobs";
import type { LineItem } from "@/lib/calc";

export const Route = createFileRoute("/_authenticated/jobs/")({
  head: () => ({ meta: [
    { title: "Jobs · TradeLedger" }, { name: "description", content: "Track your open and invoiced trade jobs." },
    { property: "og:title", content: "Jobs · TradeLedger" }, { property: "og:description", content: "Your organisation's jobs and work." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: JobsList,
});

interface JobListRow {
  id: string;
  number: string | null;
  title: string;
  status: JobStatus;
  line_items: LineItem[] | null;
  scheduled_date: string | null;
  updated_at: string;
  customer: { name: string | null; company: string | null } | null;
}

function JobsList() {
  const [q, setQ] = useState("");
  const { data = [] } = useQuery({
    queryKey: ["jobs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jobs")
        .select("id,number,title,status,line_items,scheduled_date,updated_at,customer:customers(name,company)")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as JobListRow[];
    },
  });

  const filtered = data.filter((j) => {
    const term = q.trim().toLowerCase();
    if (!term) return true;
    return [j.number, j.title, j.customer?.name, j.customer?.company]
      .some((x) => x?.toLowerCase().includes(term));
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">Jobs</h1>
          <p className="text-sm text-muted-foreground mt-1">{data.length} total</p>
        </div>
        <Button asChild>
          <Link to="/jobs/new"><Plus className="h-4 w-4 mr-2" /> New job</Link>
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search job number, title, customer…" className="pl-9 h-11" />
      </div>

      <div className="rounded-2xl border bg-card overflow-hidden">
        {filtered.map((j) => (
          <Link
            key={j.id}
            to="/jobs/$id"
            params={{ id: j.id }}
            className="flex items-center justify-between gap-3 p-4 border-b last:border-b-0 hover:bg-muted/50 transition"
          >
            <div className="min-w-0 flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-muted grid place-items-center shrink-0">
                <Briefcase className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="font-semibold truncate">
                  {j.number ? `Job #${j.number}` : "New job"}
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {j.customer?.company || j.customer?.name || "No customer"}
                  {j.scheduled_date ? ` · ${formatDate(j.scheduled_date)}` : ""}
                </div>
              </div>
            </div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground shrink-0">
              {JOB_STATUS_LABEL[computeJobStatus(j.line_items ?? [])]}
            </div>
          </Link>
        ))}
        {filtered.length === 0 && (
          <div className="p-12 text-center text-sm text-muted-foreground">
            No jobs yet. <Link to="/jobs/new" className="underline">Create your first job</Link>.
          </div>
        )}
      </div>
    </div>
  );
}
