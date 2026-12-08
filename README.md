# Sri Comforts — Bill Inward Portal

The office's register of every physical bill that comes in: bill inward,
Grow Smart matching, approval, payment to contractors and drivers, and a
dashboard for management.

- **Screens:** Dashboard · Inward Register (filters, Excel/CSV export) ·
  New Bill Inward / Edit Bill · Credit Ledger · Master Data (bill types,
  sites, staff, contractors, drivers, user logins).
- **Roles:**
  - **Inward clerks** enter bills, mark them matched in Grow Smart and
    maintain master data.
  - **Admins** can also approve, settle, undo payments, delete approved
    bills and manage logins.
- **Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS + shadcn/ui ·
  Supabase (Postgres, Auth, Storage).
- **Business rules** live in the database: workflow, inward numbers,
  Grow Smart duplicates and row-level security. The screens cannot bypass them.
- **Design and decisions:** [PLAN.md](PLAN.md). **Original requirements:**
  [PRD.md](PRD.md).

---

## 1. Run it on this PC (local development)

**Two ways.** (a) *Without Docker:* point `.env.local` at the online **test**
Supabase project `whiubuhyxqzlwavxbfgb` (demo data, test logins `admin` /
`clerk`). Just run `npm install` and `npm run dev`. Never point it at the
live project. (b) *With Docker:* a private Supabase on this PC, set up as
below. The database, integration and browser tests need (b): copy
`.env.docker.local` over `.env.local`, start Docker Desktop and run
`npm run db:start`.

Needs **Node.js 22+**, **Docker Desktop** (running) and Git.

```powershell
npm install                 # also copies the image-compression worker into public/vendor
npm run db:start            # starts the local Supabase stack in Docker (first run downloads images)
npx supabase status         # shows the local API URL and keys
```

Create `.env.local` from [.env.example](.env.example). Use the **API URL**
and the **publishable key** printed by `supabase status`:

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Create the local logins. This uses the local **secret** key from
`supabase status`, and only as shell variables:

```powershell
$env:SUPABASE_URL="http://127.0.0.1:54321"
$env:SUPABASE_SECRET_KEY="<local secret key>"
$env:PORTAL_USER_PASSWORD="LocalDev2026pass"      # local test password only
node scripts/create-users.mjs admin admin "Local Admin"
node scripts/create-users.mjs clerk clerk "Local Clerk"
Remove-Item Env:SUPABASE_SECRET_KEY, Env:PORTAL_USER_PASSWORD
```

Then start the app and open <http://localhost:3000>:

```powershell
npm run dev
```

`npm run db:reset` rebuilds the local database from
`supabase/migrations/` plus the demo data in `supabase/seed.sql`. It also
deletes the local logins, so run the two `create-users` commands again.

### Tests

| Command | What it checks | Needs |
|---|---|---|
| `npm test` | Unit tests: formats, form rules, periods, ledger helpers | nothing |
| `npm run db:test` | Database tests (pgTAP): security per role, workflow, numbering, search, settlements, dashboard figures | local Supabase |
| `npm run test:db` | Integration: attachment upload and clean-up against local Storage | local Supabase + logins |
| `npm run test:e2e` | Browser tests (Playwright) of every screen, both roles, and the whole bill journey | local Supabase + logins + `npm run dev` running |
| `npm run typecheck` · `npm run lint` · `npm run build` | No TypeScript, lint or build errors | — |

The browser tests reuse the dev server on port 3000. Only one `next dev`
can run per folder. The tests tag their data (`E2E`, `E2R`, `E2L`, `E2D`,
`E2J`) and delete it afterwards.

---

## 2. Put it online (production)

The office uses it from any PC through a web address.

**What you need:**
- A **Supabase** project for the database, logins and files.
- A host for the **Next.js** app, e.g. Vercel.
- Both in or near **Mumbai** (Supabase region *South Asia (Mumbai)*,
  `ap-south-1`; Vercel region `bom1`) so pages load quickly.

### 2.1 Supabase project
1. **Create the project.** At supabase.com, create a new project, choose
   region **Mumbai**, and keep the database password safe.
2. **Set up Authentication** (Dashboard → Authentication):
   - **Sign-ups:** turn *Allow new users to sign up* **off**. Logins are
     created by admins only.
   - **Email confirmations:** turn *Confirm email* **off**. Usernames are
     stored as `<username>@users.sricomforts.internal`, and no mail is ever
     sent.
   - **Minimum password length:** 10.
   - **Site URL:** the portal's web address (set it after step 2.2).
3. **Create the tables, rules and file bucket** from this folder. This
   applies everything in `supabase/migrations/`. Do **not** run `seed.sql`
   in production: that is demo data.
   ```powershell
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```
4. **Check the bucket.** Storage should show the private bucket
   `bill-attachments` with a **1 MB** limit and the types JPEG, PNG, WebP and
   PDF.
5. **Create the first admin** on a trusted PC. The secret key comes from
   Dashboard → Project Settings → API Keys. Never put it in `.env.local` or
   on the hosting site.
   ```powershell
   $env:SUPABASE_URL="https://<project-ref>.supabase.co"
   $env:SUPABASE_SECRET_KEY="<secret key>"
   node scripts/create-users.mjs admin <username> "<Full Name>"
   Remove-Item Env:SUPABASE_SECRET_KEY
   ```
   The script prints a generated password once. After that, the admin
   creates every other login in **Master Data → Users** (see section 3).
6. **Sign in once** as that admin to confirm that the username login works
   on the hosted project.

### 2.2 The web app (Vercel example)
1. **Import the GitHub repository** into Vercel. The framework is detected
   as Next.js.
2. **Environment variables** (Production): only these two, taken from
   Supabase → Project Settings → API Keys.
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://<project-ref>.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = the **publishable** key
3. **Function region:** already set to **Mumbai (bom1)** by
   [vercel.json](vercel.json), next to the Supabase database.
4. **Deploy.** Then put the address Vercel gives you (or your own domain)
   into the Supabase **Site URL**.

Vercel's free *Hobby* plan is meant for non-commercial use; a business
portal belongs on a paid plan or another Node.js host. Any host that runs
`npm run build` and `npm start` with the two variables above works.

### 2.3 Later updates
- **Code changes:** push to GitHub and the host redeploys.
- **Database changes:** add a new file to `supabase/migrations/`, test it
  locally (`npm run db:reset`, `npm run db:test`), then run
  `npx supabase db push`.
- Never edit an old migration that is already live.

---

## 3. Running the portal day to day

- **Users:** in **Master Data → Users**, admins add logins, reset passwords,
  change roles and deactivate people. A deactivated user is signed out
  everywhere at once.
- **Default password `123456`:** every new login, and every login an admin
  resets, gets the password `123456`. Users can keep it or change it
  themselves; nobody is forced. The Users list marks logins still on it as
  *Default password*. A chosen password needs at least 6 characters, any
  characters (no capital/digit rules).
  The default is set in `public.portal_default_password()` (migration 0016)
  and shown by `DEFAULT_PASSWORD` in `lib/masters/schemas.ts`.
- **Change password:** anyone can change their own password with the
  **Change password** button in the header. Their other PCs are signed out.
- **Forgotten password:** the admin resets it to `123456`. There is no email reset.
- **What an admin can do:** everything an inward clerk can, plus:
  - approve bills and record or undo payments;
  - edit or delete a bill at any stage (a settled bill is deleted by first
    undoing its payment in the Credit Ledger);
  - enter bills older than 31 days;
  - manage users;
  - clean up unused files.
  - Only the audit history (who changed what, when) cannot be edited by anyone.
- **Unused attachment files:** an attached photo becomes unused when a form
  is abandoned before saving. Admins see a notice on the Dashboard, and
  **Clean up** deletes files older than a day that no bill uses.
- **Storage:** photos are compressed in the browser to about 250 KB before
  upload (`lib/compressFile.ts`); the bucket refuses anything over 1 MB.
  The Dashboard shows the space used and saved.
- **Payment entered by mistake:** in the Credit Ledger, an admin can
  **Undo** the settlement. The bills reopen and the record stays in the
  history, marked as undone.
- **Backups:** Supabase's free plan has no automatic backups; paid plans
  back up daily. On the free plan, export the register to Excel regularly
  and/or run `npx supabase db dump` from a trusted PC. Free projects are
  also paused after a week without use.

## 4. Troubleshooting

| Problem | Cause / fix |
|---|---|
| "This site can't be reached / connection failed" at localhost:3000 | The app isn't running: `npm run dev`. |
| The app starts but every page errors | Docker or the local database is stopped: start Docker Desktop, then `npm run db:start`. |
| "Invalid username or password" for everyone locally | `npm run db:reset` deleted the logins: run the `create-users` commands again. |
| Next.js says another dev server is already running | Only one dev server per folder: stop the other one (or use it). |
| Photo upload refused | Over 1 MB after compression, or not JPEG/PNG/WebP/PDF. |

## 5. Security notes
- **Row-level security:** every table has it, and the rules apply to
  whoever is signed in. Clerks cannot approve, settle, delete approved bills
  or manage users, even by calling the API directly. `npm run db:test`
  checks this.
- **Sign-ups:** keep *Allow new users to sign up* off. Even if it is on, a
  self-registered account starts **inactive** and sees nothing (migration
  0018); it appears in Master Data → Users, where it can be left inactive.
- **Keys:** the web app only has the **publishable** key. The **secret** key
  is used only by `scripts/create-users.mjs`, from shell variables, on a
  trusted PC.
- **Never commit `.env.local`** (it is in `.gitignore`).
- **Browser headers:** the portal refuses to be embedded in other sites
  (`X-Frame-Options`, `frame-ancestors`) and sends `nosniff`, a strict
  referrer policy and HSTS (`next.config.ts`).
