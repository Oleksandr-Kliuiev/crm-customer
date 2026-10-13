# Дизайн-система CRM

> **Статус:** v2 от 2026-10-13, действует с S1.1. v2 учитывает две независимые критики (UX; доступность и реализация); принятые решения и отклонённые варианты — в §18. Версии инструментов и правила проверены 2026-10-13 по первоисточникам: npm registry, changelog и документация CLI shadcn/ui, W3C, uutilsynet, блог Chrome, MDN; поведение tailwindcss 4.3.3 и ICU 78.3 / CLDR 48 проверено локально. Значения токенов: [tokens.md](tokens.md). Приоритеты реализации — §15. Решения, расходящиеся с другими документами, — §17.

## 1. Назначение и принципы

Документ описывает, как выглядят и ведут себя три поверхности: **staff** (рабочее место сотрудников), **jury** (кабинет жюри внутри `apps/staff`) и **public** (формы `apps/public` в iframe на Squarespace). Фирменного стиля у системы нет. Палитра нейтрально-серая, единственный акцентный цвет отведён под фокус, ссылки и выделение. Остальные цвета несут смысл (статус, метка), а не украшают.

Принципы по приоритету. Если два принципа противоречат друг другу, действует тот, что выше:

1. **Доступно всем.** WCAG 2.1 AA обязателен везде, WCAG 2.2 AA блокирует приёмку public и jury (§9). Ни одна функция не требует мыши, распознавания цвета или наведения и не исчезает на узком экране или при увеличении.
2. **Не терять данные и не удивлять.** Работа и черновики сохраняются на сервере автоматически. Вместо вопроса «Вы уверены?» — «Angre» (отмена). Перед необратимыми и внешними действиями — сводка с конкретными числами (§6).
3. **Сначала частые задачи.** Записать заметку, отправить письмо по шаблону, записать участника, разобрать отправки — за минимум шагов. Инфраструктура опытного пользователя (виды, клавиши, peek) строится по приоритетам §15.
4. **Быстро для опытных.** Клавиатура, палитра команд, плотность, отклик в пределах 100 мс, оптимистичные обновления.
5. **Узнавание вместо запоминания.** Один каркас и одно слово для одного действия, горячие клавиши видны в подсказках. Особенно важно для жюри и публичных пользователей, которые заходят редко.
6. **Спокойно и нейтрально.** Структуру задают отступы и тон поверхностей, а не рамки и цвет. Форма органично встраивается в любой сайт.
7. **По-норвежски по умолчанию.** Язык `nb`, норвежские форматы дат, чисел и оргномеров, сортировка с Æ Ø Å после Z. Страница «I dag» фиксирована, настроек немного.

## 2. Пользователи и контексты

| Кто | Роль | Контекст | Что важно |
|---|---|---|---|
| Консультанты (8) | `Advisor` | каждый день; ноутбук 14″ (часто 1280×600–650 CSS px при масштабе 150 %) и внешний монитор; Windows/macOS, M365, работа с почтой в Outlook; на мероприятиях — телефон или планшет у входа | скорость, клавиатура, плотность, ответ на вопрос «что делать сейчас» |
| Администраторы (1–2) | `Admin` | то же, плюс настройки, шаблоны, экспорт, приватность | предсказуемость, журнал, сводки перед действием |
| Наблюдатели | `Viewer` | редко, только чтение | недоступные действия **скрыты**, а не выключены; нет экспорта и вложений заявок |
| Жюри (гости Entra и внутренние) | `Jury` | несколько раз в год, часто с телефона, часто на `en`; гость входит по одноразовому коду Microsoft | отдельная минимальная оболочка, автосохранение, напоминания |
| Публичные пользователи | аноним | телефон; iframe на чужом сайте; любые ассистивные технологии; `nb`/`en` | короткие формы, понятные ошибки, ничего не теряется |
| Получатели писем | — | почтовые клиенты, в том числе в тёмном режиме | светлая нейтральная вёрстка (hex из tokens.md), язык получателя |

**Ширина экрана.** Все функции staff доступны от 320 CSS px: это и телефон, и увеличение 400 % на экране 1280 px (WCAG 1.4.10). Меняется раскладка, а не набор функций. От 1024 px — полная раскладка; 768–1023 px — боковая панель свёрнута до иконок; ниже 768 px раскладка оптимизирована под «I dag», поиск, карточки, запись активности, задачи и «Innsjekk», навигация — нижняя панель (§3.1). Двумерное содержимое (таблицы, канбан, календарь) прокручивается в своём region — это разрешённое исключение 1.4.10; peek заменяется полной страницей, правая колонка карточки уходит под шапку, доска показывается списком. Jury и public работают от 320 px.

## 3. Информационная архитектура staff

### 3.1 Каркас
Слева боковая панель: shadcn `Sidebar`, `collapsible="icon"`, 16rem или 3rem, тон тише контента (`--sidebar`), без цветных подложек. Сверху кнопка «Søk… Ctrl K» и рядом «+ Ny» (меню создания), дальше группы: без заголовка — I dag, Varsler, Oppgaver; **CRM** — Organisasjoner, Personer; **Arbeid** — Søknader, Arrangementer, Møter; **Verktøy** — Skjema, E-post; **Favoritter** — сворачиваемая секция с закреплёнными видами и записями (не отдельная страница). Внизу: Innstillinger, Admin (роль Admin), «Mine vurderinger» (если у сотрудника есть ещё и роль Jury) и меню пользователя: профиль, «Utseende», «Språk», «Hurtigtaster», «Hjelp», «Logg ut». Активный пункт — `aria-current="page"`, полоса 2 px и `font-medium` (tokens §4.3). Ниже 768 px вместо боковой панели — нижняя панель `nav` «I dag · Søk · + Ny · Oppgaver · Meny» (Meny открывает полную навигацию в `Drawer`), цели 44 px, `scroll-padding-bottom` под неё. Жюри получает свою оболочку (§4.13). URL staff не зависят от языка, сегменты английские (`/organizations/[id]`), поэтому ссылки между сотрудниками с разными языками работают.

### 3.2 Пункты навигации
| Пункт (nb / en) | Маршрут | Модуль (architecture §7) | Роли | Этап |
|---|---|---|---|---|
| Søk / Search (Ctrl/⌘ K) | палитра (§3.3); все результаты — `/search` | все | staff | S2 |
| + Ny / New | меню создания (те же команды, что «Opprett» в палитре) | — | Admin, Advisor | S2 |
| I dag / Today | `/` | `activity` + сводки модулей | Admin, Advisor, Viewer | S2 |
| Varsler / Notifications (счётчик) | `/notifications` | `activity`, `notifications` (§17) | staff | S2 |
| Oppgaver / Tasks | `/tasks` | `activity` (`tasks`) | staff | S2 |
| Organisasjoner / Organisations | `/organizations` | `crm` (`organizations`, `segments`) | staff | S2 |
| Personer / People | `/people` | `crm` (`persons`, `affiliations`) | staff | S2 |
| Søknader / Applications | `/applications` | `applications` | Admin, Advisor, Viewer | S3 |
| Arrangementer / Events | `/events` | `events` | staff | S2 |
| Møter / Meetings | `/meetings` | `scheduling` | Admin, Advisor | S4 |
| Skjema / Forms | `/forms`, отправки — `/forms/submissions` | `forms` | Admin, Advisor | S2 |
| E-post / Email | `/email` (шаблоны, рассылки) | `messaging` | Admin, Advisor | S2 |
| Innstillinger / Settings | `/settings` | `identity` (профиль) | staff | S1.2+ (в S1.1 — тема и язык) |
| Admin | `/admin` | `identity`, `privacy`, `audit`, `platform` | Admin | S1.2+ |
| Mine vurderinger / My reviews | `/jury` | `applications` | Jury | S3 |

`signing` в навигации отсутствует: подписание запускается с карточек организации и заявки, список заказов — из палитры и «I dag». У Viewer пункты создания и правки скрыты. Существительные проверяются с консультантами до S2 (§17).

### 3.3 Палитра команд и глобальный поиск
- Ctrl/⌘ K открывает палитру на любом экране, в том числе из поля. Повторное Ctrl/⌘ K или Esc закрывает её, фокус возвращается. У кнопки «Søk…» `aria-keyshortcuts="Control+K Meta+K"`, `Kbd` внутри неё — `aria-hidden` (иначе «⌘» попадает в доступное имя).
- Группы: **Kontekst** (действия над текущей записью или выделением: «Logg notat», «Endre eier…», «Flytt til fase…», «Send til signering»), **Poster**, **I notater** (P1), **Gå til** (разделы и виды), **Opprett**. Справа от команды — её клавиша. При пустом запросе — «Nylig åpnet» (8 записей) и контекстные действия.
- Строка результата: иконка типа, имя с подсветкой совпадения, вторая строка — контекст. Персона: «Fjord AS · daglig leder · kari@fjord.no»; организация: «974 760 673 · Bergen»; заявка: «Kari Nordmann · Grønn vekst 2026 · Jury». Так различаются тёзки и одноимённые AS.
- Enter открывает запись, Ctrl/⌘ Enter — в новой вкладке. → (курсор в конце запроса) показывает действия записи: «Logg notat», «Ny oppgave», «Send e-post», «Meld på arrangement»; ← возвращает к списку (P1). Так заметка пишется без загрузки карточки. Последний пункт — «Vis alle treff for «fjord»» → `/search?q=` с фасетами по типу.
- Поиск записей на сервере: debounce 150 мс, от 2 символов, `pg_trgm` и `unaccent` по нормализованной колонке. Варианты букв приравниваются (å→a/aa, ø→o/oe, æ→ae), показывается оригинал. Оргномер — с пробелами и без, телефон — после приведения к E.164, а также e-mail и имя. Ранжирование: точный префикс, сходство триграмм, личная недавность и частота. Синонимы nb и en («firma, selskap, bedrift, company → Organisasjon») индексируются независимо от языка интерфейса.
- «I notater» (P1): полнотекстовый поиск по `notes` (`tsvector`, конфигурация `norwegian`); результат — фрагмент с подсветкой и запись, к которой относится заметка; права по роли.
- Реализация: shadcn `Command` (cmdk 1.1.1) в `Dialog`; для серверных групп `shouldFilter={false}`. Фокус остаётся в поле, подсвеченный пункт — `data-[selected=true]:item-highlight` (tokens §10). Число результатов — polite-регион: «12 treff» / «12 results». Команды без прав не показываются.

### 3.4 Горячие клавиши
| Клавиши | Действие | Где | Приоритет |
|---|---|---|---|
| Ctrl/⌘ K | палитра и поиск | везде | P0 |
| Esc | закрыть оверлей или peek, снять выделение; в изменённом многострочном поле — закрыть редактор, сохранив черновик | везде | P0 |
| Ctrl/⌘ Enter | сохранить или отправить composer, диалог, письмо | в форме | P0 |
| J / K, ↓ / ↑ | следующая или предыдущая строка; в peek и очереди — запись | список, peek, очередь | P0 |
| N · T · E · M | Notat · Oppgave · E-post · Møte: composer нужного типа с фокусом, с любой вкладки карточки | карточка | P0 (N), P1 |
| ? | шпаргалка по клавишам (она же в меню «Hjelp») | вне полей | P0 |
| Ctrl/⌘ Z | отменить последнюю правку поля или действие с «Angre» | вне полей, пока фокус на записи или виден тост | P0 |
| O · X · Enter | полная страница · выделить строку · peek (до P1 Enter открывает полную страницу) | список | P0 · P0 · P1 |
| . | меню действий строки или карточки доски | список, доска | P1 |
| Shift+↓/↑ · Shift+клик · Ctrl/⌘ A | расширить выделение · диапазон · страница, затем «Velg alle N treff» | список | P1 |
| C · / · Ctrl/⌘ B | создать запись текущего типа · фокус в поиск списка · свернуть боковую панель | список · список · вне редакторов | P1 |
| G, затем I · O · P · S · A · T | I dag · Organisasjoner · Personer · Søknader · Arrangementer · Oppgaver | вне полей | P1 |

Правила:
- Однобуквенные клавиши работают только при фокусе вне редактируемых полей и без модификаторов. В профиле есть «Hurtigtaster med én tast» / «Single-key shortcuts», по умолчанию включён (WCAG 2.1.4).
- Обработчики сверяют `event.key`, а не `event.code`. На норвежской раскладке «/» — Shift+7, «?» — Shift++, поэтому эти клавиши никогда не единственный путь. Alt/Option+буква и Ctrl+Alt запрещены: на Windows nb AltGr = Ctrl+Alt печатает @ £ $ € { [ ] }, на macOS Option+буква печатает символы.
- Клавиши подписаны в tooltip, меню и палитре; одна таблица клавиш в коде служит и обработчикам, и шпаргалке, и атрибутам `aria-keyshortcuts`.

## 4. Шаблоны страниц

### 4.1 Каркас страницы
Шапка страницы одинакова везде: хлебные крошки, `h1`, справа действия. Основное действие одно (`Button` default), остальные — outline/ghost или в меню «…». Шапка **не закреплена**. У списков под ней одна закреплённая строка инструментов: вкладки видов, поиск, чипы фильтров, сортировка, меню «Vis» (плотность и колонки). При `@media (max-height: 500px)` (увеличение 400 %, телефон в альбомной ориентации) не закрепляется ничего, включая нижнюю панель. На странице один `h1`, он же в `<title>`: «Organisasjoner · CRM». `scroll-padding-top` равен строке инструментов плюс закреплённому заголовку таблицы (WCAG 2.4.11). На 1280×650 сразу видно не меньше 12 строк таблицы в плотности «Standard».

### 4.2 «I dag» (главная)
Это очередь работы, а не аналитика. Карточки в постоянном порядке: (1) Mine oppgaver: Forfalt / I dag / I morgen; (2) Dagens møter; (3) Innsendinger til vurdering (§4.7); (4) Venter på meg: заявки дольше SLA в моей фазе, подписи без ответа больше 7 дней; (5) Kommende arrangementer на 14 дней: занято/вместимость, лист ожидания, опрос; (6) Jury-fremdrift; (7) Problemer: возвраты писем, сбои подписи и синхронизации.
- Раскладка: от 1280 px две колонки (слева 1–3, справа 4–7), ниже одна. «Meg / Team», по умолчанию «Meg». В карточке не больше 5 пунктов и «Vis alle (12)» на отфильтрованный список.
- Пункты не «закрываются». У задачи — «Fullfør» и «Utsett ▸ I morgen / Neste uke» (с «Angre»), у остального — переход к действию; пункт уходит, когда причина устранена.
- «Dagens møter»: до начала — сводка «Forbered» (последний контакт, открытые задачи, статус заявки); после времени окончания — кнопка «Logg møtenotat».
- «I dag» — очередь дел, Varsler — новости (§4.10); одно событие не появляется в обоих местах, кроме @упоминаний. Пустая карточка: «Ingenting forfaller i dag» / «Nothing due today». Графиков нет. Пороги SLA настраивает Admin (§17).

### 4.3 Списки, виды, сегменты, peek
- Вкладки видов: системные «Alle», «Mine», «Nylig endret», затем личные (P0) и общие (P1). Вид хранит фильтры, сортировку, колонки, группировку и плотность. Состояние лежит в URL (nuqs 2), поэтому работают «Назад», ссылки и закладки. Изменение сохранённого вида сначала личное: метка «Endret» с действиями «Lagre for alle» (автор или Admin), «Lagre som ny visning», «Forkast».
- **Сегмент — общий сохранённый вид** по Personer/Organisasjoner: версионированный JSON в `crm.segments`, живой счётчик, выбирается как аудитория рассылки. **Статический список** — метка (`Etikett`) плюс сегмент с фильтром по ней: массовое действие «Legg til i liste» создаёт или назначает метку («Partnermiddag 2026»), «Fjern fra listen» снимает её. В динамическом сегменте «Fjern» объясняет: «Personen matcher filteret. Legg til som unntak?» — так ведётся список исключений сегмента. При отправке рассылки аудитория фиксируется снимком, сводка показывает разницу: «143 → 151 siden forhåndsvisning».
- «Tabell / Tavle / Kalender» — там, где имеет смысл. Правила таблиц — §8.
- **Peek (P1)** — немодальная панель `<aside aria-label="Fjord AS">` справа, 28–36rem, без затемнения и ловушки фокуса. При открытии фокус переходит на заголовок панели; Esc закрывает её и возвращает фокус на строку; J/K в списке меняет запись в peek. Внутри: шапка записи, ключевые поля, последние 5 событий, «Logg notat», «Åpne». Адрес `?peek=<id>`, «Назад» закрывает. На 1280–1535 px панель накрывает правую часть таблицы, от 1536 px сдвигает таблицу; пока peek открыт, боковая панель свёрнута. Ниже 1280 px вместо peek открывается полная страница.
- Быстрое создание — `Sheet`. «Ny organisasjon»: одно поле принимает название или оргномер, с подсказками Brreg и предупреждением о дубле до создания: «Finnes allerede: Fjord AS · Åpne / Slå sammen».

### 4.4 Карточка записи и лента
Каркас один для организации, персоны и заявки.
- **Шапка:** имя, аватар (цвет из tokens §2.1), чипы (оргномер, коммуна, отрасль, rådgivingsfase, владелец, метки), действия «Logg notat», «Ny oppgave», «Send e-post ▾» (§4.5), «Book møte ▾», «Meld på arrangement» (персона), «Send til signering»; меню «…»: «Slå sammen», «Eksporter persondata» (Admin), «Slett». Если карточка открыта из списка — «Forrige / Neste». **«Book møte ▾»:** «Send bookinglenke» (ссылка Bookings в письмо или в буфер), «Opprett møte i Outlook» (веб-диплинк Outlook на новое событие с темой; передачу участников проверить спайком), «Logg møte» (прошедшая встреча).
- **Главная колонка — Aktivitet:** composer, над лентой закреплённые блоки (сворачиваемый KI-forslag, открытые задачи, ближайшие встречи и мероприятия). Рядом вкладки: Søknader или Arrangementer по типу записи, Dokumenter. N/T/E/M с любой вкладки возвращают на Aktivitet и ставят фокус в composer.
- **Правая колонка, 20rem:** Nøkkelinformasjon с правкой на месте, Tilknytninger (персона ↔ организация с ролью), подписанные документы и вложения, источник «Fra Brønnøysundregistrene · oppdatert 12.10.2026» с «Oppdater». Ниже 1024 px колонка уходит под шапку и сворачивается.

**Composer** — «Notat | Oppgave | Logg samtale | Logg e-post (P1)»:
- «Knyttet til»: чипы, заранее текущая запись и основная организация персоны; можно добавить другие записи (встреча с тремя людьми из двух организаций) и упомянуть коллегу через @ — упоминание уходит в Varsler.
- «Tidspunkt»: по умолчанию «nå», можно задать задним числом («i går 14:00»); лента сортируется по этому времени. Ctrl/⌘ Enter сохраняет; после сохранения заметки — «Lag oppgaver fra notatet (KI)» (§6.7).
- Черновик хранится **на сервере** (`user_drafts`, ключ «пользователь + запись + тип», §17): автосохранение с debounce 1 с, статус «Utkast lagret 14:32», восстановление на любом устройстве; черновики старше 30 дней удаляются.

**Лента** — компонент `Timeline`, общий для всех карточек:
- Фильтры-переключатели (`aria-pressed`; нажатое состояние — `bg-primary` и галочка): Notater, E-post, Møter, Skjema, Søknad, Arrangement, Signering, Systemendringer; плюс персона и период. На карточке организации «Inkluder personer» **включён** по умолчанию.
- `<ol>`, новые записи сверху, группы с `h3`: «I dag», «I går», «Uke 41», «Oktober 2026». Пункт: иконка и тип, автор, `<time datetime>` с относительным временем; абсолютное время — визуально скрытым текстом внутри `<time>` и в tooltip для мыши (у записей старше часа формат и так содержит время, §10.3). Ссылка на источник. Закреплённые заметки первыми. Шум сворачивается: «3 felt endret av Kari», «+4 statusendringer»; открытия и клики прикрепляются к письму.
- «Vis eldre» по 50 записей, бесконечной прокрутки нет. Текст собирается при чтении из ключа i18n и payload, имена подставляются по ID (architecture §9).

### 4.5 Письмо по шаблону и Outlook (S2)
- «Send e-post ▾»: основное действие «Send fra mal», в меню — «Skriv i Outlook». «Send fra mal» открывает немодальную боковую панель (как peek; карточка остаётся видна): «Til» (чипы), «Mal» (Combobox, недавние сверху), «Språk» (из `persons.preferred_locale`, можно сменить), «Emne», текст с полями слияния в виде токенов, предупреждения вида «Mangler fornavn for 1 mottaker», «Forhåndsvis som Kari Nordmann». Отправитель — общий адрес организации, Reply-To — адрес консультанта с подсказкой «Svar kommer i Outlook-innboksen din». Черновик — на сервере.
- Ctrl/⌘ Enter ставит отправку в класс D (§6.1): тост «Sendes om 10 s · Angre» (одному адресату 10 с, рассылке 30 с). Отправленное письмо попадает в ленту.
- «Skriv i Outlook» — `mailto:` с адресами. Когда появится личный адрес журналирования (feasibility #7, этап 2), он подставляется в BCC; «Logg e-post» (вставка или пересылка) записывает переписку вручную. Адрес журналирования с кнопкой «Kopier» показан в «Hjelp» и в меню отправки.
- Статистика рассылки: главная метрика — клики; открытия подписаны «Åpninger (usikre)» / «Opens (unreliable)» с пояснением про Apple Mail Privacy Protection (прокси-открытия хранятся отдельно).

### 4.6 Мероприятие (S2)
- Шапка: название, дата, место, счётчик «38/50 · 6 på venteliste», статус. Действия: «Legg til deltaker», «Innsjekk», «Send e-post til deltakere»; «…»: «Skriv ut deltakerliste», «Navnelapper (PDF)», «Eksporter», «Kopier arrangement». Вкладки: Deltakere / Venteliste / Skjema / Utsendinger / Evaluering.
- «Legg til deltaker» — `Sheet`: Combobox персоны с созданием на месте (имя и e-post, проверка дубля) и флажок «Send bekreftelse», по умолчанию включён (класс D). Если мест нет — «Sett på venteliste» или «Overstyr kapasitet» (пишется в журнал).
- «Meld på arrangement» — на карточке персоны и массово в Personer: Combobox ближайших мероприятий со свободными местами: «Frokostmøte 24.10 · 12 plasser igjen». Перевод из листа ожидания отправляет письмо — класс D с окном отмены. Автоматический перевод при отказе участника — настройка мероприятия.
- **«Innsjekk»** (`/events/[id]/check-in`, телефон или планшет у входа): поиск по имени с фокусом при открытии, строки и кнопки от 44 px, «Møtt» одним нажатием с «Angre», счётчик «31 av 38 møtt», «Legg til på stedet» (имя, e-post, согласие). При плохой сети — статус «Ikke lagret – prøver igjen» и повтор из очереди в памяти; офлайн-режима нет.
- «Skriv ut deltakerliste» — печатный CSS на светлых токенах; «Navnelapper (PDF)» собирает worker (формат бумаги — §17). «Evaluering»: отправка опроса после мероприятия (класс C) и результаты с «Vis som tabell».

### 4.7 Отправки, дубли, слияние, импорт
- **Innsendinger** (`/forms/submissions`, все формы): точное совпадение e-post связывает отправку с персоной, а при отсутствии совпадения создаётся новая персона — автоматически (prosjektplan WP3). В очередь «Til vurdering» попадает только неуверенное: тот же человек с другим e-post, опечатка, расхождение оргномера. Строка очереди: «Matcher Kari Nordmann (samme navn og organisasjon) · Koble · Opprett ny · Ignorer». Массовое действие «Koble alle sikre treff». Автосвязь отменяется из ленты отправки.
- **Mulige duplikater** — системный вид в Personer и Organisasjoner (e-post, оргномер, сходство имени). **Диалог слияния:** две колонки, у каждого конфликтующего поля радиокнопка выбора; ленты, связи, регистрации и согласия объединяются; превью «Resultat»; класс C со сводкой «Slå sammen 2 personer · 14 aktiviteter og 3 påmeldinger flyttes». Запись в `audit_log`.
- **Импорт (P1, бюджет — §17):** загрузка XLSX/CSV → сопоставление колонок (заголовки nb/en распознаются) → превью с ошибками по строкам → стратегия дублей («Hopp over», «Fyll tomme felt», «Opprett ny») → выполнение в worker с прогрессом «Importerer 340 av 1 200» → «Angre import» в течение 24 ч. Пока мастера нет, импорт идёт скриптами миграции и «Importer» в интерфейсе не показывается.

### 4.8 Доски: заявки и консультирование
- **Søknader (S3):** доска на utlysning, колонки — фазы со счётчиком. Карточка: заявитель и организация, название идеи, аватар владельца, «3/5 vurdert», средний балл (после закрытия раунда), дни в фазе, флаги «mangler vedlegg», «inhabil».
- **Organisasjoner (P1):** вид «Tavle» группирует организации по rådgivingsfase (prosjektplan WP6: «Ny søknad → Under vurdering → Rådgiving fase 1 → Avslutta/Alumni») на том же `Board`.
- Клавиатура: roving tabindex, одна остановка Tab на колонку; ↑/↓ внутри колонки, ←/→ между колонками; Enter — peek; «.» или палитра → «Flytt til fase». Клик по карточке открывает peek, доска остаётся видна. Перетаскивание — Pragmatic Drag and Drop 4 (§17). У каждой карточки меню «…» → «Flytt til fase ▸» с доступным именем «Handlinger for Idé X»; перенос также через палитру и панель выделения (WCAG 2.5.7).
- После переноса: live-регион «Idé X flyttet fra Ny til Jury», фокус на кнопке меню карточки в новой колонке, тост «Flyttet til Jury · Angre · Legg til kommentar». Фаза с настройкой «Krever begrunnelse» сразу открывает поле комментария. Перенос оптимистичный, при ошибке откатывается. Если переход отправляет письмо заявителю (отказ, решение), открывается предпросмотр письма и, если политика разрешает, «Ikke varsle søker»; отправка класса C/D.
- «Tavle / Liste»; ниже 768 px по умолчанию «Liste» (таблица, сгруппированная по фазе). Горизонтальная прокрутка колонок — region с `tabindex="0"`.

### 4.9 Конструктор форм и редактор шаблонов (S2)
- **Skjemabygger** (`/forms/[id]/edit`): одна колонка карточек полей и меню «Legg til felt» с типами, включая норвежские поля §7.4, согласие и файл. Настройки поля — в правой панели: подпись и подсказка nb/en, обязательность, связь с CRM «Lagres som: Person · E-post». Порядок — кнопками «Flytt opp / ned» и перетаскиванием (2.5.7). Простая условная видимость: «Vis når <felt> er <verdi>». Предпросмотр nb/en × lys/mørk × 375 px/desktop. Версии: «Publisert v3 · endringer i utkast»; «Publiser» показывает сводку (изменения действуют для новых отправок). «Kopier innbyggingskode» с выбором темы и языка.
- Формы мероприятия и utlysning создаются и правятся с их страниц; «Skjema» показывает все формы.
- **Maleditor** (`/email/templates/[id]`): ограниченный rich text (заголовок, жирный, списки, ссылки, кнопка-ссылка); поля слияния вставляются через «{» как токены; вкладки nb/en с меткой «Mangler engelsk»; «Oversett utkast med KI» (с S3 — после выбора ИИ-провайдера, D29; до этого действие скрыто; результат помечен «KI-utkast – kontroller før bruk»); предпросмотр на реальной записи; «Send test til meg». Layout писем нейтральный, светлый, из hex-токенов (§17).

### 4.10 Varsler (S2)
- `/notifications`, счётчик в боковой панели; опрос раз в 60 с и при возврате фокуса в окно. Типы: tildelt meg; @nevnt; oppgave forfaller; ny innsending i mitt skjema; søknad kom inn i min fase; jurymedlem leverte vurdering eller meldte inhabil; signering fullført eller feilet; e-post returnert; результат фоновой задачи (§6.4).
- «Innstillinger → Varsler»: для каждого типа «I appen», «E-post straks» или «Daglig sammendrag 07:30»; по умолчанию сводка в 07:30 (Europe/Oslo). Письма-уведомления отправляет worker. Пункт: текст, время, ссылка на запись; «Merk som lest», «Merk alle som lest».

### 4.11 Настройки
`/settings` (личное): Profil, Utseende (тема и плотность), Språk, Hurtigtaster, Varsler (§4.10). `/admin`: Brukere og roller (роли только показываются и управляются в Entra, есть ссылка туда), Maler, Felt og etiketter (цвета меток и фаз — из tokens §2.1), Faser (в том числе «Krever begrunnelse»), Personvern og sletting, Revisjonslogg, Integrasjoner og jobber. Навигация по разделам слева (от 1024 px) или через `NativeSelect`, формы шириной до 40rem. Личные настройки применяются сразу со статусом «Lagret». Настройки администратора сохраняются кнопкой «Lagre endringer» в каждом разделе; при уходе с несохранёнными изменениями — «Du har endringer som ikke er lagret».

### 4.12 Публичная форма
- Одна колонка шириной до 40rem. Сверху `h1` (название формы), вступление и правило обязательности (§7.1). Дальше поля в `fieldset`, согласия со ссылкой на «personvernerklæringen», капча, сводка ошибок, кнопка отправки (ниже 640 px на всю ширину).
- Во встроенном режиме содержимое лежит на непрозрачной `card` с `rounded-xl border` (ниже 640 px — без рамки, отступ 1rem), фон вокруг прозрачен (§11). Шапки и подвала нет; внизу ссылка «Åpne skjemaet i eget vindu» / «Open the form in a new window». Регистрация показывает остаток мест: «12 plasser igjen» или «Fullt – meld deg på ventelisten».
- После отправки — квитанция: «Takk! Vi har mottatt påmeldingen din» / «Thank you, we have received your registration», номер обращения, «Vi har sendt en kvittering til …».
- **Заявки** (длинные формы) — список задач «Søknaden din» со статусами Ikke startet / Påbegynt / Fullført. Одна тема на странице, текстовый прогресс «Del 2 av 5» / «Part 2 of 5», «Tilbake» сохраняет ответы, перед «Send inn søknad» — «Kontroller svarene» / «Check your answers», в конце квитанция (WCAG 3.3.4, 3.3.7). «Lagre og fortsett senere» — подписанная ссылка на e-mail со сроком не меньше 20 ч (решение S2/S3).
- BankID и подписание в iframe не открываются никогда, только в новом окне.

### 4.13 Оценка жюри (S3)
- `/jury` с отдельным layout: «Mine vurderinger», переключатель языка, меню пользователя; у сотрудников staff — ссылка «Til CRM». Список по utlysning: срок и прогресс «4 av 12 levert» / «4 of 12 submitted». Первый визит — вступление: критерии, шкала, срок, конфиденциальность. **Вход гостя:** письмо-приглашение на nb и en объясняет, что Microsoft пришлёт одноразовый код и при первом входе покажет экран согласия (со скриншотом); ссылка ведёт сразу на `/jury/<utlysning>`. Напоминания за 3 дня и за 1 день до срока: «Du har levert 4 av 12».
- Страница заявки: от 1024 px две панели (заявка | закреплённая рубрика), ниже — одна колонка и закреплённая снизу панель «Forrige · Utkast lagret 14:32 · Neste» со `scroll-padding-bottom` (при `max-height: 500px` не закрепляется). Заявка показывается как HTML из ответов формы, вложения открываются в новой вкладке.
- Habilitet: «Jeg er ikke inhabil» / «Jeg er inhabil» (en: «I have no conflict of interest» / «I have a conflict of interest»). «Inhabil» сначала показывает подтверждение «Du fjernes fra søknaden, og rådgiverne varsles»; выбор можно отменить, пока сотрудник не переназначил заявку.
- Критерий — сегментированный `RadioGroup` 1–N с подписанными уровнями, цели 44 px, комментарий; ниже 480 px шкала перестраивается в вертикальный список с подписями уровней. Слайдеров нет. Итог считается автоматически. Сохраняется каждое изменение; при сбое — видимый статус «Ikke lagret – prøver igjen», повтор из очереди в памяти и предупреждение при уходе со страницы.
- «Send inn vurdering» показывает сводку и подтверждает отправку. До срока оценку можно открыть заново (политика). KI-резюме и чужие оценки скрыты, пока политика не разрешит иное.

## 5. Компоненты

### 5.1 Основа
- shadcn CLI 4.21.4: `pnpm dlx shadcn@4.21.4 init -c packages/ui -b base -p vega` (в пакете без фреймворка init останавливается на «could not detect a supported framework», поэтому `components.json` со стилем `base-vega` пишется вручную, а компоненты добавляет `shadcn add`; проверено в S1.1) — стиль **Vega** (контролы 36 px, `rounded-md`), base color **neutral**, иконки **lucide** (lucide-react 1.x); затем `shadcn preset resolve`, результат — в `packages/ui/README.md`. `-d` даёт пресет nova, `-t` — шаблон нового проекта; оба не используются. В `apps/*` — свой `components.json` с алиасами на `@crm/ui`; `shadcn` — devDependency `@crm/ui` (нужен для `@import "shadcn/tailwind.css"`). Tailwind 4.3.3 с настройкой в CSS (без `tailwind.config`), `@source` на `packages/ui/src` (tokens §5); `cn` из пакета `cn` 0.4.0; `tw-animate-css` 1.4.0; `--radius: 0.5rem`.
- Примитивы — **Base UI** (`@base-ui/react` 1.9.0), выбор shadcn по умолчанию с июля 2026; из неё же Toast, Drawer и Combobox, поэтому sonner, vaul и next-themes не нужны. Рассмотрены `radix-ui` 1.8.1 (`-b radix`) и React Aria (`-b aria`, с июля 2026): у неё DateField показывает сегменты dd.mm.åååå для nb-NO, а useDrag/useDrop дают доступное перетаскивание. Решение — §17 #1.
- Сгенерированные компоненты — `packages/ui/src/components/ui/`, собственные общие — `packages/ui/src/components/<паттерн>/`, доменные — `apps/staff/app/(staff)/<модуль>/_components/`.

### 5.2 Инвентарь
| Задача | shadcn (Base UI) | Своё в `packages/ui` | Заметки |
|---|---|---|---|
| Оболочка | `Sidebar`, `Breadcrumb`, `Separator`, `Tooltip`, `Avatar`, `DropdownMenu`, `Kbd` | `PageHeader`, `UserMenu` (`menuitemradio`), `BottomNav`, `CreateMenu` | §3.1, §4.1 |
| Палитра | `Command`, `Dialog` | `CommandPalette`, реестр команд и клавиш | §3.3–3.4 |
| Кнопки | `Button`, `ButtonGroup`, `Toggle`, `ToggleGroup` | — | правки §5.3 |
| Поля staff | `Field*`, `Input`, `InputGroup`, `Textarea`, `Select`, `Combobox`, `Checkbox`, `RadioGroup`, `Switch`, `Calendar` + `Popover`, `Label` | `DateInput` (dd.mm.yyyy), `OrgnrInput` (Brreg), `PhoneInput`, `PostalCodeInput`, `RecordPicker` (Combobox с созданием) | `Field` связывает описание и ошибку через `aria-describedby` |
| Поля public | `Field*`, `Input`, `Textarea`, `NativeSelect`, `Checkbox`, `RadioGroup` | `ErrorSummary`, `RequiredNote`, `FileUploadList`, `CaptchaField`, `TaskList`, `CheckAnswers`, `DateParts` | без порталов и оверлеев (§7.3) |
| Данные | `Table`, `Pagination`, `Badge`, `Skeleton`, `Empty`, `Checkbox` | `DataTable` (TanStack Table 9), `FilterBar`, `FilterChips`, `ViewTabs`, `ColumnChooser`, `DensityToggle`, `BulkActionBar`, `TagChip` | §8 |
| Оверлеи и панели | `Dialog`, `AlertDialog`, `Sheet`, `Drawer`, `Popover` | `PreflightDialog`, `SidePanel` (немодальный `aside`: peek, письмо), `MergeDialog` | `Drawer` — жюри и мобильные |
| Обратная связь | `Toast`, `Alert`, `Progress`, `Spinner` | `UndoToast`, `SaveStatus`, `JobStatus`, `announce()` (live-регион) | §6.4 |
| Карточка | `Tabs` (`variant="line"`), `Card`, `Collapsible`, `Item` | `RecordHeader`, `InlineField`, `KeyInfoPanel`, `Timeline`, `Composer`, `AiSuggestionCard`, `ProvenanceNote` | §4.4 |
| Письма, формы, мероприятия | — | `EmailComposer`, `TemplateEditor`, `FormBuilder`, `ImportWizard` (P1), `CapacityMeter`, `CheckInList` | §4.5–4.9 |
| Канбан | `DropdownMenu` | `Board`, `BoardColumn`, `BoardCard` | Pragmatic DnD 4 (S3) |
| Графики | `Chart` (Recharts 3) | `ChartWithTable` | только `color: "var(--chart-N)"` (tokens §12) |
| Жюри | `RadioGroup`, `Textarea` | `ScoreScale`, `ReviewSummary` | цели от 44 px |

Не используем `HoverCard` для важной информации (только наведение), `ContextMenu` как единственный путь, `Carousel`, `Menubar` и `ScrollArea` для больших таблиц (там нативная прокрутка).

### 5.3 Правила правки сгенерированных компонентов
Каждый `shadcn add` сопровождается одними и теми же правками; их проверяет lint по классам (запреты — tokens §10):
1. **Фокус.** Все варианты base-vega (`ring-3 ring-ring/50` у Button, Input, Checkbox, Switch, Radio; `ring-[3px] … outline-1 outline-ring` у Tabs; `outline-hidden … ring-2 ring-sidebar-ring` у Sidebar; `outline-none`) заменяются на `focus-ring`; в обрезающих контейнерах — `focus-ring-inset`, на `primary` — только `focus-ring`.
2. **Состояния — признаком ≥ 3:1** (tokens §4.3), а не заливкой: Toggle и ToggleGroup — `aria-pressed:bg-primary aria-pressed:text-primary-foreground` и галочка; Tabs — только `variant="line"` (полоса 2 px `after:bg-foreground`); Sidebar — `aria-current="page"`, полоса `before:bg-sidebar-foreground` и `font-medium`; Menu, Select, Combobox — `data-highlighted:item-highlight`; Command — `data-[selected=true]:item-highlight`.
3. **Без прозрачности на `input`:** `dark:bg-input/30` → `bg-control-fill`; `dark:hover:bg-input/50` → `dark:hover:bg-muted`; Switch `dark:data-unchecked:bg-input/80` → `data-unchecked:bg-input`.
4. `aria-invalid` — только `border-destructive`, полупрозрачное кольцо убирается.
5. Высоты через плотность: `h-(--control-h)`, размер `sm` — `h-(--control-h-sm)`.
6. Button `destructive`: `bg-destructive-subtle text-destructive-subtle-foreground hover:bg-destructive-subtle-hover` (стандартные `/10`–`/30` не проходят, tokens §4.4); сплошной вариант — `bg-destructive text-destructive-foreground`. Вариант `link` — `text-link underline underline-offset-4` всегда, а не только при наведении.
7. Кнопки-иконки — `aria-label` из i18n и `Tooltip`. Кнопки отправки не получают `disabled`.
8. В public `Input` и `Textarea` всегда `text-base` (без `md:text-sm`) и `h-(--control-h-public)`.
9. `Tooltip` (WCAG 1.4.13) закрывается по Esc, на него можно навести указатель, и он не исчезает, пока указатель над ним. Важной информации только в tooltip нет.

## 6. Взаимодействие

### 6.1 Классы действий
| Класс | Примеры | Поведение |
|---|---|---|
| A. Обратимое внутреннее | правка поля, фаза, метка, владелец, «Fullfør» | выполняется сразу. Правка поля — тихий статус «Lagret» со ссылкой «Angre» рядом на 10 с и Ctrl/⌘ Z, пока фокус на записи. Тост «Angre» (не меньше 10 с, пауза при hover и focus) — только если результат уходит с экрана: смена фазы, переназначение с выпадением из «Mine», «Fullfør» |
| B. Удаление | запись, заметка, вложение | мягкое удаление в «Papirkurv» на 30 дней (срок из `retention_rules`) и тост «Angre» |
| C. Необратимое или внешнее | рассылка, письмо с решением, подпись, слияние, анонимизация, удаление из корзины | `PreflightDialog`: последствия с числами, предпросмотр от имени конкретного получателя, тестовая отправка себе; кнопка называет результат; фокус по умолчанию **не** на опасной кнопке; для анонимизации нужно ввести название записи |
| D. Внешнее с окном отмены | письмо одному адресату, подтверждение участнику, перевод из листа ожидания, рассылка, письмо с решением | задача с `run_at = now() + 10 s` (один адресат) или `+ 30 s` (рассылка) и ключом; тост «Sendes om 10 s · Angre» удаляет задачу (§17) |

Пример сводки: «Send til 143 mottakere · 12 ekskludert (avmeldt, returnert, mangler samtykke)», кнопки «Send til 143 mottakere» и «Avbryt»; en: «Send to 143 recipients · 12 excluded (unsubscribed, bounced, no consent)», «Send to 143 recipients» и «Cancel». Для обратимых действий диалог «Er du sikker?» не показываем. Собственные изменения классов A и B можно отменить и позже — «Angre» у события в ленте записи (Systemendringer, P1).

### 6.2 Правка на месте
- На карточке правка начинается по клику, Enter или F2. Enter или уход из поля сохраняет (в многострочном — Ctrl/⌘ Enter). Esc в однострочном поле отменяет правку; в изменённом многострочном закрывает редактор, но текст остаётся черновиком: «Utkast – ikke lagret · Fortsett / Forkast». Сохраняется одно поле: PATCH с последней известной `version`. Кнопки «Lagre» на всю страницу нет.
- Статус тихий: «Lagrer…» → «Lagret», объявляется один раз через `announce()`. Ошибка — рядом с полем, с «Prøv igjen». Конфликт версий: «Endret av Kari for 2 min siden» и выбор «Behold min» / «Bruk deres». У Viewer поля показываются обычным текстом.
- В таблицах фокус построчный (§8), ARIA grid не используется. Владелец, фаза, метка и статус меняются через «.» (меню строки), контекстную команду палитры («Endre eier…») или кликом по ячейке, который открывает Popover-редактор (P2).

### 6.3 Оптимистичные обновления
Для класса A используются `useOptimistic` и server action. При ошибке action **бросает исключение**: ответ `{ ok: false }` не откатывает оптимистичное состояние. Ошибка хранится в отдельном state и показывается inline или тостом с «Prøv igjen». После мутации `updateTag()` даёт read-your-writes, `refresh()` обновляет счётчики (Varsler, I dag). Для классов C и D оптимизма нет: показывается «Venter…», статус меняет worker.

### 6.4 Каналы обратной связи
| Ситуация | Канал |
|---|---|
| Успех, результат виден на экране | ничего или тихий статус «Lagret» (с «Angre» для правки поля) |
| Успех, результата не видно (перенесено, назначено другому, поставлено в очередь) | `Toast` с `role="status"`: 5 с; с действием — не меньше 10 с |
| Ошибка поля | под полем; при отправке ещё и в сводке |
| Ошибка раздела или сервера | постоянный `Alert` в разделе: «Prøv igjen» и «Feilkode: <correlation id>», без персональных данных |
| Фоновая задача (рассылка, экспорт, импорт, Brreg, KI) | постоянный `JobStatus` на странице и запись в Varsler; не тост |
| Системное (сессия скоро истечёт, работы) | баннер под шапкой |

Тосты справа внизу (на мобильном — по центру над нижней панелью), одновременно не больше трёх. Основной путь к действию тоста с клавиатуры — Ctrl/⌘ Z и «Angre» в ленте записи; F6 (встроено в Base UI Toast) — дополнительный. Тост не закрывает элемент в фокусе и поднимается над панелью выделения. Ошибка никогда не показывается только тостом. В public тостов нет, всё inline.

### 6.5 Загрузка
- Для маршрутов `loading.tsx` со скелетоном той же раскладки, что и итоговая страница: настоящий заголовок таблицы и строки-заглушки. Suspense вложенный, страница проявляется сверху вниз без сдвигов. Пульсация только через `motion-safe:animate-pulse`.
- Кнопка в ожидании: «Lagrer…», спиннер через 300 мс, повторные клики игнорируются, кнопка остаётся фокусируемой; смена статуса объявляется через `announce()` (`aria-busy` на кнопке скринридеры не объявляют). Для операций длиннее 10 с — прогресс с числами: «Importerer 340 av 1 200».
- Персональные данные никогда не кладутся в общий `'use cache'`: только динамическое чтение или `'use cache: private'`.

### 6.6 Пустые состояния и ошибки
| Состояние | nb | en | Действия |
|---|---|---|---|
| Первый запуск | «Ingen organisasjoner ennå» | «No organisations yet» | «Legg til organisasjon», «Hent fra Brønnøysundregistrene» («Importer» — когда появится мастер, §4.7); панель фильтров скрыта |
| Нет результатов | «Ingen treff for disse filtrene» | «No results for these filters» | список активных фильтров и «Nullstill filtre» |
| Всё сделано | «Ingenting forfaller i dag» | «Nothing due today» | — |
| Ошибка загрузки | «Vi kunne ikke laste organisasjonene» | «We couldn't load the organisations» | «Prøv igjen», «Feilkode: …»; ошибка не маскируется под пустой список |
| Нет доступа | «Du har ikke tilgang til denne siden. Krever rollen Rådgiver.» | «You don't have access to this page. Requires the Advisor role.» | ссылка на «I dag» |
| Не найдено | «Fant ikke organisasjonen. Den kan være slettet.» | «We couldn't find the organisation. It may have been deleted.» | «Gå til papirkurven» |

Для пустых состояний используется shadcn `Empty`. Основное действие «Opprett» продублировано в шапке. `error.tsx` есть у каждого сегмента модуля.

### 6.7 KI-forslag
KI ничего не применяет сам. Карточка «KI-forslag» / «AI suggestion» показывает время генерации и ссылки на источники (заметки, письма, разделы заявки). У каждого пункта «Godta / Endre / Forkast» и общая «Godta alle»: например, «Lag oppgaver fra notatet» превращает пункты заметки в задачи. Предложение для поля (отрасль, NACE) показывается рядом с полем «призрачным» значением и не перезаписывает его. «Oversett utkast med KI» (шаблоны, формы) создаёт черновик перевода с пометкой «KI-utkast». Есть «Generer på nytt»; каждую функцию Admin может выключить. Язык ответа задаётся модели явно. Принятия и отказы считаются только по ID.

### 6.8 Окончание сессии
Срок сессии абсолютный, 8 ч. За 10 минут до конца появляется баннер `role="status"`: «Økten din utløper kl. 17:42. Utkastene dine lagres automatisk.» / «Your session ends at 17:42. Your drafts are saved automatically.» и кнопка «Logg inn på nytt nå» / «Sign in again now». Повторный вход через Entra (обычно SSO без пароля) создаёт новую 8-часовую сессию, поэтому правило S1-contracts §4 «без продления от активности» не нарушается, а WCAG 2.2.1 выполнен. После входа пользователь возвращается на тот же URL; черновики уже на сервере.

## 7. Формы

### 7.1 Общие правила (staff и public)
- Стек: react-hook-form, Zod и shadcn `Field`. Server action возвращает `{ fieldErrors, formError }` и **не сбрасывает значения**. Неуправляемый `<form action>` с `useActionState` для форм с валидацией не используется: React очищает неуправляемые поля после успешного action, а возврат ошибок тоже считается успехом. Тест на каждую форму: отправить с одной ошибкой и проверить, что остальные значения на месте.
- Подпись над полем, одна колонка, группы — `fieldset`/`legend`. Подсказка под подписью (`FieldDescription`); пример формата — в подсказке, а не в placeholder. Подсказка и ошибка связаны с полем через `aria-describedby`, у поля `aria-invalid="true"`; `aria-errormessage` не используем.
- Обязательность. Если обязательны все поля — один раз сверху: «Alle felt må fylles ut» / «All fields are required». Если поля смешаны, текстовую метку после подписи получает меньшая группа: «(må fylles ut)» / «(required)» или «(valgfritt)» / «(optional)», и правило объявляется сверху. Звёздочку и слова «Obligatorisk» / «Påkrevd» не используем. В коде всегда `required` и `aria-required="true"`, на форме `noValidate`. Кнопка отправки никогда не выключается.
- Токены `autocomplete` (WCAG 1.3.5): `given-name`, `family-name`, `email`, `tel`, `organization`, `organization-title`, `address-line1`, `postal-code`, `address-level2`; у `DateParts` даты рождения — `bday-day`, `bday-month`, `bday-year`.
- Даты. В staff поле принимает «13.10.2026», «13.10.26» и «131026», рядом `Calendar` (неделя с понедельника, номера недель). В public известные даты (дата рождения) вводятся тремя полями `DateParts`, остальные — текстовым полем «dd.mm.åååå» с подсказкой. Нативный `type="date"` не используем: он показывает формат по языку браузера.

### 7.2 Когда проверять
| Момент | Что проверяется |
|---|---|
| Во время ввода | ничего; но уже показанная ошибка исчезает, как только значение исправлено |
| Уход из непустого поля | формат: «Postnummer må ha 4 siffer» / «Postcode must be 4 digits» |
| «Neste» или отправка | всё, включая пустые обязательные. Над кнопкой появляется `ErrorSummary`, на него переходит фокус, его пункты — ссылки на поля; `<title>` получает префикс «Feil: » / «Error: » |
| Сервер | всё повторно (Zod) после нормализации: пробелы, дефисы, +47 |

Текст ошибки начинается с названия поля, он конкретный и говорит, что исправить; в сводке и у поля он один и тот же. Примеры: «Skriv inn e-postadressen din» / «Enter your email address»; «E-postadressen må ha med @, for eksempel navn@firma.no» / «Email address must include @, for example name@company.no»; «Organisasjonsnummeret må ha 9 siffer» / «Organisation number must be 9 digits».

### 7.3 Публичные формы
- Контролы высотой 44 px, текст всегда 16 px (иначе iOS увеличивает страницу при фокусе). У радиокнопок и чекбоксов кликабельна вся строка высотой от 44 px.
- Никакого UI, привязанного к окну: `Dialog`, `Toast`, `Popover`, `Combobox` и закреплённые подвалы не используются. В iframe с автовысотой «окно» равно всей форме, и такие элементы уходят за пределы экрана. Вместо них `NativeSelect` и `Collapsible`.
- Короткие формы (примерно до 10 полей: регистрация, лист ожидания, опрос, контакт) умещаются на одной странице. Заявки — по шаблону §4.12.
- Капча Friendly Captcha v2: язык по локали, `data-start="focus"`, прямо перед кнопкой. Если к отправке она ещё не решена, polite-регион сообщает «Kontrollerer at du ikke er en robot …» / «Checking that you are not a robot …», и форма отправляется сама после решения. Визуальных и аудиозагадок нет. Дополнительно honeypot и rate limit.
- Токен формы живёт не меньше 20 ч или тихо продлевается. Если при отправке он истёк, выдаётся новый, а ответы сохраняются (WCAG 2.2.1). Необязательных cookie и хранилища нет, поэтому нет и баннера согласия.
- Двуязычная форма: переключатель языка сверху. Смена языка — переход `/nb` ↔ `/en`, который перемонтирует страницу, поэтому введённое передаётся через `sessionStorage` (строго необходимое хранилище, ключ по ID формы, в try/catch, удаляется сразу после восстановления; файлы передаются ID карантина, капча начинается заново). Если хранилище недоступно и что-то уже введено, перед переходом показывается «Svarene dine blir ikke med hvis du bytter språk. Bytt likevel?» с «Bytt språk» и «Bli her».

### 7.4 Норвежские поля
| Поле | Ввод | Хранение | Показ |
|---|---|---|---|
| Оргномер | `inputmode="numeric"`; принимает пробелы и «NO 974 760 673 MVA»; проверка mod-11; затем Brreg: «Er dette riktig virksomhet? Fjord AS» | `text`, 9 цифр | «974 760 673» (NBSP) |
| Почтовый индекс | `inputmode="numeric"`, `autocomplete="postal-code"`, 4 цифры, ведущий ноль сохраняется | `text` | poststed и kommune подставляются из справочника Bring в БД (без внешнего вызова из public) и объявляются polite-регионом |
| Телефон | `type="tel"`, `autocomplete="tel"`; принимает +47 и пробелы | E.164 (libphonenumber-js, страна по умолчанию NO) | NO — «912 34 567», иностранные — в международном формате |
| E-post | `type="email"`, `spellcheck="false"` | домен в ACE (IDN, например blåbær.no) | как ввёл пользователь |
| Коммуна | staff: `Combobox` по официальным названиям, включая многоязычные («Guovdageaidnu - Kautokeino»); public: выводится из почтового индекса и показывается текстом «Kommune: Bergen» с «Endre» → `NativeSelect` | 4-значный номер и версия классификации SSB | официальное название на текущую дату |
| Имя | без ограничений по символам (č đ ŋ š ŧ ž) | `text` | как есть |

Для кодов никогда не используем `type="number"` и `maxlength`, который обрезает вставленный текст. Fødselsnummer не собираем: личность подтверждает BankID.

### 7.5 Загрузка файлов
Нативный `<input type="file">` с видимой кнопкой «Velg filer» / «Choose files»; зона перетаскивания — только дополнение. До поля указываются типы, максимальный размер, число файлов и назначение. Файл загружается в карантин сразу после выбора. Список показывает имя, размер, статус («Laster opp» / «Klar» / «Feil») и кнопку «Fjern budsjett.xlsx»; смена статусов объявляется в live-регионе. Ошибки по каждому файлу: «budsjett.xlsx er større enn 10 MB» / «budsjett.xlsx is larger than 10 MB». Ошибки в других полях загруженные файлы не сбрасывают. `accept` перечисляет расширения и MIME, `capture` не ставится.

## 8. Таблицы данных

- Одна `DataTable` на TanStack Table 9.3 в ручном режиме: пагинация, сортировка и фильтры на сервере. Состояние (page, size, sort, filters, q) в URL через nuqs 2.10; парсеры общие для `createLoader` на сервере и `useQueryStates` на клиенте.
- Пагинация с номерами страниц: 25 / 50 / 100 строк, по умолчанию 50. Подпись «1–50 av 1 284» / «1–50 of 1,284». Бесконечной прокрутки и виртуализации нет; TanStack Virtual — только для клиентских списков длиннее 1 000 строк, с `aria-rowcount`/`aria-rowindex`.
- Разметка: настоящая `<table>` с `<caption>`, `<th scope="col">`; сортируемый заголовок — `<button>` в `th` с `aria-sort`. Контейнер прокрутки: `role="region"`, `aria-labelledby`, `tabindex="0"`; заголовок таблицы закреплён внутри контейнера, первая колонка — при горизонтальной прокрутке.
- **Фокус построчный — единственная модель.** Строка — единица фокуса (roving tabindex, одна остановка Tab на тело таблицы, `focus-ring-inset`): J/K и ↓/↑ двигают фокус, Enter — peek (до P1 — полная страница), O — полная страница, X — выделение, «.» — меню действий строки. Внутри фокусной строки Tab проходит по её элементам (чекбокс, ссылка, «…»); у остальных строк они вне порядка Tab.
- Ячейка имени — `<a>`: работают средняя кнопка мыши и новая вкладка. Клик по строке вне интерактивных элементов открывает peek. Действия строки не прячутся за наведением: всегда видно меню «…» с именем «Handlinger for Fjord AS»; если действий не больше двух — иконки с tooltip.
- Плотность (P1): «Standard» (строка 40 px) или «Kompakt» (32 px); цели не меньше 24×24 px, у чекбокса зона нажатия расширена псевдоэлементом. Выбор колонок — P1, перестановка и ширина — P2; настройки хранятся в виде. Числа вправо с `tabular-nums`, даты — `tabular-nums`, ID — `tabular-nums slashed-zero`. Текст переносится максимум на 2 строки (`line-clamp-2`), полное значение — в peek. Подписи и заголовки не обрезаются.
- Выделение: колонка чекбоксов, X, диапазон через Shift. Ctrl/⌘ A выделяет страницу и показывает «Alle 50 på denne siden er valgt. Velg alle 1 284 treff» / «All 50 on this page are selected. Select all 1,284 results» (P1). Esc снимает выделение. Выделенная строка — фон `selected` и отмеченный чекбокс.
- Панель выделения внизу: «3 valgt» с «Tildel eier», «Legg til etikett», «Legg til i liste», «Meld på arrangement» (Personer), «Flytt til fase», «Eksporter», «Slett»; остальное — «…» (палитра). `scroll-padding-bottom` равен её высоте. Массовые письма проходят проверку согласий и предпросмотр (класс C).
- Фильтры: поиск с debounce 300 мс, фасеты со счётчиками, удаляемые чипы, «Nullstill filtre». Число результатов — `role="status"`: «412 treff» / «412 results».
- Сортировка имён на сервере: `ORDER BY name COLLATE "nb-NO-x-icu"` (наличие в образе PostgreSQL проверяет smoke образа — S1.3; если нет — `CREATE COLLATION … (provider = icu, locale = 'nb-NO')`), на клиенте `Intl.Collator('nb', { numeric: true })`. Тест: «Zeta, Ærlig, Øst, Åsen, Aasen» — одинаково на сервере и клиенте (ICU nb считает «aa» равным «å» и ставит после него; проверено на ICU 78.3).
- «Eksporter» выгружает ровно текущий вид: фильтры и видимые колонки. По умолчанию XLSX (write-excel-file 4.1), CSV — UTF-8 с BOM и разделителем `;`, числа без форматирования. Экспорт выполняет worker, он пишется в `audit_log` и выдаётся route handler'ом staff после проверки прав (до 2026-10-13 — SAS). Роли: Admin и Advisor.

## 9. Доступность

### 9.1 Цель
- **Блокирует приёмку:** WCAG 2.1 AA на всех поверхностях; **WCAG 2.2 AA в public и jury** (система проживёт дольше, чем норвежские правила перейдут на EN 301 549 V4.1.1, а критерии 2.2 и так реализуются). В staff критерии 2.2 AA (2.4.11, 2.5.7, 2.5.8, 3.2.6, 3.3.7, 3.3.8) встроены в компоненты и проверяются, но приёмку блокируют только критерии 2.1.
- **4.1.1 Parsing** остаётся в норвежских минимальных требованиях (WCAG 2.0/2.1); нужно ли его контролировать, uutilsynet ещё оценивает. html-validate (дубли ID) остаётся.
- **Право:** частные организации — WCAG 2.0 AA (35 критериев); публичные — WCAG 2.1 через EN 301 549 v3.2.1 и tilgjengelighetserklæring на uustatus.no, причём для публичного органа требования распространяются на интранет и экстранет, то есть и на staff, и на jury. Статус клиента — backlog #16, §17. WCAG 2.2 в норвежские правила пока не входит. EN 301 549 V4.1.1 опубликован 2026-09-02 и ссылается на WCAG 2.2 AA; ссылку в Official Journal ЕС ждут в конце 2026 года, в Норвегии он вводится отдельной процедурой (по оценке uutilsynet — пара лет). APCA и WCAG 3 приёмку не блокируют. Источники: [uutilsynet](https://www.uutilsynet.no/fremtidig-regelverk/status-nyere-versjoner-av-wcag/1868), [W3C: новое в 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/).

### 9.2 Правила
- **Структура.** Ориентиры `header`, `nav`, `main`, `aside`. Первая ссылка — «Hopp til hovedinnhold» / «Skip to main content». На странице один `h1`, уровни заголовков не пропускаются.
- **Фокус.** `focus-ring`: сплошной контур 2 px цвета `ring` со смещением 2 px (tokens §10); `outline-none` и `outline-hidden` запрещены. Порядок фокуса совпадает с визуальным. Модальные диалоги удерживают фокус и возвращают его; немодальные панели (peek, письмо) фокус не удерживают, Esc возвращает его на источник. После удаления строки фокус переходит на следующую строку, если её нет — на заголовок списка. Все функции доступны с клавиатуры, Esc закрывает оверлеи (§3.4).
- **Состояния** (нажато, выбрано, активно, подсвечено) обозначаются признаком ≥ 3:1 (tokens §4.3), а не тонкой заливкой. В forced colors заливки пропадают, поэтому у каждого состояния есть второй признак: галочка (Toggle, сегмент ScoreScale), полоса (вкладки, Sidebar; в forced colors — `forced-color-adjust-none` и системный `CanvasText`), outline (подсветка пунктов), отмеченный чекбокс (строка).
- **Скринридеры.** Иконки декоративны: lucide 1.x ставит `aria-hidden` сам. Кнопки-иконки получают имена из i18n. Статусы — через одну глобальную polite-область `announce()`; assertive — только для блокирующих ошибок. `Kbd` — `aria-hidden`, у элемента — `aria-keyshortcuts`. Абсолютное время в ленте — визуально скрытым текстом, а не только tooltip.
- **Цвет.** Статус всегда показывается иконкой и текстом. Ссылки в тексте подчёркнуты (цвет ссылки к основному тексту — 2.90:1 и 1.56:1). Контраст проверяет тест токенов.
- **Размер целей.** В staff не меньше 24×24 px; в public, у жюри и в «Innsjekk» не меньше 44×44 px.
- **Движение.** Анимации только через `motion-safe:`. При `prefers-reduced-motion: reduce` выключаются View Transitions, плавная прокрутка (в том числе прокрутка родителя в `embed.js`) и пульсация.
- **Масштаб.** 320 CSS px без двумерной прокрутки (кроме region таблиц, досок и календаря) и без потери функций (§2), увеличение 400 %; при `max-height: 500px` ничего не закрепляется. Высоты текстовых контейнеров не фиксируются (1.4.12).
- **Язык.** `<html lang="nb">` или `lang="en-GB"`; у вариантов переключателя языка и у пользовательского контента известного языка свой `lang`. **Стабильная помощь (3.2.6):** в staff — «Hjelp» в меню пользователя, в public — контактная строка в одном и том же месте внизу каждого шага.

### 9.3 Встраивание в iframe
- Собственный `embed.js` (около 60 строк) без iframe-resizer (у него GPL или платная лицензия). Скрипт создаёт `<iframe title="Påmelding: <arrangement>" style="width:100%">` и **всегда** ставит `iframe.style.colorScheme` = `light`, `dark` или `light dark` по теме: при несовпадении схем браузер зальёт холст непрозрачным цветом, а в Chrome и Firefox `prefers-color-scheme` внутри iframe равен схеме элемента `<iframe>` (Safari пока следует ОС, WebKit bug 284973). Атрибут `data-offset` (высота закреплённой шапки сайта) становится `iframe.style.scrollMarginTop`; клиент через Code Injection Squarespace добавляет `html { scroll-padding-top: <высота шапки> }`, чтобы поле в фокусе не пряталось под шапкой сайта (2.4.11).
- Сообщения принимаются, только если `event.origin` наш и `event.source === iframe.contentWindow` (форм на странице может быть несколько); они несут только высоту и номер шага, без данных формы. `crm:height`: `ResizeObserver` на обёртке контента (не на `body`), дебаунс через `requestAnimationFrame`, порог ±1 px; у `body` во встраивании нет высоты от вьюпорта. `crm:scroll`: при смене шага, ошибке или успехе родитель прокручивает верх iframe в видимую область (без анимации при reduced motion), затем iframe ставит фокус на `ErrorSummary` или `h1` с `focus({ preventScroll: true })`.
- Responsive iframes Chrome 154 (`frame-sizing: content-height`, `window.requestResize()`, meta `responsive-embedded-sizing`) в Chrome и Edge пока за флагом (блог Chrome, 2026-09-16), в Firefox и Safari их нет: P2, не тестируется. Основной путь — `postMessage`.
- Без скрипта: голый iframe с `min-height: 640px` и ссылка «Åpne skjemaet i eget vindu»; у каждой формы собственный URL. Тема — атрибут сниппета (§11). CSP `frame-ancestors`: домены сайта клиента и `https://<site>.squarespace.com` (иначе форма не видна в редакторе Squarespace; architecture §6.5 — §17).

### 9.4 Проверки
- **CI:** `@axe-core/playwright` 4.13 с тегами `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`; цель — ноль нарушений, блокируют serious и critical. Public: {nb, en} × {light, dark} × {отдельно, встроенно в cross-origin тестовую страницу на светлой, тёмной и цветной секции}. Ключевые страницы staff: {nb, en} × {light, dark} × {1440×900, 1280×650, 320×800}; на 320×800 тест обходит все пункты навигации и основные действия. Плюс html-validate (дубли ID), тест токенов, паритет каталогов, тест контура фокуса (tokens §10) и lint классов.
- **Вручную на каждом чекпоинте с UI:** только клавиатура; NVDA с Firefox или Chrome; VoiceOver на iOS Safari со встроенной формой; 400 % и 320 px; Windows contrast theme; tooltip по 1.4.13; один раз за этап — голосовое управление на загрузке файлов.

## 10. i18n и форматирование

### 10.1 Где хранится язык
| Поверхность | Источник | URL | По умолчанию |
|---|---|---|---|
| staff, jury | с S1.2 `users.locale` (`nb` / `en` / `NULL` = авто); до входа и в S1.1 — cookie `crm_locale`; `getRequestConfig` превращает `en` в `locale: 'en-GB'` | без языкового префикса (next-intl без routing) | claim `xms_pl` → Accept-Language → `nb` |
| public | `locales: ['nb', 'en-GB']`, `localePrefix: { mode: 'always', prefixes: { 'en-GB': '/en' } }` (next-intl 4.14.9), `localeCookie: false`; `en-GB` грузит `en.json`; голый `/` перенаправляется по Accept-Language | `/nb/…`, `/en/…` | `nb` |
| письма | `persons.preferred_locale` (S2, в PII-реестре), иначе язык формы; язык передаётся в подписанном токене ссылок | — | `nb` |

- Локаль форматирования: `nb` → `nb-NO`, `en` → **`en-GB`**. Голый `en` даёт en-US: «10/13/26», «9:05 AM», неделю с воскресенья. Тест: в английском интерфейсе `format.dateTime(d, { dateStyle: 'short' })` даёт «13/10/2026». `timeZone: 'Europe/Oslo'` задаётся явно в `getRequestConfig` и в worker: контейнеры (Docker на VPS) работают в UTC, TZ в образах не задаётся.
- Переключатель — в меню пользователя, на страницах входа и отказа в доступе и сверху двуязычной формы. Варианты «Norsk bokmål» (`lang="nb"`) и «English» (`lang="en"`), без флагов. Переключение сохраняет страницу; в staff введённое не теряется (черновики на сервере), в public — §7.3. next-intl 4.14.9 (≥ 4.9.1 из-за CVE с open redirect).

### 10.2 Каталоги и правила текста
- Каталоги: `packages/core/src/<модуль>/messages/{nb,en}.json` и `apps/*/messages/{nb,en}.json` (оболочка, общие ошибки). Пространства имён по модулям: `crm.organization.orgnrLabel`. Источник типов — `nb` (`AppConfig`, `createMessagesDeclaration`). Клиентские компоненты получают только свои namespace.
- Ключи стабильные и читаемые, потому что хранятся в `activities`; `useExtracted` не используем. Worker рендерит через `createTranslator` и `createFormatter` из `use-intl/core`.
- ICU: plural только `one` / `other` (плюс `=0`), `select` для типа. Фразы из кусков не склеиваем. На каждую сущность своё сообщение, потому что в бокмоле род и число согласуются: «Ny organisasjon», «Nytt arrangement», «Nye søknader», «Slett søknaden?». Перечисления — через `format.list`. Форматы только именованные глобальные. Ошибки Zod переводятся на каждом запросе; глобальный `z.config()` не вызываем.
- Тексты сотрудников (формы, мероприятия, шаблоны, фазы, критерии) имеют тип `LocalizedText = { nb: string; en?: string }` с откатом на nb и меткой «Mangler engelsk» / «English missing». Форму, открытую на `en`, нельзя опубликовать без перевода; помогает «Oversett utkast med KI» (§4.9). `nn` пока не поддерживаем, но список локалей берётся из конфигурации.
- Проверки: тест паритета (одинаковые ключи и аргументы ICU, нет пустых значений), ESLint `react/jsx-no-literals` в `apps/*`, тест «только именованные форматы»; с S2 — псевдолокаль (+40 % длины, æøå) и скриншоты на 320 px.

### 10.3 Форматы
| Что | nb (`nb-NO`) | en (`en-GB`) |
|---|---|---|
| Дата коротко / средне / полностью | 13.10.2026 · 13. okt. 2026 · tirsdag 13. oktober 2026 | 13/10/2026 · 13 Oct 2026 · Tuesday, 13 October 2026 |
| Время, интервал | 09:05 · 09:00–11:30 · 13.–15. okt. 2026 | 09:05 · 09:00–11:30 · 13 – 15 Oct 2026 |
| Относительное время в ленте | nå nettopp · for 5 min siden · i dag 09:05 · i går 14:30 · 13. okt. · 13.10.2025 | just now · 5 min ago · today 09:05 · yesterday 14:30 · 13 Oct · 13/10/2025 |
| Неделя | Uke 42 (ISO, неделя с понедельника) | Week 42 |
| Число, минус | 1 234 567,89 · −5 (U+2212) | 1,234,567.89 · -5 |
| Валюта, процент | 1 234,50 kr · 12,5 % | NOK 1,234.50 · 12.5% |
| Список, множественное | A, B og C · 1 deltaker / 12 deltakere | A, B and C · 1 participant / 12 participants |
| Оргномер, телефон | 974 760 673 · 912 34 567 | то же |

Всё форматируется через Intl (next-intl); единственное исключение — хелпер `isoWeek()` для «Uke 42»: номера недели в Intl нет. Кодпоинты (ICU 78.3): тире интервалов — U+2013; в en-GB интервал дат окружён U+2009 («13 – 15 Oct 2026»); в nb разделитель тысяч и пробел перед % — U+00A0, минус — U+2212. Снапшоты тестов записываются с кодпоинтами. День недели или месяц в начале предложения или ячейки делается заглавным локальным хелпером. В датах nb нет слешей. ISO — только в экспорте и API. Отформатированную строку обратно в число не разбираем. `Intl.RelativeTimeFormat` для дней не годится («for 3 døgn siden»). Имена всегда сортируются по коллации nb, в том числе в английском интерфейсе.

## 11. Темы

- Режимы: «Følg systemet» / «System» (по умолчанию), «Lyst» / «Light», «Mørkt» / «Dark». Тёмная тема спроектирована отдельно, а не получена инверсией светлой (tokens.md §3).
- **Staff.** Выбор хранится в cookie `crm_theme` = `system|light|dark` (1 год, `Secure; SameSite=Lax; Path=/`) и относится к устройству; плотность — в cookie `crm_density` = `comfortable|compact`. Сервер рисует `<html data-theme="…" data-density="…" lang="…">`. Режим `system` работает только на CSS через `@media (prefers-color-scheme)`. Скрипта в `<head>`, класса `.dark` и localStorage нет, поэтому нет и мигания; next-themes не используется. При переключении клиент сразу меняет `document.documentElement.dataset.theme` и записывает cookie (до S1.2 — сам клиент через `document.cookie`, `Path=/; SameSite=Lax; Max-Age` 1 год, `Secure` на https, потому что до входа нет `requireUser()`, инвариант 1; с S1.2 — server action с `requireUser()`); на один кадр ставится `data-theme-switching`, который выключает transition. Переключатель — `menuitemradio` в меню пользователя и радиогруппа в «Innstillinger → Utseende».
- **Public.** Тема берётся из `?theme=light|dark|system`, который выставляет атрибут сниппета `data-theme`. Во встраивании по умолчанию `light`, на отдельной странице (ссылка из письма) — `system`. `proxy.ts` (после next-intl middleware) проверяет значение по белому списку и переписывает запрос во внутренний сегмент `app/[locale]/[theme]/`; корневой layout читает `locale` и `theme` как root params (`next/root-params`) и рисует `<html lang data-theme>` без cookie, скрипта и хранилища. Оболочка рендерится на каждый запрос (`connection()`): только так Next.js ставит nonce из CSP на свои скрипты; во всём остальном она статична. Прозрачного режима нет: во встраивании форма всегда лежит на непрозрачной `card`, фон вокруг прозрачен, а текст, поля и фокус — только на наших поверхностях, поэтому контраст проверяем. Для тёмных секций сайта — `data-theme="dark"`. Переключатель темы во встраивании скрыт. Капча получает тот же `data-theme`.
- `color-scheme` на `<html>` соответствует теме, поэтому нативные контролы и полосы прокрутки совпадают с ней. При печати всегда светлые токены. Письма только светлые, в hex. `light-dark()` не используем: публичные посетители могут быть на старых iOS.

## 12. Стиль текстов и глоссарий

- Обращение на «du», организация говорит о себе «vi». Залог активный, глагол ближе к началу, без «man». Регистр предложения в обоих языках (никакого English Title Case). Английский — британский (organisation, cancelled, favourite). Кнопка — глагол, при неоднозначности с объектом: «Lagre», «Legg til organisasjon», «Send inn søknad». Заголовок диалога — вопрос с объектом: «Slette organisasjonen Fjord AS?»; кнопки «Slett organisasjonen» / «Avbryt».
- Ошибка объясняет, что случилось и что делать, без вины пользователя; код — только как «Feilkode» для поддержки. Пустое состояние говорит, что здесь будет, и предлагает следующий шаг. В публичных формах подписи и подсказки на «du», варианты ответа от первого лица: «Jeg ønsker å motta nyhetsbrev» / «I want to receive the newsletter». В nb пишем «KI», не «AI».
- Этот раздел — единственный источник терминов. Новые термины добавляются сюда раньше, чем в каталоги. Ключевые существительные подтверждаются с консультантами (§17).

| nb | en | Примечание |
|---|---|---|
| Organisasjon · Person · Tilknytning | Organisation · Person · Affiliation | синонимы «selskap, firma, bedrift» — только в поиске |
| Eier · Etikett · Liste · Bransje · Kommune | Owner · Label · List · Industry · Municipality | «Liste» — статический список на основе метки (§4.3) |
| Søknadsfase · Rådgivingsfase | Application phase · Advisory phase | в контексте можно «Fase»; в настройках, фильтрах и глоссарии — полностью |
| Visning · Segment · Favoritter | View · Segment · Favourites | «Lagre visning» / «Save view» |
| Aktivitet · Notat · Oppgave · Utkast · Forfaller · Forfalt · Fullfør · Utsett | Activity · Note · Task · Draft · Due · Overdue · Complete · Snooze | |
| Skjema · Innsending · Arrangement · Påmelding · Venteliste · Deltaker · Innsjekk · Møtt · Spørreundersøkelse | Form · Submission · Event · Registration · Waiting list · Participant · Check-in · Attended · Survey | |
| Utlysning · Søknad · Søker · Tavle · Vurdering · Jurymedlem · Kriterium · Poeng · Inhabil | Call · Application · Applicant · Board · Review · Jury member · Criterion · Score · Conflict of interest | |
| Mal · Utsending · Mottaker · Samtykke · Meld deg av · Møte · Book møte · Signering · Send til signering | Template · Campaign · Recipient · Consent · Unsubscribe · Meeting · Book a meeting · Signing · Send for signing | «Book møte», не «Bestill møte» |
| KI-forslag · Godta · Forkast · Generer på nytt · I dag · Varsler · Papirkurv · Revisjonslogg · Personvern | AI suggestion · Accept · Dismiss · Regenerate · Today · Notifications · Bin · Audit log · Privacy | |
| Innstillinger · Utseende · Språk · Følg systemet · Lyst · Mørkt | Settings · Appearance · Language · System · Light · Dark | |
| Lagre · Endre · Slett · Legg til · Opprett · Avbryt · Angre · Lukk | Save · Edit · Delete · Add · Create · Cancel · Undo · Close | «Endre», не «Rediger»; «Slett» — удаление данных |
| Fjern | Remove | убрать из списка или связи без удаления: «Fjern fra listen», «Fjern etiketten» |
| Neste · Forrige · Gå videre · Gå tilbake · Vis · Skjul | Next · Previous · Continue · Back · Show · Hide | |
| Søk · Nullstill filtre · Eksporter · Importer · Slå sammen · Mulige duplikater · Send inn · Prøv igjen | Search · Clear filters · Export · Import · Merge · Possible duplicates · Submit · Try again | |
| Logg inn · Logg ut · Må fylles ut · Valgfritt | Sign in · Sign out · Required · Optional | не «Obligatorisk», не «Påkrevd» |

## 13. Бюджеты производительности UX

| Метрика | Бюджет | Как измеряется |
|---|---|---|
| Визуальная реакция на ввод | ≤ 100 мс | Playwright-тайминги, React Profiler |
| INP p75 (staff и public) | ≤ 200 мс | web-vitals без PII (канал сбора — после отмены Application Insights, D26; до выбора — Playwright и Lighthouse) |
| LCP p75 публичной формы (4G, средний телефон) | ≤ 2,5 с | Lighthouse CI на тестовой странице (S2) |
| CLS | ≤ 0,1; в iframe высота не прыгает после первого кадра без действия пользователя | Lighthouse, E2E embed-стенда |
| Переход между страницами staff | каркас со скелетоном ≤ 200 мс; данные ≤ 1 с при 20 тыс. записей | E2E-тайминги |
| Серверный ответ списка (50 строк, фильтры) | p95 ≤ 300 мс | телеметрия |
| Результаты палитры после паузы ввода | ≤ 300 мс (debounce 150 мс + запрос ≤ 150 мс) | телеметрия |
| JS первой загрузки публичной формы | ≤ 180 КБ gzip без капчи | вывод `next build`, проверка в CI (S2) |
| Шрифты | staff и jury: один вариативный файл Inter, preload только `latin`, `display: swap`; public: системный стек, 0 байт | вывод сборки |

## 14. Что сознательно не делаем

- Фирменный стиль, иллюстрации, маскоты, градиенты, цветные иконки разделов, анимацию смены темы.
- Совместное редактирование в реальном времени, индикаторы присутствия, Realtime-транспорт (вместо него опрос раз в 60 с и обновление при возврате фокуса). Бесконечную прокрутку, настраиваемые дашборды, ARIA grid и редактирование «как в Excel» в таблицах.
- Действия только перетаскиванием, только наведением или только правым кликом. Слайдеры для оценок, свой календарь выбора даты в public. Неотключаемые однобуквенные клавиши, сочетания с Alt/Option и AltGr. KI, который применяет изменения без человека. Ошибки только в тостах. «Er du sikker?» для обратимых действий.
- next-themes, sonner, vaul, iframe-resizer, `light-dark()`; APCA или WCAG 3 как критерий приёмки. Прозрачный фон встроенной формы. Cookie и хранилище в public (кроме передачи введённого при смене языка, §7.3), баннер согласия в iframe, визуальную или аудиокапчу, флаги в переключателе языка. Черновики staff в браузерном хранилище.
- Nynorsk сейчас (только готовность через конфигурацию), отдельное мобильное приложение и офлайн-режим, уведомления в Teams (открытый вопрос, §17).

## 15. Приоритеты реализации (S2 и далее)

WP2 «Ядро CRM» оценён в 40–55 ч (feasibility §4), поэтому базовые сценарии идут первыми. Пункты переводятся из P1 в P0 по телеметрии использования (только ID).
- **P0 (S2):** палитра (записи с контекстной строкой, переходы, недавние, создание); списки с серверными фильтрами, сортировкой и пагинацией в URL; системные и личные виды; карточка с Aktivitet, composer с серверными черновиками и правкой ключевых полей; «I dag»; Varsler (в приложении и утренняя сводка); массовые действия: владелец, метка, «Legg til i liste», экспорт, удаление; «Angre» классов A, B, D; письмо по шаблону (§4.5); мероприятие, «Legg til deltaker», «Meld på arrangement», «Innsjekk»; очередь отправок; «Mulige duplikater» и слияние; базовые Skjemabygger и Maleditor; клавиши Ctrl/⌘ K, Esc, Ctrl/⌘ Enter, J/K, N, O, X, ?.
- **P1:** общие виды; peek; выбор колонок; плотность; G-последовательности (I, O, P, S, A, T); «Velg alle N treff»; действия записи в палитре (→), «I notater» и страница `/search`; «Logg e-post»; «Angre» из ленты; мастер импорта (после подтверждения бюджета); доска организаций по rådgivingsfase; T/E/M, «.», C, /.
- **P2:** View Transitions (`<ViewTransition>` React 19.3 точечно: список ↔ карточка, перенос карточки доски); перестановка и ширина колонок; responsive iframes; Popover-правка ячеек таблицы (или отказ от неё по телеметрии).
- Доска заявок и кабинет жюри — объём S3 (§4.8, §4.13), встречи — S4.

## 16. Что делает S1.1

0. **Сначала привести уже написанный код S1.1 к v2.** Сейчас в `packages/ui` класс `.dark`, localStorage и `THEME_BOOT_SCRIPT` в `<head>` (`theme/script.ts`, `theme/store.ts`), `radix-ui` 1.7.0, стоковые токены (`--ring` 0.708 даёт 2.58:1 к белому, `--input` 0.922 — 1.26:1, `--radius` 0.625rem), в `button.tsx` — `focus-visible:ring-[3px] ring-ring/50`, у `body` — `min-h-dvh`. Всё это заменяется по §11, tokens §5 и §10; `radix-ui` удаляется после повторного init на Base UI (§17 #1).
1. `packages/ui`: init по §5.1, `components.json`, `src/styles/globals.css` по tokens §5 (токены, метки, `control-fill`, `@custom-variant dark`, `@theme inline` с явным `destructive-foreground`, `@source`, утилиты фокуса, базовый слой). Компоненты только для каркаса: `Button`, `DropdownMenu` — с правками §5.3.
2. Шрифт: Inter (`next/font/google`, `subsets: ['latin']`, ось `opsz`) только в `apps/staff`; проверить `@font-face` latin-ext (tokens §6). `apps/public` — системный стек, без веб-шрифта.
3. Темы по §11: в staff cookie, переключатель и `<html data-theme>` с сервера; в public `?theme` и сегмент `[theme]`.
4. i18n по §10: staff без routing (cookie `crm_locale` до S1.2, `en` → `en-GB` в `getRequestConfig`); public с `locales: ['nb', 'en-GB']` и префиксом `/en`, `localeCookie: false`; `Europe/Oslo`, именованные форматы; каталоги nb и en для строк каркаса.
5. Тесты, в том же коммите, что и `globals.css`: `tokens.test.ts` (tokens §14: блоки тем, регистрация в `@theme`, контраст §4.1–4.3, hex); lint классов (tokens §10); Playwright — контур фокуса на Button, пункте DropdownMenu и ссылке; паритет каталогов; HTML staff содержит `lang` и `data-theme` из cookie; `/en/…?theme=dark` в public отдаёт `data-theme="dark"` и `lang="en-GB"`; английский интерфейс форматирует дату как «13/10/2026»; ESLint `react/jsx-no-literals` в `apps/*`.
6. Палитра, Sidebar, DataTable и формы появятся в S2. Запись про `packages/ui` и `docs/design` в `docs/AI_CONTEXT_MAP.md` добавляет исполнитель S1.1.

## 17. Решения, требующие подтверждения

Пункты 1–6 приняты пользователем 2026-10-13 и внесены в architecture.md (D14–D16, §6.5, §7, §10.4). Открыты пункты 7 и 8.

| # | Решение | Расхождение или вопрос | Когда |
|---|---|---|---|
| 1 | Примитивы — **Base UI** (`-b base`); уже написанный код на `radix-ui` переводится (сейчас там только Button и DropdownMenu). React Aria (`-b aria`) рассмотрена: остаёмся на Base UI; если собственный `DateInput` окажется дорогим, в S2 делается короткий спайк DateField из `react-aria-components` для одного поля | бриф S1.1 упоминает Radix; решение v2 подтверждает гейт архитектуры | до продолжения S1.1 |
| 2 | Канбан на Pragmatic Drag and Drop 4.0 | в architecture §8 указан dnd-kit: `@dnd-kit/core` 6.3.1 не обновлялся с 12.2024, `@dnd-kit/react` 0.5 ещё до 1.0 | S3 |
| 3 | Новые поля и таблицы: `users.locale` (S1.2); `user_preferences` (виды, клавиши, избранное, недавние), `user_drafts` (черновики composer и писем; PII-реестр, удаление через 30 дней), `notifications` и настройки уведомлений в модуле `activity`, исключения сегментов, снимок аудитории рассылки, `tsvector` по `notes`, `persons.preferred_locale` (S2) | вне контрактов S1; модуля уведомлений в architecture §7 нет | S1.2 / S2 |
| 4 | Окно отмены внешних отправок (`run_at` + удаление задачи по ключу): 10 с для одного адресата, 30 с для рассылки | требует расширить контракт очереди | S2 |
| 5 | Письма — нейтральный светлый layout из hex-токенов, без фирменного стиля | architecture §10.4 говорит «React Email, фирменный стиль»; исправить при следующей ревизии | S2 |
| 6 | CSP `frame-ancestors` включает `https://<site>.squarespace.com` (редактор) | architecture §6.5 перечисляет только домены сайта | S2 |
| 7 | Мастер импорта (§4.7) | в feasibility §4 импорт — только скриптами миграции (15–30 ч); мастер требует отдельного бюджета | до S2 |
| 8 | Вопросы клиенту | публичный ли он орган (WCAG 2.1 для staff и jury, заявление о доступности, nynorsk по språklova §14 для statsorgan); проверить ключевые существительные (Organisasjon или Selskap, Person или Kontakt) с 2–3 консультантами и подтвердить, что bokmål устраивает штат (prosjektplan написан на nynorsk); тариф Squarespace (code block для `embed.js`, Code Injection) и цвета секций сайта; политика жюри (чужие оценки, переоткрытие, шкала, кого уведомлять об inhabil); пороги «I dag» (по умолчанию: неразобранная отправка > 2 рабочих дней, фаза > 14 дней, подпись > 7 дней); кто может «Lagre for alle» и «Overstyr kapasitet»; уведомления в Teams; адрес журналирования BCC; бумага для бейджей; роли для экспорта | до соответствующих этапов |

## 18. Решения и отклонённые варианты

Все major-замечания обеих критик приняты; ниже — места, где выбран другой вариант или замечание принято частично.
- Палитра: действия записи открываются клавишей →, а не Tab — перехват Tab ломает ожидаемое движение фокуса в диалоге.
- Мастер импорта описан, но отнесён к P1 до подтверждения бюджета (§17 #7); до тех пор «Importer» скрыт, импорт идёт скриптами.
- Жюри: очередь несохранённых оценок держится в памяти с предупреждением при уходе, а не в localStorage — комментарии конфиденциальны, а браузерное хранилище в staff не используется для данных.
- Шкала жюри не ограничивается 7 баллами — шкалу задаёт политика (§17 #8), а узкий экран решает вертикальный список.
- Прозрачный фон формы убран целиком (вариант 1); проверка `data-surface` (вариант 2) отклонена — больше кода и тестов ради косметики.
- Смена языка в public: передача через `sessionStorage`, а не серверный черновик — инвариант 2 запрещает `apps/public` писать что-либо кроме входящих данных.
- WCAG 2.2 AA блокирует приёмку только в public и jury; в staff 2.2 — цель на уровне компонентов, блокирует 2.1 (как предлагала критика, «хотя бы public и jury»).
- React Aria как основа не выбрана: смена основы затронет все компоненты, а выигрыш (DateField, DnD) покрывается спайком одного поля и Pragmatic DnD.
- Отдельная проверка параметра участников в Outlook-диплинке оставлена спайком: поддержку документация не гарантирует.
