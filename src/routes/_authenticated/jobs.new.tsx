import { createFileRoute } from "@tanstack/react-router";
import { JobWorkspace } from "@/components/job-workspace";

export const Route = createFileRoute("/_authenticated/jobs/new")({
  head: () => ({ meta: [
    { title: "New Job · TradeLedger" }, { name: "description", content: "Create a trade job with customer details and work lines." },
    { property: "og:title", content: "New Job · TradeLedger" }, { property: "og:description", content: "Start a new job in TradeLedger." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <JobWorkspace />,
});
