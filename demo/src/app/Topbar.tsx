// Top bar: search (⌘K), live simulation, role switch, theme and language — what a presenter needs during a demo.
import { motion } from "motion/react";
import { ArrowLeft, Menu, Moon, Plus, Search, Sun } from "lucide-react";
import type { RoleKey } from "../data/types";
import { useT } from "../i18n/strings";
import { applyTheme, openSheet, setLang, setLive, setPalette, setRole, showConcept, useStore } from "../lib/store";
import { Button, IconButton, Kbd } from "../components/ui";

export function Topbar({ onMenu, embedded = false }: { onMenu: () => void; embedded?: boolean }) {
  const t = useT();
  const live = useStore((s) => s.live);
  const role = useStore((s) => s.role);
  const theme = useStore((s) => s.theme);
  const lang = useStore((s) => s.lang);
  const isDark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <header className={`${embedded ? "" : "sticky top-0"} z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur-md sm:px-4`}>
      <IconButton label="Meny" className={embedded ? "hidden" : "lg:hidden"} onClick={onMenu}>
        <Menu size={18} />
      </IconButton>
      <button
        type="button"
        onClick={() => setPalette(true)}
        aria-label={t("top.search")}
        className="flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-secondary/60 text-left text-sm text-muted-foreground transition-colors hover:bg-secondary sm:w-auto sm:min-w-0 sm:flex-1 sm:justify-start sm:px-3 sm:max-w-sm md:min-w-[220px]"
      >
        <Search size={16} className="shrink-0" />
        <span className="hidden min-w-0 flex-1 truncate sm:block">{t("top.search")}</span>
        <span className="hidden items-center gap-0.5 sm:flex">
          <Kbd>{mac ? "⌘" : "Ctrl"}</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>
      {role !== "jury" && (
        <Button variant="primary" size="sm" className="hidden sm:inline-flex" icon={<Plus size={15} />} onClick={() => openSheet({ kind: "neworg" })}>
          {t("top.new")}
        </Button>
      )}
      <div className="flex-1" />
      <button
        type="button"
        onClick={() => setLive(!live)}
        title={t("top.liveHint")}
        aria-pressed={live}
        className="hidden h-8 items-center gap-1.5 rounded-full border border-border px-2.5 text-[13px] font-medium md:inline-flex"
      >
        <span className="relative inline-flex size-2">
          {live && <motion.span className="absolute inset-0 rounded-full bg-success" animate={{ scale: [1, 2.2], opacity: [0.6, 0] }} transition={{ duration: 1.6, repeat: Infinity }} />}
          <span className={`relative inline-flex size-2 rounded-full ${live ? "bg-success" : "bg-muted-foreground"}`} />
        </span>
        {live ? t("top.live") : t("top.paused")}
      </button>
      <label className="hidden items-center gap-1.5 text-[13px] text-muted-foreground md:flex">
        <span className="hidden xl:inline">{t("top.role")}</span>
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as RoleKey)}
          data-tour="role-select"
          className="h-8 rounded-lg border border-input bg-transparent px-2 text-[13px] font-medium text-foreground"
        >
          <option value="advisor">{t("role.advisor")}</option>
          <option value="admin">{t("role.admin")}</option>
          <option value="jury">{t("role.jury")}</option>
        </select>
      </label>
      <IconButton
        label={isDark ? t("theme.light") : t("theme.dark")}
        onClick={(e) => applyTheme(isDark ? "light" : "dark", { x: e.clientX, y: e.clientY })}
      >
        <motion.span key={isDark ? "moon" : "sun"} initial={{ rotate: -60, scale: 0.6, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 400, damping: 20 }}>
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </motion.span>
      </IconButton>
      <button
        type="button"
        onClick={() => setLang(lang === "nb" ? "en" : "nb")}
        className="inline-flex h-8 items-center rounded-lg px-2 text-[13px] font-semibold text-muted-foreground hover:bg-accent hover:text-foreground"
        aria-label={lang === "nb" ? "Switch to English" : "Bytt til norsk"}
      >
        {lang === "nb" ? "EN" : "NB"}
      </button>
      {!embedded && (
        <Button variant="ghost" size="sm" icon={<ArrowLeft size={15} />} onClick={() => showConcept()} aria-label={t("top.back")}>
          <span className="hidden xl:inline">{t("top.back")}</span>
        </Button>
      )}
    </header>
  );
}
