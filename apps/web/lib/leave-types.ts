export type LeaveTypesSettings = { sickEnabled: boolean; otherEnabled: boolean };
export const DEFAULT_LEAVE_TYPES: LeaveTypesSettings = { sickEnabled: true, otherEnabled: true };

export function parseLeaveTypesSettings(data: Record<string, unknown> | null): LeaveTypesSettings {
  if (data === null) return { ...DEFAULT_LEAVE_TYPES };
  if (typeof data.sickEnabled !== "boolean" || typeof data.otherEnabled !== "boolean") {
    throw new Error("Saved leave type settings are invalid.");
  }
  return { sickEnabled: data.sickEnabled, otherEnabled: data.otherEnabled };
}
