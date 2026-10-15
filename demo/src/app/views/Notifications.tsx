// Varsler (design-system §4.10): news, not a to-do list — assignments, mentions, jury deliveries, signatures, bounces.
// Unread entries carry a dot; opening one marks it read.
import { AtSign, CheckCheck, FileInput, Gavel, MailX, Signature, UserRoundCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, Button } from "../../components/ui";
import type { NoticeKind } from "../../data/types";
import { useL } from "../../i18n/l";
import { dayDiff, fmtTime, fmtWhen } from "../../lib/format";
import { go, openSheet, useStore } from "../../lib/store";
import { markAllNoticesRead, markNoticeRead } from "../../lib/work";
import { PageHeader } from "../chrome";

const ICON: Record<NoticeKind, ReactNode> = {
  assigned: <UserRoundCheck size={15} />,
  mention: <AtSign size={15} />,
  due: <CheckCheck size={15} />,
  submission: <FileInput size={15} />,
  jury: <Gavel size={15} />,
  signature: <Signature size={15} />,
  bounce: <MailX size={15} />,
};

export function Notifications() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const notices = useStore((s) => s.db.notices);
  const staff = useStore((s) => s.db.staff);
  const unread = notices.filter((n) => !n.read).length;
  const groups: [string, typeof notices][] = [
    [l("I dag", "Today"), notices.filter((n) => dayDiff(n.at) === 0)],
    [l("Tidligere", "Earlier"), notices.filter((n) => dayDiff(n.at) < 0)],
  ];
  return (
    <div className="mx-auto max-w-3xl pb-6">
      <PageHeader
        title={l("Varsler", "Notifications")}
        meta={unread > 0 && <span className="text-sm text-muted-foreground tnum">{l(`${unread} uleste`, `${unread} unread`)}</span>}
        actions={
          <Button size="sm" variant="ghost" icon={<CheckCheck size={15} />} disabled={!unread} onClick={markAllNoticesRead}>
            {l("Merk alle som lest", "Mark all as read")}
          </Button>
        }
      />
      <div className="flex flex-col gap-4 px-5 lg:px-8">
        {groups
          .filter(([, list]) => list.length)
          .map(([label, list]) => (
            <section key={label}>
              <h2 className="mb-2 text-xs font-medium text-muted-foreground">{label}</h2>
              <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                {list.map((n) => {
                  const actor = staff.find((s) => s.id === n.actorId);
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          markNoticeRead(n.id);
                          if (n.appId) {
                            go({ page: "apps" });
                            requestAnimationFrame(() => openSheet({ kind: "app", id: n.appId! }));
                          } else if (n.orgId) go({ page: "org", id: n.orgId });
                        }}
                        data-tour={n.id === notices[0]?.id ? "notice-0" : undefined}
                        className="focus-ring-inset flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/40"
                      >
                        <span className="relative mt-0.5">
                          {actor ? <Avatar name={actor.name} id={actor.id} size={28} guest={actor.guest} /> : <span className="inline-flex size-7 items-center justify-center rounded-full bg-secondary text-muted-foreground">{ICON[n.kind]}</span>}
                          {actor && <span className="absolute -right-1 -bottom-1 inline-flex size-4 items-center justify-center rounded-full bg-card text-muted-foreground ring-1 ring-border [&>svg]:size-2.5">{ICON[n.kind]}</span>}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block text-sm ${n.read ? "text-muted-foreground" : "font-medium"}`}>{n.text}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">{dayDiff(n.at) === 0 ? fmtTime(n.at, lang) : fmtWhen(n.at, lang)}</span>
                        </span>
                        {!n.read && <span className="mt-2 size-2 shrink-0 rounded-full bg-info" aria-label={l("Ulest", "Unread")} />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        <p className="text-xs text-muted-foreground">{l("Du får en samlet oppsummering på e-post kl. 07.30. Velg hva du vil varsles om under Innstillinger.", "You get a digest by email at 07:30. Choose what to be notified about in Settings.")}</p>
      </div>
    </div>
  );
}
