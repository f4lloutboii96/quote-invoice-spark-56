import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/status-badge";
import { useOrg } from "@/hooks/use-org";
import { formatDate, formatMoney } from "@/lib/format";
import { filterAndSortDocuments, REGISTER_COLUMNS, type SortColumn } from "@/lib/document-register";
import { fetchDocumentRegister } from "@/lib/document-register-data";
import { exportDocuments } from "@/lib/document-register-export";

export const Route = createFileRoute("/_authenticated/documents")({
  head: () => ({ meta: [
    { title: "Documents Register · TradeLedger" },
    { name: "description", content: "Search, filter and export your organisation's invoices, pro-formas and credit notes." },
    { property: "og:title", content: "Documents Register · TradeLedger" },
    { property: "og:description", content: "All TradeLedger documents in one searchable register with Excel export." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: DocumentsPage,
});

function DocumentsPage() {
  const { org, error: orgError, isLoading: orgLoading } = useOrg();
  const [type, setType] = useState("all");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortColumn>("date");
  const [direction, setDirection] = useState<"asc" | "desc">("desc");
  const [exporting, setExporting] = useState(false);
  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ["document-register", org?.id],
    enabled: !!org,
    refetchInterval: 60_000,
    queryFn: () => {
      if (!org) throw new Error("No organisation is available.");
      return fetchDocumentRegister(org.id);
    },
  });
  const invalidRange = !!start && !!end && start > end;
  const rows = invalidRange ? [] : filterAndSortDocuments(data, { type, start, end, search }, sort, direction);
  const currency = org?.currency ?? "GBP";
  const loading = orgLoading || isLoading;
  const loadError = orgError || error;
  function changeSort(column: SortColumn) {
    if (sort === column) setDirection(direction === "asc" ? "desc" : "asc");
    else { setSort(column); setDirection("asc"); }
  }
  async function download() {
    setExporting(true);
    try { await exportDocuments(rows, currency); }
    catch { toast.error("Could not export documents. Please try again."); }
    finally { setExporting(false); }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl md:text-3xl font-black">Documents</h1>
        <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">{rows.length} of {data.length}</span>
      </div>
      <div className="sticky top-16 z-20 bg-background border-b pb-4 pt-1 flex flex-wrap items-end gap-3">
        <div className="space-y-1.5 w-full sm:w-44">
          <Label htmlFor="document-type">Document Type</Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger id="document-type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Documents</SelectItem>
              <SelectItem value="Invoice">Invoices</SelectItem>
              <SelectItem value="Pro-forma">Pro-formas</SelectItem>
              <SelectItem value="Credit Note">Credit Notes</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 flex-1 min-w-36 sm:flex-none sm:w-40">
          <Label htmlFor="documents-start">Start Date</Label>
          <Input id="documents-start" type="date" value={start} max={end || undefined} onChange={e => setStart(e.target.value)} />
        </div>
        <div className="space-y-1.5 flex-1 min-w-36 sm:flex-none sm:w-40">
          <Label htmlFor="documents-end">End Date</Label>
          <Input id="documents-end" type="date" value={end} min={start || undefined} onChange={e => setEnd(e.target.value)} />
        </div>
        {(start || end) && <Button variant="ghost" size="icon" title="Clear date filter" aria-label="Clear date filter" onClick={() => { setStart(""); setEnd(""); }}><X className="h-4 w-4" /></Button>}
        <div className="relative flex-1 min-w-44">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input aria-label="Search documents" placeholder="Search documents…" value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Button onClick={download} disabled={exporting || loading || !!loadError || !rows.length}>
          <Download className="h-4 w-4 mr-2" />{exporting ? "Exporting…" : "Export to Excel"}
        </Button>
        {invalidRange && <p role="alert" className="w-full text-sm text-destructive">End Date must be on or after Start Date.</p>}
      </div>
      {loadError ? (
        <div role="alert" className="py-6 space-y-3">
          <p className="text-destructive text-sm">{loadError.message}</p>
          <Button variant="outline" onClick={() => refetch()}>Try again</Button>
        </div>
      ) : (
        <div className="border rounded-md overflow-auto max-h-[65vh]" aria-label="Documents register">
          <table className="w-full min-w-[1150px] text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-muted">
              <tr>{REGISTER_COLUMNS.map(column => (
                <th key={column.key} scope="col" aria-sort={sort === column.key ? direction === "asc" ? "ascending" : "descending" : "none"} className="border-b border-r last:border-r-0 px-2 py-1 text-left whitespace-nowrap">
                  <Button variant="ghost" size="sm" onClick={() => changeSort(column.key)} className={`w-full h-8 px-0 text-xs gap-1.5 ${column.numeric ? "justify-end" : "justify-start"}`}>
                    {column.label}{sort !== column.key ? <ArrowUpDown className="h-3 w-3 text-muted-foreground" /> : direction === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
                  </Button>
                </th>
              ))}</tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={`${row.type}-${row.id}`} className="border-b last:border-b-0 even:bg-muted/30 hover:bg-accent">
                  <td className="px-3 py-2.5 border-r tabular-nums whitespace-nowrap">{row.jobNumber || "—"}</td>
                  <td className="px-3 py-2.5 border-r font-semibold whitespace-nowrap">
                    {row.type === "Invoice" ? <Link to="/invoices/$id" params={{ id: row.id }} className="underline underline-offset-4">{row.number}</Link> : row.type === "Pro-forma" ? <Link to="/quotes/$id" params={{ id: row.id }} className="underline underline-offset-4">{row.number}</Link> : <Link to="/credit-notes/$id" params={{ id: row.id }} className="underline underline-offset-4">{row.number}</Link>}
                  </td>
                  <td className="px-3 py-2.5 border-r whitespace-nowrap">{row.type}</td>
                  <td className="px-3 py-2.5 border-r min-w-40">{row.customerName || "—"}</td>
                  <td className="px-3 py-2.5 border-r whitespace-nowrap">{formatDate(row.date)}</td>
                  <td className="px-3 py-2.5 border-r text-right tabular-nums whitespace-nowrap">{formatMoney(row.net, currency)}</td>
                  <td className="px-3 py-2.5 border-r text-right tabular-nums whitespace-nowrap">{formatMoney(row.vat, currency)}</td>
                  <td className="px-3 py-2.5 border-r text-right tabular-nums whitespace-nowrap font-semibold">{formatMoney(row.total, currency)}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{row.paymentStatus ? <StatusBadge status={row.paymentStatus} /> : <span className="text-muted-foreground">—</span>}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={9} className="py-12 text-center text-muted-foreground">{loading ? "Loading documents…" : invalidRange ? "Choose a valid date range." : data.length ? "No documents match these filters." : "No documents yet."}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}