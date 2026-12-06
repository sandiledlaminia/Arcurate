import { doc, runTransaction, serverTimestamp, type Firestore } from "firebase/firestore";
import { attendanceDay } from "./attendance";

export type ClockAction = "check-in" | "check-out";

// The daily clock-in prompt only appears before noon, Africa/Johannesburg time (UTC+2).
export function isMorning(now: Date): boolean {
  return new Date(now.getTime() + 2 * 3_600_000).getUTCHours() < 12;
}

// Hours between check-in and check-out, rounded to 2 decimals and capped at 24.
export function clockedHours(checkInMs: number, checkOutMs: number): number {
  const hours = (checkOutMs - checkInMs) / 3_600_000;
  return Math.min(24, Math.max(0, Math.round(hours * 100) / 100));
}

// Writes the clock record straight to Firestore; the security rules enforce one
// check-in and one check-out per employee per Africa/Johannesburg day.
export async function clockSelfService(
  db: Firestore,
  input: { tenantId: string; employeeId: string; employeeName: string; uid: string; action: ClockAction },
): Promise<{ action: ClockAction; day: string }> {
  const day = attendanceDay(new Date());
  const ref = doc(db, "tenants", input.tenantId, "attendance", `${input.employeeId}__${day}`);
  try {
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (input.action === "check-in") {
        if (snapshot.exists()) throw new ClockError("You have already checked in today.");
        transaction.set(ref, {
          employeeId: input.employeeId, employeeName: input.employeeName, uid: input.uid, day,
          checkInAt: serverTimestamp(), checkInSource: "self-service",
          verification: "unverified", reviewStatus: "pending",
        });
      } else {
        if (!snapshot.exists()) throw new ClockError("Check in before checking out.");
        if (snapshot.data().checkOutAt) throw new ClockError("You have already checked out today.");
        transaction.update(ref, {
          checkOutAt: serverTimestamp(), checkOutSource: "self-service",
          reviewStatus: "pending", reviewedBy: null, reviewedAt: null,
        });
        // The clocked hours become that day's timesheet (replacing any earlier entry).
        const checkInAt = snapshot.data().checkInAt;
        if (checkInAt && typeof checkInAt.toMillis === "function") {
          transaction.set(doc(db, "tenants", input.tenantId, "timesheets", `${input.employeeId}__${day}`), {
            employeeId: input.employeeId, day, hours: clockedHours(checkInAt.toMillis(), Date.now()),
            updatedBy: input.uid, updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (error) {
    if (error instanceof ClockError) throw error;
    if (typeof error === "object" && error && "code" in error && error.code === "permission-denied") {
      throw new ClockError("Could not record this. Check that your device date and time are correct and that your account is active.");
    }
    throw error;
  }
  return { action: input.action, day };
}

export class ClockError extends Error {}
