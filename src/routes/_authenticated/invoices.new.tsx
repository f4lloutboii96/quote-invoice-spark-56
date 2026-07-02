import { createFileRoute } from "@tanstack/react-router";
import { DocumentEditor } from "@/components/document-editor";

export const Route = createFileRoute("/_authenticated/invoices/new")({ component: () => <DocumentEditor kind="invoice" /> });
