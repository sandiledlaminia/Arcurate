// The words in each email. Company names are typed by users, so they are always
// escaped before they go into HTML.

export type EmailContent = { subject: string; text: string; html: string };

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

// An email subject must be one line.
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

function build(subject: string, paragraphs: string[], button: string, link: string, note: string): EmailContent {
  const html = [
    ...paragraphs.map((text) => `<p>${escapeHtml(text)}</p>`),
    `<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;background:#1c1917;color:#ffffff;text-decoration:none">${escapeHtml(button)}</a></p>`,
    `<p>Or copy this link into your browser:<br>${escapeHtml(link)}</p>`,
    `<p style="color:#57534e;font-size:13px">${escapeHtml(note)}</p>`,
  ].join("\n");
  return {
    subject: oneLine(subject),
    text: [...paragraphs, `${button}: ${link}`, note].join("\n\n"),
    html: `<div style="font-family:sans-serif;font-size:15px;line-height:1.5;color:#1c1917">\n${html}\n</div>`,
  };
}

const IGNORE = "If you did not expect this email, you can ignore it.";

export function teamInvitationEmail(input: { company: string; role: "hr" | "payroll"; link: string; days: number }) {
  const role = input.role === "hr" ? "HR" : "payroll";
  return build(
    `Join ${input.company} on Arcurate`,
    [
      `${input.company} invited you to help run its HR and payroll on Arcurate, with the ${role} role.`,
      "Create a login with this email address, then confirm it.",
    ],
    "Join the team",
    input.link,
    `This link works for ${input.days} days, and only for this email address. ${IGNORE}`
  );
}

export function portalActivationEmail(input: { company: string; name: string; link: string }) {
  return build(
    `Activate your ${input.company} employee portal`,
    [
      `Hello ${input.name},`,
      `${input.company} uses Arcurate for payslips, leave and attendance. Create a login with this email address, then confirm it.`,
    ],
    "Activate your portal",
    input.link,
    `This link only works for this email address. ${IGNORE}`
  );
}
