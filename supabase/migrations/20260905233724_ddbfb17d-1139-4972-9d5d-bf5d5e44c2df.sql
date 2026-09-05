-- Internal helpers and trigger functions: not callable through the API at all
REVOKE ALL ON FUNCTION public.guard_org_logo_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stamp_logo_version() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_member_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_owner_permissions() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_organisation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_credit_note_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_finalised_document_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stamp_org_id() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.seed_org_permissions(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.has_org_perm(perm_category, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_org_owner() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_org_id() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_org_role() FROM PUBLIC, anon, authenticated;

-- App RPCs: signed-in users only, never anonymous
REVOKE ALL ON FUNCTION public.create_invoice_credit(uuid, jsonb, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.generate_job_invoice(uuid, date, date, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.generate_join_code(org_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_organisation(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.next_org_number(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.org_members_directory() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_invoice_credit(uuid, jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_job_invoice(uuid, date, date, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_join_code(org_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_organisation(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.next_org_number(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.org_members_directory() TO authenticated;