import { describe, expect, it } from "vitest";
import { can } from "@crm/core/identity";
import { footerItems, isCurrent, navGroups } from "./nav-items.ts";

describe("staff navigation", () => {
  it("lists the design-system §3.2 sections; only I dag is built in S1", () => {
    const items = navGroups().flatMap((group) => group.items);
    expect(items.map((item) => item.key)).toEqual([
      "today",
      "notifications",
      "tasks",
      "organizations",
      "people",
      "applications",
      "events",
      "meetings",
      "forms",
      "email",
    ]);
    expect(items.filter((item) => item.available).map((item) => item.key)).toEqual(["today"]);
  });

  it("shows Admin only to admins and Mine vurderinger only to jury members", () => {
    const keys = (roles: readonly ("Admin" | "Advisor" | "Viewer" | "Jury")[]) =>
      footerItems({ admin: can({ roles }, "admin.users.view"), jury: can({ roles }, "jury.assignments.view") }).map(
        (item) => item.key,
      );
    expect(keys(["Admin"])).toEqual(["settings", "admin"]);
    expect(keys(["Advisor"])).toEqual(["settings"]);
    expect(keys(["Viewer"])).toEqual(["settings"]);
    expect(keys(["Advisor", "Jury"])).toEqual(["settings", "myReviews"]);
  });

  it("marks the current section", () => {
    const [admin] = footerItems({ admin: true, jury: false }).filter((item) => item.key === "admin");
    const today = navGroups()[0]?.items[0];
    expect(admin && isCurrent(admin, "/admin/audit")).toBe(true);
    expect(today && isCurrent(today, "/")).toBe(true);
    expect(today && isCurrent(today, "/admin/users")).toBe(false);
  });
});
