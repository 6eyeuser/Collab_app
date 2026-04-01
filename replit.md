# CollabBuy - AI-Powered Collaborative Buying Platform

## Overview

A full-stack collaborative buying platform where users can create group orders (Blinkit, Zomato, Swiggy, etc.), share links, track contributions in real-time, and pay via Razorpay.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **Frontend**: React + Vite + Tailwind CSS
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Auth**: Clerk (via `@clerk/react`, `@clerk/express`)
- **Real-time**: Socket.io
- **Payments**: Razorpay
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Structure

```text
artifacts-monorepo/
├── artifacts/
│   ├── api-server/         # Express API server (auth, orders, contributions, payments, socket.io)
│   └── collab-buy/         # React + Vite frontend (all pages)
├── lib/
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Frontend Pages

- `/` — Public landing page (redirects to dashboard if signed in)
- `/sign-in`, `/sign-up` — Clerk auth pages
- `/dashboard` — Active orders + stats + activity feed
- `/orders/create` — Create group order form
- `/orders/:orderId` — Order detail with contributions, progress bar, real-time Socket.io, payment, AI recommendations
- `/orders/join/:shareCode` — Join an order via share link
- `/history` — Contribution history with totals

## Database Schema

- `users` — Clerk user mirror (id = clerkId)
- `orders` — Group orders (platform, title, min value, share code, status)
- `participants` — Order participation (composite PK: orderId + userId)
- `contributions` — Individual contributions (amount in paise, payment status)
- `activity` — Activity feed log

## API Routes

All routes under `/api/`:
- `GET/POST /orders` — List/create orders
- `GET/PATCH/DELETE /orders/:orderId` — Order CRUD
- `POST /orders/join/:shareCode` — Join via share link
- `GET/POST /orders/:orderId/contributions` — Contributions
- `DELETE /orders/:orderId/contributions/:id` — Remove contribution
- `POST /payments/create-order` — Create Razorpay order
- `POST /payments/verify` — Verify payment
- `GET /dashboard/summary` — Stats overview
- `GET /dashboard/activity` — Activity feed
- `GET /dashboard/contribution-history` — History with totals
- `GET /recommendations/:orderId` — AI item suggestions

## Environment Variables

Auto-provisioned:
- `DATABASE_URL` — PostgreSQL connection string
- `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY` — Clerk auth

Manual setup needed:
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` — Razorpay payment credentials (optional, graceful fallback in dev)

## Real-time Events (Socket.io)

- Path: `/ws/socket.io`
- Client emits `join:order` / `leave:order` with orderId
- Server emits: `contribution:added`, `contribution:removed`, `contribution:paid`, `order:updated`

## Notes

- All monetary amounts stored and transmitted in **paise** (1 INR = 100 paise)
- Share codes are 6-character alphanumeric strings
- Razorpay gracefully falls back in dev mode if credentials not set
- AI recommendations are rule-based (Phase 1) — platform-specific item catalog with smart sorting
