-- ==============================================================================
-- SANDRINO PLATFORM — COMPLETE SUPABASE DATABASE SCHEMA & HARDENED RLS POLICIES
-- ==============================================================================
-- Instructions :
-- 1. Rendez-vous sur votre tableau de bord Supabase (https://supabase.com).
-- 2. Ouvrez le menu "SQL Editor" dans la barre latérale gauche.
-- 3. Cliquez sur "New query", collez l'intégralité de ce script et cliquez sur "Run".
-- ==============================================================================

-- 1. PROFILES & ROLES
create table if not exists public.profiles (
  id uuid references auth.users(id) on delete cascade primary key,
  full_name text,
  email text unique,
  phone text,
  role text not null default 'member' check (role in ('member', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. ORDERS
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  items jsonb not null default '[]'::jsonb,
  total_amount numeric not null check (total_amount >= 0),
  order_status text not null default 'pending',
  payment_status text not null default 'pending_payment',
  payment_method text,
  payment_details jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. PAYMENT DECLARATIONS (T-Money & Moov Money)
create table if not exists public.payment_declarations (
  id uuid primary key default gen_random_uuid(),
  order_id text not null,
  order_number text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  user_email text,
  payment_method text not null,
  sender_phone text not null,
  amount_sent numeric not null check (amount_sent >= 0),
  transaction_ref text,
  payment_date date not null default current_date,
  receipt_url text,
  status text not null default 'payment_declared',
  admin_note text,
  created_at timestamptz not null default now()
);

-- 4. PURCHASED DIGITAL PRODUCTS
create table if not exists public.purchased_products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  product_id text not null,
  product_name text not null,
  category text,
  image text,
  format text default 'PDF',
  order_id text,
  file_available boolean default true,
  file_path text,
  purchase_date timestamptz not null default now()
);

-- 5. SUBSCRIPTIONS
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null unique,
  plan_id text not null default 'free',
  plan_name text not null default 'Formule Gratuite',
  price numeric default 0,
  status text not null default 'active',
  start_date timestamptz not null default now(),
  expiry_date timestamptz,
  features text[] default array[]::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Ensure unique constraint on subscriptions.user_id if table existed before
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'subscriptions_user_id_key'
  ) then
    alter table public.subscriptions add constraint subscriptions_user_id_key unique (user_id);
  end if;
exception when others then
  null;
end $$;

-- 6. MEMBER NOTIFICATIONS
create table if not exists public.member_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  order_id text,
  type text not null,
  title text not null,
  message text not null,
  is_read boolean default false,
  created_at timestamptz not null default now()
);

-- 7. PAYMENT SETTINGS
create table if not exists public.payment_settings (
  id text primary key default 'default',
  settings jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- 8. AUDIT LOGS
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  target_type text not null,
  target_id text,
  admin_id uuid references auth.users(id),
  admin_email text,
  details jsonb,
  created_at timestamptz not null default now()
);

-- 9. SUPPORT TICKETS (PARTIE 14)
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text unique not null,
  user_id uuid references auth.users(id) on delete set null,
  sender_name text not null,
  sender_email text not null,
  sender_phone text,
  category text not null default 'Autre demande',
  subject text not null,
  order_id text,
  status text not null default 'new' check (status in ('new', 'in_progress', 'answered', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 10. SUPPORT MESSAGES / CONVERSATION (PARTIE 14)
create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid references public.support_tickets(id) on delete cascade not null,
  sender_id uuid references auth.users(id) on delete set null,
  sender_role text not null check (sender_role in ('visitor', 'member', 'admin')),
  sender_name text not null,
  message text not null,
  created_at timestamptz not null default now()
);

-- 11. PRODUCTS CATALOG (Couverture & Fichier Numérique)
create table if not exists public.products (
  id text primary key,
  name text not null,
  category text not null default 'Guides pratiques',
  short_description text not null default '',
  full_description text not null default '',
  price numeric not null check (price >= 0),
  image text,
  format text not null default 'PDF',
  what_will_you_learn text[] default array[]::text[],
  advantages text[] default array[]::text[],
  file_url text,
  file_path text,
  file_name text,
  file_size bigint,
  explanation_video_url text,
  external_payment_url text,
  preview_pages jsonb default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products
  add column if not exists explanation_video_url text,
  add column if not exists external_payment_url text,
  add column if not exists preview_pages jsonb default '[]'::jsonb;

-- 12. SUBSCRIPTION PLANS (Tarifs et avantages configurables par l'admin)
create table if not exists public.subscription_plans (
  id text primary key,
  name text not null,
  price numeric not null default 0 check (price >= 0),
  billing_cycle text not null default 'Mensuel',
  features text[] default array[]::text[],
  is_highlighted boolean not null default false,
  sort_order integer not null default 1,
  updated_at timestamptz not null default now()
);

-- ==============================================================================
-- SECURITY HELPER FUNCTION (Avoids infinite recursion in RLS policies)
-- ==============================================================================
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
set row_security = off
stable
as $$
  select (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'petitsandrino1@gmail.com'
  ) or exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Prevent any non-admin user from escalating their role or status
create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
begin
  if not public.is_admin() then
    new.role := old.role;
    new.status := old.status;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists protect_profile_role_on_update on public.profiles;
create trigger protect_profile_role_on_update
  before update on public.profiles
  for each row execute function public.prevent_profile_role_escalation();

-- Automatically mark order as payment_declared when member submits declaration
create or replace function public.sync_order_on_declaration()
returns trigger
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
begin
  update public.orders
  set
    payment_status = 'payment_declared',
    payment_method = new.payment_method,
    payment_details = jsonb_build_object(
      'senderPhone', new.sender_phone,
      'transactionRef', new.transaction_ref,
      'paymentDate', new.payment_date,
      'receiptUrl', new.receipt_url
    ),
    updated_at = now()
  where id::text = new.order_id
    and user_id = new.user_id
    and payment_status in ('pending_payment', 'payment_declared');
  return new;
end;
$$;

drop trigger if exists on_payment_declaration_created on public.payment_declarations;
create trigger on_payment_declaration_created
  after insert on public.payment_declarations
  for each row execute function public.sync_order_on_declaration();

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES & CLEANUP OF LEGACY RECURSIVE POLICIES
-- ==============================================================================
do $$
declare
  pol record;
begin
  for pol in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'profiles', 'orders', 'payment_declarations', 'purchased_products',
        'subscriptions', 'member_notifications', 'payment_settings',
        'admin_audit_logs', 'support_tickets', 'support_messages',
        'products', 'subscription_plans'
      )
  loop
    execute format('drop policy if exists %I on public.%I', pol.policyname, pol.tablename);
  end loop;
end $$;

alter table public.profiles enable row level security;
alter table public.orders enable row level security;
alter table public.payment_declarations enable row level security;
alter table public.purchased_products enable row level security;
alter table public.subscriptions enable row level security;
alter table public.member_notifications enable row level security;
alter table public.payment_settings enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
alter table public.products enable row level security;
alter table public.subscription_plans enable row level security;

-- PROFILES POLICIES (Non-recursive)
drop policy if exists "Profiles read policy" on public.profiles;
create policy "Profiles read policy" on public.profiles for select using (
  auth.uid() = id or public.is_admin()
);

drop policy if exists "Profiles update policy" on public.profiles;
create policy "Profiles update policy" on public.profiles for update using (
  auth.uid() = id or public.is_admin()
) with check (
  auth.uid() = id or public.is_admin()
);

drop policy if exists "Profiles insert policy" on public.profiles;
create policy "Profiles insert policy" on public.profiles for insert with check (
  (auth.uid() = id and role = 'member' and status = 'active') or public.is_admin()
);

drop policy if exists "Profiles delete policy" on public.profiles;
create policy "Profiles delete policy" on public.profiles for delete using (
  public.is_admin() and lower(email) <> 'petitsandrino1@gmail.com'
);

-- ORDERS POLICIES
drop policy if exists "Orders read policy" on public.orders;
create policy "Orders read policy" on public.orders for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Orders insert policy" on public.orders;
create policy "Orders insert policy" on public.orders for insert with check (
  (auth.uid() = user_id and payment_status = 'pending_payment' and order_status = 'pending')
  or public.is_admin()
);

drop policy if exists "Orders update policy" on public.orders;
create policy "Orders update policy" on public.orders for update using (
  public.is_admin()
);

drop policy if exists "Orders delete policy" on public.orders;
create policy "Orders delete policy" on public.orders for delete using (
  auth.uid() = user_id or public.is_admin()
);

-- PAYMENT DECLARATIONS POLICIES
drop policy if exists "Declarations select" on public.payment_declarations;
create policy "Declarations select" on public.payment_declarations for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Declarations insert" on public.payment_declarations;
create policy "Declarations insert" on public.payment_declarations for insert with check (
  (auth.uid() = user_id and status = 'payment_declared') or public.is_admin()
);

drop policy if exists "Declarations update" on public.payment_declarations;
create policy "Declarations update" on public.payment_declarations for update using (
  public.is_admin()
);

drop policy if exists "Declarations delete" on public.payment_declarations;
create policy "Declarations delete" on public.payment_declarations for delete using (
  public.is_admin() or auth.uid() = user_id
);

-- PURCHASED PRODUCTS POLICIES
drop policy if exists "Purchased products select" on public.purchased_products;
create policy "Purchased products select" on public.purchased_products for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Purchased products all admin" on public.purchased_products;
create policy "Purchased products all admin" on public.purchased_products for all using (
  public.is_admin()
);

-- SUBSCRIPTIONS POLICIES
drop policy if exists "Subscriptions select" on public.subscriptions;
create policy "Subscriptions select" on public.subscriptions for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Subscriptions all admin" on public.subscriptions;
create policy "Subscriptions all admin" on public.subscriptions for all using (
  public.is_admin()
);

-- NOTIFICATIONS POLICIES
drop policy if exists "Notifications select" on public.member_notifications;
create policy "Notifications select" on public.member_notifications for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Notifications update own" on public.member_notifications;
create policy "Notifications update own" on public.member_notifications for update using (
  auth.uid() = user_id
);

drop policy if exists "Notifications delete own" on public.member_notifications;
create policy "Notifications delete own" on public.member_notifications for delete using (
  auth.uid() = user_id
);

drop policy if exists "Notifications insert own" on public.member_notifications;
create policy "Notifications insert own" on public.member_notifications for insert with check (
  auth.uid() = user_id
);

drop policy if exists "Notifications all admin" on public.member_notifications;
create policy "Notifications all admin" on public.member_notifications for all using (
  public.is_admin()
);

-- PAYMENT SETTINGS POLICIES
drop policy if exists "Settings select" on public.payment_settings;
create policy "Settings select" on public.payment_settings for select using (true);

drop policy if exists "Settings all admin" on public.payment_settings;
create policy "Settings all admin" on public.payment_settings for all using (
  public.is_admin()
);

-- AUDIT LOGS POLICIES
drop policy if exists "Audit logs admin" on public.admin_audit_logs;
create policy "Audit logs admin" on public.admin_audit_logs for all using (
  public.is_admin()
);

-- SUPPORT TICKETS POLICIES (PARTIE 14)
drop policy if exists "Support tickets insert" on public.support_tickets;
create policy "Support tickets insert" on public.support_tickets for insert with check (
  status = 'new' and (user_id is null or auth.uid() = user_id or public.is_admin())
);

drop policy if exists "Support tickets read" on public.support_tickets;
create policy "Support tickets read" on public.support_tickets for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Support tickets update" on public.support_tickets;
create policy "Support tickets update" on public.support_tickets for update using (
  auth.uid() = user_id or public.is_admin()
);

-- SUPPORT MESSAGES POLICIES (PARTIE 14)
drop policy if exists "Support messages insert" on public.support_messages;
create policy "Support messages insert" on public.support_messages for insert with check (
  (
    sender_role in ('visitor', 'member')
    and (sender_id is null or auth.uid() = sender_id)
  ) or public.is_admin()
);

drop policy if exists "Support messages read" on public.support_messages;
create policy "Support messages read" on public.support_messages for select using (
  exists (
    select 1 from public.support_tickets t 
    where t.id = ticket_id and (t.user_id = auth.uid() or public.is_admin())
  )
);

-- ==============================================================================
-- PRIVATE STORAGE BUCKETS & POLICIES (DIGITAL PRODUCTS + PAYMENT RECEIPTS)
-- ==============================================================================
insert into storage.buckets (id, name, public)
values ('digital-products', 'digital-products', false)
on conflict (id) do update set public = false;

insert into storage.buckets (id, name, public)
values ('private_receipts', 'private_receipts', false)
on conflict (id) do update set public = false;

drop policy if exists "Digital products read authorized" on storage.objects;
create policy "Digital products read authorized" on storage.objects for select using (
  bucket_id = 'digital-products' and (
    public.is_admin() or exists (
      select 1 from public.purchased_products p
      where p.user_id = auth.uid()
        and p.file_available = true
        and p.file_path = name
    )
  )
);

drop policy if exists "Digital products admin write" on storage.objects;
create policy "Digital products admin write" on storage.objects for all using (
  bucket_id = 'digital-products' and public.is_admin()
);

-- PRODUCTS CATALOG POLICIES
drop policy if exists "Products public read" on public.products;
create policy "Products public read" on public.products for select using (true);

drop policy if exists "Products admin write" on public.products;
create policy "Products admin write" on public.products for all using (
  public.is_admin()
);

-- SUBSCRIPTION PLANS POLICIES
drop policy if exists "Subscription plans public read" on public.subscription_plans;
create policy "Subscription plans public read" on public.subscription_plans for select using (true);

drop policy if exists "Subscription plans admin write" on public.subscription_plans;
create policy "Subscription plans admin write" on public.subscription_plans for all using (
  public.is_admin()
);

-- PUBLIC BUCKET FOR PRODUCT COVERS
insert into storage.buckets (id, name, public)
values ('product-covers', 'product-covers', true)
on conflict (id) do update set public = true;

drop policy if exists "Product covers public read" on storage.objects;
create policy "Product covers public read" on storage.objects for select using (
  bucket_id = 'product-covers'
);

drop policy if exists "Product covers admin write" on storage.objects;
create policy "Product covers admin write" on storage.objects for all using (
  bucket_id = 'product-covers' and public.is_admin()
);

drop policy if exists "Private receipts insert own" on storage.objects;
create policy "Private receipts insert own" on storage.objects for insert with check (
  bucket_id = 'private_receipts'
  and auth.role() = 'authenticated'
  and (storage.foldername(name))[2] = auth.uid()::text
);

drop policy if exists "Private receipts read authorized" on storage.objects;
create policy "Private receipts read authorized" on storage.objects for select using (
  bucket_id = 'private_receipts' and (
    public.is_admin() or (storage.foldername(name))[2] = auth.uid()::text
  )
);

-- ==============================================================================
-- AUTOMATIC PROFILE CREATION TRIGGER ON AUTH SIGNUP
-- ==============================================================================
create or replace function public.handle_new_user()
returns trigger as $$
declare
  is_owner boolean;
begin
  is_owner := (lower(new.email) = 'petitsandrino1@gmail.com');
  insert into public.profiles (id, full_name, email, phone, role, status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data->>'phone', ''),
    case when is_owner then 'admin' else 'member' end,
    'active'
  )
  on conflict (id) do update set
    email = excluded.email,
    role = case when is_owner then 'admin' else public.profiles.role end;

  -- Default free subscription
  insert into public.subscriptions (user_id, plan_id, plan_name, price, status, features)
  values (
    new.id,
    'free',
    'Formule Gratuite',
    0,
    'active',
    array['Accès aux contenus gratuits', 'Fonctionnalités de base']
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Owner assignment for existing user if already registered
update public.profiles
set role = 'admin'
where lower(email) = 'petitsandrino1@gmail.com';

-- ==============================================================================
-- SANDRINO DOCS — BROUILLONS & PRÉPARATIONS PRIVÉES DES MEMBRES (PARTIE 3)
-- ==============================================================================
create table if not exists public.doc_drafts (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  user_email text,
  template_id text not null,
  template_name text not null,
  category_id text not null,
  category_name text not null,
  status text not null default 'brouillon',
  data jsonb not null default '{}'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.doc_drafts enable row level security;

drop policy if exists "Doc drafts own select" on public.doc_drafts;
create policy "Doc drafts own select" on public.doc_drafts for select using (
  auth.uid() = user_id
);

drop policy if exists "Doc drafts own insert" on public.doc_drafts;
create policy "Doc drafts own insert" on public.doc_drafts for insert with check (
  auth.uid() = user_id
);

drop policy if exists "Doc drafts own update" on public.doc_drafts;
create policy "Doc drafts own update" on public.doc_drafts for update using (
  auth.uid() = user_id
) with check (
  auth.uid() = user_id
);

drop policy if exists "Doc drafts own delete" on public.doc_drafts;
create policy "Doc drafts own delete" on public.doc_drafts for delete using (
  auth.uid() = user_id
);

-- ==============================================================================
-- SANDRINO DOCS — DOCUMENTS GÉNÉRÉS PAR IA & SUIVI ADMIN (PARTIE 4)
-- ==============================================================================
create table if not exists public.generated_documents (
  id text primary key,
  draft_id text,
  idempotency_key text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  user_email text,
  user_name text,
  template_id text not null,
  template_name text not null,
  category_id text not null,
  category_name text not null,
  title text not null,
  source_data jsonb not null default '{}'::jsonb,
  generated_content text not null,
  disclaimer_note text,
  status text not null default 'generated',
  model_used text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_generated_docs_user on public.generated_documents(user_id);
create index if not exists idx_generated_docs_idempotency on public.generated_documents(user_id, idempotency_key);

alter table public.generated_documents enable row level security;

drop policy if exists "Generated docs own select" on public.generated_documents;
create policy "Generated docs own select" on public.generated_documents for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Generated docs own insert" on public.generated_documents;
create policy "Generated docs own insert" on public.generated_documents for insert with check (
  auth.uid() = user_id
);

drop policy if exists "Generated docs own delete" on public.generated_documents;
create policy "Generated docs own delete" on public.generated_documents for delete using (
  auth.uid() = user_id or public.is_admin()
);

create table if not exists public.doc_generation_logs (
  id text primary key,
  user_id uuid,
  user_email text,
  user_name text,
  template_id text not null,
  template_name text not null,
  category_name text not null,
  status text not null,
  error_code text,
  error_message text,
  generated_doc_id text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.doc_generation_logs enable row level security;

drop policy if exists "Doc gen logs admin read" on public.doc_generation_logs;
create policy "Doc gen logs admin read" on public.doc_generation_logs for select using (
  public.is_admin()
);

drop policy if exists "Doc gen logs member insert" on public.doc_generation_logs;
create policy "Doc gen logs member insert" on public.doc_generation_logs for insert with check (
  auth.uid() = user_id or public.is_admin()
);

-- ==============================================================================
-- SANDRINO DOCS — PERSONNALISATION & PRÉVISUALISATION (PARTIE 5)
-- ==============================================================================
alter table public.generated_documents
  add column if not exists visual_model_id text,
  add column if not exists presentation_settings jsonb,
  add column if not exists updated_at timestamp with time zone;

drop policy if exists "Generated docs own update" on public.generated_documents;
create policy "Generated docs own update" on public.generated_documents for update using (
  auth.uid() = user_id
) with check (
  auth.uid() = user_id
);

create table if not exists public.doc_presentation_models (
  id text primary key,
  family text not null,
  name text not null,
  description text not null default '',
  layout_variant text not null,
  default_font text not null default 'sans',
  default_accent_color text not null default '#0B1730',
  is_active boolean not null default true,
  sort_order integer not null default 1,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.doc_presentation_models enable row level security;

drop policy if exists "Doc presentation models public read" on public.doc_presentation_models;
create policy "Doc presentation models public read" on public.doc_presentation_models for select using (true);

drop policy if exists "Doc presentation models admin write" on public.doc_presentation_models;
create policy "Doc presentation models admin write" on public.doc_presentation_models for all using (
  public.is_admin()
);

-- ==============================================================================
-- SANDRINO DOCS — EXPORTATION & STOCKAGE PRIVÉ DES PDF (PARTIE 6)
-- ==============================================================================
create table if not exists public.pdf_exports (
  id text primary key,
  generated_doc_id text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  user_email text,
  user_name text,
  template_id text not null,
  template_name text not null,
  category_name text not null,
  document_name text not null,
  file_name text not null,
  page_format text not null default 'A4' check (page_format in ('A4', 'A5', 'Letter')),
  file_size bigint not null default 0,
  storage_path text not null,
  doc_created_at timestamp with time zone not null,
  doc_updated_at timestamp with time zone,
  exported_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_pdf_exports_user on public.pdf_exports(user_id);
create index if not exists idx_pdf_exports_doc on public.pdf_exports(generated_doc_id);

alter table public.pdf_exports enable row level security;

drop policy if exists "PDF exports own or admin select" on public.pdf_exports;
create policy "PDF exports own or admin select" on public.pdf_exports for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "PDF exports own insert" on public.pdf_exports;
create policy "PDF exports own insert" on public.pdf_exports for insert with check (
  auth.uid() = user_id
);

drop policy if exists "PDF exports own or admin delete" on public.pdf_exports;
create policy "PDF exports own or admin delete" on public.pdf_exports for delete using (
  auth.uid() = user_id or public.is_admin()
);

insert into storage.buckets (id, name, public)
values ('private_member_pdfs', 'private_member_pdfs', false)
on conflict (id) do update set public = false;

drop policy if exists "Private member PDFs select own or admin" on storage.objects;
create policy "Private member PDFs select own or admin" on storage.objects for select using (
  bucket_id = 'private_member_pdfs' and (
    public.is_admin() or (storage.foldername(name))[1] = auth.uid()::text
  )
);

drop policy if exists "Private member PDFs insert own" on storage.objects;
create policy "Private member PDFs insert own" on storage.objects for insert with check (
  bucket_id = 'private_member_pdfs'
  and auth.role() = 'authenticated'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Private member PDFs delete own or admin" on storage.objects;
create policy "Private member PDFs delete own or admin" on storage.objects for delete using (
  bucket_id = 'private_member_pdfs' and (
    public.is_admin() or (storage.foldername(name))[1] = auth.uid()::text
  )
);

-- ==============================================================================
-- SANDRINO DOCS — ABONNEMENTS & SYSTÈME DE CRÉDITS (PARTIE 7)
-- ==============================================================================
alter table public.subscription_plans
  add column if not exists credits integer not null default 1 check (credits >= 0),
  add column if not exists validity_days integer,
  add column if not exists is_single_use boolean not null default false,
  add column if not exists is_active boolean not null default true,
  add column if not exists description text not null default '',
  add column if not exists external_payment_url text;

create table if not exists public.member_credit_accounts (
  user_id uuid references auth.users(id) on delete cascade primary key,
  user_email text,
  user_name text,
  plan_id text not null default 'free',
  plan_name text not null default 'Formule Gratuite',
  status text not null default 'active' check (status in ('active', 'expired', 'suspended')),
  credits_total integer not null default 1 check (credits_total >= 0),
  credits_used integer not null default 0 check (credits_used >= 0),
  credits_available integer not null default 1 check (credits_available >= 0),
  free_granted_once boolean not null default true,
  activated_at timestamp with time zone not null default timezone('utc'::text, now()),
  expires_at timestamp with time zone,
  suspended_reason text,
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

create table if not exists public.credit_transactions (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  user_email text,
  user_name text,
  type text not null,
  amount integer not null,
  balance_after integer not null check (balance_after >= 0),
  plan_id text,
  plan_name text,
  order_number text,
  document_id text,
  document_title text,
  reason text not null,
  actor_email text,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_credit_tx_user on public.credit_transactions(user_id);

create table if not exists public.subscription_order_activations (
  order_number text primary key,
  order_id text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  plan_id text not null,
  credits_granted integer not null check (credits_granted >= 0),
  activated_by text not null,
  activated_at timestamp with time zone not null default timezone('utc'::text, now())
);

alter table public.member_credit_accounts enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.subscription_order_activations enable row level security;

-- Membres : lecture seule de leur propre solde et historique ; jamais d'écriture client
drop policy if exists "Credit accounts select own or admin" on public.member_credit_accounts;
create policy "Credit accounts select own or admin" on public.member_credit_accounts for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Credit accounts admin all" on public.member_credit_accounts;
create policy "Credit accounts admin all" on public.member_credit_accounts for all using (
  public.is_admin()
);

drop policy if exists "Credit tx select own or admin" on public.credit_transactions;
create policy "Credit tx select own or admin" on public.credit_transactions for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Credit tx admin all" on public.credit_transactions;
create policy "Credit tx admin all" on public.credit_transactions for all using (
  public.is_admin()
);

drop policy if exists "Sub order activations admin all" on public.subscription_order_activations;
create policy "Sub order activations admin all" on public.subscription_order_activations for all using (
  public.is_admin()
);

-- ==============================================================================
-- SANDRINO DOCS — HISTORIQUE & BIBLIOTHÈQUE PERSONNELLE (PARTIE 8)
-- ==============================================================================
alter table public.doc_drafts
  add column if not exists custom_title text;

create table if not exists public.doc_activity_logs (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  user_email text,
  user_name text,
  action text not null check (
    action in ('create_draft', 'generate_success', 'edit', 'rename', 'export_pdf', 'download_pdf', 'delete')
  ),
  target_type text not null check (target_type in ('draft', 'generated_doc', 'pdf_export')),
  target_id text not null,
  document_name text not null,
  template_id text,
  template_name text,
  category_name text,
  details text,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_doc_activity_user on public.doc_activity_logs(user_id, created_at desc);

alter table public.doc_activity_logs enable row level security;

drop policy if exists "Doc activity own or admin select" on public.doc_activity_logs;
create policy "Doc activity own or admin select" on public.doc_activity_logs for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Doc activity own insert" on public.doc_activity_logs;
create policy "Doc activity own insert" on public.doc_activity_logs for insert with check (
  auth.uid() = user_id
);

create table if not exists public.admin_docs_consultation_logs (
  id text primary key,
  admin_email text not null,
  action text not null,
  query text,
  results_count integer not null default 0,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

alter table public.admin_docs_consultation_logs enable row level security;

drop policy if exists "Admin docs consultation logs admin all" on public.admin_docs_consultation_logs;
create policy "Admin docs consultation logs admin all" on public.admin_docs_consultation_logs for all using (
  public.is_admin()
);

-- ==============================================================================
-- SANDRINO DOCS — JOURNAL COMPLET D'ADMINISTRATION (PARTIE 9)
-- ==============================================================================
create table if not exists public.admin_docs_action_logs (
  id text primary key,
  admin_email text not null,
  category text not null,
  action text not null,
  target_id text,
  target_label text,
  reason text,
  details text,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_admin_docs_action_logs_created on public.admin_docs_action_logs(created_at desc);

alter table public.admin_docs_action_logs enable row level security;

drop policy if exists "Admin docs action logs admin all" on public.admin_docs_action_logs;
create policy "Admin docs action logs admin all" on public.admin_docs_action_logs for all using (
  public.is_admin()
);

-- ==============================================================================
-- SANDRINO DOCS — DEMANDES DE PAIEMENT MOBILE MONEY MANUEL (PARTIE 10)
-- ==============================================================================
create table if not exists public.docs_payment_requests (
  id text primary key,
  order_number text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  user_email text,
  user_name text,
  payer_name text not null,
  sender_phone text not null,
  plan_id text not null,
  plan_name text not null,
  credits_to_grant integer not null default 0,
  validity_days integer,
  amount_expected numeric not null check (amount_expected >= 0),
  amount_paid numeric not null check (amount_paid >= 0),
  payment_method text not null check (payment_method in ('Mixx by Yas Togo', 'Flooz Togo')),
  transaction_ref text not null,
  normalized_ref text not null,
  payment_date text not null,
  has_receipt boolean not null default false,
  receipt_file_name text,
  status text not null default 'pending' check (status in ('pending', 'validated', 'rejected')),
  submitted_at timestamp with time zone not null default timezone('utc'::text, now()),
  validated_at timestamp with time zone,
  validated_by text,
  rejection_reason text
);

create unique index if not exists idx_docs_payment_unique_active_ref
  on public.docs_payment_requests(normalized_ref)
  where status in ('pending', 'validated');

create index if not exists idx_docs_payment_user on public.docs_payment_requests(user_id, submitted_at desc);

alter table public.docs_payment_requests enable row level security;

drop policy if exists "Docs payments select own or admin" on public.docs_payment_requests;
create policy "Docs payments select own or admin" on public.docs_payment_requests for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Docs payments member insert pending only" on public.docs_payment_requests;
create policy "Docs payments member insert pending only" on public.docs_payment_requests for insert with check (
  auth.uid() = user_id and status = 'pending' and validated_by is null
);

drop policy if exists "Docs payments admin update" on public.docs_payment_requests;
create policy "Docs payments admin update" on public.docs_payment_requests for update using (
  public.is_admin()
);

-- ==============================================================================
-- SANDRINO DOCS — NOTIFICATIONS, FACTURES PDF & SUIVI MEMBRES (PARTIE 11)
-- ==============================================================================
alter table public.profiles add column if not exists last_access_at timestamp with time zone;

alter table public.docs_payment_requests add column if not exists receipt_number text;
create unique index if not exists idx_docs_payment_receipt_number
  on public.docs_payment_requests(receipt_number)
  where receipt_number is not null;

alter table public.member_notifications add column if not exists category text;
alter table public.member_notifications add column if not exists dedupe_key text;
create unique index if not exists idx_member_notif_dedupe
  on public.member_notifications(user_id, dedupe_key)
  where dedupe_key is not null;

create table if not exists public.admin_notifications (
  id text primary key,
  type text not null,
  title text not null,
  message text not null,
  target_user_id text,
  target_user_name text,
  target_user_email text,
  reference_id text,
  is_read boolean not null default false,
  dedupe_key text unique,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

alter table public.admin_notifications enable row level security;

drop policy if exists "Admin notifications admin only" on public.admin_notifications;
create policy "Admin notifications admin only" on public.admin_notifications for all using (
  public.is_admin()
);

create table if not exists public.notification_settings (
  id text primary key default 'default',
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_by text
);

alter table public.notification_settings enable row level security;

drop policy if exists "Notification settings admin only" on public.notification_settings;
create policy "Notification settings admin only" on public.notification_settings for all using (
  public.is_admin()
);

-- ==============================================================================
-- SANDRINO DOCS — SERVICE CLIENT, ASSISTANCE, RÉCLAMATIONS & FAQ (PARTIE 12)
-- ==============================================================================
alter table public.support_tickets add column if not exists priority text not null default 'normal';
alter table public.support_tickets add column if not exists transaction_ref text;
alter table public.support_tickets add column if not exists attachments jsonb not null default '[]'::jsonb;

alter table public.support_messages add column if not exists attachments jsonb not null default '[]'::jsonb;

do $$
begin
  alter table public.support_tickets drop constraint if exists support_tickets_status_check;
  alter table public.support_tickets
    add constraint support_tickets_status_check
    check (status in ('new', 'pending', 'in_progress', 'answered', 'resolved', 'closed'));
exception when others then
  null;
end $$;

create table if not exists public.support_internal_notes (
  id text primary key,
  ticket_id text not null,
  author_email text not null,
  author_name text not null,
  content text not null,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

alter table public.support_internal_notes enable row level security;

drop policy if exists "Support internal notes admin only" on public.support_internal_notes;
create policy "Support internal notes admin only" on public.support_internal_notes for all using (
  public.is_admin()
);

create table if not exists public.support_faqs (
  id text primary key,
  category text not null,
  question text not null,
  answer text not null,
  sort_order integer not null default 1,
  is_published boolean not null default true,
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

alter table public.support_faqs enable row level security;

drop policy if exists "Support faqs public read" on public.support_faqs;
create policy "Support faqs public read" on public.support_faqs for select using (
  is_published = true or public.is_admin()
);

drop policy if exists "Support faqs admin write" on public.support_faqs;
create policy "Support faqs admin write" on public.support_faqs for all using (
  public.is_admin()
);

insert into storage.buckets (id, name, public)
values ('private_support_files', 'private_support_files', false)
on conflict (id) do update set public = false;

-- ==============================================================================
-- SANDRINO DOCS — INTELLIGENCE ARTIFICIELLE, HISTORIQUE IA & EXPORTS MULTI-FORMATS (PARTIE 13)
-- ==============================================================================
create table if not exists public.ai_module_config (
  id text primary key default 'default',
  config jsonb not null default '{}'::jsonb,
  updated_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_by text
);

alter table public.ai_module_config enable row level security;

drop policy if exists "AI config authenticated read" on public.ai_module_config;
create policy "AI config authenticated read" on public.ai_module_config for select using (true);

drop policy if exists "AI config admin write" on public.ai_module_config;
create policy "AI config admin write" on public.ai_module_config for all using (
  public.is_admin()
);

create table if not exists public.ai_request_history (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  user_email text,
  user_name text,
  mode text not null check (mode in ('document_generation', 'prompt_document', 'assistant')),
  action_id text not null,
  action_label text not null,
  template_id text,
  template_name text,
  category_name text,
  prompt_summary text not null,
  response_preview text,
  generated_doc_id text,
  credits_consumed integer not null default 0,
  status text not null check (status in ('success', 'error')),
  error_code text,
  error_message text,
  model_used text not null,
  input_tokens integer,
  output_tokens integer,
  total_tokens integer,
  estimated_cost_usd numeric,
  duration_ms integer not null default 0,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_ai_history_user_date on public.ai_request_history(user_id, created_at desc);

alter table public.ai_request_history enable row level security;

drop policy if exists "AI history own or admin read" on public.ai_request_history;
create policy "AI history own or admin read" on public.ai_request_history for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "AI history insert own" on public.ai_request_history;
create policy "AI history insert own" on public.ai_request_history for insert with check (
  auth.uid() = user_id or public.is_admin()
);

create table if not exists public.doc_file_exports (
  id text primary key,
  generated_doc_id text not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  user_email text,
  user_name text,
  template_id text not null,
  template_name text not null,
  category_name text not null,
  document_name text not null,
  format text not null check (format in ('pdf', 'docx', 'txt')),
  file_name text not null,
  mime_type text not null,
  page_format text,
  file_size integer not null default 0,
  storage_path text not null,
  doc_created_at timestamp with time zone not null,
  doc_updated_at timestamp with time zone,
  exported_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_doc_file_exports_user on public.doc_file_exports(user_id, exported_at desc);

alter table public.doc_file_exports enable row level security;

drop policy if exists "Doc file exports own or admin read" on public.doc_file_exports;
create policy "Doc file exports own or admin read" on public.doc_file_exports for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Doc file exports insert own" on public.doc_file_exports;
create policy "Doc file exports insert own" on public.doc_file_exports for insert with check (
  auth.uid() = user_id
);

drop policy if exists "Doc file exports delete own" on public.doc_file_exports;
create policy "Doc file exports delete own" on public.doc_file_exports for delete using (
  auth.uid() = user_id or public.is_admin()
);

-- ==========================================
-- SANDRINO AFFILIATION — PARTIE 2 : INSCRIPTION ET ACTIVATION DES AFFILIÉS
-- ==========================================

create table if not exists public.affiliate_accounts (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade not null unique,
  full_name text not null,
  email text not null,
  phone text not null,
  country text not null,
  city text not null,
  payout_method text not null check (payout_method in ('T-Money', 'Moov Money')),
  mobile_money_number text not null,
  accepted_terms boolean not null default true,
  accepted_terms_at timestamp with time zone not null default timezone('utc'::text, now()),
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'suspended')),
  allow_resubmission boolean not null default false,
  applied_at timestamp with time zone not null default timezone('utc'::text, now()),
  activated_at timestamp with time zone,
  rejection_reason text,
  suspension_reason text,
  admin_note text,
  admin_id uuid,
  admin_email text,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_affiliate_accounts_user_id on public.affiliate_accounts(user_id);
create index if not exists idx_affiliate_accounts_status on public.affiliate_accounts(status, updated_at desc);

create table if not exists public.affiliate_status_history (
  id text primary key,
  affiliate_id text references public.affiliate_accounts(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  previous_status text not null check (previous_status in ('not_registered', 'pending', 'active', 'rejected', 'suspended')),
  new_status text not null check (new_status in ('pending', 'active', 'rejected', 'suspended')),
  reason text,
  note text,
  actor_role text not null check (actor_role in ('member', 'admin')),
  actor_id text,
  actor_email text,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_affiliate_history_affiliate on public.affiliate_status_history(affiliate_id, created_at desc);

create or replace function public.protect_affiliate_sensitive_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      if new.status <> 'pending' then
        raise exception 'Seul un administrateur peut activer ou modifier ce statut affilié.';
      end if;
      new.allow_resubmission := false;
      new.activated_at := null;
      new.rejection_reason := null;
      new.suspension_reason := null;
      new.admin_note := null;
      new.admin_id := null;
      new.admin_email := null;
    elsif tg_op = 'UPDATE' then
      -- Un membre ne peut soumettre à nouveau que si sa demande précédente a été refusée avec autorisation explicite
      if old.status <> 'rejected' or old.allow_resubmission is not true then
        raise exception 'Modification du dossier affilié réservée à l''administration.';
      end if;
      if new.status <> 'pending' then
        raise exception 'Seul un administrateur peut valider ou changer le statut affilié.';
      end if;
      new.allow_resubmission := false;
      new.activated_at := null;
      new.rejection_reason := null;
      new.suspension_reason := null;
      new.admin_note := null;
      new.admin_id := null;
      new.admin_email := null;
    end if;
  end if;
  new.updated_at := timezone('utc'::text, now());
  return new;
end;
$$;

drop trigger if exists trg_protect_affiliate_sensitive_fields on public.affiliate_accounts;
create trigger trg_protect_affiliate_sensitive_fields
before insert or update on public.affiliate_accounts
for each row execute function public.protect_affiliate_sensitive_fields();

alter table public.affiliate_accounts enable row level security;
alter table public.affiliate_status_history enable row level security;

drop policy if exists "Affiliate accounts own or admin read" on public.affiliate_accounts;
create policy "Affiliate accounts own or admin read" on public.affiliate_accounts for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Affiliate accounts own pending insert" on public.affiliate_accounts;
create policy "Affiliate accounts own pending insert" on public.affiliate_accounts for insert with check (
  (auth.uid() = user_id and status = 'pending' and accepted_terms = true) or public.is_admin()
);

drop policy if exists "Affiliate accounts admin or allowed resubmit update" on public.affiliate_accounts;
create policy "Affiliate accounts admin or allowed resubmit update" on public.affiliate_accounts for update using (
  public.is_admin() or (auth.uid() = user_id and status = 'rejected' and allow_resubmission = true)
) with check (
  public.is_admin() or (auth.uid() = user_id and status = 'pending')
);

drop policy if exists "Affiliate accounts admin delete" on public.affiliate_accounts;
create policy "Affiliate accounts admin delete" on public.affiliate_accounts for delete using (
  public.is_admin()
);

drop policy if exists "Affiliate history own or admin read" on public.affiliate_status_history;
create policy "Affiliate history own or admin read" on public.affiliate_status_history for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Affiliate history own pending or admin insert" on public.affiliate_status_history;
create policy "Affiliate history own pending or admin insert" on public.affiliate_status_history for insert with check (
  public.is_admin() or (auth.uid() = user_id and actor_role = 'member' and new_status = 'pending')
);

-- ==========================================
-- SANDRINO AFFILIATION — PARTIE 3 : IDENTIFIANTS, LIENS, CLICS & ATTRIBUTION DES COMMANDES
-- ==========================================

alter table public.affiliate_accounts
  add column if not exists affiliate_code_id text unique,
  add column if not exists referral_code text unique;

create table if not exists public.affiliate_links (
  id text primary key,
  affiliate_id text references public.affiliate_accounts(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  affiliate_code_id text not null,
  referral_code text not null,
  target_type text not null check (target_type in ('general', 'product', 'service', 'subscription')),
  target_id text not null,
  target_name text not null,
  target_category text,
  target_path text not null,
  is_active boolean not null default true,
  suspicious_flag boolean not null default false,
  suspicious_reason text,
  clicks_count integer not null default 0,
  valid_clicks_count integer not null default 0,
  blocked_clicks_count integer not null default 0,
  disabled_reason text,
  disabled_at timestamp with time zone,
  disabled_by text,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now()),
  unique (user_id, target_type, target_id)
);

create index if not exists idx_affiliate_links_user on public.affiliate_links(user_id, created_at desc);
create index if not exists idx_affiliate_links_code on public.affiliate_links(referral_code);

create or replace function public.protect_affiliate_link_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acc record;
begin
  if not public.is_admin() then
    select status, affiliate_code_id, referral_code into v_acc
    from public.affiliate_accounts
    where id = new.affiliate_id and user_id = auth.uid();

    if not found or v_acc.status <> 'active' then
      raise exception 'Seul un affilié actif peut créer des liens d''affiliation.';
    end if;

    if tg_op = 'INSERT' then
      new.user_id := auth.uid();
      new.affiliate_code_id := v_acc.affiliate_code_id;
      new.referral_code := v_acc.referral_code;
      new.is_active := true;
      new.suspicious_flag := false;
      new.suspicious_reason := null;
      new.clicks_count := 0;
      new.valid_clicks_count := 0;
      new.blocked_clicks_count := 0;
      new.disabled_reason := null;
      new.disabled_at := null;
      new.disabled_by := null;
    elsif tg_op = 'UPDATE' then
      raise exception 'Modification directe des liens ou codes réservée à l''administration.';
    end if;
  end if;
  new.updated_at := timezone('utc'::text, now());
  return new;
end;
$$;

drop trigger if exists trg_protect_affiliate_link_fields on public.affiliate_links;
create trigger trg_protect_affiliate_link_fields
before insert or update on public.affiliate_links
for each row execute function public.protect_affiliate_link_fields();

create table if not exists public.affiliate_clicks (
  id text primary key,
  link_id text references public.affiliate_links(id) on delete cascade not null,
  affiliate_id text references public.affiliate_accounts(id) on delete cascade not null,
  affiliate_user_id uuid references auth.users(id) on delete cascade not null,
  affiliate_code_id text not null,
  referral_code text not null,
  target_type text not null,
  target_id text not null,
  target_name text not null,
  technical_hash text not null,
  visitor_token text,
  user_agent_summary text,
  is_valid_attribution boolean not null default true,
  is_suspicious boolean not null default false,
  suspicious_reason text,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_affiliate_clicks_link on public.affiliate_clicks(link_id, created_at desc);
create index if not exists idx_affiliate_clicks_aff on public.affiliate_clicks(affiliate_user_id, created_at desc);

create table if not exists public.affiliate_order_attributions (
  id text primary key,
  order_id text not null,
  order_number text not null unique,
  buyer_user_id uuid references auth.users(id) on delete cascade not null,
  affiliate_id text references public.affiliate_accounts(id) on delete cascade not null,
  affiliate_user_id uuid references auth.users(id) on delete cascade not null,
  affiliate_code_id text not null,
  referral_code text not null,
  link_id text references public.affiliate_links(id) on delete cascade not null,
  attribution_window_days integer not null default 30,
  attributed_at timestamp with time zone not null default timezone('utc'::text, now()),
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  constraint chk_no_self_affiliate_order check (buyer_user_id <> affiliate_user_id)
);

create index if not exists idx_affiliate_attr_buyer on public.affiliate_order_attributions(buyer_user_id, attributed_at desc);
create index if not exists idx_affiliate_attr_aff on public.affiliate_order_attributions(affiliate_user_id, attributed_at desc);

alter table public.affiliate_links enable row level security;
alter table public.affiliate_clicks enable row level security;
alter table public.affiliate_order_attributions enable row level security;

drop policy if exists "Affiliate links own or admin read" on public.affiliate_links;
create policy "Affiliate links own or admin read" on public.affiliate_links for select using (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Affiliate links active owner insert" on public.affiliate_links;
create policy "Affiliate links active owner insert" on public.affiliate_links for insert with check (
  auth.uid() = user_id or public.is_admin()
);

drop policy if exists "Affiliate links admin update" on public.affiliate_links;
create policy "Affiliate links admin update" on public.affiliate_links for update using (
  public.is_admin()
);

drop policy if exists "Affiliate clicks admin or own affiliate read" on public.affiliate_clicks;
create policy "Affiliate clicks admin or own affiliate read" on public.affiliate_clicks for select using (
  public.is_admin() or auth.uid() = affiliate_user_id
);

drop policy if exists "Affiliate order attributions admin or owner read" on public.affiliate_order_attributions;
create policy "Affiliate order attributions admin or owner read" on public.affiliate_order_attributions for select using (
  public.is_admin() or auth.uid() = affiliate_user_id
);

-- ==========================================
-- SANDRINO AFFILIATION — PARTIE 4 : PRODUITS ÉLIGIBLES, COMMISSIONS & VENTES ATTRIBUÉES
-- ==========================================

alter table public.affiliate_order_attributions
  add column if not exists items_summary text,
  add column if not exists total_amount numeric not null default 0 check (total_amount >= 0),
  add column if not exists payment_status text not null default 'payment_declared' check (payment_status in ('pending_payment', 'payment_declared', 'paid', 'rejected', 'cancelled')),
  add column if not exists payment_confirmed_at timestamp with time zone,
  add column if not exists payment_updated_at timestamp with time zone,
  add column if not exists payment_updated_by text;

create table if not exists public.affiliate_program_config (
  id text primary key default 'default',
  attribution_window_days integer not null default 30 check (attribution_window_days between 1 and 365),
  default_commission_mode text not null default 'percentage' check (default_commission_mode in ('percentage', 'fixed')),
  product_default_rate numeric not null default 15 check (product_default_rate between 0 and 90),
  service_default_rate numeric not null default 10 check (service_default_rate between 0 and 90),
  subscription_default_rate numeric not null default 15 check (subscription_default_rate between 0 and 90),
  product_fixed_amount_fcfa numeric not null default 1000 check (product_fixed_amount_fcfa >= 0),
  service_fixed_amount_fcfa numeric not null default 2500 check (service_fixed_amount_fcfa >= 0),
  subscription_fixed_amount_fcfa numeric not null default 1000 check (subscription_fixed_amount_fcfa >= 0),
  auto_validate_on_confirmed_payment boolean not null default false,
  min_withdrawal_amount_fcfa numeric not null default 2000 check (min_withdrawal_amount_fcfa >= 500),
  updated_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_by text
);

create table if not exists public.affiliate_offer_rules (
  key text primary key,
  target_type text not null check (target_type in ('product', 'service', 'subscription')),
  target_id text not null,
  eligible boolean not null default true,
  use_custom_commission boolean not null default false,
  commission_mode text check (commission_mode in ('percentage', 'fixed')),
  commission_value numeric check (commission_value >= 0),
  updated_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_by text,
  unique (target_type, target_id)
);

create table if not exists public.affiliate_commissions (
  id text primary key,
  attribution_id text references public.affiliate_order_attributions(id) on delete cascade not null,
  order_id text not null,
  order_number text not null,
  affiliate_id text references public.affiliate_accounts(id) on delete cascade not null,
  affiliate_user_id uuid references auth.users(id) on delete cascade not null,
  affiliate_code_id text not null,
  referral_code text not null,
  target_type text not null check (target_type in ('product', 'service', 'subscription')),
  target_id text not null,
  target_name text not null,
  order_amount numeric not null check (order_amount >= 0),
  quantity integer not null default 1 check (quantity >= 1),
  commission_mode text not null check (commission_mode in ('percentage', 'fixed')),
  commission_rate_or_fixed numeric not null check (commission_rate_or_fixed >= 0),
  commission_amount numeric not null check (commission_amount >= 0),
  status text not null default 'pending_payment' check (status in ('pending_payment', 'awaiting_validation', 'validated', 'rejected', 'cancelled')),
  payment_confirmed boolean not null default false,
  payment_confirmed_at timestamp with time zone,
  validated_at timestamp with time zone,
  validated_by text,
  rejection_reason text,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now()),
  unique (order_number, target_type, target_id),
  constraint chk_affiliate_commission_paid_before_valid check (
    status <> 'validated' or payment_confirmed = true
  )
);

create index if not exists idx_affiliate_commissions_aff on public.affiliate_commissions(affiliate_user_id, created_at desc);
create index if not exists idx_affiliate_commissions_status on public.affiliate_commissions(status, created_at desc);

alter table public.affiliate_program_config enable row level security;
alter table public.affiliate_offer_rules enable row level security;
alter table public.affiliate_commissions enable row level security;

drop policy if exists "Affiliate config authenticated read" on public.affiliate_program_config;
create policy "Affiliate config authenticated read" on public.affiliate_program_config for select using (true);

drop policy if exists "Affiliate config admin write" on public.affiliate_program_config;
create policy "Affiliate config admin write" on public.affiliate_program_config for all using (
  public.is_admin()
);

drop policy if exists "Affiliate rules authenticated read" on public.affiliate_offer_rules;
create policy "Affiliate rules authenticated read" on public.affiliate_offer_rules for select using (true);

drop policy if exists "Affiliate rules admin write" on public.affiliate_offer_rules;
create policy "Affiliate rules admin write" on public.affiliate_offer_rules for all using (
  public.is_admin()
);

drop policy if exists "Affiliate commissions admin or own affiliate read" on public.affiliate_commissions;
create policy "Affiliate commissions admin or own affiliate read" on public.affiliate_commissions for select using (
  public.is_admin() or auth.uid() = affiliate_user_id
);

drop policy if exists "Affiliate commissions admin write" on public.affiliate_commissions;
create policy "Affiliate commissions admin write" on public.affiliate_commissions for all using (
  public.is_admin()
);

-- ==========================================
-- SANDRINO AFFILIATION — PARTIE 5 : SUIVI & ATTRIBUTION DES VENTES AUX AFFILIÉS
-- ==========================================

alter table public.affiliate_order_attributions
  add column if not exists initial_click_at timestamp with time zone,
  add column if not exists payment_method text,
  add column if not exists transaction_ref text,
  add column if not exists status_history jsonb not null default '[]'::jsonb;

alter table public.affiliate_order_attributions
  drop constraint if exists affiliate_order_attributions_payment_status_check;

alter table public.affiliate_order_attributions
  add constraint affiliate_order_attributions_payment_status_check check (
    payment_status in (
      'pending_payment',
      'payment_declared',
      'payment_verifying',
      'paid',
      'rejected',
      'cancelled',
      'refunded'
    )
  );

create unique index if not exists uq_affiliate_attr_order_id
  on public.affiliate_order_attributions(order_id);

create table if not exists public.affiliate_attribution_history (
  id text primary key,
  attribution_id text references public.affiliate_order_attributions(id) on delete cascade not null,
  order_number text not null,
  previous_status text,
  new_status text not null,
  actor_role text not null check (actor_role in ('system', 'member', 'admin')),
  actor_email text,
  note text,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_affiliate_attr_history_attr
  on public.affiliate_attribution_history(attribution_id, created_at desc);

create or replace function public.protect_affiliate_attribution_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    if tg_op = 'UPDATE' then
      if new.affiliate_id <> old.affiliate_id
         or new.affiliate_user_id <> old.affiliate_user_id
         or new.referral_code <> old.referral_code
         or new.link_id <> old.link_id then
        raise exception 'Seul un administrateur autorisé peut modifier l''affilié associé à une commande.';
      end if;
      if new.payment_status = 'paid' and old.payment_status <> 'paid' then
        raise exception 'Seul un administrateur autorisé peut confirmer le paiement d''une vente affiliée.';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_affiliate_attribution_fields on public.affiliate_order_attributions;
create trigger trg_protect_affiliate_attribution_fields
before update on public.affiliate_order_attributions
for each row execute function public.protect_affiliate_attribution_fields();

alter table public.affiliate_attribution_history enable row level security;

drop policy if exists "Affiliate attribution history admin or owner read" on public.affiliate_attribution_history;
create policy "Affiliate attribution history admin or owner read" on public.affiliate_attribution_history for select using (
  public.is_admin()
  or exists (
    select 1 from public.affiliate_order_attributions a
    where a.id = attribution_id and a.affiliate_user_id = auth.uid()
  )
);

drop policy if exists "Affiliate attribution history admin write" on public.affiliate_attribution_history;
create policy "Affiliate attribution history admin write" on public.affiliate_attribution_history for all using (
  public.is_admin()
);

-- ==========================================
-- SANDRINO AFFILIATION — PARTIE 6 : CALCUL & GESTION DES COMMISSIONS
-- ==========================================

alter table public.affiliate_program_config
  add column if not exists commission_safety_delay_days integer not null default 0 check (commission_safety_delay_days between 0 and 90);

alter table public.affiliate_order_attributions
  add column if not exists rule_snapshots jsonb not null default '[]'::jsonb,
  add column if not exists refunded_amount numeric not null default 0 check (refunded_amount >= 0);

alter table public.affiliate_commissions
  add column if not exists original_commission_amount numeric check (original_commission_amount >= 0),
  add column if not exists refunded_order_amount numeric not null default 0 check (refunded_order_amount >= 0),
  add column if not exists available_at timestamp with time zone,
  add column if not exists paid_at timestamp with time zone,
  add column if not exists audit_history jsonb not null default '[]'::jsonb;

alter table public.affiliate_commissions
  drop constraint if exists affiliate_commissions_status_check;

alter table public.affiliate_commissions
  add constraint affiliate_commissions_status_check check (
    status in (
      'pending_payment',
      'awaiting_validation',
      'validated',
      'available',
      'withdrawing',
      'paid',
      'rejected',
      'cancelled',
      'cancelled_refund'
    )
  );

alter table public.affiliate_commissions
  drop constraint if exists chk_affiliate_commission_paid_before_valid;

alter table public.affiliate_commissions
  add constraint chk_affiliate_commission_paid_before_valid check (
    status not in ('validated', 'available', 'withdrawing', 'paid') or payment_confirmed = true
  );

create table if not exists public.affiliate_rule_history (
  id text primary key,
  scope text not null check (scope in ('program_config', 'offer_rule')),
  target_key text,
  target_label text not null,
  previous_summary text not null,
  new_summary text not null,
  admin_email text not null,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_affiliate_rule_history_created
  on public.affiliate_rule_history(created_at desc);

create table if not exists public.affiliate_commission_adjustments (
  id text primary key,
  commission_id text references public.affiliate_commissions(id) on delete cascade not null,
  order_number text not null,
  affiliate_id text references public.affiliate_accounts(id) on delete cascade not null,
  affiliate_user_id uuid references auth.users(id) on delete cascade not null,
  target_name text not null,
  adjustment_amount_fcfa numeric not null,
  reason text not null,
  type text not null check (type in ('refund_clawback', 'partial_refund_clawback', 'admin_correction_clawback')),
  admin_email text not null,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_affiliate_comm_adjustments_aff
  on public.affiliate_commission_adjustments(affiliate_user_id, created_at desc);

create or replace function public.protect_affiliate_commission_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Seul un administrateur autorisé ou le serveur peut créer, valider ou modifier une commission.';
  end if;
  new.updated_at := timezone('utc'::text, now());
  return new;
end;
$$;

drop trigger if exists trg_protect_affiliate_commission_fields on public.affiliate_commissions;
create trigger trg_protect_affiliate_commission_fields
before insert or update on public.affiliate_commissions
for each row execute function public.protect_affiliate_commission_fields();

alter table public.affiliate_rule_history enable row level security;
alter table public.affiliate_commission_adjustments enable row level security;

drop policy if exists "Affiliate rule history admin read" on public.affiliate_rule_history;
create policy "Affiliate rule history admin read" on public.affiliate_rule_history for select using (
  public.is_admin()
);

drop policy if exists "Affiliate rule history admin write" on public.affiliate_rule_history;
create policy "Affiliate rule history admin write" on public.affiliate_rule_history for all using (
  public.is_admin()
);

drop policy if exists "Affiliate adjustments admin or owner read" on public.affiliate_commission_adjustments;
create policy "Affiliate adjustments admin or owner read" on public.affiliate_commission_adjustments for select using (
  public.is_admin() or auth.uid() = affiliate_user_id
);

drop policy if exists "Affiliate adjustments admin write" on public.affiliate_commission_adjustments;
create policy "Affiliate adjustments admin write" on public.affiliate_commission_adjustments for all using (
  public.is_admin()
);

-- ==========================================
-- SANDRINO AFFILIATION — PARTIE 7 : TABLEAU DE BORD, OBJECTIFS & CLASSEMENT
-- ==========================================

alter table public.affiliate_program_config
  add column if not exists personal_goals_enabled boolean not null default true,
  add column if not exists public_leaderboard_enabled boolean not null default true;

alter table public.affiliate_accounts
  add column if not exists public_display_name text;

create table if not exists public.affiliate_personal_goals (
  id text primary key,
  affiliate_id text references public.affiliate_accounts(id) on delete cascade not null,
  affiliate_user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  metric text not null check (metric in ('clicks', 'confirmed_sales', 'commissions_fcfa')),
  target_value numeric not null check (target_value > 0),
  period_label text,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_affiliate_goals_user
  on public.affiliate_personal_goals(affiliate_user_id, created_at desc);

alter table public.affiliate_personal_goals enable row level security;

drop policy if exists "Affiliate goals active owner read" on public.affiliate_personal_goals;
create policy "Affiliate goals active owner read" on public.affiliate_personal_goals for select using (
  public.is_admin() or (
    auth.uid() = affiliate_user_id and exists (
      select 1 from public.affiliate_accounts a
      where a.user_id = auth.uid() and a.status = 'active'
    )
  )
);

drop policy if exists "Affiliate goals active owner write" on public.affiliate_personal_goals;
create policy "Affiliate goals active owner write" on public.affiliate_personal_goals for all using (
  auth.uid() = affiliate_user_id and exists (
    select 1 from public.affiliate_accounts a
    where a.user_id = auth.uid() and a.status = 'active'
  ) and exists (
    select 1 from public.affiliate_program_config cfg
    where cfg.personal_goals_enabled = true
  )
);

-- ==========================================
-- SANDRINO AFFILIATION — PARTIE 8 : DEMANDES DE RETRAIT & PAIEMENTS DES AFFILIÉS
-- ==========================================

alter table public.affiliate_program_config
  add column if not exists withdrawals_enabled boolean not null default true,
  add column if not exists enabled_withdrawal_methods jsonb not null default '["T-Money", "Moov Money"]'::jsonb,
  add column if not exists withdrawal_terms_text text,
  add column if not exists withdrawal_info_message text;

alter table public.affiliate_commissions
  add column if not exists withdrawn_paid_fcfa numeric not null default 0 check (withdrawn_paid_fcfa >= 0);

create table if not exists public.affiliate_withdrawals (
  id text primary key,
  request_number text not null unique,
  affiliate_id text references public.affiliate_accounts(id) on delete restrict not null,
  affiliate_user_id uuid references auth.users(id) on delete restrict not null,
  affiliate_code_id text not null,
  referral_code text not null,
  affiliate_name text not null,
  affiliate_email text not null,
  amount_requested_fcfa numeric not null check (amount_requested_fcfa > 0),
  payout_method text not null check (payout_method in ('T-Money', 'Moov Money')),
  mobile_money_number text not null,
  account_holder_name text not null,
  comment text,
  status text not null default 'pending' check (
    status in ('pending', 'processing', 'approved', 'paid', 'rejected', 'cancelled')
  ),
  reserved_amount_fcfa numeric not null default 0 check (reserved_amount_fcfa >= 0),
  requested_at timestamp with time zone not null default timezone('utc'::text, now()),
  processing_at timestamp with time zone,
  processing_by text,
  approved_at timestamp with time zone,
  approved_by text,
  rejected_at timestamp with time zone,
  rejected_by text,
  rejection_reason text,
  cancelled_at timestamp with time zone,
  cancelled_by text,
  cancellation_reason text,
  paid_at timestamp with time zone,
  paid_confirmed_at timestamp with time zone,
  paid_confirmed_by text,
  amount_paid_fcfa numeric check (amount_paid_fcfa is null or amount_paid_fcfa > 0),
  payout_method_used text check (payout_method_used is null or payout_method_used in ('T-Money', 'Moov Money')),
  beneficiary_number_used text,
  transaction_ref text,
  admin_comment text,
  has_payment_proof boolean not null default false,
  payment_proof_file_name text,
  payment_proof_mime_type text,
  receipt_number text unique,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now()),
  constraint chk_withdrawal_rejected_reason check (
    status <> 'rejected' or (rejection_reason is not null and length(trim(rejection_reason)) >= 3)
  ),
  constraint chk_withdrawal_paid_confirmed check (
    status <> 'paid' or (
      amount_paid_fcfa is not null
      and paid_at is not null
      and paid_confirmed_by is not null
      and receipt_number is not null
    )
  )
);

create index if not exists idx_affiliate_withdrawals_user
  on public.affiliate_withdrawals(affiliate_user_id, requested_at desc);
create index if not exists idx_affiliate_withdrawals_status
  on public.affiliate_withdrawals(status, requested_at desc);

create table if not exists public.affiliate_withdrawal_events (
  id text primary key,
  withdrawal_id text references public.affiliate_withdrawals(id) on delete restrict not null,
  request_number text not null,
  previous_status text,
  new_status text not null check (
    new_status in ('pending', 'processing', 'approved', 'paid', 'rejected', 'cancelled')
  ),
  action text not null check (
    action in ('requested', 'processing', 'approved', 'paid_confirmed', 'rejected', 'cancelled')
  ),
  actor_role text not null check (actor_role in ('member', 'admin', 'system')),
  actor_id text,
  actor_email text,
  reason text,
  note text,
  amount_fcfa numeric,
  transaction_ref text,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_affiliate_withdrawal_events_wid
  on public.affiliate_withdrawal_events(withdrawal_id, created_at desc);

create or replace function public.protect_affiliate_withdrawal_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'L''historique financier des retraits affiliés est immuable : la suppression est interdite.';
  end if;

  if not public.is_admin() then
    if tg_op = 'UPDATE' then
      raise exception 'Seul un administrateur autorisé peut modifier le statut ou le paiement d''une demande de retrait.';
    end if;
    if tg_op = 'INSERT' then
      if new.status <> 'pending' or new.paid_at is not null or new.paid_confirmed_by is not null or new.receipt_number is not null then
        raise exception 'Une nouvelle demande de retrait doit obligatoirement démarrer au statut pending sans paiement ni reçu prérempli.';
      end if;
    end if;
  end if;

  new.updated_at := timezone('utc'::text, now());
  return new;
end;
$$;

drop trigger if exists trg_protect_affiliate_withdrawal_fields on public.affiliate_withdrawals;
create trigger trg_protect_affiliate_withdrawal_fields
before insert or update or delete on public.affiliate_withdrawals
for each row execute function public.protect_affiliate_withdrawal_fields();

create or replace function public.protect_affiliate_withdrawal_events_immutable()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'Le journal d''audit des retraits affiliés est immuable et ne peut être ni modifié ni supprimé.';
end;
$$;

drop trigger if exists trg_protect_affiliate_withdrawal_events_immutable on public.affiliate_withdrawal_events;
create trigger trg_protect_affiliate_withdrawal_events_immutable
before update or delete on public.affiliate_withdrawal_events
for each row execute function public.protect_affiliate_withdrawal_events_immutable();

-- Fonction atomique côté PostgreSQL avec verrou consultatif par affilié contre les doubles demandes simultanées
create or replace function public.request_affiliate_withdrawal(
  p_amount_fcfa numeric,
  p_payout_method text,
  p_mobile_money_number text,
  p_account_holder_name text,
  p_comment text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_aff record;
  v_cfg record;
  v_available numeric := 0;
  v_reserved numeric := 0;
  v_adjustments numeric := 0;
  v_net_withdrawable numeric := 0;
  v_new_id text;
  v_req_num text;
begin
  if v_uid is null then
    raise exception 'Connexion requise.';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  select * into v_aff from public.affiliate_accounts where user_id = v_uid limit 1;
  if v_aff is null or v_aff.status <> 'active' then
    raise exception 'Seuls les affiliés actifs peuvent demander un retrait.';
  end if;

  select * into v_cfg from public.affiliate_program_config limit 1;
  if v_cfg is not null and v_cfg.withdrawals_enabled = false then
    raise exception 'Les demandes de retrait sont temporairement suspendues par l''administration.';
  end if;

  if p_payout_method not in ('T-Money', 'Moov Money') then
    raise exception 'Mode de paiement invalide.';
  end if;

  if p_amount_fcfa is null or p_amount_fcfa <= 0 then
    raise exception 'Le montant demandé doit être strictement positif.';
  end if;

  if v_cfg is not null and p_amount_fcfa < v_cfg.min_withdrawal_amount_fcfa then
    raise exception 'Le montant demandé est inférieur au seuil minimum requis.';
  end if;

  select coalesce(sum(greatest(0, commission_amount - coalesce(withdrawn_paid_fcfa, 0))), 0)
  into v_available
  from public.affiliate_commissions
  where affiliate_user_id = v_uid and status = 'available' and payment_confirmed = true;

  select coalesce(sum(amount_requested_fcfa), 0)
  into v_reserved
  from public.affiliate_withdrawals
  where affiliate_user_id = v_uid and status in ('pending', 'processing', 'approved');

  select coalesce(sum(adjustment_amount_fcfa), 0)
  into v_adjustments
  from public.affiliate_commission_adjustments
  where affiliate_user_id = v_uid;

  v_net_withdrawable := greatest(0, v_available + v_adjustments - v_reserved);

  if p_amount_fcfa > v_net_withdrawable then
    raise exception 'Solde disponible insuffisant pour ce retrait.';
  end if;

  v_new_id := 'affwd-' || extract(epoch from now())::bigint::text || '-' || substr(md5(random()::text), 1, 6);
  v_req_num := 'RET-' || to_char(now() at time zone 'UTC', 'YYYYMMDD') || '-' || upper(substr(md5(random()::text), 1, 5));

  insert into public.affiliate_withdrawals (
    id, request_number, affiliate_id, affiliate_user_id, affiliate_code_id, referral_code,
    affiliate_name, affiliate_email, amount_requested_fcfa, payout_method,
    mobile_money_number, account_holder_name, comment, status, reserved_amount_fcfa
  ) values (
    v_new_id, v_req_num, v_aff.id, v_uid, coalesce(v_aff.affiliate_code_id, ''), coalesce(v_aff.referral_code, ''),
    v_aff.full_name, v_aff.email, round(p_amount_fcfa), p_payout_method,
    trim(p_mobile_money_number), trim(p_account_holder_name), nullif(trim(coalesce(p_comment, '')), ''),
    'pending', round(p_amount_fcfa)
  );

  insert into public.affiliate_withdrawal_events (
    id, withdrawal_id, request_number, previous_status, new_status, action,
    actor_role, actor_id, actor_email, note, amount_fcfa
  ) values (
    'affwdev-' || extract(epoch from now())::bigint::text || '-' || substr(md5(random()::text), 1, 6),
    v_new_id, v_req_num, null, 'pending', 'requested',
    'member', v_uid::text, v_aff.email, 'Demande de retrait soumise par l''affilié', round(p_amount_fcfa)
  );

  return v_new_id;
end;
$$;

alter table public.affiliate_withdrawals enable row level security;
alter table public.affiliate_withdrawal_events enable row level security;

drop policy if exists "Affiliate withdrawals select own or admin" on public.affiliate_withdrawals;
create policy "Affiliate withdrawals select own or admin" on public.affiliate_withdrawals for select using (
  public.is_admin() or auth.uid() = affiliate_user_id
);

drop policy if exists "Affiliate withdrawals active owner insert pending" on public.affiliate_withdrawals;
create policy "Affiliate withdrawals active owner insert pending" on public.affiliate_withdrawals for insert with check (
  auth.uid() = affiliate_user_id
  and status = 'pending'
  and exists (
    select 1 from public.affiliate_accounts a
    where a.user_id = auth.uid() and a.status = 'active'
  )
);

drop policy if exists "Affiliate withdrawals admin update" on public.affiliate_withdrawals;
create policy "Affiliate withdrawals admin update" on public.affiliate_withdrawals for update using (
  public.is_admin()
);

drop policy if exists "Affiliate withdrawal events select own or admin" on public.affiliate_withdrawal_events;
create policy "Affiliate withdrawal events select own or admin" on public.affiliate_withdrawal_events for select using (
  public.is_admin() or exists (
    select 1 from public.affiliate_withdrawals w
    where w.id = withdrawal_id and w.affiliate_user_id = auth.uid()
  )
);

drop policy if exists "Affiliate withdrawal events admin insert" on public.affiliate_withdrawal_events;
create policy "Affiliate withdrawal events admin insert" on public.affiliate_withdrawal_events for insert with check (
  public.is_admin()
);

insert into storage.buckets (id, name, public)
values ('private_withdrawal_proofs', 'private_withdrawal_proofs', false)
on conflict (id) do update set public = false;

-- ============================================================================
-- SANDRINO AFFILIATION — PARTIE 9 : ADMINISTRATION COMPLÈTE, PARAMÈTRES,
-- COMMENTAIRES, ANNONCES & JOURNAL D'ACTIVITÉS IMMUABLE
-- ============================================================================

alter table public.affiliate_program_config
  add column if not exists program_enabled boolean not null default true,
  add column if not exists registrations_open boolean not null default true,
  add column if not exists acceptance_criteria_text text not null default 'Être membre inscrit SANDRINO avec un compte actif, renseigner un numéro Mobile Money valide (T-Money ou Moov Money) et respecter la charte de promotion loyale.',
  add column if not exists program_terms_text text not null default 'Les commissions sont calculées uniquement sur les ventes réelles confirmées et payées. Toute fraude, auto-commande abusive ou usurpation entraîne la suspension immédiate du compte affilié.';

alter table public.affiliate_offer_rules
  add column if not exists promotion_conditions text;

create table if not exists public.affiliate_admin_comments (
  id text primary key,
  affiliate_id text not null references public.affiliate_accounts(id) on delete cascade,
  comment text not null,
  admin_id uuid references auth.users(id) on delete set null,
  admin_email text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_affiliate_admin_comments_aff on public.affiliate_admin_comments(affiliate_id, created_at desc);

alter table public.affiliate_admin_comments enable row level security;

drop policy if exists "Affiliate admin comments admin only" on public.affiliate_admin_comments;
create policy "Affiliate admin comments admin only" on public.affiliate_admin_comments
  for all using (public.is_admin()) with check (public.is_admin());

create table if not exists public.affiliate_announcements (
  id text primary key,
  title text not null,
  message text not null,
  priority text not null default 'info' check (priority in ('info', 'important')),
  recipients_count integer not null default 0,
  admin_email text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_affiliate_announcements_created on public.affiliate_announcements(created_at desc);

alter table public.affiliate_announcements enable row level security;

drop policy if exists "Affiliate announcements select registered or admin" on public.affiliate_announcements;
create policy "Affiliate announcements select registered or admin" on public.affiliate_announcements
  for select using (
    public.is_admin() or exists (
      select 1 from public.affiliate_accounts a
      where a.user_id = auth.uid() and a.status in ('active', 'pending')
    )
  );

drop policy if exists "Affiliate announcements admin insert" on public.affiliate_announcements;
create policy "Affiliate announcements admin insert" on public.affiliate_announcements
  for insert with check (public.is_admin());

create table if not exists public.affiliate_admin_audit_log (
  id text primary key,
  category text not null check (category in ('affiliate', 'offer', 'link', 'sale', 'commission', 'withdrawal', 'config', 'announcement')),
  action_type text not null,
  action_label text not null,
  target_type text not null,
  target_id text not null,
  target_label text not null,
  previous_value text,
  new_value text,
  reason text,
  admin_id uuid references auth.users(id) on delete set null,
  admin_email text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_affiliate_admin_audit_created on public.affiliate_admin_audit_log(created_at desc);
create index if not exists idx_affiliate_admin_audit_category on public.affiliate_admin_audit_log(category, created_at desc);

create or replace function public.protect_affiliate_admin_audit_immutable()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Le journal d''activités administratives SANDRINO AFFILIATION est immuable : modification ou suppression interdite.';
end;
$$;

drop trigger if exists trg_affiliate_admin_audit_immutable on public.affiliate_admin_audit_log;
create trigger trg_affiliate_admin_audit_immutable
  before update or delete on public.affiliate_admin_audit_log
  for each row execute function public.protect_affiliate_admin_audit_immutable();

alter table public.affiliate_admin_audit_log enable row level security;

drop policy if exists "Affiliate admin audit select admin only" on public.affiliate_admin_audit_log;
create policy "Affiliate admin audit select admin only" on public.affiliate_admin_audit_log
  for select using (public.is_admin());

drop policy if exists "Affiliate admin audit insert admin only" on public.affiliate_admin_audit_log;
create policy "Affiliate admin audit insert admin only" on public.affiliate_admin_audit_log
  for insert with check (public.is_admin());




