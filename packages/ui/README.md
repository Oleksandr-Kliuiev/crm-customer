# @crm/ui

Общие компоненты shadcn/ui на примитивах Base UI, токены темы, `RootDocument`/`AppShell`, переключатели темы и языка,
общие строки. Правила — [docs/design/design-system.md](../../docs/design/design-system.md) §5, значения токенов —
[docs/design/tokens.md](../../docs/design/tokens.md).

## Основа shadcn/ui

- `components.json`: стиль `base-vega` (Base UI, Vega), base color `neutral`, иконки `lucide`, CSS-переменные,
  `tailwind.css` → `src/styles/globals.css`. `cn` — из пакета `cn` 0.4.0 (генерируемый код импортирует его напрямую).
- `shadcn init` (CLI 4.21.4) не работает в пакете без фреймворка («could not detect a supported framework»), поэтому
  `components.json` записан вручную (`preset resolve` ниже подтверждает base `b`, стиль `vega`); компоненты добавлены
  `shadcn add`. Алиасы `@crm/ui/*` разрешаются через `paths` в `tsconfig.json` (только для CLI; код пакета
  использует относительные импорты).
- `pnpm exec shadcn preset resolve` (2026-10-13, после замены токенов):

  | Поле | Значение |
  |---|---|
  | code · version | `b1Z5aAfqq` · `b` |
  | style · baseColor · theme | `vega` · `neutral` · `neutral` |
  | chartColor · iconLibrary | `blue` · `lucide` |
  | font · fontHeading · radius · menuAccent · menuColor | `inter`\* · `inherit`\* · `default`\* · `subtle`\* · `default`\* |

  \* значения пресета по умолчанию: у shadcn/create нет таких опций (`--radius: 0.5rem` в их число не входит).

## Добавление компонента

Из `apps/staff` или `apps/public` (их `components.json` указывает `ui` на `@crm/ui/components/ui`) или из
`packages/ui`: `pnpm exec shadcn add <компонент>`. Файл ложится в `src/components/ui/` и экспортируется шаблоном
`@crm/ui/components/ui/<компонент>`. Каждое добавление сопровождается правками design-system §5.3 (фокус
`focus-ring`, состояния признаком ≥ 3:1, `control-fill` вместо `bg-input/N`, высоты через `--control-h`, анимации
под `motion-safe:`); запрещённые классы ловит правило ESLint `crm/design-classes` (tokens §10).

Сейчас в пакете `Button` (плюс вариант `destructive-solid`), `DropdownMenu`, `Badge` (оттенки `*-subtle`, всегда с
текстом) и `Table` (с `TableRegion`: фокусируемая прокручиваемая область с `aria-labelledby`, design-system §8);
свой паттерн — `PageHeader` (`@crm/ui/page-header`, design-system §4.1). `Badge` и `Table` написаны вручную по образцу shadcn
(base-vega) сразу с правками §5.3.

## Тема, язык, форматы

- `RootDocument` рисует `<html lang data-theme data-density>` с сервера; скрипта в `<head>`, `.dark` и localStorage нет
  (design-system §11). `@crm/ui/theme-preference` — разбор значения по белому списку и `themeViewport()` для
  `color-scheme`/`theme-color`; `@crm/ui/theme` — `ThemeToggle` (`persistence="cookie"` в staff, `"query"` в public).
- `@crm/ui/preferences` — имена cookie (`crm_locale`, `crm_theme`, `crm_density`) и запись из браузера.
- `@crm/ui/locales` — языки UI (`nb`, `en`) и локали next-intl (`nb`, `en-GB`); `@crm/ui/negotiate` — выбор по
  Accept-Language; `@crm/ui/formats` — `TIME_ZONE` и единственные разрешённые именованные форматы.
- `@crm/ui/catalog-parity` — проверка каталогов для тестов (ключи, пустые значения, аргументы ICU).

## Тесты

- `src/styles/tokens.test.ts` — tokens §14: блоки тем, регистрация в `@theme inline` (через `compile()` Tailwind),
  контраст §4.1–4.3 по алгоритму §14 (допуск 0.05), hex-карта (±1). Данные из документа —
  `src/styles/tokens-spec/expected.ts`, расчёт цвета — `tokens-spec/color.ts`.
- `src/theme/preference.test.ts`, `src/i18n/` (`messages.test.ts` — паритет, `formats.test.ts` — «13/10/2026» в en-GB,
  `negotiate.test.ts`).
