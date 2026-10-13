# identity — вход, сессии, роли, политика доступа

Дополняет корневой [AGENTS.md](../../../../AGENTS.md). Контракты: [S1-contracts.md](../../../../docs/stages/S1-contracts.md)
§1.1, §2, §4, §5; итоги спайка и отклонения — [spikes/s1.2-better-auth-entra.md](../../../../docs/spikes/s1.2-better-auth-entra.md).

## Что где

| Файл | Назначение |
|---|---|
| `roles.ts` | `APP_ROLES`, `rolesFromClaim` (неизвестные игнорируются) |
| `claims.ts` | проверенные claims → `EntraIdentity` (`oid`+`tid`, e-mail или `preferred_username`, гость по `acct`/`idp`) |
| `policy.ts` | матрица S1: `can`, `assertCan`, `startPath`, `rolesFor` — чистые функции |
| `access.ts` | `SessionUser`: эффективные роли = пусто при `inactive`, устаревших ролях (60 мин), без ролей |
| `schema.ts` | таблицы Better Auth (`users`, `sessions`, `accounts`, `verifications`), PII через `pii()` |
| `auth/options.ts` | конфигурация Better Auth: провайдер Microsoft (`clientAssertion` своим подписантом или client secret только local), своя проверка ID-токена, database hooks |
| `auth/create.ts` | экземпляр Better Auth, HTTP-allowlist эндпоинтов, `getSession` без кэша и продления |
| `auth/sign-in-scope.ts` | `AsyncLocalStorage`: проверенная личность из `getUserInfo` → hooks того же запроса |
| `auth/id-token.ts`, `auth/fingerprint.ts` | проверка ID-токена (JWKS, iss, aud, tid); HMAC IP/User-Agent |
| `service.ts` | `authenticate` (сессия + свежая строка `users`), `accessStatus` (200/401/403), `revokeUserSessions` |
| `roles-sync.ts`, `jobs.ts` | `roles.sync` через Graph-порт (`context.ports.graph`), cron `*/15`; ставит/снимает `deactivated_at` |
| `credentials-check.ts`, `jobs.ts` | `entra.credentials.check` (ежедневно 06:00 UTC): сроки `keyCredentials`/`passwordCredentials` `crm-staff` и `crm-worker` → строка `entra_credentials` в `ops_status` |
| `auth/audit-events.ts` | события аудита входа: `identity.sign_in`, `identity.sign_out` (в `auth/create.ts`), `identity.roles_changed` |
| `pii.ts` | PII-реестр identity, export/erase-хуки (erase → `privacy.anonymize_user`), кандидаты `staff.departed` |

## Правила

- Серверные поля (`entraOid`, `tenantId`, `roles`, `isGuest`, `active`, `rolesSyncedAt`, `lastLoginAt`) пишут только
  hooks из проверенного токена и `roles.sync`; никакой путь пользовательского ввода Better Auth их не меняет.
- Новый эндпоинт Better Auth открывается только добавлением в `AUTH_ENDPOINTS` с тестом.
- Не возвращать провайдерские токены в БД: hooks обнуляют, `CHECK accounts_no_secrets` страхует.
- Не кэшировать роли дольше запроса; `staff` резолвит пользователя через `authenticate` один раз на запрос.
- Аудит: вход, выход, отказ в доступе (`recordAccessDenied`, вызывает staff), изменение ролей (при входе и в
  `roles.sync`), деактивация/реактивация, отзыв сессий — в той же транзакции, где это возможно; только id и коды.
- Тесты: unit рядом с кодом; интеграционные — `apps/staff/test/int/identity-*.test.ts` (mock OIDC + Testcontainers; аудит — `identity-audit.test.ts`),
  гранты — `packages/db/src/__int__/identity-privileges.test.ts`.
