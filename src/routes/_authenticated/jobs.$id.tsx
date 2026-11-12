import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { JobWorkspace, loadJob } from "@/components/job-workspace";

export const Route = createFileRoute("/_authenticated/jobs/$id")({
  head: () => ({ meta: [
    { title: "Job Workspace · TradeLedger" }, { name: "description", content: "Manage work lines and documents for your job." },
    { property: "og:title", content: "Job Workspace · TradeLedger" }, { property: "og:description", content: "Job details and generated paperwork." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: JobDetailRoute,
});

function JobDetailRoute() {
  const { id } = useParams({ from: "/_authenticated/jobs/$id" });
  const { data, isLoading } = useQuery({
    queryKey: ["job", id],
    queryFn: () => loadJob(id),
  });
  if (isLoading) return <div className="py-12 flex justify-center"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  if (!data) return <div className="py-12 text-center text-sm text-muted-foreground">Job not found.</div>;
  return <JobWorkspace initial={data} />;
}
