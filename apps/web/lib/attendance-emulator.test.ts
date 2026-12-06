import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { initializeApp as initializeAdmin, deleteApp as deleteAdmin } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getFirestore as getAdminFirestore, Timestamp } from "firebase-admin/firestore";
import { initializeApp, deleteApp } from "firebase/app";
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, query, serverTimestamp, setDoc, Timestamp as ClientTimestamp, updateDoc, where, writeBatch } from "firebase/firestore";
import { POST } from "../app/api/attendance/route";
import { attendanceDay } from "./attendance";
import { clockSelfService } from "./clock";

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
      adminDb.doc("tenants/company").set({ name: "Company", ownerUid: "manager" }),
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

  it("only lets employees create and edit their own daily timesheets", async () => {
    const ref = doc(employeeDb, "tenants/company/timesheets/employee__2026-11-20");
    const otherRef = "tenants/company/timesheets/other__2026-11-20";
    await adminDb.doc(otherRef).set({ employeeId: "other", day: "2026-11-20", hours: 6 });
    const data = {
      employeeId: "employee", day: "2026-11-20", hours: 7.5,
      updatedBy: "worker", updatedAt: serverTimestamp(),
    };
    await setDoc(ref, data);
    await updateDoc(ref, { hours: 8, updatedBy: "worker", updatedAt: serverTimestamp() });
    expect((await getDoc(ref)).data()?.hours).toBe(8);
    expect((await getDoc(doc(managerDb, ref.path))).data()?.hours).toBe(8);
    await expect(setDoc(doc(employeeDb, "tenants/company/timesheets/forged"), data))
      .rejects.toMatchObject({ code: "permission-denied" });
    await expect(updateDoc(ref, { hours: 25, updatedBy: "worker", updatedAt: serverTimestamp() }))
      .rejects.toMatchObject({ code: "permission-denied" });
    await expect(updateDoc(ref, { employeeId: "another", updatedBy: "worker", updatedAt: serverTimestamp() }))
      .rejects.toMatchObject({ code: "permission-denied" });
    await expect(getDoc(doc(employeeDb, otherRef))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(employeeDb, otherRef), { ...data, employeeId: "other" }))
      .rejects.toMatchObject({ code: "permission-denied" });
    const timesheets = collection(employeeDb, "tenants/company/timesheets");
    expect((await getDocs(query(timesheets, where("employeeId", "==", "employee")))).size).toBe(1);
    await expect(getDocs(timesheets)).rejects.toMatchObject({ code: "permission-denied" });
    const managerSheets = await getDocs(query(collection(managerDb, "tenants/company/timesheets"), where("day", "==", "2026-11-20")));
    expect(managerSheets.size).toBe(2);
    expect(managerSheets.docs.find((sheet) => sheet.id === ref.id)?.data().hours).toBe(8);
  }, 60_000);

  it("records self-service clock actions in the same reviewed attendance ledger", async () => {
    const adminAuth = getAdminAuth(admin);
    await adminAuth.createUser({ uid: "worker2", email: "worker2@example.test", password: "password123", emailVerified: true });
    await Promise.all([
      adminDb.doc("users/worker2").set({ tenantId: "company", employeeId: "employee2" }),
      adminDb.doc("tenants/company/employees/employee2").set({ status: "active", email: "worker2@example.test", fullName: "Worker Two" }),
    ]);
    const app = initializeApp({ projectId, apiKey: "test" }, "clock-employee");
    try {
      const auth = getAuth(app);
      connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true });
      const user = await signInWithEmailAndPassword(auth, "worker2@example.test", "password123");
      const selfToken = await user.user.getIdToken();
      const clock = (requestId: string, action: string) => POST(new Request("https://attendance.example/api/attendance", {
        method: "POST",
        headers: { authorization: `Bearer ${selfToken}`, "content-type": "application/json" },
        body: JSON.stringify({ tenantId: "company", action, requestId }),
      }));
      expect((await clock("out-early", "check-out")).status).toBe(409);
      expect((await (await clock("self-in", "check-in")).json()).action).toBe("check-in");
      expect((await (await clock("self-in", "check-in")).json()).action).toBe("check-in");
      expect((await (await clock("self-out", "check-out")).json()).action).toBe("check-out");
      const records = await adminDb.collection("tenants/company/attendance").where("employeeId", "==", "employee2").get();
      expect(records.size).toBe(1);
      expect(records.docs[0].data()).toMatchObject({
        checkInSource: "self-service", checkOutSource: "self-service",
        verification: "unverified", reviewStatus: "pending",
      });
    } finally {
      await deleteApp(app);
    }
  }, 60_000);

  it("lets employees clock in and out directly under the security rules", async () => {
    const day = attendanceDay(new Date());
    const input = { tenantId: "company", employeeId: "employee", employeeName: "Worker", uid: "worker" } as const;
    await expect(clockSelfService(employeeDb, { ...input, action: "check-out" })).rejects.toThrow("Check in before");
    await expect(setDoc(doc(employeeDb, `tenants/company/attendance/other__${day}`), {
      employeeId: "other", employeeName: "X", uid: "worker", day, checkInAt: serverTimestamp(),
      checkInSource: "self-service", verification: "unverified", reviewStatus: "pending",
    })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(employeeDb, `tenants/company/attendance/employee__2020-01-01`), {
      employeeId: "employee", employeeName: "Worker", uid: "worker", day: "2020-01-01", checkInAt: serverTimestamp(),
      checkInSource: "self-service", verification: "unverified", reviewStatus: "pending",
    })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(employeeDb, `tenants/company/attendance/employee__${day}`), {
      employeeId: "employee", employeeName: "Worker", uid: "worker", day, checkInAt: ClientTimestamp.fromMillis(1),
      checkInSource: "self-service", verification: "unverified", reviewStatus: "pending",
    })).rejects.toMatchObject({ code: "permission-denied" });

    expect(await clockSelfService(employeeDb, { ...input, action: "check-in" })).toEqual({ action: "check-in", day });
    await expect(clockSelfService(employeeDb, { ...input, action: "check-in" })).rejects.toThrow("already checked in");
    const ref = adminDb.doc(`tenants/company/attendance/employee__${day}`);
    await ref.update({ reviewStatus: "approved", reviewedBy: "manager" });
    await clockSelfService(employeeDb, { ...input, action: "check-out" });
    await expect(clockSelfService(employeeDb, { ...input, action: "check-out" })).rejects.toThrow("already checked out");
    expect((await ref.get()).data()).toMatchObject({
      checkInSource: "self-service", checkOutSource: "self-service",
      verification: "unverified", reviewStatus: "pending", reviewedBy: null,
    });
    expect((await getDoc(doc(managerDb, ref.path))).data()?.employeeName).toBe("Worker");
    const timesheet = (await adminDb.doc(`tenants/company/timesheets/employee__${day}`).get()).data();
    expect(timesheet).toMatchObject({ employeeId: "employee", day, updatedBy: "worker" });
    expect(timesheet?.hours).toBeGreaterThanOrEqual(0);
    expect(timesheet?.hours).toBeLessThan(0.1);
  }, 60_000);

  it("restricts attendance and notification settings to HR and accepts legacy calendar settings", async () => {
    const attendance = doc(managerDb, "tenants/company/settings/attendance");
    const schedule = { startTime: "08:00", workdays: [1, 2, 3, 4, 5], dailyHours: 8, updatedBy: "manager", updatedAt: serverTimestamp() };
    await setDoc(attendance, schedule);
    await expect(getDoc(doc(employeeDb, attendance.path))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(attendance, { ...schedule, startTime: "25:00" })).rejects.toMatchObject({ code: "permission-denied" });
    const notifications = doc(managerDb, "tenants/company/settings/notifications");
    await setDoc(notifications, { inAppLeaveRequests: false, updatedBy: "manager", updatedAt: serverTimestamp() });
    await expect(getDoc(doc(employeeDb, notifications.path))).rejects.toMatchObject({ code: "permission-denied" });
    const calendar = doc(managerDb, "tenants/company/settings/calendar");
    const legacy = { weekStartsOn: 1, includeWeekendsInLeaveDayCount: true, updatedBy: "manager", updatedAt: serverTimestamp() };
    await setDoc(calendar, legacy);
    await setDoc(calendar, { ...legacy, countryCode: "SZ" });
    expect((await getDoc(doc(employeeDb, calendar.path))).data()?.countryCode).toBe("SZ");
    await expect(setDoc(calendar, { ...legacy, countryCode: "XX" })).rejects.toMatchObject({ code: "permission-denied" });
    const birthday = doc(managerDb, "tenants/company/calendarEvents/birthday");
    await setDoc(birthday, {
      title: "Birthday", category: "birthday", startDate: "2026-11-20",
      endDate: "2026-11-20", description: "", createdBy: "manager", createdAt: serverTimestamp(),
    });
    expect((await getDoc(doc(employeeDb, birthday.path))).data()?.category).toBe("birthday");
  }, 60_000);

  it("allows HR to manage appearance while employees can only read it", async () => {
    const managerAppearance = doc(managerDb, "tenants/company/settings/appearance");
    const employeeAppearance = doc(employeeDb, managerAppearance.path);
    const appearance = { color: "red", corners: "rounded", updatedBy: "manager", updatedAt: serverTimestamp() };
    await setDoc(managerAppearance, appearance);
    expect((await getDoc(employeeAppearance)).data()).toMatchObject({ color: "red", corners: "rounded" });
    await expect(setDoc(employeeAppearance, { ...appearance, updatedBy: "worker" }))
      .rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(managerAppearance, { ...appearance, color: "invalid" }))
      .rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(managerAppearance, { ...appearance, corners: "invalid" }))
      .rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(managerAppearance, { ...appearance, updatedBy: "worker" }))
      .rejects.toMatchObject({ code: "permission-denied" });
  }, 60_000);

  it("keeps leave notification read receipts private to each HR admin", async () => {
    await adminDb.doc("tenants/company/leaveRequests/notification-test").set({
      employeeId: "employee", employeeName: "Worker", leaveType: "annual",
      status: "approved", createdAt: Timestamp.now(),
    });
    const managerRead = doc(managerDb, "tenants/company/members/manager/leaveNotificationReads/notification-test");
    const employeeRead = doc(employeeDb, managerRead.path);
    await setDoc(managerRead, { readAt: serverTimestamp() });
    await expect(getDoc(employeeRead)).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(employeeDb, "tenants/company/members/worker/leaveNotificationReads/notification-test"), {
      readAt: serverTimestamp(),
    })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(managerDb, "tenants/company/members/manager/leaveNotificationReads/nonexistent"), {
      readAt: serverTimestamp(),
    })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(managerRead, { readAt: serverTimestamp(), extra: true }))
      .rejects.toMatchObject({ code: "permission-denied" });

    const tsPath = "tenants/company/timesheets/employee__2026-05-04";
    await adminDb.doc(tsPath).set({ employeeId: "employee", day: "2026-05-04", hours: 8, updatedBy: "worker", updatedAt: Timestamp.now() });
    const tsRead = doc(managerDb, "tenants/company/members/manager/timesheetNotificationReads/employee__2026-05-04");
    await setDoc(tsRead, { readAt: serverTimestamp() });
    await expect(getDoc(doc(employeeDb, tsRead.path))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(employeeDb, "tenants/company/members/worker/timesheetNotificationReads/employee__2026-05-04"), { readAt: serverTimestamp() }))
      .rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(managerDb, "tenants/company/members/manager/timesheetNotificationReads/missing"), { readAt: serverTimestamp() }))
      .rejects.toMatchObject({ code: "permission-denied" });
    await getAdminAuth(admin).createUser({ uid: "manager2", email: "manager2@example.test", password: "password123" });
    await adminDb.doc("tenants/company/members/manager2").set({ role: "hr" });
    const app = initializeApp({ projectId, apiKey: "test" }, "notification-manager2");
    try {
      const secondAuth = getAuth(app);
      connectAuthEmulator(secondAuth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true });
      await signInWithEmailAndPassword(secondAuth, "manager2@example.test", "password123");
      const secondDb = getFirestore(app);
      const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(":");
      connectFirestoreEmulator(secondDb, host, Number(port));
      await expect(getDoc(doc(secondDb, managerRead.path))).rejects.toMatchObject({ code: "permission-denied" });
      const secondRead = doc(secondDb, "tenants/company/members/manager2/leaveNotificationReads/notification-test");
      expect((await getDoc(secondRead)).exists()).toBe(false);
      await setDoc(secondRead, { readAt: serverTimestamp() });
      expect((await getDoc(secondRead)).exists()).toBe(true);
    } finally {
      await deleteApp(app);
    }
  }, 60_000);

  it("allows a new company owner to create the account and complete setup atomically", async () => {
    const app = initializeApp({ projectId, apiKey: "test" }, "setup-owner");
    try {
      const ownerAuth = getAuth(app);
      connectAuthEmulator(ownerAuth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true });
      const ownerDb = getFirestore(app);
      const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(":");
      connectFirestoreEmulator(ownerDb, host, Number(port));
      const { user } = await createUserWithEmailAndPassword(ownerAuth, "owner@example.test", "password123");
      const tenant = doc(ownerDb, "tenants/new-company");
      const signup = writeBatch(ownerDb);
      signup.set(tenant, { name: "New company", ownerUid: user.uid, setupRequired: true, createdAt: serverTimestamp() });
      signup.set(doc(ownerDb, "tenants/new-company/members", user.uid), { role: "owner", email: user.email, createdAt: serverTimestamp() });
      signup.set(doc(ownerDb, "users", user.uid), { tenantId: tenant.id, email: user.email });
      await signup.commit();
      const appearance = doc(ownerDb, "tenants/new-company/settings/appearance");
      expect((await getDoc(appearance)).exists()).toBe(false);
      const setup = writeBatch(ownerDb);
      setup.set(appearance, { color: "red", corners: "rounded", updatedBy: user.uid, updatedAt: serverTimestamp() });
      setup.set(doc(ownerDb, "tenants/new-company/settings/calendar"), {
        countryCode: "SZ", weekStartsOn: 1, includeWeekendsInLeaveDayCount: true,
        updatedBy: user.uid, updatedAt: serverTimestamp(),
      });
      await setup.commit();
      expect((await getDoc(appearance)).data()).toMatchObject({ color: "red", corners: "rounded" });
      expect((await getDoc(doc(ownerDb, "tenants/new-company/settings/calendar"))).data()?.countryCode).toBe("SZ");
    } finally {
      await deleteApp(app);
    }
  }, 60_000);

  it("enforces disabled leave types for employee submissions", async () => {
    const settings = doc(managerDb, "tenants/company/settings/leaveTypes");
    await setDoc(settings, { sickEnabled: false, otherEnabled: true, updatedBy: "manager", updatedAt: serverTimestamp() });
    const request = {
      employeeId: "employee", employeeName: "Worker", requestedBy: "worker",
      leaveType: "sick", startDate: "2026-11-20", endDate: "2026-11-20",
      reason: "Test", status: "pending", createdAt: serverTimestamp(),
    };
    await expect(setDoc(doc(employeeDb, "tenants/company/leaveRequests/sick-disabled"), request))
      .rejects.toMatchObject({ code: "permission-denied" });
    await setDoc(doc(employeeDb, "tenants/company/leaveRequests/other-enabled"), { ...request, leaveType: "other" });
    await expect(setDoc(doc(employeeDb, settings.path), {
      sickEnabled: true, otherEnabled: true, updatedBy: "worker", updatedAt: serverTimestamp(),
    })).rejects.toMatchObject({ code: "permission-denied" });
  }, 60_000);
  it("protects company entitlements, ticket conversations and suspended writes", async () => {
    await adminDb.doc("users/manager").set({ tenantId: "company", email: "manager@example.test" });
    await adminDb.doc("plans/starter").set({ features: ["attendance"] });
    await adminDb.doc("tenants/company/members/manager").set({ role: "owner" });
    const tenant = doc(managerDb, "tenants/company");
    await expect(updateDoc(tenant, { plan: "starter" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(updateDoc(tenant, { status: "active" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(updateDoc(tenant, { featureOverrides: { grant: ["payroll"] } })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(managerDb, "tenants/forged"), { ownerUid: "manager", plan: "starter" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(getDoc(doc(managerDb, "hqStaff/manager"))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(getDoc(doc(managerDb, "hqAudit/entry"))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(managerDb, "plans/starter"), { features: ["payroll"] })).rejects.toMatchObject({ code: "permission-denied" });
    expect((await getDoc(doc(managerDb, "plans/starter"))).exists()).toBe(true);
    const at = "2026-11-20T12:00:00.000Z";
    const message = { from: "customer", author: "manager@example.test", body: "Help", at };
    const ticket = { subject: "Problem", tenantId: "company", tenantName: "Company", from: "manager@example.test", status: "open", priority: "medium", messages: [message], createdAt: at, updatedAt: at };
    const ticketRef = doc(managerDb, "tickets/example");
    await setDoc(ticketRef, ticket);
    expect((await getDocs(query(collection(managerDb, "tickets"), where("tenantId", "==", "company")))).size).toBe(1);
    await expect(getDoc(doc(employeeDb, "tickets/example"))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(managerDb, "tickets/spoof"), { ...ticket, from: "other@example.test" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(managerDb, "tickets/staff"), { ...ticket, messages: [{ ...message, from: "staff" }] })).rejects.toMatchObject({ code: "permission-denied" });
    const reply = { ...message, body: "More detail", at: "2026-11-20T12:01:00.000Z" };
    await updateDoc(ticketRef, { messages: [message, reply], updatedAt: reply.at });
    await expect(updateDoc(ticketRef, { messages: [{ ...message, body: "rewritten" }, reply, reply], updatedAt: reply.at })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(updateDoc(ticketRef, { status: "closed" })).rejects.toMatchObject({ code: "permission-denied" });
    await adminDb.doc("tickets/example").update({ status: "closed" });
    await expect(updateDoc(ticketRef, { messages: [message, reply, reply], updatedAt: reply.at })).rejects.toMatchObject({ code: "permission-denied" });
    await adminDb.doc("tenants/company").update({ status: "suspended" });
    await expect(setDoc(doc(employeeDb, "tenants/company/timesheets/employee__2026-11-21"), {
      employeeId: "employee", day: "2026-11-21", hours: 8, updatedBy: "worker", updatedAt: serverTimestamp(),
    })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(managerDb, "tenants/company/payRuns/2026-11"), { status: "finalized" })).rejects.toMatchObject({ code: "permission-denied" });
    await adminDb.doc("tenants/company").update({ status: "active" });
  }, 60_000);

});
