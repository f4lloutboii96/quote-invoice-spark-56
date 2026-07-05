
CREATE TYPE public.customer_account_type AS ENUM ('cash', 'credit');

ALTER TABLE public.customers
  ADD COLUMN account_type public.customer_account_type NOT NULL DEFAULT 'cash',
  ADD COLUMN credit_limit numeric NOT NULL DEFAULT 0,
  ADD COLUMN payment_terms text;
