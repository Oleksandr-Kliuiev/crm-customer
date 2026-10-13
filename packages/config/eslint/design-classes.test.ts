import { RuleTester } from "eslint";
import { describe, expect, it } from "vitest";
import { checkClass, designClassesRule, splitClass } from "./design-classes.js";

describe("splitClass", () => {
  it("separates variants from the utility, ignoring colons inside brackets", () => {
    expect(splitClass("dark:hover:bg-input/30")).toEqual({ variants: ["dark", "hover"], utility: "bg-input/30" });
    expect(splitClass("[&:hover]:outline-none")).toEqual({ variants: ["[&:hover]"], utility: "outline-none" });
    expect(splitClass("!outline-hidden")).toEqual({ variants: [], utility: "outline-hidden" });
  });
});

describe("checkClass", () => {
  it.each([
    ["outline-none", "outlineHidden"],
    ["focus-visible:outline-hidden", "outlineHidden"],
    ["focus:ring-2", "focusRing"],
    ["focus-visible:ring-3", "focusRing"],
    ["focus-visible:ring", "focusRing"],
    ["focus-visible:ring-offset-2", "focusRing"],
    ["focus-within:ring-2", "focusRing"],
    ["group-focus-visible:ring-2", "focusRing"],
    ["group-focus-visible/item:ring-2", "focusRing"],
    ["peer-focus:ring-2", "focusRing"],
    ["has-focus-visible:ring-2", "focusRing"],
    ["has-[[data-slot=input-group-control]:focus-visible]:ring-3", "focusRing"],
    ["[&:focus-within]:ring-1", "focusRing"],
    ["ring-ring/50", "translucentRing"],
    ["dark:bg-input/30", "inputOpacity"],
    ["dark:hover:bg-input/50", "inputOpacity"],
    ["dark:data-unchecked:bg-input/80", "inputOpacity"],
    ["border-input/50", "inputOpacity"],
    ["ring-input/[0.3]", "inputOpacity"],
  ])("rejects %s", (token, messageId) => {
    expect(checkClass(token)).toBe(messageId);
  });

  it.each([
    "focus-ring",
    "focus-ring-inset",
    "data-highlighted:item-highlight",
    "outline-ring",
    "outline-2",
    "border-input",
    "bg-control-fill",
    "data-unchecked:bg-input",
    "ring-1",
    "aria-invalid:border-destructive",
    "bg-primary/80",
    "group-focus/item:text-accent-foreground",
  ])("allows %s", (token) => {
    expect(checkClass(token)).toBeNull();
  });
});

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

new RuleTester({ languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } } }).run(
  "crm/design-classes",
  designClassesRule,
  {
    valid: [
      { code: 'const c = cn("focus-ring inline-flex", "bg-control-fill");' },
      { code: 'import "./outline-none.css";' },
      { code: "// outline-none in a comment is fine\nconst x = 1;" },
      { code: 'const el = <a className="focus-ring underline" />;' },
    ],
    invalid: [
      {
        code: 'const el = <button className="outline-none focus-visible:ring-3" />;',
        errors: [{ messageId: "outlineHidden" }, { messageId: "focusRing" }],
      },
      { code: "const c = `px-2 ${x} dark:bg-input/30`;", errors: [{ messageId: "inputOpacity" }] },
      { code: 'const v = cva("ring-ring/50");', errors: [{ messageId: "translucentRing" }] },
    ],
  },
);
