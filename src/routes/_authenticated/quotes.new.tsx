import { createFileRoute } from "@tanstack/react-router";
import { DocumentEditor } from "@/components/document-editor";

export const Route = createFileRoute("/_authenticated/quotes/new")({ component: () => <DocumentEditor kind="quote" /> });
