DROP INDEX IF EXISTS public.customers_user_account_code_uniq;
CREATE UNIQUE INDEX customers_user_account_code_uniq
  ON public.customers (user_id, account_code)
  WHERE account_type <> 'cash'::customer_account_type AND account_code IS NOT NULL;