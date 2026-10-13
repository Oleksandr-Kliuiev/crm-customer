# audit — журнал аудита (append-only)

Дополняет корневой [AGENTS.md](../../../../AGENTS.md). Контракты: [S1-contracts.md](../../../../docs/stages/S1-contracts.md) §1.2, §2.

## Что где

| Файл | Назначение |
|---|---|
| `actions.ts` | `AUDIT_ACTIONS` — перечень кодов событий (включая коды, которые пишут SQL-функции), `AUDIT_TARGET_TYPES` |
| `schema.ts` | таблица `audit_log` (Drizzle); FK `actor_user_id → users` — в SQL-миграции 0006, чтобы `audit` не зависел от `identity` |
| `service.ts` | `recordAudit` (в транзакции вызывающего), `listAuditEntries` (серверная пагинация), `purgeAuditBefore` |
| `query.ts` | фильтры `/admin/audit` из URL (`parseAuditQuery`, Zod, мусор → «без фильтра») |

## Правила

- Только INSERT/SELECT у `app_staff` и `app_worker`. Триггер `audit.guard_append_only` запрещает UPDATE/DELETE/TRUNCATE
  всем, включая владельца; DELETE пропускается только при `audit.purge = on`, которую ставит `audit.purge_before`.
- `audit.purge_before(cutoff, correlation_id)` — SECURITY DEFINER, EXECUTE только `app_worker`, отказывает при cutoff
  моложе 24 месяцев, сама пишет `audit.purged`. Вызывает её задача `privacy.retention` по правилу `audit.log`.
- `details` — только идентификаторы и коды: `assertSafeDetails` отвергает пробелы, `@`, длинные строки. Это страховка,
  а не классификатор: имена и e-mail в журнал не передавать.
- Новый код события — сначала в `AUDIT_ACTIONS`; интеграционные тесты проверяют, что в таблице нет кодов вне списка.
- Зависимости: `audit` → `platform` только. `identity` пишет события через `index.ts` этого модуля.
