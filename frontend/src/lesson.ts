export type Stage = 1 | 2 | 3 | 4;
export type Trend = "down" | "same" | "up";

type PriorSignal = { metricId: string; tick: number; value: number };

export type Actor = {
  id: string;
  name: string;
  marker: string;
  state: string;
  constraint: string;
  signal: string;
  reason: string;
  nextDecision?: string;
  priorSignal?: PriorSignal;
};

export type Metric = {
  id: string;
  label: string;
  unit: string;
  color: string;
};

export function differenceUnit(metric: Metric): string {
  return metric.unit === "%" ? "个百分点" : metric.unit;
}

export type LessonEvent = {
  id: string;
  actorId?: string;
  counterpartyId?: string;
  focusMetrics?: readonly string[];
  sourceEvents?: readonly { tick: number; label: string }[];
  participants?: readonly string[];
  text: string;
  kind?: "request" | "payment" | "support" | "sale" | "revaluation" | "trade" | "quote" | "cancel" | "reject";
  deltas: Readonly<Partial<Record<string, number>>>;
  priorSignal?: PriorSignal;
  observed?: readonly { actorId: string; tick: number; eventId: string }[];
};

export type Frame = {
  tick: number;
  actors: readonly Actor[];
  metrics: Readonly<Record<string, number | null>>;
  events: readonly LessonEvent[];
  turningPoint?: string;
  equations?: readonly string[];
  board?: { size: number; cells: readonly (string | null)[]; marked: readonly number[] };
};

export type Run = {
  id: string;
  seed: number;
  frames: readonly Frame[];
};

export type ComparisonFrame = Frame & { sourceTick: number | null; timeLabel: string };

type Choice = { id: string; label: string; response: string };
type Decision = { prompt: string } & ({ options: readonly Choice[] } |
  { amount: { label: string; min: number; max: number; suggested: number; unit: string } });

export function legalChoice(decision: Decision, value: string): boolean {
  if ("options" in decision) return decision.options.some(option => option.id === value);
  const amount = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(amount) &&
    amount >= decision.amount.min && amount <= decision.amount.max;
}

export type Lesson = {
  title: string;
  role: { title: string; perspective: string; facts: readonly { label: string; value: string }[];
    timeline: readonly { label: string; highlighted?: boolean }[] };
  populationTitle: string;
  source: { kind: "illustrative" | "documented_case"; note: string; identity?: string; background?: string;
    references?: readonly { title: string; url: string; supports?: string }[] };
  decisions: readonly Decision[];
  metrics: readonly [Metric, ...Metric[]];
  states: Readonly<Record<string, { label: string; color: string }>>;
  bridge?: { minTick: number; metrics: readonly string[]; rule: string;
    chartMetric?: string; prompt?: string; closeLabel?: string; comparisonAxis?: string; };
  tickUnit?: "event";
  priceMetric?: string;
  rangeLookup?: boolean;
  originalId?: string;
  contentVersion?: string;
  observationPrompt?: string;
  transferPrompt?: string;
  explanationPrompt?: string;
  policy: { label: string; min: number; max: number; baseline: number; unit: string;
    step?: number; describe?: string; labels?: Readonly<Record<number, string>>; measure?: "final"; project?: (run: Run) => readonly ComparisonFrame[]; };
  seed: number;
  run: (input: { seed: number; choices: readonly string[]; policy: number }) => Run;
};

export type CaseReading = {
  identity_label: string;
  background: string;
  questions: { transfer: { prompt: string } };
  sources: readonly { title: string; url: string; supports: string }[];
};

export function caseReading(definition: CaseReading, note: string): Pick<Lesson, "source" | "transferPrompt"> {
  return {
    source: { kind: "documented_case", identity: definition.identity_label, background: definition.background,
      note, references: definition.sources },
    transferPrompt: definition.questions.transfer.prompt,
  };
}

type Comparison = { run: Run; policy: number; prediction: Trend };

export type Session = {
  stage: Stage;
  choices: readonly string[];
  run?: Run;
  selected?: string;
  focusedMetric?: string;
  cursor: number;
  revealed: number;
  sourceOrigin?: number;
  playing: boolean;
  policy: number;
  prediction?: Trend;
  comparison?: Comparison;
};

export type Command =
  | { type: "choose"; option: string }
  | { type: "next-stage" }
  | { type: "select"; actorId: string }
  | { type: "play" | "pause" | "step" | "back" | "reset" | "go-to-close" | "go-to-turn" }
  | { type: "locate"; tick: number; metricId: string; actorId?: string; rememberOrigin?: true }
  | { type: "policy"; value: number }
  | { type: "predict"; value: Trend }
  | { type: "compare" | "new-comparison" };

export function startLesson(lesson: Lesson): Session {
  return { stage: 1, choices: [], cursor: 0, revealed: 0, playing: false,
    policy: lesson.policy.baseline };
}

export function nextLessonStep(lesson: Lesson, session: Session) {
  if (session.stage === 1) return session.choices.length === lesson.decisions.length ? "advance" : "answer";
  if (session.stage === 2) {
    if (!session.selected) return "select-actor";
    return session.revealed > 0 ? "advance" : "first-step";
  }
  if (!session.run) return "unavailable";
  if (session.stage === 4) {
    if (session.comparison) return "finished";
    if (session.policy === lesson.policy.baseline) return "change-policy";
    return session.prediction ? "compare" : "predict";
  }
  const turningTick = session.run.frames.find(frame => frame.turningPoint)?.tick ?? 0;
  const needed = Math.max(lesson.bridge?.minTick ?? 2, turningTick + 1);
  if (session.revealed >= Math.min(needed, session.run.frames.length - 1)) return "advance";
  return session.run.frames[session.cursor]?.turningPoint ? "after-turn" : "watch";
}

export function nextStageReady(lesson: Lesson, session: Session): boolean {
  return nextLessonStep(lesson, session) === "advance";
}

export function chartMetric(lesson: Lesson): Metric {
  return lesson.metrics.find(metric => metric.id === lesson.bridge?.chartMetric) ?? lesson.metrics[0];
}

export function frameLabel(unit: Lesson["tickUnit"], tick: number): string {
  return unit === "event" ? `事件 ${tick}` : `第 ${tick} 轮`;
}

export function matchesMetric(event: LessonEvent, metricId: string): boolean {
  return (event.deltas[metricId] ?? 0) !== 0 || !!event.focusMetrics?.includes(metricId);
}

export function relatedActors(frame: Frame, metricId?: string): string[] {
  return [...new Set(frame.events.flatMap(event =>
    metricId === undefined || matchesMetric(event, metricId)
      ? [...(event.participants ?? []), event.actorId, event.counterpartyId].filter((id): id is string => !!id) : []))];
}

export function actorEvents(frame: Frame, actorId: string): LessonEvent[] {
  return frame.events.filter(event => event.actorId === actorId || event.counterpartyId === actorId ||
    event.participants?.includes(actorId));
}

export function transition(lesson: Lesson, session: Session, command: Command): Session {
  const { stage, run, cursor } = session;
  const { sourceOrigin: _sourceOrigin, ...afterSourceReview } = session;
  const replay = !!run && (stage === 2 || stage === 3);
  switch (command.type) {
    case "choose": {
      const decision = lesson.decisions[session.choices.length];
      if (stage !== 1 || !decision || !legalChoice(decision, command.option)) return session;
      return { ...session, choices: [...session.choices, command.option] };
    }
    case "next-stage":
      if (!nextStageReady(lesson, session)) return session;
      if (stage === 1) return { ...session, stage: 2,
        run: lesson.run({ seed: lesson.seed, choices: session.choices, policy: lesson.policy.baseline }) };
      if (stage === 2) return { ...session, stage: 3, cursor: 0, revealed: 0, playing: false };
      return { ...afterSourceReview, stage: 4, playing: false };
    case "select":
      if (!replay || !run.frames[cursor].actors.some(actor => actor.id === command.actorId)) return session;
      return { ...session, selected: command.actorId };
    case "play":
      return replay && cursor < run.frames.length - 1 ? { ...session, playing: true } : session;
    case "pause":
      return session.playing ? { ...session, playing: false } : session;
    case "step": {
      if (!replay || cursor >= run.frames.length - 1) return session;
      const next = run.frames[cursor + 1];
      const metric = stage === 3 && next.turningPoint ? chartMetric(lesson).id : undefined;
      return { ...afterSourceReview, cursor: next.tick, revealed: Math.max(next.tick, session.revealed),
        focusedMetric: metric ?? session.focusedMetric,
        selected: metric ? relatedActors(next, metric)[0] ?? session.selected : session.selected,
        playing: session.playing && next.tick < run.frames.length - 1 && !metric };
    }
    case "back":
      return replay ? { ...afterSourceReview, cursor: Math.max(0, cursor - 1), playing: false } : session;
    case "reset":
      return replay ? { ...afterSourceReview, cursor: 0, playing: false } : session;
    case "go-to-turn": {
      const next = run?.frames.find(frame => frame.tick > cursor && frame.turningPoint);
      if (stage !== 3 || !next) return session;
      const metric = chartMetric(lesson).id;
      return { ...afterSourceReview, cursor: next.tick, revealed: Math.max(next.tick, session.revealed),
        playing: false, focusedMetric: metric, selected: relatedActors(next, metric)[0] ?? session.selected };
    }
    case "go-to-close":
      return stage === 3 && run && lesson.bridge?.closeLabel ?
        { ...afterSourceReview, cursor: run.frames.length - 1, revealed: run.frames.length - 1,
          playing: false } : session;
    case "locate": {
      if (stage !== 3 || !run || !Number.isInteger(command.tick) || command.tick > session.revealed ||
          !run.frames[command.tick] || !lesson.metrics.some(metric => metric.id === command.metricId)) return session;
      const frame = run.frames[command.tick];
      const contributors = relatedActors(frame, command.metricId);
      const selected = command.actorId && relatedActors(frame).includes(command.actorId)
        ? command.actorId : contributors[0];
      const located = { ...afterSourceReview, cursor: command.tick, playing: false, selected, focusedMetric: command.metricId };
      return command.rememberOrigin && command.tick < cursor ? { ...located, sourceOrigin: cursor } : located;
    }
    case "policy": {
      if (stage !== 4 || session.comparison || !Number.isInteger(command.value) ||
          command.value < lesson.policy.min || command.value > lesson.policy.max ||
          (command.value - lesson.policy.min) % (lesson.policy.step ?? 1) !== 0 || command.value === session.policy) return session;
      return { ...session, policy: command.value, prediction: undefined };
    }
    case "predict":
      return stage === 4 && !session.comparison && session.policy !== lesson.policy.baseline
        ? { ...session, prediction: command.value } : session;
    case "compare":
      if (!run || !session.prediction || nextLessonStep(lesson, session) !== "compare") return session;
      return { ...session, comparison: { policy: session.policy, prediction: session.prediction,
        run: lesson.run({ seed: run.seed, choices: session.choices, policy: session.policy }) } };
    case "new-comparison":
      return stage === 4 ? { ...session, comparison: undefined, prediction: undefined } : session;
  }
}

export function peak(run: Run, metricId: string): number | null {
  const observed = run.frames.map(frame => frame.metrics[metricId]).filter((value): value is number => typeof value === "number");
  return observed.length ? Math.max(...observed) : null;
}

export function outcome(lesson: Lesson, run: Run): number | null {
  const id = lesson.metrics[0].id;
  return lesson.policy.measure === "final" ? run.frames.at(-1)?.metrics[id] ?? null : peak(run, id);
}

export function outcomeLabel(lesson: Lesson): string {
  return `${lesson.policy.measure === "final" ? "期末" : "峰值"}${lesson.metrics[0].label}`;
}

export const displayNumber = (value: number | null | undefined) =>
  typeof value === "number" ? Number(value.toFixed(4)) : "未定义";
