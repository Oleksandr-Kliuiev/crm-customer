import { FORMATS, TIME_ZONE } from "@crm/ui/formats";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Exercises the app's next-intl request configuration (design-system §10.1): locale from the cookie, Oslo time zone
// and the named formats. next-intl's getRequestConfig only returns the factory, so it is replaced by the identity.
const request = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  acceptLanguage: null as string | null,
  userLocale: null as "nb" | "en" | null,
}));

vi.mock("next-intl/server", () => ({ getRequestConfig: (factory: unknown) => factory }));
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => (request.cookie === undefined ? undefined : { value: request.cookie }) }),
  headers: () => Promise.resolve(new Headers(request.acceptLanguage ? { "accept-language": request.acceptLanguage } : {})),
}));

vi.mock("../server/session.ts", () => ({ signedInLocale: () => Promise.resolve(request.userLocale) }));

type RequestConfigFactory = () => Promise<{
  locale: string;
  timeZone: string;
  formats: unknown;
  messages: Record<string, unknown>;
}>;

async function loadConfig() {
  const { default: factory } = (await import("./request.ts")) as unknown as { default: RequestConfigFactory };
  return factory();
}

describe("staff i18n request config", () => {
  beforeEach(() => {
    request.cookie = undefined;
    request.acceptLanguage = null;
    request.userLocale = null;
  });

  it("uses the signed-in user's language over the device cookie", async () => {
    request.cookie = "nb";
    request.userLocale = "en";
    expect(await loadConfig()).toMatchObject({ locale: "en-GB" });
  });

  it("renders the English cookie as en-GB in Europe/Oslo with the named formats", async () => {
    request.cookie = "en";
    const config = await loadConfig();
    expect(config).toMatchObject({ locale: "en-GB", timeZone: TIME_ZONE, formats: FORMATS });
    expect(TIME_ZONE).toBe("Europe/Oslo");
    expect(config.messages).toHaveProperty("common");
  });

  it("defaults to nb with the same time zone and formats", async () => {
    request.acceptLanguage = "sv-SE";
    expect(await loadConfig()).toMatchObject({ locale: "nb", timeZone: "Europe/Oslo", formats: FORMATS });
  });
});
