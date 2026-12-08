# FactoryFlow AI

**Smart Maintenance Response & Downtime Intelligence** — A full-stack industrial maintenance, inventory, analytics, and role-secured plant operations platform.

---

## Key Capabilities

### Phase 1 & 2 — Core Operations
- **Factory Dashboard**: Live operational KPIs (total/running machines, open breakdowns, pending work orders, cumulative downtime, low-stock alerts), 2x2 charts grid, recent breakdowns, and event stream.
- **Machine Management**: Add, edit, delete, search, and filter floor equipment by operational status (`Running`, `Idle`, `Maintenance`, `Breakdown`) and category.
- **Breakdown Reports**: Create fault reports with severity & failure categories, inspect timestamped resolution audit trails, and automatically queue repair work orders.
- **Work Orders**: Track `WO-####` maintenance tasks across `Pending`, `In Progress`, and `Completed` states with scheduled dates, labor estimates, technician assignments, and linked parts usage.
- **Technician Management**: Manage technician profiles, skills, shifts, availability, and dispatch workload.

### Phase 3 — Inventory & Analytics
- **Spare Parts Inventory & Stock Management**: Manage SKUs (`SP-####`), suppliers, pricing, minimum stock thresholds, incoming stock receipts, maintenance stock issuance (linked to work orders), and low-stock alerts with over-issue protection.
- **Factory Analytics & Reports**: Interactive downtime, failure mode, technician performance, and spare parts consumption charts plus 8 date-filtered operational reports with **CSV** and **PDF** export.

### Phase 4 — Security, Database & Deployment
- **User Authentication & Session Management**:
  - First-run **Primary Admin Setup** (defaults to Plant Leader **Shravani Jadhav** — zero hardcoded default credentials).
  - Role-scoped self-registration (`Factory Manager`, `Technician`, `Inventory Manager`), login, password change, and logout.
  - Password reset via user-defined recovery phrase or single-use 15-minute Admin-issued reset codes.
  - Per-record salted `scrypt` password/recovery hashing with constant-time verification and HMAC-SHA256 Bearer session tokens stored strictly in memory on the client.
- **Persistent SQLite Relational Database (`node:sqlite`)**:
  - 17 normalized tables with `PRAGMA foreign_keys = ON`, WAL journaling, and atomic transactions (`machines`, `breakdowns`, `breakdown_history`, `work_orders`, `work_order_parts`, `technicians`, `inventory`, `stock_transactions`, `users`, `sessions`, `password_resets`, `audit_logs`, `backups`, `settings`, `monthly_downtime`, `category_counts`, `activities`).
  - **Backup & Recovery**: Create named point-in-time JSON snapshots, export backups, restore from snapshots or uploaded JSON files (schema-validated with automatic pre-restore safety snapshots).
- **Role-Based Access Control (RBAC)**:
  - **System Admin (`ADMIN`)**: Full access across all factory modules, user/role management, password reset codes, audit logs, database backups/recovery, and facility settings.
  - **Factory Manager (`FACTORY_MANAGER`)**: Manage machines, view/manage breakdowns, manage work orders & technicians, view analytics and factory reports.
  - **Technician (`TECHNICIAN`)**: View machine fleet (read-only), report/update breakdowns, update maintenance progress and issue parts on assigned work orders.
  - **Inventory Manager (`INVENTORY_MANAGER`)**: Manage spare parts catalog, receive/issue stock, track stock ledger transactions, and export inventory & low-stock reports.

---

## Local Setup & Development

### Prerequisites
- **Node.js v22+** (uses built-in `node:sqlite` and native TypeScript execution).

### Environment Configuration
Copy `.env.example` to `.env` if custom values are needed:
```bash
cp .env.example .env
```
Variables:
- `PORT=3000` — Server port (must stay `3000` for preview).
- `FACTORYFLOW_DB_PATH=data/factoryflow.db` — SQLite file location.
- `SESSION_SECRET` — Optional HMAC secret for session token hashing (auto-generated securely per process if omitted).
- `ADMIN_BOOTSTRAP_PASSCODE` — Optional passcode required for first-run administrator initialization.

### Install & Run (Development)
```bash
npm install
npm run dev
```
This starts the Express server (`server.ts`) on `http://localhost:3000` with Vite middleware mounted for hot frontend serving and `/api/*` endpoints backed by SQLite.

### Typecheck & Lint
```bash
npm run lint
```

### Production Build & Deployment
```bash
npm run build
NODE_ENV=production npm start
```
`npm run build` compiles the React application into `dist/`, and `npm start` launches `node server.ts` to serve both the `/api/*` backend and static production assets on port `3000`.
