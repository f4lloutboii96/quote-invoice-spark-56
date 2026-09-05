-- 1. Organisation-level logo configuration
ALTER TABLE public.organisations
  ADD COLUMN IF NOT EXISTS logo_rotation integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS logo_crop jsonb,
  ADD COLUMN IF NOT EXISTS logo_width_mm numeric NOT NULL DEFAULT 22,
  ADD COLUMN IF NOT EXISTS logo_greyscale boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS logo_version_id uuid;

-- 2. Immutable history of logo versions
CREATE TABLE IF NOT EXISTS public.organisation_logo_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  rotation integer NOT NULL DEFAULT 0,
  crop jsonb,
  width_mm numeric NOT NULL DEFAULT 22,
  greyscale boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.organisation_logo_versions TO authenticated;
GRANT ALL ON public.organisation_logo_versions TO service_role;

ALTER TABLE public.organisation_logo_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org members read logo versions"
  ON public.organisation_logo_versions FOR SELECT TO authenticated
  USING (org_id = public.current_org_id());

CREATE POLICY "owner creates logo versions"
  ON public.organisation_logo_versions FOR INSERT TO authenticated
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_owner());

ALTER TABLE public.organisations
  ADD CONSTRAINT organisations_logo_version_fkey
  FOREIGN KEY (logo_version_id) REFERENCES public.organisation_logo_versions(id);

-- 3. Only the business owner may change logo configuration
CREATE OR REPLACE FUNCTION public.guard_org_logo_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.logo_url IS DISTINCT FROM OLD.logo_url
      OR NEW.logo_rotation IS DISTINCT FROM OLD.logo_rotation
      OR NEW.logo_crop IS DISTINCT FROM OLD.logo_crop
      OR NEW.logo_width_mm IS DISTINCT FROM OLD.logo_width_mm
      OR NEW.logo_greyscale IS DISTINCT FROM OLD.logo_greyscale
      OR NEW.logo_version_id IS DISTINCT FROM OLD.logo_version_id)
     AND NOT public.is_org_owner() THEN
    RAISE EXCEPTION 'Only the Business Owner can manage the business logo';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS organisations_logo_guard ON public.organisations;
CREATE TRIGGER organisations_logo_guard
  BEFORE UPDATE ON public.organisations
  FOR EACH ROW EXECUTE FUNCTION public.guard_org_logo_change();

-- 4. Snapshot the active logo version onto generated documents
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS logo_version_id uuid REFERENCES public.organisation_logo_versions(id);
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS logo_version_id uuid REFERENCES public.organisation_logo_versions(id);
ALTER TABLE public.credit_notes ADD COLUMN IF NOT EXISTS logo_version_id uuid REFERENCES public.organisation_logo_versions(id);

CREATE OR REPLACE FUNCTION public.stamp_logo_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_org uuid;
BEGIN
  IF NEW.logo_version_id IS NULL THEN
    v_org := COALESCE(NEW.org_id, public.current_org_id());
    IF v_org IS NOT NULL THEN
      SELECT logo_version_id INTO NEW.logo_version_id FROM public.organisations WHERE id = v_org;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS invoices_logo_stamp ON public.invoices;
CREATE TRIGGER invoices_logo_stamp BEFORE INSERT ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.stamp_logo_version();

DROP TRIGGER IF EXISTS quotes_logo_stamp ON public.quotes;
CREATE TRIGGER quotes_logo_stamp BEFORE INSERT ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.stamp_logo_version();

DROP TRIGGER IF EXISTS credit_notes_logo_stamp ON public.credit_notes;
CREATE TRIGGER credit_notes_logo_stamp BEFORE INSERT ON public.credit_notes
  FOR EACH ROW EXECUTE FUNCTION public.stamp_logo_version();

-- 5. Organisation-scoped logo storage: members read, owner writes
DROP POLICY IF EXISTS "logos owner read" ON storage.objects;
DROP POLICY IF EXISTS "logos owner write" ON storage.objects;
DROP POLICY IF EXISTS "logos owner update" ON storage.objects;
DROP POLICY IF EXISTS "logos owner delete" ON storage.objects;

CREATE POLICY "org logos read"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'logos' AND (storage.foldername(name))[1] = public.current_org_id()::text);

CREATE POLICY "org owner uploads logos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'logos' AND (storage.foldername(name))[1] = public.current_org_id()::text AND public.is_org_owner());

CREATE POLICY "org owner updates logos"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'logos' AND (storage.foldername(name))[1] = public.current_org_id()::text AND public.is_org_owner())
  WITH CHECK (bucket_id = 'logos' AND (storage.foldername(name))[1] = public.current_org_id()::text AND public.is_org_owner());

CREATE POLICY "org owner deletes logos"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'logos' AND (storage.foldername(name))[1] = public.current_org_id()::text AND public.is_org_owner());