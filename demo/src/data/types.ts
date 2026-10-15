// Domain shapes of the demo; they mirror the product's modules (architecture §7) at a glance, not field for field.
export type Phase = "Idé" | "Oppstart" | "Vekst" | "Etablert";
export type RoleKey = "advisor" | "admin" | "jury";

export interface Staff {
  id: string;
  name: string;
  title: string;
  role: "Administrator" | "Rådgiver" | "Leser" | "Jurymedlem";
  guest?: boolean;
  hue: number;
}

export interface Nace {
  code: string;
  label: string;
}

export interface Org {
  id: string;
  name: string;
  orgnr: string;
  kommune: string;
  postnr: string;
  address: string;
  nace: Nace;
  phase: Phase;
  employees: number;
  revenueMnok: number;
  founded: number;
  tags: string[];
  ownerId: string;
  lastActivity: Date;
}

export interface Person {
  id: string;
  first: string;
  last: string;
  title: string;
  orgId: string | null;
  email: string;
  consentNews: boolean;
  consentTracking: boolean;
}

export type ActivityType =
  | "note"
  | "email"
  | "submission"
  | "phase"
  | "task"
  | "meeting"
  | "signature"
  | "registration"
  | "call"
  | "ai";

export interface Activity {
  id: string;
  type: ActivityType;
  at: Date;
  orgId?: string;
  personId?: string;
  actorId: string | "system";
  title: string;
  body?: string;
  meta?: string;
}

export interface Task {
  id: string;
  title: string;
  due: Date;
  done: boolean;
  orgId?: string;
  assigneeId: string;
  fromAi?: boolean;
}

export type Stage = "received" | "review" | "jury" | "recommended" | "declined";

export interface Criterion {
  id: string;
  label: string;
  weight: number;
}

export interface Application {
  id: string;
  caseNo: string;
  orgId: string;
  contactId: string;
  title: string;
  amount: number;
  stage: Stage;
  submittedAt: Date;
  summary: string;
  category: string;
  scores: Record<string, number[]>;
  conflictJurorId?: string;
}

export interface Registration {
  personId: string;
  status: "registered" | "waitlist" | "attended" | "cancelled";
  at: Date;
}

export interface EventItem {
  id: string;
  title: string;
  kind: "Frokostmøte" | "Kurs" | "Konferanse" | "Workshop";
  start: Date;
  end: Date;
  place: string;
  capacity: number;
  registrations: Registration[];
  evaluation?: { responses: number; dist: number[]; recommend: number; comments: string[] };
}

export interface Template {
  id: string;
  name: string;
  subject: string;
  body: string;
}

export interface Mailing {
  id: string;
  name: string;
  segment: string;
  sentAt: Date | null;
  recipients: number;
  delivered: number;
  opened: number;
  clicked: number;
  unsubscribed: number;
}

export interface BrregEntry {
  name: string;
  orgnr: string;
  form: string;
  address: string;
  postnr: string;
  kommune: string;
  nace: Nace;
  founded: number;
  employees: number;
  manager: string;
}

/** A calendar event from Outlook or Bookings that the CRM knows about (design-system §4.2 «Dagens møter»). */
export interface Meeting {
  id: string;
  title: string;
  start: Date;
  end: Date;
  orgId?: string;
  personIds: string[];
  ownerId: string;
  place: string;
  online: boolean;
  source: "Bookings" | "Outlook";
  logged?: boolean;
}

/** A form submission the automatic matching was unsure about (design-system §4.7 «Til vurdering»). */
export interface Submission {
  id: string;
  form: string;
  at: Date;
  name: string;
  email: string;
  orgName: string;
  candidateId: string;
  reason: string;
  status: "pending" | "linked" | "created" | "ignored";
}

export type NoticeKind = "assigned" | "mention" | "due" | "submission" | "jury" | "signature" | "bounce";

/** An entry in Varsler (design-system §4.10). */
export interface Notice {
  id: string;
  at: Date;
  kind: NoticeKind;
  actorId?: string;
  text: string;
  orgId?: string;
  appId?: string;
  read: boolean;
}

/** Something that needs fixing: a bounce, a stalled signature, a registry change (design-system §4.2, card 7). */
export interface Problem {
  id: string;
  kind: "bounce" | "signature" | "registry";
  title: string;
  detail: string;
  orgId?: string;
  resolved?: boolean;
}

export interface Db {
  staff: Staff[];
  orgs: Org[];
  persons: Person[];
  activities: Activity[];
  tasks: Task[];
  applications: Application[];
  criteria: Criterion[];
  events: EventItem[];
  templates: Template[];
  mailings: Mailing[];
  brreg: BrregEntry[];
  meetings: Meeting[];
  submissions: Submission[];
  notices: Notice[];
  problems: Problem[];
}
