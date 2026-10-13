"use client";

import en from "../../messages/en.json" with { type: "json" };
import nb from "../../messages/nb.json" with { type: "json" };
import "./globals.css";

/**
 * Last resort when the root layout itself fails (no message provider, no language from the request): the text from
 * both catalogs, Norwegian first (the default language), and the "Feilkode" for support (design-system §6.6).
 */
export default function GlobalError({ error, reset }: { readonly error: Error & { digest?: string }; readonly reset: () => void }) {
  return (
    <html lang="nb">
      <body className="bg-background text-foreground">
        <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-4 py-10">
          {[nb, en].map((messages, index) => (
            <section key={messages.errors.title} lang={index === 0 ? "nb" : "en"} role={index === 0 ? "alert" : undefined}>
              <h1 className="text-xl font-semibold">{messages.errors.title}</h1>
              <p className="mt-2 text-sm">{messages.errors.lead}</p>
              {error.digest === undefined ? null : (
                <p className="mt-2 font-mono text-xs">{messages.errors.code.replace("{code}", error.digest)}</p>
              )}
            </section>
          ))}
          <button
            type="button"
            className="focus-ring h-(--control-h-public) self-start rounded-md border px-4 text-sm font-medium"
            onClick={reset}
          >
            {[nb.errors.retry, en.errors.retry].join(" / ")}
          </button>
        </main>
      </body>
    </html>
  );
}
