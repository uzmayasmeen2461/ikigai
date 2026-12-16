-- ORVA Business Pro Studio — Scalable Multi-Tenant Schema
-- Run once in Supabase SQL Editor for full cloud persistence across devices & high-volume showrooms.
-- Access is strictly gated by Admin via Supabase Auth app_metadata.business_pro_enabled.

create extension if not exists pgcrypto;

-- 1. Optional private Business Pro columns on shared ORVA products table
alter table if exists public.products add column if not exists cost_price numeric(12,2) default 0;
alter table if exists public.products add column if not exists margin_pct numeric(6,2) default 15;
alter table if exists public.products add column if not exists min_margin_pct numeric(6,2) default 5;
alter table if exists public.products add column if not exists gst_pct numeric(5,2) default 18;
alter table if exists public.products add column if not exists hsn_sac text;
alter table if exists public.products add column if not exists item_type text default 'product';
alter table if exists public.products add column if not exists track_stock boolean default true;

-- 2. Business Pro Workspace State & Indexed High-Volume Tables
create table if not exists public.business_pro_profiles (
    user_id uuid primary key,
    business_name text not null default 'My Business',
    gstin text default '',
    state text default 'Maharashtra',
    phone text default '',
    address text default '',
    invoice_prefix text default 'ORV-26',
    min_margin_alert_pct numeric(5,2) default 7,
    uncollected_reminder_days integer default 2,
    updated_at timestamptz default now()
);

create table if not exists public.business_pro_customers (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null,
    name text not null,
    phone text default '',
    gstin text default '',
    city text default '',
    created_at timestamptz default now()
);
create index if not exists bp_customers_user_phone_idx on public.business_pro_customers(user_id, phone);

create table if not exists public.business_pro_documents (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null,
    doc_type text not null default 'tax_invoice' check (doc_type in ('tax_invoice', 'proforma', 'quotation', 'estimate')),
    invoice_number text not null,
    doc_date date not null,
    due_date date,
    valid_until date,
    customer_id uuid references public.business_pro_customers(id) on delete set null,
    customer_name text not null,
    customer_phone text default '',
    customer_gstin text default '',
    supply_type text default 'intra_state',
    total_cost numeric(14,2) default 0,
    taxable_subtotal numeric(14,2) default 0,
    total_profit numeric(14,2) default 0,
    total_gst numeric(14,2) default 0,
    grand_total numeric(14,2) default 0,
    advance_paid numeric(14,2) default 0,
    balance_due numeric(14,2) default 0,
    payment_status text default 'paid' check (payment_status in ('paid', 'partial', 'unpaid')),
    lines jsonb not null default '[]'::jsonb,
    gst_slabs jsonb not null default '[]'::jsonb,
    created_at timestamptz default now()
);
-- Fast composite index for instant overdue bill queries across 50,000+ invoices
create index if not exists bp_documents_overdue_idx on public.business_pro_documents(user_id, doc_type, payment_status, due_date);
create index if not exists bp_documents_created_idx on public.business_pro_documents(user_id, created_at desc);

create table if not exists public.business_pro_jobs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null,
    job_number text not null,
    customer_name text not null,
    customer_phone text default '',
    job_type text default 'Order',
    item_title text not null,
    stage text not null default 'received' check (stage in ('received', 'in_progress', 'ready_pickup', 'delivered')),
    estimated_amount numeric(14,2) default 0,
    advance_paid numeric(14,2) default 0,
    expected_date date,
    ready_at timestamptz,
    notes text default '',
    created_at timestamptz default now(),
    updated_at timestamptz default now()
);
-- Fast index for instant uncollected item / service pickup reminder queries
create index if not exists bp_jobs_uncollected_idx on public.business_pro_jobs(user_id, stage, ready_at);

alter table public.business_pro_profiles enable row level security;
alter table public.business_pro_customers enable row level security;
alter table public.business_pro_documents enable row level security;
alter table public.business_pro_jobs enable row level security;
