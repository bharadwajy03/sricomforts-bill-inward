# PLAN — Sri Comforts Bill Inward Portal

Source of truth for requirements: [PRD.md](PRD.md). Project rules: [CLAUDE.md](CLAUDE.md).
This plan covers the database design (PRD §6.1) and the build order for the application (PRD §6.2–6.3).

---

## Part 1 — Database Schema (Supabase PostgreSQL)

### 1.1 Conventions

| Topic | Rule |
|---|---|
| Primary keys | `uuid` with `default gen_random_uuid()` |
| Money | `numeric(12,2)`, never `float`. Formatted in the UI as `₹1,25,400.00` via `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` |
| Timestamps | `timestamptz`; app displays in `Asia/Kolkata`, dates as DD/MM/YYYY |
| Business dates | `date` (bill date, settlement date) |
| Deletion of master data | Never hard-deleted; `is_active boolean default true` (PRD: "Deactivate") |
| Audit columns | Every transactional table has `created_at`, `created_by`, `updated_at`, `updated_by` (set by trigger from `auth.uid()`) |
| Naming | snake_case tables (plural) and columns |

### 1.2 Enums

| Enum | Values | Used by |
|---|---|---|
| `app_role` | `admin`, `clerk` | `profiles.role` |
| `staff_role` | `site_engineer`, `project_engineer`, `office_staff` | `staff.role` |
| `site_status` | `active`, `completed` | `sites.status` |
| `party_kind` | `staff`, `contractor`, `driver`, `utility`, `none` | `bill_types.party_kind` — decides which "Submitted By" dropdown the form shows |
| `gs_requirement` | `optional`, `mandatory` | `bill_types.grow_smart_requirement` |
| `applicable_to` | `office`, `site` | `bills.applicable_to` |
| `settlement_mode` | `credit_pay_later`, `engineer_reimbursement`, `office_cash_upi`, `monthly_settlement` | `bills.settlement_mode` |
| `bill_status` | `inwarded`, `matched_grow_smart`, `approved_for_payment`, `settled` | `bills.status` |
| `driver_settlement_type` | `per_trip`, `per_day`, `monthly` | `drivers.settlement_type` |

### 1.3 Tables

#### `profiles` — app users (1:1 with `auth.users`)
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | FK → `auth.users.id` on delete cascade |
| email | text | Copied from auth at sign-up (for the Users tab) |
| full_name | text not null | |
| role | app_role not null default `clerk` | |
| is_active | boolean default true | Inactive users fail every RLS check |
| created_at | timestamptz | |

Created automatically by a trigger on `auth.users` insert. Only admins can change `role` / `is_active`.

#### `bill_categories` — groups (Office Bills, Site Engineer Bills, Vendor & Logistics Bills, Labor / Manpower)
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text not null unique | |
| sort_order | int default 0 | Dropdown ordering |
| is_active | boolean | |

#### `bill_types`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| category_id | uuid not null | FK → `bill_categories` |
| name | text not null | unique per `(category_id, lower(name))` |
| requires_site | boolean not null default false | PRD "Requires Site Selection?" |
| grow_smart_requirement | gs_requirement not null default `optional` | PRD "Requires Grow Smart Unique No.?" |
| party_kind | party_kind not null default `none` | Drives the "Submitted By / Party" dropdown |
| default_settlement_mode | settlement_mode null | Pre-fills the form (e.g. Contractor Credit Bill → `credit_pay_later`) |
| is_active | boolean | |

#### `staff` — Engineers & Staff master
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| employee_id | text not null unique | |
| name | text not null | |
| role | staff_role not null | |
| phone | text | check: 10-digit Indian mobile (`^[6-9][0-9]{9}$`) |
| is_active | boolean | |

#### `sites` — Sites / Projects master
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text not null unique | |
| client_name | text not null | |
| location | text | |
| project_engineer_id | uuid null | FK → `staff` (UI restricts to role `project_engineer`) |
| status | site_status not null default `active` | |
| is_active | boolean | |

#### `contractors` — Contractors / Vendors master
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text not null unique | Company name |
| contact_person | text | |
| phone | text | same phone check |
| gstin | text null | check: 15-char GSTIN pattern `^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$` |
| credit_terms_days | int null | e.g. 30 → displayed "Net 30 Days" |
| is_active | boolean | |

#### `drivers` — Drivers master
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text not null | |
| phone | text | |
| vehicle_number | text | stored upper-case, e.g. `TS09AB1234` |
| settlement_type | driver_settlement_type not null | |
| rate_amount | numeric(12,2) null | Rate per trip/day/month |
| is_active | boolean | |

#### `attachments` — compressed file metadata (PRD §3.G)
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| bucket | text not null default `'bill-attachments'` | |
| storage_path | text not null unique | `{yyyy}/{mm}/{uuid}.jpg` or `.pdf` |
| mime_type | text not null | check in (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`) |
| original_filename | text | |
| original_size_kb | numeric(10,1) not null | Size before compression |
| compressed_size_kb | numeric(10,1) not null | check `<= 1024` (mirrors the bucket cap) |
| was_compressed | boolean not null | false for PDFs |
| created_at / created_by | | |

Storage saved = `original_size_kb − compressed_size_kb`, summed in a view for the dashboard.

#### `bills` — the inward register (core table)
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| inward_no | text not null unique | `SC-INW-2026-0001`, set by trigger (§1.5) — never typed by the user |
| inward_at | timestamptz not null default now() | |
| bill_type_id | uuid not null | FK → `bill_types` |
| applicable_to | applicable_to not null | |
| site_id | uuid null | FK → `sites`. Check: `site_id is not null` ⇔ `applicable_to = 'site'` |
| staff_id | uuid null | FK → `staff` |
| contractor_id | uuid null | FK → `contractors` |
| driver_id | uuid null | FK → `drivers` |
| party_name | text null | Free text for utility providers (e.g. "TSSPDCL") |
| grow_smart_no | text null | Stored trimmed + upper-case |
| is_split | boolean not null default false | "Multi-bill split" — allows the same Grow Smart number on several bills |
| bill_no | text | Physical bill / invoice number |
| bill_date | date not null | check `<= current_date` |
| amount | numeric(12,2) not null | check `> 0` |
| settlement_mode | settlement_mode not null | |
| status | bill_status not null default `inwarded` | |
| matched_at / matched_by | timestamptz / uuid | Set by trigger when status → `matched_grow_smart` |
| approved_at / approved_by | timestamptz / uuid | Set by trigger when status → `approved_for_payment` |
| settled_on | date null | |
| payment_reference | text null | |
| settlement_id | uuid null | FK → `settlements` (when settled via the ledger) |
| attachment_id | uuid null | FK → `attachments`, unique |
| remarks | text | check `length <= 500` |
| audit columns | | |

Table-level checks:
- `num_nonnulls(staff_id, contractor_id, driver_id) <= 1` — at most one party.
- `status = 'settled'` ⇒ `settled_on` and `payment_reference` are not null.

Indexes: `(inward_at desc)`, `(site_id)`, `(bill_type_id)`, `(status)`, `(contractor_id) where contractor_id is not null`, `(driver_id) where driver_id is not null`, `(upper(grow_smart_no))`.

**Grow Smart duplicate rule:** partial unique index on `upper(grow_smart_no) where grow_smart_no is not null and is_split = false`. Only one bill can carry a Grow Smart number unless it is marked as a split. The form also checks before saving and shows a warning naming the existing inward number, with a "Mark as multi-bill split" option.

#### `bill_status_history` — workflow audit trail
| Column | Type | Notes |
|---|---|---|
| id | bigint identity PK | |
| bill_id | uuid not null | FK → `bills` on delete cascade |
| from_status / to_status | bill_status | |
| changed_by | uuid | |
| changed_at | timestamptz default now() | |
| note | text | |

Written only by trigger. Read-only for everyone.

#### `settlements` — one payment covering one or more bills (PRD §3.E)
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| contractor_id | uuid null | FK → `contractors` |
| driver_id | uuid null | FK → `drivers` |
| paid_on | date not null | |
| payment_reference | text not null | UTR / cheque no. |
| notes | text | |
| audit columns | | |

Check: exactly one of `contractor_id`, `driver_id` is set (`num_nonnulls(...) = 1`). The paid total is **not stored**; `v_settlements` derives it from the linked bills, so it can never drift.

#### Labour attendance — an ordinary bill type (decision 11)
The monthly helper/labour attendance sheet is inwarded as a normal bill of type **Labour Attendance** (category Labor / Manpower, needs a site, submitted by the project engineer, default mode Monthly Settlement). Helpers and man-days go in the remarks. There is no separate attendance table or month tracker (migration `…012` removed `attendance_sheets`, its two RPCs and `bill_types.is_attendance`).

#### `inward_counters` — per-year sequence for inward numbers
| Column | Type | Notes |
|---|---|---|
| year | int PK | |
| last_no | int not null default 0 | |

### 1.4 Relationships

```
bill_categories 1──* bill_types 1──* bills
sites 1──* bills          sites *──1 staff (project_engineer)
staff 1──* bills          contractors 1──* bills         drivers 1──* bills
attachments 1──1 bills    settlements 1──* bills
bills 1──* bill_status_history      auth.users 1──1 profiles
```

### 1.5 Triggers & database functions

| Name | When | Purpose |
|---|---|---|
| `handle_new_user()` | after insert on `auth.users` | Creates the `profiles` row (role `clerk`) |
| `set_audit_fields()` | before insert/update on transactional tables | Fills `created_by/updated_by/updated_at` from `auth.uid()` |
| `assign_inward_no()` | before insert on `bills` | `update inward_counters … set last_no = last_no + 1 returning last_no` (row lock → no duplicates under concurrent saves). Year comes from `inward_at` in `Asia/Kolkata`. Format: `SC-INW-{yyyy}-{0000}` |
| `validate_bill()` | before insert/update on `bills` | Uses the bill type to enforce: site required when `requires_site`; Grow Smart no. required when `mandatory`; the party column matches `party_kind`; the referenced site/party is active (on insert); normalises `grow_smart_no` to upper-case |
| `protect_profiles()` | before update on `profiles` | Blocks demoting/deactivating the last active admin |
| `enforce_bill_workflow()` | before insert/update on `bills` | **Clerk:** may only set `inwarded` / `matched_grow_smart`, and cannot change any field once a bill is `approved_for_payment` or `settled`. **Admin:** any transition, e.g. approving a bill with no Grow Smart number straight from `inwarded`. `matched_grow_smart` requires a Grow Smart number. Leaving `settled` clears the settlement fields. `matched_*` / `approved_*` stamps always use server time and the session user |
| `log_bill_status()` | after insert/update of `status` on `bills` | Inserts into `bill_status_history` (settlements note the payment reference) |
| `settle_bills(p_bill_ids uuid[], p_paid_on date, p_reference text, p_notes text)` | RPC, `security invoker` | Admin only. Locks the bills, checks they belong to one contractor/driver and are not yet settled, inserts a `settlements` row, and sets `status='settled'`, `settled_on`, `payment_reference`, `settlement_id`. Returns the settlement id |

The Grow Smart lookup bar queries `v_bill_register` directly (`grow_smart_no ilike …`), so no separate RPC is needed.

### 1.6 Views (all `with (security_invoker = true)` so RLS still applies)

| View | Feeds | Content |
|---|---|---|
| `v_bill_register` | Inward Register, exports | `bills` joined with type, category, site, party display name (staff/contractor/driver/party_name), attachment path |
| `v_site_summary` | Site Tracker, dashboard table | Per site: bill count, total ₹, breakdown by bill type |
| `v_party_ledger` | Credit Ledger, dashboard KPI | Per contractor/driver: bill count, total billed, total paid (settled), outstanding = billed − paid |
| `v_settlements` | Credit Ledger history | Each payment with party name, bill count and derived total |
| `v_storage_stats` | Dashboard storage card | Total original KB, total compressed KB, KB saved, % saved, file count |

Dashboard KPIs for a date range are plain filtered aggregates over `v_bill_register`. No extra tables.

### 1.7 Row Level Security

RLS is enabled on **every** table. Helper functions (`security definer`, `stable`, `search_path` pinned):
- `is_active_user()` — a profile exists for `auth.uid()` and `is_active`.
- `is_admin()` — active user with role `admin`.

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| profiles | own row; admin all | — (trigger) | admin | — |
| bill_categories, bill_types, staff, sites, contractors, drivers | active user | active user (admin **and clerk**, decision 8) | active user | none (deactivate instead) |
| bills | active user | active user | active user (transition trigger limits clerks) | clerk: only `inwarded`/`matched_grow_smart`; admin: any non-settled. Settled bills are never deleted |
| attachments | active user | active user | none | admin, or the uploader while no bill references it (orphan cleanup) |
| settlements | active user | via `settle_bills()` (admin) | admin | none |
| bill_status_history | active user | trigger only | none | none |
| inward_counters | none (trigger only) | — | — | — |

The Next.js app also hides admin-only screens and buttons for clerks, but **RLS is the real enforcement**.

### 1.8 Storage bucket `bill-attachments`

| Setting | Value |
|---|---|
| Public | **No (private)**. Files are viewed via signed URLs (expiry 1 h) |
| `file_size_limit` | `1048576` bytes (1 MB) |
| `allowed_mime_types` | `image/jpeg`, `image/png`, `image/webp`, `application/pdf` |
| Path convention | `{yyyy}/{mm}/{uuid}.{jpg\|pdf}`; the filename is generated, never the user's name |

Policies on `storage.objects` (all scoped to `bucket_id = 'bill-attachments'`):
- **select**: `is_active_user()`
- **insert**: `is_active_user()`
- **update**: nobody (files are immutable; replacing = upload new + relink)
- **delete**: `is_admin()`, or the uploader (`owner = auth.uid()`) while unlinked

The bucket and its policies are created in a migration, so the settings are kept in version control.

### 1.9 Compression pipeline & metadata (PRD §3.G, CLAUDE.md)

`lib/compressFile.ts` is the **only** path to Storage:

1. **Image** (jpeg/png/webp) → `browser-image-compression` with `{ maxSizeMB: 0.25, maxWidthOrHeight: 1600, fileType: 'image/jpeg', initialQuality: 0.75, useWebWorker: true }`. Returns `{ file, originalKB, compressedKB, savedPct, wasCompressed: true }`.
2. **PDF** → passed through unchanged; if > 1 MB, return an error that the UI shows inline ("Upload a lighter PDF or take a photo instead").
3. **Anything else** → rejected before upload.
4. The UI shows the badge `Compressed: 4.2 MB → 185 KB (95% saved)`, a thumbnail and a click-to-zoom dialog **before** saving.
5. On save: upload object → insert `attachments` row (with `original_size_kb`, `compressed_size_kb`) → insert bill with `attachment_id`. If the bill insert fails, the client deletes the uploaded object and the `attachments` row.

Since the client always produces JPEG, PNG/WebP never reach Storage in practice. They stay in the bucket allow-list only because the PRD lists them.

### 1.10 Seed data (PRD §5) — `supabase/seed.sql`

- 4 bill categories, 11 bill types (with `requires_site`, `grow_smart_requirement`, `party_kind`, `default_settlement_mode` set sensibly; e.g. Petrol → site required, GS mandatory, party staff).
- 3 active sites: Gachibowli Tech Park HVAC, Jubilee Hills Commercial Tower, Secunderabad Hospital Chiller Site.
- 4 engineers (2 project, 2 site) + 1 office staff; 3 contractors (copper pipes, ducting, refrigerant gas); 2 drivers.
- 18 bills across office utilities, site petrol/purchases with GS numbers (`GS-2026-8841` …), contractor credit and driver bills, in mixed statuses, including 1 settlement covering 2 contractor bills.
- 1 Labour Attendance bill for one site for the current month.
- Seed bills have no attachments (no fake files in Storage).
- 2 login users (1 admin, 1 clerk), created through Supabase Auth with credentials from local env, never committed.

---

## Part 2 — Build Plan

Each phase ends with `npx tsc --noEmit` and `npm run build` passing with zero errors (CLAUDE.md), and a manual check of the "Done when" items.

### Phase 0 — Repository hygiene ✅ (done 05/12/2026)
- ✅ The project now has its own repository (`git init -b main`) with a `.gitignore`. `git status` inside the project shows only project files.
- ⏳ Recommended: delete the stray, empty repository at `C:\Users\yerra\.git` (no commits, no remote).
- ✅ Connected to GitHub: `origin` = https://github.com/bharadwajy03/sricomforts-bill-inward (private), branch `main`.

### Phase 1 — Scaffold ✅ (done 05/12/2026)
- Next.js **16.5** (App Router, Turbopack, TypeScript, Tailwind v4, ESLint), React 19.3.
- shadcn/ui (Radix base, `radix-nova` style) with: button, input, label, select, command, dialog, sheet, table, card, badge, field, calendar, popover, tabs, checkbox, sonner, dropdown-menu, skeleton, textarea, switch, separator, tooltip, alert-dialog, scroll-area, avatar, input-group.
- Libraries: `@supabase/supabase-js`, `@supabase/ssr`, `browser-image-compression`, `react-hook-form`, `zod` (v4), `@hookform/resolvers`, `@tanstack/react-table`, `recharts`, `date-fns`, `exceljs`.
- Brand theme in `app/globals.css`: tokens `brand-navy`, `brand-blue`, `brand-cyan`. Primary buttons use `#0872b0`, a slightly darker brand blue chosen for WCAG AA contrast with white text (5.2:1). Charts use the brand palette.
- Root layout: `lang="en-IN"`, tooltip provider, toast container, `noindex`. The logo is at `public/brand/sricomforts-logo.png`.
- `npm run typecheck` (= `next typegen && tsc --noEmit`), `npm run lint` and `npm run build` all pass with no errors. `npm audit` reports 0 vulnerabilities; `uuid` is pinned via `overrides` to fix an advisory inherited from `exceljs`.

**Next.js 16 / tooling notes that change the plan:**
- `middleware.ts` is deprecated → use **`proxy.ts`** (exported function `proxy`) for Supabase session refresh and the `/login` redirect.
- **Cache Components is on** (`cacheComponents: true`). Pages that read cookies/session or query Supabase per request must do so inside `<Suspense>` boundaries, or be marked dynamic. See `node_modules/next/dist/docs/app/guides/migrating-to-cache-components.md`.
- shadcn's old `form` component is replaced by **`field`**. Forms use `react-hook-form` + `zod` with `Field`/`FieldLabel`/`FieldError`.
- `lib/utils.ts` re-exports `cn` from the `cn` package (shadcn's own replacement for clsx + tailwind-merge).

### Phase 2 — Supabase setup ✅ (done 05/12/2026, local)
- Local stack via Docker (`npm run db:start`), Supabase CLI 3.5.0 as a dev dependency, Postgres 17. Studio: http://127.0.0.1:54323.
- `supabase/config.jsonc`: public sign-up **off** (users are created by an admin), passwords ≥ 10 characters with letters and digits.
- Migrations in `supabase/migrations/`: `…01_enums_and_masters`, `…02_bills_and_attachments`, `…03_functions_triggers`, `…04_views`, `…05_rls`, `…06_storage`.
- `supabase/seed.sql`: data per §1.10 (19 bills, inward numbers in date order; 1 settlement; 1 Labour Attendance bill this month).
- `scripts/create-users.mjs`: creates or updates admin/clerk logins through the Admin API. It needs the secret key from the shell environment, never from `.env.local`.
- `.env.local` (git-ignored) / `.env.example`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the new `sb_publishable_…` key that replaces the anon key).
- `lib/database.types.ts` generated (`npm run db:types`).
- **Verified:**
  - `npm run db:test` → 30/30 pgTAP tests pass. They cover clerk/admin/deactivated/anonymous access, automatic inward numbers, the Grow Smart duplicate and split rules, mandatory site/GS/party, future bill dates, the status workflow, protection of settled bills, master-data write access, the attendance-type guard, `settle_bills` rules, ledger totals and the last-admin guard.
  - Real storage API check: 200 KB JPEG accepted; 1.5 MB → 413; `text/plain` → 415; non-generated filename → 403; anonymous upload → 403; public URL → 400 (private); signed URL works; the uploader can delete their own unlinked file.
- ⏳ Hosted Supabase project (Mumbai region): later, with `supabase link` + `supabase db push`.

### Phase 3 — Core library ✅ (done 05/12/2026)
- `lib/supabase/client.ts` (browser, one shared instance), `lib/supabase/server.ts` (per request, `server-only`), `lib/supabase/env.ts`.
- `lib/format.ts`: `formatINR` (₹1,25,400.00), `formatINRWhole`, `formatNumber`, `formatDate` (DD/MM/YYYY; `date` values never shifted, timestamps shown in India time), `formatDateTime` (05/12/2026, 02:15 pm), `todayISO`, `monthStartISO`, `formatMonth`, `parseDDMMYYYY`, `formatFileSize`, `formatKB`.
- `lib/compressFile.ts`: PRD §3.G settings in one place. Images → JPEG ≤ ~250 KB, ≤ 1600 px, compressed in a Web Worker. PDFs passed through and limited to 1 MB. HEIC, other types and inputs over 30 MB are refused with plain-English messages. A JPEG that is already small is kept as is.
- **Self-hosted worker:** browser-image-compression loads its worker from `cdn.jsdelivr.net` by default. `scripts/copy-vendor.mjs` (run by `postinstall`) copies it to `public/vendor/`, so the app makes no third-party requests.
- `lib/uploadAttachment.ts`: upload to `{yyyy}/{mm}/{uuid}.jpg|pdf` → `attachments` row with KB sizes → returns id. Removes the uploaded file if saving the row fails. Also `discardAttachment()` (cleanup after a failed bill save) and `getAttachmentUrl()` (1-hour signed link).
- `components/attachment-input.tsx`: Choose file / Take photo (rear camera on phones) / drag-and-drop; progress with Cancel; badge `Compressed: 6.2 MB → 234 KB (96% saved)`; thumbnail → "Check the bill is readable" zoom dialog (fit / actual size); inline errors; `onBusyChange` so forms can disable Save while compressing.
- Tests:
  - `npm test`: 13 unit tests for formatting.
  - `npm run test:e2e`: 4 Playwright tests in real Chromium. A 6.2 MB photo becomes 234 KB at 1520×1140 with no external requests; a 1.6 MB PDF is refused; a small PDF is kept; txt/HEIC are refused.
  - `npm run test:db`: 2 integration tests against local Supabase. Upload, size metadata, signed URL and cleanup work; a file over 1 MB is rejected with nothing left behind.
  - Test page `/dev/attachment` exists in development only (404 in production builds).
- A screenshot check confirmed the compressed 233 KB image keeps the invoice number, date, line amounts, GSTIN and total readable.
- Moved to Phase 4: `proxy.ts` (session refresh + redirect to `/login`). It needs the login page to exist.

### Phase 4 — Auth & app shell ✅ (done 05/12/2026)
- **Username login (owner decision 05/12/2026):** a plain page with the logo, Username, Password and Sign in. No email, no sign-up, no reset-by-email ("Forgot your password? Ask the admin."). Each username is stored in Supabase Auth as `<username>@users.sricomforts.internal`; no mail is ever sent there (`lib/auth/username.ts`). Usernames are 3–30 characters, lower-case letters, digits and `. _ -`, case-insensitive at login.
- Migration `…07_usernames.sql`: `profiles.username` (unique, format check, cannot be changed later); sign-up trigger fills it in.
- `scripts/create-users.mjs <admin|clerk> <username> "Full Name"` creates or updates a login. **Bug found and fixed:** the Auth server applies `app_metadata` after the insert trigger runs, so the role is now set on the profile explicitly after creation.
- `proxy.ts`: refreshes the session cookie; signed-out visitors go to `/login?next=…`; signed-in users are sent away from `/login`. Auth-cookie responses carry no-cache headers.
- `lib/auth/session.ts`: `getCurrentUser()` (verified with the Auth server, cached per request, `await connection()` first because the SDK reads the clock) and `requireAdmin()`. A deactivated user with a live session is signed out through `/logout?reason=inactive`.
- Login: server action with a generic "Incorrect username or password." message, a "Too many attempts" message on rate limiting, a deactivated-account check, and a safe `next` redirect. `/logout` handles the POST from the Sign out button.
- Shell `app/(portal)/layout.tsx`: header with the transparent logo (`public/brand/sricomforts-logo-transparent.png`, trimmed from the original), the full title on wide screens, the user's name and username, a role badge and Sign out. Sidebar on desktop, slide-out menu on phones. The user-dependent parts stream in behind `<Suspense>`, so the shell prerenders.
- `lib/nav.ts`: a section appears in the menu only when its page is built (`ready: true`), so there are no dead links. Master Data is admin-only.
- Tests: 6 new Playwright tests: redirect when signed out, no email field, wrong password, case-insensitive username, clerk/admin badges, sign-out, phone menu. A one-off check confirmed deactivated users are refused and signed out mid-session. All suites pass: unit 13, browser 10, integration 2, pgTAP 30.

### Phase 5 — Master Data (`/masters`) ✅ (done 05/12/2026)
- Tabs (open to **clerks and admins**, decision 8): Bill Types (grouped by category, "Add New Bill Type", toggles *Requires Site Selection?* and *Grow Smart No. mandatory?*, submitted-by party, default settlement mode), Categories, Sites / Projects, Engineers & Staff, Contractors, Drivers. **Users** tab is admin-only. The tab is kept in the URL (`?tab=sites`).
- Each tab: search, Active/Inactive filter, Add/Edit dialog validated with the same zod schema in the browser and in the server action (`lib/masters/schemas.ts`), Active switch, toast on save. Nothing is deleted. Input is cleaned before saving: Indian mobile numbers (`+91 98480-12345` → `9848012345`), upper-case GSTIN, employee ID and vehicle numbers, and ₹ rates.
- ~~The Labor Attendance bill type was locked~~ — no longer: since decision 11 it is an ordinary bill type.
- **Users without the secret key** (migration `0009_admin_user_functions`): `admin_create_user()` and `admin_set_password()` are security-definer database functions that check `is_admin()` first, so the web app never holds the Supabase secret key. Admins create a login with a generated password, which is shown once with a Copy button. Admins can reset passwords (this signs the user out everywhere), change the name or role, and deactivate a user (the trigger ends their sessions at once). An admin cannot deactivate their own login, and the last admin is protected.
- Fixes found while testing:
  - **Sign out now ends only the current browser's session.** Supabase's default signed the same login out on every PC.
  - **A save after the session has expired now goes to the login page** instead of a "could not reach the server" error (the proxy lets Server Action posts through to the action's own auth check).
  - **Server Action arguments are no longer printed in the dev log**, so typed passwords never appear there.
- Shared: `app/(portal)/error.tsx` (friendly "could not be loaded" with Try again). Playwright now reuses the running `npm run dev` on port 3000, because Next 16 allows one dev server per folder.
- Tests: pgTAP 37, browser 16 (5 new for Master Data plus a two-PC sign-out test). Test records are prefixed "E2E" and removed after the run.

### Phase 6 — New Bill Inward (`/inward/new`) and Edit (`/inward/[id]`) ✅ (done 05/12/2026)
- **One keyboard-first screen.**
  - Tab goes through the fields in order.
  - Searchable dropdowns: type to filter, Enter picks and jumps to the next field. Letters typed before the list opens are kept.
  - `Ctrl+S` saves. Dates accept `t` (today), `5/12`, `05122026` and `5-12-26`.
  - No error messages appear until the first save attempt. After that they update live.
- **The bill type drives the form.**
  - Office/Site: Main Office is disabled when the type needs a site.
  - Grow Smart number: marked mandatory or optional.
  - The party field switches between the engineer, contractor and driver lists and a utility name box (with suggestions from earlier names).
  - The default settlement mode is filled in.
  - "+ Add new bill type" adds a type from inside the dropdown and selects it.
- **Grow Smart duplicate check.**
  - A short pause after typing, the form lists the existing inward numbers (with links), dates, amounts and statuses.
  - Saving is blocked until "Multi-bill split" is ticked.
  - The database's unique index remains the final check.
- **Inward date & time.** Defaults to "Now (when saved)". "Received earlier?" lets the clerk backdate up to 31 days (admins: any past date). It is fixed after saving (migration `0010`).
- **Amount and attachment.**
  - The amount is shown back as ₹ en-IN (`₹2,500.50`).
  - The attachment goes through `compressFile` with the size badge.
  - The upload happens before the save. If the save fails, the file is removed again.
  - On edit the attachment can be viewed (signed link), replaced or removed; the replaced file is cleaned up.
- **Status.** Clerks choose Inwarded or Matched. Admins can choose all four; Settled asks for a settlement date and payment reference.
  - Approved/settled bills are read-only for clerks.
  - Delete (with confirmation) is allowed for unsettled bills, following RLS.
- **Saving.**
  - "Save & New" (Ctrl+S) shows the new `SC-INW-…` number in a toast and a banner, keeps the type, site, party, dates and mode, and puts the cursor in the Grow Smart field.
  - "Save & open bill" goes to the bill page.
- **Pages.**
  - The new-bill page lists "Your recent entries".
  - The bill page shows who entered and last changed it, plus the status history. Names come from `user_display_names()`, which returns only names to active users.
- **Tests.**
  - Unit: 19 (bill rules and date shortcuts).
  - pgTAP: 41. Inward time rules and display names were added, and the inward-number test no longer assumes a fresh counter.
  - Browser: 21 (5 new for inward). Playwright now runs 2 workers with 10-second checks against the dev server.

### Phase 7 — Inward Register (`/inward`) ✅ (done 05/12/2026)
- **Search in the database.** `search_bills(...)` and `search_bills_totals(...)` (migration `…011`) run as the signed-in user, so they return the same rows the user could read anyway.
  - 50 bills per page, newest inward first.
  - Totals for the whole filtered set: number of bills, total ₹ and ₹ not yet settled.
- **Filters combine, and all of them live in the URL**, so a view can be bookmarked, refreshed or shared.
  - Text search over inward no., bill no., party, remarks, site and bill type.
  - Grow Smart no. (part of the number is enough).
  - Site or Main Office; a category or a single bill type; party (engineer, contractor, driver or utility name); status; settlement mode.
  - Inward date range (DD/MM/YYYY), plus quick ranges: Today, Yesterday, Last 7 days, This month, Last month, This year.
  - "Clear filters".
- **Row actions:**
  - Open/edit (or View, once the bill is locked).
  - View attachment (signed link).
  - Mark as matched (needs a GS no.) and Back to Inwarded.
  - Approve and Withdraw approval (admin only).
  - Delete, with a confirmation (not for settled or locked bills).
- **Export** of exactly the filtered rows, up to 20,000 bills:
  - `.xlsx`: title, export time and user, the filters used, a frozen header with autofilter, DD/MM/YYYY date cells, Indian ₹ grouping and a SUM total row.
  - `.csv`: UTF-8 with BOM, DD/MM/YYYY dates, plain amounts, and protection against formulas in cells.
- **Screen width:** fits a 1366px office screen. Columns that matter less fold away on narrower screens.
- **Tests:**
  - pgTAP: search equals the view, filters combine, typed wildcards are ignored, totals are correct, deactivated and anonymous users get nothing.
  - Playwright (`register.spec.ts`): filters combine and survive a reload, the export equals the on-screen rows, clerk and admin row actions.

### Phase 8 — Site Tracker — ❌ dropped (owner decision 05/12/2026, decision 10)
- Not built. The Inward Register already does the job: filter by site to see a site's bills and total ₹, and use the Grow Smart No. filter to check whether a bill has arrived.

### Phase 9 — Labor Attendance — ❌ dropped (owner decision 05/12/2026, decision 11)
- No attendance page. The sheet is inwarded on New Bill Inward with the bill type **Labour Attendance** and shows up in the register, exports and dashboard like every other bill.

### Phase 10 — Credit Ledger (`/ledger`) ✅ (done 05/12/2026)
- **Summary cards:** owed to contractors, owed to drivers, oldest unpaid bill (date and age).
- **Party list:** Contractors / Drivers tabs and a name search. Each row shows billed, paid (2xl screens), outstanding, number of unpaid bills, the oldest unpaid date, and a red "N days · terms T" badge when a contractor's oldest bill is past their credit terms. Biggest dues come first. The chosen party is kept in the URL (`?party=contractor:<id>`).
- **Party panel:** billed / paid / outstanding, a link to all their bills in the Inward Register, and the unpaid bills (oldest first, with status and age).
- **Settling (admin only):** tick bills (or select all) and see a running total. "Mark as settled" asks for the payment date (DD/MM/YYYY, not in the future), the reference (UTR, cheque or voucher) and optional notes, then calls `settle_bills`. It warns when some ticked bills are not yet approved.
- **Payment history:** each settlement shows the date, reference, amount, its inward numbers (links), notes and who recorded it. Bills settled directly on the bill form are listed too.
- **Undo settlement (admin, migration `…013`):** `undo_settlement(id)` returns the bills to Approved for Payment (the workflow trigger clears the paid date, reference and link). The settlement row stays, marked "Undone by … on …" (`settlements.reversed_at/by`).
- **Clerks** see everything read-only: no checkboxes, no settle or undo.
- **Tests:**
  - pgTAP: undo works, clerks are refused, undo twice is refused, history is kept.
  - Unit tests: `ledger.test.ts`.
  - Playwright (`ledger.spec.ts`): select → settle → outstanding drops → undo; validation; the clerk's read-only view.

### Phase 11 — Dashboard (`/`) ✅ (done 05/12/2026)
- **One database call:** `dashboard_summary(p_from, p_to)` (migration `…014`, security invoker, built on `search_bills`) returns every figure as JSON, so the dashboard and the register can never disagree.
- **Period picker** (kept in the URL as `?period=`): Today, Last 7 days, This month (default), Last month, This year, All time. India dates.
- **Headline cards:**
  - Bills inwarded in the period (₹ and count; opens the register for the period).
  - Waiting for Grow Smart match (inwarded bills, any date).
  - Unsettled contractor & driver dues (opens the Credit Ledger).
  - Attachment storage: stored size and the amount saved by compression.
- **Spending by bill type:** ranked horizontal bars in one colour, largest first, the amount at each bar's end, and a hover/focus tooltip with the bill count and share. More than 11 types fold into "Other". Each bar opens the register filtered to that type and period.
- **Bills by workflow stage:** a thin segmented bar (one blue ramp, light → dark, because the stages are ordered) above a list of count and ₹ per stage. Each row opens the register filtered to that stage. The footnote counts bills awaiting approval and approved-but-unpaid bills across all dates.
- **Site-wise expense summary:** a table of bills, total, not yet settled and last bill per site, with Main Office included and a total row.
- **No chart library.** Everything is plain HTML and CSS rendered on the server, so Recharts was removed. Cards stack on phones and the table scrolls sideways.
- **Tests:**
  - pgTAP: the totals equal the register, the breakdowns add up, the dues equal the ledger, an empty period shows 0, and a deactivated user sees an empty dashboard.
  - Unit tests: `dashboard-period.test.ts`.
  - Playwright (`dashboard.spec.ts`): the period switch, a known bill type's bar equals the filtered register, and the site total equals the headline figure.
- ~~"Pending Attendance Sheets" card~~: dropped with decision 11.

### Phase 12 — Hardening & handover ✅ (done 05/12/2026)
- **Whole flow, both roles, through the UI** (`journey.spec.ts`): the clerk inwards and matches, the admin approves and settles in the ledger, every step appears in the status history with the right person, and the clerk then sees the bill read-only.
- **Unused attachment files** (migration `…015`):
  - `unused_attachment_files()` is admin only and lists files older than a day that no bill uses: abandoned forms, or uploads whose record was never written.
  - Admins see a notice on the Dashboard; **Clean up** deletes the files through the Storage API, then their records.
  - The storage figure now counts only files in use.
  - Tested by `tests/integration/unused-attachments.test.ts` and `dashboard.spec.ts`.
- **Branded "Page not found"** inside the portal (deleted bill, old link) and for unknown addresses.
- **Security headers** on every response: no framing (`X-Frame-Options`, `frame-ancestors`), `nosniff`, a strict referrer policy, Permissions-Policy and HSTS. The `X-Powered-By` header is removed.
- **Migrations verified from scratch:** `supabase db diff` against a shadow database built only from `supabase/migrations/` is empty, so `db push` recreates exactly the tested schema. The seed loads cleanly.
- **Bucket:** private, 1 MB, JPEG/PNG/WebP/PDF. It is defined in migration `…006`, so the hosted project gets it from `db push`.
- **Vitest on Windows:** the config normalises the drive letter, because npm could start it as `c:` and load Vitest twice. Integration files run one at a time.
- **README:**
  - Local setup, tests, and production deployment (Supabase Mumbai + Vercel `bom1`).
  - Day-to-day admin tasks, backups, troubleshooting and security notes.
- **`npm audit`:** 6 moderate findings, all via `exceljs → archiver → glob` (glob's file-pattern option, which this app never uses with user input). The suggested `--force` fix would install an older exceljs, so it was not applied.
- **Still open, needs the owner's accounts:**
  - Creating the hosted Supabase project and the web hosting.
  - Signing in once on the hosted project to confirm that the username login works there.

### Target folder structure
```
app/
  (auth)/login/
  (portal)/layout.tsx          sidebar + header
  (portal)/page.tsx            dashboard
  (portal)/inward/             register, new, [id]
  (portal)/ledger/  masters/
components/
  ui/                          shadcn
  attachment-input.tsx  data-table.tsx  kpi-card.tsx  ...
lib/
  supabase/  compressFile.ts  uploadAttachment.ts  format.ts  export.ts  database.types.ts
supabase/
  migrations/  seed.sql  tests/
proxy.ts
```

---

## Decisions (all confirmed by the owner on 05/12/2026)

1. **Utility providers** (water board, electricity, milk vendor) are stored as **free-text `party_name`**, not as a sixth master table. A master can be added later if utility-wise reports are needed.
2. **Quick-add bill type from the inward form:** **clerks may add a new bill type**; admins can edit or deactivate it later.
3. **Partial payments** to contractors/drivers are **not supported**: a bill is either unsettled or fully settled.
4. **Who settles bills** in the Credit Ledger: **admin only**, matching "Approvals" being admin in PRD §4.
5. ~~Inward number reset~~ — **Decided (05/12/2026):** follows the regular calendar year, January–December. Numbering restarts at 0001 on 1 January (SC-INW-2026-0001, SC-INW-2027-0001). The year comes from `inward_at` in `Asia/Kolkata`.
6. **One attachment per bill**, as the PRD describes. A multi-page bill is uploaded as one photo or one PDF.
7. **Login with a username and password, no email** (05/12/2026). Admins create the accounts and reset passwords.
8. **Clerks maintain master data** (05/12/2026): the clerk adds all bills and the bill types, categories, sites, staff, contractors and drivers, and can edit or deactivate them (migration `0008_clerk_master_data`). Still admin-only: user logins, approving and settling bills.
9. **User management stays inside the database** (05/12/2026): admins add users and reset passwords in Master Data → Users through admin-checked database functions. The Supabase secret key is never given to the web app; `scripts/create-users.mjs` remains for creating the very first admin.
10. **No Site Tracker page** (05/12/2026): the owner does not need it. Per-site totals and the Grow Smart lookup come from the Inward Register filters (and the dashboard site table in Phase 11).
11. **Labour attendance is a simple bill** (05/12/2026): no Labor Attendance page or month tracker. The existing attendance type was renamed **Labour Attendance** and is an ordinary bill type (clerks can edit or deactivate it like any other).
12. **Default password 123456** (07/12/2026): the admin adds or resets a login without typing a password. It gets `123456` (migration `0016_default_password`). **Changing it is optional** and passwords only need 6+ characters of any kind (migration `0017_simple_passwords`, owner's decision 07/12/2026). Everyone can change their own password from the header. Admins keep full control: everything a clerk can do, plus approvals, payments, editing or deleting bills at any stage, back-dated entries and users.

## Branding

- Logo: `public/brand/sricomforts-logo.png` (1600×640, light-grey background, includes the tagline "calm. cool. comfortable…"). For the header, prepare a cropped version with the background removed. Keep the full logo on the login page.
- Palette sampled from the logo, used as Tailwind/shadcn theme tokens:

| Token | Approx. hex | Use |
|---|---|---|
| `brand-navy` | `#2E55A4` | Sidebar active item, headings |
| `brand-blue` (primary) | `#0A7DC2` | Primary buttons, links, focus rings |
| `brand-cyan` | `#3CC6E8` | Accents, chart highlight, compression badge |
| background | `#F6F7F7` | App background (matches the logo background) |

- Header text: "Sri Comforts Air Products & Services — Bill Inward Portal", next to the logo mark.
