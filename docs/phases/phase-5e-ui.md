# Before phase 6: the new look

The screens were tidied before going live, on 24 December 2026. The master plan says
to keep every screen as it was. This work changes that on purpose. No permission,
rate or payroll calculation changed, and the database did not change.

## What is different

| Screen | Change |
| --- | --- |
| Settings | Four tabs: Company, Time and leave, Payroll, My account. One save bar appears when something changes, with **Save changes** and **Discard** |
| Dashboard | Shows today: who is present, who is on leave, leave to review, payroll for the month, and the next seven days. Each role sees only its own cards |
| Payroll | Month arrows, the total net pay, and one table with a bar for each person showing how their pay is divided. Past months are listed below. **Run payroll** replaces "Finalize payroll", **New payroll** opens the next month to run, and **Export CSV** saves the month on screen as a spreadsheet file. The back button is gone |
| Employees, Leave, Attendance, Team, Calendar | Smaller headings, one style of table, and panels that fill the window |
| Employee portal | The first page shows leave, payslips, hours and a clock button |
| Menu | "Users" is now **Employees** and "Leave & Day Offs" is **Leave**. The number beside Leave counts requests waiting for an answer. Recruitment, Performance and Documents are marked **Soon** |

## Files added

Paths are inside `apps/web`.

| File | What it does | Why it is needed |
| --- | --- | --- |
| `components/settings/` | One file for each settings tab, and the layout they share | The page was too long to work on safely |
| `lib/payroll-draft.ts` | Turns the payroll form into settings, and finds mistakes | Keeps the checks out of the screen |
| `hooks/useUnsavedWarning.ts` | Warns before you leave with unsaved changes | One save bar means more to lose |
| `components/PaySplit.tsx` | The bar showing net pay, tax, the fund and other deductions | Used for the total and each person |
| `domain/payroll/period.ts` | Moves between months, and picks the month a new payroll is for | Tested without a screen |
| `domain/payroll/csv.ts` | Writes the CSV file | Keeps a typed name from running as a spreadsheet formula |
| `components/PastPayrolls.tsx` | The list of finalized months | Used on Payroll and the payroll dashboard |

## Files changed

| File | Change |
| --- | --- |
| `app/globals.css`, `components/ui.tsx` | Page, panel, table and badge styles that every screen shares |
| `app/api/v1/pay-runs`, `server/payroll/payroll.ts`, `domain/payroll/run.ts` | A new `GET /pay-runs` for the list of past months. Owner and payroll only |
| `hooks/useApi.ts` | The settings form knows what changed, and can undo it |
| `app/dashboard`, `app/portal` and their components | The screens above |
| `tests/payroll.db.test.ts` | Checks who may list past months, and that companies stay apart |

## Small animations (added 2026-12-26)

All of them are in `app/motion.css`, so the speed can be changed in one place.

- Pages rise into place, and rows and messages fade in.
- Buttons fade between colours and sink in slightly when pressed.
- The notification list, the phone menu, dialogs and the save bar ease in.
- The pay bar grows, "show more" sections open smoothly, and light and dark blend.
- Nothing moves for anyone whose device is set to "reduce motion", or in print.

## Tips (added 2026-12-26)

Small bubbles that point at the next button of a task, from the first click to the last.

- The guides are in `domain/tips/tips.ts`: eight for the dashboard and three for the
  employee portal. People only get the ones their role can do.
- To point at a button, give it `data-tip="a-name"` and use that name in a guide. A test
  fails if a guide names a button that is gone.
- `components/Tips.tsx` finds the button and draws the bubble. It never blocks the page.
- Doing a step moves the tip on. If a form is closed, the tip goes back to the button
  that opens it.
- Each person turns tips on or off for themselves: in the bubble, in **Settings >
  Company**, or with the light bulb in the employee portal.
- The choice is kept in the browser (`hooks/useTips.ts`), so tips start again on a new device.

## Try it yourself

1. As `owner@sibane.example.test`, open **Settings**. Change the phone number, switch to
   **Time and leave** and change the hours. One bar saves both. Choose **Discard**.
2. Open **Payroll**. Move between months with the arrows, and hold the mouse over a bar.
3. Log in as `hr@`, `payroll@` and `employee@sibane.example.test`. Each has a different
   first page.
4. Make the window as narrow as a phone. Only tables should scroll sideways.
