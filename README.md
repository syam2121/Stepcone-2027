# STEPCONE 2027

Website for **STEPCONE 2027**, the 19th edition ("Genesis to Regenesis"), the national level student technical
project and paper contest exhibition at GMR Institute of Technology, Rajam, on 29 and 30 January 2027.
Live at https://gmrit.edu.in/stepcone

## Credits

- The original STEPCONE website (2025) was built by **Krishna** and **Yunus**.
- The 2027 edition (new theme, events, payments, admin panel and optimisation) builds on that work.

## Tech

- Frontend: React 18 + Vite 5 (HashRouter, base `/stepcone`)
- Backend: PHP (`stepcone_backend/`) with MySQL, Easebuzz payments, email OTP
- Admin: admin and treasurer dashboards, Content Editor (`public/admin-control`)

## Commands

```
npm install
npm run dev      # develop
npm run build    # builds the website into the out/ folder (upload this)
```

## Deploying

Upload the `out/` folder and the `stepcone_backend/` folder to the server. Real secrets live only in
`stepcone_backend/admin_api/config.php`, which is never committed.
