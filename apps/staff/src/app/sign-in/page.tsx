import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { SignInPanel } from "../../components/sign-in-panel.tsx";
import { StaffShell } from "../../components/staff-shell.tsx";
import { safeReturnPath } from "../../server/return-path.ts";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("signIn");
  return { title: t("title") };
}

/** Error codes Better Auth and the sign-in button report; anything else is shown as `unknown`. */
const ERROR_CODE = /^[a-z][a-z0-9_]{0,63}$/;

/**
 * Sign-in page (S1-contracts §5 allowlist: no session required). Renders no user data and touches no database; the
 * Microsoft button starts the OIDC flow through /api/auth and returns to `?next=` (same-origin paths only).
 */
export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { error, next } = await searchParams;
  const returnTo = safeReturnPath(next) ?? "/";
  const code = typeof error === "string" ? (ERROR_CODE.test(error) ? error : "unknown") : null;
  const t = await getTranslations("signIn");
  return (
    <StaffShell touch>
      <section aria-labelledby="sign-in-title" className="mx-auto w-full max-w-sm rounded-xl border bg-card p-6 shadow-raised sm:p-8">
        <h1 id="sign-in-title" className="text-xl font-semibold">
          {t("title")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("lead")}</p>
        <SignInPanel initialError={code} returnTo={returnTo} />
      </section>
    </StaffShell>
  );
}
