import { expect, it } from "vitest";
import { parseLeaveTypesSettings } from "./leave-types";

it("preserves existing leave types by default and rejects malformed settings", () => {
  expect(parseLeaveTypesSettings(null)).toEqual({ sickEnabled: true, otherEnabled: true });
  expect(parseLeaveTypesSettings({ sickEnabled: false, otherEnabled: true })).toEqual({ sickEnabled: false, otherEnabled: true });
  expect(() => parseLeaveTypesSettings({ sickEnabled: "false", otherEnabled: true })).toThrow();
});
