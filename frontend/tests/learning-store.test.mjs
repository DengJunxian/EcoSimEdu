import assert from "node:assert/strict";
import { test } from "node:test";
import { auctionLesson } from "../src/auction.ts";
import { schellingLesson } from "../src/models/schelling-lesson.ts";
import { startLesson, transition } from "../src/lesson.ts";
import { allNotes, courseProgress, explanationDraftKey, latestProgress, readDraft, resumeProgress, saveProgress, sourceLink, sourceRun } from "../src/learning-store.ts";

const storage = () => ({
  getItem(key) { return this[key] ?? null; },
  setItem(key, value) { this[key] = value; },
});
const auction = {caseId: "double_auction"};
const boundary = { ...auction, market: "no-overlap" };
const beforeTrade = [
  { type: "choose", option: "96" }, { type: "choose", option: "no" },
  { type: "next-stage" }, { type: "select", actorId: "B01" },
  { type: "step" }, { type: "next-stage" },
];
const step = { type: "step" };
const perform = (lesson, from, commands) => commands.reduce((state, command) => transition(lesson, state, command), from);

test("the auction tutorial remembers its mode without changing the saved decisions or the separate boundary course", () => {
  const store = storage();
  const lesson = auctionLesson(false);
  const session = perform(lesson, startLesson(lesson), beforeTrade);
  saveProgress(store, auction, session, true);
  assert.equal(courseProgress(store, auction).tutorial, true);
  assert.equal(courseProgress(store, boundary), undefined);
  saveProgress(store, boundary, session, true);
  assert.equal(courseProgress(store, boundary).tutorial, undefined);
  saveProgress(store, auction, session);
  assert.equal(courseProgress(store, auction).tutorial, undefined);
  assert.deepEqual(resumeProgress(store, auction, lesson).choices, session.choices);
});

test("saved checkpoints retain legal choices, actor, cursor and reveal limit without storing or starting the run", () => {
  const disk = storage();
  const lesson = auctionLesson(false);
  for (const count of [1, 4, 6]) {
    const learning = perform(lesson, startLesson(lesson), beforeTrade.slice(0, count));
    saveProgress(disk, auction, learning);
    assert.deepEqual(resumeProgress(disk, auction, lesson), learning.run
      ? { ...learning, selected: learning.selected, focusedMetric: learning.focusedMetric } : learning);
  }
  const learning = perform(lesson, startLesson(lesson), [...beforeTrade, step, step, step, step, { type: "play" }, { type: "back" }]);
  assert.equal(learning.cursor, 3);
  assert.equal(learning.revealed, 4);
  saveProgress(disk, auction, { ...learning, playing: true });
  const tomorrow = resumeProgress(disk, auction, lesson);
  assert.deepEqual(tomorrow, learning);
  assert.equal(transition(lesson, tomorrow, { type: "locate", tick: 5, metricId: "price" }), tomorrow);
  assert.ok(Object.values(disk).every(value => typeof value !== "string" || !value.includes('"frames"')));
  assert.equal(resumeProgress(disk, boundary, auctionLesson(true)), undefined);
  assert.equal(latestProgress(disk, id => id === auction.caseId).stage, 3);
});

test("a completed comparison survives reopening and stale run IDs fail safely", () => {
  const disk = storage();
  const lesson = auctionLesson(false);
  const learning = perform(lesson, startLesson(lesson), [...beforeTrade, step, step, step, step, step,
    { type: "next-stage" }, { type: "policy", value: 6 }, { type: "predict", value: "down" }, { type: "compare" }]);
  saveProgress(disk, auction, learning);
  assert.equal(learning.stage, 4);
  assert.deepEqual(resumeProgress(disk, auction, lesson), learning);
  const key = Object.keys(disk).find(key => key.endsWith(auction.caseId));
  const saved = JSON.parse(disk[key]);
  disk[key] = JSON.stringify({ ...saved, comparisonId: "stale" });
  assert.equal(resumeProgress(disk, auction, lesson), undefined);
  disk[key] = JSON.stringify({ ...saved, choices: [109, "no"] });
  assert.equal(resumeProgress(disk, auction, lesson), undefined);
});

test("reopening an auction quote preserves the originating trade within the revealed prefix", () => {
  const disk = storage();
  const lesson = auctionLesson(false);
  const quoted = perform(lesson, startLesson(lesson), [...beforeTrade, { type: "go-to-close" },
    { type: "locate", tick: 4, metricId: "price" },
    { type: "locate", tick: 3, metricId: "price", rememberOrigin: true }]);
  saveProgress(disk, auction, quoted);
  assert.equal(quoted.cursor, 3);
  assert.equal(quoted.sourceOrigin, 4);
  assert.deepEqual(resumeProgress(disk, auction, lesson), quoted);
  assert.equal(transition(lesson, quoted, step).sourceOrigin, undefined);
  const key = Object.keys(disk).find(key => key.endsWith(auction.caseId));
  disk[key] = JSON.stringify({ ...JSON.parse(disk[key]), sourceOrigin: quoted.revealed + 1 });
  assert.equal(resumeProgress(disk, auction, lesson).sourceOrigin, undefined);
});

test("existing v1 explanations open both original Schelling source events without a rewrite", () => {
  const disk = storage();
  const lesson = schellingLesson;
  const choices = ["move", "prediction-0"];
  const left = lesson.run({ seed: lesson.seed, choices, policy: lesson.policy.baseline });
  const right = lesson.run({ seed: lesson.seed, choices, policy: lesson.policy.max });
  const savedAt = "2026-11-19T12:00:00.000Z";
  const key = `ecosimedu:progressive:explanation:v1:${left.id}|higher|${savedAt}|original-identifier`;
  const old = JSON.stringify({ baselineEvent: 1, comparisonEvent: 2, rule: "threshold", calculation: "adjacency",
    comparison: "same-seed", hypothesis: "limits", choices, savedAt, baselineId: left.id, comparisonId: right.id, prediction: "up" });
  disk.setItem(key, old);
  disk.setItem("civitas/schelling_segregation/lesson-v2", "old learner record");
  const [note] = allNotes(disk);
  assert.equal(note.course.caseId, "schelling_segregation");
  assert.equal(sourceRun(lesson, note, "baseline").run.id, left.id);
  assert.equal(sourceRun(lesson, note, "comparison").tick, 2);
  assert.match(sourceLink(note, "comparison"), /lesson=schelling_segregation/);
  assert.equal(disk.getItem(key), old);
  assert.equal(disk.getItem("civitas/schelling_segregation/lesson-v2"), "old learner record");
  assert.equal(sourceRun(lesson, { ...note, comparisonEvent: 10000 }, "comparison"), undefined);
});

test("drafts isolate decisions, policies, and predictions and cannot become formal notes", () => {
  const disk = storage(), lesson = auctionLesson(false);
  const session = perform(lesson, startLesson(lesson), [...beforeTrade, step, step, step, step, step,
    { type: "next-stage" }, { type: "policy", value: 6 }, { type: "predict", value: "down" }, { type: "compare" }]);
  const key = explanationDraftKey(auction, lesson, session);
  const draft = { rule: "未写完", calculation: "", comparison: "", hypothesis: "", baselineEvent: 0 };
  disk.setItem(key, JSON.stringify(draft));
  assert.deepEqual(readDraft(disk, key, 8, 7), draft);
  assert.deepEqual(allNotes(disk), []);
  for (const different of [{ ...session, choices: ["96", "yes"] },
    { ...session, comparison: { ...session.comparison, policy: 4 } },
    { ...session, comparison: { ...session.comparison, prediction: "up" } }]) {
    assert.equal(readDraft(disk, explanationDraftKey(auction, lesson, different), 8, 7), undefined);
  }
  assert.notEqual(explanationDraftKey(boundary, lesson, session), key);
  assert.notEqual(explanationDraftKey(auction, { ...lesson, contentVersion: "next" }, session), key);
  for (const invalid of [{ ...draft, comparisonEvent: 7 }, { ...draft, rule: 1 }, "unreadable"]) {
    disk.setItem(key, JSON.stringify(invalid));
    assert.equal(readDraft(disk, key, 8, 7), undefined);
  }
});
