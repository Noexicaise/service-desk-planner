-- Service Desk Planner - schema initiale
create extension if not exists pgcrypto;

create table if not exists public.technicians (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  language text check (language in ('FR','NL') or language is null),
  role text check (role in ('AMG','HELPDESK') or role is null),
  active boolean not null default true,
  source_sheet text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  technician_id uuid unique references public.technicians(id) on delete set null,
  app_role text not null default 'user' check (app_role in ('user','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  technician_id uuid not null references public.technicians(id) on delete cascade,
  date date not null,
  code text not null check (code in ('AM','PM','ALL','TW','N','PT','H','B','M','S','TR','R')),
  note text,
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (technician_id,date)
);

create table if not exists public.holidays (
  date date primary key,
  year integer not null,
  label text
);

create table if not exists public.coverage_rules (
  id uuid primary key default gen_random_uuid(),
  year integer not null,
  role text not null check (role in ('AMG','HELPDESK')),
  min_am integer check (min_am is null or min_am >= 0),
  min_pm integer check (min_pm is null or min_pm >= 0),
  unique(year,role)
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  record_id uuid,
  action text not null,
  changed_by uuid references auth.users(id),
  changed_at timestamptz not null default now(),
  old_data jsonb,
  new_data jsonb
);

create or replace function public.current_app_role()
returns text language sql stable security definer set search_path = public
as $$ select app_role from public.profiles where user_id = auth.uid() $$;

create or replace function public.current_technician_id()
returns uuid language sql stable security definer set search_path = public
as $$ select technician_id from public.profiles where user_id = auth.uid() $$;

alter table public.technicians enable row level security;
alter table public.profiles enable row level security;
alter table public.assignments enable row level security;
alter table public.holidays enable row level security;
alter table public.coverage_rules enable row level security;
alter table public.audit_log enable row level security;

-- Tous les membres authentifiés peuvent consulter l'équipe et le planning.
drop policy if exists "technicians_read_authenticated" on public.technicians;
create policy "technicians_read_authenticated" on public.technicians for select to authenticated using (true);
drop policy if exists "technicians_admin_manage" on public.technicians;
create policy "technicians_admin_manage" on public.technicians for all to authenticated using (public.current_app_role()='admin') with check (public.current_app_role()='admin');

drop policy if exists "profiles_read_self_or_admin" on public.profiles;
create policy "profiles_read_self_or_admin" on public.profiles for select to authenticated using (user_id=auth.uid() or public.current_app_role()='admin');
drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update" on public.profiles for update to authenticated using (public.current_app_role()='admin') with check (public.current_app_role()='admin');

drop policy if exists "assignments_read_authenticated" on public.assignments;
create policy "assignments_read_authenticated" on public.assignments for select to authenticated using (true);
drop policy if exists "assignments_insert_self_or_admin" on public.assignments;
create policy "assignments_insert_self_or_admin" on public.assignments for insert to authenticated with check (technician_id=public.current_technician_id() or public.current_app_role()='admin');
drop policy if exists "assignments_update_self_or_admin" on public.assignments;
create policy "assignments_update_self_or_admin" on public.assignments for update to authenticated using (technician_id=public.current_technician_id() or public.current_app_role()='admin') with check (technician_id=public.current_technician_id() or public.current_app_role()='admin');
drop policy if exists "assignments_delete_self_or_admin" on public.assignments;
create policy "assignments_delete_self_or_admin" on public.assignments for delete to authenticated using (technician_id=public.current_technician_id() or public.current_app_role()='admin');

drop policy if exists "holidays_read_authenticated" on public.holidays;
create policy "holidays_read_authenticated" on public.holidays for select to authenticated using (true);
drop policy if exists "holidays_admin_manage" on public.holidays;
create policy "holidays_admin_manage" on public.holidays for all to authenticated using (public.current_app_role()='admin') with check (public.current_app_role()='admin');

drop policy if exists "coverage_read_authenticated" on public.coverage_rules;
create policy "coverage_read_authenticated" on public.coverage_rules for select to authenticated using (true);
drop policy if exists "coverage_admin_manage" on public.coverage_rules;
create policy "coverage_admin_manage" on public.coverage_rules for all to authenticated using (public.current_app_role()='admin') with check (public.current_app_role()='admin');

drop policy if exists "audit_admin_read" on public.audit_log;
create policy "audit_admin_read" on public.audit_log for select to authenticated using (public.current_app_role()='admin');

-- Création automatique d'un profil utilisateur lors d'une inscription Auth.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$ begin
  insert into public.profiles(user_id,app_role) values(new.id,'user') on conflict(user_id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

-- Trace des modifications des affectations.
create or replace function public.log_assignment_change()
returns trigger language plpgsql security definer set search_path = public
as $$ begin
  insert into public.audit_log(table_name,record_id,action,changed_by,old_data,new_data)
  values('assignments',coalesce(new.id,old.id),tg_op,auth.uid(),case when tg_op='INSERT' then null else to_jsonb(old) end,case when tg_op='DELETE' then null else to_jsonb(new) end);
  if tg_op='DELETE' then return old; else return new; end if;
end; $$;
drop trigger if exists assignments_audit_trigger on public.assignments;
create trigger assignments_audit_trigger after insert or update or delete on public.assignments for each row execute procedure public.log_assignment_change();

create index if not exists assignments_date_idx on public.assignments(date);
create index if not exists assignments_technician_date_idx on public.assignments(technician_id,date);
