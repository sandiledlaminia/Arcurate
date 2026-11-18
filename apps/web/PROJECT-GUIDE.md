# Payroll App: Project Guide

A study guide for the payroll and HR app, written so you can understand every layer and fix problems without outside help.

> **Historical foundation guide:** this document describes an earlier, smaller version of the app and intentionally preserves its original learning walkthrough. The current feature inventory, security model, portal, calendar, UI, testing status, and limitations are documented in [PROJECT-GUIDE-2.md](./PROJECT-GUIDE-2.md). Read that guide whenever this one says a feature is not built or shows an older route/data model.

**Last updated:** 2026-11-06
**Status at the time of this document:** Learning build on local Firebase emulators with EXAMPLE tax rates. Not ready for real pay.

---

## How to use this guide

- Read sections 1 to 5 once, to get the big picture and the vocabulary.
- Use section 6 (file walkthrough) when you want to understand or change a specific file.
- Use section 9 (troubleshooting log) when something breaks. Most errors you will meet are variations of ones already listed there.
- Update section 9 every time you fix a new error. That log becomes your personal reference.

---

## 1. What this project is

A payroll and HR web app for Eswatini businesses, inspired by tools like Sage Payroll. A company signs up, adds employees, runs monthly payroll, and views or prints payslips.

**What works today**

| Feature | Where |
|---|---|
| Company sign-up (creates user, company and owner membership) | `/signup` |
| Login, logout, protected pages | `/login`, `/dashboard` |
| Add and list employees | `/dashboard/employees` |
| Payroll calculation engine with tests | `lib/payroll/` |
| Monthly payroll run (preview, then finalize and lock) | `/dashboard/payroll` |
| Payslip list per run, and a printable single payslip | `/dashboard/payroll/[period]` |

**What is NOT done yet** (see section 10): real Eswatini tax and provident fund rates, pay items (allowances and deductions), server-side calculation, roles beyond owner, editing employees, emailed payslips, year-to-date totals.

---

## 2. The tech stack and why each piece is there

| Piece | What it is | Why we use it |
|---|---|---|
| **Next.js** (App Router, TypeScript) | The web framework. Turns folders and files into pages. | Folder structure becomes web addresses, and it handles building and running the site. |
| **React** | The library for building the screen out of components. | Next.js is built on it. State, effects and JSX come from React. |
| **TypeScript** | JavaScript with types. | Catches mistakes (like a misspelled field name) before you run the code. |
| **Tailwind CSS** | Styling through short class names like `p-8` and `text-2xl`. | Style directly inside the markup without separate CSS files. |
| **Firebase Authentication** | Handles accounts, passwords and login sessions. | Answers "who are you?" without us storing passwords. |
| **Firestore** | The database. Stores documents inside collections. | Answers "where is the data?" and, through rules, "what are you allowed to see?". |
| **Firebase Emulators** | A fake Firebase running on your computer. | Lets you test safely without touching real data or being billed. |
| **Vitest** | The test runner. | Checks that the payroll maths is right, in under a second. |

**Versions in use:** Next.js 16 (Turbopack), Node.js 20 or newer.

---

## 3. Folder map

The project folder is `ebox`. There is no `src` folder, so everything sits in the project root. The `@/` shortcut in imports means "start from the project root".

```
ebox/
├── app/                          Pages. Folder path = web address.
│   ├── page.tsx                  Home page (/)  (still the default Next.js page)
│   ├── layout.tsx                Wrapper around every page
│   ├── globals.css               Global styles (Tailwind is loaded here)
│   ├── signup/page.tsx           /signup
│   ├── login/page.tsx            /login
│   └── dashboard/
│       ├── page.tsx              /dashboard
│       ├── employees/page.tsx    /dashboard/employees
│       └── payroll/
│           ├── page.tsx          /dashboard/payroll
│           └── [period]/
│               ├── page.tsx      /dashboard/payroll/2026-11  (payslip list)
│               └── [empId]/
│                   └── page.tsx  /dashboard/payroll/2026-11/abc123  (one payslip)
├── lib/
│   ├── firebase.ts               Connects the app to Firebase (and the emulators)
│   └── payroll/
│       ├── types.ts              Shapes of the payroll data
│       ├── engine.ts             The calculation functions (pure, no database)
│       ├── engine.test.ts        Tests for the engine
│       └── exampleRates.ts       EXAMPLE tax and contribution rates
├── firestore.rules               Security rules (who may read or write what)
├── firestore.indexes.json        Database indexes (currently unused)
├── firebase.json                 Firebase and emulator configuration
├── .firebaserc                   Links this folder to your Firebase project
├── .env.local                    Your Firebase keys (secret, never share or commit)
├── package.json                  Dependencies and the scripts you can run
└── node_modules/                 Installed packages (auto-generated, ignore)
```

**Files you can ignore:** `.next/`, `node_modules/`, `package-lock.json`, `firebase-debug.log`, `firestore-debug.log`, `next-env.d.ts`, `AGENTS.md`.

---

## 4. Running the project

You need **three terminals** open in the project folder. Open extra ones with the `+` icon in the VS Code terminal panel.

| Terminal | Command | Purpose |
|---|---|---|
| 1 | `firebase emulators:start` | The fake Firebase (Auth and Firestore) |
| 2 | `npm run dev` | The website itself |
| 3 | `npm test` | Run the payroll tests (when you want to) |

**Addresses**

| Address | What it is |
|---|---|
| `http://localhost:3000` | Your app |
| `http://localhost:3000/signup` | Create a company |
| `http://localhost:4000` | Emulator dashboard (inspect users and data here) |

**Important behaviours**

- **Emulator data disappears when you stop the emulators.** Every fresh start means signing up again. This is normal.
- **Restart `npm run dev` after editing `.env.local`.** Next.js only reads it at startup.
- **Rules reload automatically** when you save `firestore.rules` while the emulators run.
- **Stopping a terminal:** press Ctrl+C.

---

## 5. Core concepts

Read these once. Almost everything in the code is an application of them.

### 5.1 Multi-tenancy

One app serves many companies, and each company's data must stay private. A "tenant" is one company. Everything a company owns lives underneath its own document:

```
tenants/{companyId}/employees/...
tenants/{companyId}/payRuns/...
```

Security rules then say "you may only touch data under a company you belong to".

### 5.2 Authentication vs Firestore

- **Authentication** answers *who are you?* It gives each person a `uid` (a unique ID).
- **Firestore** stores data and answers *what are you allowed to see?* through security rules.

They are separate systems. Creating a login does not create any data. That is why sign-up also writes a company, a membership and a `users` record.

### 5.3 Security rules are the real guard

Firestore is reachable straight from the browser. The page code is **convenience**, and the rules are **security**. Anyone can bypass your form and send data directly, so the rules must reject bad or unauthorized writes themselves. Rules start from "deny everything" and add exceptions.

### 5.4 Client components and `"use client"`

A line at the top of a file saying `"use client";` means the page runs in the browser and can react to typing, clicks and state. All our pages need it.

Even client pages are first prepared on the server by Next.js. This matters in section 9 (two of the errors come from it).

### 5.5 React state and effects

- **`useState`** is how a component remembers something. `const [name, setName] = useState("")` gives you the value (`name`) and a function to change it (`setName`). Changing state redraws the screen.
- **`useEffect`** runs code when the page appears, or when listed values change. Its second argument is the **dependency list**: `[]` means "once only", `[period]` means "again whenever `period` changes".
- **The cleanup function** (the function you `return` from an effect) stops listeners when you leave the page, so they don't keep running.
- **`useMemo`** remembers a calculated result and only recalculates when its listed inputs change.

### 5.6 Reading data: `getDoc`, `getDocs`, `onSnapshot`

| Function | Behaviour | Used for |
|---|---|---|
| `getDoc` | Reads one document, once | Looking up the user record or the company |
| `getDocs` | Reads a list, once | Payslips of a finalized run (they never change) |
| `onSnapshot` | Reads and keeps listening, calling your code on every change | The live employee list |

### 5.7 Batches

`writeBatch` groups several writes so they happen **all together or not at all**. Sign-up uses one (company, membership, user record) and so does finalizing payroll (the run plus every payslip). It prevents half-finished data. A batch is limited to 500 writes.

### 5.8 Money is stored as whole numbers of cents

E12,500.50 is stored as `1250050`. Computers handle decimals badly (`0.1 + 0.2` is `0.30000000000000004`), and tiny errors multiplied across employees and months become real money. We convert to emalangeni only for display (`formatMoney`) and when reading what the user typed (`Math.round(value * 100)`).

### 5.9 Pure functions and tests

The payroll engine is a set of **pure functions**: numbers in, numbers out, with no database, no Firebase and no page involved. The same input always gives the same output. That makes them easy to test thoroughly, and safe to run anywhere (browser now, server later). Tests are checked against answers **worked out by hand first**, which is what makes them meaningful.

### 5.10 Immutability and snapshots

- Finalized payroll runs and payslips **cannot be edited or deleted** (the rules forbid it). Mistakes are fixed by adding a correction, never by rewriting history.
- Each payslip is a **snapshot**: it stores the employee's name and the calculated numbers as they were. Later salary or rate changes never alter an old payslip.
- Employees are **never deleted**, only set to `inactive`.

### 5.11 Dynamic routes

A folder name in square brackets is a variable part of the address. `[period]` and `[empId]` match any value, and the code reads them with `useParams()`. The addresses mirror the database path, which makes them easy to remember.

### 5.12 Suspense

`<Suspense fallback={...}>` tells Next.js: "prepare everything else now, and show the fallback until this part is ready." Needed for anything that is only known when someone actually visits (like `useParams()`).

---

## 6. File-by-file walkthrough

### 6.1 `.env.local`

Holds your Firebase web keys as `NEXT_PUBLIC_FIREBASE_*` variables, plus `NEXT_PUBLIC_USE_EMULATORS=true`.

- The name must be exactly `.env.local` (leading dot), in the project root next to `package.json`.
- No spaces around `=`, no quotes around values.
- It must be listed in `.gitignore` so it is never uploaded.
- Restart `npm run dev` after any change.

### 6.2 `lib/firebase.ts`

Connects the app to Firebase once, so every other file can import `auth` and `db`.

- `getApps().length ? getApp() : initializeApp(...)` reuses an existing connection instead of connecting twice (Next.js reloads files often).
- `auth` is for logging in and creating users. `db` is for reading and writing data.
- The final block points both at the **emulators** when `NEXT_PUBLIC_USE_EMULATORS` is `true`. This is the safety switch that keeps test data out of your real project. Ports 9099 (Auth) and 8080 (Firestore) must match `firebase.json`.

### 6.3 `firebase.json`

Tells Firebase which rules file to use and which emulators to start (Auth on 9099, Firestore on 8080, the UI on 4000). **An emulator not listed here will not start**. That was the cause of the "Authentication is off" problem.

### 6.4 `firestore.rules`

The security guard. Structure:

```
helper functions
  isSignedIn()            is anyone logged in?
  isMember(tenantId)      does a members record exist for me in this company?
  memberRole(tenantId)    what is my role in this company?
  canManageEmployees()    role is owner, payroll or hr
  canRunPayroll()         role is owner or payroll
  validEmployee()         checks the data being saved is well-formed

users/{uid}               you can read or create only your own record
tenants/{tenantId}
  create                  allowed if you are logged in and ownerUid is you
  read                    members only
  members/{uid}           create only for yourself, as owner, of a company you own
  employees/{empId}       read and write: owner, payroll, hr. Delete: never.
  payRuns/{runId}         create and read: owner, payroll. Update/delete: never.
    payslips/{empId}      create and read: owner, payroll. Update/delete: never.
```

Key ideas:

- **Nesting mirrors the data.** The `employees` block sits inside `tenants/{tenantId}`, which is how `tenantId` becomes available to it.
- **`getAfter(...)`** looks at a document as it will be after the current batch finishes. Needed because sign-up creates the company and the owner membership at the same moment.
- **`validEmployee()`** rejects missing fields, empty names, non-integer or negative salaries, and unknown statuses. This is what stops a bypassed form from saving garbage.
- **`allow update, delete: if false`** is what makes payroll runs immutable. Because a run's document ID is the month (`2026-11`), trying to save the same month twice counts as an *update*, which is forbidden. The database itself blocks a double run.

### 6.5 `app/signup/page.tsx`

Creates an account and a company in one go.

1. `createUserWithEmailAndPassword` creates the login and signs the person in.
2. `doc(collection(db, "tenants"))` reserves an auto-generated company ID (nothing saved yet).
3. One batch writes three things: the company (`tenants/{id}`), the owner membership (`tenants/{id}/members/{uid}` with `role: "owner"`), and a `users/{uid}` record pointing at the company.
4. On success it goes to `/dashboard` with `router.push`.

`try / catch / finally`: `try` runs the steps, `catch` shows the error on the page, `finally` turns the loading state off either way.

### 6.6 `app/login/page.tsx`

Same form pattern as sign-up. `signInWithEmailAndPassword` checks the credentials, and Firebase remembers the login in the browser so a refresh keeps you signed in. `loading` is only reset on failure, because on success we navigate away.

### 6.7 `app/dashboard/page.tsx`

The protected home screen.

- **`onAuthStateChanged`** fires once Firebase has worked out whether anyone is logged in. This is the standard way to protect a page: no user means redirect to `/login`.
- It then does two lookups: `users/{uid}` to find the `tenantId`, then `tenants/{tenantId}` for the company name.
- A `status` state (`loading`, `ready`, `error`) decides which screen to show, so nothing flashes or fails silently.
- It contains links to the employees and payroll pages, and a logout button (`signOut`).

### 6.8 `app/dashboard/employees/page.tsx`

Add and list employees.

- An `Employee` TypeScript type documents and checks the shape of the data.
- A live listener (`onSnapshot`) on `tenants/{tenantId}/employees`, ordered by name, keeps the table current without refreshing. Adding an employee only writes to the database, and the listener updates the table.
- The salary is typed in emalangeni and saved as cents: `Math.round(parseFloat(salary) * 100)`. The `Math.round` matters because `19.99 * 100` is `1998.9999999999998` in JavaScript.
- New employees start with `status: "active"`.

### 6.9 `lib/payroll/types.ts`

Describes the engine's data: `Bracket`, `PayeTable`, `ContributionRule`, `PayslipInput`, `Payslip`. Everything the calculation depends on appears in `PayslipInput`, so nothing is hidden inside the code. `contributionReducesTaxable` is a switch because whether provident fund contributions reduce taxable pay is a rule that must be confirmed with ERS, not assumed.

### 6.10 `lib/payroll/engine.ts`

Four pure functions:

| Function | What it does |
|---|---|
| `calculateAnnualTax(annualTaxable, brackets)` | Graduated tax: each slice of income is taxed at its own band's rate |
| `calculatePaye(taxablePerPeriod, periodsPerYear, table)` | Annualizes the pay, calculates tax, subtracts the rebate (never below zero), divides back to one period |
| `calculateContribution(gross, rule)` | A rate applied to pay, optionally capped at a ceiling |
| `calculatePayslip(input)` | Combines everything into gross, taxable, PAYE, contributions, net pay and employer cost |

Worked example of graduated tax with the example bands (10% to E100,000, 20% to E200,000, 30% above), for E120,000 a year: E100,000 at 10% is E10,000, plus E20,000 at 20% is E4,000, giving E14,000 tax. The code does this in a loop, working out how much income falls inside each band.

Rounding happens **once, at the end of each calculation**, not at every step, so small errors don't accumulate.

### 6.11 `lib/payroll/exampleRates.ts`

The single place where rates live. **All figures are EXAMPLES, not real Eswatini rates.** `RATES_LABEL` (`"EXAMPLE-RATES-NOT-FOR-REAL-PAY"`) is saved on every payslip, so you can always tell which rates produced it, and the printed payslip shows a warning when it contains "EXAMPLE". When real rates are collected, you edit this file and the engine stays unchanged.

### 6.12 `lib/payroll/engine.test.ts`

13 tests in groups (`describe`), each a plain-English statement (`it`) with an `expect(actual).toBe(expected)` check. Expected values were calculated by hand first (see the comments). Run with `npm test`. If you change the engine and a test fails, either the code or the test has a mistake. Work out which by recalculating by hand.

### 6.13 `app/dashboard/payroll/page.tsx`

The payroll run screen, in four steps:

1. **Login check and live employee listener**, same as the employees page. It also keeps the `uid`.
2. **Check if the chosen month was already run**, re-running whenever `period` changes (`[tenantId, period]`).
3. **Calculate payslips** with `useMemo`: filter to active employees, then call `calculatePayslip` for each. The page contains no tax rules. It hands numbers to the engine and displays what returns. Totals are added up with `.reduce`.
4. **Finalize** (`handleFinalize`): one batch saves the run summary plus a payslip document per employee.

Details worth knowing:

- The run's document ID is the period (`2026-11`), which blocks double runs (see 6.4).
- Each payslip copies the name and job title and spreads all calculated values, so it is a snapshot.
- Limited to 400 employees per save (batches cap at 500 writes). Larger companies need several batches.
- The default month is set in a `useEffect` using **local** time (`getFullYear`, `getMonth`). Using `toISOString()` would give UTC and pick the wrong month near midnight in Eswatini (UTC+2).
- A permanent yellow banner warns that the rates are examples.

### 6.14 `app/dashboard/payroll/[period]/page.tsx`

Lists every payslip in a finalized run. Reads `period` from the address with `useParams()`, reads the list once with `getDocs`, and links each row to its payslip. The real component is `PayslipList`, wrapped by a default export that adds `<Suspense>`.

### 6.15 `app/dashboard/payroll/[period]/[empId]/page.tsx`

One printable payslip. Reads `period` and `empId` from the address, then loads the company name and the saved payslip. It **does no calculation**: it displays the stored snapshot. The Print button calls `window.print()`, and in the print dialog you choose **Save as PDF**. The `print:hidden` Tailwind class hides the back link and button when printing. The real component is `PayslipView`, wrapped by a default export with `<Suspense>`.

---

## 7. How the main flows work

### Sign-up

```
Form submitted
 → Auth creates the user and logs them in
 → Batch writes: tenants/{id}, tenants/{id}/members/{uid} (owner), users/{uid}
 → Rules check each write (you are who you claim, ownerUid matches)
 → Redirect to /dashboard
```

### Opening any protected page

```
Page loads
 → onAuthStateChanged: is anyone logged in? (no → /login)
 → users/{uid} gives the tenantId
 → data is read from tenants/{tenantId}/...
 → rules confirm you have a members record in that company
```

### Running payroll

```
Active employees (live listener)
 → engine calculates a payslip per employee, in the browser
 → page shows a preview table with totals
 → Finalize: one batch writes payRuns/{period} and payRuns/{period}/payslips/{empId}
 → rules allow create, forbid update and delete → permanent record
```

---

## 8. Data model

```
users/{uid}
  tenantId, email

tenants/{companyId}
  name, ownerUid, createdAt
  members/{uid}
    email, role ("owner" for now), createdAt
  employees/{employeeId}
    fullName, idNumber, jobTitle, startDate ("YYYY-MM-DD" text),
    basicSalaryCents (integer), status ("active" | "inactive"), createdAt
  payRuns/{period}                         period like "2026-11"
    period, status, ratesVersion, employeeCount,
    totalGrossCents, totalPayeCents, totalEmployeeContributionCents,
    totalNetCents, totalEmployerCostCents, createdBy, createdAt
    payslips/{employeeId}
      employeeId, fullName, jobTitle,
      grossCents, taxableCents, payeCents,
      employeeContributionCents, employerContributionCents,
      netCents, employerCostCents, ratesVersion, createdAt
```

Design choices: money as integer cents, start date as text (avoids time-zone problems), status field instead of deleting, run ID equal to the month, payslips copy the data they need.

---

## 9. Troubleshooting log

How to read any error:

1. Read the **first line** of the message. It usually names the problem.
2. Note **which file** it points to in the call stack.
3. Check the **terminal** as well as the browser. Many errors only show in one of them.
4. Search this log for the same words.
5. If it's new, add it here when you fix it.

### Environment and setup

**`.env.local` not working** (app can't connect to Firebase)
- *Cause:* the file was named `env.local` without the leading dot.
- *Fix:* rename to exactly `.env.local`, then restart `npm run dev`.

**`firebase init` stopped at "Firestore indexes file"; no `.firebaserc`**
- *Cause:* init stopped before linking the project.
- *Fix:* `firebase use --add`, pick the project, alias `default`. Check `.firebaserc` now exists.

**Emulator UI shows only Firestore; Authentication is off**
- *Cause:* `auth` was missing from `firebase.json`. Emulators not listed there don't start.
- *Fix:* add the `"auth": { "port": 9099 }` entry under `"emulators"`, restart the emulators.

**Red mark on a page file; "cannot find module @/lib/firebase"**
- *Cause:* `lib/firebase.ts` didn't exist. `@/` means the project root, and there is no `src` folder.
- *Fix:* create the `lib` folder next to `app` and put `firebase.ts` in it.

**`localhost:3000` shows the default Next.js page**
- *Cause:* not an error. The home address loads `app/page.tsx`. Other pages live at their own addresses (`/signup`).
- *Fix:* visit the right address, or edit `app/page.tsx`.

**`npm i -D vitest` fails with `ERESOLVE`**
- *Cause:* two packages declare conflicting version ranges (peer dependencies).
- *Fix:* `npm i -D vitest --legacy-peer-deps`.

**`npm test` fails: "Cannot find package 'vite'"**
- *Cause:* `--legacy-peer-deps` skipped installing Vite, which Vitest needs.
- *Fix:* `npm i -D vite --legacy-peer-deps`.
- *If it keeps failing:* check `node -v` (needs a recent version, 20.19 or newer) and update Node.

### Next.js rendering errors

**"Next.js encountered the unstable value `new Date()` in a Client Component"**
- *Cause:* reading the clock while the page is prepared ahead of time freezes or mismatches the value.
- *Fix:* start the state empty and set the date inside a `useEffect` (effects only run in the browser). Also use local time (`getMonth()`), not `toISOString()` (UTC).

**"Next.js encountered URL data `useParams()` in a Client Component outside of Suspense"**
- *Cause:* address values are only known at visit time, and Next.js must be told what to show meanwhile.
- *Fix:* rename the page function (for example `PayslipView`), and add a new `export default` wrapper that returns it inside `<Suspense fallback={...}>`.

**"The default export is not a React Component in /dashboard/..."**
- *Cause:* the file has no top-level `export default` function. Usually the wrapper was left out, pasted inside another function, or `export default` was removed from the original and never restored.
- *Fix:* scroll to the **bottom** of the file and make sure a top-level `export default function ...` returning JSX exists.

### General method for "it worked yesterday"

- Are the emulators running? (Terminal 1)
- Did you restart `npm run dev` after changing `.env.local`?
- Did the emulators restart? Their data resets, so sign up again.
- Did you save every file? (Unsaved files show a dot on the tab.)
- Is a brand-new account missing data? Accounts must be created through `/signup`, which creates all three records.

### Error messages from Firebase

| Message | Usual cause |
|---|---|
| "Missing or insufficient permissions" | A rule rejected the read or write. Check the rules file is saved, you're logged into the right company, and the data passes `validEmployee()`. |
| `auth/email-already-in-use` | That email already exists. Use another, or delete the user in the emulator UI. |
| `auth/network-request-failed`, or the page hangs on "Loading..." | The Auth emulator isn't running or `.env.local` isn't being read. |
| "The query requires an index" | Firestore needs an index. The error contains a link to create it. |

---

## 10. Known limitations (be honest about these)

**Before ANY real use**

1. **The rates are examples.** Collect from ERS and ENPF: PAYE bands, rebates, the calculation method (annualized or a monthly table), provident fund employee and employer rates and ceiling, whether contributions reduce taxable pay, and any other employer levies. Verify the engine against two or three real, anonymized payslips to the cent.
2. **Payroll is calculated in the browser.** The rules check *who* saves a run but not *whether the maths is right*, so someone with the owner role could tamper with the page code and save different numbers. Before real use, move the calculation into a **Cloud Function** (server side). This needs the Firebase Blaze plan.
3. **Security rules must be tested and deployed to the real project** (`firebase deploy --only firestore:rules`). Right now they only run in the emulator.
4. **The payslip is not legally complete.** A real one will likely need employer registration details, employee tax or ID numbers, pay frequency and year-to-date totals. Confirm requirements first.
5. **Employee personal data is sensitive** (ID numbers, salaries). Plan access control, audit logging and data protection before storing real people's data.

**Functional gaps**

- Only the `owner` role exists in practice. No way to invite other users yet.
- No editing or deactivating employees from the interface.
- No pay items (allowances, deductions, overtime, loans).
- Batch limit of 400 employees per run.
- Printing uses the browser. Emailing payslips needs server-side PDFs.
- Home page is still the Next.js default.
- No audit log of who changed what.
- No leave management, which is the HR half of the product.

---

## 11. How to extend the project

### Add a new page

1. Create a folder under `app/` and a `page.tsx` inside it. The folder path becomes the address.
2. Start the file with `"use client";`.
3. Copy the login-and-tenant pattern from `employees/page.tsx` (`onAuthStateChanged`, then `users/{uid}`, then `tenantId`).
4. Read or write under `tenants/{tenantId}/...`.
5. If the page uses `useParams()`, wrap it in `<Suspense>`.
6. If it uses the current date, set it in a `useEffect`.
7. Add a link to it from the dashboard.

### Add a field to employees

1. Add it to the `Employee` type and the form (state, input, and the object passed to `addDoc`).
2. Add it to the `hasAll([...])` list in `validEmployee()` **only if it's required**, and add any type check for it.
3. Show it in the table.

### Add a new collection under a company

1. Decide the path (for example `tenants/{tenantId}/leaveRequests/{id}`).
2. Add a `match` block **inside** `match /tenants/{tenantId}`, with the right helper (`canManageEmployees`, `canRunPayroll`, or a new one).
3. Decide up front: should it be editable, or immutable like payslips?
4. Test the rules by trying to break them (wrong role, wrong company, bad data).

### Change a tax rule

Edit `exampleRates.ts` (and later the real rates data), then update or add tests in `engine.test.ts` with hand-calculated expected values. Run `npm test`.

### Add a test

Add an `it("states what should be true", () => { expect(...).toBe(...) })` inside the relevant `describe`. Work out the expected answer **by hand first**.

---

## 12. Suggested roadmap

1. **Pay items:** allowances, deductions, overtime and loans that change gross, taxable and net pay month to month.
2. **Real Eswatini rates** loaded as effective-dated data (so rates can change over time without breaking history), verified against real payslips.
3. **Employee editing and deactivation**, with an audit log.
4. **Roles and invitations** (owner, payroll, hr, employee), plus an employee self-service view of their own payslips.
5. **Leave management:** types, accruals, requests, approvals, balances.
6. **Statutory returns and bank payment file exports.**
7. **Move calculation to Cloud Functions** (Blaze plan), plus server-side PDF payslips and email.
8. **Year-to-date totals** on payslips.
9. **Deploy:** real Firebase project, deployed rules, hosting (Vercel or Firebase App Hosting).
10. **Later expansion:** the accounting side (ledger, invoices, VAT).

---

## 13. Command cheat sheet

```
firebase emulators:start      start fake Firebase (Auth, Firestore, UI)
npm run dev                   start the website
npm test                      run payroll tests
node -v                       check Node version
firebase use --add            link this folder to a Firebase project
firebase login                sign in to Firebase
npm i <package>               install a package
npm i -D <package>            install a development-only package
Ctrl+C                        stop whatever is running in a terminal
```

---

## 14. Glossary

| Term | Meaning |
|---|---|
| **Tenant** | One company using the app. |
| **uid** | The unique ID Firebase Authentication gives each user. |
| **Collection / document** | Firestore's structure: a collection holds documents, and a document holds fields (and can hold more collections). |
| **Security rules** | The code that decides who may read or write each piece of data. |
| **Emulator** | A fake local Firebase used for safe testing. |
| **Component** | A reusable piece of screen written as a function that returns JSX. |
| **State** | Data a component remembers, which redraws the screen when it changes. |
| **Effect** | Code that runs when a page appears or when listed values change. |
| **Dynamic route** | A folder in `[brackets]` whose name becomes a variable in the address. |
| **Suspense** | A wrapper that shows a fallback while part of a page is still being prepared. |
| **Batch** | A group of writes that all succeed or all fail. |
| **Pure function** | A function with no side effects: same input, same output. |
| **Snapshot** | A saved copy of data as it was at one moment (a payslip). |
| **Immutable** | Cannot be changed after creation. |
| **PAYE** | Pay As You Earn: income tax withheld from pay. |
| **ENPF** | Eswatini National Provident Fund. |
| **ERS** | Eswatini Revenue Service. |
| **Gross / net pay** | Pay before deductions / pay after deductions. |
| **Cents (in this project)** | All money is stored as whole numbers of cents, so E12,500.50 is `1250050`. |

---

*Keep this file updated. After each new feature, add the new files to sections 3 and 6, the data to section 8, any new errors to section 9, and tick items off the roadmap.*
