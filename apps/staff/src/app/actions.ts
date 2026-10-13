"use server";

import { setUserLocale } from "@crm/core/identity";
import { isLocale } from "@crm/ui/locales";
import { getDatabase } from "../server/db.ts";
import { requireUser } from "../server/session.ts";

/**
 * Stores the signed-in user's UI language in `users.locale` (design-system §10.1). The language switcher also writes
 * the device cookie, so the sign-in page of the same browser speaks the same language. Unknown values are ignored.
 */
export async function setLocaleAction(locale: string): Promise<void> {
  const user = await requireUser();
  if (!isLocale(locale)) return;
  await setUserLocale(getDatabase().db, user, locale);
}
