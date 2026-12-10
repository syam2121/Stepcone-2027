# STEPCONE 2027

Website for **STEPCONE 2027**, the 19th edition ("Genesis to Regenesis"), the national level student technical
project and paper contest exhibition at GMR Institute of Technology, Rajam, on 29 and 30 January 2027.

## Repository Structure

- `frontend/` — React 18 + Vite 5 web application (`src/`, `public/`, production build in `out/`, styling tools in `tools/`)
- `backend/` — PHP REST endpoints (`api/`, `admin_api/`, `config/`, `ops/`, `utils/`, `upload/`, and root `*.php` endpoints)
- `db/` — MySQL schema (`schema.sql`), gitignored student login seeds (`seeds/`), and backups (`backups/`)
- `admin_app/` — Capacitor Android admin companion app
- `docs/` — Project documentation and notes

## Local Development

```bash
cd frontend
npm install
npm run dev       # starts Vite dev server
npm run build     # builds production site into frontend/out/
npm run lint      # lints frontend source files
```

Convenient wrapper scripts (`npm run dev`, `npm run build`, `npm run lint`) also work from the repository root.

## Deployment (Apache / XAMPP)

1. Upload the built contents of `frontend/out/` to `<webroot>/stepcone/`.
2. Upload `backend/` to `<webroot>/stepcone/stepcone_backend/` (keeping existing public endpoint URLs `/stepcone/stepcone_backend/...`).
3. Configure live database, SMTP, Easebuzz, and admin credentials in `backend/admin_api/config.php` (never committed).
4. Initialize MySQL from `db/schema.sql` (and optionally `db/seeds/gmrit_student_logins.sql`).
