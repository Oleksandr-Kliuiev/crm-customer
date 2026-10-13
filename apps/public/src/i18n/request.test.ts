import { FORMATS } from "@crm/ui/formats";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Exercises the app's next-intl request configuration (design-system §10.1): locale from the root `[locale]` segment
// or the proxy header, Oslo time zone and the named formats. getRequestConfig only returns the factory.
const request = vi.hoisted(() => ({ segment: undefined as string | undefined, proxyLocale: null as string | null }));

vi.mock("next-intl/server", () => ({ getRequestConfig: (factory: unknown) => factory }));
vi.mock("next/root-params", () => ({ locale: () => Promise.resolve(request.segment) }));
vi.mock("next/headers", () => ({
  headers: () => Promise.resolve(new Headers(request.proxyLocale ? { "x-next-intl-locale": request.proxyLocale } : {})),
}));

type RequestConfigFactory = () => Promise<{ locale: string; timeZone: string; formats: unknown }>;

async function loadConfig() {
  const { default: factory } = (await import("./request.ts")) as unknown as { default: RequestConfigFactory };
  return factory();
}

describe("public i18n request config", () => {
  beforeEach(() => {
    request.segment = undefined;
    request.proxyLocale = null;
  });

  it("renders the en-GB segment in Europe/Oslo with the named formats", async () => {
    request.segment = "en-GB";
    expect(await loadConfig()).toEqual(
      expect.objectContaining({ locale: "en-GB", timeZone: "Europe/Oslo", formats: FORMATS }),
    );
  });

  it("uses the proxy's locale where there is no segment (global-not-found), else nb", async () => {
    request.proxyLocale = "en-GB";
    expect(await loadConfig()).toMatchObject({ locale: "en-GB", timeZone: "Europe/Oslo" });
    request.proxyLocale = "de";
    expect(await loadConfig()).toMatchObject({ locale: "nb", timeZone: "Europe/Oslo", formats: FORMATS });
  });
});
