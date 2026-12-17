-- CleanPulse: award one referral bonus only after the referred customer's first completed booking.
-- Safe to run after supabase/rewards.sql.

create or replace function public.cp_mark_referral_booking_completed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_referrer uuid;
  v_bonus_points integer;
begin
  if new.status = 'Completed' and old.status is distinct from new.status then
    update public.cp_referrals
       set completed_at = now()
     where referred_user_id = new.customer_id
       and completed_at is null
    returning referrer_user_id, reward_points
         into v_referrer, v_bonus_points;

    if v_referrer is not null then
      insert into public.customer_reward_wallets(user_id, points_balance, total_earned)
      values (v_referrer, v_bonus_points, v_bonus_points)
      on conflict (user_id) do update
        set points_balance = public.customer_reward_wallets.points_balance + excluded.points_balance,
            total_earned = public.customer_reward_wallets.total_earned + excluded.total_earned,
            updated_at = now();

      insert into public.customer_reward_transactions(user_id, points, transaction_type, note)
      values (v_referrer, v_bonus_points, 'earned',
              '₹10 referral bonus: referred customer completed first booking');
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists cp_mark_referral_booking_completed on public.bookings;
create trigger cp_mark_referral_booking_completed
after update of status on public.bookings
for each row execute function public.cp_mark_referral_booking_completed();

grant execute on function public.cp_mark_referral_booking_completed() to authenticated;
