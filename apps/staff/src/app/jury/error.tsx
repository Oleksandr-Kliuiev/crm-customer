"use client";

import { ErrorAlert } from "../../components/error-alert.tsx";

/** Error on a jury page, inside the jury frame (design-system §4.13, §6.6); 44 px target for phones. */
export default function JuryError({ error, reset }: { readonly error: Error & { digest?: string }; readonly reset: () => void }) {
  return <ErrorAlert error={error} reset={reset} touch />;
}
