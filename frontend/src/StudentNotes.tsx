import { useEffect, useState } from "react";
import { Brand } from "./Brand";
import { courseById } from "./curriculum.ts";
import { frameLabel, type Lesson } from "./lesson.ts";
import { EvidenceTable } from "./EvidenceTable";
import { IndependentPracticeLink } from "./IndependentPracticeLink";
import { allNotes, notesLink, readNote, sourceLink, sourceRun, trendLabel } from "./learning-store.ts";
import type { AuctionRun } from "./auction.ts";
import { seedEvidence } from "./run-evidence.ts";

function readLocalNotes() {
  try { return allNotes(localStorage).filter(note => Object.hasOwn(courseById, note.course.caseId)); }
  catch { return []; }
}

export function StudentNotes({ legacyOrigin, id }: { legacyOrigin: string; id: string | null }) {
  const [notes, setNotes] = useState(readLocalNotes);
  useEffect(() => {
    const refresh = () => setNotes(readLocalNotes());
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  const opened = notes.find(note => note.id === id);
  return <>
    <header className="site-header"><div className="shell">
      <Brand/><nav aria-label="站点导航"><a href="./#paths">学习路径</a></nav>
    </div></header>
    <main className="shell lesson-shell student-notes">
      <div className="note-header">
        <h1>实验笔记</h1>
        <nav className="note-links" aria-label="笔记入口">
          {id && <a href={notesLink()}>全部解释</a>}
          <a href={`${legacyOrigin}/notes`}>原版实验笔记与学习记录</a>
        </nav>
      </div>
      {id && !opened && <p role="status">这份解释在当前浏览器中不可用。可回到全部解释查找。</p>}
      {!id && !notes.length && <div className="note-empty">
        <p>在课堂比较两种规则并保存解释后，可在这里回查你的预测、两组原始事件和解释。</p>
        <a className="primary" href="./#paths">去选一门课</a>
      </div>}
      <ol className="note-list">{(opened ? [opened] : notes).map(note => (
        <li key={note.id}>
          <h2>{courseById[note.course.caseId].title}</h2>
          <p><time dateTime={note.savedAt}>{new Date(note.savedAt).toLocaleString("zh-CN")}</time> · 当时的预测：{trendLabel[note.prediction]}</p>
          {opened ? <dl className="note-text">
            <dt>模型规则</dt><dd>{note.rule}</dd>
            <dt>数字怎么算出来</dt><dd>{note.calculation}</dd>
            <dt>两种规则下的结果差多少</dt><dd>{note.comparison}</dd>
            <dt>{note.transferQuestion ?? "现实假设"}</dt><dd>{note.hypothesis}</dd>
          </dl> : <p><a href={notesLink(note.id)}>打开已保存的解释</a></p>}
          <div className="note-links">
            <a href={sourceLink(note, "baseline")}>查看原规则下的{note.course.caseId === "svb_run" ? `第 ${note.baselineEvent} 轮` : `事件 ${note.baselineEvent}`}</a>
            <a href={sourceLink(note, "comparison")}>查看新规则下的{note.course.caseId === "svb_run" ? `第 ${note.comparisonEvent} 轮` : `事件 ${note.comparisonEvent}`}</a>
          </div>
          {opened && <IndependentPracticeLink course={note.course} legacyOrigin={legacyOrigin} noteId={note.id}/>}
        </li>
      ))}</ol>
    </main>
  </>;
}

export function SavedSource({ lesson, id, side, caseId, market }: {
  lesson: Lesson; id: string; side: "baseline" | "comparison"; caseId: string; market?: "no-overlap";
}) {
  const [source] = useState(() => {
    try {
      const note = readNote(localStorage, id);
      return note?.course.caseId === caseId && note.course.market === market ? sourceRun(lesson, note, side) : undefined;
    } catch { return undefined; }
  });
  if (!source) return <main className="shell lesson-shell student-notes">
    <h1>暂时无法核对原事件</h1>
    <p>当前浏览器缺少对应解释，或者课堂版本与保存时不同。</p>
    <a href={notesLink(id)}>返回已保存的解释</a>
  </main>;
  const { run, tick } = source;
  const frame = run.frames[tick];
  const evidence = seedEvidence(run, tick);
  const auction = "quotes" in run ? run as AuctionRun : undefined;
  const trade = auction?.frames[tick].record;
  const orders = [trade?.buy_order_id, trade?.sell_order_id].flatMap(id => id && auction?.quotes[id] ? [auction.quotes[id]] : []);
  return <>
    <header className="site-header"><div className="shell">
      <Brand/><nav aria-label="笔记导航"><a href={notesLink(id)}>返回已保存的解释</a></nav>
    </div></header>
    <main className="shell lesson-shell student-notes">
      <h1>{side === "baseline" ? "原规则下的" : "新规则下的"}{frameLabel(lesson.tickUnit, tick)}</h1>
      <p>{courseById[caseId]?.title} · 种子 {run.seed}</p>
      <p className="run-identity">运行编号 <code>{evidence.runId}</code></p>
      <h2>原始记录</h2>
      <p>{frame.events[0]?.text ?? evidence.event.summary}</p>
      {orders.length > 0 && <ul>
        {orders.map(order => <li key={order.order_id}>{order.order_id} · {order.actor_id} 报 {order.price} 代币
          {order.order_id === trade?.maker_order_id && " · 在簿定价"}</li>)}
      </ul>}
      {frame.events.length > 1 && <details className="trace-details">
        <summary>查看同一时点的主体与关系记录</summary>
        <ul>{frame.events.slice(1).map(event => <li key={event.id}>{event.text}</li>)}</ul>
      </details>}
      {frame.equations && <ul>{frame.equations.map(equation => <li key={equation}>{equation}</li>)}</ul>}
      <EvidenceTable metrics={lesson.metrics} before={evidence.before} after={evidence.after}
        caption={lesson.tickUnit === "event" ? "原事件前后数值" : "相邻两轮的期末数值"}/>
    </main>
  </>;
}
