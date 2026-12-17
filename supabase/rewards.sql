-- CleanPulse Match 3 reward points and booking redemption.
-- Run once in Supabase SQL Editor after confirming create_customer_booking(text,text,date,text,text,text) exists.
alter table public.bookings
  add column if not exists reward_points_used integer not null default 0,
  add column if not exists reward_discount_amount numeric(10,2) not null default 0,
  add column if not exists reward_refunded_at timestamptz;

create table if not exists public.customer_reward_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  points_balance bigint not null default 0 check (points_balance >= 0),
  total_earned bigint not null default 0 check (total_earned >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.customer_reward_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  points integer not null,
  transaction_type text not null check (transaction_type in ('earned','redeemed','refunded')),
  booking_id uuid references public.bookings(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create table if not exists public.cp_match3_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  points_awarded integer not null default 0
);

alter table public.customer_reward_wallets enable row level security;
alter table public.customer_reward_transactions enable row level security;
alter table public.cp_match3_sessions enable row level security;
drop policy if exists "Customers read own reward wallet" on public.customer_reward_wallets;
create policy "Customers read own reward wallet" on public.customer_reward_wallets
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "Customers read own reward transactions" on public.customer_reward_transactions;
create policy "Customers read own reward transactions" on public.customer_reward_transactions
  for select to authenticated using (user_id = auth.uid());
revoke all on public.customer_reward_wallets from anon, authenticated;
grant select on public.customer_reward_wallets to authenticated;
revoke all on public.customer_reward_transactions from anon, authenticated;
grant select on public.customer_reward_transactions to authenticated;
revoke all on public.cp_match3_sessions from anon, authenticated;

create or replace function public.cp_start_match3_round()
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); v_id uuid;
begin
  if v_user is null then raise exception 'Please log in to play and earn points.'; end if;
  insert into public.cp_match3_sessions(user_id) values (v_user) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.cp_finish_match3_round(p_session_id uuid, p_score integer)
returns integer language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); v_session uuid;
begin
  if v_user is null then raise exception 'Login required.'; end if;
  if p_score is distinct from 10 then raise exception 'Bubble Shooter win reward is fixed at 10 points.'; end if;
  update public.cp_match3_sessions set completed_at = now(), points_awarded = 10
    where id = p_session_id and user_id = v_user and completed_at is null returning id into v_session;
  if v_session is null then raise exception 'This game round was already claimed or is invalid.'; end if;
  insert into public.customer_reward_wallets(user_id, points_balance, total_earned)
    values (v_user, 10, 10)
    on conflict (user_id) do update
      set points_balance = public.customer_reward_wallets.points_balance + 10,
          total_earned = public.customer_reward_wallets.total_earned + 10,
          updated_at = now();
  insert into public.customer_reward_transactions(user_id, points, transaction_type, note)
    values (v_user, 10, 'earned', 'Bubble Shooter game win reward');
  return 10;
end;
$$;

create or replace function public.cp_create_booking_with_rewards(
  p_plan_id text, p_property_type text, p_start_date date, p_address text,
  p_notes text default null, p_coupon_code text default null, p_reward_points integer default 0
)
returns uuid language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_balance bigint;
  v_booking_id uuid;
  v_points integer := coalesce(p_reward_points, 0);
  v_discount numeric(10,2);
  v_discount_cap numeric(10,2);
begin
  if v_user is null then raise exception 'Login required.'; end if;
  select least(100, 10 + 10 * count(*))::numeric(10,2)
    into v_discount_cap from public.cp_referrals
    where referrer_user_id = v_user and completed_at is not null;
  if v_points < 0 or (v_points > 0 and v_points < 500) then
    raise exception 'At least 500 points (₹5) are required to redeem game points.';
  end if;
  if v_points > (v_discount_cap * 100)::integer then
    raise exception 'Your current referral discount limit is ₹%.', v_discount_cap;
  end if;
  insert into public.customer_reward_wallets(user_id) values (v_user) on conflict (user_id) do nothing;
  select points_balance into v_balance from public.customer_reward_wallets where user_id = v_user for update;
  if v_balance < v_points then raise exception 'Not enough reward points. Refresh your wallet and try again.'; end if;
  v_booking_id := public.create_customer_booking(p_plan_id, p_property_type, p_start_date, p_address, p_notes, p_coupon_code);
  if v_points > 0 then
    v_discount := v_points::numeric / 100;
    update public.bookings
      set reward_points_used = v_points,
          reward_discount_amount = v_discount,
          discount_amount = coalesce(discount_amount, 0) + v_discount,
          final_amount = greatest(0, coalesce(final_amount, 0) - v_discount)
      where id = v_booking_id and customer_id = v_user;
    if not found then raise exception 'Booking could not be updated with reward points.'; end if;
    update public.customer_reward_wallets set points_balance = points_balance - v_points, updated_at = now()
      where user_id = v_user;
    insert into public.customer_reward_transactions(user_id, points, transaction_type, booking_id, note)
      values (v_user, -v_points, 'redeemed', v_booking_id, 'Points used on booking');
  end if;
  return v_booking_id;
end;
$$;

create or replace function public.cp_refund_cancelled_booking_rewards()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.status = 'Cancelled' and old.status is distinct from new.status
     and coalesce(new.reward_points_used, 0) > 0 and new.reward_refunded_at is null then
    insert into public.customer_reward_wallets(user_id, points_balance, total_earned)
      values (new.customer_id, new.reward_points_used, 0)
      on conflict (user_id) do update
        set points_balance = public.customer_reward_wallets.points_balance + excluded.points_balance,
            updated_at = now();
    insert into public.customer_reward_transactions(user_id, points, transaction_type, booking_id, note)
      values (new.customer_id, new.reward_points_used, 'refunded', new.id, 'Points returned after booking cancellation');
    new.reward_refunded_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists cp_refund_cancelled_booking_rewards on public.bookings;
create trigger cp_refund_cancelled_booking_rewards before update of status on public.bookings
  for each row execute function public.cp_refund_cancelled_booking_rewards();

grant execute on function public.cp_start_match3_round() to authenticated;
grant execute on function public.cp_finish_match3_round(uuid, integer) to authenticated;
grant execute on function public.cp_create_booking_with_rewards(text, text, date, text, text, text, integer) to authenticated;


-- Referral rewards: a referrer earns 1,000 points (₹10) once for each new
-- customer account that signs up with their code and successfully logs in.
create table if not exists public.cp_referral_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.cp_referrals (
  referred_user_id uuid primary key references auth.users(id) on delete cascade,
  referrer_user_id uuid not null references auth.users(id) on delete cascade,
  reward_points integer not null default 1000 check (reward_points = 1000),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check (referred_user_id <> referrer_user_id)
);
alter table public.cp_referrals add column if not exists completed_at timestamptz;
alter table public.cp_referral_codes enable row level security;
alter table public.cp_referrals enable row level security;
drop policy if exists "Customers read own referral code" on public.cp_referral_codes;
create policy "Customers read own referral code" on public.cp_referral_codes
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "Customers read own referral record" on public.cp_referrals;
create policy "Customers read own referral record" on public.cp_referrals
  for select to authenticated using (referrer_user_id = auth.uid() or referred_user_id = auth.uid());
revoke all on public.cp_referral_codes from anon, authenticated;
grant select on public.cp_referral_codes to authenticated;
revoke all on public.cp_referrals from anon, authenticated;
grant select on public.cp_referrals to authenticated;

create or replace function public.cp_get_my_referral_code()
returns text language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); v_code text;
begin
  if v_user is null then raise exception 'Login required.'; end if;
  select code into v_code from public.cp_referral_codes where user_id = v_user;
  if v_code is null then
    loop
      v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
      begin
        insert into public.cp_referral_codes(user_id, code) values (v_user, v_code);
        exit;
      exception when unique_violation then
        select code into v_code from public.cp_referral_codes where user_id = v_user;
        if v_code is not null then exit; end if;
      end;
    end loop;
  end if;
  return v_code;
end;
$$;

create or replace function public.cp_claim_referral(p_referral_code text)
returns boolean language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); v_referrer uuid;
begin
  if v_user is null then raise exception 'Login required.'; end if;
  if nullif(trim(p_referral_code), '') is null then return false; end if;
  select user_id into v_referrer from public.cp_referral_codes where code = upper(trim(p_referral_code));
  if v_referrer is null or v_referrer = v_user then return false; end if;
  insert into public.cp_referrals(referred_user_id, referrer_user_id, reward_points)
    values (v_user, v_referrer, 1000) on conflict (referred_user_id) do nothing;
  return found;
end;
$$;

create or replace function public.cp_get_my_reward_discount_cap()
returns numeric language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); v_count integer;
begin
  if v_user is null then raise exception 'Login required.'; end if;
  select count(*)::integer into v_count from public.cp_referrals
    where referrer_user_id = v_user and completed_at is not null;
  return least(100, 10 + (v_count * 10))::numeric(10,2);
end;
$$;

create or replace function public.cp_mark_referral_booking_completed()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.status = 'Completed' and old.status is distinct from new.status then
    update public.cp_referrals
      set completed_at = now()
      where referred_user_id = new.customer_id and completed_at is null;
  end if;
  return new;
end;
$$;
drop trigger if exists cp_mark_referral_booking_completed on public.bookings;
create trigger cp_mark_referral_booking_completed
  after update of status on public.bookings
  for each row execute function public.cp_mark_referral_booking_completed();

grant execute on function public.cp_get_my_referral_code() to authenticated;
grant execute on function public.cp_claim_referral(text) to authenticated;

grant execute on function public.cp_get_my_reward_discount_cap() to authenticated;
