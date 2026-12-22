import { attendanceSettingsSchema } from "@/domain/companies/settings";
import { apiRoute } from "@/server/api/route";
import { getAttendance, saveAttendance } from "@/server/companies/settings";

// The company's working hours. Returns null until a schedule is saved.
export const GET = apiRoute({ permission: "settings.attendance.read" }, ({ tx, actor }) => getAttendance(tx, actor));

export const PUT = apiRoute({ permission: "settings.attendance.update", body: attendanceSettingsSchema }, ({ tx, actor, body }) =>
  saveAttendance(tx, actor, body));
