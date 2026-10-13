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
| `src/proxy.ts` | next-intl + CSP с nonce на каждый запрос (`@crm/web/proxy`) |
| `src/instrumentation.ts` → `src/instrumentation-node.ts` | только Node.js (guard `process.env.NEXT_RUNTIME` в точечной форме): проверка конфигурации при старте (выход при ошибке), телеметрия при `APPLICATIONINSIGHTS_CONNECTION_STRING` |
| `src/i18n/` | маршрутизация (`nb` без префикса, `en` — `/en`), загрузка сообщений |
| `src/app/[locale]/` | корневой layout (`RootDocument`: тема без мерцания, `lang`), страницы |
| `src/app/global-not-found.tsx` | локализованная 404 для несопоставленных URL, рендер на сервере (`experimental.globalNotFound`) |
| `src/app/api/{healthz,readyz}` | пробы: только статус |
| `src/server/` | конфигурация, логгер, пул БД (только сервер) |
| `messages/{nb,en}.json` | строки приложения; общие — `packages/ui/messages` |

- Страницы рендерятся динамически (nonce в CSP); `[locale]` — корневой сегмент, локаль читается через `next/root-params`.
- Смена языка — полная загрузка документа (иначе корневой layout перерисуется и потеряет класс темы).
- Язык: URL (`/` — nb, `/en`) или явный выбор в cookie `crm-locale`; Accept-Language игнорируется (nb по умолчанию).
- Кадрирование запрещено: CSP `frame-ancestors 'none'`, `X-Frame-Options: DENY`; `noindex`.
- С S1.2 каждый route handler, server action, page и layout вызывает `requireUser()` (инвариант 1, бэклог 2).
