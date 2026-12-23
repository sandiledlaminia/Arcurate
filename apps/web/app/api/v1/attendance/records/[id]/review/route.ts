import type { z } from "zod";
import { attendanceReviewSchema } from "@/domain/attendance/clock";
import { requireId } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { RECORD_NOT_FOUND, reviewRecord } from "@/server/attendance/attendance";

// Approves or rejects a pending clock record.
export const POST = apiRoute<{ id: string }, z.infer<typeof attendanceReviewSchema>>(
  { permission: "attendance.review", body: attendanceReviewSchema },
  ({ tx, actor, params, body }) => reviewRecord(tx, actor, requireId(params.id, RECORD_NOT_FOUND), body.status)
);
