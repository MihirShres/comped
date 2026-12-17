# Shake On It

Local restaurants and small businesses comp a meal. Creators visit, post, and get approved.

- **Creators:** browse open comps, book a visit time, show a 6-character code at the table, then submit their post link.
- **Businesses:** post offers (comp amount, what to post, follower minimum, spots, visit days), redeem codes at the table with the bill amount, and approve or send back posts.

Stack: React + Vite (mobile-first web app, installable to the home screen) on Supabase (Postgres, auth, row-level security).

## Database

Your Supabase project is **comped** (`tyskubktlcajuvbvabsy`) and the schema is already live. `supabase/migrations/0001_core_schema.sql` is a copy for reference.

The security rules live in the database:
- Creators only see their own visits. Businesses only see visits to their own business.
- Claiming, cancelling, redeeming, submitting and reviewing all go through database functions. These enforce spot limits, follower minimums, one claim per creator per offer, and single-use codes.
- Nobody can switch between creator and business after sign-up.

## Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:5173. The `.env` file already points at your project. The publishable key is safe to ship in a browser app.

## Deploy (GitHub Pages)

The site deploys by itself. Every push to `main` runs `.github/workflows/pages.yml`, which builds the app for the address set in Settings > Pages (custom domain app.onthehouseapp.com, so the base is `/`), copies `index.html` to `404.html` so deep links work, and publishes to GitHub Pages.

- Live site: https://app.onthehouseapp.com/
- Check a deploy: the **Actions** tab on GitHub (build, then deploy).
- Pages source is set to **GitHub Actions** under repo Settings → Pages.
- `vercel.json` is left over from an earlier plan and is not used.

Supabase sign-in emails (confirmation, password reset) still need the **Site URL** set to the live site under Supabase → Authentication → URL Configuration. Until then, accounts are confirmed automatically by a database trigger and email-based password reset is off.

## Database

The live database is the Supabase project `comped` (`tyskubktlcajuvbvabsy`). `supabase/migrations/0002_current_schema.sql` is the full current schema (tables, functions, triggers, row-level security, the rate card and the scheduled job), exported from the live project. `0001_core_schema.sql` is the first version only, kept for history. Changes to the live database are made in Supabase, so re-export `0002` after any schema change. On a fresh project run `0002`, then `0004`, then `supabase/seed_sample_restaurants.sql` for the 8 sample restaurants.

## Before inviting real users

- **Emails:** Supabase's built-in email sender only allows a few emails per hour. Before launch, add your own SMTP under **Authentication → Emails → SMTP Settings**. Resend's free tier works.
- **Follower counts are self-reported.** Check a creator's profile before approving their first visit, or add an Instagram API check later.
- **No payments.** The comp happens at the restaurant's register: staff enters the bill, and the app records how much was covered.

## Ideas for v2 (good first tasks in Claude Code)

- Photos for businesses (Supabase Storage)
- Push or SMS reminders before visits and post deadlines
- Automatic post verification through the Instagram API mentions endpoint
- Mark overdue posts as `expired` with a scheduled function
- Admin view for you to approve new creators and businesses

## v2: rate card, rules and admin (December 2026)

- **Rate card and tiers:** offers are built from four packages. The comp depends on the creator's tier (under 5K, 5K–10K, 10K+ followers), set in the `rate_card` table.
- **Rules enforced in the database:** one open visit for new creators, one visit per restaurant every 60 days, cancel up to 4 hours ahead, one fix request per post, disclosure confirmation on submit.
- **Timers:** a scheduled job (`run_timers`, every 15 minutes) auto-approves posts after 72 hours, gives a strike for a missed post deadline, and expires unused bookings.
- **Strikes:** first strike suspends for 30 days, second removes the creator.
- **Follower codes:** each creator gets a code; restaurants log it on the Redeem screen and see customers per creator.
- **Fees:** $10 or $20 is recorded per approved collab. Nothing is charged yet (no Stripe).
- **Admin screen:** accounts with `is_admin` get an Admin tab to set tiers, suspend creators, pause businesses, settle disputes and read reports.
- **Not built yet:** card billing, and the Instagram/TikTok connection for automatic checks. Follower counts are still self-reported.

Free Supabase projects pause after about a week with no activity. If the app stops loading data, restore the project from the Supabase dashboard.

## v3 (Dec 2026)

- Logged-out landing page (`/`), sign-up at `/join`, creator onboarding on first sign-in.
- Restaurant pages: photo gallery, hours, website, dishes, rating, past creator posts, save (heart).
- Per-visit messages, inbox with notifications (bookings, approvals, deadline reminders, strikes, follower-code uses).
- Two-way star ratings; creator public profile at `/creator/:id` with "customers sent", posts approved and strikes.
- "Request a restaurant" wishlist for creators; tallied in the Admin "Requests" tab.
- Database: `notifications`, `messages`, `saved_offers`, `restaurant_requests`; stats columns on `profiles`/`businesses` are set only by triggers.

## v4 (Dec 2026)

- Account page (change password, contact Comped, request deletion), Terms and Privacy drafts (not lawyer-reviewed).
- Restaurant Results page (posts, customers and food comped per creator) and a creator directory with invites (10 a day).
- Verified badges set by an admin; a creator's badge resets when their handle or follower count changes.
- Offer editing, setup checklist on the dashboard, new-offer and spot-reopened notifications.
- Creator extras: caption opener to copy, add-to-calendar file, follower-code line to copy, "You're invited" on Discover.
- Not built: password reset by email (needs the Supabase Site URL set), email/push notifications, billing, Instagram/TikTok connection.

## v5 (Dec 2026)

- Design pass on the shared stylesheet and components (type and spacing scale, 44px tap targets, skeleton loaders, toasts, tab bar, landing page).
- Public pages: `/for-restaurants` (pitch, cost calculator, lead form), `/for-creators`, `/help` (34 questions), 404 page.
- Creator side: next-visit card, neighborhood filter, share, post checklist, visit tabs, deadline countdown, monthly comps chart, milestones, tier progress, creator guide.
- Restaurant side: Today section, weekly chart, faster Redeem screen, offer duplicate and preview, review checklist, CSV export, table card to print, staff guide.
- Admin: overview with a needs-attention list, leads, announcements, search and filters, CSV exports.
- Database: `leads` (anyone can submit, admins read), `admin_announce`, `admin_handle_lead`.

## v6: walk-in window (Dec 2026)

- No booked times. `claim_offer(p_offer_id)` gives a code good for 7 days; `claims.visit_at` is the code's expiry until redeemed, then the visit time.
- Creators can give a code up any time, or send an optional heads-up (`announce_visit`). Unused codes expire and reopen the spot; two expiries in 90 days is a strike. `mark_no_show` is retired.
- Offers have `visit_note` ("times to avoid").

## Current flow (Dec 13, 2026, replaces the notes above where they differ)

- Creators claim on the spot. They open an offer at the restaurant, tap "Scan to get it now" and scan the restaurant's QR code (`/table-card` prints it). `claim_and_check_in(p_offer_id, p_token)` claims the offer and checks them in with one scan, then the visit page shows a live pass naming the free item. Staff type nothing.
- No claiming ahead: creators can no longer call `claim_offer` directly, so there are no 7-day claims, no giving up a claim and no expired-claim strike. The only strike is a missed post.
- Follower codes and "customers sent" are no longer shown or logged in the app. The tables and columns are still in the database, unused.
