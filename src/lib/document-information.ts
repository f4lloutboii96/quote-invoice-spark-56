import { formatDate } from "./format";

export interface DocumentInformation {
  job_number?: string | null;
  customer_order_number?: string | null;
  number: string;
  generated_date?: string;
  issue_date: string;
  created_by?: string | null;
}

/** Only the document's saved reference is allowed here, never the live job value. */
export function documentInformationFields(doc: DocumentInformation) {
  const order = doc.customer_order_number?.trim();
  return [
    { label: "Job Number", value: doc.job_number, weight: 0.85 },
    ...(order ? [{ label: "Customer Order No.", value: order, weight: 1.65 }] : []),
    { label: "Document Number", value: doc.number, weight: 1.3 },
    { label: "Generation Date", value: formatDate(doc.generated_date || doc.issue_date), weight: 1.15 },
    { label: "Created By", value: doc.created_by, weight: 0.8 },
  ];
}

/** Legacy invoice/pro-forma notes may contain job-only information. Never print them. */
export function customerFacingTerms(doc: { kind: string; terms?: string | null; credit_reason?: string | null }, paymentTerms: string | null) {
  const standardPayment = doc.terms?.trim().match(/^Payment due within (\d+) days of invoice date\.$/i);
  const terms = standardPayment && paymentTerms === `${standardPayment[1]} days` ? null : doc.terms;
  return [doc.kind === "Credit" ? doc.credit_reason : null, terms]
    .filter((value): value is string => !!value?.trim()).join("\n").trim();
}