-- ENUMS
CREATE TYPE public.org_role AS ENUM ('business_owner','manager','employee','accountant');
CREATE TYPE public.perm_category AS ENUM (
  'organisation_details','user_management','user_numbers','join_codes',
  'customers','jobs','work_lines','documents','invoices','quotes'
);
CREATE TYPE public.member_status AS ENUM ('active','inactive');

-- ORGANISATIONS
CREATE TABLE public.organisations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT '',
  address text,
  phone text,
  email text,
  website text,
  currency text NOT NULL DEFAULT 'GBP',
  vat_registered boolean NOT NULL DEFAULT false,
  vat_number text,
  logo_url text,
  owner_id uuid NOT NULL,
  default_join_role public.org_role NOT NULL DEFAULT 'employee',
  job_counter integer NOT NULL DEFAULT 9999,
  quote_counter integer NOT NULL DEFAULT 0,
  invoice_counter integer NOT NULL DEFAULT 0,
  user_counter integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.organisations TO authenticated;
GRANT ALL ON public.organisations TO service_role;
ALTER TABLE public.organisations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.organisation_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role public.org_role NOT NULL DEFAULT 'employee',
  user_number integer NOT NULL,
  status public.member_status NOT NULL DEFAULT 'active',
  joined_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, user_id),
  UNIQUE (org_id, user_number)
);
CREATE UNIQUE INDEX organisation_members_one_org_per_user ON public.organisation_members (user_id);
GRANT SELECT, INSERT, UPDATE ON public.organisation_members TO authenticated;
GRANT ALL ON public.organisation_members TO service_role;
ALTER TABLE public.organisation_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.organisation_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  role public.org_role NOT NULL,
  category public.perm_category NOT NULL,
  can_view boolean NOT NULL DEFAULT false,
  can_edit boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, role, category)
);
GRANT SELECT, INSERT, UPDATE ON public.organisation_permissions TO authenticated;
GRANT ALL ON public.organisation_permissions TO service_role;
ALTER TABLE public.organisation_permissions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.organisation_join_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  code text NOT NULL,
  role public.org_role NOT NULL DEFAULT 'employee',
  created_by uuid NOT NULL,
  active boolean NOT NULL DEFAULT true,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  used_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX join_codes_active_unique ON public.organisation_join_codes (code) WHERE active;
GRANT SELECT ON public.organisation_join_codes TO authenticated;
GRANT ALL ON public.organisation_join_codes TO service_role;
ALTER TABLE public.organisation_join_codes ENABLE ROW LEVEL SECURITY;

-- PROFILES: personal identity fields
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS first_name text NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_name text NOT NULL DEFAULT '';

-- ORG COLUMNS ON OWNED DATA
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organisations(id) ON DELETE CASCADE;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organisations(id) ON DELETE CASCADE;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organisations(id) ON DELETE CASCADE;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organisations(id) ON DELETE CASCADE;

-- HELPER FUNCTIONS
CREATE OR REPLACE FUNCTION public.current_org_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT org_id FROM public.organisation_members
  WHERE user_id = auth.uid() AND status = 'active' LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.current_org_role()
RETURNS public.org_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.organisation_members
  WHERE user_id = auth.uid() AND status = 'active' LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.is_org_owner()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organisation_members
    WHERE user_id = auth.uid() AND status = 'active' AND role = 'business_owner'
  )
$$;

CREATE OR REPLACE FUNCTION public.has_org_perm(_category public.perm_category, _need_edit boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.org_role; o uuid; v boolean; e boolean;
BEGIN
  SELECT role, org_id INTO r, o FROM public.organisation_members
  WHERE user_id = auth.uid() AND status = 'active' LIMIT 1;
  IF r IS NULL THEN RETURN false; END IF;
  IF r = 'business_owner' THEN RETURN true; END IF;
  SELECT can_view, can_edit INTO v, e FROM public.organisation_permissions
  WHERE org_id = o AND role = r AND category = _category;
  IF v IS NULL THEN RETURN false; END IF;
  RETURN CASE WHEN _need_edit THEN e ELSE (v OR e) END;
END;
$$;

-- DEFAULT PERMISSION MATRIX
CREATE OR REPLACE FUNCTION public.seed_org_permissions(_org uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.organisation_permissions (org_id, role, category, can_view, can_edit)
  SELECT _org, x.role::public.org_role, x.category::public.perm_category, x.v, x.e
  FROM (VALUES
    ('manager','organisation_details',true,false),
    ('manager','user_management',true,false),
    ('manager','user_numbers',false,false),
    ('manager','join_codes',false,false),
    ('manager','customers',true,true),
    ('manager','jobs',true,true),
    ('manager','work_lines',true,true),
    ('manager','documents',true,true),
    ('manager','invoices',true,true),
    ('manager','quotes',true,true),
    ('employee','organisation_details',true,false),
    ('employee','user_management',false,false),
    ('employee','user_numbers',false,false),
    ('employee','join_codes',false,false),
    ('employee','customers',true,false),
    ('employee','jobs',true,true),
    ('employee','work_lines',true,true),
    ('employee','documents',true,false),
    ('employee','invoices',true,false),
    ('employee','quotes',true,false),
    ('accountant','organisation_details',true,false),
    ('accountant','user_management',false,false),
    ('accountant','user_numbers',false,false),
    ('accountant','join_codes',false,false),
    ('accountant','customers',true,false),
    ('accountant','jobs',true,false),
    ('accountant','work_lines',true,false),
    ('accountant','documents',true,true),
    ('accountant','invoices',true,true),
    ('accountant','quotes',true,false)
  ) AS x(role, category, v, e)
  ON CONFLICT (org_id, role, category) DO NOTHING;
$$;

-- ORG CREATION: owner membership + defaults
CREATE OR REPLACE FUNCTION public.handle_new_organisation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.organisations SET user_counter = 1 WHERE id = NEW.id;
  INSERT INTO public.organisation_members (org_id, user_id, role, user_number, status)
  VALUES (NEW.id, NEW.owner_id, 'business_owner', 1, 'active')
  ON CONFLICT (org_id, user_id) DO NOTHING;
  PERFORM public.seed_org_permissions(NEW.id);
  RETURN NEW;
END;
$$;
CREATE TRIGGER organisations_after_insert AFTER INSERT ON public.organisations
FOR EACH ROW EXECUTE FUNCTION public.handle_new_organisation();

CREATE TRIGGER organisations_updated BEFORE UPDATE ON public.organisations
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER organisation_members_updated BEFORE UPDATE ON public.organisation_members
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER organisation_permissions_updated BEFORE UPDATE ON public.organisation_permissions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- STAMP org_id / user_id ON OWNED DATA
CREATE OR REPLACE FUNCTION public.stamp_org_id()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.org_id IS NULL THEN NEW.org_id := public.current_org_id(); END IF;
  IF NEW.org_id IS NULL THEN RAISE EXCEPTION 'You must belong to an organisation first'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER customers_stamp_org BEFORE INSERT ON public.customers FOR EACH ROW EXECUTE FUNCTION public.stamp_org_id();
CREATE TRIGGER jobs_stamp_org BEFORE INSERT ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.stamp_org_id();
CREATE TRIGGER quotes_stamp_org BEFORE INSERT ON public.quotes FOR EACH ROW EXECUTE FUNCTION public.stamp_org_id();
CREATE TRIGGER invoices_stamp_org BEFORE INSERT ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.stamp_org_id();

-- USER NUMBER PROTECTION
CREATE OR REPLACE FUNCTION public.guard_member_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.user_number IS DISTINCT FROM OLD.user_number THEN
    IF NOT (public.is_org_owner() OR public.has_org_perm('user_numbers', true)) THEN
      RAISE EXCEPTION 'Not allowed to change user numbers';
    END IF;
    IF NEW.user_id = auth.uid() AND NOT public.has_org_perm('user_numbers', true) THEN
      RAISE EXCEPTION 'You cannot change your own user number';
    END IF;
  END IF;
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status)
     AND NOT public.has_org_perm('user_management', true) THEN
    RAISE EXCEPTION 'Not allowed to manage users';
  END IF;
  IF OLD.role = 'business_owner' AND NEW.role IS DISTINCT FROM OLD.role
     AND (SELECT owner_id FROM public.organisations WHERE id = OLD.org_id) = OLD.user_id THEN
    RAISE EXCEPTION 'The Business Owner role cannot be removed from the organisation owner';
  END IF;
  IF NEW.org_id IS DISTINCT FROM OLD.org_id OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Membership identity cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER organisation_members_guard BEFORE UPDATE ON public.organisation_members
FOR EACH ROW EXECUTE FUNCTION public.guard_member_update();

-- Business Owner permissions are always full; block edits to that role's rows
CREATE OR REPLACE FUNCTION public.guard_owner_permissions()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.role = 'business_owner' THEN
    RAISE EXCEPTION 'Business Owner permissions cannot be restricted';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER organisation_permissions_guard BEFORE INSERT OR UPDATE ON public.organisation_permissions
FOR EACH ROW EXECUTE FUNCTION public.guard_owner_permissions();

-- JOIN CODES
CREATE OR REPLACE FUNCTION public.generate_join_code(p_role public.org_role DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o uuid; c text; r public.org_role; i int := 0;
BEGIN
  o := public.current_org_id();
  IF o IS NULL THEN RAISE EXCEPTION 'You are not in an organisation'; END IF;
  IF NOT public.has_org_perm('join_codes', true) THEN
    RAISE EXCEPTION 'You do not have permission to generate join codes';
  END IF;
  r := COALESCE(p_role, (SELECT default_join_role FROM public.organisations WHERE id = o));
  IF r = 'business_owner' THEN RAISE EXCEPTION 'Join codes cannot grant Business Owner'; END IF;
  UPDATE public.organisation_join_codes SET active = false WHERE org_id = o AND active;
  LOOP
    i := i + 1;
    c := lpad((floor(random() * 1000000))::int::text, 6, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.organisation_join_codes WHERE code = c AND active);
    IF i > 50 THEN RAISE EXCEPTION 'Could not allocate a join code'; END IF;
  END LOOP;
  INSERT INTO public.organisation_join_codes (org_id, code, role, created_by)
  VALUES (o, c, r, auth.uid());
  RETURN jsonb_build_object('code', c, 'role', r);
END;
$$;

CREATE OR REPLACE FUNCTION public.join_organisation(p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE rec public.organisation_join_codes%ROWTYPE; n int; uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF EXISTS (SELECT 1 FROM public.organisation_members WHERE user_id = uid) THEN
    RAISE EXCEPTION 'You already belong to an organisation';
  END IF;
  SELECT * INTO rec FROM public.organisation_join_codes
  WHERE code = regexp_replace(COALESCE(p_code,''), '\s', '', 'g') AND active AND expires_at > now()
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'That join code is not valid'; END IF;

  UPDATE public.organisations SET user_counter = user_counter + 1
  WHERE id = rec.org_id RETURNING user_counter INTO n;

  INSERT INTO public.organisation_members (org_id, user_id, role, user_number, status)
  VALUES (rec.org_id, uid, rec.role, n, 'active');

  UPDATE public.organisation_join_codes SET used_count = used_count + 1 WHERE id = rec.id;
  RETURN jsonb_build_object('org_id', rec.org_id, 'user_number', n, 'role', rec.role);
END;
$$;

-- ORG DIRECTORY (join of members + profiles, permission-checked)
CREATE OR REPLACE FUNCTION public.org_members_directory()
RETURNS TABLE (
  id uuid, user_id uuid, user_number integer, role public.org_role,
  status public.member_status, first_name text, last_name text, email text, joined_at timestamptz
) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE o uuid;
BEGIN
  o := public.current_org_id();
  IF o IS NULL THEN RETURN; END IF;
  IF NOT public.has_org_perm('user_management', false) THEN
    RETURN QUERY
      SELECT m.id, m.user_id, m.user_number, m.role, m.status,
             p.first_name, p.last_name, p.email, m.joined_at
      FROM public.organisation_members m
      LEFT JOIN public.profiles p ON p.id = m.user_id
      WHERE m.org_id = o AND m.user_id = auth.uid();
    RETURN;
  END IF;
  RETURN QUERY
    SELECT m.id, m.user_id, m.user_number, m.role, m.status,
           p.first_name, p.last_name, p.email, m.joined_at
    FROM public.organisation_members m
    LEFT JOIN public.profiles p ON p.id = m.user_id
    WHERE m.org_id = o
    ORDER BY m.user_number;
END;
$$;

-- RLS POLICIES
CREATE POLICY "org members read organisation" ON public.organisations
FOR SELECT TO authenticated USING (id = public.current_org_id());
CREATE POLICY "create own organisation" ON public.organisations
FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid() AND public.current_org_id() IS NULL);
CREATE POLICY "edit organisation details" ON public.organisations
FOR UPDATE TO authenticated
USING (id = public.current_org_id() AND public.has_org_perm('organisation_details', true))
WITH CHECK (id = public.current_org_id());

CREATE POLICY "read own membership or org members" ON public.organisation_members
FOR SELECT TO authenticated
USING (user_id = auth.uid() OR (org_id = public.current_org_id() AND public.has_org_perm('user_management', false)));
CREATE POLICY "manage org members" ON public.organisation_members
FOR UPDATE TO authenticated
USING (org_id = public.current_org_id() AND (public.has_org_perm('user_management', true) OR public.has_org_perm('user_numbers', true)))
WITH CHECK (org_id = public.current_org_id());

CREATE POLICY "read org permissions" ON public.organisation_permissions
FOR SELECT TO authenticated USING (org_id = public.current_org_id());
CREATE POLICY "owner edits permissions" ON public.organisation_permissions
FOR UPDATE TO authenticated
USING (org_id = public.current_org_id() AND public.is_org_owner())
WITH CHECK (org_id = public.current_org_id());
CREATE POLICY "owner inserts permissions" ON public.organisation_permissions
FOR INSERT TO authenticated WITH CHECK (org_id = public.current_org_id() AND public.is_org_owner());

CREATE POLICY "read org join codes" ON public.organisation_join_codes
FOR SELECT TO authenticated
USING (org_id = public.current_org_id() AND public.has_org_perm('join_codes', false));

-- profiles: own row, plus org directory read
CREATE POLICY "org can read member profiles" ON public.profiles
FOR SELECT TO authenticated
USING (
  id = auth.uid()
  OR (public.has_org_perm('user_management', false)
      AND EXISTS (SELECT 1 FROM public.organisation_members m
                  WHERE m.user_id = profiles.id AND m.org_id = public.current_org_id()))
);

-- MIGRATE EXISTING USERS
DO $$
DECLARE p RECORD; new_org uuid;
BEGIN
  FOR p IN SELECT * FROM public.profiles LOOP
    IF EXISTS (SELECT 1 FROM public.organisation_members WHERE user_id = p.id) THEN CONTINUE; END IF;
    INSERT INTO public.organisations (name, address, phone, email, website, currency,
      vat_registered, vat_number, logo_url, owner_id, job_counter, quote_counter, invoice_counter)
    VALUES (COALESCE(NULLIF(p.business_name, ''), COALESCE(NULLIF(p.contact_name,''),'My') || ' organisation'),
      p.address, p.phone, p.email, p.website, p.currency, p.vat_registered, p.vat_number,
      p.logo_url, p.id, p.job_counter, p.quote_counter, p.invoice_counter)
    RETURNING id INTO new_org;

    UPDATE public.profiles SET
      first_name = COALESCE(NULLIF(first_name,''), split_part(COALESCE(contact_name,''), ' ', 1)),
      last_name = COALESCE(NULLIF(last_name,''), NULLIF(substr(COALESCE(contact_name,''), strpos(COALESCE(contact_name,'') , ' ') + 1), COALESCE(contact_name,'')))
    WHERE id = p.id;

    UPDATE public.customers SET org_id = new_org WHERE user_id = p.id AND org_id IS NULL;
    UPDATE public.jobs SET org_id = new_org WHERE user_id = p.id AND org_id IS NULL;
    UPDATE public.quotes SET org_id = new_org WHERE user_id = p.id AND org_id IS NULL;
    UPDATE public.invoices SET org_id = new_org WHERE user_id = p.id AND org_id IS NULL;
  END LOOP;
END $$;

-- REPLACE OWNED-DATA POLICIES WITH ORG + PERMISSION RULES
DROP POLICY IF EXISTS "own customers" ON public.customers;
CREATE POLICY "org customers read" ON public.customers FOR SELECT TO authenticated
USING (org_id = public.current_org_id() AND public.has_org_perm('customers', false));
CREATE POLICY "org customers write" ON public.customers FOR INSERT TO authenticated
WITH CHECK (public.has_org_perm('customers', true) AND user_id = auth.uid());
CREATE POLICY "org customers update" ON public.customers FOR UPDATE TO authenticated
USING (org_id = public.current_org_id() AND public.has_org_perm('customers', true))
WITH CHECK (org_id = public.current_org_id());
CREATE POLICY "org customers delete" ON public.customers FOR DELETE TO authenticated
USING (org_id = public.current_org_id() AND public.has_org_perm('customers', true));

DROP POLICY IF EXISTS "own jobs" ON public.jobs;
CREATE POLICY "org jobs read" ON public.jobs FOR SELECT TO authenticated
USING (org_id = public.current_org_id() AND public.has_org_perm('jobs', false));
CREATE POLICY "org jobs write" ON public.jobs FOR INSERT TO authenticated
WITH CHECK (public.has_org_perm('jobs', true) AND user_id = auth.uid());
CREATE POLICY "org jobs update" ON public.jobs FOR UPDATE TO authenticated
USING (org_id = public.current_org_id() AND public.has_org_perm('jobs', true))
WITH CHECK (org_id = public.current_org_id());
CREATE POLICY "org jobs delete" ON public.jobs FOR DELETE TO authenticated
USING (org_id = public.current_org_id() AND public.has_org_perm('jobs', true));

DROP POLICY IF EXISTS "own quotes" ON public.quotes;
CREATE POLICY "org quotes read" ON public.quotes FOR SELECT TO authenticated
USING (org_id = public.current_org_id() AND public.has_org_perm('quotes', false));
CREATE POLICY "org quotes write" ON public.quotes FOR INSERT TO authenticated
WITH CHECK (public.has_org_perm('quotes', true) AND user_id = auth.uid());
CREATE POLICY "org quotes update" ON public.quotes FOR UPDATE TO authenticated
USING (org_id = public.current_org_id() AND public.has_org_perm('quotes', true))
WITH CHECK (org_id = public.current_org_id());
CREATE POLICY "org quotes delete" ON public.quotes FOR DELETE TO authenticated
USING (org_id = public.current_org_id() AND public.has_org_perm('quotes', true));

DROP POLICY IF EXISTS "own invoices" ON public.invoices;
CREATE POLICY "org invoices read" ON public.invoices FOR SELECT TO authenticated
USING (org_id = public.current_org_id() AND public.has_org_perm('invoices', false));
CREATE POLICY "org invoices write" ON public.invoices FOR INSERT TO authenticated
WITH CHECK (public.has_org_perm('invoices', true) AND user_id = auth.uid());
CREATE POLICY "org invoices update" ON public.invoices FOR UPDATE TO authenticated
USING (org_id = public.current_org_id() AND public.has_org_perm('invoices', true))
WITH CHECK (org_id = public.current_org_id());
CREATE POLICY "org invoices delete" ON public.invoices FOR DELETE TO authenticated
USING (org_id = public.current_org_id() AND public.has_org_perm('invoices', true));

-- SIGNUP: first/last name only
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, contact_name, business_name, first_name, last_name)
  VALUES (NEW.id, NEW.email,
    TRIM(COALESCE(NEW.raw_user_meta_data->>'first_name','') || ' ' || COALESCE(NEW.raw_user_meta_data->>'last_name','')),
    COALESCE(NEW.raw_user_meta_data->>'business_name',''),
    COALESCE(NEW.raw_user_meta_data->>'first_name',''),
    COALESCE(NEW.raw_user_meta_data->>'last_name',''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- INVOICE GENERATION NOW USES ORG NUMBERING + ORG OWNERSHIP
CREATE OR REPLACE FUNCTION public.generate_job_invoice(p_job_id uuid, p_issue_date date, p_due_date date, p_terms text, p_notes text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE
  v_job public.jobs%ROWTYPE;
  v_uid uuid := auth.uid();
  v_org uuid := public.current_org_id();
  v_lines jsonb;
  v_ids text[];
  v_subtotal numeric := 0;
  v_discount numeric := 0;
  v_vat numeric := 0;
  v_total numeric := 0;
  v_counter int;
  v_number text;
  v_invoice_id uuid;
  v_new_items jsonb;
  v_status job_status;
  v_remaining int;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF v_org IS NULL THEN RAISE EXCEPTION 'You must belong to an organisation first'; END IF;
  IF NOT public.has_org_perm('invoices', true) THEN RAISE EXCEPTION 'You do not have permission to create invoices'; END IF;

  SELECT * INTO v_job FROM public.jobs WHERE id = p_job_id FOR UPDATE;
  IF NOT FOUND OR v_job.org_id <> v_org THEN RAISE EXCEPTION 'Job not found'; END IF;

  SELECT COALESCE(jsonb_agg(l ORDER BY ord), '[]'::jsonb) INTO v_lines
  FROM jsonb_array_elements(v_job.line_items) WITH ORDINALITY AS t(l, ord)
  WHERE COALESCE((l->>'invoiced')::boolean, false) = false
    AND COALESCE((l->>'deleted')::boolean, false) = false
    AND COALESCE((l->>'selected')::boolean, true) = true;

  IF jsonb_array_length(v_lines) = 0 THEN
    RAISE EXCEPTION 'No work lines are selected for invoicing. Tick at least one open work line first.';
  END IF;

  SELECT array_agg(l->>'id') INTO v_ids FROM jsonb_array_elements(v_lines) l;

  SELECT
    ROUND(SUM(gross)::numeric, 2),
    ROUND(SUM(gross * disc / 100)::numeric, 2),
    ROUND(SUM((gross - gross * disc / 100) * vat / 100)::numeric, 2),
    ROUND(SUM((gross - gross * disc / 100) * (1 + vat / 100))::numeric, 2)
  INTO v_subtotal, v_discount, v_vat, v_total
  FROM (
    SELECT
      COALESCE((l->>'quantity')::numeric, 0) * COALESCE((l->>'unit_price')::numeric, 0) AS gross,
      COALESCE((l->>'discount')::numeric, 0) AS disc,
      COALESCE((l->>'vat_rate')::numeric, 0) AS vat
    FROM jsonb_array_elements(v_lines) l
  ) s;

  UPDATE public.organisations SET invoice_counter = invoice_counter + 1
  WHERE id = v_org RETURNING invoice_counter INTO v_counter;
  IF v_counter IS NULL THEN RAISE EXCEPTION 'Organisation not found'; END IF;

  v_number := 'INV-' || EXTRACT(YEAR FROM COALESCE(p_issue_date, CURRENT_DATE))::int || '-' || LPAD(v_counter::text, 4, '0');

  INSERT INTO public.invoices (
    user_id, org_id, number, customer_id, job_id, status, issue_date, due_date,
    line_items, notes, terms, subtotal, discount_total, vat_total, total
  ) VALUES (
    v_uid, v_org, v_number, v_job.customer_id, v_job.id, 'draft',
    COALESCE(p_issue_date, CURRENT_DATE), p_due_date,
    v_lines, p_notes, p_terms, v_subtotal, v_discount, v_vat, v_total
  ) RETURNING id INTO v_invoice_id;

  SELECT jsonb_agg(
    CASE WHEN (l->>'id') = ANY(v_ids) THEN l || '{"invoiced": true}'::jsonb ELSE l END
    ORDER BY ord
  ) INTO v_new_items
  FROM jsonb_array_elements(v_job.line_items) WITH ORDINALITY AS t(l, ord);

  SELECT count(*) INTO v_remaining
  FROM jsonb_array_elements(v_new_items) l
  WHERE COALESCE((l->>'invoiced')::boolean, false) = false
    AND COALESCE((l->>'deleted')::boolean, false) = false;

  v_status := CASE WHEN v_remaining = 0 THEN 'invoiced'::job_status ELSE 'open'::job_status END;

  UPDATE public.jobs SET line_items = v_new_items, status = v_status WHERE id = v_job.id;

  RETURN jsonb_build_object(
    'invoice_id', v_invoice_id,
    'number', v_number,
    'line_items', v_lines,
    'subtotal', v_subtotal,
    'discount_total', v_discount,
    'vat_total', v_vat,
    'total', v_total,
    'job_line_items', v_new_items,
    'job_status', v_status
  );
END;
$function$;

-- ORG-WIDE DOCUMENT NUMBERING FOR JOBS / PRO-FORMAS
CREATE OR REPLACE FUNCTION public.next_org_number(p_kind text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o uuid := public.current_org_id(); n int;
BEGIN
  IF o IS NULL THEN RAISE EXCEPTION 'You must belong to an organisation first'; END IF;
  IF p_kind = 'job' THEN
    UPDATE public.organisations SET job_counter = job_counter + 1 WHERE id = o RETURNING job_counter INTO n;
    RETURN n::text;
  ELSIF p_kind = 'quote' THEN
    UPDATE public.organisations SET quote_counter = quote_counter + 1 WHERE id = o RETURNING quote_counter INTO n;
    RETURN 'PF-' || EXTRACT(YEAR FROM CURRENT_DATE)::int || '-' || LPAD(n::text, 4, '0');
  END IF;
  RAISE EXCEPTION 'Unknown number kind';
END;
$$;