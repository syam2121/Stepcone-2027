# Stepcone 2027 — 3-Member Task Division & Engineering Plan

> **Scope:** All 25 review requirements mapped across the React frontend (`src/`), static assets & JSON (`public/Assets/`), web/Capacitor admin panels (`admin_app/www/` & `public/admin-control/`), and PHP backend (`stepcone_backend/`).

---

## Executive Summary & Architecture Notes

1. **CSS Cascade Bottleneck (`modern.css`):** [`src/modern.css`](src/modern.css) loads in [`src/main.jsx`](src/main.jsx#L13) and wraps rules in `html body { ... }` with `!important`. It currently strips animations, glows, shines, and backdrop blurs across cards, buttons, `.flow-node-button`, `.nav-orb-*`, and `.theme-divider`. Motion and card work must clean up these overrides rather than piling on more `!important` rules.
2. **JSON Data Gaps:**
   - [`public/Assets/events.json`](public/Assets/events.json) contains 26 events (`signature`: 5, `frontline`: 7, `workshops`: 7, `onsite`: 7, **`central`: 0**), **0 events** for `CSE/IT/AI&ML/AI&DS`, **0/26** poster paths (all fallback to `Coming-soon.webp`), and missing coordinators on 22/26 (faculty) and 17/26 (student) events.
   - [`public/Assets/aboutTeam.json`](public/Assets/aboutTeam.json) only defines `facultyConvenors` (1 filled entry, 1 empty `Co-Convenor` placeholder) and no student/faculty representative lists.
3. **Admin App Mirroring Rule:** `public/admin-control/*` and `admin_app/www/*` are byte-for-byte identical. **Always edit `admin_app/www/`** and run `npm run sync-web` inside `admin_app/` (per [`admin_app/package.json`](admin_app/package.json)) to mirror updates into `public/admin-control/`.
4. **No Client PDF Library:** [`package.json`](package.json) has no PDF library (`jspdf` / `pdfmake` / `html2canvas`). Admin PDF buttons currently call `window.print()`, and rulebooks link directly to static files.

---

## Ownership Matrix (Conflict-Free Split)

| Member | Focus Area | Assigned Item IDs | Primary Directories / Files |
| :--- | :--- | :--- | :--- |
| **Member 1** | Design System, Fonts, Animations & Scroll Effects | **#1, #2, #3, #4, #8, #12, #13, #14, #15, #19, #20** | `index.html`, `tailwind.config.js`, `public/fonts/`, `src/index.css`, `src/modern.css`, `src/themeEffects.*`, `src/lite.js`, `Navbar.*`, `Hero.css`, `IntroSplash.*`, `InfinityHero.*`, `FlagshipLoop.*`, `LivingCircuit.*`, `AnimatedText.*`, `EventCard.*`, `CrewCard.css`, `StudentBodies*` |
| **Member 2** | Pages, Popups, Content, Posters, Search, People & Help Desk UI | **#5, #6, #7, #9, #10, #11, #16, #17, #18, #21, #22, #23** | `UI.jsx`, `MainPage.*`, `StartingPage.jsx`, `EventsLanding.jsx`, `AllEvents.*`, `EventsPage.*`, `SpecificEventPage.jsx`, `EventDetails.jsx`, `EventPage.css`, `Registrations.*`, `PosterPage_pg3.*`, `PastGallery.*`, `AboutSlider.*`, `Details.*`, `AboutPage.*`, `Faq.*`, `FaqBox.jsx`, `FooterDetails.jsx`, `SignUp.jsx`, `Profile.jsx`, `GeneralRegistration.jsx`, `EventRegisterForm.jsx`, `public/Assets/*.json` |
| **Member 3** | Admin Registration Module, Open-Registration Popup, Capacitor App & PHP Backend | **#24, #25** + Backend/Admin support for **#3, #5, #9, #10, #17, #21** | `StepconeAdmin.*`, `TreasurerDashboard.*`, `Queries.*`, `Admin_Login.*`, `src/adminAuth.js`, `src/contentOverride.js`, `admin_app/www/*`, `public/admin-control/*`, `stepcone_backend/*.php`, `stepcone_backend/admin_api/*.php` |

---

## Member 1 — Design System, Fonts, Animations & Scroll Effects (11 Items)

> **Goal:** Establish one centralized theme and font system, then deliver cohesive entrance, card, round-element, and scroll-reactive animations without breaking `isLite()` performance mode.

### Phase 1 Tasks
1. **#3 Colour Palette in Central**
   - **Current state:** Palette tokens are fragmented across `:root` in [`src/index.css`](src/index.css#L24-L32), [`src/themeEffects.css`](src/themeEffects.css#L2-L8), and [`src/modern.css`](src/modern.css#L9-L28). `.flow-node-button.central` in [`src/Components/EventsPage.css`](src/Components/EventsPage.css#L185-L191) is overridden by `themeEffects.css` and flattened by `modern.css`.
   - **Action:**
     - Consolidate all theme tokens (`--primary`, `--secondary`, `--accent`, surfaces, borders, text tiers, and `--central-*` tokens) into a single `:root` block in `modern.css` and remove competing hardcoded color definitions from component stylesheets.
     - Add support for applying optional runtime palette overrides from `contentOverride.js` (coordinated with Member 3).
     - Style `.flow-node-button.central` and `.central-events-grid` using the dedicated central palette variables.
2. **#4 Same Theme for All Departments**
   - **Current state:** Background colors drift across [`src/Components/EventsPage.css`](src/Components/EventsPage.css#L9-L15) (teal/blue gradient), [`src/Components/EventPage.css`](src/Components/EventPage.css#L7) (`#060a12`), [`src/Components/EventCard.css`](src/Components/EventCard.css) (cyan glassmorphism), and [`src/Components/Registrations.css`](src/Components/Registrations.css) (`var(--m-bg)`).
   - **Action:** Normalize all department views, event listings, and details pages onto the central `:root` surface/accent variables so department pages vary only in content, not visual structure.
3. **#19 Change the Font**
   - **Current state:** [`src/modern.css`](src/modern.css#L2-L3) loads self-hosted `Plus Jakarta Sans` + `Orbitron` (weight `700` only, though `800` is requested in [`src/Components/Hero.css`](src/Components/Hero.css#L64) and [`src/Components/IntroSplash.jsx`](src/Components/IntroSplash.jsx#L72)). [`tailwind.config.js`](tailwind.config.js#L11) references unloaded `Poppins`, and component CSS files still reference unloaded `Mulish`, `Rajdhani`, `Lato`, and `Times New Roman`. Also [`index.html`](index.html#L37) and `modern.css` hardcode `/stepcone/fonts/...` paths (which break when Vite `base` is `/`).
   - **Action:**
     - Self-host the selected font family (`Poppins` / `Inter` / `Montserrat`, including required weights) under `public/fonts/`.
     - Fix asset paths in `index.html` and `modern.css` to work cleanly under both `/` and `/stepcone`.
     - Update `--m-font`, `--m-display`, and `tailwind.config.js`, and remove legacy `Mulish`, `Rajdhani`, and `Lato` font declarations across all CSS files.

### Phase 2 Tasks
4. **#1 Random Page Opening Animation**
   - **Current state:** Only `/` has [`src/Components/IntroSplash.jsx`](src/Components/IntroSplash.jsx) + [`src/Components/Hero.css`](src/Components/Hero.css) entrance and [`src/Components/EventDetails.jsx`](src/Components/EventDetails.jsx) has `edRise`. Other routes show a plain `"Loading..."` black screen in [`src/main.jsx`](src/main.jsx#L51). [`src/Components/EventCard.jsx`](src/Components/EventCard.jsx#L118) and [`src/Components/Profile.jsx`](src/Components/Profile.jsx#L36) use invalid `data-aos="fade-up-down"`.
   - **Action:**
     - Build a route-level `PageTransition` wrapper with 4 entrance presets (`fade-in`, `slide-up`, `zoom-in`, `card-reveal`), selecting a variant on route load (avoiding immediate repeats and respecting `isLite()` / `prefers-reduced-motion`).
     - Replace the raw `Suspense` fallback text with a styled minimal loader, and fix invalid `data-aos="fade-up-down"` to `"fade-up"`.
5. **#2 Step-wise Animation Only in Open**
   - **Current state:** [`src/themeEffects.js`](src/themeEffects.js#L37-L74) `setupReveal()` unobserves `.rv` after first view, and [`src/Components/Hero.css`](src/Components/Hero.css#L143-L150) staggers hero elements on mount, but re-navigating back re-mounts components and replays animations.
   - **Action:** Maintain a `sessionStorage` / in-memory `Set` of already-opened route/section keys so staggered step-wise animations play only on the **first open** of each page/section and render immediately without re-animating on subsequent visits.
6. **#8 Cards Attractive (Animated)**
   - **Current state:** `modern.css` disables `.event-card` glow, `gCardGlow`, `.event-details-btn::before` shine, and `.modern-tech-card:hover` transforms. `EventCard.jsx` `onMouseMove` parallax fights CSS hover rules.
   - **Action:**
     - Remove the `animation: none !important` / `box-shadow: none !important` suppression on cards in `modern.css`.
     - Implement clean, unified card micro-interactions (lift, subtle border glow, smooth tilt/parallax, button shine) across `EventCard`, `CrewCard`, `EventsLanding` flow cards, `GeneralRegistration` package cards, and `Registrations` rows.
     - Support `--poster-color` CSS custom property on `.event-card` (consumed by Member 2 for **#9**).
7. **#20 Animate the Round Elements**
   - **Current state:** [`src/Components/StudentBodies_pg4.jsx`](src/Components/StudentBodies_pg4.jsx) `.circle` logos only pop in once; `.ed-avatar` (`EventDetails`) and `.cc-photo` (`CrewCard`) are static; `.nav-orb-*` and `.poster-energy-rings` are hidden by `modern.css`.
   - **Action:** Add tasteful, low-overhead animations to round elements (`.circle`, `.ed-avatar`, `.cc-photo`, `.fl-dot`/`.fl-ring`, `.faqmsgicon`, and optional subtle ring pulse in `MediaPartner` / `FlagshipLoop`), gated by `isLite()`.
8. **#12 User Scroll Effect, #13 Colour Change while Scrolling, #14 Scroll-Based Text Highlighting & #15 Different Typography During Scroll**
   - **Current state:** Multiple separate scroll listeners exist in [`src/themeEffects.js`](src/themeEffects.js), [`src/Components/Navbar.jsx`](src/Components/Navbar.jsx), [`src/Components/LivingCircuit.jsx`](src/Components/LivingCircuit.jsx), [`src/Components/FlagshipLoop.jsx`](src/Components/FlagshipLoop.jsx), and [`src/Components/StudentBodies_pg4.jsx`](src/Components/StudentBodies_pg4.jsx). Scroll color transition (`--lc-p`) only works on `MainPage` when not in lite mode; continuous scroll text highlighting (**#14**) and dynamic typography transitions (**#15**) do not exist.
   - **Action:**
     - Consolidate scroll tracking into one `requestAnimationFrame`-throttled scroll manager in `themeEffects.js` exposing normalized page/section scroll progress (`--scroll-p`) and active section ID.
     - **#12 & #14:** Highlight the active section in navigation/section lists as the user scrolls, and add scroll-progressed text highlighting on key landing copy.
     - **#13:** Transition navbar and section background/accent colors smoothly based on scroll position across all pages (with a CSS-only fallback when `LivingCircuit` is disabled).
     - **#15:** Animate typography transitions across scroll checkpoints (`normal` body -> `highlighted` emphasis -> `large heading` scale/weight/tracking).

---

## Member 2 — Pages, Popups, Content, Posters, Search, People & Help Desk UI (12 Items)

> **Goal:** Improve UX clarity, standardize media/popups/dropdowns/search, add PDF loading feedback, elevate people representation, and modernize the student-facing Help Desk.

### Phase 1 Tasks
1. **#5 Dropdown List for Departments**
   - **Current state:** [`src/Components/SignUp.jsx`](src/Components/SignUp.jsx#L283-L290) already has `<select name="branch">`, whereas [`src/Components/AllEvents.jsx`](src/Components/AllEvents.jsx), [`src/Components/Registrations.jsx`](src/Components/Registrations.jsx), and [`src/Components/EventsLanding.jsx`](src/Components/EventsLanding.jsx) rely on text search or hover boxes.
   - **Action:**
     - Create a shared department constants module (`CSE`, `IT`, `AIML`, `ECE`, `EEE`, `MECH` / `Mechanical`, `CIVIL`, plus `AIDS`/`CHEM`/`OTHERS` where applicable for signup) used consistently by `SignUp`, `AllEvents`, `Registrations`, and `EventsLanding`.
     - Add a `<select>` department filter dropdown in `AllEvents.jsx`, `Registrations.jsx`, and `EventsLanding.jsx` (replacing manual typing/hover guessing), and add department selection in `EventRegisterForm.jsx` if needed.
2. **#22 Highlight Search Bar**
   - **Current state:** Search is buried inside [`src/Components/AllEvents.jsx`](src/Components/AllEvents.jsx) behind the `?view=all` toggle on [`src/Components/EventsLanding.jsx`](src/Components/EventsLanding.jsx), and `.ae-search` in [`src/Components/AllEvents.css`](src/Components/AllEvents.css#L52-L77) + [`src/Components/Registrations.jsx`](src/Components/Registrations.jsx#L70-L71) have low visual contrast.
   - **Action:** Surface a prominent, sticky search bar directly at the top of `EventsLanding.jsx` (filtering live or switching seamlessly to matching results) and upgrade search styling across `AllEvents` and `Registrations` with an icon, clear button, keyboard shortcut hint, and focus glow.
3. **#6 Popup Alignment & #18 Better Popup**
   - **Current state:** No shared modal/toast primitive exists. [`src/Components/EventsLanding.jsx`](src/Components/EventsLanding.jsx#L261-L289) uses `.hover-dept-box-left/right` which clip inside `.events-page { overflow: hidden }` and collide on laptop viewports. [`src/Components/Faq.jsx`](src/Components/Faq.jsx) / [`src/Components/Faq.css`](src/Components/Faq.css) has asymmetric borders, low-contrast close icon, and clashing light-blue accordion colors. Native `window.alert()` is used in `Details.jsx`, `Profile.jsx`, and `Queries.jsx`.
   - **Action:**
     - Create reusable portal-based `Modal` and `Toast` components in [`src/Components/UI.jsx`](src/Components/UI.jsx) (responsive mobile/desktop alignment, backdrop click, `Escape` key handling, smooth open/close transitions).
     - Replace `.hover-dept-box` floating hover boxes on `EventsLanding.jsx` with a clean anchored popover or `Modal` selection.
     - Restyle `.faq-box` and replace all `window.alert()` calls on public pages with `Toast` / `Modal`.

### Phase 2 Tasks
4. **#7 Remove Description**
   - **Current state:** Long prose blocks appear in [`src/Components/PosterPage_pg3.jsx`](src/Components/PosterPage_pg3.jsx#L28-L35) (94 words with outdated event names), [`src/Components/Details.jsx`](src/Components/Details.jsx#L87-L94) (~260 words), [`src/Components/EventsLanding.jsx`](src/Components/EventsLanding.jsx#L48-L53) (`categoryDescriptions` + `.events-help`), and [`src/Components/EventDetails.jsx`](src/Components/EventDetails.jsx#L298-L302) (`#ed-about` up to 1,600 chars).
   - **Action:** Remove verbose paragraphs on landing, poster, details, and events-landing pages, replacing them with concise cards/tags (and either condensing or making `#ed-about` collapsible in `EventDetails.jsx`).
5. **#9 Change Colour of Particular Poster**
   - **Current state:** [`src/Components/PosterPage_pg3.css`](src/Components/PosterPage_pg3.css) and [`src/Components/AnimatedText.css`](src/Components/AnimatedText.css#L55-L63) hardcode the main poster border/glow and `GMRIT` letter colors; `events.json` events have no color property.
   - **Action:** Update the target poster styling/asset in `PosterPage_pg3.css` / `public/Assets/`, and wire optional `event.posterColor` from `events.json` into `EventCard.jsx` and `EventDetails.jsx` (`.ed-backdrop` / `.ed-poster` `--poster-color` variable).
6. **#10 Circular Loader for PDF Generation**
   - **Current state:** Auth/payment spinners exist ([`src/Components/LoadingAnimation.jsx`](src/Components/LoadingAnimation.jsx), [`src/Components/PaymentLoadingAnimation.jsx`](src/Components/PaymentLoadingAnimation.jsx)), but PDF flows have no circular loader or client-side PDF generator.
   - **Action:**
     - Create a reusable `<PdfLoader />` component in `UI.jsx` (animated 3D/ring circular progress indicator with `"Generating PDF..."` state) and a shared `pdfHelper.js` utility (e.g., using `jspdf` + `jspdf-autotable`).
     - Wire `<PdfLoader />` into `EventDetails.jsx` rulebook/brochure downloads and expose it for Member 3 to use in `StepconeAdmin.jsx` and `TreasurerDashboard.jsx`.
7. **#11 Empty Space Reserved**
   - **Current state:** [`src/Components/StartingPage.jsx`](src/Components/StartingPage.jsx#L57) leaves an empty `<div className="hero2-countdown">` with `32px` top margin; [`src/Components/EventsLanding.jsx`](src/Components/EventsLanding.jsx#L303) & [`src/Components/EventsPage.jsx`](src/Components/EventsPage.jsx#L164) have empty `.event-footer-div`; [`src/Components/MainPage.jsx`](src/Components/MainPage.jsx) mounts 3 hidden `<ThemeDivider />`s; [`src/Components/MainPage.css`](src/Components/MainPage.css) has legacy `.page-2-main` (`min-height: 100vh`) and `.foreground-img` (`427vh`).
   - **Action:** Clean up dead spacer CSS/divs and formalize intentional reserved slots (e.g., an announcement/countdown/widget slot on `MainPage` / `StartingPage` with clean fallback spacing).
8. **#16 Images Unique Format**
   - **Current state:** [`src/Components/PastGallery.jsx`](src/Components/PastGallery.jsx) mixes masonry ratios (including portrait `DSC_4544.jpg`), [`src/Components/AboutSlider.jsx`](src/Components/AboutSlider.jsx) puts portrait `slide4.jpg` in a `16:9` frame, [`src/Components/EventCard.css`](src/Components/EventCard.css#L107-L127) uses `min-height`/`max-height` without `aspect-ratio`, [`src/Components/PosterPage_pg3.css`](src/Components/PosterPage_pg3.css#L317-L325) has `padding-right: 30px`, and [`src/Components/Profile.jsx`](src/Components/Profile.jsx#L104) / [`src/Components/GeneralRegistration.jsx`](src/Components/GeneralRegistration.jsx#L48) reference external image URLs.
   - **Action:** Standardize `PastGallery` and `AboutSlider` to a uniform `16:9` aspect ratio (`object-fit: cover`), enforce consistent poster aspect ratios in `EventCard.css`, convert/normalize local assets to `.webp`, replace `slide4.jpg` and external URLs with local `.webp` assets, and fix `.poster-image` asymmetric padding.

### Phase 3 Tasks
9. **#21 Faculty Representation & Student Representation + #23 Highlight People Near First**
   - **Current state:** [`src/Components/AboutPage.jsx`](src/Components/AboutPage.jsx) shows only `facultyConvenors` (with a blank Co-Convenor card) and `Tech Team`; [`src/Components/EventDetails.jsx`](src/Components/EventDetails.jsx#L330-L337) puts `#ed-coord` at the very bottom; 22/26 events lack `facultyCoordinators` and 17/26 lack `studentCoordinators` in `events.json`.
   - **Action:**
     - Extend [`public/Assets/aboutTeam.json`](public/Assets/aboutTeam.json) and `AboutPage.jsx` with dedicated **Faculty Representatives** and **Student Representatives** sections (photos, roles, departments), and populate missing coordinators in `events.json`.
     - Pin/highlight key featured faculty & student leads first on `AboutPage.jsx` (hiding empty TBA cards), and move a Coordinator/SPOC contact summary strip near the top of `EventDetails.jsx` (under `.ed-facts` / `.ed-actions`).
10. **#17 Change the Help Desk (Frontend UI)**
    - **Current state:** [`src/Components/Details.jsx`](src/Components/Details.jsx#L30-L61) requires login, uses `document.querySelector` and `alert()`, [`src/Components/FaqBox.jsx`](src/Components/FaqBox.jsx#L96) has outdated 2025/2026 instructions (*"click the play button 4 times inside circle"*), [`src/Components/FooterDetails.jsx`](src/Components/FooterDetails.jsx#L59) lists `stepcone2026@gmail.com`, and [`src/Components/Faq.jsx`](src/Components/Faq.jsx) only renders on `MainPage`.
    - **Action:** Redesign the Help Desk UI (global floating drawer/modal + dedicated support view) with updated 2027 FAQs, structured ticket raising (category/subject/message, controlled React state, optional guest email/name or logged-in prefill), live ticket confirmation/status UI, and updated 2027 contact info.

---

## Member 3 — Admin Registration Module, Open-Registration Popup, Capacitor App & PHP Backend

> **Goal:** Deliver Central/Event/Department-wise registration control and reporting, power the automatic open-registration popup, fix backend/admin bugs, and support Member 1 & 2's features in `admin_api` and `admin_app`.

### Phase 1–2 Tasks (Backend & Content Editor Foundations)
1. **Admin Content & Config Extensions (Supporting #3, #5, #9, #21, #25)**
   - **Files:** [`stepcone_backend/admin_api/content.php`](stepcone_backend/admin_api/content.php), [`stepcone_backend/content_public.php`](stepcone_backend/content_public.php), [`src/contentOverride.js`](src/contentOverride.js), `admin_app/www/content.js`, `admin_app/www/content.html`.
   - **Action:**
     - Add a `siteConfig` / `theme` content set (central palette colors, registration popup settings, global/central/department registration toggles) to `CONTENT_NAMES`, `SETS`, `SOURCES`, and the Content Editor UI.
     - Upgrade `admin_app/www/content.js`: render `<input type="color">` for `posterColor` / theme color fields, replace free-text `dept` input with a department `<select>` dropdown, and add editors for `facultyRepresentatives` / `studentRepresentatives` in `aboutTeam` and `central` events.
2. **Department Validation & Bug Fixes (Supporting #5)**
   - **Files:** [`stepcone_backend/signUp.php`](stepcone_backend/signUp.php), [`stepcone_backend/sc_treasurer_non_registered_list.php`](stepcone_backend/sc_treasurer_non_registered_list.php), [`src/Components/TreasurerDashboard.jsx`](src/Components/TreasurerDashboard.jsx#L1344-L1351).
   - **Action:**
     - Enforce server-side `branch` allowlist validation in `signUp.php` matching Member 2's canonical department list.
     - Add missing `CHEM` / `OTHERS` options to `TreasurerDashboard.jsx` non-registered filter, and fix the `jntuno` vs `jntu` column mismatch in `sc_treasurer_non_registered_list.php` (lines 37, 48).
3. **Admin PDF Generation Upgrade (Supporting #10)**
   - **Files:** [`src/Components/StepconeAdmin.jsx`](src/Components/StepconeAdmin.jsx#L292-L356), [`src/Components/TreasurerDashboard.jsx`](src/Components/TreasurerDashboard.jsx#L715-L779).
   - **Action:** Replace `window.open()` + `window.print()` in `handlePdfDownload` with Member 2's `pdfHelper` + `<PdfLoader />` circular loader, and replace `window.alert()` calls with Member 2's `Toast` / `Modal`.

### Phase 3 Tasks (Core Admin & Backend Modules)
4. **#24 Admin Registration Module (Central Wise, Event Wise, Department Wise)**
   - **Current state:**
     - [`src/Components/StepconeAdmin.jsx`](src/Components/StepconeAdmin.jsx) has 3 active bugs:
       1. `handleExcelDownload()` for `'Departmental Event Count'` (line 545) reads `dept.teamCount` instead of `dept.totalTeams`, exporting `0` for every row.
       2. Department Specific View renders a non-functional `"Download All {selectedCategory} (Bulk logic placeholder)"` button (lines 1156–1160).
       3. `"bulk_students"` (`Bulk List`, lines 1325–1365) queries `sc_admin.php` (`events`) instead of `sc_admin_students.php` (`non_gmrit`), so `paid_amount == 375 || 525` never matches.
     - `admin_app/www/app.js` fetches static `events.json` (missing Content Editor updates), has no Department-wise category/bulk export or Central-wise summary, and lacks registration open/close controls beyond setting `registrationFee: "closed"` per event.
     - [`stepcone_backend/pay_common.php`](stepcone_backend/pay_common.php) `sc_event_fee()` treats `fee <= 0` as closed (blocking free events), and [`stepcone_backend/g_reg_gateway.php`](stepcone_backend/g_reg_gateway.php) has no open/close gate for General Registration.
   - **Action:**
     - Fix all 3 reporting/export bugs in `StepconeAdmin.jsx`.
     - Update `admin_app/www/app.js` and [`stepcone_backend/admin_api/events.php`](stepcone_backend/admin_api/events.php) to load live overridden events (`content_public.php?name=events` / `content_get`), and add structured **Central-wise**, **Event-wise**, and **Department-wise** registration dashboards, filters, bulk exports, and Central/Department/Event open-close toggles (plus manual/on-spot admin registration support if required).
     - Enforce Central, Department, and Event registration status checks in `pay_common.php` (`sc_event_fee()`, cleanly separating `"closed"` from `0` fee) and `g_reg_gateway.php`.
5. **#25 Show Available Registration as Popup**
   - **Current state:** No popup or config exists to alert visitors when registrations are open.
   - **Action:**
     - Add `registrationsPopup` settings (`enabled`, `title`, `subtitle`, `showGeneralRegistration`, featured/open event IDs) to `siteConfig` (or `registrationOpen`/`featured` flags in `events.json`).
     - Build `<AvailableRegistrationsPopup />` using Member 2's `Modal` primitive, auto-triggered on [`src/Components/MainPage.jsx`](src/Components/MainPage.jsx) once per session (`sessionStorage`) plus a subtle header/hero trigger, listing open events (e.g., *Paper Presentation*, fee, `"Apply Now"` linking straight to `EventDetails` / `GeneralRegistration`).
6. **#17 Change the Help Desk (Backend & Admin Queries)**
   - **Current state:** [`stepcone_backend/queries.php`](stepcone_backend/queries.php) performs no input validation or ticket categorization; [`stepcone_backend/sc_queries_admin.php`](stepcone_backend/sc_queries_admin.php#L106-L138) updates by `(email, query)` instead of `id` and runs `DELETE FROM queries WHERE status = '1'` after fetching, permanently deleting resolved queries.
   - **Action:**
     - Update `queries.php` to validate fields, accept `category`/`subject` and guest contact info safely, and return a ticket ID.
     - Fix `sc_queries_admin.php` to update by `id`, preserve/archive resolved queries (`status = '1'`) instead of auto-deleting them, and add status filtering (`open` / `resolved`).
     - Update [`src/Components/Queries.jsx`](src/Components/Queries.jsx) and add a Help Desk / Queries view to `admin_app/www/app.js` + `admin_api/index.php`.
7. **Sync Web & Capacitor Build**
   - **Action:** Run `npm run sync-web` (and `npm run sync` for Android if needed) in `admin_app/` after every `admin_app/www/` change so `public/admin-control/` never drifts.

---

## Integration Handoffs & Merge Order

| Shared Touchpoint | Coordination Rule |
| :--- | :--- |
| **`UI.jsx` (`Modal`, `Toast`, `PdfLoader`)** | Member 2 lands `UI.jsx` primitives in Phase 1/2; Member 3 consumes `Modal` for **#25** and `PdfLoader` + `Toast` in `StepconeAdmin.jsx` / `TreasurerDashboard.jsx`. |
| **`EventCard.jsx` & `EventDetails.jsx`** | Member 1 owns card hover/tilt CSS & animations; Member 2 wires `event.posterColor` (`--poster-color`), `#ed-coord` placement, and rulebook `<PdfLoader />`. |
| **`MainPage.jsx`** | Member 1 owns scroll/entrance wrappers; Member 2 cleans up empty spacers (`#11`); Member 3 mounts `<AvailableRegistrationsPopup />` (`#25`). |
| **`public/Assets/*.json` & `contentOverride.js`** | Member 3 adds schema support in `content_public.php`, `content.php`, `contentOverride.js`, and `content.js`; Member 2 populates `events.json` & `aboutTeam.json` data. |
| **Verification Gate** | After each phase: run `npm run build` in root, `npm run sync-web` in `admin_app/`, `php -l` on modified `stepcone_backend/*.php` files, and smoke-test both `/` and `/stepcone` base paths + `?lite=1` mode. |
