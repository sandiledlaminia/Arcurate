// The short guides that show people where to click. Each one follows a real
// task from start to finish. components/Tips.tsx draws them.
//
// "target" is the data-tip="..." name on the button the step points at. Menu
// links are named after their address, such as "nav:/dashboard/team".

import { can, type Permission, type Role } from "../permissions/permissions";

export type TipStep = {
  target: string;
  text: string;
  mustDo?: true; // the next step makes no sense until this one is done
};
export type Guide = {
  id: string; // never reuse one, because people's progress is saved under it
  title: string;
  permission?: Permission; // leave out to show it to everyone on that side
  steps: TipStep[];
};

const isMenuLink = (step: TipStep) => step.target.startsWith("nav:");

export const DASHBOARD_GUIDES: Guide[] = [
  {
    id: "employee",
    title: "Add an employee",
    permission: "employees.create",
    steps: [
      { target: "nav:/dashboard/employees", text: "Start here. Everyone you pay is added on the Employees page." },
      { target: "employee-add", text: "Select this to open the form for a new employee." },
      { target: "employee-save", text: "Fill in the form, then select Save employee. The photo is optional.", mustDo: true },
      { target: "employee-invite", text: "Send the person their portal link. With it they can see payslips and ask for leave." },
    ],
  },
  {
    id: "pay",
    title: "Change someone's pay",
    permission: "employees.update",
    steps: [
      { target: "nav:/dashboard/employees", text: "Salaries, allowances and deductions are kept with each employee." },
      { target: "employee-pay", text: "Choose a person in the list, then open their pay here." },
      { target: "pay-salary", text: "For a raise or a new job title, enter it with the date it starts, then select Save change." },
      { target: "pay-item", text: "For an allowance or a deduction, enter a name and an amount, then select Add item. It repeats every month." },
    ],
  },
  {
    id: "payroll",
    title: "Run payroll",
    permission: "payroll.finalise",
    steps: [
      { target: "nav:/dashboard/payroll", text: "Open Payroll to see what everyone will be paid this month." },
      { target: "payroll-check", text: "Check each person's figures, then tick this box.", mustDo: true },
      { target: "payroll-run", text: "Finish here. Payslips are made straight away, and the month cannot be changed after this." },
    ],
  },
  {
    id: "leave",
    title: "Answer a leave request",
    permission: "leave.review",
    steps: [
      { target: "nav:/dashboard/leave", text: "Leave requests arrive here. A red number shows how many are waiting." },
      { target: "leave-approve", text: "Read the request, then select Approve or Decline. The employee sees your answer in their portal." },
    ],
  },
  {
    id: "attendance",
    title: "Set up clocking in",
    permission: "attendance.tags.create",
    steps: [
      { target: "nav:/dashboard/attendance", text: "See who is at work today, and set up clocking in." },
      { target: "tag-add", text: "Type the name of a door, then select Add tag." },
      { target: "tag-copy", text: "Copy the link and put it on the door's tag. Employees tap it with their phone." },
      { target: "attendance-approve", text: "Check each clock record here, then approve or reject it." },
    ],
  },
  {
    id: "event",
    title: "Add a company event",
    permission: "calendar.create",
    steps: [
      { target: "nav:/dashboard/calendar", text: "The calendar shows events, public holidays and leave." },
      { target: "event-add", text: "Select this to plan an event." },
      { target: "event-save", text: "Fill in the event, then select Add event. Everyone in the company can see it." },
    ],
  },
  {
    id: "team",
    title: "Add a team member",
    permission: "team.invite",
    steps: [
      { target: "nav:/dashboard/team", text: "Add people who help you run the company." },
      { target: "team-add", text: "Fill in who you are adding, then select this button. Employees keep their own portal." },
    ],
  },
  {
    id: "settings",
    title: "Change your settings",
    steps: [
      { target: "nav:/dashboard/settings", text: "Company details, working hours and payroll rates are kept here." },
      { target: "settings-tabs", text: "Choose what you want to change." },
      { target: "settings-save", text: "Nothing changes until you select Save changes." },
    ],
  },
];

export const PORTAL_GUIDES: Guide[] = [
  {
    id: "my-leave",
    title: "Ask for leave",
    steps: [
      { target: "nav:/portal/leave", text: "Ask for time off here, and see the answer." },
      { target: "leave-send", text: "Fill in the dates and the reason, then select Send request." },
    ],
  },
  {
    id: "my-attendance",
    title: "Clock in and report hours",
    steps: [
      { target: "nav:/portal/attendance", text: "Clock in and out, and report your hours here." },
      { target: "clock-in", text: "Select Clock in when you start work, and Clock out when you finish." },
      { target: "hours-save", text: "Enter the hours you worked on a day, then select Save hours." },
    ],
  },
  {
    id: "my-payslips",
    title: "Get your payslip",
    steps: [
      { target: "nav:/portal/payslips", text: "Your payslips are here once payroll has been run." },
      { target: "payslip-download", text: "Select this to keep a copy of your payslip." },
    ],
  },
];

export function guidesFor(role: Role): Guide[] {
  return DASHBOARD_GUIDES.filter((guide) => !guide.permission || can(role, guide.permission));
}

// How many steps of each guide are done.
export type Progress = Record<string, number>;
export type Tip = { guide: Guide; index: number; hasNext: boolean };

// Chooses the one tip to show. "isShown" says whether a target can be seen now.
export function pickTip(guides: Guide[], progress: Progress, isShown: (target: string) => boolean, atHome: boolean): Tip | null {
  for (const guide of guides) {
    const { steps } = guide;
    const done = progress[guide.id] ?? 0;
    if (done >= steps.length) continue;
    // Menu links are only pointed at from the first page, and only once.
    const canShow = (index: number) =>
      index < steps.length && isShown(steps[index].target) && (!isMenuLink(steps[index]) || (atHome && done === 0));
    // The next step. If its button is not there, for example because a form was
    // closed, go back to the step that opens it. Failing that, look ahead.
    const next = isMenuLink(steps[done]) && !atHome ? done + 1 : done;
    const order = [...steps.keys()].filter((index) => index <= next).reverse();
    for (let index = next + 1; index < steps.length; index++) order.push(index);
    const index = order.find(canShow);
    if (index !== undefined) return { guide, index, hasNext: !steps[index].mustDo && canShow(index + 1) };
  }
  return null;
}

// Someone clicked a target. This counts for every guide it belongs to, even one
// that was not showing, because they clearly know that step.
export function afterClick(guides: Guide[], progress: Progress, target: string): Progress {
  const changed = { ...progress };
  for (const { id, steps } of guides) {
    const index = steps.findIndex((step) => step.target === target);
    if (index >= 0) changed[id] = Math.max(changed[id] ?? 0, index + 1);
  }
  return changed;
}
