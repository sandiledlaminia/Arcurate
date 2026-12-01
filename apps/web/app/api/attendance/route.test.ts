import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  firestore: vi.fn(),
}));

vi.mock("firebase-admin/app", () => ({ getApps: () => [{}], initializeApp: vi.fn(), applicationDefault: vi.fn() }));
vi.mock("firebase-admin/auth", () => ({ getAuth: () => ({ verifyIdToken: mocks.verify }) }));
vi.mock("firebase-admin/firestore", async (importOriginal) => ({
  ...await importOriginal<typeof import("firebase-admin/firestore")>(),
  getFirestore: mocks.firestore,
}));

import { POST } from "./route";

type Ref = { path: string; collection: (name: string) => { doc: (id: string) => Ref } };
function ref(path: string): Ref {
  return { path, collection: (name) => ({ doc: (id) => ref(`${path}/${name}/${id}`) }) };
}

describe("attendance API", () => {
  const documents = new Map<string, Record<string, unknown>>();

  beforeEach(() => {
    documents.clear();
    vi.useRealTimers();
    mocks.verify.mockReset().mockResolvedValue({ uid: "user", email: "worker@example.test", email_verified: true });
    mocks.firestore.mockReturnValue({
      doc: ref,
      runTransaction: async (callback: (transaction: unknown) => unknown) => callback({
        get: async (document: Ref) => ({
          exists: documents.has(document.path),
          data: () => documents.get(document.path),
        }),
        create: (document: Ref, value: Record<string, unknown>) => documents.set(document.path, value),
        update: (document: Ref, value: Record<string, unknown>) => documents.set(document.path, { ...documents.get(document.path), ...value }),
      }),
    });
    documents.set("users/user", { tenantId: "company", employeeId: "employee" });
    documents.set("tenants/company/attendanceTags/door", { active: true });
    documents.set("tenants/company/employees/employee", { status: "active", email: "worker@example.test", fullName: "Worker" });
  });

  function request(requestId: string, token = "token") {
    return new Request("https://attendance.example/api/attendance", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ tenantId: "company", tagId: "door", requestId }),
    });
  }

  function selfService(requestId: string, action: "check-in" | "check-out") {
    return new Request("https://attendance.example/api/attendance", {
      method: "POST",
      headers: { authorization: "Bearer token", "content-type": "application/json" },
      body: JSON.stringify({ tenantId: "company", action, requestId }),
    });
  }

  it("rejects unverified employees, inactive profiles and revoked tags", async () => {
    mocks.verify.mockResolvedValueOnce({ uid: "user", email_verified: false });
    expect((await POST(request("a"))).status).toBe(403);
    documents.set("tenants/company/employees/employee", { status: "inactive", email: "worker@example.test" });
    expect((await POST(request("b"))).status).toBe(403);
    documents.set("tenants/company/employees/employee", { status: "active", email: "worker@example.test", fullName: "Worker" });
    documents.set("tenants/company/attendanceTags/door", { active: false });
    expect((await POST(request("c"))).status).toBe(403);
    documents.set("tenants/company/attendanceTags/door", { active: true });
    documents.set("users/user", { tenantId: "other-company", employeeId: "employee" });
    expect((await POST(request("d"))).status).toBe(403);
    mocks.verify.mockRejectedValueOnce({ code: "auth/id-token-revoked" });
    expect((await POST(request("e"))).status).toBe(401);
    expect([...documents.keys()].filter((path) => path.includes("/attendance/"))).toHaveLength(0);
  });

  it("blocks suspended companies and disabled attendance", async () => {
    documents.set("tenants/company", { status: "suspended" });
    expect((await POST(request("suspended"))).status).toBe(403);
    documents.set("tenants/company", { status: "active", plan: "starter" });
    documents.set("plans/starter", { features: ["leave"] });
    expect((await POST(request("disabled"))).status).toBe(403);
    documents.set("tenants/company", { status: "active", plan: "starter", featureOverrides: { grant: ["attendance"] } });
    expect((await POST(request("enabled"))).status).toBe(200);
  });

  it("records at most one pair and preserves duplicate responses on retry", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-04T08:00:00Z"));
    expect(await (await POST(request("first"))).json()).toEqual({ action: "check-in", day: "2026-03-04" });
    expect((await (await POST(request("duplicate"))).json()).action).toBe("duplicate");
    vi.advanceTimersByTime(60_000);
    expect((await (await POST(request("duplicate"))).json()).action).toBe("duplicate");
    expect((await (await POST(request("second"))).json()).action).toBe("check-out");
    expect((await (await POST(request("third"))).json()).action).toBe("complete");
    const records = [...documents.entries()].filter(([path]) => path.includes("/attendance/"));
    expect(records).toHaveLength(1);
    expect(records[0][1]).toMatchObject({ verification: "unverified", reviewStatus: "pending", checkOutRequestId: "second" });
  });

  it("requires explicit check-in before check-out and makes retries idempotent", async () => {
    expect((await POST(selfService("early", "check-out"))).status).toBe(409);
    expect((await (await POST(selfService("in", "check-in"))).json()).action).toBe("check-in");
    expect((await (await POST(selfService("in", "check-in"))).json()).action).toBe("check-in");
    expect((await POST(selfService("in-again", "check-in"))).status).toBe(409);
    expect((await POST(selfService("in", "check-out"))).status).toBe(409);
    expect((await (await POST(selfService("out", "check-out"))).json()).action).toBe("check-out");
    expect((await POST(selfService("out-again", "check-out"))).status).toBe(409);
    const records = [...documents.entries()].filter(([path]) => path.includes("/attendance/"));
    expect(records).toHaveLength(1);
    expect(records[0][1]).toMatchObject({
      checkInSource: "self-service", checkOutSource: "self-service",
      verification: "unverified", reviewStatus: "pending",
    });
  });
});
