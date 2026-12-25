# LoanFlow — Flexible-Cycle Loan Management System

A modern, responsive, mobile-friendly full-stack **Loan Management System** built with **React 19, TypeScript, Tailwind CSS v4, Express 5, and SQLite (`node:sqlite`)**.

## Key Features
- **Flexible Per-Loan Cycle & Rate**: Every loan can use its own repayment cycle and interest rate — **10 Weeks**, **1 Month (single payment)**, **4 Weeks**, **3 / 6 / 12 Months**, or **Custom** (`N` installments every `X` weeks, months, or days).
- **Transparent Interest Engine**: Supports **Flat Interest**, **Reducing Balance Amortization**, rate basis (`Per Full Cycle`, `Per Installment`, `Per Week`, `Per Month`, `Annual % p.a.`), and optional **Custom Installment Override** with penny-exact final reconciliation.
- **Multi-User Roles (Owner & Staff)**: Secure logins with `scrypt` password hashing, signed `HttpOnly` cookie sessions, login rate limiting, staff account creation, enable/disable access toggle, password reset, and activity audit logs showing who performed each action.
- **Borrowers & 3D Flip Profile Cards**: Add/edit/delete borrowers, upload profile photos, search & filter, and click any card to flip in 3D and inspect its live repayment calendar.
- **Interactive Repayment Calendar**: Color-coded indicators (**Green:** Paid, **Blue:** Due Soon, **Yellow:** Upcoming, **Red:** Overdue) adapting automatically to weekly, monthly, single-payment, or custom-day schedules.
- **Automated Reminders (`node-cron`)**: Hourly & startup checks for due-soon, due-today, and overdue installments with one-click **Mark as Paid**.
- **Payment History, CSV Reports & Backups**: Filterable ledger with **CSV download**, **printable reports**, **SQLite `.sqlite` snapshot backups**, and full **JSON export**.
- **Installable Mobile PWA**: Service worker (`sw.js`), Web App Manifest, iOS Safari meta tags, and an in-app **Install Mobile App** button.

## Default First-Launch Owner Credentials
- **Email**: `admin@loanflow.local`
- **Password**: `Admin@12345`

*(Change these immediately in **Settings → Your Account & Security**, or set `ADMIN_EMAIL` / `ADMIN_PASSWORD` in environment variables before first deploy.)*

## Local Setup & Commands
```bash
npm install
npm run install:all
npm test          # Unit tests for flexible-cycle calculator
npm run build     # Compile server & client
npm start         # Run production server on http://localhost:4000
npm run dev       # Development mode (API :4000 + Vite :5173)
```

## Deploy Online (One-Click Ready)
Includes `Dockerfile`, `railway.json`, and `render.yaml` pinned to **Node 24**.

- **Railway**: Push to GitHub → New Project → Deploy from GitHub (auto-detects `Dockerfile` & `railway.json`) → Attach a **Volume** at `/data` → Set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `APP_ORIGIN`.
- **Render**: Push to GitHub → New Blueprint Instance (auto-detects `render.yaml` with 1 GB persistent disk at `/data`) → Fill `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `APP_ORIGIN`.
- **Mobile Installation**: Open the deployed HTTPS URL on Android Chrome (**⋮ → Install app**) or iPhone Safari (**Share → Add to Home Screen**).
