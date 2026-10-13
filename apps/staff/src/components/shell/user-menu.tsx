"use client";

import { Button } from "@crm/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@crm/ui/components/ui/dropdown-menu";
import { LogOutIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

export interface UserMenuProps {
  readonly name: string;
  readonly email: string;
  readonly guest: boolean;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/u);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase();
}

/**
 * User menu (design-system §3.1): who is signed in and "Logg ut". Sign-out deletes the CRM session (Better Auth),
 * then shows the sign-in page. A failure stays on screen as a visible alert with "Prøv igjen" (§6.4: never only an
 * invisible or transient channel) until the user retries or closes it.
 */
export function UserMenu({ name, email, guest }: UserMenuProps) {
  const t = useTranslations("shell.user");
  const signOut = useTranslations("signOut");
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  async function end(): Promise<void> {
    // On "Prøv igjen" the alert (and the focused button in it) stays until the outcome is known.
    try {
      const response = await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      if (!response.ok) throw new Error(`sign-out: ${String(response.status)}`);
      router.replace("/sign-in");
      router.refresh();
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" aria-label={t("label", { name })} />}>
          <span
            aria-hidden
            className="flex size-6 items-center justify-center rounded-full bg-secondary text-xs font-medium text-secondary-foreground"
          >
            {initials(name)}
          </span>
          <span className="hidden max-w-40 truncate lg:inline">{name}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="flex flex-col gap-0.5 text-foreground">
              <span className="text-sm font-medium">{name}</span>
              <span className="text-xs font-normal text-muted-foreground">{email}</span>
              {guest ? <span className="text-xs font-normal text-muted-foreground">{t("guest")}</span> : null}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => void end()}>
            <LogOutIcon aria-hidden />
            {signOut("label")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <div role="alert" className="contents">
        {failed ? (
          <div className="fixed inset-x-4 top-16 z-40 flex flex-wrap items-center gap-2 rounded-md border border-destructive-subtle-foreground/30 bg-destructive-subtle p-3 text-sm text-destructive-subtle-foreground shadow-overlay sm:left-auto sm:w-96">
            <p className="min-w-0 flex-1">{signOut("failed")}</p>
            <Button size="sm" variant="outline" onClick={() => void end()}>
              {signOut("retry")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setFailed(false);
              }}
            >
              {signOut("dismiss")}
            </Button>
          </div>
        ) : null}
      </div>
    </>
  );
}
