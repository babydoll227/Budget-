# Keel — v2

A personal budget planner (PWA) that works **guest-first** (no account needed, data on the device) with optional email/password accounts and cloud sync, built on **Supabase**, hosted on **Vercel** (primary) or **Cloudflare Pages** (alternative). Zero runtime CDNs, zero npm dependencies. Operated by **Gwynn LLC** · contact **gwynnllc@proton.me**.

```
public/                 ← the static site (copied to dist/ at build time)
  index.html            app shell — no inline scripts
  app.js                all app code (UI, auth, sync, service-worker updates)
  app.css               interface styles (light + dark)
  sw.js                 service worker (version stamped at build)
  vendor/               chart.umd.min.js, supabase.js (supabase-js v2 UMD, self-hosted)
  privacy.html terms.html security.html support.html 404.html legal.css legal.js
  manifest.webmanifest  icons (192/512, maskable 192/512, apple-touch 180), favicon.svg
  _headers _redirects   Cloudflare Pages only (security headers)
  .well-known/          assetlinks.json (Android TWA — unchanged), security.txt
scripts/
  build-config.mjs      build: public/ → dist/, writes dist/config.js from env vars, stamps SW version
  check.mjs             CI checks: node --check, JSON, no inline scripts/handlers, security.txt
  serve.mjs             local static server with the production headers
supabase/schema.sql     table, RLS policies, delete_user() RPC, grants
vercel.json             build command, output dir, rewrites, security headers
config.example.js       what the generated config.js looks like (never commit a real one)
.github/workflows/ci.yml, .gitlab-ci.yml   CI for GitHub / GitLab
design/                 icon generator (make_icons.py) + 1024px store icon
```

---

## 1. Create the Supabase project

1. Go to <https://supabase.com> → **New project**. Pick a strong database password and a region close to your users.
2. **SQL Editor → New query** → paste all of `supabase/schema.sql` → **Run**. It creates `public.budgets`, enables + forces Row Level Security, adds owner-only select/insert/update/delete policies, a 1 MB size limit, and the `delete_user()` function used by in-app account deletion. Re-running it is safe.
   - Check: **Table Editor → budgets** shows “RLS enabled”; **Authentication → Policies** lists 4 policies.
3. **Project Settings → API** — copy:
   - **Project URL** → `SUPABASE_URL` (e.g. `https://abcd1234.supabase.co`)
   - **anon public** key (or the newer **publishable** key `sb_publishable_…`) → `SUPABASE_ANON_KEY`

> **About keys.** The anon/publishable key is designed to be public: it ships inside every browser copy of the app. That is safe **only because RLS** limits every request to the signed-in user's own row. **Never** put the `service_role` key or any `sb_secret_…` key in the app, in environment variables for this site, or in Git. The build script refuses to build if you try.

## 2. Configure Supabase Auth

**Authentication → URL Configuration**
- **Site URL**: your production URL, e.g. `https://mybudget.example.com` (or `https://<project>.vercel.app` until you add a domain).
- **Redirect URLs** (add each):
  - `https://mybudget.example.com/**`
  - `https://<project>.vercel.app/**`
  - optional, to test sign-up/reset on Vercel preview deploys: `https://*-<your-team-slug>.vercel.app/**`
  - if using Cloudflare Pages: `https://<project>.pages.dev/**` and `https://*.<project>.pages.dev/**`
  - for local testing: `http://localhost:5173/**`

  The app sends `redirectTo = location.origin + '/'` for password-reset emails (and for confirmation emails, if you ever turn confirmation on), so every origin you use must be listed.

**Authentication → Sign In / Providers → Email**
- **Enable email provider**: on. **Confirm email**: off. New accounts are signed in immediately. (The app still handles confirmation if you turn it on.)
- **Secure password change**: optional (the app re-verifies the current password before changing it anyway).
- **Minimum password length**: **8** (the app enforces 8 too). Optionally require letters + digits.
- **Leaked password protection** (HaveIBeenPwned check): **on** if your plan includes it (Pro and above). The app shows a friendly “choose a stronger password” message when it triggers.

**Authentication → Emails → SMTP Settings — strongly recommended**
Supabase's built-in email sender is for testing only: it is heavily rate-limited and may only deliver to your own team's addresses. Before launch, set **custom SMTP** (e.g. Postmark, Resend, Amazon SES, Mailgun) with a sender like `Keel <no-reply@yourdomain>` and set up SPF/DKIM for the domain. Then customize **Email Templates** (Reset password; Confirm signup only if you turn confirmation on) with the app name.

**Authentication → Rate Limits**: defaults are fine; raise “emails per hour” after configuring SMTP.

## 3. Local build (optional)

Requires Node 18+.

```bash
cp .env.example .env          # fill SUPABASE_URL and SUPABASE_ANON_KEY (never commit .env)
npm run dev                   # = node scripts/build-config.mjs && node scripts/serve.mjs
# open http://localhost:5173
npm run check                 # the same checks CI runs
```

Without env vars the build writes a placeholder `config.js` and the app runs in guest mode only (no Sign In row) — useful for UI work.

## 4. Deploy to Vercel (primary)

1. Push this folder to a **GitHub or GitLab** repository (`dist/`, `.env` and `config.js` are git-ignored).
2. <https://vercel.com/new> → **Import** the repository (Vercel connects to GitHub, GitLab and Bitbucket).
3. Framework preset **Other**. Leave Build/Output settings alone — `vercel.json` sets them:
   - Build Command `node scripts/build-config.mjs`
   - Output Directory `dist`
4. **Environment Variables** (apply to **Production** and **Preview**):
   - `SUPABASE_URL` = your Project URL
   - `SUPABASE_ANON_KEY` = your anon/publishable key
   - `APP_NAME` = `Keel` (optional)
   - `SITE_URL` = `https://mybudget.example.com` (optional; adds Canonical/Policy lines to security.txt)
5. **Deploy.** If a variable is missing the build fails with a clear message instead of shipping a broken app.
6. **Settings → Domains** → add your domain, then make sure it is the **Site URL** in Supabase (step 2).

**Auto-deploys:** once the repo is connected, every push to the production branch (`main`) deploys to production and every other branch/pull request gets a preview URL. Nothing else to run.

Security headers, `/` → `index.html`, `sw.js` no-cache and `assetlinks.json` as `application/json` all come from `vercel.json`. Vercel serves `404.html` automatically for unknown paths.

## 5. Alternative: Cloudflare Pages

1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git** → choose your **GitHub or GitLab** repo.
2. Framework preset **None**. Build command `node scripts/build-config.mjs`. Build output directory `dist`.
3. Environment variables (Production **and** Preview): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, optional `APP_NAME`, `SITE_URL`, and `NODE_VERSION` = `20`.
4. Save and Deploy. Every push to the production branch redeploys; other branches get preview URLs.

`public/_headers` (copied into `dist/`) provides the same security headers on Cloudflare; `public/_redirects` documents why no rewrite is needed (Pages already serves `index.html` at `/` and `404.html` for misses). Pages also serves pretty URLs (`/privacy` for `/privacy.html`) — the service worker handles both.

> If you change the Supabase host (custom domain), update `connect-src` in **both** `vercel.json` and `public/_headers`.

## 6. How it works (for maintainers)

- **Guest-first** — with no session the full app opens immediately in **guest mode**: the budget lives only in `localStorage` under `budgetApp.v2.guest`, nothing is synced, the sync pill and Cloud Sync row are hidden. Settings → Account → **Sign In or Create Account** opens the auth screens (with **Cancel** back to the app). On the first sign-in/sign-up from guest mode: if the guest budget has user data and the account's cloud budget is empty, it moves into the account and is pushed; if both have data, an alert asks whether to keep the account's budget or replace it with this device's. The guest cache is cleared once merged. If offline at sign-in, the merge runs as soon as the server is reachable (nothing is pushed before). Sign Out and Delete Account return to guest mode with an empty guest budget. Also runs guest-only when Supabase isn't configured.
- **Auth** — email + password via Supabase: sign up (signed in immediately while Confirm email is off; a confirmation + resend path exists for if it is turned on), sign in, sign out, forgot password (`resetPasswordForEmail`, `redirectTo = origin + '/'`), the `PASSWORD_RECOVERY` event opens a “Set a New Password” screen (`updateUser`), change password in Settings (re-verifies the current one). Friendly messages for wrong password, unconfirmed email, existing account, weak/leaked password, rate limits, expired links and offline.
- **Sync** (signed in only) — local-first. Each user's budget is cached in `localStorage` under `budgetApp.v2.<user id>`. Every edit saves locally at once and upserts `public.budgets` ~1.5 s later. Last write wins on `updated_at`. Pulls on sign-in, on app focus / becoming visible, and every 3 minutes while visible (no realtime channel). Offline edits are kept and pushed on reconnect. Status pill: **Saved / Syncing / Offline** (or “Not synced” with automatic retry).
- **Import** — on a device that has the old `budgetApp.v1` data, the app offers to import it (into the guest budget, or into the account when signed in; also available later in Settings).
- **Delete account** — Settings → Delete Account → type `DELETE` → `rpc('delete_user')` → local data cleared → signed out → fresh, empty guest budget.
- **Service worker** — versioned cache (`keel-v2.5-pro-2.1.0-<content hash>`, hash stamped at build; bump the prefix for major releases); network-first for pages, cache-first for static files; never caches Supabase or non-GET requests. Updates are never forced mid-use: an “Update ready — Tap to refresh” pill appears, and if not tapped the update is applied automatically the next time the app is backgrounded or opened. Checks for updates on load, hourly and when the app becomes visible.
- **CSP** — `script-src 'self'`: no inline scripts or inline event handlers anywhere (CI enforces this). All user text inserted into HTML is escaped.

## 7. Android (Google Play, TWA) — moving to the new domain

The current Android package `app.netlify.expense_tracker_budget_tracker.twa` was generated by PWABuilder for the old host. `public/.well-known/assetlinks.json` is kept **exactly as before**, so it is now served from the new domain.

**Recommended (keeps your existing Play listing):**
1. Deploy, then open `https://YOUR-DOMAIN/.well-known/assetlinks.json` and confirm it loads as JSON.
2. In <https://www.pwabuilder.com> enter `https://YOUR-DOMAIN`, choose **Android → Options** and set:
   - **Package ID**: `app.netlify.expense_tracker_budget_tracker.twa` (unchanged — Play listings can't change package IDs; the ID doesn't have to match the domain)
   - **Host / URL**: your new domain; start URL `/`
   - **Signing key**: *Use mine* → upload your existing `signing.keystore` with its alias/passwords (from `signing-key-info.txt` in your original PWABuilder package — keep these files private and out of Git).
   - Bump **version code** / version name.
3. Upload the new `.aab` to Play Console. Because the package and key are unchanged, the existing assetlinks fingerprint still matches.
4. If Play App Signing is enabled, also add Play's **app signing key SHA-256** (Play Console → Test and release → App integrity) as a second fingerprint in `assetlinks.json`, otherwise the app shows a browser bar.

**Or, start fresh with a new package ID** (e.g. `com.gwynnllc.mybudget`): generate a new package in PWABuilder, then replace `public/.well-known/assetlinks.json` with the one PWABuilder gives you (new package + fingerprint). This needs a new Play listing.

Verify with Google's Statement List tester or `adb shell pm get-app-links <package>` after install.

## 8. Store checklist

**Both stores**
- Privacy Policy URL: `https://YOUR-DOMAIN/privacy.html` · Support URL: `https://YOUR-DOMAIN/support.html` · Terms: `/terms.html`
- The app works without an account (guest mode); still provide reviewers a **test account** (email + password) with sample data.
- Data declarations: **Email address** and **Financial info (user-entered budget data)** — collected, linked to the account, used for app functionality only, **not** shared, **not** used for tracking or ads, encrypted in transit, user can delete in-app.
- Account deletion: in-app (More → Settings → Delete Account). Google Play also asks for a **web URL** for deletion requests — use `https://YOUR-DOMAIN/support.html#delete-account` (explains in-app deletion and email requests to gwynnllc@proton.me).
- Store icon: `design/app-store-icon-1024.png`.

**Google Play** — Play Console → create app → upload the AAB → complete *App content* (privacy policy, data safety, ads = none, target audience 18+, content rating questionnaire, financial features: “budgeting/personal finance tool — no loans, no payments”) → internal testing → production.

**Apple App Store** — needs a native wrapper (PWABuilder **iOS** package or Capacitor) built in Xcode with an Apple Developer account. Apple requires in-app account deletion (done) and reviews for “minimum functionality” (guideline 4.2) — emphasize offline support, sync and the full feature set in review notes. Sign in with Apple is **not** required because only email/password login is offered. Fill App Privacy labels as above. Note: password-reset links open in Safari on iOS; after setting a new password, return to the app and sign in.

## 9. Maintenance

- **security.txt** `Expires: 2027-12-13` — renew yearly (CI fails once it has passed, as a reminder).
- Updating supabase-js: download `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js` into `public/vendor/`.
- Changing the app name: set `APP_NAME` (the app, manifest and policy pages pick it up); regenerate icons with `python3 design/make_icons.py` (needs `pip install cairosvg pillow`) if you change the brand.

## 10. Keel Pro (paid tier, v2.1.0)

**What it is.** An optional subscription: $3.99/month or $29.99/year, 7-day free trial, cancel anytime. Free stays exactly as it was. Pro adds Insights (yearly trends, category breakdowns, simple spending forecast), unlimited savings goals and custom categories (free: 3 goals / 5 custom categories, applied only when *adding* beyond that; nothing existing is ever removed or locked), upcoming bills on Home + automatic recurring transactions, PDF reports (jsPDF, self-hosted in `public/vendor/`, loaded on demand), App Lock (6-digit passcode, PBKDF2-SHA-256 via WebCrypto, this device only) and premium themes (Slate, Evergreen, Graphite, Bordeaux). Pro requires a free Keel account.

**How buying works (no server holds the Stripe secret key).**
- More → **Keel Pro** → paywall → Stripe **Payment Link** opened with `?client_reference_id=<supabase user id>&prefilled_email=<email>` → after payment Stripe redirects to `/?pro=success` and the app polls for the new status.
- Stripe → webhook → Supabase Edge Function **`stripe-webhook`** (`supabase/functions/stripe-webhook/index.ts`, deployed with `verify_jwt = false`). It verifies the `Stripe-Signature` (HMAC-SHA256, WebCrypto, 5-minute tolerance; unsigned → 400) using the function secret `STRIPE_WEBHOOK_SECRET`, then upserts `public.subscriptions` with the service role. Only Keel's two Payment Links / two prices are processed (the Stripe account also sells other products).
- `public.subscriptions` (see `supabase/schema.sql` §5): one row per Stripe subscription; RLS lets a signed-in user **select** only rows where `user_id = auth.uid()`; no client writes. `trialing` / `active` = Pro. The app caches status per user in localStorage (`budgetApp.pro.<uid>`) for offline use and refreshes on sign-in and focus.
- **Manage Subscription** opens the Stripe customer portal login page (configuration `bpc_1UntgMFpCxp9RwQ4fTEG3YG7`), where the customer signs in with their email to cancel, switch plan, update card or get invoices.

| Stripe object | ID |
|---|---|
| Product "Keel Pro" | `prod_VpYnGpULwej3Ll` |
| Price monthly $3.99 | `price_1UntgLFpCxp9RwQ40e8tjHxI` |
| Price yearly $29.99 | `price_1UntgLFpCxp9RwQ49FhGuYs4` |
| Payment Link monthly | `plink_1UntgLFpCxp9RwQ4Cby9fHGV` — https://buy.stripe.com/fZuaEX4Iv0XPe9h3di2oE0g |
| Payment Link yearly | `plink_1UntgLFpCxp9RwQ4XDkuFdNX` — https://buy.stripe.com/6oUdR9ej55e5d5d15a2oE0h |
| Webhook endpoint | `we_1Unth8FpCxp9RwQ4EiBBJA0Y` → `https://ifjvzpdzbpjpaustfwqq.supabase.co/functions/v1/stripe-webhook` (checkout.session.completed, customer.subscription.created/updated/deleted) |
| Customer portal | https://billing.stripe.com/p/login/aFa28rfn97mdfdl7ty2oE02 |

If you ever recreate a Payment Link or price, update `PRO_LINKS` / `PRO_PORTAL` in `public/app.js` **and** `KEEL_PRICES` / `KEEL_PAYMENT_LINKS` in the Edge Function, then redeploy both. A user who paid without being signed in (no `client_reference_id`) is not linked automatically: set `user_id` on their `subscriptions` row by hand.

**Store wrappers.** Google Play forbids non-Play billing for digital features, and the Microsoft Store package loads this same site, so all purchase UI (Pro row, paywall, prices, Payment Links, portal link, web-only FAQ/terms sections) is hidden when the app runs inside a store wrapper. Detection (`STORE` in `app.js`): Android TWA = `document.referrer` starts with `android-app://` on first load (remembered in sessionStorage **and** localStorage); Windows = `window.chrome.webview` or a `MSAppHost` / `WebView2` user agent (remembered), or — conservatively, per session — any Windows launch in standalone/window-controls-overlay display mode. Existing subscribers still get Pro features there after signing in.
