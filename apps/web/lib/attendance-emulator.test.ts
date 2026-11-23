import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { initializeApp as initializeAdmin, deleteApp as deleteAdmin } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getFirestore as getAdminFirestore, Timestamp } from "firebase-admin/firestore";
import { initializeApp, deleteApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getFirestore, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { POST } from "../app/api/attendance/route";

const localEmulator = /^(localhost|127\.0\.0\.1):\d+$/;
const enabled = localEmulator.test(process.env.FIRESTORE_EMULATOR_HOST ?? "")
  && localEmulator.test(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "");
const projectId = "demo-attendance";

describe.skipIf(!enabled)("attendance with Firebase emulators", () => {
  let admin: ReturnType<typeof initializeAdmin>;
  let adminDb: ReturnType<typeof getAdminFirestore>;
  let employeeApp: ReturnType<typeof initializeApp>;
  let managerApp: ReturnType<typeof initializeApp>;
  let employeeAuth: ReturnType<typeof getAuth>;
  let managerAuth: ReturnType<typeof getAuth>;
  let employeeDb: ReturnType<typeof getFirestore>;
  let managerDb: ReturnType<typeof getFirestore>;
  let token: string;

  beforeAll(async () => {
    admin = initializeAdmin({ projectId }, "attendance-emulator-admin");
    adminDb = getAdminFirestore(admin);
    employeeApp = initializeApp({ projectId, apiKey: "test" }, "attendance-emulator-employee");
    managerApp = initializeApp({ projectId, apiKey: "test" }, "attendance-emulator-manager");
    employeeAuth = getAuth(employeeApp);
    managerAuth = getAuth(managerApp);
    employeeDb = getFirestore(employeeApp);
    managerDb = getFirestore(managerApp);
    const [firestoreHost, firestorePort] = process.env.FIRESTORE_EMULATOR_HOST!.split(":");
    const authUrl = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;
    connectAuthEmulator(employeeAuth, authUrl, { disableWarnings: true });
    connectAuthEmulator(managerAuth, authUrl, { disableWarnings: true });
    connectFirestoreEmulator(employeeDb, firestoreHost, Number(firestorePort));
    connectFirestoreEmulator(managerDb, firestoreHost, Number(firestorePort));
    const adminAuth = getAdminAuth(admin);
    await adminAuth.createUser({ uid: "worker", email: "worker@example.test", password: "password123", emailVerified: true });
    await adminAuth.createUser({ uid: "manager", email: "manager@example.test", password: "password123", emailVerified: true });
    await Promise.all([
      adminDb.doc("users/worker").set({ tenantId: "company", employeeId: "employee" }),
      adminDb.doc("tenants/company/employees/employee").set({ status: "active", email: "worker@example.test", fullName: "Worker" }),
      adminDb.doc("tenants/company/attendanceTags/door").set({ active: true }),
      adminDb.doc("tenants/company/members/manager").set({ role: "hr" }),
    ]);
    const credential = await signInWithEmailAndPassword(employeeAuth, "worker@example.test", "password123");
    await signInWithEmailAndPassword(managerAuth, "manager@example.test", "password123");
    token = await credential.user.getIdToken();
  }, 60_000);

  afterAll(async () => {
    await Promise.all([deleteApp(employeeApp), deleteApp(managerApp), deleteAdmin(admin)]);
  });

  function tap(requestId: string) {
    return POST(new Request("https://attendance.example/api/attendance", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ tenantId: "company", tagId: "door", requestId }),
    }));
  }

  it("enforces rules and serializes simultaneous taps", async () => {
    await expect(setDoc(doc(employeeDb, "tenants/company/attendance/forged"), { employeeId: "employee" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(getDoc(doc(employeeDb, "tenants/company/attendanceTags/door"))).rejects.toMatchObject({ code: "permission-denied" });
    const responses = await Promise.all([tap("first"), tap("second")]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    const actions = (await Promise.all(responses.map((response) => response.json()))).map((response) => response.action);
    expect(actions.sort()).toEqual(["check-in", "duplicate"]);
    const records = await adminDb.collection("tenants/company/attendance").get();
    expect(records.size).toBe(1);
    const record = records.docs[0];
    expect(record.data()).toMatchObject({ verification: "unverified", reviewStatus: "pending" });
    await expect(updateDoc(doc(employeeDb, record.ref.path), { reviewStatus: "approved" })).rejects.toMatchObject({ code: "permission-denied" });
    await updateDoc(doc(managerDb, record.ref.path), {
      reviewStatus: "approved", reviewedBy: "manager", reviewedAt: serverTimestamp(),
    });
    await record.ref.update({ checkInAt: Timestamp.fromMillis(Date.now() - 61_000) });
    expect((await (await tap("checkout")).json()).action).toBe("check-out");
    expect((await record.ref.get()).data()).toMatchObject({ reviewStatus: "pending", checkOutRequestId: "checkout" });
  }, 60_000);
});
