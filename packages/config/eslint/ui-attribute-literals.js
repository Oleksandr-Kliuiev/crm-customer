/**
 * ESLint rule `crm/ui-attribute-literals`: user-facing JSX attributes take their text from the message catalogs
 * (design-system §5.3 #7, §10.2). `react/jsx-no-literals` checks child text but runs with `ignoreProps` so class
 * names and ids stay allowed; this rule covers the attributes that a person reads or hears.
 * Whitespace-only values are allowed.
 */

export const USER_FACING_ATTRIBUTES = new Set([
  "aria-label",
  "aria-description",
  "aria-roledescription",
  "aria-valuetext",
  "aria-placeholder",
  "title",
  "alt",
  "placeholder",
  "label",
]);

/**
 * @param {{ type: string } | null | undefined} value
 * @returns {boolean} true for a string literal, or a template literal with literal text, that is not whitespace-only
 */
function isTextLiteral(value) {
  if (!value) return false;
  const node = /** @type {import("estree").Node} */ (value);
  if (node.type === "Literal") return typeof node.value === "string" && node.value.trim() !== "";
  if (node.type === "TemplateLiteral") {
    return node.quasis.some((quasi) => (quasi.value.cooked ?? quasi.value.raw).trim() !== "");
  }
  return false;
}

/**
 * The parts of a JSXAttribute this rule reads (JSX nodes are not part of the estree types).
 * @typedef {{
 *   name: { type: string, name: string },
 *   value: { type: "JSXExpressionContainer", expression: { type: string } } | { type: "Literal" | "JSXElement" } | null
 * }} JsxAttribute
 */

/** @type {import("eslint").Rule.RuleModule} */
export const uiAttributeLiteralsRule = {
  meta: {
    type: "problem",
    docs: { description: "Forbid literal text in user-facing JSX attributes (design-system §10.2)." },
    schema: [],
    messages: {
      literal: "`{{name}}` is user-facing text; take it from the message catalog (design-system §10.2).",
    },
  },
  create(context) {
    return {
      /** @param {import("estree").Node} node */
      JSXAttribute(node) {
        const { name, value } = /** @type {JsxAttribute} */ (/** @type {unknown} */ (node));
        if (name.type !== "JSXIdentifier" || !USER_FACING_ATTRIBUTES.has(name.name)) return;
        const text = value?.type === "JSXExpressionContainer" ? value.expression : value;
        if (isTextLiteral(text)) context.report({ node, messageId: "literal", data: { name: name.name } });
      },
    };
  },
};
