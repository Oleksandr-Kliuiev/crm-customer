# Регистрация приложения CRM в Entra ID

> Для ИТ клиента (или разработчика в своём тенанте до доступа к тенанту клиента). Сейчас локальная разработка и тесты
> идут через mock-провайдер `packages/oidc-mock`; переход на реальный Entra — только переменными окружения (ниже).
> Итоги спайка и причины настроек — [spikes/s1.2-better-auth-entra.md](../spikes/s1.2-better-auth-entra.md).
> Полный чек-лист ИТ появится в S1.3 (`client-it-checklist.md`).

## 1. Регистрация приложения

1. Entra admin center → **App registrations → New registration**.
   - Name: `CRM` (для теста — `CRM test`).
   - Supported account types: **Accounts in this organizational directory only (Single tenant)**.
   - Redirect URI: платформа **Web**, `https://<staff-домен>/api/auth/callback/microsoft`
     (локально с реальным Entra — `http://localhost:3000/api/auth/callback/microsoft`). URI сравнивается точно.
2. **Certificates & secrets → New client secret**: срок не более 24 месяцев; значение — сразу в Key Vault
   (`ENTRA_CLIENT_SECRET`), в git и переписку не попадает. Напоминание о ротации — в чек-листе ИТ.
3. **Authentication**: Front-channel logout URL не нужен; implicit/hybrid (ID tokens, access tokens) — **выключены**;
   «Allow public client flows» — **No**.
4. **API permissions**: только Microsoft Graph delegated `openid`, `profile`, `email`. `User.Read` и
   `offline_access` удалить (приложение их не запрашивает и не хранит токены).

## 2. Роли приложения

**App roles → Create app role** (Allowed member types: **Users/Groups**), значения — ровно такие (регистр важен):

| Display name | Value | Description |
|---|---|---|
| Administrator | `Admin` | Пользователи и роли, отзыв сессий, журнал аудита |
| Rådgiver | `Advisor` | Работа с CRM |
| Leser | `Viewer` | Только чтение CRM |
| Jurymedlem | `Jury` | Кабинет жюри |

Неизвестные значения CRM игнорирует; пользователь без известной роли видит «Ingen tilgang».

## 3. Корпоративное приложение (Enterprise application)

1. **Properties → Assignment required? = Yes** — войти может только назначенный.
2. **Users and groups → Add user/group**: назначать **пользователей напрямую**. Назначение группе в S1 не
   поддерживается задачей `roles.sync` (нужно право `GroupMember.Read.All`): пользователь из группы получил бы роль
   при входе и потерял бы её через 15 минут.
3. Гости жюри (B2B): пригласить в тенант, затем назначить роль `Jury` так же. Гость с одноразовым кодом входит без
   пароля; адрес берётся из claim `email`, иначе `preferred_username`.

## 4. Optional claims (Token configuration)

ID token: **`acct`** (отличает гостя от сотрудника) и **`email`**. Без `acct` CRM распознаёт гостя по claim `idp`.

## 5. Доступ worker к Graph (задача `roles.sync`, S1.3)

Managed identity `id-worker` получает **application permission `Application.Read.All`** на Microsoft Graph
(назначение app role сервисному принципалу через PowerShell/Graph; admin consent). Worker читает только
назначения ролей приложения CRM (`servicePrincipals/{id}/appRoleAssignedTo`) каждые 15 минут.

## 6. Переключение CRM с mock на Entra

В окружении staff (локально — корневой `.env`; в Azure — настройки Container Apps и ссылки Key Vault):

| Переменная | Значение |
|---|---|
| `ENTRA_TENANT_ID` | Directory (tenant) ID |
| `ENTRA_CLIENT_ID` | Application (client) ID |
| `ENTRA_CLIENT_SECRET` | секрет из п. 1.2 (Key Vault) |
| `BETTER_AUTH_URL` | публичный origin staff, `https://…` (в prod — только https) |
| `BETTER_AUTH_SECRET` | случайные 48 байт: `openssl rand -base64 48` (Key Vault) |
| `ENTRA_AUTHORITY` | **удалить** (по умолчанию `https://login.microsoftonline.com`; вне `APP_ENV=local` другое значение не принимается) |

Worker: `GRAPH_ADAPTER=entra` (значение по умолчанию; `fake` вне `APP_ENV=local` не принимается).

## 7. Ручная проверка после регистрации

Для каждой роли (Admin, Advisor, Viewer, Jury), для гостя и для пользователя без роли: вход, стартовая страница,
`/admin/*` (только Admin), выход; затем снять роль в Entra и убедиться, что в течение 15 минут доступ пропал (403),
а после снятия назначения — сессия завершена. Результаты — в отчёт чекпоинта.
Дополнительно: в `/admin/users` видны роли и признак гостя каждого вошедшего пользователя; «Avslutt økter» завершает
его сессии; вход, выход, отказ и отзыв видны в `/admin/audit`. Тот же сценарий против mock Entra ID автоматически
проверяет E2E (`apps/staff/e2e/`, в CI — job «E2E»).
