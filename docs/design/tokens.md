# Токены дизайн-системы

> **Статус:** v2 от 2026-10-13, действует с S1.1. Правила применения — [design-system.md](design-system.md). Источник истины в коде — `packages/ui/src/styles/globals.css`; этот документ задаёт значения, тест (§14) сверяет их с CSS. v2: исправлен фокус (§10), добавлены метки (§2.1), `control-fill`, индикаторы состояния (§4.3), регистрация `destructive-foreground`; все числа §4 пересчитаны алгоритмом §14.

## 1. Правила

- Имена токенов shadcn/ui не меняются. К ним добавлены: `destructive-foreground` (в актуальном реестре shadcn его больше нет, init его не создаст), `surface-sunken`, `surface-overlay`, `control-fill`, `link`, `selected`, `selected-foreground`; `success`, `warning`, `info` с суффиксами `-foreground`, `-subtle`, `-subtle-foreground`; `destructive-subtle`, `destructive-subtle-foreground`, `destructive-subtle-hover`; `tag-1…8-subtle`, `tag-1…8-subtle-foreground`; `chart-neutral`. Каждый токен **явно** зарегистрирован в `@theme inline` (§5), иначе Tailwind молча не создаст утилиту `text-…`/`bg-…`.
- Значения записаны в OKLCH. Hex получен по алгоритму §14 (sRGB, обрезка по гамуту, 8 бит). В CSS он не нужен (Tailwind 4 и так требует Safari 16.4+), им пользуются письма, PDF-бейджи, XLSX и дизайн-инструменты.
- Контраст — формула WCAG 2 на 8-битных sRGB-значениях; полупрозрачные цвета сначала накладываются на указанную поверхность. Цели: **текст 4.5:1** (облегчённая норма для крупного текста не используется), **границы полей, фокус, индикаторы состояния и значимая графика 3:1**.
- `border` — только декоративный разделитель. Значимая граница (поле, чекбокс, дорожка Switch) рисуется токеном `input`. Модификаторы прозрачности на `input` запрещены (`bg-input/30`, `/50`, `/80`): base-vega применяет их в тёмной теме, и контраст падает до 2.59–2.76:1, у вкладок — до 1.44:1 (§4.4). Заливка полей — `control-fill`.
- Цветной текст берётся только из `*-subtle-foreground`, `destructive`, `link` и `selected-foreground`. На поверхностях `*-subtle` пишется только парный `*-subtle-foreground` (`muted-foreground` на `destructive-subtle-hover` даёт 4.47:1). Сплошной `warning` не бывает ни текстом, ни отдельной точкой: точка статуса красится `*-subtle-foreground` или стоит декоративно рядом с текстом.
- Акцент (синий, hue ≈ 262) используется только для фокуса, ссылок, выделения, `info` и прогресса. Основные кнопки монохромные. Метки (§2.1) не используют синий, красный, оранжевый, жёлтый и зелёный, чтобы не путаться с выделением и статусом.

## 2. Цвета

| Токен | Светлая: OKLCH · hex | Тёмная: OKLCH · hex | Назначение |
|---|---|---|---|
| `background` | `1 0 0` · #ffffff | `0.145 0 0` · #0a0a0a | фон страницы |
| `foreground`, `card-foreground`, `popover-foreground` | `0.145 0 0` · #0a0a0a | `0.95 0 0` · #eeeeee | основной текст |
| `card` | `1 0 0` · #ffffff | `0.205 0 0` · #171717 | карточки, поднятые поверхности |
| `popover`, `surface-overlay` | `1 0 0` · #ffffff | `0.235 0 0` · #1e1e1e | меню, диалоги, тосты, peek |
| `surface-sunken` | `0.97 0 0` · #f5f5f5 | `0.12 0 0` · #060606 | колонки канбана, «колодцы» |
| `primary` | `0.205 0 0` · #171717 | `0.922 0 0` · #e5e5e5 | основная кнопка, нажатый Toggle, отмеченный чекбокс |
| `primary-foreground` | `0.985 0 0` · #fafafa | `0.205 0 0` · #171717 | текст на `primary` |
| `secondary`, `muted`, `accent` | `0.97 0 0` · #f5f5f5 | `0.269 0 0` · #262626 | заливки, hover, подсвеченный пункт |
| `secondary-foreground`, `accent-foreground` | `0.205 0 0` · #171717 | `0.95 0 0` · #eeeeee | текст на заливках |
| `muted-foreground` | `0.52 0 0` · #696969 | `0.78 0 0` · #b7b7b7 | вторичный текст, placeholder (shadcn: 0.556 / 0.708) |
| `border` | `0.922 0 0` · #e5e5e5 | `1 0 0 / 10%` · #ffffff1a | декоративные разделители |
| `input` | `0.62 0 0` · #868686 | `1 0 0 / 38%` · #ffffff61 | граница полей и чекбоксов, дорожка Switch (shadcn: 0.922 / 15%) |
| `control-fill` | `transparent` | `1 0 0 / 4.5%` · #ffffff0b | заливка полей, чекбоксов, outline-кнопок (вместо `dark:bg-input/30`) |
| `ring` | `0.546 0.245 262.881` · #155dfc | `0.707 0.165 254.624` · #51a2ff | фокус, подсвеченный пункт (blue-600 / blue-400) |
| `link` | `0.488 0.243 264.376` · #1447e6 | `0.809 0.105 251.813` · #8ec5ff | ссылки, всегда с подчёркиванием (blue-700 / blue-300) |
| `selected`, `info-subtle` | `0.97 0.014 254.604` · #eff6ff | `0.227 0.055 267.9` · #111a36 | выделенная строка, фон info |
| `selected-foreground` | `0.488 0.243 264.376` · #1447e6 | `0.882 0.059 254.128` · #bedbff | текст выделения |
| `destructive` | `0.505 0.213 27.518` · #c10007 | `0.704 0.191 22.216` · #ff6467 | ошибки, сплошная опасная кнопка (red-700 / red-400) |
| `destructive-foreground` | `1 0 0` · #ffffff | `0.145 0 0` · #0a0a0a | текст на `destructive` |
| `destructive-subtle` | `0.971 0.013 17.38` · #fef2f2 | `0.213 0.055 26.0` · #2e0d0b | фон опасной кнопки или алерта |
| `destructive-subtle-foreground` | `0.505 0.213 27.518` · #c10007 | `0.808 0.114 19.571` · #ffa2a2 | текст на нём |
| `destructive-subtle-hover` | `0.934 0.029 23.3` · #fce2e0 | `0.252 0.066 25.1` · #3c1311 | hover опасной кнопки |
| `success` / `-foreground` | `0.527 0.154 150.069` · #008236 / #ffffff | `0.792 0.209 151.711` · #05df72 / #0a0a0a | сплошной бейдж «успех» |
| `success-subtle` / `-subtle-foreground` | `0.982 0.018 155.826` · #f0fdf4 / `0.448 0.119 151.328` · #016630 | `0.218 0.039 152.9` · #0a1f11 / `0.871 0.15 154.449` · #7bf1a8 | тонированный статус |
| `warning` / `-foreground` | `0.828 0.189 84.429` · #ffb900 / `0.279 0.077 45.635` · #461901 | как в светлой | сплошной бейдж «внимание» |
| `warning-subtle` / `-subtle-foreground` | `0.987 0.022 95.277` · #fffbeb / `0.473 0.137 46.201` · #973c00 | `0.225 0.046 45.6` · #2d1408 / `0.879 0.169 91.605` · #ffd230 | тонированный статус |
| `info` / `-foreground` | `0.546 0.245 262.881` · #155dfc / #ffffff | `0.707 0.165 254.624` · #51a2ff / #0a0a0a | сплошной бейдж «инфо» |
| `info-subtle-foreground` | `0.488 0.243 264.376` · #1447e6 | `0.809 0.105 251.813` · #8ec5ff | текст на `info-subtle` |
| `sidebar` | `0.985 0 0` · #fafafa | `0.12 0 0` · #060606 | боковая панель (тише контента) |
| `sidebar-foreground`, `sidebar-accent-foreground` | `0.145 0 0` · #0a0a0a | `0.95 0 0` · #eeeeee | текст панели, полоса активного пункта |
| `sidebar-primary` / `-foreground` | `0.205 0 0` / `0.985 0 0` | `0.922 0 0` / `0.205 0 0` | как `primary` |
| `sidebar-accent` | `0.95 0 0` · #eeeeee | `0.235 0 0` · #1e1e1e | hover пункта (активный пункт — полоса и вес, §4.3) |
| `sidebar-border`, `sidebar-ring` | = `border`, = `ring` | = `border`, = `ring` | |

Хроматические значения взяты из палитры Tailwind 4.3.3 (сверено с `tailwindcss/theme.css`). Тёмные статусные `*-subtle` — шаг 950, смешанный в OKLab с `background` (60 % шага, 40 % фона); `destructive-subtle-hover` — `destructive-subtle` с 8 % `destructive`. Сплошные `success`, `warning`, `info` — только для бейджей, всегда с текстом.

### 2.1 Метки, фазы, аватары

Фиксированный набор из 8 цветов. Admin выбирает цвет метки (`Etikett`) или фазы только из него; рядом всегда текст. Аватар с инициалами получает `tag-(1 + hash(id) mod 8)`. Чип: `rounded-full px-2 text-xs font-medium bg-tag-N-subtle text-tag-N-subtle-foreground`, без рамки. Светлая: фон — шаг 100, текст — шаг 800. Тёмная: фон — шаг 900 (у slate — 700), смешанный в OKLab с `background` 50/50; текст — шаг 300.

| Токен | Светлая: `-subtle` · `-subtle-foreground` | Тёмная: `-subtle` · `-subtle-foreground` | Название nb / en |
|---|---|---|---|
| `tag-1` (slate) | `0.968 0.007 247.896` #f1f5f9 · `0.279 0.041 260.031` #1d293d | `0.259 0.022 257.3` #1d242f · `0.869 0.022 252.894` #cad5e2 | Grå / Grey |
| `tag-2` (sky) | `0.951 0.026 236.824` #dff2fe · `0.443 0.11 240.79` #00598a | `0.268 0.045 240.9` #0f293a · `0.828 0.111 230.318` #74d4ff | Himmelblå / Sky |
| `tag-3` (cyan) | `0.956 0.045 203.388` #cefafe · `0.45 0.085 224.283` #005f78 | `0.272 0.035 227.4` #132a34 · `0.865 0.127 207.078` #53eafd | Cyan / Cyan |
| `tag-4` (teal) | `0.953 0.051 180.801` #cbfbf1 · `0.437 0.078 188.216` #005f5a | `0.266 0.032 188.4` #112b28 · `0.855 0.138 181.071` #46ecd5 | Blågrønn / Teal |
| `tag-5` (indigo) | `0.93 0.034 272.788` #e0e7ff · `0.398 0.195 277.366` #372aac | `0.252 0.072 278.7` #1b1d44 · `0.785 0.115 274.713` #a3b3ff | Indigo / Indigo |
| `tag-6` (purple) | `0.946 0.033 307.174` #f3e8ff · `0.438 0.218 303.724` #6e11b0 | `0.263 0.088 305.0` #2f1646 · `0.827 0.119 306.383` #dab2ff | Lilla / Purple |
| `tag-7` (fuchsia) | `0.952 0.037 318.852` #fae8ff · `0.452 0.211 324.591` #8a0194 | `0.273 0.085 325.6` #3b153d · `0.833 0.145 321.434` #f4a8ff | Fuksia / Fuchsia |
| `tag-8` (pink) | `0.948 0.028 342.258` #fce7f3 · `0.459 0.187 3.815` #a3004c | `0.276 0.076 2.4` #441425 · `0.823 0.12 346.018` #fda5d5 | Rosa / Pink |

## 3. Тёмная тема

Тёмная тема не получена инверсией светлой. Уровни задаются светлотой поверхностей: 0.12 (утопленный) → 0.145 (страница) → 0.205 (карточка) → 0.235 (оверлей). Соседние шаги отличаются всего на 1.02–1.10:1 (§4.4), поэтому слои разделяет граница `border` (белый 10 %), а оверлеи дополнительно получают тень (§9). Текст `0.95` вместо почти белого 0.985, вторичный `0.78` вместо 0.708: меньше ореола, а по APCA (только ориентир) основной текст около Lc −94…−97, вторичный −60…−63. Насыщенные цвета для текста берутся на шагах 300–400, фоны статусов — на тёмных тонах 950.

## 4. Контраст (WCAG 2, алгоритм §14, проверяется тестом)

### 4.1 Текст (цель 4.5)

| Пара (текст / фон) | Светлая | Тёмная |
|---|---|---|
| `foreground` / `background` · `card` · `popover` | 19.80 · 19.80 · 19.80 | 17.06 · 15.45 · 14.37 |
| `foreground` / `muted` · `selected` · `surface-sunken` | 18.16 · 18.19 · 18.16 | 13.04 · 14.78 · 17.46 |
| `foreground` / `control-fill` над `background` | 19.80 | 15.74 |
| `sidebar-foreground` / `sidebar` · `sidebar-accent` | 18.97 · 17.06 | 17.46 · 14.37 |
| `muted-foreground` / `background` · `card` · `popover` | 5.49 · 5.49 · 5.49 | 9.87 · 8.94 · 8.31 |
| `muted-foreground` / `muted` · `selected` · `surface-sunken` | 5.04 · 5.04 · 5.04 | 7.55 · 8.55 · 10.10 |
| `muted-foreground` / `sidebar` · `sidebar-accent` | 5.26 · 4.73 | 10.10 · 8.31 |
| `muted-foreground` (placeholder) / `control-fill` над `background` · `card` · `popover` | 5.49 · 5.49 · 5.49 | 9.11 · 8.03 · 7.35 |
| `primary-foreground` / `primary` (hover `primary/80` над `background`) | 17.18 (9.19) | 14.23 (9.14) |
| `secondary-foreground` / `secondary` | 16.44 | 13.04 |
| `link` / `background` · `card` · `popover` · `muted` · `selected` | 6.83 · 6.83 · 6.83 · 6.27 · 6.28 | 10.92 · 9.89 · 9.19 · 8.35 · 9.45 |
| `selected-foreground` / `selected` | 6.28 | 12.06 |
| `destructive` (текст ошибки) / `background` · `card` · `popover` · `muted` | 6.42 · 6.42 · 6.42 · 5.89 | 6.85 · 6.21 · 5.77 · 5.24 |
| `destructive-foreground` / `destructive` | 6.42 | 6.85 |
| `destructive-subtle-foreground` / `destructive-subtle` · `-hover` | 5.87 · 5.23 | 9.28 · 8.46 |
| `success-foreground` / `success` · `warning-foreground` / `warning` · `info-foreground` / `info` | 4.95 · 8.71 · 5.25 | 11.13 · 8.71 · 7.51 |
| `success`- · `warning`- · `info-subtle-foreground` / свой `*-subtle` | 6.81 · 6.84 · 6.28 | 12.32 · 11.94 · 9.45 |
| `*-subtle-foreground` (success, warning, destructive, info) / `background` | 7.13 · 7.09 · 6.42 · 6.83 | 14.13 · 13.68 · 10.32 · 10.92 |
| то же / `card` | 7.13 · 7.09 · 6.42 · 6.83 | 12.80 · 12.39 · 9.34 · 9.89 |
| `tag-1…8-subtle-foreground` / свой `tag-N-subtle` | 13.34 · 6.53 · 6.44 · 6.68 · 8.16 · 7.51 · 7.18 · 6.71 | 10.50 · 9.01 · 10.33 · 10.16 · 8.00 · 8.91 · 8.74 · 8.39 |

### 4.2 Границы, фокус, графика (цель 3)

| Пара (элемент / фон) | Светлая | Тёмная |
|---|---|---|
| `input` / `background` · `card` · `popover` · `muted` | 3.64 · 3.64 · 3.64 · 3.34 | 3.50 · 3.57 · 3.57 · 3.43 |
| `input` / `sidebar` · `surface-sunken` · `selected` | 3.49 · 3.34 · 3.35 | 3.48 · 3.48 · 3.52 |
| `input` / собственная заливка `control-fill` (поле на `background` · `card` · `popover`) | 3.64 · 3.64 · 3.64 | 3.23 · 3.20 · 3.15 |
| `ring` / `background` · `card` · `popover` · `muted` | 5.25 · 5.25 · 5.25 · 4.81 | 7.51 · 6.80 · 6.32 · 5.74 |
| `ring` / `selected` · `sidebar` · `sidebar-accent` · `surface-sunken` | 4.82 · 5.03 · 4.52 · 4.81 | 6.50 · 7.68 · 6.32 · 7.68 |
| `ring` / `destructive-subtle` · `success-subtle` · `warning-subtle` | 4.80 · 5.01 · 5.06 | 6.76 · 6.54 · 6.55 |
| `chart-1…5` / `card` | 5.25 · 5.36 · 3.60 · 5.89 · 4.54 | 6.80 · 9.61 · 7.54 · 6.29 · 6.49 |
| `chart-neutral` / `card` | 3.95 | 4.54 |

### 4.3 Индикаторы состояния (цель 3; заливки `muted`/`accent` состоянием не считаются)

| Состояние → признак / фон | Светлая | Тёмная |
|---|---|---|
| Toggle `aria-pressed`, чекбокс и радио отмечены, Switch включён, выбранный сегмент ScoreScale → `primary` / `background` · `card` · `popover` · `selected` | 17.93 · 17.93 · 17.93 · 16.47 | 15.72 · 14.23 · 13.23 · 13.61 |
| Активная вкладка (`variant="line"`) → полоса 2 px `foreground` / `background` | 19.80 | 17.06 |
| Активный пункт Sidebar (`aria-current="page"`) → полоса 2 px `sidebar-foreground` / `sidebar` | 18.97 | 17.46 |
| Подсвеченный пункт Menu, Select, Combobox, Command → контур `ring` (`item-highlight`) / `popover` · `accent` | 5.25 · 4.81 | 6.32 · 5.74 |
| Switch выключен → дорожка `input` / `background` · `card` | 3.64 · 3.64 | 3.50 · 3.57 |
| Точка статуса → `*-subtle-foreground` / `card` | ≥ 6.42 | ≥ 9.34 |

### 4.4 Справочно: запрещённые и декоративные пары (без цели)

| Пара | Светлая | Тёмная | Вывод |
|---|---|---|---|
| `ring` / `primary` | 3.42 | **2.09** | inset-контур на `primary` запрещён, только внешний (§10) |
| `link` / `foreground` (ссылка в тексте) | 2.90 | 1.56 | ссылка всегда подчёркнута |
| `warning` (сплошной) / `card` | **1.72** | 10.41 | точка статуса — не сплошным `warning` |
| `muted-foreground` / `destructive-subtle-hover` | **4.47** | 8.10 | на `*-subtle` — только парный `*-subtle-foreground` |
| `border` / `background` | 1.26 | 1.24 | декоративно |
| Слои: `surface-sunken`/`background` · `background`/`card` · `card`/`popover` | 1.09 · 1.00 · 1.00 | 1.02 · 1.10 · 1.08 | слои разделяет `border` |
| base-vega как есть, тёмная: `input` / заливка `bg-input/30` (на `background` · `card`) · Switch `bg-input/80` / `background` · `card` · Tabs `bg-input/30` / `muted` | — | **2.68 · 2.59 · 2.61 · 2.76 · 1.44** | модификаторы на `input` запрещены (§1) |
| base-vega как есть: Toggle `bg-muted` / `background` · Command `bg-muted` / `popover` · Sidebar `bg-sidebar-accent` / `sidebar` | **1.09 · 1.09 · 1.11** | **1.31 · 1.10 · 1.22** | заменено признаками §4.3 |

Что заменено в shadcn и почему (тот же алгоритм). `muted-foreground` 0.556 давал 4.35:1 на `muted`. `input` 0.922 давал 1.26:1, тёмный 15 % — 1.48:1. Кольцо `ring/50` давало 1.54:1 и 1.85:1, сплошное светлое `ring` 0.708 — 2.58:1. Тонированная destructive-кнопка: в светлой `/10` даёт 4.01:1 в покое и `/20` — 3.31:1 при наведении; в тёмной на `card` `/20` — 4.66:1, `/30` — 3.83:1. Green-600 (3.22:1) и amber-600 (3.20:1) текстом на белом не проходят, red-600 проходит впритык (4.77:1), поэтому цветной текст берётся на шагах 700–800.

## 5. CSS-каркас (`packages/ui/src/styles/globals.css`)

```css
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";   /* пакет shadcn — devDependency @crm/ui */
@source "../";                   /* packages/ui/src: автообнаружение не сканирует пакет воркспейса в node_modules */

/* Тёмная тема только на экране: печать всегда светлая. Без скрипта, без мигания. */
@custom-variant dark {
  @media screen { &:where([data-theme="dark"], [data-theme="dark"] *) { @slot; } }
  @media screen and (prefers-color-scheme: dark) { &:where([data-theme="system"], [data-theme="system"] *) { @slot; } }
}

:root { color-scheme: light; --radius: 0.5rem; --background: oklch(1 0 0); --control-fill: transparent;
  /* …все светлые цвета §2, метки §2.1, тени §9 */ }
@media screen { [data-theme="dark"] { color-scheme: dark; --background: oklch(0.145 0 0); --control-fill: oklch(1 0 0 / 4.5%); /* …все тёмные */ } }
@media screen and (prefers-color-scheme: dark) { [data-theme="system"] { color-scheme: dark; /* …копия тёмного блока */ } }
[data-theme-switching] * { transition: none !important; }

:root { --control-h: 2.25rem; --control-h-sm: 2rem; --row-h: 2.5rem; --cell-px: 0.75rem; --card-p: 1.5rem;
  --section-gap: 1.5rem; --control-h-public: 2.75rem; --duration-fast: 100ms; --duration-base: 150ms;
  --duration-moderate: 200ms; --duration-slow: 300ms; }
[data-density="compact"] { --control-h: 2rem; --control-h-sm: 1.75rem; --row-h: 2rem; --cell-px: 0.5rem; --card-p: 1rem; --section-gap: 1rem; }

@theme inline {
  /* стандартные сопоставления shadcn (--color-background: var(--background) и т. д.) — как генерирует init, плюс явно: */
  --color-destructive-foreground: var(--destructive-foreground);
  --color-surface-sunken: var(--surface-sunken);   --color-surface-overlay: var(--surface-overlay);
  --color-control-fill: var(--control-fill);       --color-link: var(--link);
  --color-selected: var(--selected);   --color-selected-foreground: var(--selected-foreground);
  --color-destructive-subtle: var(--destructive-subtle);   /* …-subtle-foreground, -subtle-hover */
  --color-success: var(--success);   /* …success/warning/info: -foreground, -subtle, -subtle-foreground */
  --color-tag-1-subtle: var(--tag-1-subtle);   --color-tag-1-subtle-foreground: var(--tag-1-subtle-foreground);   /* …tag-2…8 */
  --color-chart-neutral: var(--chart-neutral);
  /* staff/jury: next/font задаёт --font-inter; в public его нет, и работает системный стек (§6) */
  --font-sans: var(--font-inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --radius-sm: calc(var(--radius) * 0.6);  --radius-md: calc(var(--radius) * 0.8);  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) * 1.4);  --radius-2xl: calc(var(--radius) * 1.8);
  --ease-standard: cubic-bezier(0.2, 0, 0.38, 0.9);  --ease-enter: cubic-bezier(0, 0, 0.38, 0.9);  --ease-exit: cubic-bezier(0.2, 0, 1, 0.9);
  --shadow-raised: var(--elevation-raised);  --shadow-overlay: var(--elevation-overlay);
}

/* Фокус и подсветка (§10); проверено компиляцией tailwindcss 4.3.3 */
@utility focus-ring { &:focus-visible { outline: 2px solid var(--color-ring); outline-offset: 2px; } }
@utility focus-ring-inset { &:focus-visible { outline: 2px solid var(--color-ring); outline-offset: -2px; } }
@utility item-highlight { outline: 2px solid var(--color-ring); outline-offset: -2px; }

@layer base {
  * { @apply border-border outline-ring; }           /* shadcn: outline-ring/50 */
  :where(a, button, input, select, textarea, summary, [tabindex]):focus-visible {
    outline: 2px solid var(--color-ring); outline-offset: 2px; }   /* страховка для элементов без утилиты */
  body { @apply bg-background text-foreground font-sans antialiased; font-optical-sizing: auto; }
  /* у body нет min-h-dvh/h-screen: в iframe это фиксирует высоту. scrollbar-gutter — только в apps/staff */
  h1, h2, h3 { text-wrap: balance; }  p { text-wrap: pretty; }
  @media (prefers-reduced-motion: reduce) {
    html { scroll-behavior: auto; }
    ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
  }
}
```

`apps/staff` добавляет в свой CSS `html { scrollbar-gutter: stable; }`; каркас staff задаёт `min-h-dvh` своему контейнеру, а не `body`.

## 6. Типографика

**Staff и jury:** Inter (вариативный) через `next/font/google`: `subsets: ['latin']` (только preload), `axes: ['opsz']`, `display: 'swap'`, `variable: '--font-inter'` на `<html>`. Subset `latin` содержит æøå, NBSP и U+2212. В S1.1 проверить, что в сгенерированном CSS есть `@font-face` для latin-ext с `unicode-range` (саамские č đ ŋ š ŧ ž); если его нет, вернуть `'latin-ext'` в `subsets` и поправить design-system §13. **Public:** веб-шрифта нет, работает системный стек из `--font-sans` (0 байт, форма ближе к шрифту сайта-хоста, не мешает LCP). Отрицательный трекинг вручную не задаём. Начертание 700 и выше не используется. Моноширинный шрифт — системный `ui-monospace`.

| Роль | Класс Tailwind | Размер / интерлиньяж | Вес | Где |
|---|---|---|---|---|
| Мета, бейджи, метки, время | `text-xs` | 12 / 16 px | 400–500 | лента, таблицы, подписи |
| Текст staff, таблицы, контролы | `text-sm` | 14 / 20 px | 400 | основной в staff |
| Подписи полей, кнопки, заголовки колонок | `text-sm font-medium` | 14 / 20 px | 500 | staff |
| Заголовок карточки или секции | `text-base font-semibold` | 16 / 24 px | 600 | staff |
| Заголовок страницы (`h1`) | `text-xl font-semibold` | 20 / 28 px | 600 | staff |
| KPI | `text-2xl font-semibold tabular-nums` | 24 / 32 px | 600 | «I dag», отчёты |
| Текст и поля public, жюри на телефоне | `text-base` | 16 / 24 px | 400 (подписи 500) | всегда, без `md:text-sm` |
| `h2` / `h1` public | `text-lg` / `text-2xl font-semibold` | 18 / 28 · 24 / 32 px | 600 | формы |

Числа в таблицах, деньги, даты и счётчики — `tabular-nums`, оргномера и ID — `tabular-nums slashed-zero`. Длина строки прозы не больше `max-w-[70ch]`. В узких местах (заголовки колонок, канбан, бейджи) — `hyphens-auto` и `wrap-anywhere` при правильном `lang` контейнера.

## 7. Отступы, раскладка, плотность

Сетка 4 px, `--spacing: 0.25rem` не меняется. Плотность — атрибут `<html data-density>`, по умолчанию `comfortable`. Компоненты используют переменные: `h-(--control-h)`, `px-(--cell-px)` и т. п.

| Переменная | `comfortable` | `compact` | Public |
|---|---|---|---|
| `--control-h` (кнопка, поле) | 2.25rem (36 px) | 2rem (32 px) | `--control-h-public`: 2.75rem (44 px) |
| `--control-h-sm` (кнопка-иконка, маленькая кнопка) | 2rem (32 px) | 1.75rem (28 px) | 2.75rem |
| `--row-h` (строка таблицы) | 2.5rem (40 px) | 2rem (32 px) | — |
| `--cell-px` · `--card-p` · `--section-gap` | 0.75rem · 1.5rem · 1.5rem | 0.5rem · 1rem · 1rem | — · 1.5rem (ниже 640 px — 1rem) · 1.5rem |

Любая цель указателя не меньше 24×24 px, в public, у жюри и в режиме «Innsjekk» — не меньше 44×44 px. Чекбокс 16 px получает зону нажатия через `after:absolute after:-inset-x-3 after:-inset-y-2`, как в Vega. Поля страницы: 16 / 24 / 32 px на `sm` / `md` / `lg`. Размеры: боковая панель 16rem (свёрнутая 3rem), нижняя панель навигации (ниже 768 px) 3.5rem, панель инструментов списка и панель выделения по 3.5rem, peek и боковая панель письма 28–36rem, правая колонка карточки 20rem, публичная форма и формы настроек не шире 40rem. Брейкпоинты Tailwind стандартные (640 / 768 / 1024 / 1280 / 1536).

## 8. Скругления

`--radius: 0.5rem` (у shadcn 0.625rem). Производные: `sm` 4.8 px, `md` 6.4 px, `lg` 8 px, `xl` 11.2 px, `2xl` 14.4 px. Кнопки и поля Vega — `rounded-md`, карточки, диалоги и встроенная форма — `rounded-xl`. `rounded-full` только у аватаров, точек статуса и меток.

## 9. Возвышение, тени, слои

| Уровень | Где | Светлая | Тёмная |
|---|---|---|---|
| Утоплен | колонки канбана, «колодцы» | `surface-sunken`, без тени | `surface-sunken` |
| Страница | фон | `background` | `background` |
| Поднят | карточки, карточка канбана | `card` + `border` + `--elevation-raised: 0 1px 2px 0 rgb(0 0 0 / 0.05)` | `card` + `border`, `--elevation-raised: 0 0 #0000` |
| Оверлей | меню, popover, диалог, тост, peek | `popover` + `border` + `--elevation-overlay: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)` | `popover` + `border` + `0 10px 15px -3px rgb(0 0 0 / 0.5), 0 4px 6px -4px rgb(0 0 0 / 0.5)` |

Поверхность всегда идёт в паре со своим уровнем тени. Затемнение под модальными окнами: `bg-black/50` (у peek и панели письма затемнения нет). Слои `z-index`: закреплённые заголовок и первая колонка таблицы — 10, панель инструментов — 20, панель выделения и нижняя навигация — 30, peek — 40, оверлеи (порталы Base UI) — 50, тосты — 60.

## 10. Фокус

- Утилиты (§5): `focus-ring` — по умолчанию, контур 2 px `ring` со смещением +2 px; `focus-ring-inset` — внутри обрезающих контейнеров (ячейки, пункты меню, Sidebar), смещение −2 px; `item-highlight` — `data-highlighted:item-highlight` (Menu, Select, Combobox) и `data-[selected=true]:item-highlight` (Command).
- Строка `outline-hidden focus-visible:outline-2 …` из v1 **не рисует фокус**: в tailwindcss 4.3.3 `.outline-hidden` задаёт `--tw-outline-style: none`, а `focus-visible:outline-2` берёт стиль из этой переменной. Кроме того, `outline-hidden` в покое под `forced-colors` ставит прозрачный контур, который контрастная тема делает видимым, и покой не отличается от фокуса. Поэтому в покое контура нет вообще, а на `:focus-visible` он задан явно и в forced colors получает системный цвет.
- Запрещены (lint в `packages/ui` и `apps/*`): `outline-none`, `outline-hidden`, `focus:ring-*`, `focus-visible:ring-*`, `ring-ring/…`, `(bg|border|ring)-input/N`. Box-shadow-кольца для фокуса не используются.
- В Command и Combobox фокус остаётся в поле (`aria-activedescendant`), поэтому `:focus-visible` на пункте не срабатывает; подсвеченный пункт обозначает `item-highlight` (§4.3), фон `accent` — дополнительно.
- Inset-контур допустим только на `background`, `card`, `popover`, `muted`/`accent`/`secondary`, `selected`, `sidebar`, `sidebar-accent`, `surface-sunken` и `*-subtle` (ring ≥ 4.52:1, §4.2). На `primary` и `sidebar-primary` (нажатый Toggle, выбранный сегмент ScoreScale, отмеченный чекбокс) — только внешний `focus-ring`: ring к `primary` 2.09:1 в тёмной теме.
- Контраст с фоном страницы 5.25:1 и 7.51:1; 2 px по периметру отвечают и геометрии SC 2.4.13.
- Тест Playwright: после Tab на Button, пункте DropdownMenu, ссылке Sidebar и поле `getComputedStyle(el).outlineStyle === 'solid'` и `outlineWidth === '2px'`.

## 11. Движение

| Токен | Значение | Где |
|---|---|---|
| `--duration-fast` | 100 ms | hover, нажатие, цвет, скрытие tooltip |
| `--duration-base` | 150 ms | меню, popover, select |
| `--duration-moderate` | 200 ms | dialog, peek, toast, collapsible |
| `--duration-slow` | 300 ms | переходы маршрутов (View Transitions, P2), сброс карточки канбана |
| `ease-standard` · `ease-enter` · `ease-exit` | см. §5 | изменение · появление · исчезновение |

Исчезновение длится примерно 0.7 от появления. Утилиты: `duration-(--duration-base) ease-enter`. Все анимации только под `motion-safe:`. При `prefers-reduced-motion: reduce` перемещение и масштаб заменяются прозрачностью, View Transitions и плавная прокрутка выключены. Смена темы не анимируется.

## 12. Графики

| Токен | Светлая | Тёмная |
|---|---|---|
| `chart-1` | `0.546 0.245 262.881` · #155dfc (blue-600) | `0.707 0.165 254.624` · #51a2ff (blue-400) |
| `chart-2` | `0.511 0.096 186.391` · #00786f (teal-700) | `0.777 0.152 181.912` · #00d5be (teal-400) |
| `chart-3` | `0.646 0.222 41.116` · #f54900 (orange-600) | `0.75 0.183 55.934` · #ff8904 (orange-400) |
| `chart-4` | `0.541 0.281 293.009` · #7f22fe (violet-600) | `0.702 0.183 293.541` · #a684ff (violet-400) |
| `chart-5` | `0.592 0.249 0.584` · #e60076 (pink-600) | `0.718 0.202 349.761` · #fb64b6 (pink-400) |
| `chart-neutral` | `0.6 0 0` · #808080 | `0.6 0 0` · #808080 |

Зелёный, красный и жёлтый в категориальную палитру не входят: они заняты под статус. В одном графике не больше 4 серий, порядок цветов фиксирован, подписи прямые, сегменты разделены зазором 2 px цвета `card`. shadcn `Chart` задаёт тёмную тему селектором `.dark` (`THEMES`), поэтому в `ChartConfig` разрешён только `color: "var(--chart-N)"`, ключ `theme` запрещён. Шкалу Лайкерта определяет этап опросов (S2) с отдельным расчётом контраста. У каждого графика есть «Vis som tabell».

## 13. Иконки

lucide-react 1.x, штрих 2, значения по умолчанию через `LucideProvider`. Размеры: 16 px (`size-4`) в кнопках, полях и меню; 14 px (`size-3.5`) в бейджах и компактных таблицах; 20 px (`size-5`) в боковой и нижней панели; 32–40 px в пустых состояниях. Иконки декоративны (`aria-hidden` по умолчанию в lucide 1.x). Логотипов брендов в lucide 1.x нет: для LinkedIn и подобных берутся Simple Icons или официальные SVG.

## 14. Тест токенов

`packages/ui/src/styles/tokens.test.ts` (Vitest, без браузера) кладётся в тот же коммит, что и `globals.css`:
1. Разбирает `globals.css`: `--имя: oklch(…)` из светлого и двух тёмных блоков. Тёмные блоки совпадают; каждое имя из §2 и §2.1 есть в обеих темах.
2. Регистрация: для каждого имени есть `--color-<имя>` в `@theme inline`. Затем `compile()` из tailwindcss 4.3.3 собирает кандидатов `text-<имя>` для всех `*-foreground` и `bg-<имя>` для остальных; каждый класс должен появиться в выводе (ловит пропавший `destructive-foreground`: без сопоставления `text-destructive-foreground` не генерируется — проверено).
3. Контраст, ровно как в этой таблице: OKLCH → OKLab → линейный sRGB (матрицы Оттоссона) → обрезка каналов до [0, 1] → кодирование sRGB → **округление до 8 бит**; альфа накладывается на 8-битные гамма-значения указанной поверхности с округлением; линеаризация с порогом 0.04045; формула WCAG 2. Проверяются все строки §4.1–4.3: значение не ниже цели и отличается от таблицы не больше чем на 0.05. Без квантования расхождение доходит до 0.08 (`sidebar-foreground`/`sidebar` в тёмной: 17.54 против 17.46), поэтому квантование обязательно. Строки §4.4 справочные; их запреты обеспечивает lint (§10).
4. Сверяет hex-карту для писем и PDF (`packages/emails`, когда он появится) с OKLCH: допуск ±1 на канал.
