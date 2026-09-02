REVOKE ALL ON FUNCTION public.prevent_finalised_document_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_credit_note_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_owner_permissions() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.seed_org_permissions(uuid) FROM PUBLIC, anon, authenticated;