/** Better Auth's redirect URI for the Microsoft provider; register exactly this URI in Entra (docs/ops). */
export function callbackUrl(betterAuthUrl: string): string {
  return `${betterAuthUrl.replace(/\/+$/, "")}/api/auth/callback/microsoft`;
}
