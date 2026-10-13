"use client";

import { ErrorAlert } from "../components/error-alert.tsx";

/**
 * Errors outside the workspace (sign-in, no access, the jury layout itself): localized, with "Feilkode", inside the
 * root layout so language and theme still apply (design-system §6.6). The skip link target is kept.
 */
export default function RootError({ error, reset }: { readonly error: Error & { digest?: string }; readonly reset: () => void }) {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-xl items-center px-4 py-10">
      <ErrorAlert error={error} reset={reset} touch />
    </main>
  );
}
