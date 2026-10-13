import { getIdentityAuth } from "../../../../server/auth.ts";

// Better Auth endpoints (S1-contracts §5: no session required; protected by OIDC state, PKCE and issuer checks).
// Only sign-in, the Microsoft callback and sign-out are reachable; every other path answers 404.
export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return getIdentityAuth().handler(request);
}

export function POST(request: Request): Promise<Response> {
  return getIdentityAuth().handler(request);
}
