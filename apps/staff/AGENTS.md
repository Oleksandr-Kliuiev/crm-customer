<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Проект (CRM, apps/staff)

Дополняет корневой [AGENTS.md](../../AGENTS.md). Блок выше генерирует `next dev` — не править.

| Файл | Назначение |
|---|---|
| `next.config.ts` | standalone, `outputFileTracingRoot` = корень монорепозитория, статические заголовки (`@crm/web/security`), загрузка корневого `.env` локально |
| `src/proxy.ts` | CSP с nonce на каждый запрос (`@crm/web/proxy`); маршрутизации по языку нет |
| `src/instrumentation.ts` → `src/instrumentation-node.ts` | только Node.js (guard `process.env.NEXT_RUNTIME` в точечной форме): проверка конфигурации при старте (выход при ошибке), телеметрия при `APPLICATIONINSIGHTS_CONNECTION_STRING` |
| `src/i18n/` | язык запроса (`locale.ts`: cookie `crm_locale` → Accept-Language → nb), `request.ts` (`en` → `en-GB`, `Europe/Oslo`, именованные форматы `@crm/ui/formats`) |
| `src/app/layout.tsx`, `page.tsx`, `not-found.tsx` | корневой layout: `<html lang data-theme data-density>` и `color-scheme` с сервера из cookie; страницы; 404 рендерится сервером внутри layout |
| `src/components/` | `StaffShell` (каркас с меню языка и темы), переключатель языка, 404 |
| `src/app/fonts.ts` | Inter через `next/font/google` (только staff; `--font-inter` на `<html>`, tokens.md §6) |
| `src/app/api/{healthz,readyz}` | пробы: только статус |
| `src/server/` | конфигурация, логгер, пул БД, `preferences.ts` (cookie `crm_theme`/`crm_density` по белому списку) — только сервер |
| `messages/{nb,en}.json` | строки приложения; общие — `packages/ui/messages` |

- Страницы рендерятся динамически (nonce в CSP; layout читает cookie).
- Язык без префикса в URL (design-system §10.1): cookie `crm_locale` (`nb`/`en`) до S1.2, затем `users.locale`; без cookie —
  Accept-Language, иначе nb. Смена языка пишет cookie и делает `router.refresh()`.
- Тема (§11): cookie `crm_theme` = `system|light|dark`, 1 год, `SameSite=Lax`, `Secure` на https; переключатель сразу
  меняет `data-theme`. Cookie пишет клиент, а не server action: до S1.2 нет `requireUser()` (инвариант 1).
  Скрипта в `<head>`, класса `.dark` и localStorage нет.
- Строки в JSX — только из каталогов (`react/jsx-no-literals`, атрибуты aria-label/title/alt/placeholder — `crm/ui-attribute-literals`); паритет каталогов — `src/i18n/messages.test.ts`.
- E2E (Playwright) — `e2e/`, запуск `pnpm test:e2e` из корня.
- Кадрирование запрещено: CSP `frame-ancestors 'none'`, `X-Frame-Options: DENY`; `noindex`.
- С S1.2 каждый route handler, server action, page и layout вызывает `requireUser()` (инвариант 1, бэклог 2).
