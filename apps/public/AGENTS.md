<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Проект (CRM, apps/public)

Дополняет корневой [AGENTS.md](../../AGENTS.md). Блок выше генерирует `next dev` — не править.

| Файл | Назначение |
|---|---|
| `next.config.ts` | standalone, `outputFileTracingRoot` = корень монорепозитория, статические заголовки (`@crm/web/security`), загрузка корневого `.env` локально |
| `src/proxy.ts` | next-intl, затем перенос `?theme` во внутренний сегмент `[theme]` (`src/theme-segment.ts`), CSP с nonce на каждый запрос (`@crm/web/proxy`) |
| `src/instrumentation.ts` → `src/instrumentation-node.ts` | только Node.js (guard `process.env.NEXT_RUNTIME` в точечной форме): проверка конфигурации при старте (выход при ошибке), телеметрия при `APPLICATIONINSIGHTS_CONNECTION_STRING` |
| `src/i18n/` | маршрутизация (`locales: ['nb', 'en-GB']`, `/nb/…` и `/en/…`, `localeCookie: false`), загрузка сообщений (`en-GB` → `en.json`), именованные форматы, `Europe/Oslo` |
| `src/app/[locale]/[theme]/` | корневой layout (`<html lang data-theme>` из root params, `color-scheme`), страницы |
| `src/app/global-not-found.tsx` | локализованная 404 для несопоставленных URL, рендер на сервере (`experimental.globalNotFound`); тема — из заголовка `x-crm-theme`, который ставит proxy |
| `src/components/` | `PublicShell` (каркас без высоты от вьюпорта), переключатель языка, 404 |
| `src/app/api/{healthz,readyz}` | пробы: только статус |
| `src/server/` | конфигурация, логгер, пул БД (только сервер) |
| `messages/{nb,en}.json` | строки приложения; общие — `packages/ui/messages` |

- Страницы рендерятся динамически (`connection()` в layout: nonce в CSP); `[locale]` и `[theme]` — корневые сегменты.
- Язык определяется только URL (`/nb/…`, `/en/…`); голый `/` перенаправляется по Accept-Language. Cookie не ставятся
  никогда: страницы встраиваются в iframe сайта клиента. Смена языка — полная загрузка документа с сохранением `?theme`.
- Тема — `?theme=light|dark|system` (по белому списку, иначе `system`); внутренний путь `/<locale>/<theme>/…` снаружи
  недоступен (`/nb/dark` — 404). Переключатель темы хранит выбор только в `?theme` текущего URL.
- Строки в JSX — только из каталогов (`react/jsx-no-literals`, атрибуты aria-label/title/alt/placeholder — `crm/ui-attribute-literals`); E2E — `e2e/`, запуск `pnpm test:e2e` из корня.
- `frame-ancestors` — из `PUBLIC_FRAME_ANCESTORS` (проверяется `platform/config`).
- Никаких секретов интеграций; задачи — только через `queue.enqueue_public()` (инвариант 2).
