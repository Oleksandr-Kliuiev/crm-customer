import { THEME_STORAGE_KEY } from "./preference.ts";

/**
 * Inline script for <head>: applies the stored or system theme before first paint, so there is no flash
 * of the wrong theme. Render it as a plain parser-inserted `<script>` in <head> with the request's CSP nonce
 * (not next/script, which defers it until the bootstrap chunk runs). It always sets `.dark` or `.light`;
 * without JS the stylesheet follows `prefers-color-scheme` on its own. Storage may be unavailable (privacy
 * modes, partitioned iframes); then the system preference applies.
 */
export const THEME_BOOT_SCRIPT = `(function(){var p="system";try{var s=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(s==="light"||s==="dark")p=s;}catch(e){}var d=p==="dark"||(p==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.toggle("dark",d);r.classList.toggle("light",!d);r.style.colorScheme=d?"dark":"light";})();`;
