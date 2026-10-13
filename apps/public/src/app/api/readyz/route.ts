import { createReadyzHandler } from "@crm/web/health";
import { getLogger } from "../../../server/config.ts";
import { getDatabase } from "../../../server/db.ts";

// Readiness: database ping, status only (S1-contracts §5).
export const dynamic = "force-dynamic";

let handler: ((request: Request) => Promise<Response>) | undefined;

export function GET(request: Request): Promise<Response> {
  // Created on first request, so `next build` never needs runtime configuration.
  handler ??= createReadyzHandler({ getPool: () => getDatabase().pool, logger: getLogger() });
  return handler(request);
}
