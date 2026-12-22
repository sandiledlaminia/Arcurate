# Arcurate HR & Payroll: Complete Project Guide

A learning-first guide to the current Arcurate application: its payroll engine, company and employee workflows, Firebase data model and security, calendar, self-service portal, user interface, testing, and known limitations.

**Last reviewed against the repository:** 2026-11-23

**Project maturity:** Learning build / prototype. Payroll uses editable ERS-based estimates; do not use its calculations to pay employees or file tax without professional verification.

`PROJECT-GUIDE.md` is the earlier foundation guide. It explains the original app and basic concepts, but describes an older version. This guide describes the current repository, not necessarily deployed Firebase rules or hosted app versions. Where this guide and the code differ, check the code.

## How to read this guide

- Start with sections 1–2 for the product overview and the safety warning.
- Read section 3 if you want to understand the pay-item model and calculation sequence.
- Read section 5 for the design system and the aligned overview layouts.
- Use sections 6–8 as a map to technical concepts, routes, and stored data.
- Read sections 15–18 for the calendar, employee portal, workflows, and security model.
- Use sections 9–14 for troubleshooting, verification, limitations, roadmap, and commands.
- Finish with section 19 for guided exercises and a glossary.
- Paths such as `app/portal/page.tsx` are relative to `apps/web`.

---

## Contents

1. [What the application is now](#1-what-the-application-is-now)
2. [Corrections to the earlier guide](#2-corrections-to-the-earlier-guide)
3. [Pay items and payroll calculation](#3-pay-items)
4. [ERS and ENPF research notes](#4-ers-and-enpf-research-notes)
5. [The Arcurate design system and application shells](#5-the-ui-redesign-arcurate)
6. [New concepts and how the parts fit together](#6-new-concepts)
7. [Updated folder map and routes](#7-updated-folder-map-and-routes)
8. [Current Firestore and Storage data model](#8-current-firestore-and-storage-data-model)
9. [Troubleshooting](#9-troubleshooting)
10. [Decisions log](#10-decisions-log)
11. [Verification and testing](#11-verification-and-testing)
12. [Current limitations and safety notes](#12-current-limitations-and-safety-notes)
13. [Roadmap](#13-roadmap)
14. [Useful commands](#14-useful-commands)
15. [Split-pane calendar and shared agenda](#15-split-pane-calendar-and-shared-agenda)
16. [Employee self-service portal](#16-employee-self-service-portal)
17. [End-to-end user workflows](#17-end-to-end-user-workflows)
18. [Security model explained](#18-security-model-explained)
19. [Learning exercises and glossary](#19-learning-exercises-and-glossary)

---

## 1. What the application is now

Arcurate is a multi-company HR and payroll web application. A company account manages its employee records, recurring pay items, monthly payroll runs, leave requests, and company events. Each employee can activate a verified account to submit leave and see only their own finalized payslips.

| Area | Current behavior |
|---|---|
| Company accounts | Create a company and its owner membership, then sign in to a protected dashboard. |
| Employees | Add and search employee profiles, store an optional profile photo, set a work email, activate/deactivate a profile, and manage recurring pay items. |
| Payroll | Preview calculations for active employees, finalize one run per month, and save immutable payslip snapshots. |
| Employee portal | Employees activate by verified work email, request leave, follow review status, and receive finalized payslips in real time. |
| Leave review | Company users with the HR or owner role can approve or decline pending requests. |
| Calendar | Month/week calendar, events, public holidays, training, leave-day visualization, and selected-day/upcoming/monthly agenda cards. |
| Overview agenda | The admin overview and employee portal overview share the same agenda component and aligned two-column layout. |
| Theme and typography | Inter is the app font; the Arcurate wordmark uses Plus Jakarta Sans Bold. Light/dark themes use a neutral palette and square corners. |

### Critical payroll safety statement

`domain/payroll/exampleRates.ts` supplies editable ERS-based default rates and the 2026 ENPF ceiling. New payslips are marked as estimates; older example-rate payslips retain their warnings. This is not a validated Eswatini payroll system. Before real use, a qualified local payroll practitioner must verify the tax tables, provident-fund rules, payslip content, statutory reporting, and payment process against official current sources. See the [payroll notes](README.md#payroll-estimates) for sources, limitations, and settings migration.

### Current implementation at a glance

- **Web framework:** Next.js 16 App Router, React 19, and TypeScript.
- **Styling:** Tailwind CSS 4 plus shared custom theme variables in `app/globals.css`.
- **Identity and data:** Firebase Authentication, Cloud Firestore, and Firebase Storage.
- **Development data:** Both apps connect to the configured live Firebase project, including in development. There is no app-level emulator switch.
- **Tests:** Vitest covers payroll arithmetic, calendar date counting, and PDF creation.
- **Money:** Stored as integer cents of Emalangeni; formatted for people only at the UI boundary.

---

## 2. Corrections to the earlier guide

The earlier `PROJECT-GUIDE.md` is useful for foundational ideas, but it was written when the app was much smaller. Read this section before using its older file maps or "not done" lists.

- **App name:** The current name is **Arcurate**. `ebox` remains the web package name and the `ebox-theme` browser preference key.
- **Tests:** Run `npm test` for the current results; test counts change as the project evolves.
- **Typography:** Inter is loaded and used throughout the app. Plus Jakarta Sans Bold is reserved for the lowercase Arcurate wordmark. Space Mono is not the current font.
- **Dashboard:** The authenticated dashboard shell owns navigation, page title, theme switch, company identity, and logout. `/dashboard` itself is an overview, not the old login/company-name page.
- **Payroll input:** `calculatePayslip` receives a basic salary and recurring `items`; it calculates gross pay. The old `grossCents`-only engine interface is obsolete.
- **Icon library:** The project uses `lucide-react` for all icons except the logo mark, which stays on `iconsax-react` (`HierarchySquare3`).
- **Employee portal:** `/activate`, `/portal`, `/portal/leave`, and `/portal/payslips` now exist. Portal activation, leave submission/review, payslip access, and real-time updates are implemented.
- **Calendar:** `/dashboard/calendar` is now an interactive HR event calendar. Leave requests are represented as date ranges; approved and pending requests are visible, and declined requests are excluded from the agenda.
- **Dashboard alignment:** Both overview pages use matching left/right section headings and start their primary cards at the same vertical position. The admin page uses the same standard right-side content gutter as the employee portal; it does not extend the agenda cards to the viewport edge.
- **What remains a placeholder:** Documents, Recruitment, and Performance have navigation routes, but currently show placeholder content. Settings now includes company profile, payroll assumption, calendar preference, and appearance controls. Attendance is not implemented; therefore the dashboard's Present today value intentionally displays an em dash.

---

## 3. Pay items

### 3.1 The idea

Pay items repeat every month:

| Kind | Example | Effect |
|---|---|---|
| Earning, taxable | Transport allowance, overtime | Adds to gross **and** taxable pay |
| Earning, not taxable | Uniform allowance | Adds to gross only |
| Deduction, after tax | Loan repayment | Reduces net pay, not taxable pay |
| Allowable deduction | Qualifying pension contribution | Reduces taxable pay and net pay; mark it only when allowed by ERS |

Stored as a `payItems` array on the employee document:

```
{ name: "Transport allowance", kind: "earning", taxable: true, amountCents: 100000 }
```

Why an array: the list is small and always read together with the employee. The trade-off is that security rules cannot check each item inside it (section 3.4).

Two payroll rules are **not known** for Eswatini, so they are settings, not hidden assumptions:

1. Whether each type of allowance is taxable (the per-item `taxable` flag).
2. Whether the provident fund is calculated on basic salary or on all earnings (`contributionBase`).

Confirm both with ERS and ENPF (section 4).

### 3.2 The engine (`lib/payroll/`)

**`types.ts`** gained `PayItemLine`, and the input and output types changed:

- `PayslipInput` now has `basicCents`, `items`, and `contributionBase: "basic" | "gross"` (replacing `grossCents`).
- `Payslip` now reports the pieces: `basicCents`, `extraTaxableEarningsCents`, `extraNonTaxableEarningsCents`, `grossCents`, `taxableCents`, `payeCents`, `employeeContributionCents`, `employerContributionCents`, `otherDeductionsCents`, `netCents`, `employerCostCents`, and `lines` (a copy of the items, so each payslip is a full snapshot).

**`engine.ts`**: only `calculatePayslip` changed. It now follows five steps that mirror a payslip worked out by hand:

1. Sort the items into three piles (taxable earnings, non-taxable earnings, deductions) and add each pile.
2. Gross = basic + both earning piles.
3. The provident fund base is basic or gross, depending on `contributionBase`.
4. Taxable pay = basic + taxable earnings - explicitly allowable deductions (minus the employee contribution if `contributionReducesTaxable` is true), with a floor of zero.
5. PAYE from taxable pay. Net = gross - PAYE - employee contribution - other deductions.

The other engine helpers work as follows:

- `calculateAnnualTax` applies a progressive table. It taxes each slice of annual income at that slice's rate; it does not tax the whole salary at the highest rate reached. A bracket's `upTo` value is the annual upper limit in cents, and `null` means the last bracket has no limit.
- `calculatePaye` multiplies taxable pay per period by `periodsPerYear`, calculates annual tax, subtracts the annual rebate without letting tax go below zero, divides back into a per-period amount, and rounds to cents.
- `calculateContribution` applies the configured rate to the lower of the contribution base and the monthly ceiling. A `null` ceiling means uncapped. The result is rounded to a whole cent.
- The engine stores money as integers and rounds at the calculation boundaries. Formatting into `E 1,234.56` happens in the screens/PDF helper, not inside the calculation engine.

**`exampleRates.ts`** supplies `contributionBase` (default `"basic"`, to be confirmed).

The defaults use 20%, 25%, 30% and 33% bands, an E8,200 ordinary annual rebate, and 5% employee and employer contributions capped at an E4,300 monthly wage base for 2026. The default basic-salary base needs confirmation. Employee ENPF reduces taxable pay by default, with a switch for the ERS calculator's observed treatment.

#### Worked example: E10,000 monthly basic salary

Assume the default settings, no other pay items, and that ENPF applies:

1. Employee and employer ENPF are each 5% of the E4,300 capped base:
   **E215** each.
2. With the ERS guide treatment enabled, monthly taxable pay is
   E10,000 - E215 = **E9,785**, or E117,420 annualized.
3. Annual tax before rebate is 20% of E100,000 plus 25% of E17,420:
   E20,000 + E4,355 = E24,355. After the E8,200 rebate, it is E16,155.
4. Monthly PAYE is **E1,346.25**. Estimated net pay is E10,000 - E215 -
   E1,346.25 = **E8,438.75**; estimated employer cost is E10,215.

With the ENPF tax deduction switch **off**, taxable pay is E10,000 and PAYE
is **E1,400**, matching the observed ERS calculator result for this case.
The calculator displayed E215 ENPF but did not subtract it in the observed
tax result. The application still calculates employee and employer ENPF
separately. This example does not validate eligibility or other reliefs.

**`engine.test.ts`** tests the original illustrative rates as well as ERS calculator samples and guide-mode ENPF. The following cases use the illustrative test table, not the current defaults:

| Case (E10,000 basic) | Expected |
|---|---|
| No items | PAYE 1,166.67, net 8,733.33 |
| + E1,000 taxable allowance | gross 11,000.00, PAYE 1,366.67, net 9,533.33, employer cost 11,100.00 |
| + E500 non-taxable allowance | taxable pay unchanged, PAYE unchanged |
| + E500 deduction | PAYE unchanged, net reduced by exactly E500 |
| Contribution on basic vs gross (E1,000 basic + E500 allowance) | 50.00 vs 75.00 |

Good tests assert both what changes and what stays the same (for example, that a non-taxable allowance leaves PAYE untouched).

### 3.3 Screens

**New page: `app/dashboard/employees/[empId]/page.tsx`**

Shows one employee and manages their pay items.

- Uses `onSnapshot` on a **single document** (not a list), so the page updates when an item is added.
- Adds items with `updateDoc(..., { payItems: arrayUnion(item) })` and removes with `arrayRemove(item)`. These ask the server to add or remove an item, which is safer than reading the list, changing it in the browser and writing it back (two editors cannot overwrite each other). Quirk: `arrayUnion` ignores an item identical to one already present.
- The form distinguishes taxable and non-taxable earnings, after-tax deductions, and deductions marked `reducesTaxable`. The latter should be used only for allowable deductions.
- Uses `useParams()`, so it is wrapped in `<Suspense>` (default export wraps the real component).
- The employee list opens a selected-employee detail panel; its **Manage pay items** button opens this page.

**Payroll page (`app/dashboard/payroll/page.tsx`)** now passes `basicCents`, `items` and `contributionBase` to the engine. The items are filtered first:

```tsx
items: (emp.payItems ?? []).filter(
  (item) => Number.isInteger(item.amountCents) && item.amountCents >= 0
),
```

`?? []` handles employees with no items. The filter is a **second line of defence**, because rules cannot check inside the list. When a rule cannot protect you, check the data where it is used.

**Payslip page** shows each saved line (earnings under Earnings, deductions under Deductions). It still does **no calculation**, only displays the saved snapshot. Payslips saved before this change have no `basicCents` or `lines`, so the code falls back: `slip.basicCents ?? slip.grossCents` and `slip.lines ?? []`. Whenever you add fields to saved data, old records will not have them, so the code reading them must cope.

### 3.4 Security rules

Added to `firestore.rules`:

```
function validPayItems() {
  let d = request.resource.data;
  return !('payItems' in d)
    || (d.payItems is list && d.payItems.size() <= 30);
}
```

`validEmployee()` now ends with `&& validPayItems()`. Meaning: `payItems` may be absent (older employees), but if present it must be a list of at most 30.

**Limit:** rules cannot loop, so they cannot check that each item has a sensible name or a non-negative integer amount. The page validates, and the payroll page filters. Real protection comes later from server-side validation.

### 3.5 Manual test

Payroll results depend on the saved settings and selected deduction treatment; verify each period's assumptions before comparing a preview.

---

## 4. ERS and ENPF research notes

The defaults use the [ERS PAYE quick guide](https://www.ers.org.sz/IncomeTax/Paye)
(whose table is labelled 2013/14) and the [ENPF 2026 notice](https://enpf.co.sz/).
The [ERS calculator](https://www.ers.org.sz/Calculator) was also tested.
The notes below include older secondary research and unverified claims; they
are questions to check, not authoritative rules. Have a local payroll
practitioner confirm current requirements before paying anyone.

### 4.1 What the searches suggested

- **PAYE bands:** one summary of the ERS website lists four bands from 20% to 33%, a yearly rebate of E8,200 and an effective tax-free threshold of E41,000. The same summary notes the ERS rates page shows no year and its PAYE guide labels the table 2013/2014. Another source lists a 0% band up to E70,000 and a 10% band, so summaries conflict. (My own check: 20% of E41,000 is E8,200, so the rebate and threshold agree.)
- **Income Tax Amendment Act 2023**, effective 1 July 2024: brackets reportedly unchanged, top rate 33% over E200,000, and a higher deduction for approved pension fund contributions.
- **August 2025:** a payroll vendor published "PAYE calculation changes". The details were not visible. Read what changed.
- **Budget 2026/27:** reportedly no proposed changes to statutory payroll calculations.
- **Filing:** PAYE returns reportedly due by the 7th of the following month. Tax year July to June per two sources, April to March per one. Confirm.
- **ENPF 2026:** monthly wage ceiling E4,300, maximum total contribution E430 split E215 employee and E215 employer, at 5% each. (For comparison, 2025 was E200 each.) The ceiling rises in phases over five years from January 2025, so it changes every January.
- **ENPF coverage:** citizens only. Casual employees and excepted employment are excluded.
- **Part-time employees:** ERS reportedly has separate part-time rates, with rebates not applied.
- **Pension deduction:** one source mentions a limit of 15% of taxable income when pension and retirement annuity contributions are combined.
- The ERS calculator's observed monthly results include E1,400 on E10,000
  and E2,775 on E15,000, with no other inputs. Its ENPF treatment differs
  from the guide; see the worked example above.

The default 2026 ceiling is E4,300; settings must be reviewed for other years.

### 4.2 What to collect from ERS

1. Current PAYE table, with tax year and effective date.
2. Rebates, including any extra ones (one source mentions an extra rebate for people over 60).
3. The exact monthly method (annualise or not), including the August 2025 change.
4. Which allowances and benefits are taxable.
5. Whether pension or provident contributions reduce taxable pay, and any cap.
6. Rules for part-time staff, bonuses, overtime, termination pay.
7. Filing details: return format, due date, annual reconciliation, tax year dates.

### 4.3 What to collect from ENPF

1. The current public notice: this year's ceiling and the schedule through 2029.
2. Rates for each side, and whether it is a flat 5% below the ceiling.
3. Who is covered.
4. What counts as "wages": basic only, or including allowances and overtime (this is our `contributionBase` setting).
5. How monthly remittance works, plus employer and member numbers.

### 4.4 What this changes in the design (planned, not built)

- Rates need **effective dates** (the ENPF ceiling changes every January).
- Employees need new fields: **ENPF-eligible** (citizen or not) and **full-time or part-time**.
- We may need a **cap** on how much of the contribution reduces taxable pay.
- Keep a source log: each figure with its source document, retrieval date and effective date.

### 4.5 Sources used (secondary, not official)

- Teamed, Eswatini payroll tax: https://www.teamed.global/country-hiring-guides/eswatini/tax-and-payroll.md
- AfroTools, Eswatini employer payroll compliance 2026: https://afrotools.com/blog/eswatini-employer-payroll-compliance-2026/
- PaySpace, ENPF limit 2025: https://support.payspace.com/portal/en/kb/articles/eswatini-increase-in-enpf-maximum-wage-limit-effective-1-january-2025
- PaySpace, Budget 2026/27: https://support.payspace.com/portal/en/kb/articles/eswatini-budget-speech-2026-2027
- Rivermate, Eswatini taxes: https://www.rivermate.com/guides/eswatini/taxes

---

## 5. The UI redesign (Arcurate)

### 5.1 Design rules

- **App name: Arcurate.** Defined once in `lib/config.ts` as `APP_NAME`.
- **All-square design.** No rounded components, corners sharp always.
- **Thin borders instead of soft shadows.**
- **Typography:** Inter across the app; the lowercase Arcurate wordmark uses Plus Jakarta Sans ExtraBold at a 32px size to visually match the 24px logo mark.
- **Icons: Iconsax** (`iconsax-react`).
- **Colours:** theme-aware neutral grey palette with a violet logo mark. Theme colours live in `app/globals.css`.
- **Photos:** employee photos are optional. An avatar shows the stored profile photo when one exists and initials otherwise.
- **Responsive layouts:** navigation becomes a compact menu on narrow screens; overview content stacks on narrow screens and uses a 70/30 master-detail grid at the `lg` breakpoint.

### 5.2 How "always square" is enforced

`app/globals.css` includes this global rule:

```css
/* Arcurate design rule: every corner is square, always. */
*,
*::before,
*::after {
  border-radius: 0 !important;
}
```

`*` matches every element and `::before` and `::after` match the extra pieces browsers generate. `!important` makes it win over any other style, including Tailwind's `rounded-*` classes. Older pages still contain some `rounded` classes; the global rule makes their corners square anyway. Remove obsolete classes as pages are restyled. The trade-off is intentional: an exception cannot be made for one element without changing the rule.

### 5.3 Important UI files

**`lib/config.ts`**: exports `APP_NAME`.

**`components/ui.tsx`**: shared building blocks, so the look can be changed in one place:

| Export | What it is |
|---|---|
| `buttonPrimary`, `buttonSecondary` | Class strings for buttons. Use as `className={buttonPrimary}` on a `<button>` or `<Link>` |
| `Card` | Theme-aware surface with a thin border and standard inner spacing |
| `StatCard` | Summary box with a theme-colored icon square, label, value, and note |
| `Avatar` | Square containing a profile photo or the person's initials |
| `Badge` | Small bordered label such as "Active" (green or gray) |
| `Field` | Accessible label, optional hint, and a form control |
| `buttonBack` | Shared secondary-button style for returning to a parent screen |

**`app/dashboard/layout.tsx`**: a file named `layout.tsx` wraps every page in its folder and the folders beneath it. This one provides:

- It waits for Firebase Authentication, reads `users/{uid}`, and sends employee-linked accounts to `/portal`. Company accounts get the dashboard shell.
- A fixed desktop sidebar with Arcurate branding and grouped navigation: Overview, People, Operations, and Company.
- A mobile slide-over menu; the desktop sidebar appears from the `md` breakpoint (768px) upwards.
- A top bar with the current route title, calendar shortcut, theme toggle, and company avatar. Company name and account email appear in the sidebar footer.
- Active navigation styling based on `usePathname()`.
- A shared `.gutter` wrapper for page content. Its left and right insets match the top bar and avoid content touching the viewport edge.

**`app/dashboard/page.tsx`**: the company overview. It listens to the tenant's employee collection and shows total, active, and inactive counts. "Present today" is intentionally `—` because there is no attendance system. The left column also has links to employee management and payroll; the right column has the current agenda.

**`app/portal/page.tsx`**: the employee overview. Leave and payslip shortcut cards are on the left; the employee's personal calendar agenda is on the right.

**`app/layout.tsx`**: loads Inter and Plus Jakarta Sans using `next/font/google`, sets browser metadata from `APP_NAME`, and runs an early theme script to avoid a flash of the wrong theme.

**`app/globals.css`**: defines theme tokens, form styles, responsive gutters, print colors, and the global square-corner rule. `ThemeToggle` changes the `data-theme` attribute and saves the choice in browser `localStorage` under `ebox-theme`. Dark mode is the default when no `light` choice is saved.

The main CSS tokens are `--bg` (page), `--surface` (cards and headers), `--line` (borders), `--text`, `--muted`, `--accent`, `--ok`, and `--danger`. Components use classes such as `bg-page`, `bg-surface`, `border-line`, `text-main`, and `text-muted`, so switching themes changes the tokens rather than requiring two copies of every component. The shared `.gutter` is 24px on narrow screens and 32px from `md` (768px) upwards.

### 5.4 Dashboard and portal alignment

The two overview pages use the same layout idea, not just the same agenda cards:

1. A page-level grid has a wide content column and a narrower agenda column: `minmax(0, 7fr)` and `minmax(18rem, 3fr)`.
2. The grid switches to two columns at Tailwind's `lg` breakpoint (1024px). Below that, the columns stack in normal reading order.
3. Each column begins with a heading section: a small eyebrow label, a large heading, and a one-line description.
4. The left and right heading sections use the same vertical spacing. Their main content therefore begins at the same row: employee shortcut cards line up with the first agenda card on `/portal`; dashboard stats line up with the first agenda card on `/dashboard`.
5. The agenda cards stay inside the page's normal right gutter. The dashboard page uses `w-full max-w-none`; it does not use a negative right margin to push cards against the viewport edge.

In the employee portal the headings are **Welcome, {first name}** and **Current Agenda**. In the admin dashboard they are **Workforce overview** and **Current Agenda**. Keeping the title outside `CalendarAgendaSidebar` lets the shared component focus on agenda data while each page controls its own page-level heading.

The dashboard's left column contains four stat cards and a Quick actions card. The portal's left column contains Request time off and View payslips cards. The agenda cards sit in the right column on both pages.

### 5.5 Iconsax usage

Package: `iconsax-react` (already installed in this project). Icons are components with `size`, `color` and `variant` props (`Linear`, `Outline`, `TwoTone`, `Bulk`, `Broken`, `Bold`).

Icons in use include `Element3` (dashboard), `People` (users), `Wallet2` (payroll), `Calendar`, `DocumentText`, `Clock`, `Briefcase`, `ChartSquare`, `Setting2`, `HierarchySquare3` (logo), `Logout`, `HambergerMenu` (spelled that way in the pack), `ProfileTick`, and `ProfileDelete`. If an import shows a red error, the name differs in the pack: browse https://iconsax-react.pages.dev, find the closest icon and swap the name in that import line.

**Project rule: always pass `color="currentColor"`.** This makes each SVG icon inherit the CSS text color of its parent, so icons remain visible in both light and dark themes. It is an explicit, consistent project convention.

### 5.6 Current UI coverage

Implemented screens include the company dashboard, employee list and detail, payroll preview and run history, company leave review, calendar, employee activation, portal overview, employee leave requests, employee payslips, login, and sign-up.

The Documents, Recruitment, and Performance routes currently use a shared placeholder component. Settings is an operational page with role-aware company profile, payroll assumption, calendar preference, and personal appearance controls. Attendance is not implemented. The home route `/` redirects to company signup.

---

## 6. New concepts

| Concept | Meaning |
|---|---|
| **Layout (`layout.tsx`)** | Wraps every page beneath its folder. Receives `children` (the current page). Stays mounted while you navigate. |
| **Props and `children`** | Inputs a component receives, like function arguments. `children` is whatever is placed between its tags. |
| **`??` (nullish coalescing)** | "Use the left value, or the right one if the left is empty." Used for `emp.payItems ?? []`. |
| **`arrayUnion` / `arrayRemove`** | Firestore commands to add to or remove from a list on the server, safely. |
| **`updateDoc` vs `setDoc`** | `updateDoc` changes only the fields you give. `setDoc` and `batch.set` replace the whole document. |
| **Defensive checks** | Validate data where it is used when rules cannot protect it (the `.filter` on pay items). |
| **Backward-compatible reading** | Old saved records lack new fields, so code reading them needs fallbacks (`?`, `??`). |
| **Tailwind full class names** | Tailwind finds classes by scanning for complete strings. Never build one by joining pieces (`bg-${tone}-50` will not work). Write each full class out. |
| **Responsive prefix `md:`** | Applies from 768px width upwards. `hidden md:block` is hidden on small screens and shown on large ones. |
| **`print:` prefix** | Applies only when printing. Put `print:hidden` on a wrapper element, not on an element that also uses `hidden` or `md:block`, because two display utilities on one element can conflict. |
| **`sticky top-0 h-screen`** | Keeps the sidebar in place while the page scrolls. |
| **Hydration** | Next.js builds a page on the server, then React rebuilds it in the browser and compares. A mismatch triggers a warning. |

### A typical data page, from sign-in to screen

Most company pages follow this sequence:

1. `onAuthStateChanged` waits for Firebase to report the current signed-in user.
2. The page reads `users/{uid}` to find that user's tenant ID. A company page should not accept a tenant ID typed into the URL as authority.
3. It reads or subscribes under `tenants/{tenantId}/...`. Firestore rules independently verify access to that path.
4. A one-time `getDoc`/`getDocs` read is appropriate for a value that does not need to update immediately. An `onSnapshot` listener is used for lists or pages that should react to live changes.
5. A form validates input for helpful feedback, then sends a Firebase write. Rules validate permission and critical shape again on the server.
6. On success, the UI either shows a confirmation or updates from the Firestore listener. On failure it displays an error rather than showing a success-shaped fallback.
7. An effect cleanup calls every unsubscribe function so old listeners do not keep running after the page changes.

This is a common pattern, not a requirement that every page use identical code. For example, the portal shell loads a user, an employee, and a tenant; the payroll engine itself needs no Auth or database access.

---

## 7. Updated folder map and routes

```
apps/web/
├── app/
│   ├── layout.tsx                         Root font, metadata, theme initialization
│   ├── globals.css                        Theme tokens, forms, gutters, square corners
│   ├── page.tsx                           Public home route (/)
│   ├── signup/page.tsx                    Create a company and its owner
│   ├── login/page.tsx                     Sign in and route by account type
│   ├── activate/page.tsx                  Verify and link an employee account
│   ├── portal/
│   │   ├── layout.tsx                     Employee identity and navigation shell
│   │   ├── page.tsx                       Overview, shortcuts, personal agenda
│   │   ├── leave/page.tsx                 Request leave and follow status
│   │   └── payslips/page.tsx              Live finalized-payslip list and downloads
│   └── dashboard/
│       ├── layout.tsx                     Company shell, route titles, navigation
│       ├── page.tsx                       Workforce overview and company agenda
│       ├── calendar/page.tsx              Month/week HR calendar and event form
│       ├── leave/page.tsx                 Review pending leave requests
│       ├── employees/
│       │   ├── page.tsx                   Search, create, select, and manage employees
│       │   └── [empId]/page.tsx           Manage recurring pay items
│       ├── payroll/
│       │   ├── page.tsx                   Preview and finalize one monthly run
│       │   └── [period]/
│       │       ├── page.tsx               Payslip list for a finalized run
│       │       └── [empId]/page.tsx       Payslip detail, print, and PDF
│       ├── documents/page.tsx             Placeholder
│       ├── performance/page.tsx           Placeholder
│       ├── recruitment/page.tsx            Placeholder
│       └── settings/page.tsx              Company, payroll, calendar, and appearance settings
├── components/
│   ├── ui.tsx                              Shared cards, fields, buttons, badges, avatars
│   ├── ThemeToggle.tsx                     Persistent light/dark switch
│   ├── EmployeePortalLayout.tsx            Employee context and portal shell
│   ├── CalendarAgendaSidebar.tsx            Selected day, upcoming, monthly totals
│   └── PlaceholderPage.tsx                  Shared not-yet-built route content
├── hooks/
│   └── useCalendarAgenda.ts                 Live calendar subscriptions and local today
├── lib/
│   ├── config.ts                            APP_NAME
│   ├── firebase.ts                          Auth, Firestore, Storage clients
│   ├── calendar.ts                          Date keys, event types, leave-day arithmetic
│   ├── calendar.test.ts                     Leave range and leap-year tests
│   ├── payroll/settings.ts                  Validated default and saved payroll settings
│   ├── payroll/settings.test.ts             Payroll settings parsing and validation
│   └── payroll/
│       ├── types.ts                         Payroll input/output types
│       ├── engine.ts                        Pure calculation functions
│       ├── engine.test.ts                   Payroll math and calculator samples
│       ├── exampleRates.ts                  Editable ERS-based default assumptions
│       ├── downloadPayslip.ts                PDF generation and browser download
│       └── downloadPayslip.test.ts           PDF smoke test
├── firestore.rules                          Firestore authorization and validation
├── firestore.indexes.json                   Compound query indexes
├── storage.rules                            Employee photo authorization and limits
└── firebase.json                            Firebase rules and indexes configuration
```

### Route map

| Route | Who uses it | Purpose |
|---|---|---|
| `/` | Anyone | Redirects to company signup |
| `/signup` | New company owner | Create a Firebase login and company |
| `/login` | Existing user | Sign in; employee-linked users go to `/portal`, company users to `/dashboard` |
| `/activate?tenantId=…&employeeId=…` | Employee | Create/sign in to an account and verify the profile work email |
| `/dashboard` | Company users | Employee counts, workforce overview, quick actions, current agenda |
| `/dashboard/employees` | Owner, payroll, HR | Add/search/select employees, profile details, photos, activation link |
| `/dashboard/employees/{empId}` | Owner, payroll, HR | Add/remove recurring allowances and deductions |
| `/dashboard/payroll` | Owner, payroll | Choose a month, preview totals, finalize the payroll run |
| `/dashboard/payroll/{period}` | Owner, payroll | List payslips in a finalized monthly run |
| `/dashboard/payroll/{period}/{empId}` | Owner, payroll | Read, print, or download one saved payslip |
| `/dashboard/leave` | Owner, HR | Review, approve, or decline employee requests |
| `/dashboard/calendar` | Company users with access | View events and leave in month/week format; add calendar events |
| `/dashboard/documents`, `/dashboard/recruitment`, `/dashboard/performance` | Company users | Placeholder pages; not implemented modules yet |
| `/dashboard/settings` | Company users | Edit allowed company profile, payroll, calendar, and personal theme settings |
| `/portal` | Linked, active employee | Employee overview and personal agenda |
| `/portal/leave` | Linked, active employee | Submit and track the employee's own leave requests |
| `/portal/payslips` | Linked, active employee | View finalized personal payslips and download PDFs |

---

## 8. Current Firestore and Storage data model

```
users/{uid}
  company account: tenantId, email
  employee account: tenantId, employeeId, email

tenants/{companyId}
  name, ownerUid, createdAt
  contactEmail (optional), contactPhone (optional), address (optional)
  members/{uid}
    email, role, createdAt
  settings/payroll
    schemaVersion, three annual tax-band limits/rates, top tax rate, annual rebate,
    employee/employer contribution rates and monthly ceilings,
    contributionBase, contributionReducesTaxable, updatedBy, updatedAt
  settings/calendar
    weekStartsOn (0 Sunday | 1 Monday),
    includeWeekendsInLeaveDayCount, updatedBy, updatedAt
tenants/{companyId}/employees/{employeeId}
  fullName, email, idNumber, jobTitle, startDate ("YYYY-MM-DD"),
  basicSalaryCents (integer), status ("active" | "inactive"), createdAt
  photoUrl (optional URL)
  payItems (optional list, rule limit 30):
    { name, kind: "earning" | "deduction", taxable: boolean,
      reducesTaxable: boolean (optional), amountCents: integer }

tenants/{companyId}/payRuns/{period}
  period ("YYYY-MM"), status ("finalized"), ratesVersion, employeeCount,
  calculationSettings (immutable payroll assumption snapshot),
  totalGrossCents, totalPayeCents, totalEmployeeContributionCents,
  totalNetCents, totalEmployerCostCents, createdBy, createdAt
  payslips/{employeeId}
    employeeId, tenantId, period, fullName, jobTitle,
    basicCents, extraTaxableEarningsCents, extraNonTaxableEarningsCents,
    grossCents, taxableCents, payeCents,
    employeeContributionCents, employerContributionCents,
    otherDeductionsCents, netCents, employerCostCents,
    lines (copy of the pay items), ratesVersion, createdAt

tenants/{companyId}/leaveRequests/{requestId}
  employeeId, employeeName, requestedBy, leaveType, startDate, endDate,
  reason, status ("pending" | "approved" | "declined"), createdAt
  attachment (optional metadata), reviewedBy, reviewedAt (added on review)

tenants/{companyId}/calendarEvents/{eventId}
  title, category ("company" | "holiday" | "training"),
  startDate, endDate, description, createdBy, createdAt

Firebase Storage:
  tenants/{companyId}/employees/{employeeId}/profile-photo
  tenants/{companyId}/employees/{employeeId}/leave-attachments/{requestId}/attachment
  tenants/{companyId}/branding/logo
```

### Understanding the paths

- `users/{uid}` is the link between a signed-in Firebase Authentication user and their app identity. Company accounts carry a tenant; employee accounts carry both a tenant and employee ID.
- A `tenant` is one company. Its `members` and business data live beneath its tenant document, keeping company data partitioned by path.
- `employees/{employeeId}` is the current profile. A finalized payslip copies the employee's name, job title, and pay values, so it remains a historical snapshot if the profile later changes.
- A `payRun` uses a month-like ID such as `2026-11`. Its `payslips` subcollection is keyed by employee ID. The parent run and child slips are written in one Firestore batch.
- Payroll settings are stored under the tenant, not in browser storage. Missing or legacy three-band settings use the new estimate defaults; saving writes the new format. Each new run copies its settings into its immutable parent document; changing settings later does not rewrite a finalized run.
- Calendar preferences are tenant-wide and read by both the company calendar and employee overview. They control the first weekday and whether monthly agenda counts include weekends; the latter affects summary counts only, not request approval or leave balances.
- Leave and event dates are stored as `"YYYY-MM-DD"` strings. This format sorts chronologically as text and avoids accidentally shifting a date when parsed as UTC.
- Money fields ending in `Cents` are integer minor units. `basicSalaryCents: 2500000` represents E25,000.00.
- Employee profile photos are stored in Firebase Storage; the employee document stores only the photo download URL.

Older payslips may not contain the newer `basicCents`, `lines`, `tenantId`, or `period` fields. Rendering code uses fallbacks for missing calculation fields. When a company copies an employee's activation link, the employee management page prepares matching older finalized payslips by adding only the missing `tenantId` and `period` metadata. It does not recalculate or replace historical amounts.

---

## 9. Troubleshooting

**Hydration error: "A tree hydrated but some attributes of the server rendered HTML didn't match" (shows `webcrx-bridged` and `webcrx` on `<html>`)**
- *Cause:* not your code. A browser extension added attributes to `<html>` before React checked it. The diff shows attributes you never wrote.
- *Confirm:* open the app in an incognito window with extensions disabled. If the error disappears, it is an extension.
- *Fix:* `app/layout.tsx` already has `suppressHydrationWarning` on `<html>`. It silences differences on that element's own attributes only; it is not a general way to hide real hydration bugs in page content.
- *Lesson:* if the mismatched values are ones you never wrote, suspect an extension. If your code computes them (like `new Date()`), fix your code.

**Dashboard shows no sidebar, header or logout button**
- *Likely cause:* `app/dashboard/layout.tsx` is not being applied.
- *Check:* the file sits directly beside `dashboard/page.tsx` (not inside `employees` or `payroll`), is named exactly `layout.tsx`, and the dev server was restarted. A useful test: open `/dashboard/employees`. If the sidebar appears there but not on the dashboard, the file landed in the wrong folder.
- *Current status:* the shared dashboard layout is implemented. If it disappears only for an employee account, that is intentional: the layout sees `employeeId` in `users/{uid}` and routes that account to `/portal`.

**Icons show as empty squares (Iconsax)**
- *Fix:* pass `color="currentColor"` on every Iconsax icon so its SVG inherits the theme text color. This is the current convention in the app.

**Red mark on `payroll/page.tsx` after the engine change**
- *Cause:* the page still called the engine with the old `grossCents`.
- *Fix:* the four payroll page edits in section 3.3.

**Pay items do not appear on an old payslip**
- *Cause:* the payslip is a saved snapshot from before the item was added. A profile change never rewrites an earlier payslip.
- *Fix:* verify whether the item was on the employee before finalizing that month. Do not expect editing the employee profile to recalculate a finalized run.

**Employee sees no payslips, even after payroll was finalized**
- *Check:* the run status is `finalized`; the payslip has the correct `employeeId`; the employee email was verified and linked to the active employee record; and the payslip includes `tenantId` and `period`.
- *Why metadata matters:* the portal uses a collection-group query filtered by employee ID and tenant ID, then orders by period. Old slips may need their missing metadata prepared by copying the activation link from the employee profile.
- *Check indexes/rules:* confirm the collection-group payslip index exists and that the deployed Firestore rules match `firestore.rules`.

**"Missing or insufficient permissions" on a Firebase read/write**
- Check the signed-in account's `users/{uid}` record and the matching tenant/member or employee record.
- Confirm the operation's role is allowed by `firestore.rules`. Client-side visibility is not permission.
- For an employee, check verified email, the linked employee ID, matching tenant ID, and `status: "active"`.
- Check the browser console for the exact path/query. Firestore rules evaluate the query's potential result set; a broad query is not made safe just because the current data happens to belong to one person.

**"The query requires an index"**
- Firestore needs an index for a combination of filters and ordering. The error often provides a direct creation link.
- The expected indexes are checked into `firestore.indexes.json`. Deploy or load that file in the same Firebase project/emulator that is serving the app.

**Current date is one day off**
- Leave and calendar ranges are date-only strings. Avoid converting `"YYYY-MM-DD"` into a local date through `new Date(value)`; JavaScript treats that form as UTC in common environments.
- Use the helpers in `lib/calendar.ts`, which parse date keys at midday for display arithmetic, and use UTC day differences when counting inclusive days.
- For the current month, use local `getFullYear()` and `getMonth()`. Do not use `toISOString()` to decide which month it is in Eswatini (UTC+2).

**Employee portal says the profile is inactive or not linked**
- Confirm the `users/{uid}` record contains the correct `tenantId` and `employeeId`, and that the employee document exists with `status: "active"`.
- Activation only succeeds when the Auth email is verified and matches the work email saved on that employee record.

**Reminder of earlier rules:** every `page.tsx` needs one top-level `export default`. Pages that use `useParams()` need `<Suspense>`. Anything involving the current time goes in a `useEffect`.

---

## 10. Decisions log

| Date | Decision | Reason |
|---|---|---|
| 2026-11-11 | Pay items stored as an array on the employee | Small list, always read with the employee |
| 2026-11-11 | `taxable` flag per item, `contributionBase` as a setting | Eswatini rules not confirmed, so they are visible settings, not hidden assumptions |
| 2026-11-11 | Originally, deductions were after-tax only | Superseded: allowable deductions can now be marked as reducing taxable pay |
| 2026-11-11 | Rates to be effective-dated, with ENPF eligibility and employment type fields (planned) | ENPF ceiling changes yearly, ENPF covers citizens only, part-time rates differ |
| 2026-11-11 | Name: eBox (renamed to Arcurate on 2026-11-16) | Project name |
| 2026-11-11 | All-square design, thin borders, no soft shadows | Design direction |
| 2026-11-11 | Iconsax icons | Design direction |
| 2026-11-11 | Neutral grey theme with a violet logo mark | A restrained theme that works in both light and dark modes |
| 2026-11-11 | Global CSS rule for square corners | Guarantees the rule cannot be broken by a forgotten class |
| 2026-11-16 | Use Inter globally and Plus Jakarta Sans Bold only for the logo wordmark | Keeps application text readable while separating the brand mark |
| 2026-11-16 | Keep leave requests and calendar events in tenant-scoped Firestore collections | Both company and employee views can subscribe to the correct live data |
| 2026-11-16 | Shared agenda component, separate page headings | Keeps calendar behavior consistent while allowing each overview to explain its context |
| 2026-11-16 | Align the agenda header and first agenda card with the other overview column | Creates a common horizontal rhythm in both the admin and employee views |
| 2026-11-16 | Keep the normal right-side gutter on the admin dashboard | The agenda cards should align with the self-service portal rather than touch the viewport edge |
| 2026-11-16 | Store company payroll assumptions and calendar preferences under tenant settings | Controls apply company-wide, are rule-protected, and do not rewrite finalized payroll |

---

## 11. Verification and testing

The automated web suite includes:

- `domain/payroll/engine.test.ts`: arithmetic tests for graduated PAYE, calculator samples, rebates, contribution caps, deductions, and net pay.
- `domain/payroll/settings.test.ts`: tests default round-tripping, legacy replacement, tax-band ordering, allowed rates, and malformed saved settings.
- `lib/calendar.test.ts`: tests for inclusive month-overlap counts, declined-request exclusion, leap days, weekend policies, and calendar preference validation.
- `lib/payroll/downloadPayslip.test.ts`: PDF generation, warnings, and year-to-date aggregation.

Useful validation commands:

```powershell
npm test
npx tsc --noEmit
npm run lint -- app/dashboard/page.tsx app/portal/page.tsx
npm run build
```

Payroll calculation and settings tests run without Firebase. A separate
Firestore emulator can be configured explicitly for rules tests, but starting
one does not redirect either app to it. Review and test rules separately
before deploying; do not assume repository rules are already live.

The focused lint command is useful for validating a small change. A full-project lint run has previously reported baseline `no-explicit-any` and `react-hooks/set-state-in-effect` violations in route code; distinguish those existing findings from lint errors introduced by a new edit.

Automated tests do **not** prove the Firebase access model is safe. For permission behavior, configure a separate isolated Firebase Emulator test against a demo project and test both allowed and denied users and queries. A successful UI render is not a substitute for rules tests.

---

## 12. Current limitations and safety notes

These limitations apply even if a screen looks complete:

- **Payroll is an estimate.** PAYE and contribution settings must be confirmed for the selected period and checked by a qualified local payroll practitioner.
- **Payroll is calculated in the browser.** A user with the ability to alter the client could submit made-up values. Before real payroll, calculate and validate on a trusted server/Cloud Function and make Firestore accept only server-authorized results.
- **The payslip and tax workflow are not legally complete.** The app does not generate statutory returns or bank payment files and does not include verified year-to-date reporting.
- **Security rules require production review and deployment.** The repository contains rules and indexes, but production must have the correct deployed rules, indexes, Authentication settings, and Storage rules.
- **Employee information is sensitive.** The app can store national ID numbers, email addresses, photos, and salary data. Production needs a privacy, retention, access, backup, incident-response, and audit plan.
- **Pay items repeat every month.** One-off amounts (this month's overtime) need per-run adjustments.
- **Net pay can go negative** if deductions exceed what is left after tax. There is no warning yet.
- **Rules cannot validate individual pay items.** Only the payroll page's filter guards against bad items.
- **Allowance taxability and `contributionBase` are assumptions** until confirmed with ERS and ENPF.
- **No ENPF eligibility or full-time and part-time distinction yet.**
- **Employee portal activation links are shared manually.** There is no email invitation delivery.
- **Leave balances and accrual are not calculated.** The monthly agenda counter can count inclusive calendar days or weekdays-only according to the company preference. It does not subtract public holidays, detect overlapping requests, or maintain a leave entitlement ledger. This preference affects summary counts only.
- **Leave requests are not editable or deletable after submission.** A reviewer can approve or decline only a pending request; there is no audit history beyond reviewer ID and timestamp on the request.
- **Calendar events cannot currently be edited or deleted.** Creation is implemented; modification workflows are not.
- **Attendance is not implemented.** The dashboard cannot know who is present.
- **Role administration is incomplete.** Rules understand `owner`, `payroll`, and `hr`, but the sign-up flow creates an owner and there is no member invitation/role-management screen.
- **Documents, Recruitment, and Performance are placeholders.** Settings does not yet include team invitations, role management, email notifications, attendance, leave entitlement accrual, alternate currencies, or non-monthly payroll schedules.
- **The current employee payroll batch supports at most 400 active employees.** Firestore batches have a maximum of 500 writes; one run writes one parent plus one payslip per employee.
- **PDFs are generated in the browser.** They can be downloaded or printed, but no email delivery or server-side PDF archive exists.

---

## 13. Roadmap

1. Verify payroll policy with official ERS and ENPF material and qualified local review.
2. Introduce effective-dated, sourced tax and contribution rates; add eligibility and employment-type rules only after confirmation.
3. Move payroll calculation, finalization validation, and PDF generation to trusted server code.
4. Add per-run adjustments, negative-net protection, audit history, and safe correction runs.
5. Add role/member invitations and an audit log for employee, pay, leave, and event changes.
6. Add leave balances, accrual, weekend/holiday rules, overlap detection, and controlled request changes.
7. Add event edit/delete controls and a verified public holiday source.
8. Add year-to-date payslip totals, statutory returns, and bank payment exports.
9. Complete the placeholder areas: Documents, Recruitment, and Performance; implement attendance if it is in product scope.
10. Prepare production operations: privacy/retention policy, backups, deployed rules/indexes, monitoring, incident response, and hosting.

---

## 14. Useful commands

Run commands from the project root (the folder containing `package.json`):

```powershell
npm install
npm run dev
npm test
npx tsc --noEmit
npm run lint
npm run build
npm start
```

| Command | What it does |
|---|---|
| `npm install` | Installs the packages declared in `package.json` and locked in `package-lock.json`. |
| `npm run dev` | Starts the Next.js development server, normally at `http://localhost:3000`. |
| `npm test` | Runs the Vitest suite once. |
| `npx tsc --noEmit` | Checks TypeScript types without emitting JavaScript files. |
| `npm run lint` | Runs ESLint across the project. To check a focused change, append file paths after `--`. |
| `npm run build` | Creates the production build and runs Next.js build-time checks. |
| `npm start` | Serves the most recently built production app locally. |

The web server connects to the configured live Firebase project. Do not submit
test data without explicit approval and a designated test account. If
`.env.local` changes, restart Next.js so it reloads environment variables.

### Firebase environment

The web `.env.local` supplies the Firebase web configuration read by `lib/firebase.ts`: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, and `NEXT_PUBLIC_FIREBASE_APP_ID`. The Firebase web configuration is used by browser code; never place service-account private keys or other server secrets in a `NEXT_PUBLIC_*` variable.

The Firebase client initializes one app and exports `auth`, `db` (Firestore),
and `storage`. It does not configure emulator connections. Setting
`NEXT_PUBLIC_USE_EMULATORS` or starting an emulator does **not** isolate the
app; `firebase.json` points to the checked-in rules and indexes but does not
configure emulators. The mobile app is also live-only.

---

## 15. Split-pane calendar and shared agenda

The calendar is more than a grid of appointments. It combines company-created events with employee leave requests, so leave days are visible in the same place as holidays, training, and company events.

### 15.1 The main calendar page

`app/dashboard/calendar/page.tsx` provides:

- **Month view:** a 42-cell grid (six rows by seven weekdays). The company can choose whether the week starts on Monday or Sunday. Leading and trailing dates from adjacent months keep the grid the same height.
- **Week view:** seven days, ordered according to the saved company week-start preference.
- **Date navigation:** Previous/Next moves one month or one week, depending on the selected view. Today returns to the current date.
- **Date selection:** selecting a cell changes the selected date and therefore the agenda on the right. When the selected date crosses a month boundary, the month label and grid follow it.
- **Add Event:** opens a dialog with title, category, start/end dates, and optional description. It starts with the currently selected date. The supported categories are Company event, Public holiday, and Training.
- **Category legend:** approved leave, pending leave, company events, holidays, and training each use distinct left-border colors.
- **Agenda sidebar:** selected-day items, the next seven days, and totals for the month containing the selected date.

The calendar listens to tenant-level event and leave data through `useCalendarAgenda`. Creating an event stores its dates as date keys and uses a Firestore server timestamp for `createdAt`. Firestore rules validate the event fields, date order, category, title/description length, authenticated creator, and server timestamp. The current interface does not edit or delete events.

### 15.2 Shared agenda data flow

The shared pieces are:

- `hooks/useCalendarAgenda.ts`: attaches Firestore listeners for tenant events, scoped leave requests, and calendar preferences; it exposes data, loading state, and separate errors.
- `lib/calendar.ts`: defines calendar and leave types, date-key helpers, category labels/colors, event range checks, and leave-day counting.
- `components/CalendarAgendaSidebar.tsx`: renders the three agenda cards and offers the selected date or “Show agenda” interactions.

The hook always listens to `tenants/{tenantId}/calendarEvents`. For leave:

- In the admin dashboard and main company calendar, it requests the tenant's leave collection. Firestore rules allow that list only to people with leave-review permission.
- In the employee portal, it adds `where("employeeId", "==", employeeId)`. This is important: the employee's request list is constrained in the query, not downloaded as a company-wide list and filtered afterwards.

The hook also listens to `settings/calendar`. When the company has not saved preferences, the documented Monday/all-calendar-days defaults are used. A permission or parse error is surfaced in the agenda rather than hidden.

Listeners are unsubscribed when the component unmounts or its tenant/employee identity changes. The hook keeps snapshots tagged with their tenant/scope so that stale data from a previous identity is not displayed while a new listener starts.

### 15.3 How dates, items, and totals work

- Dates use zero-padded `"YYYY-MM-DD"` keys. Lexicographical comparison works for this format, so `startDate <= selectedDate && selectedDate <= endDate` checks whether a multi-day item covers a date.
- `makeCalendarItems` turns approved and pending leave requests into agenda items and appends calendar events. Declined leave is deliberately omitted from the agenda.
- On the selected day, multi-day leave/events appear on every covered date. Leave is sorted before events, then titles are sorted.
- The upcoming card looks from today through today + 6 days. It includes a range that overlaps this window, sorts by the first date in the window, and shows up to six items. “Show agenda” changes the selected date to that item's start date.
- Monthly leave totals sum **employee-days**, not a count of request documents. With the default all-calendar-days policy, a request from November 30 through December 2 contributes one day to November and two to December. Approved and pending totals are separated; declined requests contribute zero. Since overlapping leave requests are not detected, overlapping ranges could be counted more than once.
- The company can choose whether the monthly summary counts all calendar days or weekdays only. This does not change the stored request range, approvals, or employee entitlements. Missing `settings/calendar` documents use Monday-start and inclusive-calendar-day defaults.
- Monthly company-event, holiday, and training counters count event records whose date ranges overlap the month. They count records, not the number of event-days.
- The sidebar's date input is shown when the component manages its own date (the two overview pages). The full calendar controls the sidebar date itself, so it hides that separate input there.
- `useTodayDateKey` updates the local browser date once a minute. This allows a long-open page to move into a new day without requiring a manual reload.

### 15.4 Matching the admin overview to the employee overview

Both overviews use a two-column grid with a wide main area and a narrower agenda column. At smaller sizes the columns stack. The first page heading on the left and the **Current Agenda** heading on the right have matching eyebrow/heading/description structure and spacing. This makes the statistics or shortcut cards begin on the same row as the selected-day agenda card.

The employee portal heading says **Welcome, {first name}**; the admin heading says **Workforce overview**. The admin content remains inside the same `.gutter` inset as the portal. This includes a normal right margin so the agenda cards do not touch the viewport edge.

---

## 16. Employee self-service portal

The portal is designed for one verified employee, not a company-wide administrator. Its identity comes from `EmployeePortalLayout` and its `PortalContext`.

### 16.1 Account activation

1. A company manager adds or confirms a work email on an active employee profile.
2. The manager selects **Copy portal activation link**. The link looks like `/activate?tenantId=...&employeeId=...`; it is copied to the clipboard and shared with the employee outside the app.
3. The employee opens the link, enters the profile's work email, and creates a Firebase Auth account (or signs in to an existing one).
4. The page sends Firebase's email-verification message. The employee verifies the email, returns to the page, and chooses **I verified my email**.
5. The client reloads the Firebase user and refreshes the ID token so `email_verified` is current. It then creates `users/{uid}` with `tenantId`, `employeeId`, and verified email.
6. `/portal` loads the linked profile and company. The profile must still exist and be active.

The Firestore rule independently checks the Auth token, verified email, the profile email, tenant ID, employee ID, and active profile. A URL alone does not grant access. Invitations are manual; the app does not send an invitation email itself.

When copying the link, the employee management page also scans finalized runs for that employee. For older matching payslips that lack the metadata needed by the portal's query, it writes only `tenantId` and `period` in bounded batches. It does not change pay amounts. If this preparation fails, the page reports that some history may not yet be available.

### 16.2 Portal shell and overview

`components/EmployeePortalLayout.tsx`:

- Watches Firebase Authentication.
- Redirects signed-out visitors to `/login`.
- Reads the user's identity record and validates its tenant and employee IDs.
- Loads the employee and company documents.
- Subscribes to the company document so a changed company name updates the portal header.
- Stops portal rendering if the employee is missing or inactive.
- Provides the verified identity through `useEmployeePortal()`.
- Supplies Overview, Leave requests, and Payslips navigation, the theme toggle, and logout.

The overview (`/portal`) has Request time off and View payslips shortcut cards. The agenda sidebar is scoped to the current employee's leave, plus company calendar events that employees may read. It does not reveal other employees' leave requests. Selecting a date updates the selected-day panel; selecting “Show agenda” on an upcoming item takes the user to that item's start date.

### 16.3 Leave requests

The employee form asks for leave type (annual, sick, or other), first and last day, and a required reason. The end date cannot be earlier than the start date. The request is written as `pending`, with the employee ID/name, Auth UID, and server timestamp.

The employee page then listens to their own requests ordered newest-first. Each card displays the date range, inclusive calendar-day count, reason, and status. Status updates arrive through the live Firestore listener.

The company leave-review page listens to the tenant's requests ordered by creation time. Only `owner` and `hr` may review. For a pending request, Approve or Decline updates its status and adds `reviewedBy` and a server `reviewedAt`. The rules allow only those fields to change and only once from the pending state.

This feature does not calculate an entitlement balance or workdays. For example, Friday through Monday currently counts as four calendar days, not two weekdays.

### 16.4 Finalized payslips

The employee payslip page uses a live **collection-group** query on all `payslips` collections, constrained by `employeeId`, `tenantId`, and descending `period`. It shows only documents matching the employee's identity and the employee rules permit only their own records. The compound index is in `firestore.indexes.json`.

Because it listens with `onSnapshot`, a newly finalized payslip appears without the employee signing out or refreshing manually. Each payslip includes:

- Gross, deductions, and net pay summary.
- A collapsible breakdown with basic salary, item lines, PAYE, employee provident-fund contribution, and employer contribution.
- A Download PDF action.
- An explicit warning when the saved `ratesVersion` contains `EXAMPLE` or `ESTIMATE`.

The PDF helper is shared with the company payslip screen. It creates a client-side PDF, includes earnings and deductions, identifies the company, employee, and pay period, marks example and estimate slips, and uses a sanitized filename. The company page also has a browser Print action; the dashboard shell uses `print:hidden` so its navigation does not print.

---

## 17. End-to-end user workflows

### 17.1 Create a company

`/signup` creates a Firebase Auth user, reserves a tenant ID, and writes the company document, owner membership, and `users/{uid}` profile in one Firestore batch. Rules use the Auth UID and `ownerUid` to verify the owner creation. The sign-up page displays a success message and leaves the user signed in; opening `/dashboard` then displays the company dashboard.

### 17.2 Add and manage an employee

1. Open `/dashboard/employees` and choose Add employee.
2. Enter name, work email, national ID, job title, start date, and monthly basic salary. The salary is converted from Emalangeni to integer cents.
3. Optionally select a JPEG, PNG, GIF, or WebP profile photo no larger than 5 MB. A local preview is shown before upload. The photo is uploaded to Storage under the tenant/employee path; its download URL is saved on the employee document. If saving the employee fails after upload, the code tries to remove that photo and includes cleanup errors in the message.
4. Search filters by employee name or job title. Selecting a row opens the detail panel.
5. The panel permits a work-email update, activation-link copying, navigation to monthly pay items, and changing active/inactive status. Profiles are deactivated rather than deleted.
6. The employee detail page manages repeating pay items. Adding or removing uses Firestore `arrayUnion` / `arrayRemove` so the client does not replace the entire list with a stale copy.

The form checks the supported photo type/size, duplicate work email in the current list, and non-negative salary. Firestore also validates core employee fields and the payItems list limit. The database rule does not deeply validate every item in that array, so payroll filters invalid amounts again before calculating.

### 17.3 Review leave and see it on the calendar

The employee creates a pending date range in `/portal/leave`. It appears immediately in that employee's request list and in the company leave-review queue. An owner or HR reviewer approves/declines it. The live calendar listener reflects that status:

- Pending and approved ranges are shown.
- Declined ranges are not shown in the shared agenda/calendar.
- The monthly leave counter splits approved and pending employee-days.
- The employee sees only their own leave in the portal; eligible company users see company leave.

### 17.4 Preview and finalize payroll

1. Open `/dashboard/payroll` and choose a month. The default is computed from the browser's local year and month.
2. The page listens to employees, filters out inactive profiles, and listens to `settings/payroll`. Missing or legacy settings use the visible estimate defaults.
3. For each active employee, it passes basic salary, validated recurring pay items, the monthly period count, saved tax bands, contribution rules, taxability setting, and contribution base into `calculatePayslip`.
4. The preview table shows gross, PAYE, employee contribution, net, and employer cost. Totals are summed from the individual computed slips.
5. Review the persistent estimate warning. Do not treat the values as validated wages or tax.
6. Choose Finalize payroll. One `writeBatch` writes a `payRuns/{period}` summary (including an immutable copy of the exact calculation settings) and one payslip document for each active employee. The run is marked `finalized`. A size guard limits this browser batch to 400 employees.
7. Firestore rules allow the payslip writes only if the parent run is finalized after the batch (`getAfter`). Run and payslip update/delete operations are denied, so the same period cannot be overwritten by a second finalization.
8. The app offers a link to the saved payslip list. Each detail page reads the saved snapshot; it does not rerun calculations.
9. The employee's live collection-group query observes their finalized slip after the batch commits.

The payroll engine is a pure TypeScript module. It does not know about React, Firebase, users, or the database. The page prepares inputs; the engine returns numbers; the page displays the preview and saves the result. This separation is why the engine can be tested independently.

### 17.5 Add a calendar event

An eligible company user opens `/dashboard/calendar`, chooses a date, and presses Add Event. The dialog defaults both dates to the selected date. After submission, Firestore validates the event; the new record arrives through the active listener, the selected date moves to the event start, and the event is visible in the calendar and both overviews. Employees may read tenant events but cannot create them.

### 17.6 Change workspace settings

The owner edits the company display name and optional contact details in `/dashboard/settings`. HR, payroll users and the owner can edit the tax bands, rebate, contribution rates/ceilings, contribution base, and taxable-pay policy. They can also change the company calendar's first weekday and whether monthly leave summaries include weekends. Each section saves independently, validates values in the form, and relies on Firestore rules for authorization and shape validation. Theme selection is stored in this browser only.

Payroll settings affect the live preview and future runs, not existing finalized documents. Every new `payRuns/{period}` stores a copy of the exact calculation settings used. The payroll schedule remains monthly and currency remains Emalangeni; these cannot be changed because the app does not implement other schedules or currencies.

---

## 18. Security model explained

Security has two layers, and they solve different problems:

1. **Authentication** proves which Firebase user is signed in and supplies the user's UID and verified-email claim.
2. **Firestore and Storage rules** decide whether that identity can read or write a specific path and whether the submitted document is valid.

React redirects and hidden buttons improve the user experience; they are not the security boundary. A person can call Firebase directly from browser developer tools, so rules must reject unauthorized requests even if the UI is bypassed.

### 18.1 Company roles

| Role | Employee records and photos | Run/read payroll | Review leave | Create calendar events |
|---|---:|---:|---:|---:|
| `owner` | Yes | Yes | Yes | Yes |
| `payroll` | Yes | Yes | No | Yes |
| `hr` | Yes | No | Yes | Yes |
| Linked employee | Own active employee record only | Own payslips only | Own requests only | Read tenant events |

The roles describe what the rules permit. The product currently creates the owner membership at company sign-up; a UI for adding members and choosing the other company roles is not implemented.

### 18.2 Important rules and why they exist

- **Tenant membership:** company data paths include `tenantId`. Company members must have `tenants/{tenantId}/members/{uid}`. This prevents a user in one company from switching the tenant ID in a request and reading another company's records.
- **Employee identity:** employee access requires a verified Auth email, a `users/{uid}` mapping to the same tenant and employee, a matching profile, and `status == "active"`.
- **Employee list vs single profile:** company managers may list employee documents. An employee may fetch only their own employee document; the employee cannot list the company directory.
- **Employee accounts:** a user may create only their own `users/{uid}` record. Employee-account creation additionally checks verified email equality with the profile work email.
- **Leave:** an active verified employee can create a pending request only for themselves, with exact allowed fields, supported leave type, valid string date range, non-empty reason, and server timestamp. The employee cannot review, update, or delete it.
- **Review:** only owner/HR may change a pending leave status; only the review fields may change; reviewer UID and time are checked.
- **Calendar events:** tenant members and linked active employees may read. Owner/payroll/HR may create validated events. Update/delete are currently denied.
- **Company profile:** only the `owner` may update the company name and optional contact fields. The rule limits which fields can change and prevents changing the owner UID.
- **Payroll settings:** `owner`, `payroll`, and `hr` members may read or write `settings/payroll`. Rules validate the four-band shape, ordered limits, percentage bounds, ceiling values, policy choices, updater UID, and server timestamp.
- **Calendar settings:** company members and linked active employees may read `settings/calendar`; owner/payroll/HR may write its week-start and weekend-count fields. The document is validated and cannot be deleted.
- **Appearance:** light/dark mode is a browser-local preference, not tenant data and not a permission boundary.
- **Payroll:** owner/payroll may read and create runs. Runs are immutable after create. Payslip creation is permitted in the same batch only when the parent run's resulting status is `finalized`. Employee reads are constrained to their own payslip.
- **Collection-group payslip reads:** the collection-group match permits a verified employee to read their own payslip document, but only when its `employeeId` and `tenantId` match their active linked profile. The portal query includes those same constraints and requires the compound index.
- **Pay-item rules:** a profile may omit `payItems` for older compatibility. If present, rules cap the list at 30 entries. Firestore Rules cannot conveniently iterate through the entire array to enforce every inner field, so the form validates and payroll filters item amounts as a second check.
- **Profile photos:** The repository's Storage rules allow supported image writes up to 5 MB by owner/payroll/HR and reads by those roles or the linked active employee. Check whether Storage is provisioned and the rules are deployed before relying on them.

Before production, test both permitted and denied cases in an emulator, review every data path, and deploy Firestore rules, indexes, and Storage rules to the intended Firebase project. Never assume a hidden button or a client-side tenant check protects company data.

---

## 19. Learning exercises and glossary

### 19.1 Exercises

Try these in the code and explain the result before changing anything:

1. **Trace sign-up.** Follow `/signup` and write down the three Firestore documents it creates. Find the matching rule that allows each write.
2. **Trace account identity.** Starting at `useEmployeePortal()`, identify where tenant ID and employee ID come from and which Firestore rule verifies them.
3. **Convert salary to cents.** For E12,345.67, calculate the stored integer. Find the form code that performs the conversion and the helper that formats it back.
4. **Do a gross-to-net calculation by hand.** Start with E10,000 basic salary, add one taxable allowance, one non-taxable allowance, and one deduction. Determine gross, taxable pay, PAYE, contribution, and net using the chosen example settings. Then compare with `calculatePayslip`.
5. **Follow a finalization batch.** Identify the parent run write, the child payslip writes, the `getAfter` check, and the client that subscribes to a newly finalized payslip.
6. **Test a leave range crossing months.** Use November 30–December 2 and explain why it contributes one November day and two December days.
7. **Compare one-time and live reads.** Find a `getDocs` use and an `onSnapshot` use. Explain which page needs to update when data changes without a reload and why.
8. **Try the responsive grid.** Inspect the two overview pages below and above 1024px. Describe when the agenda changes from a right column to a stacked section.
9. **Review a denied write.** Read the employee and leave rules and explain which identity and status checks would reject an employee updating another employee's request.
10. **Trace a settings change.** Follow an edited tax bracket from the form through validation and serialization, then find how `calculationSettings` is included in a new run.

These are read-only exercises. Use fictional values for calculations, and do
not submit them through either app: both connect to live Firebase. Separate
emulator tests require explicit isolated configuration outside the app.

### 19.2 Glossary

| Term | Plain-language meaning |
|---|---|
| **App Router** | Next.js routing system where folders and special files such as `page.tsx` and `layout.tsx` define routes and shared page shells. |
| **Authentication / Auth** | The system that signs users in and identifies them by UID. It does not itself decide which company data they may read. |
| **Batch / `writeBatch`** | Several Firestore writes sent as one atomic operation: all succeed or none do. This keeps a payroll run and its payslips from being only partly saved. |
| **Client component** | A React component marked with `"use client"` so it can use state, effects, browser APIs, and event handlers. |
| **Collection / document** | Firestore groups records in collections; each record is a document with a path and fields. |
| **Collection-group query** | A query across every subcollection with the same collection name, such as all `payslips` collections. It must be tightly filtered and authorized by rules. |
| **Compound index** | A Firestore lookup structure for a query that combines several filters or ordering fields. |
| **Date key** | A date-only string like `2026-11-16`. It represents a calendar day, not a timestamp or time zone. |
| **Emalangeni / cents** | The currency and storage convention used by the app. A value in cents is an integer; 100 cents equal E1.00. |
| **Employee-day** | One employee counted as on leave for one calendar day. A three-day approved range contributes three approved employee-days. |
| **Firestore rule** | Server-enforced permission and validation logic for Firebase database requests. |
| **Hook** | A React function (often named `use...`) that shares stateful behavior, such as live subscriptions, between components. |
| **Hydration** | React attaching browser behavior to HTML that Next.js already prepared. A mismatch means server-prepared and browser-rendered markup or attributes differ. |
| **Immutable snapshot** | A saved historical record that is not recalculated when the current employee profile or rates change. |
| **Multi-tenancy / tenant** | One app serves multiple companies. A tenant is a company, and its records are stored under that company's ID. |
| **`onSnapshot`** | A Firestore listener that first returns current data and then calls back whenever that query/document changes. Always unsubscribe when finished. |
| **Pure function** | A function whose result depends only on its inputs and which has no database, UI, or hidden side effects. The payroll engine is designed this way. |
| **Server timestamp** | A timestamp assigned by Firestore when it accepts the write, rather than a time the browser claims. |
| **Status field** | A small set of explicit state values, such as active/inactive or pending/approved/declined. Rules can use these to control transitions. |
| **Suspense** | A React boundary that displays a fallback while a child depending on deferred route data is not ready. Dynamic `useParams()` screens use it here. |
| **Tailwind utility** | A small CSS class such as `p-4`, `grid`, or `text-sm`. Full literal class names are needed so Tailwind can discover and generate them. |
| **Theme token** | A CSS variable such as `--surface` or `--text` that lets a component use the current light/dark palette without hard-coding colors. |

---

*Keep this guide aligned with the implementation. When behavior changes, update the relevant workflow, route/data map, rule explanation, and limitations—not just the summary.*
