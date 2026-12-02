import assert from "node:assert/strict";
import { test } from "node:test";
import { transition, startLesson } from "../src/lesson.ts";
import { lessons } from "./remaining_parity.mjs";
import { verifyLesson } from "./lesson-contract.mjs";
import { observedPrediction } from "../src/models/course-lesson.ts";

for (const lesson of lessons) {
  test(`${lesson.id} replays deterministic evidence and compares at matched decision periods`, () => {
    const choice = lesson.decisions[0].options[0].id;
    const input = { seed: lesson.seed, choices: [choice, "prediction-0"], policy: lesson.policy.baseline };
    verifyLesson(lesson, input.choices, lesson.policy.max);
    assert.throws(() => lesson.run({ ...input, seed: lesson.seed + 1 }));
    assert.throws(() => lesson.run({ ...input, choices: ["unavailable", "prediction-0"] }));
    const run = lesson.run(input);
    for (const frame of run.frames) {
      for (const event of frame.events) {
        for (const source of event.sourceEvents ?? []) {
          assert.ok(run.records[source.tick] && source.tick < frame.tick);
        }
      }
    }
  });
}

test("range and metric lookup cannot disclose future evidence", () => {
  const lesson = lessons.find(entry => entry.id === "schelling_segregation");
  let session = startLesson(lesson);
  for (const command of [{ type: "choose", option: "move" }, { type: "choose", option: "prediction-0" },
    { type: "next-stage" }, { type: "select", actorId: "A001" }, { type: "step" }, { type: "next-stage" }]) {
    session = transition(lesson, session, command);
  }
  const before = session;
  assert.equal(session.revealed, 0);
  assert.equal(transition(lesson, session, { type: "locate", tick: 1, metricId: "similarity" }), before);
  session = transition(lesson, session, { type: "go-to-turn" });
  const record = session.run.records[session.cursor];
  assert.equal(record.event_type, "student_move");
  assert.equal(record.data.actor_id, "A001");
  assert.ok(record.data.changed_neighbors.length > 0);
  assert.equal(session.selected, "A001");
  assert.equal(session.revealed, session.cursor);
  assert.equal(transition(lesson, session, { type: "locate", tick: 2, metricId: "similarity" }), session);
});

test("entry predictions use the first eligible case evidence available at the replay cursor", () => {
  const indirect = {
    public_goods: ["0", "10", "20"], flash_crash: ["patient"], lemons_market: ["keep"],
    carbon_market: ["0"], information_cascade: ["bayes", "private_signal", "force_b"],
  };
  const types = {
    school_matching: ["round_proposals"], lemons_market: ["offer_iteration"], information_cascade: ["decision"],
    schelling_segregation: ["student_move", "move"], public_goods: ["settlement"], commons_governance: ["growth"],
    carbon_market: ["issuance", "transfer"], beer_game: ["week_end"], gamestop: ["forward"], flash_crash: ["cancel", "inventory_limit"],
  };
  for (const lesson of lessons) {
    for (const { id: action } of lesson.decisions[0].options) {
      const run = lesson.run({ seed: lesson.seed, choices: [action, "prediction-1"], policy: lesson.policy.baseline });
      const at = cursor => observedPrediction(lesson, run, action, cursor);
      const match = at(run.frames.length - 1);
      assert.ok(match && types[lesson.id].includes(run.records[match.tick].event_type), lesson.id);
      assert.equal(match.supportedChoice, indirect[lesson.id]?.includes(action) ? undefined : "prediction-0",
        `${lesson.id} / ${action}: only direct evidence may identify a supported choice`);
      assert.ok(run.frames[match.tick].actors.some(actor => actor.id === match.actorId));
      assert.ok(!match.observation.includes("undefined") && !match.observation.includes("null"), match.observation);
      assert.deepEqual(at(match.tick), match);
      assert.equal(at(match.tick - 1), undefined, "rewinding hides the later case evidence");
      assert.equal(at(NaN), undefined);
      if (lesson.id === "school_matching") {
        const rejected = run.frames[match.tick - 1].events.find(event => event.actorId === match.actorId && event.counterpartyId);
        assert.ok(rejected && match.observation.includes(rejected.counterpartyId));
      }
      if (lesson.id === "public_goods" && action === "20") assert.match(match.reading, /已经投满.*19.*20/);
      if (lesson.id === "lemons_market" && action === "keep") assert.notEqual(match.actorId, "S01");
      if (lesson.id === "flash_crash" && action === "patient") {
        assert.equal(run.records[match.tick].data.active_orders.length, 0);
        assert.match(match.observation, /0 笔/);
      }
      if (lesson.id === "beer_game") assert.equal(run.records[match.tick].period, 5);
    }
  }
});

test("reordering predictions preserves saved IDs, and uncertainty can enter the same run", () => {
  const first = new Set();
  for (const lesson of lessons) {
    const options = lesson.decisions[1].options;
    first.add(options[0].id);
    for (const [index, label] of lesson.teaching.predict.answers.entries()) {
      assert.equal(options.find(option => option.id === `prediction-${index}`).label, label);
    }
    assert.equal(options.find(option => option.id === "prediction-unknown").label, "还不确定");
    const action = lesson.decisions[0].options[0].id;
    const opened = transition(lesson, startLesson(lesson), { type: "choose", option: action });
    const runs = options.map(option => {
      const answered = transition(lesson, opened, { type: "choose", option: option.id });
      assert.deepEqual(answered.choices, [action, option.id]);
      return transition(lesson, answered, { type: "next-stage" }).run.id;
    });
    assert.equal(new Set(runs).size, 1);
  }
  assert.deepEqual(first, new Set(["prediction-0", "prediction-1"]));
});

test("a relocation can leave neighbors inside the overlap, or change members while a proportion stays fixed", () => {
  const lesson = lessons.find(entry => entry.id === "schelling_segregation");
  const run = lesson.run({ seed: lesson.seed, choices: ["move", "prediction-0"], policy: 30 });
  const neighborIds = (board, actor) => {
    const { size, cells } = board;
    const cell = cells.indexOf(actor);
    return cells.filter((id, i) => id && id !== actor && Math.abs(i % size - cell % size) <= 1 &&
      Math.abs(Math.floor(i / size) - Math.floor(cell / size)) <= 1).sort();
  };
  const all = run.records[65].data.changed_neighbors;
  assert.equal(all.length, 11);
  const unchanged = all.filter(({ actor }) => {
    const before = neighborIds(run.frames[64].board, actor);
    return before.join() === neighborIds(run.frames[65].board, actor).join();
  });
  assert.deepEqual(unchanged.map(row => row.actor), ["A095", "A104"]);
  assert.match(run.records[65].summary, /共有 11 户，其中 9 户的邻居成员改变/);
  assert.match(run.frames[65].actors.find(actor => actor.id === "A095").reason, /邻居成员保持不变/);
  const fixedRatio = run.frames[6].actors.find(actor => actor.id === "B055");
  assert.match(fixedRatio.reason, /邻居成员改变，同组邻居 \/ 已占邻居 0\/3 → 0\/4/);
});
