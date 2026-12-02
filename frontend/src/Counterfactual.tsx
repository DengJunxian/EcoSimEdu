import { lazy, Suspense, useEffect, useRef } from "react";
import { differenceUnit, displayNumber, outcome, outcomeLabel, peak, type Command, type Lesson, type Session, type Trend } from "./lesson.ts";
import { pairedReadings } from "./run-evidence.ts";

const MetricChart = lazy(() => import("./MetricChart"));

const predictions: Record<Trend, string> = { down: "减少", same: "不变", up: "增加" };

export function PredictionCard({ lesson, session, send }: {
  lesson: Lesson; session: Session; send: (command: Command) => void;
}) {
  const { policy } = lesson;
  const locked = !!session.comparison;
  const changed = session.policy !== policy.baseline;
  return <section className="decision-card" aria-label="预测后运行">
    {!locked && <p>刚才按原规则得到的结果叫作「基线」。现在保留原来的角色和你的入场决定，只改下面这项条件。改变条件叫作「干预」，采用新规则的一组也叫「政策组」。先猜结果，再运行一次。</p>}
    <label htmlFor="policy" className="policy-label">{policy.label}<strong>{policy.labels?.[session.policy] ?? `${session.policy} ${policy.unit}`}</strong></label>
    <input id="policy" type="range" min={policy.min} max={policy.max} step={policy.step ?? 1} value={session.policy}
      aria-valuetext={policy.labels?.[session.policy]} disabled={locked} onChange={event => send({ type: "policy", value: Number(event.target.value) })}/>
    <p>{policy.describe ?? `基线每轮 ${policy.baseline} ${policy.unit}，保留原有个体和你的入场决策。`}</p>
    <fieldset disabled={!changed || locked}>
      <legend>你预计{outcomeLabel(lesson)}会怎样变？</legend>
      {(Object.keys(predictions) as Trend[]).map(value => <label className="choice" key={value}>
        <input type="radio" name="prediction" checked={session.prediction === value}
          onChange={() => send({ type: "predict", value })}/>{predictions[value]}
      </label>)}
    </fieldset>
    {!locked && <button className="primary" disabled={!session.prediction}
      onClick={() => send({ type: "compare" })}>运行并验证</button>}
    {locked && <button onClick={() => send({ type: "new-comparison" })}>再做一组对照</button>}
    <p className="small" role="status">{locked ? "两组运行已完成，结果中保留了你的原预测。" : ""}</p>
  </section>;
}

export function ComparisonView({ lesson, session }: { lesson: Lesson; session: Session }) {
  const baseline = session.run;
  const policy = session.comparison;
  const resultTitle = useRef<HTMLHeadingElement>(null);
  const priorComparison = useRef(policy);
  useEffect(() => {
    if (policy && !priorComparison.current) resultTitle.current?.focus();
    priorComparison.current = policy;
  }, [policy]);
  const metric = lesson.metrics[0];
  if (!baseline || !policy) return <section className="canvas-panel pending-comparison">
    <h2>为什么用同一个随机种子？</h2>
    <p>可以把种子看成抽签的起始编号。两组保留相同的参与者和你的入场决定。模型用到抽签时，也沿用同一套随机输入。改了规则以后，再看大家的行动会不会变。</p>
  </section>;

  const baselineValue = outcome(lesson, baseline);
  const policyValue = outcome(lesson, policy.run);
  const observed = baselineValue === null || policyValue === null ? null :
    Math.abs(policyValue - baselineValue) < 1e-10 ? "same" : policyValue < baselineValue ? "down" : "up";
  const scale = Math.max(1, peak(baseline, metric.id) ?? 0, peak(policy.run, metric.id) ?? 0);
  const { left, right, rows, firstDifference } = pairedReadings(lesson, baseline, policy.run);
  return <section className="comparison" aria-labelledby="comparison-result-title">
    <h2 id="comparison-result-title" ref={resultTitle} tabIndex={-1}>改规则后，结果怎样？</h2>
    <p>原预测：{predictions[policy.prediction]}。实际：{observed ? predictions[observed] : "无法比较"}。
      {observed === null ? "至少一组没有可用数值，要等两边都有数值才能算差额。" :
        policy.prediction === observed ? "结果与预测一致。" : "结果与预测不同。"}</p>
    {lesson.policy.project && <p>{lesson.bridge?.comparisonAxis ?
      `按相同观察时点比较两组，依次看${lesson.bridge.comparisonAxis}。` : "按交易轮末对齐。横轴从开盘、各轮结束到收盘。"}</p>}
    <div className="comparison-grid">
      {[
        { name: "按原规则", amount: lesson.policy.baseline, value: baselineValue, run: baseline, frames: left },
        { name: "换规则后", amount: policy.policy, value: policyValue, run: policy.run, frames: right },
      ].map(item => <section key={item.name}>
        <h3>{item.name}</h3>
        <p>{lesson.policy.label} · {lesson.policy.labels?.[item.amount] ?? `${item.amount} ${lesson.policy.unit}`}</p>
        <p>{outcomeLabel(lesson)} <strong>{item.value === null ? "未定义" : `${displayNumber(item.value)} ${metric.unit}`}</strong></p>
        {lesson.policy.measure === "final" && lesson.bridge?.metrics.includes("equity") &&
          <p>期末银行权益 <strong>{item.run.frames.at(-1)!.metrics.equity} {metric.unit}</strong></p>}
        <Suspense fallback={<p>正在绘制曲线…</p>}>
          <MetricChart metric={metric} frames={item.frames} maximum={scale}/>
        </Suspense>
      </section>)}
    </div>
    {baselineValue !== null && policyValue !== null && <p>把两次实验的{outcomeLabel(lesson)}相减，用新规则的数值减去原规则的数值，
      {displayNumber(policyValue)} − {displayNumber(baselineValue)} = <strong>{displayNumber(policyValue - baselineValue)} {differenceUnit(metric)}</strong>。
      {observed === "same" ? "差值为零，两组在这项指标上相同。中间各步是否相同，可以再看曲线。" :
        observed === "down" ? "负数表示换规则后的数值更低。" : "正数表示换规则后的数值更高。"}</p>}
    {firstDifference && <p>在双方都有数值的观察点中，最早的差异出现在{firstDifference.timeLabel}。
      此时的{metric.label}，按原规则为 {displayNumber(firstDifference.baselineValue)}，换规则后为 {displayNumber(firstDifference.policyValue)} {metric.unit}。</p>}
    <details className="trace-details">
      <summary>按{lesson.policy.project ? "对齐时点" : lesson.tickUnit === "event" ? "事件" : "轮次"}查看两组{metric.label}</summary>
      {rows.some(row => row.baselineValue === null || row.policyValue === null) &&
        <p>表中「未定义」表示该时点缺少可比较的数值。请选两组都有数值的行计算差额。</p>}
      <table>
        <caption>{metric.label}{metric.unit && `（${metric.unit}）`} · 两组使用相同随机种子 {baseline.seed}</caption>
        <thead><tr><th scope="col">观察时点</th><th scope="col">按原规则</th><th scope="col">换规则后</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.time}>
          <th scope="row">{row.timeLabel}</th>
          <td>{displayNumber(row.baselineValue)}{lesson.policy.project && row.baselineTick !== null && <small> · 事件 {row.baselineTick}</small>}</td>
          <td>{displayNumber(row.policyValue)}{lesson.policy.project && row.policyTick !== null && <small> · 事件 {row.policyTick}</small>}</td>
        </tr>)}</tbody>
      </table>
    </details>
  </section>;
}
