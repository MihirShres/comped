# Shake On It (repo "comped"): rules for Claude

Two founders (Mihir and Zain) both work on this repo with Claude. Follow these steps every time, without being asked, so each person's changes show up for the other.

## Every session

1. **Before any work:** `git checkout main && git pull origin main`. Never start from a stale copy.
2. **Work on main.** Don't leave work on side branches. If a branch is needed for something big, merge it into main when done.
3. **After changes:**
   - `npx tsc --noEmit` must be clean.
   - Commit with a plain message saying what changed, then `git pull --rebase origin main` and `git push origin main`.
   - Check that the GitHub Actions "Deploy to GitHub Pages" run for your commit finished green. The live site is https://app.onthehouseapp.com/ and updates about 2 minutes after a push.
4. Tell the person what changed and that it's live.

## Database (Supabase)

- Only project: **comped**, id `tyskubktlcajuvbvabsy`. Never touch any other Supabase project (the old `defpepvvmnjzyblpspya` is retired).
- All business rules live in the database (SECURITY DEFINER functions, guard triggers, RLS). Money is in cents.
- Every database change goes in a new numbered file in `supabase/migrations/` (next number after the highest one), committed and pushed like code. Then it is run on `tyskubktlcajuvbvabsy`, by your Supabase connector if you have access, or by Mihir in the SQL Editor if you don't.
- Test risky SQL first in a block that ends with `raise exception` so it rolls back.
- After a schema change, re-export `supabase/migrations/0002_current_schema.sql` from the live project.
- If a migration in the repo hasn't been run on the live database yet, say so instead of assuming it has.

## Never

- Commit secrets, `.env`, keys or passwords.
- List a real restaurant, logo or person without the founders' agreement.
- Claim a feature exists when it doesn't (not built: payments, email/SMS/push, realtime, automatic post checks). IG/TikTok linking is built (migration 0012, `supabase/functions/social`, both live) but stays hidden until the Meta and TikTok app keys are saved as Supabase edge function secrets, so don't tell users it works until then.

## Copy and design

- Plain words, sentence case, no exclamation marks.
- Tap targets at least 44px. Everything works at 360px wide.
- When a rule changes (prices, deadlines, strikes), update every page that mentions it: Rules, Help, Landing, For restaurants, For creators, Creator guide, Staff guide, Terms.
