import type shared from "@crm/ui/messages/nb.json";
import type { FORMATS } from "@crm/ui/formats";
import type { IntlLocale } from "@crm/ui/locales";
import type messages from "./messages/nb.json";

declare module "next-intl" {
  interface AppConfig {
    Locale: IntlLocale;
    Messages: typeof shared & typeof messages;
    Formats: typeof FORMATS;
  }
}

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      /** Set by Next.js and inlined at build time; dot access lets it drop Node.js-only code from Edge bundles. */
      readonly NEXT_RUNTIME?: "nodejs" | "edge";
    }
  }
}
