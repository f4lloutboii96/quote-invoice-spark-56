export const ADMIN_SECTIONS = ['organisations', 'users', 'customers', 'jobs', 'documents', 'platform'] as const;
export type AdminSection = typeof ADMIN_SECTIONS[number];
export type AdminRecord = Record<string, unknown>;
export const ADMIN_TABLES = ['organisations', 'profiles', 'customers', 'jobs', 'invoices', 'quotes', 'credit_notes', 'organisation_members', 'organisation_permissions', 'organisation_join_codes', 'organisation_logo_versions', 'platform_organisation_status'] as const;
export const SECTION_LABELS: Record<AdminSection, string> = { organisations: 'Organisations', users: 'User Accounts', customers: 'Customers', jobs: 'Jobs', documents: 'Documents', platform: 'Platform Administration' };
export const SECTION_TABLES: Record<AdminSection, readonly string[]> = { organisations: ['organisations'], users: ['users','profiles'], customers: ['customers'], jobs: ['jobs'], documents: ['invoices','quotes','credit_notes'], platform: ['platform_admin_audit','organisation_members','organisation_permissions','organisation_join_codes','organisation_logo_versions','platform_organisation_status','platform_admin_archives','files'] };
export function recordLabel(row: AdminRecord) { return String(row['name'] || row['number'] || row['email'] || row['username'] || row['title'] || row['id'] || row['record_id'] || 'Record'); }
export function filterRecords(rows: AdminRecord[], search: string, org: string) {
  const term = search.toLowerCase().trim();
  return rows.filter((r) => (!org || r['org_id'] === org || r['id'] === org) && (!term || JSON.stringify(r).toLowerCase().includes(term)));
}
