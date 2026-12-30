-- Make your own login the admin. Run AFTER:
--   1. schema.sql
--   2. Dashboard → Authentication → Users → Add user → "Create new user"
--      (your email + a strong password, tick "Auto Confirm User")
-- Change the email below to the one you used, then Run.
update public.profiles
set role = 'admin', name = 'Mujtaba', title = 'Managing Director', color = '#ff880e',
    status = 'Active', must_change = true   -- you choose a new password on first sign-in
where email = lower('mujtaba@royalosl.com');

-- Check: should return one row with role = admin
select email, role from public.profiles where role = 'admin';
