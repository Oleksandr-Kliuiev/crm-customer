import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import en from "../../../../../../messages/en.json" with { type: "json" };
import nb from "../../../../../../messages/nb.json" with { type: "json" };
import { auditDetailParts, type DetailFormat } from "./audit-details.ts";

function formatFor(locale: "nb" | "en"): DetailFormat {
  const messages = locale === "nb" ? nb : en;
  const intlLocale = locale === "nb" ? "nb" : "en-GB";
  const t = createTranslator({ locale: intlLocale, messages, namespace: "admin.audit" });
  const roles = createTranslator({ locale: intlLocale, messages, namespace: "roles" });
  return {
    text: (key, values) => t(`details.${key}`, values),
    role: (code) => (code in messages.roles ? roles(code as keyof typeof messages.roles) : null),
    policyAction: (code) => (code === "admin.audit.view" ? t("policyActions.admin_audit_view") : null),
    list: (items) => new Intl.ListFormat(intlLocale, { type: "conjunction" }).format(items),
    date: (value) => value.toISOString().slice(0, 10),
  };
}

describe("audit details in words", () => {
  it("describes a role change with localized role names", () => {
    expect(auditDetailParts({ before: [], after: ["Advisor", "Jury"], source: "sign_in" }, formatFor("nb"))).toEqual([
      `Roller: ingen → ${nb.roles.Advisor} og ${nb.roles.Jury}`,
      "ved innlogging",
    ]);
    expect(auditDetailParts({ before: ["Admin"], after: ["Viewer"], source: "roles_sync" }, formatFor("en"))).toEqual([
      `Roles: ${en.roles.Admin} → ${en.roles.Viewer}`,
      "from Entra ID (sync)",
    ]);
  });

  it("skips internal ids, false and null, and counts with plurals", () => {
    expect(auditDetailParts({ sessionId: "0199c3a4", guest: false }, formatFor("nb"))).toEqual([]);
    expect(auditDetailParts({ sessionId: "0199c3a4", guest: true }, formatFor("nb"))).toEqual(["Gjest"]);
    expect(auditDetailParts({ sessions: 0 }, formatFor("nb"))).toEqual(["ingen økter avsluttet"]);
    expect(auditDetailParts({ sessionsRevoked: 2 }, formatFor("en"))).toEqual(["2 sessions ended"]);
  });

  it("names the refused page and the reason", () => {
    expect(auditDetailParts({ action: "admin.audit.view", restriction: null }, formatFor("nb"))).toEqual([
      "Gjaldt: Revisjonslogg",
    ]);
    expect(auditDetailParts({ action: "unknown.code", restriction: "no_roles" }, formatFor("en"))).toEqual([
      "action: unknown.code",
      "no role",
    ]);
  });

  it("falls back to key: value for unknown details", () => {
    expect(auditDetailParts({ port: "graph", cutoff: "2024-10-13T00:00:00.000Z", deleted: "3" }, formatFor("en"))).toEqual([
      "port: graph",
      "older than 2024-10-13",
      "3 events deleted",
    ]);
  });
});
