import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { afterClick, DASHBOARD_GUIDES, guidesFor, pickTip, PORTAL_GUIDES, type Guide } from "./tips";

const guide: Guide = {
  id: "g", title: "G",
  steps: [{ target: "nav:/x", text: "" }, { target: "open", text: "" }, { target: "save", text: "" }],
};
const pick = (done: number, shown: string[], atHome = false) =>
  pickTip([guide], { g: done }, (target) => shown.includes(target), atHome);

describe("choosing a tip", () => {
  it("points at the menu only from the first page, and only once", () => {
    expect(pick(0, ["nav:/x"], true)?.index).toBe(0);
    expect(pick(1, ["nav:/x"], true)).toBeNull();
    expect(pick(0, ["nav:/x", "open"])?.index).toBe(1);
  });

  it("goes back a step when a form was closed, and stops when finished", () => {
    expect(pick(2, ["open", "save"])?.index).toBe(2);
    expect(pick(2, ["open"])?.index).toBe(1);
    expect(pick(3, ["open", "save"])).toBeNull();
  });

  it("looks ahead when someone arrives another way", () => {
    expect(pick(0, ["save"])?.index).toBe(2);
  });

  it("offers Next only when the next step can be seen", () => {
    expect(pick(1, ["open"])?.hasNext).toBe(false);
    expect(pick(1, ["open", "save"])?.hasNext).toBe(true);
  });

  it("counts a click for every guide that uses the button, and never goes backwards", () => {
    const other = { ...guide, id: "h" };
    expect(afterClick([guide, other], { h: 3 }, "open")).toEqual({ g: 2, h: 3 });
  });
});

describe("the guides", () => {
  it("only show people what their role can do", () => {
    const ids = (role: Parameters<typeof guidesFor>[0]) => guidesFor(role).map(({ id }) => id).join(" ");
    expect(ids("owner")).toBe("employee pay payroll leave attendance event team settings");
    expect(ids("hr")).toBe("employee pay leave attendance event team settings");
    expect(ids("payroll")).toBe("employee pay payroll event settings");
  });

  // Otherwise renaming a button would make a tip quietly disappear.
  it("point at buttons that exist", () => {
    const code = ["app", "components"].flatMap((folder) =>
      readdirSync(folder, { recursive: true, encoding: "utf8" })
        .filter((file) => file.endsWith(".tsx"))
        .map((file) => readFileSync(`${folder}/${file}`, "utf8"))).join("\n");
    for (const { target } of [...DASHBOARD_GUIDES, ...PORTAL_GUIDES].flatMap(({ steps }) => steps)) {
      const link = target.replace("nav:", "");
      expect(code, target).toContain(link === target ? `"${target}"` : `href: "${link}"`.replace('href: "/dashboard/settings"', 'nav:/dashboard/settings'));
    }
  });
});
