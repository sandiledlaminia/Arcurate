import type { z } from "zod";
import { leaveReviewSchema } from "@/domain/leave/leave";
import { requireId } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { LEAVE_NOT_FOUND, reviewLeave } from "@/server/leave/leave";

// Approves or declines a pending request.
export const POST = apiRoute<{ id: string }, z.infer<typeof leaveReviewSchema>>(
  { permission: "leave.review", body: leaveReviewSchema },
  ({ tx, actor, params, body }) => reviewLeave(tx, actor, requireId(params.id, LEAVE_NOT_FOUND), body.status)
);
