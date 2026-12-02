import { legalChoice, nextStageReady, startLesson, type Lesson, type Session, type Trend } from "./lesson.ts";

const progressPrefix = "ecosimedu:progressive:progress:v1:";
const explanationPrefix = "ecosimedu:progressive:explanation:v1:";

export type CourseRef = { caseId: string; market?: "no-overlap" };

export function courseRef(query: URLSearchParams): CourseRef | undefined {
  const caseId = query.get("lesson");
  if (!caseId || caseId === "demo") return undefined;
  return { caseId, market: caseId === "double_auction" && query.get("market") === "no-overlap" ? "no-overlap" : undefined };
}

export function courseLink(course: CourseRef, extra?: Record<string, string>): string {
  const query = new URLSearchParams({ lesson: course.caseId, ...extra });
  if (course.market) query.set("market", course.market);
  return `?${query}`;
}

const courseKey = (course: CourseRef) => `${course.caseId}${course.market ? `|${course.market}` : ""}`;
const trend = (value: unknown): value is Trend => value === "up" || value === "down" || value === "same";
const index = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

function readItem<T>(storage: Storage, key: string): T | undefined {
  try {
    return JSON.parse(storage.getItem(key) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
}

export function validChoices(lesson: Lesson, value: unknown, complete = true): value is string[] {
  return Array.isArray(value) && (complete ? value.length === lesson.decisions.length : value.length <= lesson.decisions.length) &&
    value.every((choice, i) => typeof choice === "string" && legalChoice(lesson.decisions[i], choice));
}

function validPolicy(lesson: Lesson, value: unknown): value is number {
  return Number.isInteger(value) && typeof value === "number" && value >= lesson.policy.min && value <= lesson.policy.max &&
    (value - lesson.policy.min) % (lesson.policy.step ?? 1) === 0;
}

type SavedProgress = Omit<Session, "run" | "comparison" | "playing"> & {
  course: CourseRef;
  tutorial?: true;
  updatedAt: number;
  runId?: string;
  comparisonId?: string;
};

export const stageNames = ["进入案例", "追踪个体决策", "从个体看总体", "换个规则再试一次"];

function validProgress(record: SavedProgress | undefined): record is SavedProgress {
  return !!record && typeof record.course?.caseId === "string" && index(record.updatedAt) &&
    index(record.stage) && record.stage >= 1 && record.stage <= 4 &&
    index(record.cursor) && index(record.revealed) && record.cursor <= record.revealed &&
    Array.isArray(record.choices) && record.choices.length > 0;
}

export function latestProgress(storage: Storage, courseExists: (caseId: string) => boolean) {
  return Object.keys(storage).filter(key => key.startsWith(progressPrefix)).map(key => readItem<SavedProgress>(storage, key))
    .filter(record => validProgress(record) && courseExists(record.course.caseId) &&
      (record.course.market === undefined || record.course.caseId === "double_auction" && record.course.market === "no-overlap"))
    .sort((a, b) => b!.updatedAt - a!.updatedAt)[0];
}

export function saveProgress(storage: Storage, course: CourseRef, session: Session, tutorial = false) {
  if (!session.choices.length) return;
  const { run, comparison, playing: _playing, ...state } = session;
  const record: SavedProgress = { ...state, course, updatedAt: Date.now(), runId: run?.id, comparisonId: comparison?.run.id,
    ...(tutorial && course.caseId === "double_auction" && !course.market ? { tutorial: true as const } : {}) };
  storage.setItem(progressPrefix + courseKey(course), JSON.stringify(record));
}

export function courseProgress(storage: Storage, course: CourseRef) {
  const record = readItem<SavedProgress>(storage, progressPrefix + courseKey(course));
  return validProgress(record) && record.course.caseId === course.caseId && record.course.market === course.market ? record : undefined;
}

export function resumeProgress(storage: Storage, course: CourseRef, lesson: Lesson): Session | undefined {
  const record = courseProgress(storage, course);
  if (!record || !validChoices(lesson, record.choices, record.stage > 1)) return undefined;
  const initial = startLesson(lesson);
  if (record.stage === 1) return { ...initial, choices: record.choices };

  try {
    const run = lesson.run({ seed: lesson.seed, choices: record.choices, policy: initial.policy });
    const frame = run.frames[record.cursor];
    if (run.id !== record.runId || !frame || !run.frames[record.revealed]) return undefined;
    const selected = frame.actors.find(actor => actor.id === record.selected)?.id;
    const focusedMetric = lesson.metrics.find(metric => metric.id === record.focusedMetric)?.id;
    const sourceOrigin = record.stage === 3 && index(record.sourceOrigin) &&
      record.sourceOrigin > record.cursor && record.sourceOrigin <= record.revealed ? record.sourceOrigin : undefined;
    const replay: Session = { ...initial, stage: record.stage, run, choices: record.choices, selected, focusedMetric,
      cursor: record.cursor, revealed: record.revealed, ...(sourceOrigin === undefined ? {} : { sourceOrigin }) };
    if (record.stage !== 4) return replay;
    if (!nextStageReady(lesson, { ...replay, stage: 3 }) || !validPolicy(lesson, record.policy)) return undefined;
    const prediction = record.policy !== initial.policy && trend(record.prediction) ? record.prediction : undefined;
    if (!record.comparisonId) return { ...replay, policy: record.policy, prediction };
    if (!prediction) return undefined;
    const branch = lesson.run({ seed: run.seed, choices: record.choices, policy: record.policy });
    if (branch.id !== record.comparisonId) return undefined;
    return { ...replay, policy: record.policy, prediction, comparison: { run: branch, policy: record.policy, prediction } };
  } catch {
    return undefined;
  }
}

export type Explanation = {
  transferQuestion?: string;
  baselineEvent: number;
  comparisonEvent: number;
  rule: string;
  calculation: string;
  comparison: string;
  hypothesis: string;
};

export type SavedExplanation = Explanation & {
  savedAt: string;
  choices: readonly string[];
  prediction: Trend;
  baselineId: string;
  comparisonId: string;
  policy?: number;
};

export type StudentNote = SavedExplanation & { id: string; course: CourseRef };

export type ExplanationDraft = Omit<Explanation, "transferQuestion" | "baselineEvent" | "comparisonEvent"> & {
  baselineEvent?: number;
  comparisonEvent?: number;
};

export function explanationDraftKey(course: CourseRef, lesson: Lesson, session: Session) {
  return "ecosimedu:progressive:explanation-draft:v1:" + JSON.stringify([
    courseKey(course), lesson.contentVersion, lesson.transferPrompt, session.run?.id, session.comparison?.run.id,
    session.choices, session.comparison?.policy, session.comparison?.prediction,
  ]);
}

export function readDraft(storage: Storage, key: string, baselineLength: number, comparisonLength: number) {
  const draft = readItem<ExplanationDraft>(storage, key);
  if (!draft || ![draft.rule, draft.calculation, draft.comparison, draft.hypothesis].every(
    text => typeof text === "string" && text.length <= 1000)) return undefined;
  if (draft.baselineEvent !== undefined && (!index(draft.baselineEvent) || draft.baselineEvent >= baselineLength) ||
      draft.comparisonEvent !== undefined && (!index(draft.comparisonEvent) || draft.comparisonEvent >= comparisonLength)) return undefined;
  return draft;
}

export const trendLabel = { up: "增加", same: "不变", down: "减少" };

export function readNote(storage: Storage, id: string): StudentNote | undefined {
  const value = readItem<SavedExplanation>(storage, explanationPrefix + id);
  if (!value || typeof value.baselineId !== "string" || typeof value.comparisonId !== "string" ||
    typeof value.savedAt !== "string" || !Number.isFinite(Date.parse(value.savedAt)) ||
    !trend(value.prediction) || !index(value.baselineEvent) || !index(value.comparisonEvent) ||
    !Array.isArray(value.choices) || !value.choices.every(choice => typeof choice === "string") ||
    ![value.rule, value.calculation, value.comparison, value.hypothesis].every(text => typeof text === "string")) return undefined;
  const model = value.baselineId.split("/")[0];
  const caseId = model === "double-auction" ? "double_auction" : model === "svb" ? "svb_run" : model;
  const market = caseId === "double_auction" && value.baselineId.split("/")[3] === "boundary" ? "no-overlap" : undefined;
  return { ...value, transferQuestion: typeof value.transferQuestion === "string" ? value.transferQuestion : undefined,
    id, course: { caseId, market } };
}

export function allNotes(storage: Storage, baselineId?: string, comparisonId?: string): StudentNote[] {
  return Object.keys(storage).filter(key => key.startsWith(explanationPrefix)).flatMap(key => {
    const note = readNote(storage, key.slice(explanationPrefix.length));
    return note && (!baselineId || note.baselineId === baselineId && note.comparisonId === comparisonId) ? [note] : [];
  }).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function saveNote(storage: Storage, note: SavedExplanation): string {
  const last = allNotes(storage, note.baselineId, note.comparisonId).find(previous =>
    previous.prediction === note.prediction && previous.policy === note.policy &&
    previous.transferQuestion === note.transferQuestion && previous.choices.length === note.choices.length &&
    previous.choices.every((choice, index) => choice === note.choices[index]));
  if (last && last.baselineEvent === note.baselineEvent && last.comparisonEvent === note.comparisonEvent &&
      last.rule === note.rule && last.calculation === note.calculation &&
      last.comparison === note.comparison && last.hypothesis === note.hypothesis) return last.id;
  const suffix = crypto.getRandomValues(new Uint32Array(3)).join("-");
  const id = `${note.baselineId}|${note.savedAt}|${suffix}`;
  storage.setItem(explanationPrefix + id, JSON.stringify(note));
  return id;
}

export function notesLink(id?: string) {
  return `?${new URLSearchParams(id ? { view: "notes", note: id } : { view: "notes" })}`;
}

export function sourceLink(note: StudentNote, side: "baseline" | "comparison") {
  return courseLink(note.course, { source: note.id, side });
}

export function sourceRun(lesson: Lesson, note: StudentNote, side: "baseline" | "comparison") {
  if (!validChoices(lesson, note.choices)) return undefined;
  const policy = side === "baseline" ? lesson.policy.baseline : note.policy ?? lesson.policy.max;
  if (!validPolicy(lesson, policy) || side === "comparison" && policy === lesson.policy.baseline) return undefined;
  try {
    const run = lesson.run({ seed: lesson.seed, choices: note.choices, policy });
    const tick = side === "baseline" ? note.baselineEvent : note.comparisonEvent;
    if (run.id === (side === "baseline" ? note.baselineId : note.comparisonId) && run.frames[tick]) return { run, tick };
  } catch {
    return undefined;
  }
}
