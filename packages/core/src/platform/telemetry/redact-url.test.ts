import { describe, expect, it } from "vitest";
import { REDACTED_SEGMENT as R, redactSpanName, redactTelemetryAttributes, redactUrl } from "./redact-url.ts";

describe("redactUrl", () => {
  it.each([
    ["drops query and fragment", "https://crm.example.no/admin/audit?email=a@b.no#top", "https://crm.example.no/admin/audit"],
    ["masks the segment after /t/", "/t/abc123", `/t/${R}`],
    ["masks unsubscribe tokens", "/unsubscribe/xyz?x=1", `/unsubscribe/${R}`],
    ["masks long opaque segments anywhere", "/files/AbCdEfGhIjKlMnOpQrStUvWxYz012345", `/files/${R}`],
    [
      "masks JWT-like segments",
      "/cb/eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl",
      `/cb/${R}`,
    ],
    ["keeps UUID ids", "/crm/0199f0a0-abcd-7000-8000-000000000001/edit", "/crm/0199f0a0-abcd-7000-8000-000000000001/edit"],
    ["keeps short ids and words", "/api/healthz", "/api/healthz"],
    ["drops user info", "https://user:pass@host.no/x", "https://host.no/x"],
    ["handles the bare root", "/", "/"],
  ])("%s", (_label, input, expected) => {
    expect(redactUrl(input)).toBe(expected);
  });

  it("never throws on malformed absolute URLs", () => {
    expect(redactUrl("http://[bad")).toBe(R);
  });
});

describe("redactTelemetryAttributes", () => {
  it("redacts URL attributes and drops query attributes", () => {
    expect(
      redactTelemetryAttributes({
        "url.full": "https://skjema.example.no/t/secret-token-value?x=1",
        "url.path": "/verify/abc",
        "url.query": "email=a@b.no",
        "http.target": "/t/abc?y=2",
        "http.response.status_code": 200,
      }),
    ).toEqual({
      "url.full": `https://skjema.example.no/t/${R}`,
      "url.path": `/verify/${R}`,
      "http.target": `/t/${R}`,
      "http.response.status_code": 200,
    });
  });

  it("drops user agent and client address and redacts the Next.js span name attribute", () => {
    expect(
      redactTelemetryAttributes({
        "user_agent.original": "Mozilla/5.0",
        "http.user_agent": "Mozilla/5.0",
        "client.address": "203.0.113.7",
        "http.client_ip": "203.0.113.7",
        "next.span_name": "fetch GET https://api.example.no/t/abc?sig=xyz",
      }),
    ).toEqual({ "next.span_name": `fetch GET https://api.example.no/t/${R}` });
  });
});

describe("redactSpanName", () => {
  it("redacts URLs and paths inside span names and keeps other words", () => {
    expect(redactSpanName("fetch GET https://blob.example.no/c/file?sv=1&sig=secret")).toBe(
      "fetch GET https://blob.example.no/c/file",
    );
    expect(redactSpanName("GET /nb/t/eyJhbGciOi.eyJzdWIiOi.c2ln?x=1")).toBe(`GET /nb/t/${R}`);
    expect(redactSpanName("render route (app) /[locale]")).toBe("render route (app) /[locale]");
  });
});
