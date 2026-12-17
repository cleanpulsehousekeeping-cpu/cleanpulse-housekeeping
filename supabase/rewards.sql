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
  if p_score is null or p_score < 0 or p_score > 10000 then raise exception 'Invalid game score.'; end if;
  update public.cp_match3_sessions set completed_at = now(), points_awarded = p_score
    where id = p_session_id and user_id = v_user and completed_at is null returning id into v_session;
  if v_session is null then raise exception 'This game round was already claimed or is invalid.'; end if;
  insert into public.customer_reward_wallets(user_id, points_balance, total_earned)
    values (v_user, p_score, p_score)
    on conflict (user_id) do update
      set points_balance = public.customer_reward_wallets.points_balance + excluded.points_balance,
          total_earned = public.customer_reward_wallets.total_earned + excluded.total_earned,
          updated_at = now();
  if p_score > 0 then
    insert into public.customer_reward_transactions(user_id, points, transaction_type, note)
      values (v_user, p_score, 'earned', 'Match 3 game reward');
  end if;
  return p_score;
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
begin
  if v_user is null then raise exception 'Login required.'; end if;
  if v_points < 0 or v_points > 1000 then raise exception 'You can use up to 1,000 game points (₹10) per booking.'; end if;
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
