# EdvoNest School ERP

Stack: **React (JSX) + Vite + Tailwind CSS + Framer Motion + Axios** · **Node.js + Express.js + mysql2 (native SQL)** · **XAMPP MySQL (`schoolerp`)**.
JavaScript only, native SQL, XAMPP MySQL only.

## Run

1. Start MySQL in XAMPP.
2. `npm run db:schema` (creates the `schoolerp` schema; or import `database/schema.sql` in phpMyAdmin).
3. Copy `.env.example` to `backend/.env`.
4. `npm run install:all`, then `npm install` (root, for `concurrently`).
5. `npm run dev` → API on http://localhost:5000, UI on http://localhost:5173.

Demo logins (password `password123`): `admin@`, `principal@`, `accountant@`, `teacher.math@`, `parent1@`, `student1@` + `edvonest.com`.

## Layout

- `database/schema.sql` — 56 InnoDB tables, integer AUTO_INCREMENT PKs, 190 FKs, no name-based relations.
- `database/migrate_from_legacy.js` — re-runnable migration from the old `schoolerpedvonest` (CUID → INT id remap, orphan checks).
- `backend/` — `config/`, `middleware/` (auth, role, permission, school), `routes/`, `controllers/`, `repositories/`, `services/`, `validators/`, `utils/`.
- `frontend/` — Vite React app; navigation is role-driven, but every rule is enforced again by the API.
- `backend/tests/e2e.js` — live RBAC/workflow checks (`npm run test:e2e` with the API running).

## Roles

SUPER_ADMIN, SCHOOL_ADMIN, PRINCIPAL (view-only), ACCOUNTANT (finance + fee-only student accounts), FACULTY (assigned sections only), PARENT (linked children only), STUDENT (self only).
