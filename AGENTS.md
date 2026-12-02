<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Invoice payment recording uses the permission-checked `mark_invoice_paid` RPC and existing status/paid_date fields; immutable document content remains protected by the database trigger.
- Use shared payment helpers for calculated overdue status and monthly paid/unpaid values; credits are recognised once on their own issue date against the linked invoice category.
- The Documents register reads the existing three document tables with organisation-scoped paginated reads; credits resolve their job through the original invoice to preserve relationships without duplicate records.
- Documents filtering and sorting share pure helpers with Excel export; export receives the entire visible result set and loads ExcelJS on demand to avoid loading it during ordinary navigation.

- Organisation logo management lives in one shared component mounted in the Organisation Logo tab; the legacy logo URL redirects there to preserve existing links without duplicating controls.
- PDF headers and the Logo tab preview consume the same millimetre-based drawing scene, so text wrapping, box proportions and image fitting stay identical.
- Printed creator attribution and business identity come from the saved document's user and organisation, never the person downloading it, to preserve authorship and scope.
- Customer order references are captured by an insert trigger on each document and read from that snapshot for printing, so later job edits never rewrite historical references.
- Customer-facing document terms use the shared document-information helper and explicitly named credit reasons, never generic document notes, to prevent legacy internal notes from leaking.
- Platform administrators use independent server-verified accounts and roles, scrypt hashes, HTTP-only session cookies and database-backed rate limits; ordinary organisation accounts can never grant this access.
- Administrative record overrides run only inside the service-role-only session-verifying mutation RPC with transaction-local authorisation, atomic audit entries and dependency checks; ordinary document protections remain unchanged.
- Administration archives are non-destructive management markers; deletion snapshots remain in protected audit history for restoration and referenced records cannot be silently cascaded.
