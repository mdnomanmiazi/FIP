# Diesel Shop Survey & Orders

Mobile-first React (Vite) app + Supabase (Postgres, Auth, Storage, Edge Functions). Deploys to Coolify with the included Dockerfile.

## 1. Supabase setup
1. Create a project at supabase.com.
2. **SQL Editor** → run `supabase/migrations/001_schema.sql`, then `supabase/migrations/002_catalog_items.sql` (parts catalog, bench and retailer lists, new item model, demand matrix). 002 renames the old `product_entries` table to `product_entries_legacy` (data kept, no longer used).
3. **Authentication → Providers → Email**: keep enabled; turn **"Allow new users to sign up" OFF** (no public sign-up).
4. **Authentication → URL Configuration**: set *Site URL* to your Coolify domain and add `https://YOUR-DOMAIN/reset` to *Redirect URLs* (for password reset). Configure SMTP under Auth settings for reliable emails.
5. Deploy the two Edge Functions (needs the Supabase CLI):
   ```bash
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase functions deploy setup-admin --no-verify-jwt
   supabase functions deploy admin-users
   ```
   `setup-admin` only works while zero users exist; afterwards it refuses. `admin-users` checks the caller is an admin.
6. Settings → API: copy the **Project URL** and **anon key**. (Never put the service-role key in the frontend.)
7. Optional: *Settings → API → Max rows* is 1000 by default; the app requests up to 5000, so raise it if you will exceed 1000 shops.

## 2. Google Maps
Enable **Maps JavaScript API**, create a key, restrict it to HTTP referrers = your domain.

## 3. GitHub
```bash
git init && git add . && git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOU/diesel-survey.git
git push -u origin main
```

## 4. Coolify
1. New Resource → Public/Private Repository → pick the repo, **Build Pack: Dockerfile**, port **80**.
2. Environment variables (tick **"Build Variable"** for each):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_GOOGLE_MAPS_API_KEY`
3. Set your domain (HTTPS is required for GPS) and deploy.
4. Open the site: the **Create Admin Account** screen appears once. Then add agents under **Users**.

## Local dev
```bash
cp .env.example .env   # fill values
npm install && npm run dev
```

## Notes
- Roles: admin (users, delete shops/orders) and agent (everything else). All tables use RLS; only signed-in users with a profile can read/write.
- Orders: Pending → Confirmed → Delivered → Completed; status history is written by a database trigger; totals are computed by a trigger.
- Bangla: all shared text goes through `src/lib/i18n.js`; add a `bn` dictionary there and move remaining inline labels into it.
- Drafts: "Save draft" stores the shop as `draft`; new unsaved forms are also backed up in the phone's localStorage.


## PWA (installable app) and logo
- Android/Chrome: an **Install app** button appears in the header; iPhone: Safari → Share → *Add to Home Screen*.
- Works over HTTPS only. The service worker caches the app shell; **data is always live from Supabase**, so entering data still needs internet.
- **Replace the logo:** overwrite `public/logo.svg` (header + login) and these PNGs with your own artwork, keeping the same file names and sizes:
  `public/icons/icon-192.png` (192×192), `icon-512.png` (512×512), `maskable-512.png` (512×512, keep the logo inside the centre 80%), `apple-touch-icon.png` (180×180).
- After changing icons, bump `V` in `public/sw.js` (e.g. `dsso-v3`) so phones refresh the cache.

## Settings (admin) – bulk uploads
**Settings → Product list**: upload Excel/CSV with columns `Part Number, OEM Number, Stamping Number, Name, Description, Used Vehicle Model Number, Pump Model, Price`.
Optional extra columns: `Category` (Injector/Nozzle/Plunger/Delivery Valve/KIT), `Brand`, `Plunger / Delivery Valve Used`, `Kit Used In`. Use *Download template*.
Re-uploading updates rows with the same part number. **Test benches** (`Bench Name, Model`) and **Retailers** (`Shop Name, Person Name, Contact Number`) work the same way and never create duplicates.

## How the shared lists work in the shop visit form
- Typing a part number, OEM number, stamping number, name or description shows matching parts; picking one fills OEM, stamping, brand, vehicles, plunger/DV link, name and description. Prices are never auto-filled.
- Anything typed by hand (new part numbers, benches, retailers, plunger↔delivery-valve links, kit-used-in) is saved to the shared lists automatically when the shop is saved. Existing entries are only completed where a field was empty, never overwritten. Admins can correct everything in Settings.
- The contact number is the unique ID of a shop. A duplicate number shows the existing shop name and owner and blocks a second record.

## Product list page
**Demand matrix**: one card per part number with the number of shops dealing in it, shops that would buy at our price, fast/slow votes, monthly sales, average buy price and shops that need it. **All products**: every item recorded in every shop, searchable.
"# FIP" 
