// AI suggestions: live through the Artifact `sample` capability when the viewer allows it, otherwise a prepared
// answer streamed in the same way, so the demo never stalls in a meeting. Suggestions are never applied without a click.
interface SampleFn {
  (input: string, options?: { onText?: (u: { text: string; delta: string }) => void; signal?: AbortSignal; modelTier?: "quick" | "default" }): Promise<{ text: string }>;
  json: <T>(input: string, options?: { modelTier?: "quick" | "default"; signal?: AbortSignal }) => Promise<T>;
}

declare global {
  interface Window {
    claude?: { use: (name: "sample") => Promise<SampleFn | null> };
  }
}

let samplePromise: Promise<SampleFn | null> | null = null;

function getSample(): Promise<SampleFn | null> {
  if (!samplePromise) samplePromise = window.claude?.use ? window.claude.use("sample").catch(() => null) : Promise.resolve(null);
  return samplePromise;
}

export type AiSource = "live" | "prepared";

/** Streams `prepared` word by word: the same rhythm as a live answer. */
async function streamPrepared(text: string, onText: (t: string) => void, signal?: AbortSignal): Promise<void> {
  const words = text.split(/(\s+)/);
  let out = "";
  for (const w of words) {
    if (signal?.aborted) return;
    out += w;
    onText(out);
    await new Promise((r) => setTimeout(r, w.trim() ? 28 : 0));
  }
}

export async function streamText(prompt: string, prepared: string, onText: (t: string) => void, signal?: AbortSignal, allowLive = true): Promise<AiSource> {
  // A live call needs the viewer's own click (it asks for consent); the guided tour always uses the prepared answer.
  const sample = allowLive ? await getSample() : null;
  if (sample) {
    try {
      await sample(prompt, { onText: ({ text }) => onText(text), signal, modelTier: "quick" });
      return "live";
    } catch (e) {
      if ((e as { code?: string }).code === "cancelled") return "live";
    }
  }
  await new Promise((r) => setTimeout(r, 650));
  await streamPrepared(prepared, onText, signal);
  return "prepared";
}

export interface TaskSuggestion {
  title: string;
  dueInDays: number | null;
}

export async function notesToTasks(note: string, prepared: TaskSuggestion[]): Promise<{ tasks: TaskSuggestion[]; source: AiSource }> {
  const sample = await getSample();
  if (sample) {
    try {
      const prompt =
        "Du er en assistent i et norsk CRM for næringsrådgivere. Gjør om møtenotatet under til 2–5 konkrete oppgaver på norsk bokmål. " +
        'Svar kun med en JSON-liste av objekter {"title": string (maks 60 tegn, start med et verb), "dueInDays": heltall eller null}. ' +
        "Notat:\n\n" +
        note.slice(0, 3000);
      const out = await sample.json<TaskSuggestion[]>(prompt, { modelTier: "quick" });
      const tasks = Array.isArray(out)
        ? out
            .filter((t) => t && typeof t.title === "string")
            .slice(0, 5)
            .map((t) => ({ title: String(t.title).slice(0, 80), dueInDays: typeof t.dueInDays === "number" ? Math.max(0, Math.round(t.dueInDays)) : null }))
        : [];
      if (tasks.length) return { tasks, source: "live" };
    } catch {
      // fall through to the prepared answer
    }
  }
  await new Promise((r) => setTimeout(r, 900));
  return { tasks: prepared, source: "prepared" };
}
