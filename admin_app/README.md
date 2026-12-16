# Stepcone Admin app

Android app (Capacitor) + PHP admin API. Features: website ON/OFF switch, view / search / edit / delete records, CSV export.

## 1. Deploy the backend (once)

1. Upload `stepcone_backend/admin_api/` with the rest of `stepcone_backend/`.
2. Upload `.htaccess` (from `public/`, it is copied into `dist/` on build) to the site root folder `/stepcone/`.
3. On the server run (needs PHP CLI / SSH). Pick a strong admin password (10+ characters):

       cd stepcone_backend/admin_api
       php setup.php you@example.com "your-strong-password"

   This reads the database details from `../login.php` and creates `config.php` (never commit/serve it).
   No SSH? Run it on your PC with `--db-host= --db-name= --db-user= --db-pass=` and upload the generated `config.php`.
4. Make `admin_api/state/` writable by the web server (the switch file, audit log and login-attempt counter live there).

## 2. Website OFF behaviour

Turning the switch OFF creates `admin_api/state/site_off.flag`. Three independent guards then stop the whole website,
the home page included:

1. **Server rule** (`/stepcone/.htaccess`): every address (pages, assets, PHP) answers with a real
   **HTTP 500 "Internal Server Error"** page. Two copies of the rule find the switch file in two different ways.
2. **Backend**: every PHP endpoint (through `config/database.php`) answers with the same 500 page.
3. **The page itself**: `index.html` asks `admin_api/index.php?action=site_status` on every load (and when a tab comes
   back into view) and replaces the website with the same 500 page.

Left open while OFF: `admin_api/` (so the app can turn the site back on) and the Easebuzz payment return pages
(a payment started just before the switch is still recorded).

After every switch change the app asks the server to open its own home page, an events page and a backend file and shows
the HTTP codes ("Confirmed: every visitor now gets 500 ..."). If the server still sends the home page, the app says so:
upload the newest `.htaccess` to the `/stepcone/` folder.

## 3. Build the APK

    cd admin_app
    npm install
    npm run apk        # -> android/app/build/outputs/apk/debug/app-debug.apk

Copy the APK to your phone (cable, WhatsApp, Drive...) and install it ("allow unknown apps").
You do not need USB for anything except optional `adb install`.
In the app, sign in with the website address (e.g. `https://gmrit.edu.in/stepcone`) and the admin email/password from step 1.

## Security notes

- The site address must be HTTPS (the app refuses plain http except localhost).
- Password columns (`pass`, `password`, `otp`, `token`...) are never sent to the app and cannot be edited.
- All edits/deletes/exports/switch changes are logged to `admin_api/state/audit.log`.
- 5 wrong logins from one IP = 15 minute lock.
- The login token lasts 7 days and is stored on the phone; sign out on shared devices.
- Debug APKs are fine for personal use; for wider distribution create a signed release build.

## What the app can do

- **Dashboard** (first screen): big website ON/OFF switch with a live check of what visitors get, treasurer dashboard switch, Full admin panel button and shortcuts to the data screens. The switches are in the Android app only.
- **Events**: per-event participants (view / search / edit / delete) and **Download all registrations (CSV)** including branch, gender and term.
- **Teams** (per event): rename the team or change its payment status for all members at once, add a member by registered email, remove a member, delete the team. `Teamsize` is kept in sync automatically.
- **Bulk registrations**: edit college / faculty / package / amount / status, edit, add or remove the students in the list, delete, and export one or all as CSV (one row per student).
  Note: when a bulk payment was already successful the students were also created as normal users (non_gmrit); edit those under *All data tables*.
- **All data tables**: any table, with search, edit, delete and CSV export. Password/OTP columns are hidden and cannot be edited.

## Website version of the same panel

`npm run sync-web` copies the app into `public/admin-control/`; after `npm run build` it is served at
`https://<your-site>/stepcone/admin-control/` (same login). The website admin sidebar has a **Control Centre** button linking to it.
Run `npm run sync-web` again whenever you change `www/`.

## Staying in sync (website panel, Control Centre and app)

All three read and write the **same MySQL database through PHP**, so there is only one copy of the data.
- The Control Centre/app checks the server every 20 seconds and refreshes the open screen automatically when registrations, bulk entries or an admin edit change (a notice appears).
- Editing a record sends the values you saw; if someone else changed them meanwhile, the save is refused ("changed by someone else") instead of silently overwriting.
- Changes made outside the admin tools (e.g. direct SQL on existing rows) show up the next time you open or refresh the screen.
- The old website panel (`StepconeAdmin`) is unchanged and shows the same data; use the Control Centre for editing.
