# UI Redesign: Design System and Decisions

The frontend was redesigned in place. **No backend, API, database, route, permission or business-rule code changed.** Every page calls the same endpoints with the same payloads. Only presentation, layout and front-end components changed.

## Design direction

The look is a calm, premium operations tool: a navy navigation rail, frosted summary surfaces over a soft blue-grey gradient, and opaque white surfaces wherever people read or type dense data. The goal is that it reads as a product Beyond Alliance could use daily, not a template.

| Decision | Why |
|---|---|
| Glass is **used only on** the top bar, KPI cards, dashboard panels, the complaint header, dialogs, menus and toasts | Frosting signals "summary or floating layer". Tables and forms stay opaque (`.surface`), so they stay legible |
| Blur is defined once (`.glass`, `.glass-strong`), not per element | It limits GPU cost. There is no blur on nested elements or table rows |
| `@supports not (backdrop-filter)` falls back to near-opaque white | Older browsers stay readable |
| One accent (primary blue `#4263EB`) plus teal as the second data colour | Restraint: no neon, glow or purple gradients |
| Status and priority never rely on colour alone | Status badges carry a dot and a label. Priority shows a 1 to 4 bar glyph. Coverage shows an icon |
| Text colours were adjusted for WCAG AA | Muted text is `#56657C` (4.9:1 on the canvas; the brief's `#64748B` is 4.2:1). Teal and amber *text* use `#0F766E` and `#B45309`, because `#0D9488` and `#D97706` fall below 4.5:1 for small text |
| Chart colours were checked with a palette validator | Blue and teal pass lightness, chroma, colour-blind separation and 3:1 contrast. Tritan separation is in the floor band, so the chart keeps a legend, hover values and a table view |
| Inter Variable via `@fontsource-variable/inter`, with tabular numerals (`.tabular`) for numbers | Professional type, with columns of figures that line up. This is the only new dependency |
| Icons are a small hand-drawn outline set (`components/icons.tsx`) | Consistent 24px, 1.75-stroke icons without adding an icon package |
| Motion is 150 to 250 ms, and `prefers-reduced-motion` disables it | Card lift, dialog pop, menu fade, bar grow, skeleton shimmer only |

## Brand and sidebar (second pass)

| Element | Where | Notes |
|---|---|---|
| `BrandMark` | `components/brand.tsx` | Original "BA" monogram (inline SVG): white B, muted-blue A (`#A5B4FC`), thin baseline rule. A `light` tone exists for light backgrounds. **Not an official Beyond Alliance logo**; replace it if the company supplies one |
| `BrandLockup` | `components/brand.tsx` | Monogram, thin vertical divider, "Beyond Alliance" and a letter-spaced "SERVICE DESK" label. The same component is used in the sidebar and on the login page. In the collapsed sidebar only the monogram shows, centred |
| Smart-home photo | `frontend/public/images/luxury-smart-home.webp` (81 KB, 1672×941) and `luxury-smart-home-sm.webp` (22 KB, used in the sidebar) | **Supplied by the project owner** and converted to WebP locally. Used at the bottom of the sidebar and in the lower part of the login hero, faded in with a CSS mask and a navy overlay so there is no hard edge. Hidden in the collapsed sidebar. Confirm usage rights before any public or commercial use |
| `ResidenceLines` | `components/brand.tsx` | Line drawing of a house in the primary blue at 22% opacity, used as a watermark in the dashboard welcome panel |

Sidebar layout: brand at the top (68px, matching the top bar), navigation in the middle, photo at the bottom behind a fade. On desktop the photo sits just above the "Collapse sidebar" control, so that text never overlaps it.

## Login page (third pass)

- **Layout:** 55/45 split, full height (`100dvh`), with no scrolling at 1366×768 and above. A curved seam drawn in SVG (three translucent white layers plus a thin line) joins the navy hero and the light sign-in side, so they don't read as two rectangles. On phones and tablets the hero sits on top, and the sign-in panel overlaps it with a rounded top edge.
- **Hero:** shared logo; heading at `clamp(30px, 3.3vw, 52px)` with "confirmed fix." in `#A5B4FC`; supporting line; four frosted service tiles (lighting, home theatre, audio, curtains), which are information only, not links; the photo blended into the lower part.
- **Card:** `.login-glass-card` (68% white, 24px blur, 28px radius, opaque white fallback). Heading "Sign in to BA Service Desk", 54px inputs with mail and lock icons, working show/hide password, and a full-width gradient button with a sign-in icon and a spinner. A second submit while signing in is ignored.
- **Service access for:** three information-only role cards (service manager, coordinator, technician). They are list items, not buttons, so they cannot change anything. The role always comes from the server after sign-in.
- **Unchanged:** the login call, validation rules, error messages, token handling and redirect after sign-in. No "remember me", "forgot password", social sign-in or sign-up was added, because none exists behind them.
- `--ba-primary-strong` is now `#3451D1` (the spec's hover blue). It is slightly darker, so link and button text contrast improves.

Dashboard changes in this pass: "Welcome back, *first name*!" panel with live counts; KPI cards now put a circular tinted icon beside the label and value, with faint curves in the lower-right corner (the label area is reserved for two lines, so values align); one "Period summary" strip with dividers; analytics and alerts split roughly 60/40; overdue alerts as compact rows with a coloured severity edge. The "Open complaints" card says on hover and to screen readers that it includes reopened and awaiting-approval complaints, because that is what the API counts.

## Forgot / reset password pages

- The login page's frame was moved into `components/AuthShell.tsx` (navy hero, photo, curved seam, frosted card) without changing how sign-in looks. `/forgot-password` and `/reset-password` use the same frame, inputs (`AUTH_FIELD_CLASS`) and button (`AUTH_BUTTON_CLASS`).
- **Sign-in:** a "Forgot password?" link on the right of the Password label. `FormField` has a new optional `labelAside` slot for this.
- **Forgot:** mail icon tile, heading, description, email field with icon, Send reset link (with spinner), Back to sign in. After sending, a green confirmation with the generic message, plus Back to sign in and Send another link.
- **Reset:** states for checking, form, expired, success and error. The form has two password fields with show/hide, a 4-segment strength meter (Weak → Strong, colour plus text), and a requirements checklist (icon plus text, with screen-reader "met / not met yet"). Success offers "Return to sign in"; the expired state offers "Request a new link".

## My Profile page (`/profile`, all roles)

- **Cover banner:** a panoramic crop of the smart-home photo (`public/images/profile-cover.webp`, 1600×526, 66 KB; an 800 px 18 KB version is served to phones via `srcset`). A navy gradient that is deep on the left and opens over the lit facade, a soft blue light in the top-left, fine wave lines, a frosted "Beyond Alliance · Staff profile" chip, and three curved glass layers that flow into the information area. Height 150 / 196 / 228 px (phone / tablet / desktop). Identical for every role.
- **Header:** a 124 px round photo (104 px on phones) in a white frame with a soft shadow, overlapping the cover and the information area, with a gradient camera button. Name and role badge on one line; email, account status and (for technicians) availability on the next; actions (Remove photo when a photo exists, Change/Add photo, Edit profile) aligned on the same baseline on desktop, and on their own line on tablets and phones.
- **Edit profile dialog** also has a photo row: choose a file, see the new photo before saving, or undo. The photo uploads when you save, together with the other changes.
- **Personal information:** icon rows for name, email (read-only; managed by the service manager), phone, bio, role, status and member since. Missing values say "Not provided".
- **Work overview:** a frosted card with the role's counts. Each count has a one-line definition, so it is clear what is counted. No percentages, ratings or trends.
- **Account security:** last-changed date, current, new and confirm fields with show/hide toggles, rules shown before submitting, and success and error messages.
- **Dialogs:** Edit profile (asks before discarding unsaved changes), photo preview at large and top-bar size before saving, and a confirmation before removing the photo.
- **Layout:** two columns on desktop, with personal information and security on the left and the overview on the right. On phones: personal information, then overview, then security.
- **Navigation:** "My profile" under an Account section in the sidebar and in the account menu. The top-bar avatar shows the photo, and it updates immediately after a change.
- **Sidebar photo** is now hidden on screens under 820 px tall, so the extra Account section never sits on top of it. The mobile drawer is slightly wider, so the logo isn't cut off by the close button.

## Tokens (`src/index.css`)

Semantic CSS variables (`--ba-*`) cover colour, glass opacity and blur, shadows, radii and motion. They are mapped into Tailwind v4 `@theme`, so pages use `bg-surface`, `text-muted`, `border-line`, `text-primary-strong`, `shadow-card` and so on. The old `accent-*` scale is kept, remapped to the new primary, so nothing breaks. Spacing uses the Tailwind 4px scale (4, 8, 12, 16, 24, 32, 48).

## Components

| Component | Where | Notes |
|---|---|---|
| `AppShell` (sidebar + top bar) | `components/AppShell.tsx` | Collapsible desktop sidebar (state remembered), tooltips when collapsed, mobile drawer, role-based items (unchanged), breadcrumbs for existing routes only, avatar account menu with sign-out. No fake search or notifications |
| `PageHeader`, `MetricCard`, `Avatar`, `StatusBadge`, `PriorityBadge`, `CoverageBadge`, `SlaBadge`, `EmptyState`, `LoadingSkeleton`, `ErrorState`, `Pagination`, toasts | `components/shared.tsx` | `MetricCard` has a fixed structure (icon row, reserved two-line label, value pinned to the bottom), so cards in a grid row are always equal height |
| `ComplaintTimeline` | `components/ComplaintTimeline.tsx` | Vertical timeline of the real API timeline: registration, assignments, status changes, visits, estimates, confirmations, reopening |
| `BarList`, `TrendChart` | `components/charts.tsx` | Rounded bars, dashed grid, styled tooltip, legend with totals, table view, natural height (no fixed tall panel) |
| UI primitives: `Button` (with icon), `Input`, `Select`, `Textarea`, `FormField`, `Card` (`solid` or `glass`), `CardHeader` (optional icon), `Badge` (optional dot), `Table`, `Alert` (with icon), `Dl`, `Skeleton` | `components/ui/primitives.tsx` | 36px buttons and 40px inputs, a consistent focus ring, and 16px input text on phones to prevent iOS zoom |
| `Dialog` | `components/ui/dialog.tsx` | Radix dialog with a frosted panel, close button and enter/exit motion. It is used by every action dialog, which is the confirmation dialog for important actions |

## Page highlights

- **Dashboard:** greeting, an overview sentence built from live counts, a date-range control and a Register button. KPIs are 8 equal-height cards (2 columns on phones and tablets, 4 from 1280px), with the period figures in a separate strip. The analytics column (chart, coverage, priority, workload) and the alerts column (overdue alerts, status) stack independently, so neither stretches to match the other. Overdue alerts show reference, customer, status, priority, overdue time, escalation state and a review action.
- **Complaints:** pill quick filters, a search field with an icon, and a table with an explicit Open action. Below 768px, rows become touch-friendly cards. That is the technician workspace on phones.
- **Complaint details:** a frosted header with the reference, badges, four key facts (customer, system, technician, SLA due) and all permitted actions. The main column has the description, visit cards and the timeline. The side column has customer and site, a coverage summary (labour, parts and visit tiles), estimates, customer confirmation and assignment history.
- **Login:** split screen with an abstract floor-plan illustration, a show/hide password toggle, inline validation and a loading state.
- **Customers, systems, contracts, team, reports:** avatars, system-type icons, contract states (Active, Expires in N days, Upcoming, Expired) with dots, report-type picker and summary figures calculated only from the returned rows.

## How it was verified (in the build workspace)

- `npm install` could not run there, so `vite build` and ESLint **were not executed**. Run `npm run build` and `npm run lint` in `frontend/` before the demo.
- **Type check:** `tsc` (strict, with `noUnused*`) over all frontend files, with loose stand-ins for React, React Router and Radix types. 0 errors.
- **Rendered previews:** the real source was bundled with Bun, CSS was compiled with the real Tailwind v4 compiler, and pages were rendered in Chromium (Playwright) against a **mocked API** that follows `API_DOCUMENTATION.md`. Small stand-ins replaced React Router and Radix, which were not installable.
- **Sweep (repeated after the brand and sidebar pass):** 12 pages × 7 widths (1920, 1440, 1366, 1280, 1024, 768, 390) gave **0 horizontal overflow and 0 console errors**. That sweep found and fixed one real bug: a screen-reader-only table header label escaped the table's scroll container and widened the page by 373px at 1280px.
- These previews are not the real app. Tooltips and the real Radix behaviour (focus trapping, keyboard menus) were not exercised. Click through each role in the real app.

## Changed files

New: `frontend/src/components/icons.tsx`, `frontend/src/components/ComplaintTimeline.tsx`, `frontend/src/components/brand.tsx` (second pass), `DESIGN_SYSTEM.md`.
Profile feature: new `pages/ProfilePage.tsx`, `lib/avatar.ts`; changed `main.tsx` (route), `AppShell.tsx` (Account section, menu item, photo avatar), `shared.tsx` (`Avatar` shows photos), `lib/api.ts` (binary upload, delete, `assetUrl`), `lib/auth.tsx` (`updateUser`), `lib/types.ts`, `lib/format.ts` (shared role and availability labels), `icons.tsx` (camera, edit).
Third pass: `LoginPage.tsx` rebuilt, `brand.tsx` (new monogram and divider lockup, photo paths; the drawn residence was removed), `AppShell.tsx` (photo in sidebar), `icons.tsx` (mail, lock, logIn, monitorPlay, headset, hardHat), `index.css` (`.login-glass-card`), new `frontend/public/images/`.
Second pass also modified: `index.css` (sidebar gradient tokens, glass opacity, `.premium-sidebar`, `.metric-curve`), `AppShell.tsx`, `shared.tsx` (`MetricCard`), `icons.tsx` (KPI icons added, unused `sparkle` removed), `DashboardPage.tsx`, `LoginPage.tsx`.
Modified: `frontend/package.json` (adds `@fontsource-variable/inter`), `frontend/src/index.css`, `main.tsx`, `components/AppShell.tsx`, `components/shared.tsx`, `components/charts.tsx`, `components/ActionDialog.tsx`, `components/ui/primitives.tsx`, `components/ui/dialog.tsx`, and every page in `frontend/src/pages/`.
Removed: nothing that was referenced. Unused helper exports created during the redesign (`GlassCard`, `SectionHeader`, `FilterBar`) were deleted before commit.
