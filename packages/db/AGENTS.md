# packages/db — клиент БД, роли, миграции

Дополняет корневой [AGENTS.md](../../AGENTS.md). Контракты: [S1-contracts.md](../../docs/stages/S1-contracts.md) §2, §3, §6.

## Что где

| Файл | Назначение |
|---|---|
| `src/client.ts` | `createPool`/`createDb` (прямые соединения, пул из конфигурации приложения), `pingDatabase` для `/api/readyz` |
| `src/roles.ts` | имена групповых ролей (`app_public`, `app_staff`, `app_worker`, `migrator`) |
| `src/bootstrap/plan.ts`, `apply.ts` | локальный bootstrap: роль `migrator`, LOGIN-роли `crm_*` из `DATABASE_URL_*`, членство в группах |
| `src/migrate/run.ts` | `pnpm db:migrate`: bootstrap → схема Graphile Worker → SQL-миграции Drizzle → членство app-ролей |
| `migrations/` | SQL-миграции (журнал в `migrations/meta`); читать только нужную |

## Правила

- Миграции выполняются под `migrator` (соединение с `-c role=migrator`; первая миграция проверяет `current_user`).
  Все объекты принадлежат `migrator`; приложениям — только явные гранты.
- Роли, гранты, RLS, функции — ручные SQL-миграции: `pnpm --filter @crm/db generate --custom --name=<имя>`
  (пока нет таблиц Drizzle — через временный конфиг со схемой-пустышкой), затем правка SQL. Применённые миграции не менять.
- Новая задача очереди → `CREATE OR REPLACE` нужной функции `queue.enqueue_public/staff` в той же миграции,
  что и её таблица; payload проверяется точно, `job_key`/`run_at`/`priority`/`max_attempts` не принимаются от вызывающего.
- Bootstrap только для `APP_ENV=local` и loopback-хостов; пароли существующих ролей не меняет (повторный запуск — no-op).
  Сменить пароль локально: `docker compose down -v` и заново `pnpm db:migrate`.
- Порядок: Graphile Worker до Drizzle — миграция `0001` выдаёт `app_worker` гранты на его схему
  и default privileges для объектов будущих версий.
- Graphile Worker включает RLS на своих `_private_*` таблицах без политик. Миграция `0002` даёт `app_worker`
  политику `app_worker_all`; обновление Graphile Worker с новой RLS-таблицей требует новой миграции с тем же блоком.
