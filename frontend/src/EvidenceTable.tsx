import { displayNumber, type Frame, type Lesson } from "./lesson.ts";

export function EvidenceTable({ metrics, before, after, caption }: {
  metrics: Lesson["metrics"]; before?: Frame["metrics"] | null; after: Frame["metrics"]; caption: string;
}) {
  return <table className="source-metrics">
    <caption>{caption}</caption>
    <thead><tr><th scope="col">指标</th><th scope="col">之前</th><th scope="col">之后</th></tr></thead>
    <tbody>{metrics.map(metric => <tr key={metric.id}>
      <th scope="row">{metric.label}{metric.unit ? `（${metric.unit}）` : ""}</th>
      <td>{before ? displayNumber(before[metric.id]) : "无前一时点"}</td>
      <td>{displayNumber(after[metric.id])}</td>
    </tr>)}</tbody>
  </table>;
}
