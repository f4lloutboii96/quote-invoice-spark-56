import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/business-logo")({
  head: () => ({ meta: [
    { title: "Organisation Logo · TradeLedger" },
    { name: "description", content: "Manage your organisation logo in Organisation Management." },
    { property: "og:title", content: "Organisation Logo · TradeLedger" },
    { property: "og:description", content: "Organisation logo settings in TradeLedger." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: BusinessLogoRedirect,
});

function BusinessLogoRedirect() {
  return <Navigate to="/organisation" search={{ tab: "logo" }} replace />;
}
