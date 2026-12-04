# Payment tracking
- [x] Inspect invoice and credit protections.
- [x] Add authorised payment recording without changing document content.
- [x] Show calculated overdue status and payment dates.
- [x] Separate monthly paid/unpaid earnings and preserve credits.
- [x] Verify 11 calculation tests, signed-in payment date save/readback, overdue action, and desktop/mobile graph.
- [ ] Run privileged SQL regression suite and unpaid-to-paid confirmation: blocked by restricted test connection; existing unpaid invoice left unchanged.

# Documents register
- [x] Consolidate navigation into Documents while preserving existing document URLs and workflows.
- [x] Add organisation-scoped register, search, sortable columns, type/date filters, and Excel export.
- [x] Verify 23 tests, nine real organisation documents, all three existing document views, combined filters, genuine filtered Excel download, and desktop/mobile presentation.
# Organisation Logo tab
- [x] Move existing logo controls into the fifth Organisation tab and remove standalone navigation.
- [x] Preserve owner-only management, stored logos, and legacy links.
- [x] Verify signed-in existing logo, rotation preview, legacy redirect, five tabs, and desktop/mobile layout without changing stored data.

# Generated document layout
- [x] Share the three-column header and proportional logo sizing between PDFs and Logo preview.
- [x] Add a single document information strip with saved creator attribution; retain fixed work table and financial panels.
- [x] Verify signed-in invoice, pro-forma and credit downloads, live rotation preview, mobile layout, and 25 calculation/register tests without changing saved data.

# Customer order numbers and internal notes
- [x] Save editable customer order numbers on jobs under existing permissions.
- [x] Snapshot the order reference on each generated document and fit it into the existing information bar.
- [x] Exclude job internal notes from all customer-facing documents and previews.
- [x] Verify signed-in save/reopen/clear and 32 tests including real invoice, pro-forma and credit PDF output.
- [ ] Generate live documents from a real job: held back because generated documents are permanent records in your organisation.

# Platform administration
- [x] Add independent Admin001 authentication, secure bootstrap, forced password change, rate limits and expiring sessions.
- [x] Add server-authorised cross-organisation inspection and audited record management with safe deletion and restoration.
- [x] Add administration navigation, searchable lists, record inspection, account controls, file access and audit history.
- [x] Test administrator sign-in, first-login restriction, ordinary-user rejection, audit and referential-integrity rules; preserve existing records.
