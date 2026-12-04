# Project: Bill Inwarding & Expense Tracking Portal
**Company:** Sri Comforts Air Products and Services (AC Sales, Installation & Service Company)

## 1. Business Context & Problem Statement
Our office has a dedicated Bill Inwarding desk that receives all physical and digital bills/receipts from office operations, site engineers, contractors, delivery drivers, and site labor teams.

We currently use an SAP-based software called **Grow Smart** where employees raise expense claims and receive a **Unique Number (Tracking ID)**. However, Grow Smart has **no bill inwarding module**. As a result, we cannot easily track:
1. Whether physical bills for a specific site or Grow Smart Unique Number have actually reached the office.
2. The exact count and total amount (₹) of bills by category, site, vendor, or person.
3. Pending credit settlements for contractors (goods supplied on credit) and delivery drivers.
4. Whether month-end labor/helper attendance sheets have been submitted by Project Engineers for every active site.

Build a clean, fast, production-ready internal web application to manage the entire bill inwarding, verification, and tracking lifecycle.

---

## 2. Tech Stack & UI Requirements
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, and shadcn/ui.
- **Backend & Storage:** Supabase (PostgreSQL + Auth + Storage for compressed bill photos/PDFs).
- **Client-Side Compression:** `browser-image-compression` (runs in a Web Worker in the browser before upload to save storage and bandwidth).
- **Currency & Locale:** Indian Rupees (`₹`, `en-IN` number formatting like `₹1,25,400.00`), DD/MM/YYYY date format.
- **Design:** Desktop-first layout optimized for fast keyboard/form data entry by the office inwarding clerk, with a mobile-responsive dashboard so management/CEO can check totals and pending bills anytime.
- **Branding:** Header branded as **"Sri Comforts Air Products & Services — Bill Inward Portal"**.

---

## 3. Core Modules & Features

### A. Dynamic Master Data Management (Settings / Admin Panel)
The admin must be able to **Add, Edit, Search, and Deactivate** all master records without touching code:
1. **Bill Types / Categories (Customizable):**
   - Pre-populate with default groups and types, plus a **"+ Add New Bill Type"** button:
     - *Office Bills:* Water Bill, Power/Electricity Bill, Milk Bill, Stationery Bill, Courier Bill.
     - *Site Engineer Bills:* Petrol/Fuel Bill, Site Material Purchase, Site Misc. Expenses.
     - *Vendor & Logistics Bills:* Contractor Credit Bill (goods taken on credit), Driver Delivery Bill.
     - *Labor / Manpower:* Monthly Helper/Labor Attendance Sheet.
   - Each bill type should have toggles for: `Requires Site Selection?` (Yes/No) and `Requires Grow Smart Unique No.?` (Optional/Mandatory).
2. **Sites / Projects Master:** Site Name, Client Name, Location, Assigned Project Engineer, Status (`Active`, `Completed`).
3. **Engineers & Staff Master:** Name, Role (`Site Engineer`, `Project Engineer`, `Office Staff`), Phone Number, Employee ID.
4. **Contractors / Vendors Master:** Contractor/Company Name, Contact Person, Phone, GSTIN (optional), Credit Terms (e.g., Net 30 Days).
5. **Drivers Master:** Driver Name, Phone, Vehicle Number, Rate/Settlement Type.

### B. Bill Inwarding Entry Form (Daily Clerk Screen)
A fast, single-screen form to log every incoming bill or receipt:
- **Auto-generated Inward ID:** e.g., `SC-INW-2026-0001`.
- **Inward Date & Time:** Defaults to today/now.
- **Bill Category & Type:** Dropdown from Master Data (supports quick-add).
- **Applicable To:** Toggle between `Main Office` or `Specific Site/Project` (dropdown of active sites).
- **Submitted By / Party:** Dynamic dropdown based on Bill Type (Site Engineer, Contractor, Driver, or Utility Provider).
- **Grow Smart Unique Number:** Text input field with duplicate-check warning (so the same Grow Smart ID isn't accidentally double-inwarded unless explicitly marked as a multi-bill split).
- **Bill / Receipt Details:** Physical Bill/Invoice Number, Bill Date, Bill Amount (`₹`), Payment/Settlement Mode (`Credit - Pay Later`, `Engineer Reimbursement`, `Office Cash/UPI`, `Monthly Settlement`).
- **Bill Attachment (Auto-Compressed):** Upload JPG, PNG, WebP, or PDF. All images are automatically compressed from MB to KB before uploading (see Section 3.G).
- **Remarks / Notes:** Short text field for discrepancies (e.g., "Missing GST number", "Original receipt awaited").
- **Workflow Status:**
  1. `Inwarded` (Received at office desk)
  2. `Matched in Grow Smart` (Verified against SAP Grow Smart Unique Number)
  3. `Approved for Payment`
  4. `Settled / Paid` (with Settlement Date & Payment Reference)

### C. Site-Wise Bill Completeness & Grow Smart Tracker
A dedicated view where management or the inwarding clerk can select any **Site/Project** and immediately see:
- Total number of bills received and total ₹ amount for that site.
- Breakdown by bill type (Petrol, Site Purchases, Contractor Bills, Driver Bills, Labor Attendance).
- **Grow Smart Lookup Bar:** Search by any Grow Smart Unique Number to instantly verify: *"Has the physical bill arrived? When was it inwarded? What is the amount and current status?"*

### D. Monthly Labor / Helper Attendance Sheet Tracker
A specialized monthly matrix/checklist (e.g., `December 2026`):
- Lists every **Active Site** and its **Assigned Project Engineer**.
- Tracks whether the monthly physical **Labor/Helper Attendance Sheet** has been inwarded (`Pending` vs. `Received`).
- Captures: Month/Year, Number of Helpers, Total Man-Days, Calculated/Billed Amount (`₹`), Uploaded Attendance Sheet Scan (auto-compressed), and Settlement Status.

### E. Contractor & Driver Credit Settlement Ledger
A payables view specifically for **Contractors (goods on credit)** and **Drivers (delivery bills)**:
- Shows each Contractor/Driver, total inwarded bill count, total billed amount (`₹`), total paid (`₹`), and **Outstanding Balance (`₹`)**.
- Ability to select one or multiple unpaid bills for a contractor/driver and mark them as **Settled** with payment date and reference number.

### F. Real-Time Tracking Dashboard & Reports
- **Top KPI Summary Cards:**
  - Total Bills Inwarded (Count & ₹ Amount for selected period)
  - Pending Grow Smart Verification (Count & ₹)
  - Unsettled Contractor & Driver Dues (₹)
  - Pending Month-End Attendance Sheets (Count of sites)
  - **Storage Usage Indicator:** Total MB used in bill attachments and estimated storage saved via compression.
- **Interactive Charts & Breakdowns:**
  - Spending by Bill Type (Bar/Donut chart)
  - Site-Wise Expense Summary (Table with Bill Count & Total ₹)
- **Universal Filterable Register:** Filter all inwarded bills by Date Range, Site, Bill Type, Party (Engineer/Contractor/Driver), Status, or Grow Smart Unique Number.
- **One-Click Export:** Export any filtered view or monthly summary to **Excel (.xlsx) / CSV** so it can be cross-checked with SAP Grow Smart or shared with the CEO.

### G. Built-In Photo & File Compression Engine (Storage Saver)
Every file upload across the app (Bill Inwarding Form & Monthly Attendance Sheet Tracker) must pass through a reusable internal compression utility (`lib/compressFile.ts`) **before** uploading to Supabase Storage:
- **Automatic Image Compression (MB → KB):**
  - Use `browser-image-compression` with `useWebWorker: true` so the UI never freezes.
  - Target settings optimized for **readable receipt text**:
    - `maxSizeMB: 0.25` (targets ≤ 250 KB per bill photo)
    - `maxWidthOrHeight: 1600` (keeps invoice numbers, dates, and GSTIN legible)
    - Convert to JPEG (`fileType: "image/jpeg"`) with `initialQuality: 0.75` for universal compatibility.
- **Live Compression Feedback Badge:**
  - Immediately show the clerk a clean status pill after selecting a photo, e.g.: `Compressed: 4.2 MB → 185 KB (95% saved)` along with a thumbnail preview and a **Click to Zoom** modal to verify text readability before saving.
- **PDF Handling & Guardrails:**
  - Allow PDF uploads up to **1 MB**; if a PDF exceeds 1 MB, show a clear inline warning asking the user to upload a lighter PDF or take a photo (which will auto-compress to KB).
- **Server/Bucket Enforcement:**
  - Configure the Supabase Storage bucket (`bill-attachments`) with a hard file-size cap (e.g., `1 MB` max) and allowed MIME types (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`) so uncompressed multi-MB files can never slip through.
- **Database Metadata:**
  - Store `original_size_kb` and `compressed_size_kb` on each attachment record so the Dashboard can display total storage saved.

---

## 4. User Roles & Security
- **Admin / Management:** Full access to Dashboard, Reports, Master Data, Approvals, and Settings.
- **Inward Clerk:** Can create/edit inward entries, upload scans, update Grow Smart match status, and view trackers (cannot delete settled records).

---

## 5. Seed Data for Testing
Pre-populate the database with realistic sample records for **Sri Comforts Air Products and Services**:
- 3 Active AC Installation/Service Sites (e.g., *Gachibowli Tech Park HVAC*, *Jubilee Hills Commercial Tower*, *Secunderabad Hospital Chiller Site*).
- 4 Site/Project Engineers, 3 Contractors (copper pipes, ducting, refrigerant gas), and 2 Delivery Drivers.
- 15–20 sample inwarded bills spanning Office Water/Power/Milk/Stationery/Courier, Site Petrol/Purchases with Grow Smart Unique Numbers (e.g., `GS-2026-8841`), Contractor credit bills, Driver bills, and 2 Monthly Attendance Sheets (1 received, 1 pending).

## 6. Build Instructions
1. First, outline the database schema (tables, relationships, and Supabase Storage bucket rules).
2. Build the complete working application with clean navigation (Sidebar: Dashboard, Inward Register, + New Bill Inward, Site Tracker, Labor Attendance, Credit Ledger, Master Data).
3. Ensure every form has proper validation, toast notifications on save, and zero dead/placeholder buttons.