"use client";

import { Button } from "@crm/ui/components/ui/button";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { revokeSessionsAction } from "../actions.ts";

/**
 * "Avslutt økter" (design-system §6.1 class C: cannot be undone, so it asks first). A native modal `<dialog>` keeps
 * focus inside, closes on Esc and returns focus to the button; the first focusable element, "Avbryt", gets the
 * initial focus, not the destructive button. The result is announced in a polite status region; an error stays visible as an alert.
 */
export function RevokeSessions({
  userId,
  name,
  activeSessions,
  isSelf,
}: {
  readonly userId: string;
  readonly name: string;
  /** Shown in the confirmation: class C states the consequence with numbers (§6.1). */
  readonly activeSessions: number;
  /** The admin's own row: ending the sessions signs this browser out too, and the dialog says so. */
  readonly isSelf: boolean;
}) {
  const t = useTranslations("admin.users.revoke");
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ readonly count: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const titleId = `revoke-title-${userId}`;

  function confirm(): void {
    if (pending) return;
    startTransition(async () => {
      try {
        const outcome = await revokeSessionsAction(userId);
        setFailed(false);
        setResult(outcome);
        dialog.current?.close();
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        variant="outline"
        size="sm"
        aria-label={t("buttonLabel", { name })}
        onClick={() => {
          setFailed(false);
          setResult(null);
          dialog.current?.showModal();
        }}
      >
        {t("button")}
      </Button>
      <span role="status" className="text-xs text-muted-foreground">
        {result === null ? null : t("done", { name, count: result.count })}
      </span>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border bg-popover p-6 text-popover-foreground shadow-overlay backdrop:bg-black/50"
      >
        <h2 id={titleId} className="text-base font-semibold">
          {t("title", { name })}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {isSelf ? t("bodySelf", { count: activeSessions }) : t("body", { name, count: activeSessions })}
        </p>
        {failed ? (
          <p role="alert" className="mt-3 rounded-md bg-destructive-subtle p-2 text-sm text-destructive-subtle-foreground">
            {t("failed")}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => {
              dialog.current?.close();
            }}
          >
            {t("cancel")}
          </Button>
          <Button variant="destructive-solid" onClick={confirm} aria-disabled={pending}>
            {pending ? t("pending") : isSelf ? t("confirmSelf") : t("confirm", { count: activeSessions })}
          </Button>
        </div>
      </dialog>
    </div>
  );
}
