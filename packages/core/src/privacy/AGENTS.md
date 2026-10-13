# privacy — сроки хранения, журнал удалений, PII-реестр

Дополняет корневой [AGENTS.md](../../../../AGENTS.md). Контракты: [S1-contracts.md](../../../../docs/stages/S1-contracts.md) §1.3, §2.

## Что где

| Файл | Назначение |
|---|---|
| `categories.ts` | `RETENTION_CATEGORIES` (`audit.log`, `staff.departed`, `files.quarantine`, `files.exports`), действия `delete`/`anonymize` |
| `schema.ts` | `retention_rules`, `erasure_log` |
| `registry.ts` | `PII_REGISTRIES` (реестры модулей `<модуль>/pii.ts`), `exportSubject` |
| `registry.test.ts` | тест полноты: колонки с `pii()` во всех `*/schema.ts` = колонки реестров |
| `retention.ts`, `jobs.ts` | `applyRetention` и ежедневная задача `privacy.retention` (03:30 UTC); она же удаляет окончательно упавшие задачи очереди старше 14 дней (`platform` — `purgeFailedJobs`), заражённые и `failed` загрузки (`files.quarantine`, 30 дней) и `files/exports/` (7 дней) через порт хранилища worker'а (без него категории пропускаются) |

## Правила

- Типы реестра (`PiiModuleRegistry`, `ExportHook`, `EraseHook`) — в `platform/pii.ts`: модули объявляют реестры, не
  импортируя `privacy` (иначе цикл `privacy → identity → privacy`).
- Новая колонка с персональными данными: `pii(...)` в схеме + строка в `<модуль>/pii.ts` + реестр в `PII_REGISTRIES`.
- Без правила в `retention_rules` категория пропускается (ничего не удаляется). `audit.log` (24 мес.) сидирует миграция
  0006, `files.quarantine` и `files.exports` — 0010; `staff.departed` задаёт Admin (бэклог 31).
- `privacy.anonymize_user(user_id, correlation_id)` — SECURITY DEFINER, EXECUTE только `app_worker`: только неактивный
  пользователь, `deactivated_at` старше `staff.departed.keep_for`; перезаписывает e-mail и имя, удаляет сессии, пишет
  `erasure_log` и `audit_log`; повторный вызов → `false`.
- Зависимости: `privacy` → `identity`, `audit`, `platform`.
