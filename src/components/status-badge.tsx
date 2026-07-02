import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const MAP: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  sent: "bg-foreground text-background",
  accepted: "bg-[color:var(--color-success)] text-[color:var(--color-success-foreground)]",
  paid: "bg-[color:var(--color-success)] text-[color:var(--color-success-foreground)]",
  declined: "bg-destructive text-destructive-foreground",
  cancelled: "bg-destructive text-destructive-foreground",
  overdue: "bg-destructive text-destructive-foreground",
  expired: "bg-[color:var(--color-warning)] text-[color:var(--color-warning-foreground)]",
  pending: "bg-[color:var(--color-warning)] text-[color:var(--color-warning-foreground)]",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge className={cn("capitalize border-0", MAP[status] ?? "bg-muted text-muted-foreground")}>{status}</Badge>;
}
