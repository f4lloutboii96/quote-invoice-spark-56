
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS account_code text;

-- Backfill: cash → C00000, credit → unique T#####
DO $$
DECLARE
  r RECORD;
  code TEXT;
BEGIN
  FOR r IN SELECT id, user_id, account_type FROM public.customers WHERE account_code IS NULL LOOP
    IF r.account_type = 'cash' THEN
      UPDATE public.customers SET account_code = 'C00000' WHERE id = r.id;
    ELSE
      LOOP
        code := 'T' || lpad(floor(random() * 90000 + 10000)::text, 5, '0');
        EXIT WHEN NOT EXISTS (
          SELECT 1 FROM public.customers WHERE user_id = r.user_id AND account_code = code
        );
      END LOOP;
      UPDATE public.customers SET account_code = code WHERE id = r.id;
    END IF;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS customers_user_account_code_uniq
  ON public.customers(user_id, account_code);
