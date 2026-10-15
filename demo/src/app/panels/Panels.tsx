// Panels driven by `state.sheet`: non-modal ones (peek, application, e-mail, signing) sit on the content panel's
// right edge; the modal creation sheet covers the app.
import { useStore } from "../../lib/store";
import { AppPanel } from "../views/apps/AppPanel";
import { OrgPeek } from "../views/orgs/OrgPeek";
import { EmailPanel } from "./EmailPanel";
import { NewOrgSheet } from "./NewOrg";
import { SignPanel } from "./SignPanel";

export function Panels() {
  const sheet = useStore((s) => s.sheet);
  return (
    <>
      <OrgPeek id={sheet?.kind === "org" ? sheet.id : null} />
      <AppPanel id={sheet?.kind === "app" ? sheet.id : null} />
      <EmailPanel orgId={sheet?.kind === "email" ? sheet.orgId : null} personId={sheet?.kind === "email" ? sheet.personId : undefined} />
      <SignPanel orgId={sheet?.kind === "sign" ? sheet.orgId : null} />
    </>
  );
}

export function ModalSheets() {
  const sheet = useStore((s) => s.sheet);
  return <NewOrgSheet open={sheet?.kind === "neworg"} />;
}
