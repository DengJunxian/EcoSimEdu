import definition from "../../../cases/schelling_segregation/case.json" with { type: "json" };
import { coordinates, openingChoice, openingNeighbors, openingTarget, schelling } from "./schelling.ts";
import { defineCourse, metric, windowOf } from "./course-lesson.ts";

export const schellingLesson = defineCourse("schelling_segregation", definition, {
  title: "邻居变了，你会搬家吗？", role: "社区居民 A001",
  story: "这处虚构社区取材于 Schelling 的居住选择模型。你先替 A001 决定是否搬到预留空位，之后每户根据身边最多八个邻格决定去留。",
  facts: [{ label: "原址同组 / 已占邻格", value: openingNeighbors.join(" / ") },
    { label: `预留空位 · ${coordinates(openingChoice)}`, value: `${openingTarget.join(" / ")}（按你搬离原址后计算）` }],
  steps: ["看两处邻居", "决定搬迁", "追踪邻里"],
  observe: "选中 A001，单步核对你指定的开局动作。看到搬迁后，选一位仍留在原址或新址旁的住户，它的邻居怎样变了？",
  aggregate: "全图同组邻接比例按邻接关系计数，居民满意率按人头计数。选一次搬迁，分别看两个比例怎样变化，再查哪些邻居需要重新作决定。",
  predict: { question: "如果一户迁出，谁的邻居比例可能当场改变？", showSecondFirst: true, answers: ["原址周围和新址周围的住户", "只有搬家的住户"] },
  predictionReview: {
    cue: "等一次实际搬迁发生，检查原址或新址旁一户未搬家的居民。",
    read({ record, frame }) {
      if (record.event_type !== "student_move" && record.event_type !== "move") return;
      const data = record.data as { changed_neighbors?: { actor: string; before: number[]; after: number[] }[] } | undefined;
      const changed = data?.changed_neighbors?.find(row => row.before[1] && row.after[1] &&
        row.before[0] * row.after[1] !== row.after[0] * row.before[1]);
      const neighbor = changed && frame.events.find(event => event.actorId === changed.actor);
      if (!neighbor) return;
      return { actorId: neighbor.actorId, supportedChoice: "prediction-0", observation: `${record.actors[0]} 搬迁。${neighbor.text}。`,
        reading: `${neighbor.actorId} 留在原地，同组邻居所占比例也发生了变化。把这户和搬家的住户分别选出来比较。` };
    },
  },
  metrics: [metric("similarity", "同组邻接比例", "%"), metric("moves", "累计搬迁", "次"),
    metric("satisfied", "达到当前阈值的居民", "%"), metric("remaining", "未达阈值的居民", "户")],
  target: "similarity",
  policy: { id: "higher", label: "最低同组邻居比例", names: ["30%", "50%"],
    note: "同一批住户、同一张开局地图、同一学生决定。每户只改变阈值规则；可用空位和后续路径仍随运行变化。" },
  rule: "A001 的开局去留由你指定。之后按规则行动的居民只在同组比例低于阈值时才搜索合适的空位。全图同组邻接比例等于同组邻接计数之和除以已占邻接计数之和。",
  explanation: "选择一条具体搬迁和一条对照运行中的事件。写明谁的邻居集合变了、邻接比例怎样变化，并区分一次配对结果和对真实社区的解释假设。",
  baseline: 30, alternative: 50, periodLabel: "各轮收尾", periods: windowOf(0, 8),
  map: true,
}, (seed, action, scenario, params) => schelling(seed, action, scenario, params.threshold));
