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
| `src/components/` | `StaffShell` (каркас без боковой панели: вход, «нет доступа», 404, жюри), `shell/` — `WorkspaceShell` (боковая панель, «Meny» < 768 px, заглушка поиска, меню языка/темы/пользователя), `nav-items.ts` (пункты design-system §3.2, «Kommer» для непостроенных), `user-menu.tsx` (выход); переключатель языка, 404 |
| `src/app/fonts.ts` | Inter через `next/font/google` (только staff; `--font-inter` на `<html>`, tokens.md §6) |
| `src/app/api/{healthz,readyz}` | пробы: только статус |
| `src/server/` | конфигурация, логгер, пул БД, `preferences.ts` (cookie `crm_theme`/`crm_density` по белому списку), `auth.ts` (Better Auth из `@crm/core/identity`), `session.ts` (`requireUser`, `requireUserFor`, `requireApiUser`) — только сервер |
| `src/app/api/auth/[...all]/route.ts` | Better Auth: только `sign-in/social`, `callback/microsoft`, `sign-out` (остальное 404) |
| `src/app/sign-in`, `no-access`, `(staff)`, `jury` | вход (без сессии, `?next=`), «нет доступа», рабочее место (layout требует `workspace.enter`, jury-only → `/jury`; `error.tsx` — «Feilkode»), кабинет жюри (свой layout, «Til CRM» у сотрудников) |
| `src/app/(staff)/admin/` | `users/` (список из `listUsersForAdmin`, отзыв сессий — `actions.ts` + диалог подтверждения), `audit/` (журнал: фильтры и страница в URL, `_components/audit-url.ts`) |
| `src/app/actions.ts` | `setLocaleAction` — язык в `users.locale` |
| `src/server/return-path.ts` | возврат после входа: proxy пишет путь в `x-crm-return-path`, `requireUser()` → `/sign-in?next=`, только same-origin пути |
| `src/app/routes.test.ts` | каждый page/layout/template/route и каждое action вызывает `requireUser*` вне allowlist (инвариант 1) |
| `messages/{nb,en}.json` | строки приложения; общие — `packages/ui/messages` |

- Страницы рендерятся динамически (nonce в CSP; layout читает cookie).
- Язык без префикса в URL (design-system §10.1): `users.locale` вошедшего пользователя, иначе cookie `crm_locale`
  (`nb`/`en`), иначе Accept-Language, иначе nb. Смена языка пишет cookie, при входе — ещё и `users.locale`
  (`setLocaleAction`), затем `router.refresh()`.
- Тема (§11): cookie `crm_theme` = `system|light|dark`, 1 год, `SameSite=Lax`, `Secure` на https; переключатель сразу
  меняет `data-theme`. Cookie пишет клиент, а не server action: до S1.2 нет `requireUser()` (инвариант 1).
  Скрипта в `<head>`, класса `.dark` и localStorage нет.
- Строки в JSX — только из каталогов (`react/jsx-no-literals`, атрибуты aria-label/title/alt/placeholder — `crm/ui-attribute-literals`); паритет каталогов — `src/i18n/messages.test.ts`.
- E2E (Playwright) — `e2e/`, запуск `pnpm test:e2e` из корня. Стек staff поднимает `e2e/support/serve.ts`
  (PostgreSQL в Testcontainers + mock Entra ID с персонами `e2e/support/personas.ts` + standalone-сервер); проект
  `staff-setup` (`e2e/auth.setup.ts`) входит каждой ролью один раз, спеки берут `storageState`. Тесты, которые меняют
  состояние пользователя (отзыв сессий, язык, выход), используют собственные персоны.
- Таблицы S1.2 — семантическая `<table>` в `TableRegion` (`@crm/ui/components/ui/table`); общий `DataTable` — бэклог 34.
- Кадрирование запрещено: CSP `frame-ancestors 'none'`, `X-Frame-Options: DENY`; `noindex`.
- Каждый route handler, server action, page и layout вызывает `requireUser()`/`requireUserFor()`/`requireApiUser()`
  (инвариант 1, бэклог 2); исключения — allowlist в `routes.test.ts` с причиной. Server actions — только в `actions.ts`.
- Локально вход идёт через mock Entra ID (`pnpm dev` запускает `@crm/oidc-mock` на :3900, персоны dev-тенанта);
  реальный Entra — [docs/ops/entra-app-registration.md](../../docs/ops/entra-app-registration.md).
