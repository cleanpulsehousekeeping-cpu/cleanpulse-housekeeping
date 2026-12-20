# CleanPulse Housekeeping — Security Review
Date: 2026-12-20
Scope: Static review of the GitHub repository default branch. This is not a live penetration test and does not confirm the deployed Supabase database configuration.

## Executive summary
The repository review found one confirmed reward-integrity flaw and one conflicting referral-reward implementation. Core database security cannot be certified from this repository because the core schema, migrations, and deployed RLS policies are not present here.

## Findings

### HIGH — Game rewards can be claimed without server-verifiable gameplay
Files: `app.js`, `supabase/rewards.sql`
- The browser starts the reward session only after its local race simulation says the player won.
- It then calls `cp_start_match3_round` and immediately calls `cp_finish_match3_round` with a client-supplied score of 10.
- The SQL function accepts the fixed score of 10 and credits points; it does not verify that the race ran for 25 seconds, that obstacles were avoided, or that a valid session existed before gameplay.
Impact: an authenticated customer can call the RPC directly and claim reward points without playing.
Recommendation: do not treat client-side game results as proof. Move match/session creation before play and validate elapsed time and server-issued session state; for meaningful anti-cheat, validate gameplay server-side or suspend reward credits until that exists.

### MEDIUM — Referral completion logic differs between SQL files
Files: `supabase/rewards.sql`, `supabase/referral_bonus.sql`
- `rewards.sql` defines `cp_mark_referral_booking_completed` to set `completed_at` only.
- `referral_bonus.sql` replaces the same trigger function and also credits 1,000 points to the referrer.
Impact: applying `rewards.sql` after `referral_bonus.sql` can replace the bonus-crediting implementation, so the referral record may complete without the promised wallet credit.
Recommendation: consolidate to one canonical migration/function and verify the deployed trigger definition before running either SQL file.

### REVIEW REQUIRED — Core Row Level Security (RLS) is not verifiable from this repository
- The repository does not contain the core schema/migrations or a Supabase config file.
- Frontend code reads bookings, profiles, inquiries, pricing plans, coupons, staff, and site settings. Correctness depends on database RLS policies and grants that cannot be confirmed from browser code.
Recommendation: export the deployed schema/policies (without secrets) and audit every table for anon/authenticated access, customer ownership, and admin-only writes.

### POSITIVE CONTROL — Admin deletion Edge Function checks server-side role
File: `supabase/functions/admin-delete-user/index.ts`
- The function validates the signed-in user with Supabase Auth and checks `app_metadata.role === "admin"` before using the service-role client.
- It prevents deleting the currently signed-in admin and blocks deleting another admin account.

### POSITIVE CONTROL — GA4 credentials are server-side
File: `supabase/functions/ga4-analytics/index.ts`
- Service-account JSON is read from Edge Function environment secrets, not from frontend JavaScript.
- The function checks the authenticated user's admin app-metadata role before requesting analytics.

## Shannon status
Shannon has not been executed. It is an autonomous exploit-running pentest tool and its own project documentation says not to run it against production. A proper run requires Docker, Node.js 22+, an AI-provider credential, a source checkout, and an authorized staging target. Do not point it at the live CleanPulse site or production Supabase project.

## Required next steps
1. Create a staging copy of the site and Supabase project with test data only.
2. Export deployed RLS policies, table grants, triggers, and function definitions (remove secrets).
3. Fix and test the game reward validation before enabling point awards.
4. Consolidate referral reward SQL and test a referred customer's first completed booking.
5. Run Shannon against staging only, then manually verify each reported exploit.
