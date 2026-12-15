# BuildPro — construction billing & site accounts

Next.js 15 (App Router, server actions) + **MongoDB** + Tailwind. No SQLite, no native modules — `npm install` works on Windows without Visual Studio.

## Run
1. Requires Node 20, 22 or 24 and a MongoDB (Atlas or local).
2. `cp .env.example .env` and set `MONGODB_URI` (and optionally `MONGODB_DB`).
3. `npm install`, `npm run build`, `npm start` → open http://localhost:3000 and create the admin account.
4. Optional sample data on an empty database: `npm run seed:demo` (demo@buildpro.local / demo12345).

## Notes
- All data (including uploaded challans / GST bills) is stored in MongoDB; back up the database with `mongodump`.
- `AUTH_SECRET` is auto-generated into `.auth_secret` if not set.
- Health check: `/api/health`.
