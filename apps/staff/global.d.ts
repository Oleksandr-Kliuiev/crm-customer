import type shared from "@crm/ui/messages/nb.json";
import type messages from "./messages/nb.json";
import type { routing } from "./src/i18n/routing.ts";

declare module "next-intl" {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof shared & typeof messages;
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
