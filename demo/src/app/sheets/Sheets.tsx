// All side sheets of the demo, driven by `state.sheet`.
import { useStore } from "../../lib/store";
import { AppDetailSheet } from "./AppDetail";
import { EmailSheet } from "./Email";
import { NewOrgSheet } from "./NewOrg";
import { SignSheet } from "./Sign";

export function Sheets() {
  const sheet = useStore((s) => s.sheet);
  return (
    <>
      <NewOrgSheet open={sheet?.kind === "neworg"} />
      <EmailSheet open={sheet?.kind === "email"} orgId={sheet?.kind === "email" ? sheet.orgId : undefined} personId={sheet?.kind === "email" ? sheet.personId : undefined} />
      <SignSheet open={sheet?.kind === "sign"} orgId={sheet?.kind === "sign" ? sheet.orgId : undefined} />
      <AppDetailSheet open={sheet?.kind === "app"} id={sheet?.kind === "app" ? sheet.id : undefined} />
    </>
  );
}
