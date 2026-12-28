-- متعقب النادي والتحدي — Supabase schema
-- شغّل هذا الملف كاملًا في Supabase: SQL Editor > New query > Run

create extension if not exists pgcrypto;

-- ============ الجداول ============
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'مستخدم',
  email text,
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.partnerships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  partner_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now(),
  check (requester_id <> partner_id),
  unique (requester_id, partner_id)
);

create table if not exists public.weekly_schedule (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6), -- 0=الأحد ... 6=السبت
  workout text not null default 'راحة',
  unique (user_id, weekday)
);

create table if not exists public.gym_invites (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  invite_date date not null default current_date,
  workout text,
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now(),
  unique (sender_id, receiver_id, invite_date)
);

create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  checkin_date date not null default current_date,
  photo_data text, -- صورة كاميرا مضغوطة (data URL)
  created_at timestamptz not null default now(),
  unique (user_id, checkin_date)
);

create table if not exists public.step_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  log_date date not null default current_date,
  steps int not null default 0 check (steps >= 0 and steps <= 200000),
  proof_photo text, -- صورة إثبات مضغوطة (data URL)
  created_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create table if not exists public.brought_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_type text not null check (item_type in ('preworkout','creatine','water')),
  brought_date date not null default current_date,
  created_at timestamptz not null default now(),
  unique (user_id, item_type, brought_date)
);

create table if not exists public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  measured_at date not null default current_date,
  weight_kg numeric(6,2),
  height_cm numeric(6,2),
  body_fat_pct numeric(5,2),
  created_at timestamptz not null default now()
);

-- ============ إنشاء بروفايل تلقائيًا عند التسجيل ============
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, email, invite_code)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)),
    new.email,
    upper(substr(md5(new.id::text || clock_timestamp()::text), 1, 8))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ دالة: هل المستخدم الحالي شريك مقبول مع هذا الشخص؟ ============
create or replace function public.is_partner(other_id uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.partnerships p
    where p.status = 'accepted'
      and ((p.requester_id = auth.uid() and p.partner_id = other_id)
        or (p.partner_id = auth.uid() and p.requester_id = other_id))
  );
$$;

-- ============ RLS ============
alter table public.profiles enable row level security;
alter table public.partnerships enable row level security;
alter table public.weekly_schedule enable row level security;
alter table public.gym_invites enable row level security;
alter table public.checkins enable row level security;
alter table public.step_logs enable row level security;
alter table public.brought_items enable row level security;
alter table public.body_measurements enable row level security;

-- profiles: أي مستخدم مسجل يقدر يبحث بالكود/الإيميل/الاسم، والتعديل لصاحبه فقط
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles
  for select to authenticated using (true);
drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles
  for insert to authenticated with check (id = auth.uid());
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- partnerships: الطرفان يشوفون العلاقة، الطالب ينشئ، والمطلوب يقبل/يرفض
drop policy if exists "partnerships read" on public.partnerships;
create policy "partnerships read" on public.partnerships
  for select to authenticated
  using (requester_id = auth.uid() or partner_id = auth.uid());
drop policy if exists "partnerships insert" on public.partnerships;
create policy "partnerships insert" on public.partnerships
  for insert to authenticated with check (requester_id = auth.uid());
drop policy if exists "partnerships update" on public.partnerships;
create policy "partnerships update" on public.partnerships
  for update to authenticated
  using (requester_id = auth.uid() or partner_id = auth.uid())
  with check (requester_id = auth.uid() or partner_id = auth.uid());
drop policy if exists "partnerships delete" on public.partnerships;
create policy "partnerships delete" on public.partnerships
  for delete to authenticated
  using (requester_id = auth.uid() or partner_id = auth.uid());

-- جداول التحدي: قراءة لصاحبها أو شريكه المقبول، وكتابة لصاحبها فقط
do $$
declare t text;
begin
  foreach t in array array['weekly_schedule','checkins','step_logs','brought_items','body_measurements']
  loop
    execute format('drop policy if exists "%s read own or partner" on public.%I', t, t);
    execute format(
      'create policy "%s read own or partner" on public.%I for select to authenticated
       using (user_id = auth.uid() or public.is_partner(user_id))', t, t);
    execute format('drop policy if exists "%s insert own" on public.%I', t, t);
    execute format(
      'create policy "%s insert own" on public.%I for insert to authenticated
       with check (user_id = auth.uid())', t, t);
    execute format('drop policy if exists "%s update own" on public.%I', t, t);
    execute format(
      'create policy "%s update own" on public.%I for update to authenticated
       using (user_id = auth.uid()) with check (user_id = auth.uid())', t, t);
    execute format('drop policy if exists "%s delete own" on public.%I', t, t);
    execute format(
      'create policy "%s delete own" on public.%I for delete to authenticated
       using (user_id = auth.uid())', t, t);
  end loop;
end $$;

-- gym_invites: المرسل والمستقبل فقط، والمستقبل يقبل/يرفض
drop policy if exists "invites read" on public.gym_invites;
create policy "invites read" on public.gym_invites
  for select to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());
drop policy if exists "invites insert" on public.gym_invites;
create policy "invites insert" on public.gym_invites
  for insert to authenticated
  with check (sender_id = auth.uid() and public.is_partner(receiver_id));
drop policy if exists "invites update" on public.gym_invites;
create policy "invites update" on public.gym_invites
  for update to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid())
  with check (sender_id = auth.uid() or receiver_id = auth.uid());
drop policy if exists "invites delete" on public.gym_invites;
create policy "invites delete" on public.gym_invites
  for delete to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());
