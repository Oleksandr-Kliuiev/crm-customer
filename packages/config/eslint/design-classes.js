/**
 * ESLint rule `crm/design-classes`: Tailwind classes forbidden by docs/design/tokens.md §10 in UI code.
 * - `outline-none`, `outline-hidden`: they hide or break the focus outline (use `focus-ring` / `focus-ring-inset`).
 * - `ring-*` under any focus variant (`focus`, `focus-visible`, `focus-within`, `group-focus-visible/x`, `peer-focus`,
 *   `has-focus-visible`, `has-[…:focus-visible]`, …): box-shadow rings are not used for focus.
 * - `ring-ring/N`: the translucent ring fails 3:1.
 * - opacity modifiers on `input` (`bg-input/30`, `border-input/50`, `ring-input/80`, …): contrast drops below 3:1;
 *   fields use `bg-control-fill`.
 * Every string literal and template chunk is checked token by token, so `cn(…)`, `cva(…)` and `className` all count.
 */

const INPUT_WITH_OPACITY = /^(?:bg|border(?:-[xytrblse])?|ring|outline|divide|text|fill|stroke|shadow)-input\/\S/;

/**
 * Splits `dark:hover:bg-input/30` into variants and the utility, ignoring `:` inside brackets or parentheses.
 * @param {string} token
 * @returns {{ variants: string[], utility: string }}
 */
export function splitClass(token) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const char of token) {
    if (char === "[" || char === "(") depth += 1;
    if (char === "]" || char === ")") depth -= 1;
    if (char === ":" && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  const utility = current.replace(/^!|!$/g, "");
  return { variants: parts, utility };
}

/**
 * @param {string} token one class, possibly with variants
 * @returns {"outlineHidden" | "focusRing" | "translucentRing" | "inputOpacity" | null} message id, or null if allowed
 */
export function checkClass(token) {
  const { variants, utility } = splitClass(token);
  if (utility === "outline-none" || utility === "outline-hidden") return "outlineHidden";
  if (/^ring(?:-|$)/.test(utility) && variants.some((variant) => variant.includes("focus"))) return "focusRing";
  if (/^ring-ring\//.test(utility)) return "translucentRing";
  if (INPUT_WITH_OPACITY.test(utility)) return "inputOpacity";
  return null;
}

/** @type {import("eslint").Rule.RuleModule} */
export const designClassesRule = {
  meta: {
    type: "problem",
    docs: { description: "Forbid Tailwind classes that break focus visibility or contrast (tokens.md §10)." },
    schema: [],
    messages: {
      outlineHidden: "`{{token}}` hides the focus outline; use `focus-ring` or `focus-ring-inset` (tokens.md §10).",
      focusRing: "`{{token}}`: focus is a 2px outline via `focus-ring`, not a box-shadow ring (tokens.md §10).",
      translucentRing: "`{{token}}`: a translucent ring fails 3:1; use `focus-ring` (tokens.md §10).",
      inputOpacity: "`{{token}}`: no opacity modifiers on `input`; fields use `bg-control-fill` (tokens.md §1, §10).",
    },
  },
  create(context) {
    /**
     * @param {import("estree").Node} node
     * @param {string} text
     */
    function check(node, text) {
      for (const token of text.split(/\s+/)) {
        if (token === "") continue;
        const messageId = checkClass(token);
        if (messageId) context.report({ node, messageId, data: { token } });
      }
    }
    return {
      Literal(node) {
        if (typeof node.value !== "string") return;
        const parent = node.parent;
        if (parent.type === "ImportDeclaration" || parent.type.startsWith("Export")) return;
        check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value.cooked ?? node.value.raw);
      },
    };
  },
};
