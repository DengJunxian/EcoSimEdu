import { useState, type ComponentType } from "react";
import type { BrowserPanelProps } from "../../content/domain-panel.ts";
import { EvidenceCard } from "../../content/student-ui.tsx";
import publicGoodsCase from "../../cases/public_goods/case.json" with { type: "json" };
import { displayObservation, type Run, type Session } from "./lesson.ts";
import { Studio } from "./Studio";
import type { MigratedLesson } from "./models/course-lesson.ts";
import { publicGoods } from "./models/cooperation.ts";
import { domainView } from "./domain-view.ts";
import "./domain-classroom.css";

type Panel = ComponentType<BrowserPanelProps>;

function PublicGoodsCostComparison({ lowCost, action }: { lowCost: Run; action: string }) {
  const [highCost, setHighCost] = useState<Run>();
  const scenario = publicGoodsCase.scenarios.find(entry => entry.id === "high_cost")!;
  const metrics = [
    { id: "total_contributions", label: "累计贡献" },
    { id: "sanction_cost", label: "累计惩罚损耗" },
    { id: "net_income", label: "累计群体净收益" },
  ];
  return <EvidenceCard label="施罚单位成本对照">
    <h3>惩罚都可用时，提高施罚成本会怎样？</h3>
    <p>两组沿用种子 {lowCost.seed} 和相同的首轮贡献，只把施罚者每点支出从 1 代币升到 4 代币。
      受罚者每点扣减规则相同。施罚者预算有限，成本上升可能减少实际施罚点数。</p>
    {!highCost && <button type="button" onClick={() =>
      setHighCost(publicGoods(lowCost.seed, action, scenario.id, scenario.parameters.unit_cost))}>
      运行单位成本对照
    </button>}
    {highCost && <div className="study-table">
      <table>
        <caption>十轮模拟结果（代币）</caption>
        <thead><tr><th scope="col">指标</th><th scope="col">低成本（1）</th><th scope="col">高成本（4）</th></tr></thead>
        <tbody>{metrics.map(({ id, label }) => <tr key={id}>
          <th scope="row">{label}</th>
          <td>{displayObservation(lowCost.frames.at(-1)?.metrics[id])}</td>
          <td>{displayObservation(highCost.frames.at(-1)?.metrics[id])}</td>
        </tr>)}</tbody>
      </table>
    </div>}
  </EvidenceCard>;
}

function DomainComparison({ Panel, session }: { Panel: Panel; session: Session }) {
  const [actor, setActor] = useState(session.selected ?? "");
  const baseline = session.run!, branch = session.comparison!.run;
  const view = domainView(baseline, baseline.frames.length - 1);
  const comparison = domainView(branch, branch.frames.length - 1);
  if (!view || !comparison) return null;
  return <section className="domain-classroom" aria-label="两组运行的领域对照">
    <p>按各组运行的收尾时点核对账目。</p>
    <Panel stage="compare" action={session.choices[0]} pinned={actor} pin={setActor}
      view={view} comparison={comparison} seek={() => {}}/>
  </section>;
}

export function ModelClassroom({ lesson, Panel }: { lesson: MigratedLesson; Panel?: Panel }) {
  const setup = lesson.decisions[0], prediction = lesson.decisions[1];
  return <Studio lesson={lesson} world={Panel ? (session, _select, { micro, pin, seek }) => {
    const view = domainView(session.run!, session.cursor);
    if (!view) return micro;
    return <div className="domain-classroom">
      <Panel stage="observe" action={session.choices[0]} pinned={session.selected ?? ""} pin={pin} seek={seek} view={view}/>
      {session.stage === 2 && <div className="canvas-panel">{micro}</div>}
    </div>;
  } : undefined} review={session => {
    if (!session.run) return null;
    const choice = "options" in setup ? setup.options.find(option => option.id === session.choices[0]) : undefined;
    const guess = "options" in prediction ? prediction.options.find(option => option.id === session.choices[1]) : undefined;
    return <>
      <details className="trace-details">
        <summary>回看你的决定与预测</summary>
        <p>{choice?.label}。你当时选了「{guess?.label}」。</p>
        <p>核对规则 · {lesson.teaching.rule}</p>
      </details>
      {lesson.id === "public_goods" && session.comparison &&
        <PublicGoodsCostComparison key={session.comparison.run.id} lowCost={session.comparison.run} action={session.choices[0]}/>}
      {Panel && session.comparison && <DomainComparison Panel={Panel} session={session}/>}
    </>;
  }}/>;
}
