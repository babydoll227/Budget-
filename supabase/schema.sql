-- =====================================================================
-- Keel — Supabase schema
-- Run once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to re-run (idempotent): uses IF NOT EXISTS / OR REPLACE / DROP ... IF EXISTS.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Table: one row per user holding that user's whole budget as JSON.
--    The app is local-first: it keeps a cached copy on each device and
--    upserts this row (debounced) after edits. Conflicts are resolved
--    last-write-wins on updated_at, which the client sets to the time of
--    the edit.
-- ---------------------------------------------------------------------
create table if not exists public.budgets (
  user_id    uuid        primary key
                         references auth.users (id) on delete cascade,  -- deleting the auth user deletes the budget
  data       jsonb       not null,
  updated_at timestamptz not null default now(),

  -- the budget document must be a JSON object
  constraint budgets_data_is_object check (jsonb_typeof(data) = 'object'),
  -- hard size cap (~1 MB as stored, after TOAST compression) to stop abuse / runaway growth
  constraint budgets_data_size check (pg_column_size(data) < 1048576)
);

comment on table  public.budgets            is 'One budget document per user (Keel app). Protected by RLS: owner-only access.';
comment on column public.budgets.data       is 'Whole budget state as JSON (categories, transactions, bills, ...). Amounts are integer cents.';
comment on column public.budgets.updated_at is 'Time of the last edit, set by the client; used for last-write-wins sync.';

-- ---------------------------------------------------------------------
-- 2. Row Level Security: ON and FORCED (applies even to the table owner).
--    Every policy is scoped to the "authenticated" role and to rows where
--    user_id = the caller's auth.uid(). Anonymous visitors get nothing.
--    (select auth.uid()) is wrapped in a sub-select so Postgres evaluates
--    it once per statement — Supabase's recommended RLS performance pattern.
-- ---------------------------------------------------------------------
alter table public.budgets enable row level security;
alter table public.budgets force  row level security;

drop policy if exists "budgets_select_own" on public.budgets;
drop policy if exists "budgets_insert_own" on public.budgets;
drop policy if exists "budgets_update_own" on public.budgets;
drop policy if exists "budgets_delete_own" on public.budgets;

create policy "budgets_select_own" on public.budgets
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "budgets_insert_own" on public.budgets
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "budgets_update_own" on public.budgets
  for update to authenticated
  using      ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);   -- cannot re-assign a row to someone else

create policy "budgets_delete_own" on public.budgets
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- 3. Table privileges: least privilege. RLS still applies on top.
-- ---------------------------------------------------------------------
revoke all on table public.budgets from public;
revoke all on table public.budgets from anon;
grant select, insert, update, delete on table public.budgets to authenticated;

-- ---------------------------------------------------------------------
-- 4. In-app account deletion (required by Apple App Store guideline 5.1.1(v)).
--    The app calls:  supabase.rpc('delete_user')
--    SECURITY DEFINER lets the function delete from auth.users, which normal
--    users cannot touch. It only ever deletes the CALLER (auth.uid()), so it
--    cannot be abused to delete anyone else. search_path is empty so every
--    object must be schema-qualified (prevents search_path hijacking).
--    The budgets row is removed automatically by ON DELETE CASCADE, as are
--    the user's sessions/identities inside the auth schema.
-- ---------------------------------------------------------------------
create or replace function public.delete_user()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  delete from auth.users where id = uid;
end;
$$;

comment on function public.delete_user() is 'Deletes the calling user (and, by cascade, their budget). Called from Settings → Delete Account.';

revoke execute on function public.delete_user() from public;
revoke execute on function public.delete_user() from anon;
grant  execute on function public.delete_user() to authenticated;

-- ---------------------------------------------------------------------
-- 5. Quick self-check (optional): should list the 4 policies above.
-- select policyname, cmd, roles from pg_policies where tablename = 'budgets';
-- ---------------------------------------------------------------------
-- ---------------------------------------------------------------------
-- 5. Keel Pro subscriptions (written ONLY by the stripe-webhook Edge Function
--    with the service role; users can read their own rows, nothing else).
--    One row per Stripe subscription. user_id comes from the Payment Link's
--    client_reference_id at checkout.session.completed; subscription events
--    update status. last_event_at stops an older event overwriting a newer one.
-- ---------------------------------------------------------------------
create table if not exists public.subscriptions (
  stripe_subscription_id text        primary key,
  user_id                uuid        references auth.users (id) on delete cascade,
  stripe_customer_id     text,
  status                 text,
  price_id               text,
  plan                   text,
  current_period_end     timestamptz,
  cancel_at_period_end   boolean     not null default false,
  last_event_at          bigint      not null default 0,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index if not exists subscriptions_user_id_idx  on public.subscriptions (user_id);
create index if not exists subscriptions_customer_idx on public.subscriptions (stripe_customer_id);
comment on table public.subscriptions is 'Keel Pro subscription status mirrored from Stripe by the stripe-webhook function. No payment details are stored.';

alter table public.subscriptions enable row level security;
alter table public.subscriptions force  row level security;
drop policy if exists "subscriptions_select_own" on public.subscriptions;
create policy "subscriptions_select_own" on public.subscriptions
  for select to authenticated
  using ((select auth.uid()) = user_id);
revoke all on table public.subscriptions from public;
revoke all on table public.subscriptions from anon;
revoke all on table public.subscriptions from authenticated;
grant select on table public.subscriptions to authenticated;
grant all on table public.subscriptions to service_role;
