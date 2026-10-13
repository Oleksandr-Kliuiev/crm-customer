import { RuleTester } from "eslint";
import { describe, it } from "vitest";
import { uiAttributeLiteralsRule } from "./ui-attribute-literals.js";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

new RuleTester({ languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } } }).run(
  "crm/ui-attribute-literals",
  uiAttributeLiteralsRule,
  {
    valid: [
      { code: 'const el = <button aria-label={t("close")} className="focus-ring" id="x" />;' },
      { code: 'const el = <img alt="" src="/logo.svg" />;' },
      { code: "const el = <input placeholder={`${t(\"a\")}`} />;" },
      { code: 'const el = <div data-label="internal" role="note" />;' },
    ],
    invalid: [
      { code: 'const el = <button aria-label="Lukk" />;', errors: [{ messageId: "literal" }] },
      { code: 'const el = <button title="Lukk dialog" />;', errors: [{ messageId: "literal" }] },
      { code: 'const el = <img alt="Logo" />;', errors: [{ messageId: "literal" }] },
      { code: 'const el = <input placeholder={"Søk"} />;', errors: [{ messageId: "literal" }] },
      { code: "const el = <X label={`Navn ${n}`} />;", errors: [{ messageId: "literal" }] },
      { code: 'const el = <div aria-description="Mer" aria-valuetext="3 av 5" />;', errors: 2 },
    ],
  },
);
