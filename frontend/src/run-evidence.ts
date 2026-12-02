import { frameLabel, type Lesson, type Run } from "./lesson.ts";
import type { AuctionRun } from "./auction.ts";
import type { ModelRun } from "./models/record.ts";

export function runRecords(run: Run) {
  if ("records" in run) return (run as ModelRun).records;
  return run.frames.map(frame => {
    const original = (frame as AuctionRun["frames"][number]).record;
    return { seq: frame.tick, event_type: original?.event_type ?? "round", period: frame.tick,
      summary: frame.events.map(event => event.text).join(" ") || "开局状态",
      actors: [...new Set(frame.events.flatMap(event => [event.actorId, event.counterpartyId])
        .filter((id): id is string => id !== undefined))], data: original,
      ...(original ? {} : { actions: frame.events }) };
  });
}

export function seedEvidence(run: Run, sequence: number) {
  const event = runRecords(run)[sequence];
  const frame = run.frames[sequence];
  if (!event || !frame) throw new Error("Unavailable evidence");
  return { runId: run.id, event, before: run.frames[sequence - 1]?.metrics ?? null, after: frame.metrics };
}

export function pairedReadings(lesson: Lesson, baseline: Run, policy: Run) {
  const project = lesson.policy.project ?? ((run: Run) => run.frames.map(frame => ({
    ...frame, sourceTick: frame.tick, timeLabel: frameLabel(lesson.tickUnit, frame.tick),
  })));
  const left = project(baseline), right = project(policy);
  const metric = lesson.metrics[0].id;
  const baseByTime = new Map(left.map(point => [point.tick, point]));
  const policyByTime = new Map(right.map(point => [point.tick, point]));
  const times = [...new Set([...baseByTime.keys(), ...policyByTime.keys()])].sort((a, b) => a - b);
  const rows = times.map(time => {
    const base = baseByTime.get(time), branch = policyByTime.get(time);
    return { time, timeLabel: (base ?? branch)!.timeLabel, baselineTick: base?.sourceTick ?? null, policyTick: branch?.sourceTick ?? null,
      baselineValue: base?.metrics[metric] ?? null, policyValue: branch?.metrics[metric] ?? null };
  });
  const firstDifference = rows.find(row => row.baselineValue !== null && row.policyValue !== null &&
    Math.abs(row.policyValue - row.baselineValue) >= 1e-10);
  return { left, right, rows, firstDifference };
}
