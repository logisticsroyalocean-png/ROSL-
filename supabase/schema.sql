-- Royal Ocean portal — Supabase schema
-- Run once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to re-run: objects are created "if not exists" / replaced.
--
-- Security model (enforced by the database, not the web page):
--   admin  : everything, incl. approvals, agent payments, suspending client logins
--   staff  : all jobs, clients, requests, invoices; cannot approve or pay agents
--   admin and staff both need two-step sign-in: with only a password the database shows them nothing
--   every price change is recorded in price_log, which nobody can edit from the website
--   client : only rows of their own company; "tracking" users see no invoices;
--            or invoice files; clients never see job prices (kept in shipment_costs, staff-only)

create extension if not exists pgcrypto;

-- ───────────────────────── tables ─────────────────────────
create table if not exists public.clients (
  id        text primary key,                      -- client ID shown in the portal, e.g. 5732
  company   text not null,
  status    text not null default 'Active' check (status in ('Active','Suspended')),
  manager   uuid,                                  -- staff profile id
  terms     text not null default '50% advance · balance on arrival',
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  name       text not null default '',
  role       text not null default 'none' check (role in ('admin','staff','client','none')),
  client_id  text references public.clients(id) on delete set null,
  access     text not null default 'full' check (access in ('full','tracking','finance')),
  status     text not null default 'Invited' check (status in ('Active','Invited','Suspended')),
  must_change boolean not null default true,
  last_login date,
  title      text,
  color      text default '#4d6dd6',
  created_at timestamptz not null default now()
);
alter table public.clients drop constraint if exists clients_manager_fkey;
alter table public.clients add constraint clients_manager_fkey foreign key (manager) references public.profiles(id) on delete set null;

create table if not exists public.shipments (
  id        text primary key default gen_random_uuid()::text,
  booking   text not null unique,
  client_id text not null references public.clients(id) on delete restrict,
  dir       text not null default 'EXPORT' check (dir in ('IMPORT','EXPORT')),
  mode      text not null default 'FCL by Sea',
  type      text not null default '40ft High Cube',
  qty       int  not null default 1 check (qty > 0),
  pol       text not null,
  pod       text not null,
  etd       date,
  eta       date,
  stage     int  not null default 0 check (stage between 0 and 6),
  delayed   boolean not null default false,
  vessel    text default '',
  container text default '',
  owner     uuid references public.profiles(id) on delete set null,
  docs      text[] not null default '{}',           -- document types available
  pending   text[] not null default '{}',           -- documents requested from the client
  created_at timestamptz not null default now()
);

-- job prices live apart so clients can never read them; clients see what they owe in invoices
create table if not exists public.shipment_costs (
  shipment_id text primary key references public.shipments(id) on delete cascade,
  sell numeric(12,2) not null default 0,             -- what the client pays
  buy  numeric(12,2) not null default 0              -- agent + carrier cost
);
-- Databases created before the selling price moved here: copy it across, then drop the old column.
alter table public.shipment_costs add column if not exists sell numeric(12,2) not null default 0;
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'shipments' and column_name = 'sell') then
    insert into public.shipment_costs (shipment_id, sell) select id, sell from public.shipments
      on conflict (shipment_id) do update set sell = excluded.sell;
    alter table public.shipments drop column sell;
  end if;
end $$;

create table if not exists public.invoices (
  id          text primary key,
  client_id   text not null references public.clients(id) on delete restrict,
  shipment_id text references public.shipments(id) on delete set null,
  amount      numeric(12,2) not null check (amount >= 0),
  paid        numeric(12,2) not null default 0 check (paid >= 0),
  due         date not null,
  issued      date not null default current_date,
  doc         jsonb                                  -- what the printed invoice shows; amount and paid above are in USD
);
alter table public.invoices add column if not exists doc jsonb;

-- Job and invoice numbers: {MM} month, {YY} year, {N} running number, e.g. ROSL-082642.
-- Set the starting numbers in the dashboard: Finance → Invoice settings.
create table if not exists public.numbering (
  kind    text primary key check (kind in ('job','invoice')),
  pattern text not null check (pattern like '%{N}%'),
  digits  int  not null check (digits between 1 and 6),
  next    int  not null default 1 check (next > 0),
  monthly boolean not null default true,             -- start again from 1 every month
  period  text not null default ''                   -- month the running number belongs to, e.g. 2026-08
);
insert into public.numbering (kind, pattern, digits) values ('job', 'ROSL-{MM}{YY}{N}', 2), ('invoice', 'ROSL-{MM}{YY}{N}', 3)
  on conflict (kind) do nothing;

-- key 'company' holds the letterhead, NTN, bank details and notes printed on invoices
create table if not exists public.settings (
  key   text primary key,
  value jsonb not null
);

create table if not exists public.payables (
  id          text primary key,
  agent       text not null,
  shipment_id text references public.shipments(id) on delete set null,
  amount      numeric(12,2) not null,
  due         date not null,
  status      text not null default 'Scheduled' check (status in ('Awaiting approval','Scheduled','Paid'))
);

create table if not exists public.approvals (
  id     text primary key default gen_random_uuid()::text,
  ref    text,
  title  text not null,
  detail text not null default '',
  status text not null default 'Pending' check (status in ('Pending','Approved','Rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.requests (
  id            text primary key default gen_random_uuid()::text,
  client_id     text not null references public.clients(id) on delete cascade,
  from_shipment text references public.shipments(id) on delete set null,
  pol   text not null,
  pod   text not null,
  type  text not null,
  qty   int  not null default 1 check (qty > 0),
  mode  text not null,
  ready date,
  notes text default '',
  status text not null default 'Requested' check (status in ('Requested','Quoted','Booked','Declined')),
  created date not null default current_date,
  created_by uuid default auth.uid()
);

create table if not exists public.activity (
  id  bigserial primary key,
  t   text not null,
  d   text not null default '',
  c   text not null default 'blue',
  at  timestamptz not null default now(),
  actor uuid default auth.uid()
);

-- Who changed which price. Filled by triggers below, so it can't be skipped.
create table if not exists public.price_log (
  id      bigserial primary key,
  at      timestamptz not null default now(),
  actor   uuid,
  name    text not null default '',                  -- kept after the person's login is removed
  kind    text not null,                             -- Job, Invoice, Agent payment, Invoice settings
  ref     text not null,                             -- job, invoice or payment number
  ref_id  text not null,
  field   text not null,
  old     text,
  new     text
);
create index if not exists price_log_ref_idx on public.price_log(ref_id);

create index if not exists shipments_client_idx on public.shipments(client_id);
create index if not exists invoices_client_idx on public.invoices(client_id);
create index if not exists requests_client_idx on public.requests(client_id);
create index if not exists profiles_client_idx on public.profiles(client_id);

-- ───────────────────── helper functions ─────────────────────
-- SECURITY DEFINER so they can read profiles without tripping RLS recursion.
-- Staff and admins only count as such after two-step sign-in ("aal2").
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select role from profiles where id = auth.uid() and status <> 'Suspended'
    and (role not in ('admin','staff') or auth.jwt()->>'aal' = 'aal2')), 'none')
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role() in ('admin','staff')
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role() = 'admin'
$$;

-- The signed-in client's company — NULL if not a client, or if the login or company is suspended.
create or replace function public.my_client_id() returns text
language sql stable security definer set search_path = public as $$
  select p.client_id from profiles p join clients c on c.id = p.client_id
  where p.id = auth.uid() and p.role = 'client' and p.status <> 'Suspended' and c.status <> 'Suspended'
$$;

create or replace function public.my_access() returns text
language sql stable security definer set search_path = public as $$
  select access from profiles where id = auth.uid()
$$;

-- New auth user → profile row. Role/company come from app_metadata, which only
-- the server (service role) can set — users cannot give themselves a role.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, name, role, client_id)
  values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    coalesce(new.raw_app_meta_data->>'role', 'none'),
    new.raw_app_meta_data->>'client_id'
  )
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Records changes to money and bank details. First trigger argument: what it is; the rest: columns to watch.
create or replace function public.log_price() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb := case when tg_op = 'INSERT' then '{}' else to_jsonb(old) end;
  n jsonb := case when tg_op = 'DELETE' then '{}' else to_jsonb(new) end;
  r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  rid text; label text; f text;
  who text := coalesce((select name from profiles where id = auth.uid()), 'Database');
begin
  if tg_table_name = 'invoices' then
    o := o || jsonb_build_object('bank', o #>> '{doc,company,bank}'); n := n || jsonb_build_object('bank', n #>> '{doc,company,bank}');
  elsif tg_table_name = 'settings' then
    o := o || jsonb_build_object('bank', o #>> '{value,bank}'); n := n || jsonb_build_object('bank', n #>> '{value,bank}');
  end if;
  rid := coalesce(r->>'shipment_id', r->>'id', r->>'key');
  if tg_table_name in ('invoices','payables') then rid := r->>'id'; end if;
  label := rid;
  if tg_table_name = 'shipment_costs' then label := coalesce((select booking from shipments where id = rid), rid); end if;
  foreach f in array tg_argv[1:] loop
    if (o->>f) is distinct from (n->>f)
      -- a new record only logs its opening amounts, and not zeros
      and (case when tg_op <> 'INSERT' then true when f in ('sell','buy','amount','paid') then (n->>f)::numeric <> 0 else false end) then
      insert into price_log (actor, name, kind, ref, ref_id, field, old, new)
      values (auth.uid(), who, tg_argv[0], label, rid, f, o->>f, n->>f);
    end if;
  end loop;
  return null;
end $$;
drop trigger if exists log_price on public.shipment_costs;
create trigger log_price after insert or update or delete on public.shipment_costs
  for each row execute function public.log_price('Job', 'sell', 'buy');
drop trigger if exists log_price on public.invoices;
create trigger log_price after insert or update or delete on public.invoices
  for each row execute function public.log_price('Invoice', 'id', 'amount', 'paid', 'due', 'bank', 'doc');
drop trigger if exists log_price on public.payables;
create trigger log_price after insert or update or delete on public.payables
  for each row execute function public.log_price('Agent payment', 'id', 'agent', 'amount', 'due', 'status');
drop trigger if exists log_price on public.settings;
create trigger log_price after insert or update or delete on public.settings
  for each row execute function public.log_price('Invoice settings', 'bank');

-- ─────────────── RPCs the web page is allowed to call ───────────────
-- Reserves the next job or invoice number. The update locks the row, so two people never get the same one.
create or replace function public.next_number(p_kind text) returns text
language plpgsql security definer set search_path = public as $$
declare d timestamp := now() at time zone 'Asia/Karachi'; c numbering; v text;
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  loop
    update numbering set
      next = case when monthly and period <> to_char(d, 'YYYY-MM') then 2 else next + 1 end,
      period = to_char(d, 'YYYY-MM')
    where kind = p_kind returning * into c;
    if not found then raise exception 'unknown number type'; end if;
    v := replace(replace(replace(c.pattern, '{MM}', to_char(d, 'MM')), '{YY}', to_char(d, 'YY')),
      '{N}', lpad((c.next - 1)::text, greatest(c.digits, length((c.next - 1)::text)), '0'));
    exit when not exists (select 1 from shipments where p_kind = 'job' and booking = v)
          and not exists (select 1 from invoices where p_kind = 'invoice' and id = v);
  end loop;
  return v;
end $$;
drop function if exists public.next_booking();
drop sequence if exists public.booking_seq;

-- A client uploaded a file: mark the document type as available and clear the request.
create or replace function public.client_upload_doc(p_shipment text, p_doc text, p_resolve text)
returns void language plpgsql security definer set search_path = public as $$
declare cid text := public.my_client_id();
begin
  if cid is null or public.my_access() = 'finance' then raise exception 'not allowed'; end if;
  update shipments s set
    docs = case when p_doc = 'Other' or p_doc = any(s.docs) then s.docs else s.docs || p_doc end,
    pending = case when p_resolve is null then s.pending else array_remove(s.pending, p_resolve) end
  where s.id = p_shipment and s.client_id = cid;
  if not found then raise exception 'shipment not found'; end if;
end $$;

create or replace function public.mark_login() returns void
language sql security definer set search_path = public as $$
  update profiles set last_login = current_date where id = auth.uid() and status <> 'Suspended';
$$;

create or replace function public.password_changed() returns void
language sql security definer set search_path = public as $$
  update profiles set must_change = false,
    status = case when status = 'Invited' then 'Active' else status end
  where id = auth.uid();
$$;

-- Signed-out visitors can call nothing. The trigger functions can't be called by anyone.
revoke all on function public.my_role(), public.is_staff(), public.is_admin(), public.my_client_id(), public.my_access() from public, anon;
grant execute on function public.my_role(), public.is_staff(), public.is_admin(), public.my_client_id(), public.my_access() to authenticated;
revoke all on function public.handle_new_user(), public.log_price() from public, anon, authenticated;
revoke all on function public.next_number(text), public.client_upload_doc(text,text,text), public.mark_login(), public.password_changed() from public, anon;
grant execute on function public.next_number(text), public.client_upload_doc(text,text,text), public.mark_login(), public.password_changed() to authenticated;

-- ───────────────────── row level security ─────────────────────
alter table public.clients        enable row level security;
alter table public.profiles       enable row level security;
alter table public.shipments      enable row level security;
alter table public.shipment_costs enable row level security;
alter table public.invoices       enable row level security;
alter table public.payables       enable row level security;
alter table public.approvals      enable row level security;
alter table public.requests       enable row level security;
alter table public.activity       enable row level security;
alter table public.numbering      enable row level security;
alter table public.settings       enable row level security;
alter table public.price_log      enable row level security;

-- What each kind of visitor may attempt; the policies below then decide which rows.
-- Written out because newer Supabase projects grant nothing on new tables by default.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant insert, update on public.clients, public.shipments, public.shipment_costs, public.invoices, public.settings,
  public.payables, public.approvals, public.requests to authenticated;
grant update on public.numbering to authenticated;
grant insert on public.activity to authenticated;
grant delete on public.shipments, public.shipment_costs to authenticated;
grant usage on sequence public.activity_id_seq to authenticated;
-- the manage-users function
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;

do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- clients
create policy clients_read  on public.clients for select to authenticated using (public.is_staff() or id = public.my_client_id());
create policy clients_write on public.clients for insert to authenticated with check (public.is_staff());
create policy clients_edit  on public.clients for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- profiles: yourself, everyone for staff, and staff contact cards for clients.
-- No insert/update/delete policies: changes go through the manage-users function.
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff() or (role in ('admin','staff') and public.my_client_id() is not null));

-- price history: admin reads, nobody writes
create policy price_log_read on public.price_log for select to authenticated using (public.is_admin());

-- shipments
create policy shipments_read  on public.shipments for select to authenticated using (public.is_staff() or client_id = public.my_client_id());
create policy shipments_ins   on public.shipments for insert to authenticated with check (public.is_staff());
create policy shipments_upd   on public.shipments for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy shipments_del   on public.shipments for delete to authenticated using (public.is_admin());

create policy costs_all on public.shipment_costs for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- invoices: tracking-only client users can't see money
create policy invoices_read on public.invoices for select to authenticated
  using (public.is_staff() or (client_id = public.my_client_id() and public.my_access() in ('full','finance')));
create policy invoices_ins on public.invoices for insert to authenticated with check (public.is_staff());
create policy invoices_upd on public.invoices for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- invoice numbers and letterhead: staff read, only admin changes (bank details)
create policy numbering_read on public.numbering for select to authenticated using (public.is_staff());
create policy numbering_upd  on public.numbering for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy settings_read  on public.settings for select to authenticated using (public.is_staff());
create policy settings_ins   on public.settings for insert to authenticated with check (public.is_admin());
create policy settings_upd   on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- agent payables: staff read/create, only admin changes (pays/approves)
create policy payables_read on public.payables for select to authenticated using (public.is_staff());
create policy payables_ins  on public.payables for insert to authenticated with check (public.is_staff());
create policy payables_upd  on public.payables for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- approvals: staff raise them, admin decides
create policy approvals_read on public.approvals for select to authenticated using (public.is_staff());
create policy approvals_ins  on public.approvals for insert to authenticated with check (public.is_staff() and status = 'Pending');
create policy approvals_upd  on public.approvals for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- booking requests: clients with full access create them for their own company
create policy requests_read on public.requests for select to authenticated using (public.is_staff() or client_id = public.my_client_id());
create policy requests_ins  on public.requests for insert to authenticated
  with check (public.is_staff() or (client_id = public.my_client_id() and public.my_access() = 'full' and status = 'Requested'));
create policy requests_upd  on public.requests for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- activity feed: anyone signed in can add an entry about themselves; only staff read it
create policy activity_read on public.activity for select to authenticated using (public.is_staff());
create policy activity_ins  on public.activity for insert to authenticated with check (actor = auth.uid() and length(t) <= 200 and length(d) <= 300);

-- ───────────────────── document storage ─────────────────────
-- Private bucket. Files live at  <client_id>/<booking>/<type>__<time>__<name>
-- where <type> is written by store.js, e.g. Packing-List or Invoice.
insert into storage.buckets (id, name, public) values ('documents', 'documents', false)
  on conflict (id) do nothing;

drop policy if exists docs_read on storage.objects;
drop policy if exists docs_write on storage.objects;
drop policy if exists docs_delete on storage.objects;
create policy docs_read on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (public.is_staff() or ((storage.foldername(name))[1] = public.my_client_id()
    -- "tracking" logins see no prices: only these shipping documents (DOCS in store.js) and files they uploaded
    and (public.my_access() in ('full','finance') or owner_id = auth.uid()::text
      or split_part(storage.filename(name), '__', 1) in
        ('Booking-Confirmation','B-L-Draft','OBL-Scan','Packing-List','Commercial-Invoice','Certificate-of-Origin')))));
create policy docs_write on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (public.is_staff()
    or ((storage.foldername(name))[1] = public.my_client_id() and public.my_access() <> 'finance'
      -- only Royal Ocean issues invoices
      and split_part(storage.filename(name), '__', 1) <> 'Invoice')));
create policy docs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and public.is_staff());
