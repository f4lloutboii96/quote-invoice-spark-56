-- 1. New permission category
ALTER TYPE public.perm_category ADD VALUE IF NOT EXISTS 'credit_invoices';
