import { lazy, Suspense, useEffect, useLayoutEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { ComparisonView, PredictionCard } from "./Counterfactual";
import { actorEvents, chartMetric, differenceUnit, displayNumber, frameLabel, matchesMetric, nextLessonStep, relatedActors, startLesson, transition, type Command, type Frame, type Lesson, type LessonEvent, type Metric, type Session } from "./lesson.ts";
import { Brand } from "./Brand";
import { courseById } from "./curriculum.ts";
import { beginnerTerms } from "./models/beginner-terms.ts";
import { courseRef, courseLink, notesLink, resumeProgress, saveProgress, stageNames, type CourseRef } from "./learning-store.ts";
import { SavedSource } from "./StudentNotes";
import { Investigation, type ExplanationStep } from "./Investigation";
import { studentOrigin } from "./classroom-routes.ts";
import { Inspector, MicroBoard, RoleView, Timeline } from "./visuals";

const MetricChart = lazy(() => import("./MetricChart"));

const prompts = [
  "",
  "点选一位个体，再单步前进一次。比较行动前后的状态和理由。",
  "播放到关键时点，再看指标变化来自哪些个体。下一轮可追踪谁接收了这一变化。",
  "如果只改一个条件，你觉得结果会怎样？",
];
const nextLabels = ["观察个体决策", "观察群体变化", "换个规则试试"];
const stepLabels = ["进入案例", "跟踪参与者", "看全体变化", "换一条规则"];

type TaskHint = [instruction: string, action?: string, selector?: string];
const stepHelp: Partial<Record<ReturnType<typeof nextLessonStep>, TaskHint>> = {
  answer: ["先在角色卡里回答当前的问题。", "回到问题", ".decision-card input, .decision-actions button"],
  "select-actor": ["先选一位你想跟踪的参与者，看看他此刻知道什么。", "去选参与者", ".resident-picker select, .actor-node"],
  "first-step": ["已经选好人了。让时间向前走一步，看看这个人有没有行动。", "找到单步前进", "[data-replay-step]"],
  watch: ["继续播放，或一次向前走一步，观察全体的数值怎样变化。", "找到单步前进", "[data-replay-step]"],
  "after-turn": ["刚看到一个关键变化。再往后看，留意谁会接着行动。", "找到单步前进", "[data-replay-step]"],
  "change-policy": ["先移动滑块，给这条规则选一个新值。", "找到滑块", "#policy"],
  predict: ["规则已经改好。选一个你预期的方向，就可以运行两组对照。", "去选预测", "input[name='prediction']"],
  compare: ["已经选好规则和预测。现在运行对照，看看两次结果有何异同。", "找到运行按钮", "[data-policy-controls] button.primary"],
};

const writingHelp: Record<ExplanationStep, TaskHint> = {
  baselineEvent: ["两组都已跑完。先从原规则下选一条记录，作为比较的起点。", "去选两组记录", "[name='baselineEvent']"],
  comparisonEvent: ["第一条记录选好了。再从新规则下选一条能与它比较的记录。", "去选新规则记录", "[name='comparisonEvent']"],
  rule: ["两条记录都有了。用一句话写下参与者遵循哪条规则，作了什么决定。", "去写行动规则", "[name='rule']"],
  calculation: ["引用记录中的数字，把观察到的变化算出来。", "去写计算过程", "[name='calculation']"],
  difference: ["比较两组结果，写下哪里有差别，或哪些数值一样。", "去写两组对照", "[name='difference']"],
  hypothesis: ["换到题目给出的新情形，说说你预期会怎样，并给一个理由。", "去写新情形的判断", "[name='hypothesis']"],
  save: ["两条记录和四项解释已经填好。保存以后，可以在实验笔记里回看。", "找到保存按钮", ".studio-explanation button[value='save']"],
  saved: ["解释已经收入实验笔记。换一组数据，试试独立练习。", "找到独立练习", ".studio-explanation a[href*='activity=independent']"],
};

function classroomHint(step: ReturnType<typeof nextLessonStep>, session: Session, tutorial: boolean,
  auctionPause: boolean, auctionReview: boolean, explanation?: ExplanationStep): TaskHint | undefined {
  if (step === "finished") return explanation ? writingHelp[explanation] :
    ["两组结果已经出来了，看看哪一项数值发生了变化。", "去看两组结果", ".comparison h2"];
  if (step === "advance") {
    if (session.stage === 1) return ["你的决定和预测已经记下。现在去看参与者怎样行动。"];
    if (session.stage === 2) return ["已经跟踪了一位参与者和一次事件。接下来看看所有人的行动怎样汇成总体变化。"];
    return auctionReview ? ["已经看过市场变化和后续报价。接下来试试只换一条交易规则。", "找到下一阶段", ".replay-review .stage-action"] :
      ["已经看过关键变化的前后。接下来换一条规则，比较两组结果。"];
  }
  if (auctionPause) return ["市场停在一个关键事件。先读这条记录，再让时间前进一步，看后续报价。", "去看后续报价", ".replay-review .stage-action"];
  if (!tutorial) return stepHelp[step];
  switch (step) {
    case "answer": return session.choices.length ?
      ["你的最高价已记下。猜猜这笔买单会不会成交，也可以选「还不确定」。", "去猜会不会买到", ".decision-actions button"] :
      ["你是买家 B01。先填一个你愿意付的最高价，然后确认报价。", "去填最高价", "#choice-amount"];
    case "select-actor": return ["第一排左边写着「你」的圆点就是买家 B01。选中它，看看自己的限价和订单。", "找到买家 B01", "[data-actor-id='B01']"];
    case "first-step": return [`已经选中 ${session.selected}。向前走一步，看这位参与者的订单有没有变化。`, "找到单步前进", "[data-replay-step]"];
    case "watch": return session.playing ? ["回放进行中。留意买卖报价何时相遇，关键事件会自动暂停。"] :
      ["播放市场回放，留意买卖报价有没有相遇。如果成交，看看哪张早先的订单决定价格。", "找到播放按钮", "[data-replay-play]"];
    case "change-policy": return ["现在改一次每边手续费。买家和卖家每成交一件，都要各付这笔费用。", "找到滑块", "#policy"];
    case "predict": return ["手续费已经改好。猜一猜和原规则相比，最终成交的教材件数会增加、不变还是减少。", "去选预测", "input[name='prediction']"];
    default: return stepHelp[step];
  }
}

function RoleDecisions({ lesson, session, send }: { lesson: Lesson; session: Session; send: (value: Command) => void }) {
  const current = lesson.decisions[session.choices.length];
  const prompt = useRef<HTMLLegendElement>(null);
  useEffect(() => {
    if (session.choices.length && current) prompt.current?.focus();
  }, [current, session.choices.length]);
  return <>
    {!!session.choices.length && <div role="status"><ol className="decisions-made" aria-label="你的决定">
      {session.choices.map((choice, index) => {
        const decision = lesson.decisions[index];
        if ("amount" in decision) return <li key={index}>
          <strong>{decision.amount.label} {choice} {decision.amount.unit}</strong>
        </li>;
        const option = decision.options.find(item => item.id === choice);
        return <li key={index}><strong>{option?.label}</strong><span>{option?.response}</span></li>;
      })}
    </ol></div>}
    {current && ("amount" in current ? <form className="decision-card amount-decision" onSubmit={event => {
      event.preventDefault();
      const value = new FormData(event.currentTarget).get("choice");
      if (typeof value === "string") send({ type: "choose", option: value });
    }}>
      <p>{current.prompt}</p>
      <label htmlFor="choice-amount">{current.amount.label}（{current.amount.unit}）</label>
      <input id="choice-amount" name="choice" type="number" min={current.amount.min} max={current.amount.max}
        step={1} defaultValue={current.amount.suggested} inputMode="numeric" required/>
      <button type="submit" className="primary">确认限价</button>
    </form> : <fieldset className="decision-card">
      <legend ref={prompt} tabIndex={-1}>{current.prompt}</legend>
      <div className="decision-actions">{current.options.map(option => <button key={option.id} value={option.id} onClick={() =>
        send({ type: "choose", option: option.id })}>{option.label}</button>)}</div>
    </fieldset>)}
  </>;
}

function eventWithChange(event: LessonEvent, metric: Metric): string {
  const delta = event.deltas[metric.id];
  if (!delta) return event.text;
  return `${event.text}（${metric.label} ${delta > 0 ? "+" : ""}${displayNumber(delta)} ${differenceUnit(metric)}）`;
}

function ActorTrace({ actorId, disclosed, cursor, metric, tickUnit, locate }: {
  actorId?: string; disclosed: readonly Frame[]; cursor: number; metric: Metric; tickUnit?: Lesson["tickUnit"];
  locate: (tick: number, actorId: string) => void;
}) {
  if (!actorId) return <p>在图中选一位参与者，可以把他做的事和同一时刻的全体数值放在一起看。</p>;
  const points = disclosed.flatMap(frame => {
    const events = actorEvents(frame, actorId);
    return events.length ? [{ frame, events }] : [];
  });
  const selected = points.find(point => point.frame.tick === cursor);
  return <details className="trace-details actor-trace">
    <summary>沿 {actorId} 的记录追踪{metric.label}</summary>
    {points.length ? <label className="trace-actor">定位相关时点
      <select value={selected?.frame.tick ?? ""} onChange={event => locate(Number(event.target.value), actorId)}>
        <option value="" disabled>选择已揭示的记录</option>
        {points.map(({ frame }) => <option key={frame.tick} value={frame.tick}>
          {frameLabel(tickUnit, frame.tick)} · {metric.label} {displayNumber(frame.metrics[metric.id])}
        </option>)}
      </select>
    </label> : <p>已揭示的时段里还没有涉及 {actorId} 的事件。</p>}
    {selected && <>
      <ul>{selected.events.map(event => <li key={event.id}>{eventWithChange(event, metric)}</li>)}</ul>
      <p>同一时点的{metric.label}为 {displayNumber(selected.frame.metrics[metric.id])}
        {selected.frame.metrics[metric.id] != null && ` ${metric.unit}`}。</p>
    </>}
  </details>;
}

function BridgeEvidence({ lesson, session, send }: { lesson: Lesson; session: Session; send: (value: Command) => void }) {
  const run = session.run!;
  const frame = run.frames[session.cursor];
  const metric = lesson.metrics.find(item => item.id === session.focusedMetric) ?? chartMetric(lesson);
  const prior = run.frames[frame.tick - 1];
  const data = run.frames.slice(0, session.revealed + 1);
  const metricEvents = frame.events.filter(event => matchesMetric(event, metric.id));
  const observedSignals = frame.events.filter(event => event.priorSignal);
  const evaluatedSignals = frame.actors.filter(actor => actor.priorSignal);
  let changeText = "这里是起点。向前走一步，就能和这一刻的数值比较。";
  const current = frame.metrics[metric.id], previous = prior?.metrics[metric.id];
  if (lesson.tickUnit === "event" && !lesson.originalId && metric.id === "price") {
    changeText = typeof current === "number" ? `此事件的成交价是 ${current} ${metric.unit}。` : "此事件没有成交，价格曲线只标记实际成交。";
  } else if (typeof current === "number" && typeof previous === "number") {
    const difference = current - previous;
    changeText = `${metric.label}从 ${displayNumber(previous)} ${metric.unit} 变为 ${displayNumber(current)} ${metric.unit}，本步净变化 ${displayNumber(difference)} ${differenceUnit(metric)}。`;
  } else if (typeof current === "number" && prior) {
    changeText = `${metric.label}在本步为 ${displayNumber(current)} ${metric.unit}，前一时点没有数值，净变化未定义。`;
  } else if (prior) {
    changeText = `${metric.label}在相邻轮次中有缺值，净变化未定义。`;
  }
  return <section className="bridge-evidence" aria-label="宏微观证据">
    {lesson.source.kind === "documented_case" && <label className="metric-lookup">追踪指标
      <select value={metric.id} onChange={event => {
        send({ type: "locate", tick: frame.tick, metricId: event.target.value });
        if (session.selected) send({ type: "select", actorId: session.selected });
      }}>{lesson.metrics.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
    </label>}
    <p>{changeText}</p>
    <ActorTrace actorId={session.selected} disclosed={data} cursor={frame.tick} metric={metric}
      tickUnit={lesson.tickUnit} locate={(tick, actorId) => send({ type: "locate", tick, actorId, metricId: metric.id })}/>
    {!lesson.originalId && frame.equations && evaluatedSignals.length > 0 ? <p>本轮 {evaluatedSignals.length} 位储户的评分计入了上轮待付，
      其中 {observedSignals.length} 位提交了防御性提款。查看个体的评分与阈值，判断这一项是否改变决定。</p> :
      (observedSignals.length > 0 || evaluatedSignals.length > 0) && <p>{lesson.originalId ?
        "本步有个体使用了已记录的信号。" : lesson.tickUnit === "event" ? "有报价引用了先前的成交价。" :
        `本轮 ${observedSignals.length} 次个体决策引用了上轮公示。`}选择个体可回查该时点。</p>}
    {frame.tick > 0 && <details className="trace-details">
      <summary>查看{lesson.tickUnit === "event" ? "当前事件" : "本轮"}与{metric.label}有关的记录（{metricEvents.length} 条）</summary>
      {metricEvents.length ? <ul className="trace-list">{metricEvents
        .map(event => {
          const actorId = event.actorId;
          const text = eventWithChange(event, metric);
          return <li key={event.id}>{actorId ?
            <button className="text-button" onClick={() => send({ type: "select", actorId })}>{text}</button> : text}</li>;
        })}</ul> :
        <p>这一步没有记录与该指标有关的变化。</p>}
      {lesson.originalId && frame.events[0] && !metricEvents.includes(frame.events[0]) && <p>原事件 {frame.tick} · {frame.events[0].text}</p>}
    </details>}
    {frame.equations && <details className="trace-details">
      <summary>核对本轮银行账表</summary>
      <ul>{frame.equations.map(equation => <li key={equation}>{equation}</li>)}</ul>
      {lesson.bridge && <p>模型规则 · {lesson.bridge.rule}</p>}
      <ul>{frame.events.filter(event => event.kind === "sale" || event.kind === "support" || event.kind === "revaluation")
        .map(event => <li key={event.id}>{event.text}</li>)}</ul>
    </details>}
    {lesson.originalId && <details className="trace-details">
      <summary>核对模型规则</summary><p>{lesson.bridge?.rule}</p>
    </details>}
    {lesson.rangeLookup && <IntervalLookup data={data} locate={tick => send({ type: "locate", tick, metricId: "moves" })}/>}
    <details className="trace-details">
      <summary>从指标数值反查事件</summary>
      <table>
        <caption>{metric.label}（{metric.unit}）</caption>
        <thead><tr><th scope="col">{lesson.tickUnit === "event" ? "事件序号" : "轮次"}</th><th scope="col">数值</th><th scope="col">回看当时发生的事</th></tr></thead>
        <tbody>{data.map(item => <tr key={item.tick}>
          <th scope="row">{item.tick}</th><td>{displayNumber(item.metrics[metric.id])}</td>
          <td><button className="text-button" onClick={() => send({ type: "locate", tick: item.tick, metricId: metric.id })}>
            定位{frameLabel(lesson.tickUnit, item.tick)}
          </button></td>
        </tr>)}</tbody>
      </table>
    </details>
  </section>;
}

function IntervalLookup({ data, locate }: { data: NonNullable<Session["run"]>["frames"]; locate: (tick: number) => void }) {
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState<number>();
  const last = data.length - 1;
  const stop = end ?? last;
  const events = data.slice(start + 1, stop + 1).filter(frame => (frame.events[0]?.deltas.moves ?? 0) > 0);
  return <details className="trace-details">
    <summary>从区间反查搬迁</summary>
    <p>已揭示事件 0 至 {last}。查询包含终点，起点之后才计入。</p>
    <div className="range-fields">
      <label>起点事件<input type="number" min={0} max={stop} value={start}
        onChange={event => setStart(Math.max(0, Math.min(stop, Math.trunc(event.target.valueAsNumber || 0))))} /></label>
      <label>终点事件<input type="number" min={start} max={last} value={stop}
        onChange={event => setEnd(Math.max(start, Math.min(last, Math.trunc(event.target.valueAsNumber || 0))))} /></label>
    </div>
    <p role="status" aria-atomic="true" tabIndex={0}>
      {events.length ? `区间 (${start}, ${stop}] 共有 ${events.length} 次搬迁。` : "这个区间没有搬迁记录。"}
    </p>
    {!!events.length && <ol className="range-entries">{events.map(frame => <li key={frame.tick}>
      <button type="button" className="text-button" onClick={() => locate(frame.tick)}>定位搬迁 {frame.tick}</button>
      <span>{frame.events[0].text}</span>
    </li>)}</ol>}
  </details>;
}

type StudioProps = {
  lesson: Lesson;
  review?: (session: Session, send: (command: Command) => void, nextAction?: ReactNode) => ReactNode;
  reviewByTimeline?: boolean;
};

export function Studio(props: StudioProps) {
  const query = new URLSearchParams(location.search);
  const course = courseRef(query);
  const source = query.get("source");
  const side = query.get("side");
  if (course && source && (side === "baseline" || side === "comparison")) {
    return <SavedSource lesson={props.lesson} id={source} side={side} {...course}/>;
  }
  return <LessonStudio {...props} course={course} fresh={query.get("fresh") === "1"}/>;
}

function LessonStudio({ lesson, review, reviewByTimeline, course, fresh }: StudioProps & { course?: CourseRef; fresh: boolean }) {
  const canGuideAuction = course?.caseId === "double_auction" && !course.market;
  const [tutorial, setTutorial] = useState(() => canGuideAuction && new URLSearchParams(location.search).get("tutorial") === "1");
  const [explanation, setExplanation] = useState<ExplanationStep>("baselineEvent");
  const [session, send] = useReducer((state: Session, command: Command) => transition(lesson, state, command), lesson, model => {
    try { return !fresh && course ? resumeProgress(localStorage, course, model) ?? startLesson(model) : startLesson(model); }
    catch { return startLesson(model); }
  });
  const lastSaved = useRef<{ session: Session; tutorial: boolean }>(undefined);
  const [saveFailed, setSaveFailed] = useState(false);
  useLayoutEffect(() => {
    if ((session === lastSaved.current?.session && tutorial === lastSaved.current.tutorial) || !course || !session.choices.length) return;
    try {
      saveProgress(localStorage, course, session, tutorial);
      if (fresh) {
        const url = new URL(location.href);
        url.searchParams.delete("fresh");
        history.replaceState(history.state, "", url);
      }
      lastSaved.current = { session, tutorial };
      setSaveFailed(false);
    } catch { setSaveFailed(true); }
  }, [course?.caseId, course?.market, fresh, session, tutorial]);

  function switchTutorial() {
    const url = new URL(location.href);
    if (tutorial) url.searchParams.delete("tutorial");
    else url.searchParams.set("tutorial", "1");
    history.replaceState(history.state, "", url);
    setTutorial(!tutorial);
  }

  const pauseReview = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const stageAction = useRef<HTMLButtonElement>(null);
  const previousStage = useRef(session.stage);
  const { stage, run } = session;
  const frame = run?.frames[session.cursor];
  const actor = frame?.actors.find(entry => entry.id === session.selected);
  const metric = chartMetric(lesson);
  const activeMetric = lesson.metrics.find(item => item.id === session.focusedMetric) ?? metric;
  const nextTurning = run?.frames.some(item => item.tick > session.cursor && item.turningPoint);
  const legacyOrigin = studentOrigin(import.meta.env.VITE_LEGACY_ORIGIN);
  const pauseTick = reviewByTimeline && stage === 3 && frame?.turningPoint && !session.playing ? frame.tick : undefined;
  useEffect(() => {
    if (pauseTick === undefined || !window.matchMedia("(max-width: 760px)").matches) return;
    pauseReview.current?.focus({ preventScroll: true });
    pauseReview.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [pauseTick]);

  useEffect(() => {
    if (previousStage.current === stage) return;
    previousStage.current = stage;
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: "nearest" });
  }, [stage]);
  const step = nextLessonStep(lesson, session);
  const ready = step === "advance";
  const auctionReview = !!reviewByTimeline && stage === 3;
  const help = classroomHint(step, session, tutorial, pauseTick !== undefined, auctionReview, course ? explanation : undefined);
  const targetSelector = help?.[2];
  const guidance = help && <p className="step-guidance" id="next-step-help">
    <span role="status">{help[0]}</span>{" "}{targetSelector && <button type="button" className={tutorial ? "primary tutorial-focus" : "text-button"} onClick={() => {
      const target = document.querySelector<HTMLElement | SVGElement>(targetSelector);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center", behavior: "instant" });
    }}>{help[1]}</button>}
  </p>;
  useEffect(() => {
    if (stage === 1 && ready) stageAction.current?.focus();
  }, [stage, ready]);
  useEffect(() => {
    if (!session.playing) return;
    const timer = window.setInterval(() => send({ type: "step" }), 850);
    return () => window.clearInterval(timer);
  }, [session.playing]);

  const turnNotice = stage === 3 && frame?.turningPoint && <p className="turning-point" role="status">
    {frame.turningPoint}。{relatedActors(frame, metric.id).length > 0 && "画布高亮相关个体。"}
  </p>;
  const locate = (tick: number, metricId = metric.id, actorId?: string) =>
    send({ type: "locate", tick, metricId, actorId });
  const nextAction = stage < 4 && <button className="primary stage-action" ref={stageAction}
    disabled={!ready} aria-describedby={help ? "next-step-help" : undefined}
    onClick={() => send({ type: "next-stage" })}>{nextLabels[stage - 1]}</button>;
  const courseTitle = course && courseById[course.caseId]?.title;
  const terms = course && beginnerTerms[course.caseId];
  return <>
    <header className="site-header">
      <div className="shell"><Brand/><nav aria-label="站点导航"><a href="./#paths">学习路径</a>
        {course && <a href={notesLink()}>实验笔记</a>}
        {course && <a href={`${legacyOrigin}/learn/${course.caseId}`}>原课堂与进度</a>}</nav></div>
    </header>
    <main className="shell lesson-shell">
      <nav aria-label="课堂进度">
        <ol className="stepper grid grid-cols-2 md:grid-cols-4">
          {stageNames.map((label, index) => <li key={label} aria-current={stage === index + 1 ? "step" : undefined}
            data-completed={stage > index + 1}><span className="step-number">{index + 1}</span>{stepLabels[index]}</li>)}
        </ol>
      </nav>
      <div className="lesson-layout" data-stage={stage}>
        <div className="narrative">
          {courseTitle && <p className="lesson-course-title">{courseTitle}{stage === 1 && lesson.source.identity && ` · ${lesson.source.identity}`}</p>}
          <h1 tabIndex={-1} ref={heading}>{stage === 1 ? lesson.title : stageNames[stage - 1]}</h1>
          <section className="lesson-task" aria-label="当前任务">
            <div className="lesson-task-heading"><strong>{tutorial ? "双向拍卖带做" : "当前任务"}</strong>
              <div className="lesson-help-links">
                <a href={`./?view=guide#stage-${stage}`} target="_blank" rel="noopener noreferrer"
                  aria-label="使用指南（在新标签页打开）" onClick={() => { if (session.playing) send({ type: "pause" }); }}>
                  使用指南 <span className="new-tab-hint">（新标签页）</span></a>
                {canGuideAuction && <button type="button" className="text-button" onClick={switchTutorial}>
                  {tutorial ? "退出带做" : "继续带做"}</button>}
              </div>
            </div>
            {guidance}
            {stage < 4 && !auctionReview && (!tutorial || ready) && nextAction}
          </section>
          <p className="lesson-prompt">{stage === 1 ? lesson.role.perspective : stage === 2 ? lesson.observationPrompt ?? prompts[1] :
            stage === 3 ? lesson.bridge?.prompt ?? prompts[2] : prompts[3]}</p>
          {stage === 1 && <p className="source-note">{lesson.source.note}</p>}
          {stage === 1 && terms && <details className="trace-details beginner-terms">
            <summary>先懂这两个词</summary>
            <dl>{terms.map(([term, meaning, example]) => <div key={term}>
              <dt><strong>{term}</strong></dt><dd>{meaning}<p>例如，{example}</p></dd>
            </div>)}</dl>
          </details>}
          {stage === 1 && lesson.source.references && <details className="trace-details case-source">
            <summary>{lesson.source.identity === "历史事件" ? "查看历史来源" : "查看案例来源"}</summary>
            {lesson.source.background && <p>{lesson.source.background}</p>}
            <ul>{lesson.source.references.map(source => <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
              {source.supports && <p>{source.supports}</p>}
            </li>)}</ul>
          </details>}
          {frame && (stage === 2 || stage === 3) && <>
            <button className="text-button back-button" disabled={session.cursor === 0} onClick={() => send({ type: "back" })}>后退一步</button>
            {stage === 3 && lesson.originalId && nextTurning && <button className="text-button" onClick={() => send({ type: "go-to-turn" })}>前往下一关键事件</button>}
            {stage === 3 && lesson.bridge?.closeLabel && <button className="text-button" disabled={session.cursor === run!.frames.length - 1}
              onClick={() => send({ type: "go-to-close" })}>{lesson.bridge.closeLabel}</button>}
          </>}
          {stage === 4 && <div data-policy-controls><PredictionCard lesson={lesson} session={session} send={send}/></div>}
          {saveFailed && <p role="status">当前浏览器无法保存进度。可以继续学习，完成后导出结果。</p>}
          {course && session.choices.length > 0 && <a className="restart-link" href={courseLink(course, { fresh: "1" })}>从头再练</a>}
          {stage !== 4 && !(reviewByTimeline && stage === 3) && review?.(session, send)}
        </div>
        <div className="visual-column">
          {stage === 1 && <RoleView role={lesson.role}>
            <RoleDecisions lesson={lesson} session={session} send={send}/>
          </RoleView>}
          {run && frame && (stage === 2 || stage === 3) && <div className="canvas-panel">
            <MicroBoard lesson={lesson} frame={frame} selected={actor?.id} metricId={session.focusedMetric}
              select={actorId => send({ type: "select", actorId })}/>
            {stage === 3 && <section className="macro-view" aria-label="宏观指标曲线">
              <div className="canvas-heading"><h2>{activeMetric.label}</h2><span>{typeof frame.metrics[activeMetric.id] === "number" ?
                `${displayNumber(frame.metrics[activeMetric.id])} ${activeMetric.unit}` : "未定义"}</span></div>
              {lesson.bridge && <dl className="bank-readout">{[...new Set([metric.id, ...lesson.bridge.metrics])].filter(id => id !== activeMetric.id).map(id => {
                const context = lesson.metrics.find(item => item.id === id);
                if (!context) return null;
                const value = frame.metrics[id];
                const baseline = run.frames[0].metrics[id];
                const difference = typeof value === "number" && typeof baseline === "number" ? value - baseline : null;
                return <div key={id}><dt>{context.label}</dt><dd>{displayNumber(value)}{lesson.originalId && value != null && context.unit ? ` ${context.unit}` : ""}
                  {id === lesson.priceMetric && difference !== null && difference !== 0 && <span data-financial-move={difference > 0 ? "up" : "down"}>
                    {difference > 0 ? "+" : ""}{displayNumber(difference)}
                  </span>}</dd></div>;
              })}</dl>}
              <Suspense fallback={<p>正在绘制曲线…</p>}>
                <MetricChart metric={activeMetric} financial={activeMetric.id === lesson.priceMetric}
                  frames={run.frames.slice(0, session.revealed + 1)} cursor={session.cursor}
                  onSelect={tick => locate(tick, activeMetric.id)}/>
              </Suspense>
              <details className="trace-details beginner-chart">
                <summary>第一次读这张图？</summary>
                <p>从左往右看，越往右，事情发生得越晚。点的位置越高，表示{activeMetric.label}越大{activeMetric.unit && `，单位是${activeMetric.unit}`}。空白处表示这个时点没有可画的数值，0 表示实际记录为零。</p>
                <p>先找两个相邻时点，看数值变了多少。再选一位参与者，看看这段时间里谁做了什么。</p>
              </details>
            </section>}
            <Timeline session={session} send={send}/>
            {!reviewByTimeline && turnNotice}
            {reviewByTimeline && stage === 3 && <section ref={pauseReview} tabIndex={-1}
              className="replay-review" aria-label="当前成交证据与下一步">
              {turnNotice}
              {review?.(session, send, <button className="primary stage-action" ref={stageAction}
                disabled={!ready && pauseTick === undefined} aria-describedby={help && pauseTick === undefined ? "next-step-help" : undefined}
                onClick={() => send({ type: ready ? "next-stage" : "step" })}>
                {!ready && pauseTick !== undefined ? "下一步 · 查看后续报价" : "换个规则试试"}
              </button>)}
            </section>}
            {actor && <Inspector actor={actor} stateName={lesson.states[actor.state].label}
              frame={frame} tickUnit={lesson.tickUnit} metricId={activeMetric.id} locate={stage === 3 ? locate : undefined}/>}
          </div>}
          {stage === 4 && <ComparisonView lesson={lesson} session={session}/>}
        </div>
        {stage === 4 && <div className="lesson-work">
          {review?.(session, send)}
          {course && session.comparison && <Investigation key={session.comparison.run.id} course={course} lesson={lesson}
            session={session} tutorial={tutorial} onStepChange={setExplanation}/>}
        </div>}
        {stage === 3 && <BridgeEvidence lesson={lesson} session={session} send={send}/>}
      </div>
    </main>
  </>;
}
