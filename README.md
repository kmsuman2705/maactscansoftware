# MAA CT Scan Diagnostic Center — Billing & Referral Management

A clean, fast web app for MAA CT Scan Diagnostic Center billing and doctor referral tracking.

## Stack
- **Frontend:** React (Vite) + Tailwind CSS
- **Backend:** Node.js + Express
- **Database:** SQLite (local, file-based via `better-sqlite3`)

## Features
- **Billing Form:** Patient details, referring doctor (dropdown + add-new), multi-select scans with predefined prices, auto-calculated total/discount/paid/due, and payment status.
- **All Bills:** Searchable/filterable table, update/clear pending due amounts, edit/delete bills, and print a clean receipt.
- **Doctor-Wise Report:** Filter by doctor and date range, summary cards (patients, total, discount, due, collected), detailed referred-patient table, and CSV export (Print/Save as PDF supported via browser print).

## Project Structure
```
doctor-report/
  client/   # React + Vite frontend
  server/   # Express + SQLite API
```

## Setup

### 1. Install dependencies
```bash
npm run install:all
```

Or manually:
```bash
cd server && npm install
cd ../client && npm install
```

### 2. Start the backend (port 5000)
```bash
npm run dev:server
```

### 3. Start the frontend (port 5173)
In a separate terminal:
```bash
npm run dev:client
```

Then open http://localhost:5173

> The Vite dev server proxies `/api` requests to `http://localhost:5000`.

## Production build
```bash
npm run build:client
npm run start:server
```
(Serve the built client with any static host, or extend the server to serve `client/dist`.)

## Notes
- The SQLite database is created automatically at `server/data.db` on first run.
- Default scans and a few sample doctors are seeded on first run.
- Use the "Print / Save PDF" button on the report page and choose "Save as PDF" in the print dialog for a PDF export.
