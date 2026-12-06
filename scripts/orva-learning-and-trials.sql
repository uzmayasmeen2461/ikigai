-- ORVA 3-Day Free Trial, Worker UPI Payouts, and Learning PDFs Migration
-- Safe to run multiple times in Supabase SQL Editor.

alter table public.users
add column if not exists upi_id text;

alter table public.trainings
add column if not exists description text;

alter table public.trainings
add column if not exists file_type text default 'link';

update public.packages
set
  description = '3 days of full ORVA access to test product uploads, AI inventory, and social publishing.',
  features = '["3-day free trial","Mobile photo upload + AI inventory","Reel, Carousel & Story Studios","Preview Studio","Contact admin after 3 days to activate"]'::jsonb
where slug = 'free-trial';
