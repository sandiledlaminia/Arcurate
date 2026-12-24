import { expect, it } from "vitest";
import { portalActivationEmail, teamInvitationEmail } from "./emails";

const link = "https://portal.example.test/join?invitationId=1&x=2";

it("shows the company, role and link", () => {
  const email = teamInvitationEmail({ company: "Sibane", role: "hr", link, days: 14 });
  expect(email.subject).toBe("Join Sibane on Arcurate");
  expect(email.text).toContain(link);
  expect(email.text).toContain("HR role");
  expect(email.html).toContain("invitationId=1&#38;x=2");
});

it("never lets a typed name become HTML or a second subject line", () => {
  const name = `<a href="https://bad.example.test">Click</a>\r\nBcc: x@example.test`;
  for (const email of [
    teamInvitationEmail({ company: name, role: "payroll", link, days: 14 }),
    portalActivationEmail({ company: name, name, link }),
  ]) {
    expect(email.html).not.toContain("<a href=\"https://bad");
    expect(email.subject).not.toMatch(/[\r\n]/);
  }
});
