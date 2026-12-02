import schoolCase from "../../../cases/school_matching/case.json" with { type: "json" };
import lemonsCase from "../../../cases/lemons_market/case.json" with { type: "json" };
import cascadeCase from "../../../cases/information_cascade/case.json" with { type: "json" };
import { cascade, lemons, matching } from "./information.ts";
import { defineCourse, eventAt, metric, windowOf } from "./course-lesson.ts";

export const schoolLesson = defineCourse("school_matching", schoolCase, {
  title: "把最想去的学校填在第一位吗？", role: "申请人 S01",
  story: "参照波士顿学区招生机制改革。你最喜欢 A，其次 B，再是 C。三所学校各有 4 个席位，按公开优先序处理申请。",
  facts: [{ label: "真实偏好", value: "A > B > C" }, { label: "你的优先位次", value: "A 校第 6，B 校第 4" }],
  steps: ["提交志愿", "等待排序", "确认学校"],
  observe: "选中申请人 S01，单步追踪第一份申请送往哪所学校。看学校怎样按优先序保留申请，落选者下一步能去哪里。",
  aggregate: "一名学生可以收到多次拒绝。沿一次拒绝找下一份申请，再看最终有多少人获得真实第一志愿、是否出现阻挡对。",
  predict: { question: "首轮如果没有被选中，还能在延迟接受中申请下一志愿吗？", answers: ["可以", "申请到此结束"] },
  predictionReview: {
    cue: "先看首轮谁被拒绝，再找这位学生的第二轮申请。",
    read({ record, frame, before }) {
      if (record.event_type !== "round_proposals" || record.period !== 2 || !before) return;
      const rejected = before.events.find(event => event.deltas.rejections === 1 && event.counterpartyId);
      if (!rejected) return;
      const next = frame.events.find(event => event.actorId === rejected.actorId && event.deltas.applications === 1);
      if (!next) return;
      return { actorId: next.actorId, supportedChoice: "prediction-0", observation: `事件 ${before.tick} 中，${rejected.counterpartyId} 拒绝了 ${next.actorId}。${next.text}`,
        reading: "首轮拒绝结束了对这所学校的申请，这名学生仍能按顺序申请下一志愿。" };
    },
  },
  metrics: [metric("first_true_choice", "获真实第一志愿", "人"), metric("rejections", "累计拒绝", "份"),
    metric("applications", "累计申请", "份"), metric("true_blocking_pairs", "按真实偏好的阻挡对", "对")],
  target: "rejections",
  policy: { id: "immediate", label: "录取方式", names: ["延迟接受", "即时接受"],
    note: "保持相同学生、志愿、学校优先序和容量。即时接受将已获席位的承诺固定下来。" },
  rule: "学生若被拒可申请下一志愿。延迟接受让暂留者和新申请者重新排序；即时接受保留已经确认的席位。",
  explanation: "用一条申请记录和一次拒绝说明排序怎样影响分配，再说明真实偏好与提交志愿为何可能不同。",
  periodLabel: "开局、首轮处理、最终录取", periods: [0, 1, 2],
  periodName: phase => ["开局", "首轮处理后", "最终录取时"][phase],
  selectFrame: (run, phase) => [eventAt("admissions_open"), eventAt("round_resolution"), eventAt("final_assignment")][phase](run),
}, (seed, action, scenario, params) => matching(seed, action, scenario, params.mechanism === "immediate", params.extra_a_seats));

export const lemonsLesson = defineCourse("lemons_market", lemonsCase, {
  title: "你知道质量，买家只看到均价。你还挂牌吗？", role: "卖家 S01",
  story: "参照 Akerlof 的二手车市场。你持有一件高质量商品，买方只能先观察挂牌商品的质量分布。",
  facts: [{ label: "你的商品质量和保留价", value: "5 · 5 代币" }, { label: "混合报价规则", value: "候选池平均质量 × 1.2" }],
  steps: ["选择挂牌", "查看报价", "等待交割"],
  observe: "选中卖家 S01，单步比较市场暂定报价和卖家的最低接受价。这件商品还会留在候选池里吗？",
  aggregate: "有卖家退出时，留下的商品构成变了。追踪愿售商品的平均质量，再看买家根据这个新平均值报出了什么价。",
  predict: { question: "如果统一报价低于你的保留价，你会以该报价成交吗？", showSecondFirst: true, answers: ["不卖，退出报价池", "挂牌后就必须成交"] },
  predictionReview: {
    cue: "在一次混合报价后，比较卖家的保留价与它收到的报价，再看它有没有退出。",
    read({ record, frame, action }) {
      if (record.event_type !== "offer_iteration") return;
      const exit = frame.events.find(event => event.deltas.willing_supply === -1 && (action === "keep" || event.actorId === "S01"));
      if (!exit) return;
      return { actorId: exit.actorId, supportedChoice: action === "list" && exit.actorId === "S01" ? "prediction-0" : undefined, observation: exit.text, reading: action === "keep" ?
        "你让 S01 保留商品，本次没有它收到报价的记录。这里核对的是同场另一位挂牌卖家的选择。" :
        "S01 已经挂牌，仍在交割前退出了这一轮报价。按本课规则，下一轮报价集合将去掉它的商品。" };
    },
  },
  metrics: [metric("traded", "实际成交", "件"), metric("quoted_pool_price", "混合池暂定价", "代币"),
    metric("willing_supply", "愿售商品", "件"), metric("willing_quality", "愿售商品均值", ""),
    metric("net_surplus", "净剩余", "代币")],
  target: "quoted_pool_price",
  policy: { id: "certified", label: "第三方核验", names: ["统一混合报价", "可付费认证"],
    note: "每件核验费用 0.5 代币。能覆盖该费用的卖家可以按已证实的质量单独报价。" },
  rule: "低报价淘汰保留价更高的卖家，下一轮用剩下的候选池重新计算暂定报价。实际只在最后交割一次。",
  explanation: "选一条报价和退出记录，说明退出怎样改变后续报价。比较两组交易量时也要提到核验的资源成本。",
  periodLabel: "开市、首轮报价、结算", periods: [0, 1, 2],
  periodName: phase => ["开市时", "首轮报价后", "结算时"][phase],
  selectFrame: (run, phase) => [eventAt("market_open"), eventAt("offer_iteration"), eventAt("settlement")][phase](run),
}, (seed, action, scenario, params) => lemons(seed, action, scenario, params.certification_fee));

export const cascadeLesson = defineCourse("information_cascade", cascadeCase, {
  title: "别人选择相同，你的私信号还重要吗？", role: "第 3 位参与者 D03",
  story: "参照信息级联实验。你要猜抽样来自哪个箱子。先声明如何用公开行动和你的私人抽样，再由课堂按你的策略作选择。",
  facts: [{ label: "开局先验", value: "A、B 各 50%" }, { label: "每次抽样指向真箱的概率", value: "2/3" }],
  steps: ["声明策略", "收到抽样", "公布选择"],
  observe: "选中第 3 位参与者 D03，单步查看前两个人公开了哪些选择。D03 自己的抽样又给了什么线索？",
  aggregate: "在一次公开选择前后比较 A 箱后验。若参与者抽到另一种信号仍会采取同一行动，下一人能从这个选择里学到多少？",
  predict: { question: "若一人无论收到什么信号都选 A，公布 A 会带来新的抽样证据吗？", answers: ["不会", "会"] },
  predictionReview: {
    cue: "找一个两种私人信号都将引出同一选择的时点，再比较行动前后的公开后验。",
    read({ record, frame, before }) {
      if (record.event_type !== "decision" || !before) return;
      const details = record.data as { choice_if_private_a?: string; choice_if_private_b?: string; choice?: string; information_added?: boolean } | undefined;
      const choice = details?.choice_if_private_a;
      if (!choice || choice !== details?.choice_if_private_b || before.metrics.public_a_pct == null || frame.metrics.public_a_pct == null) return;
      const announcedWithoutNewEvidence = choice === "A" && details?.choice === choice && details.information_added === false &&
        before.metrics.public_a_pct === frame.metrics.public_a_pct;
      return { actorId: record.actors[0], supportedChoice: announcedWithoutNewEvidence ? "prediction-0" : undefined, observation: `${record.summary} 公开的 A 箱概率从 ${before.metrics.public_a_pct}% 到 ${frame.metrics.public_a_pct}%。`,
        reading: `${choice === "B" ? "这次两种信号都引出 B，与题中都选 A 的情形对称。" : ""}看到同一行动的下一位参与者，无法从中区分两种抽样结果。` };
    },
  },
  metrics: [metric("cascade_decisions", "级联决定数", "次"), metric("public_a_pct", "公开 A 箱后验", "%"),
    metric("revealing_decisions", "带来新信息的决定", "次"), metric("correct_pct", "终场正确率", "%")],
  target: "public_a_pct",
  policy: { id: "private", label: "行动揭示口径", names: ["公布前序行动", "隐藏前序行动"],
    note: "箱子、抽样和你的策略保持。仅改动后继者能否观察前人的选择。" },
  rule: "行动是否区分私信号决定它能否更新公开后验。无新信号的相同行动不会叠加成独立证据。",
  explanation: "用实际后验和两种私信号的选择说明，为什么一次选择能或不能改变下一人的信念。",
  periodLabel: "决定序次和终场揭晓", periods: windowOf(0, 13),
  periodName: step => step === 0 ? "开局" : step === 13 ? "揭晓时" : `第 ${step} 人决定后`,
}, (seed, action, scenario, params) => cascade(seed, action, scenario, params.observe_actions));
