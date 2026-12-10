# Meridian — Global Logistics Management Platform

Meridian is an enterprise, local-first Global Logistics Management System (GLMS) built with React, TypeScript, Vite, Tailwind CSS, IndexedDB (Dexie), Recharts, and MapLibre GL JS. It runs immediately out of the box with zero required cloud credentials or paid APIs, while maintaining clean repository and provider interfaces for Firebase Authentication, Cloud Firestore, Firebase Storage, and external carrier/telematics integrations.

---

## 1. Platform Overview

International freight forwarders, shipping operators, warehouse supervisors, and enterprise supply-chain teams rely on unified operational visibility across bookings, shipments, containers, facilities, compliance documents, and billing. Meridian models the complete end-to-end freight lifecycle in a single responsive workspace:

- **Immediate Local-First Execution**: Pre-seeded with realistic international maritime, air, rail, and road demo shipments persisted locally in IndexedDB (`DEMO MODE · Local IndexedDB`).
- **Cloud-Ready Clean Architecture**: All data access flows through typed repository/service interfaces (`ShipmentRepository`, `DocumentStorage`, `InvoiceRepository`, `TrackingProvider`, `RoutingProvider`), enabling swap-in cloud adapters without modifying UI components.
- **Strict Operational Integrity**: Enforces shipment status transitions, container weight/volume limits, warehouse non-negative stock rules, integer minor-unit currency accounting, and role-based access control.

---

## 2. Implemented Functional Areas

1. **Executive Operations Dashboard (`/`)**: Live KPI cards, interactive Recharts volume-by-mode and status breakdown charts, live operational exception alerts, and recent shipments.
2. **Shipments Management (`/shipments`, `/shipments/:id`)**: Paginated directory, multi-criteria filtering, full CRUD drawer/modal, status lifecycle transition workflow, bulk CSV import with Zod validation, and CSV export.
3. **Internal Tracking & Public Portal (`/tracking`, `/track`, `/track/:trackingNumber`)**: Internal timeline view plus an unauthenticated public tracking portal that strips internal notes, financial values, customer PII, and confidential documents.
4. **Global Routes & Network Map (`/routes`)**: Interactive MapLibre GL JS / offline GeoJSON vector canvas plotting global hubs, ocean/air/rail corridors, and active shipment routes.
5. **Freight Quotations & Bookings (`/freight`)**: Instant sample freight rate calculation (clearly labeled as sample tariff rates), quotation workflow, and one-click conversion of confirmed bookings into active shipments.
6. **Cargo Registry (`/cargo`)**: Classification, packaging type, hazard classification, weight/volume tracking, and assignment to shipments/containers/warehouses.
7. **Containers Management (`/containers`)**: ISO 6346 container registry (`20' DC`, `40' DC`, `40' HC`, `40' RF`, etc.) with live load factor bars and strict overload blocking.
8. **Final-Mile Deliveries (`/deliveries`)**: Driver/vehicle dispatch scheduling, POD acknowledgment recording, and automatic synchronization to parent shipment `delivered` status.
9. **Warehouses & Inventory Movements (`/warehouses`)**: Global hub capacity monitoring, storage zone configuration, and auditable receive/dispatch stock ledger preventing negative stock.
10. **Fleet & Compliance (`/fleet`)**: Vehicle registry, insurance/permit expiry tracking, driver directory with RBAC-masked personal phone/emergency contact info.
11. **Carriers (`/carriers`)**: Carrier onboarding, supported transport modes, service corridors, and contract validity tracking.
12. **Customer Directory & Detail (`/customers`, `/customers/:id`)**: Shipper/consignee accounts, referential integrity delete guard (prevents deleting accounts linked to shipments or invoices), and linked history.
13. **Logistics Document Vault (`/documents`)**: Local IndexedDB binary blob upload/download with extension/MIME allowlisting, filename sanitization, 10 MB size limit, and confidentiality flags.
14. **Invoices & Payments (`/invoices`, `/invoices/:id`)**: Multi-currency billing stored in integer minor units, line-item builder, basis-point tax calculation, payment recording, and print-ready invoice layout.
15. **Operational Reports (`/reports`)**: 10 report views (Shipments, Active Transit, On-Time Delivery, Delays, Warehouse Utilization, Fleet Utilization, Carrier Volume, Customer Activity, Revenue & Outstanding, Document Compliance) with CSV export and print view.
16. **Notifications Center (`/notifications`)**: Category/unread filtering, threshold alerts, and mark-read controls.
17. **Users & RBAC Matrix (`/users`)**: 10 granular enterprise logistics roles, interactive 34-permission matrix, user provisioning, and instant session role switcher.
18. **Append-Only Audit Logs (`/audit`)**: Immutable operational event history with domain filtering and CSV export.
19. **Settings & Integration Diagnostics (`/settings`)**: Organization defaults, metric/imperial units, timezone, theme (`light`/`dark`), integration status transparency, and Reset Demo Database action.

---

## 3. Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend Framework | React 19 + TypeScript (Strict Mode) |
| Build Tooling | Vite 8 |
| Styling & Theme | Tailwind CSS v4 (`@tailwindcss/vite`) + CSS Design Tokens (`src/styles/tokens.css`) |
| State Management | Zustand (`src/stores/appStore.ts`) |
| Local Persistence | Dexie (IndexedDB wrapper) with binary Blob storage |
| Validation | Zod schemas + deterministic domain business rules |
| Charts & Maps | Recharts (lazy-loaded) + MapLibre GL JS (with offline GeoJSON/SVG vector fallback) |
| Routing | React Router v7 |
| Testing | Vitest + Testing Library + jsdom |

---

## 4. Architecture & Folder Structure

```text
src/
├── components/         # Shared UI primitives (DataTable, Modal, StatusTag, AppShell, GlobalSearch)
├── config/             # Environment config, logistics reference tables, 10-role RBAC matrix
├── data/seed/          # Realistic baseline international freight dataset
├── features/           # Domain-sliced feature modules (shipments, tracking, routes, finance, etc.)
├── infrastructure/
│   ├── local/          # Dexie schema, seed initializer, and local repository implementations
│   ├── firebase/       # Firebase config & Auth adapter blueprints for Cloud mode
│   └── serviceContainer.ts
├── services/
│   ├── interfaces.ts   # Clean repository & provider contracts
│   └── validation/     # Zod schemas & business rules (capacity, transitions, stock, money)
├── stores/             # Global Zustand session, theme, online status, toast & refresh state
├── styles/             # Semantic typography & color tokens
├── types/              # Domain TypeScript interfaces
└── utils/              # Minor-unit money math, formula-safe CSV export, formatting, ref generators
tests/
└── unit/               # Automated Vitest suite for core business rules & accounting
```

---

## 5. Local Setup (Windows, macOS, Linux & VS Code)

### Prerequisites
- **Node.js** `v20.x` LTS or newer
- **npm** `v10.x` or newer
- **VS Code** (recommended extensions: *ESLint*, *Tailwind CSS IntelliSense*, *TypeScript Next*)

### Quick Start Commands

```bash
# 1. Install dependencies
npm install

# 2. Optional: copy environment template (not required for local demo mode)
cp .env.example .env

# 3. Start local development server on http://localhost:3000
npm run dev
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

---

## 6. Environment Variables

All client-side variables use the `VITE_` prefix and are optional in local-first demo mode.

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_APP_MODE` | `local` | Operating mode (`local` for IndexedDB demo, `firebase` when cloud config is supplied). |
| `VITE_MAP_STYLE_URL` | `""` | Optional MapLibre style JSON URL for custom vector tiles. Uses offline-safe GeoJSON layer when blank. |
| `VITE_FIREBASE_API_KEY` | `""` | Optional Firebase Web API key (public browser config). |
| `VITE_FIREBASE_AUTH_DOMAIN` | `""` | Optional Firebase Auth domain. |
| `VITE_FIREBASE_PROJECT_ID` | `""` | Optional Firebase project ID. |
| `VITE_FIREBASE_STORAGE_BUCKET` | `""` | Optional Firebase Storage bucket. |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `""` | Optional Firebase Messaging sender ID. |
| `VITE_FIREBASE_APP_ID` | `""` | Optional Firebase Web App ID. |

---

## 7. Local Demo Mode & Sample Data Behavior

- Meridian runs in **`DEMO MODE · Local IndexedDB`** whenever Firebase variables are absent or `VITE_APP_MODE=local`.
- **Honest Telemetry Labeling**: Stored tracking milestones, sample freight tariffs, and demonstration corridors are clearly badged (`Sample Tariff`, `Stored Event`, `DEMO MODE · Local IndexedDB`). Live vessel AIS, airline telemetry, and real-time GPS vehicle positions require connecting external carrier APIs.
- **Resetting Data**: Visit **Settings → Reset Demo Database** to wipe IndexedDB and re-seed the pristine international dataset at any time.

---

## 8. Connecting Firebase Auth, Firestore & Storage

Repository security rules blueprints are included in the repository root:
- `firestore.rules` — Enforces authenticated RBAC access, customer data scoping, append-only audit logs, and public read boundaries.
- `storage.rules` — Enforces authenticated document access, extension/size limits (10 MB), and role-scoped uploads.
- `firestore.indexes.json` — Composite indexes for shipment, invoice, and audit log queries.

To connect a Firebase project:
1. Enable Email/Password authentication in Firebase Console.
2. Deploy rules with Firebase CLI:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
3. Populate `VITE_FIREBASE_*` values in `.env` and set `VITE_APP_MODE=firebase`.

---

## 9. Verification, Testing & Production Build

```bash
# Run TypeScript typechecking
npm run typecheck

# Run unit tests
npm test

# Build optimized production bundle (dist/)
npm run build

# Preview production bundle locally
npm run preview
```

---

## 10. Deployment (Vercel, Netlify & GitHub)

Configuration files are included out of the box:
- **Vercel (`vercel.json`)**: Configures SPA rewrites (`/* -> /index.html`), strict security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`), and asset caching.
- **Netlify (`netlify.toml`)**: Configures `npm run build` output (`dist/`), SPA fallback redirects, and security headers.

### Deploying to GitHub + Vercel / Netlify
1. Initialize Git and push to GitHub (`.gitignore` excludes `node_modules/`, `dist/`, and `.env*`).
2. Import the repository in Vercel or Netlify with build command `npm run build` and output directory `dist`.
3. Optionally configure `VITE_*` environment variables in your host dashboard.

---

## 11. Security & Data Safeguards

- **Minor-Unit Currency Arithmetic**: All monetary calculations run on integer minor units (e.g., cents) to eliminate IEEE-754 floating-point rounding bugs.
- **Document Upload Hardening**: Rejects blocked file extensions/MIME types, sanitizes filenames against path traversal, and caps files at 10 MB.
- **CSV Formula Injection Protection**: Prefixes dangerous leading characters (`=`, `+`, `-`, `@`) on CSV export.
- **Public Tracking Isolation**: `/track` omits internal operational notes, customer email/phone, invoice balances, and confidential files.
- **Role-Based Masking**: Driver private telephone numbers and emergency contacts are masked unless the active role holds `fleet:view_driver_pii`.

---

## 12. License

Licensed under the [MIT License](LICENSE).
