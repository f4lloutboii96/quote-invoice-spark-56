import { createFileRoute } from "@tanstack/react-router";
import { JobWorkspace } from "@/components/job-workspace";

export const Route = createFileRoute("/_authenticated/jobs/new")({
  component: () => <JobWorkspace />,
});
