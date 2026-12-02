import { useEffect, useMemo, useRef, useState } from "react";
import { frameLabel, type Lesson, type Run, type Session } from "./lesson.ts";
import { EvidenceTable } from "./EvidenceTable";
import { allNotes, explanationDraftKey, notesLink, readDraft, saveNote, trendLabel,
  type CourseRef, type Explanation, type ExplanationDraft, type SavedExplanation } from "./learning-store.ts";
import { IndependentPracticeLink } from "./IndependentPracticeLink";
import { studentOrigin } from "./classroom-routes.ts";
import { pairedReadings, runRecords, seedEvidence } from "./run-evidence.ts";
import type { ModelRun } from "./models/record.ts";

function EvidencePicker({ run, name, label, tick, onSelect, lesson }: {
  run: Run; name: string; label: string; tick?: number; onSelect: (tick: number) => void; lesson: Lesson;
}) {
  const records = useMemo(() => runRecords(run), [run]);
  const frame = tick === undefined ? undefined : run.frames[tick];
  const isRound = lesson.tickUnit !== "event";
  return <div>
    <label>{label}
      <select name={name} required value={tick ?? ""} onChange={event => onSelect(Number(event.target.value))}>
        <option value="" disabled>选取{isRound ? "模拟轮次" : "原始事件"}</option>
        {records.map(record => <option key={record.seq} value={record.seq}>
          {frameLabel(lesson.tickUnit, record.seq)} · {isRound && record.seq > 0
            ? `${run.frames[record.seq].events.length} 条轮内记录` : record.summary}
        </option>)}
      </select>
    </label>
    {frame && <details className="trace-details evidence-preview">
      <summary>核对{label} · {frameLabel(lesson.tickUnit, frame.tick)}</summary>
      <EvidenceTable metrics={lesson.metrics} before={run.frames[frame.tick - 1]?.metrics} after={frame.metrics}
        caption={isRound ? "相邻两轮的期末数值" : "这条事件前后的数值"}/>
      {frame.events.length > 0 && <ul>{frame.events.map(event => <li key={event.id}>{event.text}</li>)}</ul>}
    </details>}
  </div>;
}

export type ExplanationStep = "baselineEvent" | "comparisonEvent" | "rule" | "calculation" | "difference" | "hypothesis" | "save" | "saved";

export function Investigation({ course, lesson, session, tutorial, onStepChange }: {
  course: CourseRef; lesson: Lesson; session: Session; tutorial?: boolean; onStepChange?: (step: ExplanationStep) => void;
}) {
  const baseline = session.run!;
  const comparison = session.comparison!.run;
  const [notes, setNotes] = useState(() => {
    try { return allNotes(localStorage, baseline.id, comparison.id); }
    catch { return []; }
  });
  const matchingNote = notes.find(note => note.prediction === session.comparison!.prediction &&
    note.choices.length === session.choices.length && note.choices.every((choice, index) => choice === session.choices[index]) &&
    note.transferQuestion === lesson.transferPrompt);
  const previous = matchingNote ?? notes[0];
  const draftKey = explanationDraftKey(course, lesson, session);
  const [restored] = useState(() => {
    try { return readDraft(localStorage, draftKey, baseline.frames.length, comparison.frames.length); }
    catch { return undefined; }
  });
  const [savedId, setSavedId] = useState<string | undefined>(restored ? undefined : matchingNote?.id);
  const [draft, setDraft] = useState<ExplanationDraft>(() => restored ?? {
    rule: previous?.rule ?? "", calculation: previous?.calculation ?? "", comparison: previous?.comparison ?? "",
    hypothesis: previous?.transferQuestion === lesson.transferPrompt ? previous?.hypothesis ?? "" : "",
    baselineEvent: previous?.baselineEvent, comparisonEvent: previous?.comparisonEvent,
  });
  const explanationStep: ExplanationStep = savedId ? "saved" :
    draft.baselineEvent === undefined ? "baselineEvent" : draft.comparisonEvent === undefined ? "comparisonEvent" :
    !draft.rule.trim() ? "rule" : !draft.calculation.trim() ? "calculation" :
    !draft.comparison.trim() ? "difference" : !draft.hypothesis.trim() ? "hypothesis" : "save";
  useEffect(() => { onStepChange?.(explanationStep); }, [explanationStep, onStepChange]);
  const [draftState, setDraftState] = useState(restored ? "已恢复上次未完成的草稿。" :
    previous ? "已带入这两次运行的上次解释，可以接着修改。" : "");
  const pendingLocalEdits = useRef<Partial<ExplanationDraft>>({});
  function edit(patch: Partial<ExplanationDraft>) {
    pendingLocalEdits.current = { ...pendingLocalEdits.current, ...patch };
    let next = { ...draft, ...pendingLocalEdits.current };
    try {
      const stored = readDraft(localStorage, draftKey, baseline.frames.length, comparison.frames.length);
      next = { ...draft, ...stored, ...pendingLocalEdits.current };
      localStorage.setItem(draftKey, JSON.stringify(next));
      pendingLocalEdits.current = {};
      setDraftState("草稿已自动保存在本浏览器。");
    } catch { setDraftState("本浏览器未能保存草稿，请在离开前复制已写内容。"); }
    setDraft(next);
    setStatus("");
    setSavedId(undefined);
  }
  const { rows, firstDifference } = useMemo(() => pairedReadings(lesson, baseline, comparison), [lesson, baseline, comparison]);
  const [status, setStatus] = useState("");
  const receipt = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (status) receipt.current?.focus();
  }, [status]);

  function download(explanation?: Explanation) {
    const payload = {
      schema: "ecosimedu.progressive.work/v1",
      caseId: course.caseId,
      contentVersion: lesson.contentVersion,
      origin: "browser_rule_engine",
      caseIdentity: lesson.source.identity,
      modelScope: lesson.source.note,
      modelRule: lesson.bridge?.rule,
      references: lesson.source.references,
      choices: session.choices,
      policyPrediction: session.comparison!.prediction,
      alignment: { metric: lesson.metrics[0].id, unit: lesson.metrics[0].unit, points: rows },
      observations: [baseline, comparison].map((run, index) => ({ id: run.id, seed: run.seed,
        policy: { label: lesson.policy.label, setting: index === 0 ? lesson.policy.baseline : session.comparison!.policy,
          unit: lesson.policy.unit, description: lesson.policy.describe, labels: lesson.policy.labels },
        ...("records" in run ? { scenario: (run as ModelRun).scenario, action: (run as ModelRun).action, intervention: (run as ModelRun).intervention } : {}),
        initialActors: run.frames[0].actors, events: runRecords(run), metrics: run.frames.map(frame => frame.metrics) })),
      ...(explanation ? { explanation,
        evidence: [seedEvidence(baseline, explanation.baselineEvent), seedEvidence(comparison, explanation.comparisonEvent)] } : {}),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `EcoSimEdu-${course.caseId}-实验.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <section className="studio-explanation" aria-labelledby="explanation-heading">
    <h2 id="explanation-heading">用自己的话说说发生了什么</h2>
    <p>{lesson.explanationPrompt ?? "从两次实验中各选一条记录，看看换了规则，谁的行动发生了变化。"}</p>
    <p>可以先选两条证据，写下你看见的一处变化，下次用这个浏览器接着写。填完四项后，点「保存解释」收入实验笔记。</p>
    <form onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const explanation: Explanation = {
        transferQuestion: lesson.transferPrompt,
        baselineEvent: Number(form.get("baselineEvent")), comparisonEvent: Number(form.get("comparisonEvent")),
        rule: String(form.get("rule")).trim(), calculation: String(form.get("calculation")).trim(),
        comparison: String(form.get("difference")).trim(), hypothesis: String(form.get("hypothesis")).trim(),
      };
      if (!baseline.frames[explanation.baselineEvent] || !comparison.frames[explanation.comparisonEvent] ||
          !form.get("baselineEvent") || !form.get("comparisonEvent") ||
          !explanation.rule || !explanation.calculation || !explanation.comparison || !explanation.hypothesis) {
        setStatus("请选取两条运行事件并填完四项解释。");
        return;
      }
      if ((event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "export") {
        download(explanation);
        setStatus("已导出两次运行与解释。");
        return;
      }
      try {
        const savedAt = new Date().toISOString();
        const saved: SavedExplanation = { ...explanation, choices: session.choices, prediction: session.comparison!.prediction,
          baselineId: baseline.id, comparisonId: comparison.id, savedAt, policy: session.comparison!.policy };
        const id = saveNote(localStorage, saved);
        setSavedId(id);
        setNotes(allNotes(localStorage, baseline.id, comparison.id));
        try {
          if (localStorage.getItem(draftKey) === JSON.stringify(draft)) localStorage.removeItem(draftKey);
        } catch { /* The formal note is already saved. */ }
        setDraftState("");
        setStatus(`解释已保存在本浏览器。已引用原规则下的${frameLabel(lesson.tickUnit, explanation.baselineEvent)}和新规则下的${frameLabel(lesson.tickUnit, explanation.comparisonEvent)}。`);
      } catch {
        setStatus("本浏览器无法保存。可以导出包含解释的文件。");
      }
    }}>
      {firstDifference && firstDifference.baselineTick !== null && firstDifference.policyTick !== null &&
        <button type="button" className="text-button" onClick={() => {
          edit({ baselineEvent: firstDifference.baselineTick!, comparisonEvent: firstDifference.policyTick! });
        }}>选取两组首次出现数值差异的记录</button>}
      <EvidencePicker lesson={lesson} run={baseline} name="baselineEvent" label="原规则下的记录" tick={draft.baselineEvent} onSelect={baselineEvent => edit({ baselineEvent })}/>
      <EvidencePicker lesson={lesson} run={comparison} name="comparisonEvent" label="新规则下的记录" tick={draft.comparisonEvent} onSelect={comparisonEvent => edit({ comparisonEvent })}/>
      <label>你跟踪的角色为什么这样做？
        <textarea name="rule" rows={2} required maxLength={1000} value={draft.rule} onChange={e => edit({ rule: e.target.value })}
          placeholder="我跟踪的是……。当时能看到……，于是选择了……。"/></label>
      <label>你选的记录里，哪个数字变了多少？
        <textarea name="calculation" rows={2} required maxLength={1000} value={draft.calculation} onChange={e => edit({ calculation: e.target.value })}
          placeholder="我选的记录里，……从……变成……，相差……。"/></label>
      <label>换了哪个条件？两次实验的结果差多少？
        <textarea name="difference" rows={2} required maxLength={1000} value={draft.comparison} onChange={e => edit({ comparison: e.target.value })}
          placeholder="原来的条件是……。改成……后，两组的结果分别是……和……。"/></label>
      <label>{lesson.transferPrompt ?? "应用到现实还需核对的假设"}
        <textarea name="hypothesis" rows={2} required maxLength={1000} value={draft.hypothesis}
          onChange={e => edit({ hypothesis: e.target.value })}/></label>
      <p aria-live="polite">{draftState}</p>
      <div className="decision-actions">
        <button value="save" type="submit" className="primary">保存解释</button>
        <button value="export" type="submit">导出含解释的结果</button>
        <button type="button" onClick={() => download()}>导出两次运行</button>
      </div>
    </form>
    <p ref={receipt} tabIndex={-1} role="status">{status}</p>
    {savedId && <>
      {tutorial && <p className="tutorial-receipt"><strong>你已完成双向拍卖带做。</strong>这次的报价、预测和两条证据已随解释收入实验笔记。可以换一笔新成交，自己再算一遍。</p>}
      <a href={notesLink(savedId)}>在实验笔记打开已保存的解释</a>
      <IndependentPracticeLink course={course} noteId={tutorial ? savedId : undefined} legacyOrigin={studentOrigin(import.meta.env.VITE_LEGACY_ORIGIN)}/>
    </>}
    {notes.length > 0 && <details className="trace-details">
      <summary>同条件的历史解释（{notes.length} 条）</summary>
      <ol>{notes.map(note => <li key={note.id}>
        <p>{new Date(note.savedAt).toLocaleString()} · 当时的预测：{trendLabel[note.prediction]}。
          引用了原规则下的{frameLabel(lesson.tickUnit, note.baselineEvent)}和新规则下的{frameLabel(lesson.tickUnit, note.comparisonEvent)}。</p>
        <dl>
          <dt>规则</dt><dd>{note.rule}</dd>
          <dt>算术</dt><dd>{note.calculation}</dd>
          <dt>对照</dt><dd>{note.comparison}</dd>
          <dt>{note.transferQuestion ?? "假设"}</dt><dd>{note.hypothesis}</dd>
        </dl>
      </li>)}</ol>
    </details>}
  </section>;
}
