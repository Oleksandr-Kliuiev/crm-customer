import type * as Identity from "@crm/core/identity";
import type { SessionUser } from "@crm/core/identity";
import { beforeEach, describe, expect, it, vi } from "vitest";

// requireApiUser / requireUserFor: the code that turns a session into 401 / 403 / redirect for apps/staff.
// Session validity itself (revoke, 8 h, roles.sync) is covered by test/int/identity-sessions.test.ts.

const mocks = vi.hoisted(() => ({
  authenticate: vi.fn<() => Promise<SessionUser | null>>(),
  recordAccessDenied: vi.fn<() => Promise<void>>(),
  redirect: vi.fn((url: string): never => {
    throw new Error(`redirect:${url}`);
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(new Headers()) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect, unstable_rethrow: () => undefined }));
vi.mock("./auth.ts", () => ({ getIdentityAuth: () => ({}) }));
vi.mock("./db.ts", () => ({ getDatabase: () => ({ db: {} }) }));
vi.mock("./config.ts", () => ({ getLogger: () => ({ error: vi.fn() }) }));
vi.mock("@crm/core/identity", async (original) => ({
  ...(await original<typeof Identity>()),
  authenticate: mocks.authenticate,
  recordAccessDenied: mocks.recordAccessDenied,
}));

const { requireApiUser, requireUserFor } = await import("./session.ts");

function user(roles: SessionUser["roles"], restriction: SessionUser["restriction"] = null): SessionUser {
  return { id: "u1", sessionId: "s1", roles, restriction } as unknown as SessionUser;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.recordAccessDenied.mockResolvedValue();
});

describe("requireApiUser", () => {
  it("answers 401 without a session (absent, revoked or older than 8 h) and audits nothing", async () => {
    mocks.authenticate.mockResolvedValue(null);
    const result = await requireApiUser("dashboard.view");
    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(401);
    expect(mocks.recordAccessDenied).not.toHaveBeenCalled();
  });

  it("answers 403 and audits the refusal when the policy denies (e.g. roles removed by roles.sync)", async () => {
    const viewer = user([], "no_roles");
    mocks.authenticate.mockResolvedValue(viewer);
    const result = await requireApiUser("dashboard.view");
    expect((result as Response).status).toBe(403);
    expect(mocks.recordAccessDenied).toHaveBeenCalledWith({}, viewer, "dashboard.view");
  });

  it("answers 403 to a Viewer on an Admin action", async () => {
    mocks.authenticate.mockResolvedValue(user(["Viewer"]));
    expect(((await requireApiUser("admin.users.view")) as Response).status).toBe(403);
  });

  it("returns the user when the policy allows", async () => {
    const admin = user(["Admin"]);
    mocks.authenticate.mockResolvedValue(admin);
    expect(await requireApiUser("admin.audit.view")).toBe(admin);
    expect(mocks.recordAccessDenied).not.toHaveBeenCalled();
  });
});

describe("requireUserFor", () => {
  it("redirects to sign-in without a session", async () => {
    mocks.authenticate.mockResolvedValue(null);
    await expect(requireUserFor("dashboard.view")).rejects.toThrow(/^redirect:\/sign-in/);
  });

  it("audits and redirects to the no-access page when the policy denies", async () => {
    mocks.authenticate.mockResolvedValue(user(["Jury"]));
    await expect(requireUserFor("workspace.enter")).rejects.toThrow("redirect:/no-access?action=workspace.enter");
    expect(mocks.recordAccessDenied).toHaveBeenCalledOnce();
  });
});
