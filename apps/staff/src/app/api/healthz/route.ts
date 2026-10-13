import { healthz } from "@crm/web/health";

// Liveness: no I/O, no auth (S1-contracts §5).
export const dynamic = "force-dynamic";

export function GET(): Response {
  return healthz();
}
