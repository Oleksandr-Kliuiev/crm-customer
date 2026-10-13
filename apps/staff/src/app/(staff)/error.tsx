"use client";

import { ErrorAlert } from "../../components/error-alert.tsx";

/** Section error inside the workspace frame (design-system §6.6): sidebar and header stay usable. */
export default function StaffError({ error, reset }: { readonly error: Error & { digest?: string }; readonly reset: () => void }) {
  return <ErrorAlert error={error} reset={reset} />;
}
