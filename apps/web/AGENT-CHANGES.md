# Agent Changes

This document records the changes made during this session.

## App typography

- Replaced Space Mono with Inter for the entire app, loaded through `next/font/google`.
- Mapped both sans and monospace theme tokens to Inter.
- The lowercase Arcurate wordmark uses Plus Jakarta Sans Bold, loaded through `next/font/google`.
- Updated the README and project guide to document the font choices.

Files: [app/layout.tsx](./app/layout.tsx), [app/globals.css](./app/globals.css), [README.md](./README.md), [PROJECT-GUIDE-2.md](./PROJECT-GUIDE-2.md)

## Arcurate sidebar logo

- Added the bold Iconsax `HierarchySquare3` icon in violet beside the Arcurate name in the dashboard sidebar.

Files: [app/dashboard/layout.tsx](./app/dashboard/layout.tsx)

## Dashboard navigation sections

- Grouped sidebar navigation into Overview, People, Operations, and Company sections separated by headings and spacing.
- Renamed Employees to Users and added Documents, Leave & Day Offs, Recruitment, Performance, and Settings links.
- Added a company-calendar icon beside the theme toggle.
- Added clearly labeled placeholder pages for Documents, Leave & Day Offs, Recruitment, Performance, and Settings. Users links to the existing employee management page.

Files: [app/dashboard/layout.tsx](./app/dashboard/layout.tsx), [components/PlaceholderPage.tsx](./components/PlaceholderPage.tsx), [app/dashboard/documents/page.tsx](./app/dashboard/documents/page.tsx), [app/dashboard/leave/page.tsx](./app/dashboard/leave/page.tsx), [app/dashboard/recruitment/page.tsx](./app/dashboard/recruitment/page.tsx), [app/dashboard/performance/page.tsx](./app/dashboard/performance/page.tsx), [app/dashboard/settings/page.tsx](./app/dashboard/settings/page.tsx), [app/dashboard/calendar/page.tsx](./app/dashboard/calendar/page.tsx)

## Split-pane HR calendar

- Replaced the calendar placeholder with a responsive month/week grid, date navigation, an add-event dialog, a category legend, selected-day agenda, seven-day upcoming list, and monthly counters.
- Leave comes directly from the tenant's leave requests: approved and pending ranges appear on each covered day, declined requests are excluded, and monthly totals count employee-days.
- Added tenant-scoped company event, public holiday, and training records with role-checked Firestore creation rules.

Files: [app/dashboard/calendar/page.tsx](./app/dashboard/calendar/page.tsx), [app/dashboard/layout.tsx](./app/dashboard/layout.tsx), [firestore.rules](./firestore.rules)

## Shared overview agenda

- Added the same live agenda sidebar to the admin dashboard and employee portal overview.
- Admins with leave-review access see company leave; employees see only their own leave and can select a date to review it. Company events are visible in both views.

Files: [app/dashboard/page.tsx](./app/dashboard/page.tsx), [app/portal/page.tsx](./app/portal/page.tsx), [components/CalendarAgendaSidebar.tsx](./components/CalendarAgendaSidebar.tsx), [hooks/useCalendarAgenda.ts](./hooks/useCalendarAgenda.ts), [firestore.rules](./firestore.rules)

## Dashboard page titles

- Replaced the company name in the dashboard top bar with the current page title, including contextual titles for payroll periods and payslips.
- Removed duplicate page-level headings from dashboard content and retained employee and payslip names as content headings.

Files: [app/dashboard/layout.tsx](./app/dashboard/layout.tsx), [app/dashboard/page.tsx](./app/dashboard/page.tsx), [app/dashboard/employees/page.tsx](./app/dashboard/employees/page.tsx), [app/dashboard/employees/[empId]/page.tsx](./app/dashboard/employees/%5BempId%5D/page.tsx), [app/dashboard/payroll/page.tsx](./app/dashboard/payroll/page.tsx), [app/dashboard/payroll/[period]/page.tsx](./app/dashboard/payroll/%5Bperiod%5D/page.tsx), [app/dashboard/payroll/[period]/[empId]/page.tsx](./app/dashboard/payroll/%5Bperiod%5D/%5BempId%5D/page.tsx), [components/PlaceholderPage.tsx](./components/PlaceholderPage.tsx)

## Dashboard content alignment

- Removed per-page centering and padding from dashboard content containers so content aligns with the header gutter.
- Standardized top spacing through the dashboard layout wrapper, including loading and error states.

Files: [app/dashboard/layout.tsx](./app/dashboard/layout.tsx), [app/dashboard/page.tsx](./app/dashboard/page.tsx), [app/dashboard/employees/page.tsx](./app/dashboard/employees/page.tsx), [app/dashboard/employees/[empId]/page.tsx](./app/dashboard/employees/%5BempId%5D/page.tsx), [app/dashboard/payroll/page.tsx](./app/dashboard/payroll/page.tsx), [app/dashboard/payroll/[period]/page.tsx](./app/dashboard/payroll/%5Bperiod%5D/page.tsx), [app/dashboard/payroll/[period]/[empId]/page.tsx](./app/dashboard/payroll/%5Bperiod%5D/%5BempId%5D/page.tsx), [components/PlaceholderPage.tsx](./components/PlaceholderPage.tsx)

## Present-today dashboard card

- Added a Present today card at the start of the dashboard quick-view stats. It displays an em dash and explains attendance isn't tracked yet, rather than incorrectly counting active employees as present.
- Adjusted the stats grid to use two columns on smaller screens and four columns on extra-large screens.

Files: [app/dashboard/page.tsx](./app/dashboard/page.tsx), [PROJECT-GUIDE-2.md](./PROJECT-GUIDE-2.md)

## App name

- Renamed the displayed app to **Arcurate** in the shared app-name constant and browser metadata.
- Updated the project guide, UI design-rule comment, and PDF test fixture to match the new name. Firebase project identifiers and storage keys remain unchanged.

Files: [lib/config.ts](./lib/config.ts), [app/layout.tsx](./app/layout.tsx), [components/ui.tsx](./components/ui.tsx), [PROJECT-GUIDE-2.md](./PROJECT-GUIDE-2.md), [lib/payroll/downloadPayslip.test.ts](./lib/payroll/downloadPayslip.test.ts)

## Grey, Linear-inspired theme

- Updated the shared light palette to neutral grey surfaces, borders, text, and accents; updated dark mode to charcoal surfaces and grey accents. Semantic success and error colors remain green and red.
- Kept print styles light and aligned the home page with the shared theme tokens so its colors respond to the selected theme.
- Updated legacy Tailwind color utility compatibility to use the theme tokens.

Files: [app/globals.css](./app/globals.css), [app/page.tsx](./app/page.tsx)

## Payslip downloads

- Replaced the payslip list's **View** link with a **Download** button that creates and downloads a PDF directly.
- Added **Download PDF** to the payslip detail screen and retained a separate **Print** action.
- The PDF includes company and employee details, earnings, deductions, net pay, employer contribution, and an example-rates warning when applicable. Downloaded filenames include the period and a sanitized employee name.
- Added `jspdf` (`^4.2.1`) to the dependencies and added a test that verifies PDF generation.

Files: [app/dashboard/payroll/[period]/page.tsx](./app/dashboard/payroll/%5Bperiod%5D/page.tsx), [app/dashboard/payroll/[period]/[empId]/page.tsx](./app/dashboard/payroll/%5Bperiod%5D/%5BempId%5D/page.tsx), [lib/payroll/downloadPayslip.ts](./lib/payroll/downloadPayslip.ts), [lib/payroll/downloadPayslip.test.ts](./lib/payroll/downloadPayslip.test.ts), [package.json](./package.json), [package-lock.json](./package-lock.json)

## Employee self-service portal

- Added verified-email employee account activation using work emails recorded by a company admin; copying the activation URL from the profile also adds only the missing tenant and period metadata to older payslips.
- Added the `/portal` overview, leave request submission and status tracking, and personal payslip details and PDF downloads. The payslip list listens for finalized payroll in real time.
- Added a company dashboard queue for approving or declining pending leave requests.
- Restricted employee reads to their own active profile, leave requests, and payslips; payroll rules require a finalized run before its payslips can be created. Added validation and required Firestore indexes.
- Login now directs employee accounts to their portal and company accounts to the admin dashboard.

Files: [app/activate/page.tsx](./app/activate/page.tsx), [app/portal/](./app/portal/), [components/EmployeePortalLayout.tsx](./components/EmployeePortalLayout.tsx), [app/dashboard/leave/page.tsx](./app/dashboard/leave/page.tsx), [app/dashboard/employees/page.tsx](./app/dashboard/employees/page.tsx), [app/login/page.tsx](./app/login/page.tsx), [app/dashboard/payroll/page.tsx](./app/dashboard/payroll/page.tsx), [firestore.rules](./firestore.rules), [firestore.indexes.json](./firestore.indexes.json)

## Employee profile photos

- Added an optional photo input to the employee creation form for JPEG, PNG, GIF, or WebP images up to 5 MB, with a local preview.
- Uploads photos to Firebase Storage under the employee's tenant and employee ID, then stores the download URL on the employee record. Failed record creation attempts clean up an uploaded image and report cleanup failures.
- Updated employee avatars to display profile photos when available and initials otherwise, including in the employee list, selected employee panel, and employee detail screen.
- Added Storage rules restricting photo access to employee-management roles and limiting uploads to supported image MIME types and 5 MB. Added Storage emulator configuration and connection support.
- Updated Firestore employee validation to allow an optional `photoUrl` string up to 2048 characters.

Files: [app/dashboard/employees/page.tsx](./app/dashboard/employees/page.tsx), [app/dashboard/employees/[empId]/page.tsx](./app/dashboard/employees/%5BempId%5D/page.tsx), [components/ui.tsx](./components/ui.tsx), [lib/firebase.ts](./lib/firebase.ts), [firestore.rules](./firestore.rules), [storage.rules](./storage.rules), [firebase.json](./firebase.json)

## Back-navigation buttons

- Added a shared `buttonBack` style and applied it to the links returning from employee details, payroll, a payslip list, and a payslip detail screen.

Files: [components/ui.tsx](./components/ui.tsx), [app/dashboard/employees/[empId]/page.tsx](./app/dashboard/employees/%5BempId%5D/page.tsx), [app/dashboard/payroll/page.tsx](./app/dashboard/payroll/page.tsx), [app/dashboard/payroll/[period]/page.tsx](./app/dashboard/payroll/%5Bperiod%5D/page.tsx), [app/dashboard/payroll/[period]/[empId]/page.tsx](./app/dashboard/payroll/%5Bperiod%5D/%5BempId%5D/page.tsx)

## Validation and operational notes

- `npx tsc --noEmit` passed.
- `npm test` passed: 19 tests across 2 files.
- `npm run build` passed with Inter and the new portal routes.
- ESLint passed for the new portal routes, shared portal layout, leave review page, and login page. Broader lint runs still report pre-existing `no-explicit-any` and `react-hooks/set-state-in-effect` violations in route code.
- The Firestore Emulator loaded the updated rules on an alternate port. Existing port 8080 was left untouched.
- Deploy [firestore.rules](./firestore.rules), [firestore.indexes.json](./firestore.indexes.json), and [storage.rules](./storage.rules) to Firebase before enabling the portal and photo uploads in production.
