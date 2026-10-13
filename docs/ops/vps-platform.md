# Платформа на VPS: эксплуатация

> Порядок работы с production-like стеком локально и на VPS Hostinger. Решения и топология —
> [architecture.md](../architecture.md) §5, §13 (D17–D28); проверенные факты и цены — [feasibility.md](../feasibility.md) §3.2, §5, §8.
> Статус: проект от 2026-10-13, уточнён в тот же день (изоляция восстановления, защита копий, логи без PII, откат выкатки,
> сети и диски); реализуется в [S1.3](../stages/S1.3-local-prod.md) (локальный стек, скрипты) и
> [S1.4](../stages/S1.4-hostinger.md) (хост, prod, таймеры, мониторинг); файлы `infra/*` ещё не созданы.

## 1. Хост

> **Стенд (D30):** до решения о сервере для реальных данных стек работает на существующем общем KVM 2 пользователя —
> ограничения и отличия в [S1.4](../stages/S1.4-hostinger.md) §3–§5: хост, демон Docker, периметр и sshd не меняются,
> TLS — у общего Caddy сервера, копии — на диске сервера, без Tailscale. Ниже — целевая схема отдельного сервера (D17).

- VPS Hostinger KVM 4 только под CRM, ДЦ в Германии (иначе Франция). `infra/host/` не зависит от шаблона Hostinger: работает
  на чистом Ubuntu 24.04 любого провайдера (первое учение — у другого EU-провайдера, §5). Образы на сервере не собираются.
- Периметр, два слоя:
  - managed firewall Hostinger (до VM, IPv4 и IPv6, запрет по умолчанию): 80/tcp, 443/tcp, 443/udp отовсюду. Настраивается
    вручную в hPanel; после правок правила нужно синхронизировать с VM, иначе старые правила остаются;
  - nftables на хосте (`infra/host/`): INPUT — drop по умолчанию, кроме `lo`, установленных соединений, `tailscale0`,
    80/tcp и 443/tcp+udp; TCP 22 — только с `tailscale0`; в цепочке `DOCKER-USER` — только 80/443 к `caddy`. Опубликованные
    порты Docker обходят ufw/firewalld, поэтому правила — в `DOCKER-USER`, а не в ufw. Порт 5432 не открывается никогда.
- SSH: ключи ed25519, `PasswordAuthentication no`, `PermitRootLogin no`, `AllowUsers`. Пользователь `deploy` для CI:
  в `authorized_keys` — `restrict,command="sudo /opt/crm/deploy.sh"`, в sudoers — только этот скрипт; в группе `docker`
  не состоит (группа `docker` равна root). Аварийный доступ без Tailscale: временное правило hPanel для IP администратора
  или режим восстановления Hostinger — по runbook, с записью в журнал.
- Обновления: unattended-upgrades (безопасность) с перезагрузкой в окне, не пересекающемся с таймерами копий; Docker CE
  из репозитория Docker в стандартные источники unattended-upgrades не входит — обновляется ежемесячно вручную (§8),
  ожидающие обновления показывает `checks.sh`.
- Запуск стека: `live-restore` выключен; `crm-stack.service` (After=docker.service) — `ExecStart` `docker compose up -d`,
  `ExecStop` `docker compose stop` с таймаутами (PostgreSQL останавливается штатно, а не убивается при выключении хоста);
  у сервисов — `restart: unless-stopped` на случай падений.
- Docker: лог-драйвер `journald` по умолчанию (`/etc/docker/daemon.json`; опции `max-size`/`max-file` он не принимает —
  в `compose.yaml` их нет); journald — `SystemMaxUse=2G`, `MaxRetentionSec=30day`. Драйвер применяется только к
  контейнерам, созданным после изменения. swap-файл 4 ГБ; chrony.
- Диск (200 ГБ, одна ФС с `pg-data` и `pg_wal`): тома, куда пишут извне или временно, — на файловых системах с жёстким
  размером (loop-образ ext4 или квоты проектов XFS): `inbox-public`, `inbox-staff`, `quarantine`, рабочий каталог
  restore-test. Файл-балласт 2–5 ГБ удаляется вручную при заполнении диска. `docker image prune` — после каждой выкатки.
  Путь роста — повышение до KVM 8 на месте.
- Контейнеры: свои uid (staff, public, worker различаются), `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`,
  `read_only: true` + `tmpfs`, `mem_limit` по [architecture.md](../architecture.md) §5, `docker.sock` не монтируется;
  Caddy — не root (`net.ipv4.ip_unprivileged_port_start=0` в контейнере).
- hPanel и API Hostinger: доступ к ним — полный доступ к данным (API запускает режим восстановления с диском в `/mnt`,
  задаёт пароль root, пересоздаёт VM — [API](https://developers.hostinger.com/)). 2FA, владелец — клиент, минимум
  администраторов, все они — в реестре доступа рядом с ROPA. API-токенов для аккаунта клиента по умолчанию нет; если нужен —
  короткий срок, не хранится на VPS, в CI и в ИИ-инструментах (MCP-коннекторах). Docker Manager — только просмотр.

## 2. Локальный production-like стек

```sh
docker compose -p crm-local -f infra/compose.yaml -f infra/compose.local.yaml up -d --wait
```

- Те же сервисы и образы, что в prod (образы собираются локально или берутся из GHCR); `APP_ENV=local`. Отличия prod-конфигурации
  проверяет `infra/scripts/prod-config-check.sh` (`APP_ENV=prod`, файлы-заглушки секретов).
- Caddy выдаёт сертификаты своим CA (`tls internal`) для `crm.localhost`, `skjema.localhost`, `oidc.localhost`, `mail.localhost`,
  `s3.localhost`. Корневой сертификат (только `root.crt`) — в томе `caddy-ca`: в браузер — `caddy trust` или импорт;
  в контейнеры — `NODE_EXTRA_CA_CERTS`, CA-файл pgBackRest и restic.
- Одно имя хоста для браузера и контейнеров: у `caddy` — сетевые alias `*.localhost` в `edge_staff`, `edge_public` и `egress`,
  поэтому staff и worker обращаются к `https://oidc.localhost`, а postgres и backup — к `https://s3.localhost` так же,
  как браузер. Node на macOS `*.localhost` сам не разрешает — строки в `/etc/hosts` (README `infra/`).
- Сервисы только локального override: `oidc-mock` (mock Entra ID с `private_key_jwt` и заглушкой Graph), `mailpit`,
  SeaweedFS за Caddy (MinIO не использовать: репозиторий архивирован). Логи — `json-file` с ограничением размера.
- Секреты — файлы-заглушки из `infra/secrets/local/` (не секретные значения, в git).
- На этом стеке до первого развёртывания на Hostinger проходят: выкатка с автоматическим откатом, копии, восстановление
  на заданный момент, учение, fail-closed сканирование (EICAR, файлы сверх лимитов, зашифрованные архивы), логи без PII.

## 3. Секреты

- Источник истины — `infra/secrets/prod.sops.yaml`, SOPS 3.13.x + age. Получатели: ключ сервера и не менее двух администраторов.
  Там же — закрытые ключи Entra `crm-staff` и `crm-worker`: восстановление на новом VPS не требует ИТ клиента.
- При выкатке файл расшифровывается на сервере в `/etc/crm/secrets/` (root, 0700; файлы 0400, владелец — uid сервиса,
  потому что Compose не меняет владельца файлов-секретов); `compose.prod.yaml` выдаёт каждому сервису только его файлы
  (`/run/secrets/<имя>`). Конфигурация приложения читает `<ИМЯ>_FILE`.
- В переменных окружения секретов нет: они видны всем процессам контейнера и попадают в логи и `docker inspect`.
- Эскроу вне VPS (менеджер паролей клиента + офлайн-копия): age-ключи администраторов, ключ шифрования pgBackRest, пароли
  репозиториев restic, ключи хранилищ (в том числе административные — только там), доступы hPanel, Tailscale, GitHub, DNS.
  Age-ключ сервера в эскроу не кладётся: при аварии новый сервер получает новый ключ, администратор перешифровывает файл
  (`sops updatekeys`) и коммитит; без GitHub — копирует расшифрованные секреты по SSH (аварийный путь runbook).
  Эскроу проверяется на каждом учении.
- Ротация: сертификаты Entra — не реже раза в 180 дней с перекрытием; пароли ролей БД — новый файл в SOPS → выкатка →
  `bootstrap` сверяет SCRAM-верификатор и выполняет `ALTER ROLE` → сервисы с изменившимся файлом пересоздаются
  (манифест хэшей в `deploy.sh`). Уход администратора: убрать его ключ из получателей **и** сменить сами значения
  (пароли ролей, `BETTER_AUTH_SECRET`, ключи хранилищ, ключи Entra; пароль шифрования pgBackRest — только новым репозиторием),
  потому что старые версии файла остаются в истории git.
- Копии VM Hostinger содержат расшифрованный `/etc/crm/secrets` и age-ключ сервера — ещё одна причина держать их выключенными,
  пока Hostinger не подтвердит место и срок хранения (§5).

## 4. Выкатка

1. CI (GitHub Actions) собирает и проверяет; образы `crm-staff`, `crm-public`, `crm-worker`, `crm-postgres` и пакет
   конфигурации `crm-infra` (scratch-образ: compose-файлы, Caddyfile, `clamd.conf`, скрипты) уходят в GHCR с тегом git SHA
   и аттестацией происхождения; в выкатку передаются digest. Job «N-1»: новая схема → smoke предыдущих образов против неё.
2. Job `deploy` — GitHub Environment `production` с обязательным подтверждением, `concurrency: production`
   (`cancel-in-progress: false`), права только `packages: read` и `id-token: write`; `tailscale/github-action` (OIDC,
   эфемерный узел с тегом CI); SSH пользователем `deploy` с принудительной командой.
3. `deploy.sh` читает digest и токен из stdin (аргументы клиента при принудительной команде игнорируются):
   - `flock /run/crm-deploy.lock`; каждый digest — `^sha256:[0-9a-f]{64}$`, имя образа — из фиксированного префикса реестра;
   - `docker login ghcr.io --password-stdin`, `pull`, в конце — `docker logout`; `crm-infra` распаковывается в
     `/opt/crm/releases/<sha>/`, `current` — ссылка;
   - предпроверки: свободно ≥ 20 % диска; последний WAL заархивирован < 5 мин назад, `failed_count` не растёт; последняя
     полная или разностная копия < 36 ч; все сервисы healthy — иначе выход до миграций;
   - расшифровка секретов (§3), манифест хэшей → `--force-recreate` для сервисов с изменившимися файлами;
   - `SELECT pg_create_restore_point('deploy-<sha>')`; `docker compose run --rm migrate` (expand/contract, `lock_timeout`
     и `statement_timeout`);
   - текущие digest → `/opt/crm/state`; `docker compose up -d --wait --no-deps staff public worker`;
   - smoke: `https://crm.<домен>/api/healthz`, `https://skjema.<домен>/api/readyz`; сбой `up --wait` или smoke →
     автоматический старт предыдущих digest (схема только расширяется) и код ≠ 0; успех → `docker image prune`.
4. Инфраструктурные сервисы — `deploy.sh infra <сервис>` (вручную или по PR Renovate): caddy — `caddy reload`; postgres —
   `CHECKPOINT`, остановка (fast), старт, `pgbackrest check`; clamav, backup — пересоздание.
5. Перезапуск приложения даёт паузу в несколько секунд: Caddy проверяет `/api/healthz` каждые 2 с и повторяет соединение
   (`lb_try_duration 30s`, `lb_try_interval 250ms`). Worker: `stop_grace_period` не короче самой долгой задачи.
6. Откат — `workflow_dispatch` с прежним SHA (тот же `deploy.sh`); схема БД исправляется вперёд; PITR к restore point —
   крайняя мера. Снимок VM Hostinger — вручную перед рискованными изменениями хоста (один, перезаписывается следующим,
   удаляется через сутки).
7. Не использовать: Watchtower (архивирован 2025-12-17), deploy action и Docker Manager Hostinger (env и секреты в панели хостера).

## 5. Резервное копирование и восстановление

| Задание | Расписание (таймер systemd, `Persistent=true`) | Команда | Хранение |
|---|---|---|---|
| WAL-архив | непрерывно, `archive_timeout = 60s` | `archive_command` = `pgbackrest archive-push` (async, `archive-push-queue-max` 20 ГБ) | окно PITR |
| Полная копия БД | воскресенье, ночью | `docker compose exec -T postgres pgbackrest --stanza=crm --type=full backup` | `repo1-retention-full=5` (окно 28–35 дней) |
| Разностная копия БД | ежедневно, ночью | то же, `--type=diff` | до следующей полной |
| Проверка репозитория | еженедельно | `pgbackrest check`, `pgbackrest verify` | — |
| `pg_dump` (вторая линия) | ежедневно, ночью | `pg_dump -Fc` + `pg_dumpall --globals-only --no-role-passwords` от суперпользователя через сокет → `restic backup --stdin` (B) | 30 ежедневных |
| Файлы | каждые 15 мин | `restic backup` томов `files`, `quarantine`, `inbox-*` (только чтение) → A; кэш на томе, `--host crm-prod`, `flock` | 48 почасовых, 35 ежедневных |
| Файлы, вторая линия | ежедневно, ночью | `restic copy` репозитория файлов → B | как в A |
| Выпуски | при выкатке | `docker save` образов и `git bundle` выпуска → restic (A) | 3 последних выпуска |
| Очистка restic | еженедельно | `forget --prune` (отдельно от 15-минутных запусков) | — |
| Восстановление-тест | еженедельно, ночью | `restore-test.sh`: БД на «вчера 23:00», замер RPO | — |
| Тест второй линии | ежемесячно | `restore-test.sh --dump`: `pg_restore` после bootstrap ролей, счётчики, ревизия | — |

- Шифрование: pgBackRest `repo1-cipher-type=aes-256-cbc` (только ≥ 2.59.3 — в старых слабые подключи при сбое генератора
  случайных чисел); restic шифрует всегда. Ключи — в эскроу (§3).
- **Защита хранилищ** (компрометация VPS не должна уничтожать копии):
  - бакет на назначение (WAL и копии БД, файлы, выпуски; у B — дамп и копия файлов); у Hetzner ключи по умолчанию
    действуют на все бакеты проекта — бакеты и ключ VPS разносятся по проектам, доступ — политикой бакета
    ([S3-ключи](https://docs.hetzner.com/storage/object-storage/faq/s3-credentials/));
  - ключ VPS: разрешены Put, Get, List, DeleteObject (на версионированном бакете — только delete-маркер), multipart;
    явно запрещены `DeleteObjectVersion`, `PutLifecycleConfiguration`, `PutBucketVersioning`, `PutBucketPolicy`,
    `DeleteBucketPolicy`, `PutObjectRetention`, `BypassGovernanceRetention`, `PutBucketObjectLockConfiguration`;
  - versioning; где поддерживается — object lock в режиме compliance, срок по умолчанию ≥ 14 дней (у Hetzner включается
    только при создании бакета — [бакеты](https://docs.hetzner.com/storage/object-storage/faq/buckets-objects));
    lifecycle: некактуальные версии и delete-маркеры удаляются через 14 дней;
  - административные ключи — только в эскроу; для restore-test и учения — отдельный ключ «только чтение» (Get, List).
- **Фактический срок хранения** персональных данных в копиях: ретенция инструментов ≤ 35 дней + еженедельная очистка restic
  + 14 дней некактуальных версий ≈ **до 60 дней** — эта цифра идёт в ROPA и политику конфиденциальности (architecture §10.9).
- Каждый запуск сообщает в Healthchecks (`/start`, успех, `/fail`); отсутствие сигнала — алерт; restic дольше 10 мин — алерт.
- **Изоляция восстановления.** restore-test и учение никогда не пишут в репозиторий: `pgbackrest restore --archive-mode=off`
  (по умолчанию `preserve`, а продвинутый тестовый кластер с тем же system-id отправил бы новый timeline в stanza
  `crm`, и следующий настоящий PITR по `recovery_target_timeline=latest` мог бы пойти по нему —
  [restore](https://pgbackrest.org/command.html)), ключ «только чтение», своя сеть без доступа к сервисам. Учение —
  с `compose.drill.yaml`: worker не стартует до переключения (иначе cron `roles.sync`, позже Brevo и подписание дважды
  работали бы с реальными провайдерами), Caddy — `tls internal` или staging CA для prod-имён через `/etc/hosts`
  (неудачные проверки боевого ACME расходуют лимиты Let's Encrypt). Переключение в prod — отдельный шаг: `archive_mode=on`
  с новым `repo1-path` и немедленной полной копией.
- Тест восстановления проверяет: старт PostgreSQL, ревизию миграций, `ops_status.worker_heartbeat` в [T − 2 мин; T]
  (замеренный RPO — в сигнал Healthchecks), счётчики строк; после него `pgbackrest info` не показывает нового timeline.
- **Учение** (до запуска prod, затем раз в квартал; первое — у другого EU-провайдера на чистом Ubuntu 24.04): RTO
  считается от объявления аварии, включая покупку VPS и смену DNS → `infra/host/` → секреты из эскроу → `pgbackrest restore`
  (последняя точка) → `restic restore` файлов → bootstrap/migrate → `deploy.sh` (worker остановлен) → сверка: строки
  `documents` без файла → `failed` с отметкой, файлы без строки → `orphans/` → повторное применение журнала удалений
  (хранится вне БД — бэклог 11) → переключение DNS (TTL 300 с) → вход Entra, публичная форма, скачивание файла → старт
  worker. Раз в год (и на первом учении) — сценарий «текущие объекты удалены»: pgBackRest `restore --repo-target-time`,
  restic — копия бакета на момент T (например, `rclone --s3-version-at`) и `restic restore`. Итог — в журнал учений.
- Еженедельные копии VM Hostinger по умолчанию включены, но место хранения в документации не указано («отдельно от сервера»,
  до 2 ежедневных + 2 еженедельных, не скачиваются — [копии](https://www.hostinger.com/support/1583232-how-to-back-up-or-restore-a-vps-server/)),
  а внутри — все данные и расшифрованные секреты. До письменного ответа Hostinger о месте и сроке хранения автокопии
  выключены; включить — решение пользователя с записью в DPIA.

## 6. Мониторинг и алерты

- Отдельный малый VPS у другого EU-провайдера: Uptime Kuma 2.x — HTTPS `healthz`/`readyz` обоих приложений раз в минуту,
  срок TLS-сертификатов (Let's Encrypt с 2025-06-04 не присылает писем об истечении —
  [объявление](https://letsencrypt.org/2025/01/22/ending-expiration-emails/)), DNS-записи, TCP-проверки в режиме
  «upside down» для 22, 5432, 3310 по IPv4 и IPv6 (открытый порт — алерт); GlitchTip — события ошибок из Sentry SDK
  (PII вырезается в `beforeSend` и `beforeBreadcrumb`). Сам монитор-VPS шлёт сигнал в свою проверку Healthchecks.
- Healthchecks.io — сигналы таймеров (§5), freshclam, скрипта проверок и монитор-VPS.
- Алерты — e-mail администраторам из Uptime Kuma, GlitchTip и Healthchecks; SMTP для монитор-VPS — отдельный ключ
  Brevo (бэклог 43).
- Скрипт проверок `infra/scripts/checks.sh` (таймер, 5 мин), при нарушении — `/fail` в Healthchecks:

| Проверка | Порог |
|---|---|
| Свободное место на диске; скорость роста | < 20 %; прогноз заполнения < 7 дней |
| `pg_stat_archiver`: `failed_count` растёт или последний архив старше 10 мин | любое |
| pgBackRest отбросил WAL (строка в логе PostgreSQL) или размер `pg_wal` | любое; > 10 ГБ |
| `ops_status.worker_heartbeat` (cron worker раз в минуту) | старше 5 мин |
| Очередь Graphile Worker: задачи старше 15 мин, упавшие задачи | > 0 |
| Контейнеры: health не `healthy`, рост `RestartCount`; health clamd | любое |
| 5xx Caddy за 5 мин (journald) | > 10 |
| Возраст сигнатур ClamAV | > 24 ч (выдача файлов останавливается после 72 ч — S1.3 шаг 3) |
| Срок сертификатов Entra (`entra.credentials.check`) | < 30 дней |
| Память: OOM-события ядра за 5 мин | > 0 |
| Ожидающие обновления безопасности и Docker | старше 14 дней |

## 7. Логи без персональных данных

- `journalctl CONTAINER_NAME=<сервис>`; срок 30 дней (§1).
- Caddy: access-лог JSON через `format filter` — из `request>uri` вырезаются query и сегменты токенов (`/t/…`,
  `/unsubscribe/…` — те же префиксы, что в `redact-url.ts`), `Referer` и `User-Agent` удаляются, IP маскируется
  (`ip_mask 24 48`). Cookie и Authorization Caddy скрывает сам; остальные заголовки по умолчанию пишет
  ([log](https://caddyserver.com/docs/caddyfile/directives/log)). Код OIDC (`code`, `state`) — в query, тоже вырезается.
- PostgreSQL: `log_error_verbosity=terse` (без DETAIL с значениями, например «Key (email)=(…)»),
  `log_parameter_max_length_on_error=0`, `log_statement=none`.
- Приложения: логгер пишет только идентификаторы; Sentry — `sendDefaultPii: false`, `beforeBreadcrumb`, без локальных
  переменных и тел запросов; ошибки задач worker — без PII, окончательно упавшие задачи удаляются через 14 дней.
- Проверка: E2E с уникальным маркером PII и токена → маркера нет в journald и GlitchTip (S1.3 локально, S1.4 на сервере).

## 8. Регулярные работы

| Когда | Что |
|---|---|
| Еженедельно | просмотр алертов, результата теста восстановления и замеренного RPO |
| Ежемесячно | обновления образов по PR Renovate (digest; инфраструктурные — `deploy.sh infra`), Docker Engine, `pnpm audit`, место на диске и в хранилищах, тест второй линии |
| Раз в квартал | учение восстановления (§5), проверка эскроу, пересмотр доступа к hPanel, Tailscale, GitHub, хранилищам и реестра доступа |
| ≤ 180 дней | ротация сертификатов Entra (`crm-staff`, `crm-worker`) |
| При уведомлении Hostinger | новый субпроцессор DPA: 10 дней на расторжение без штрафа — ответственный назначается до запуска |
| До 2027-08-15 | переход на следующий LTS ClamAV (тег `_base`, память, протокол INSTREAM) — патчи 1.4 заканчиваются ([EOL](https://docs.clamav.net/faq/faq-eol.html)) |
| До продления Hostinger | решение о сроке и плане (цена продления выше вводной — feasibility §5) |
