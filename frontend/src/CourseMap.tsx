import { useEffect, useRef, useState, type ReactNode } from "react";
import { Brand } from "./Brand.tsx";
import { courseLink, latestProgress, notesLink, stageNames } from "./learning-store.ts";
import { classroomHref, hasClassroom } from "./classroom-routes.ts";
import { frameLabel } from "./lesson.ts";
import { concepts, courseById, pathways, type Course } from "./curriculum.ts";
import "./course-map.css";

function Arrow() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 12h15m-6-6 6 6-6 6"/>
  </svg>;
}

function AuctionWarmup({ href }: { href: string }) {
  const [offer, setOffer] = useState<number>();
  const disclosure = useRef<HTMLDetailsElement>(null);
  const firstOffer = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    function openLinkedWarmup() {
      if (location.hash !== "#warmup" || !disclosure.current) return;
      disclosure.current.open = true;
      firstOffer.current?.focus({ preventScroll: true });
      disclosure.current.scrollIntoView({ block: "start", behavior: "instant" });
    }
    openLinkedWarmup();
    window.addEventListener("hashchange", openLinkedWarmup);
    return () => window.removeEventListener("hashchange", openLinkedWarmup);
  }, []);
  return <details id="warmup" ref={disclosure} className="map-primer">
    <summary>试做一道二手书报价题</summary>
    <p id="warmup-setting">做一道不计分的热身题。假设只有你和一位卖家。你最多愿意花 30 元买一本书，他至少要收 20 元才肯卖。</p>
    <fieldset aria-describedby="warmup-setting"><legend>卖家先挂出 25 元的价格。想马上买到书，你会报多少？</legend>
      <div className="primer-offers">{[22, 27].map(price => <button key={price} type="button"
        ref={price === 22 ? firstOffer : undefined} aria-pressed={offer === price} onClick={() => setOffer(price)}>报 {price} 元</button>)}</div>
    </fieldset>
    <div role="status" className="primer-feedback">
      {offer === 22 && <p><strong>这两张报价还不能成交。</strong>你报的 22 元比卖家挂出的 25 元少 3 元。虽然他心里愿收 20 元，市场里能看到的是他报出的 25 元。换个报价再试试。</p>}
      {offer === 27 && <p><strong>这本书按先挂出的 25 元成交。</strong>你愿意出到 27 元，已经够到卖家的要价。按本题的规则，先挂出的卖单定价，你实际付 25 元。</p>}
    </div>
    {offer !== undefined && <p>课堂里会换一批买家和卖家。先猜自己的买单能否成交，也可以选「还不确定」，再用「单步前进」和「后退一步」回放。<a href={href}>进入双向拍卖课堂</a></p>}
  </details>;
}

function resumePrompt(progress: NonNullable<ReturnType<typeof latestProgress>>) {
  const position = frameLabel(progress.course.caseId === "svb_run" ? undefined : "event", progress.cursor);
  switch (progress.stage) {
    case 1: return progress.choices.length === 1 ? "已记下你的第一个决定，接下来猜一猜会发生什么。" :
      "你已经给出预测，接下来点「观察个体决策」，看看你的决定怎样执行。";
    case 2: return `回到${position}，选一位参与者，查看当时的信息和决定。`;
    case 3: return `回到${position}，把图上的数字和同一时点的个体行动对照起来。`;
    case 4:
      if (progress.comparisonId) return "两次实验都有了结果。从每次实验里各选一条记录，说说结果为什么相同或不同。";
      return progress.prediction ? "你已猜过结果，接下来点「运行并验证」，看看两次实验有何差别。" :
        "改变一个条件，猜猜结果会增加、减少还是不变，再运行一次。";
  }
}

function StartingPoint({ legacyOrigin }: { legacyOrigin: string }) {
  const opening = courseById.double_auction;
  const readLatest = () => {
    try { return latestProgress(localStorage, id => Object.hasOwn(courseById, id)); }
    catch { return undefined; }
  };
  const [progress, setProgress] = useState(readLatest);
  useEffect(() => {
    const update = () => setProgress(readLatest());
    window.addEventListener("pageshow", update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener("pageshow", update);
      window.removeEventListener("storage", update);
    };
  }, []);
  const course = progress ? courseById[progress.course.caseId] : undefined;
  const auction = classroomHref(opening.id, legacyOrigin);
  const tutorial = courseLink({ caseId: opening.id }, { tutorial: "1" });
  const resume = progress && courseLink(progress.course,
    progress.tutorial === true && progress.course.caseId === opening.id && !progress.course.market ? { tutorial: "1" } : undefined);
  return <section className="map-intro">
    <div className="map-opening">
      <h1>从一笔交易，<br/>看见经济系统</h1>
      {!course && <p>第一次用，点「跟着教程学」进入双向拍卖。先给一本二手教材报个买价，再回放市场里的报价，看看你的买单能否成交、成交价怎么定。</p>}
      {progress && course ? <div className="map-resume">
        <h2>继续上次学习</h2>
        <p>{course.title}{progress.course.market && " · 供需无交叠"} · {stageNames[progress.stage - 1]}</p>
        <p>{resumePrompt(progress)}</p>
        <div className="map-start-actions">
          <a className="map-action primary" href={resume}>继续上次学习 <Arrow/></a>
          <a className="map-start-link" href={tutorial}>跟着教程学</a>
        </div>
      </div> : <div className="map-start-actions">
        <a className="map-action primary" href={tutorial}>跟着教程学 <Arrow/></a>
        <a className="map-start-link" href={auction}>从双向拍卖开始</a>
      </div>}
      <AuctionWarmup href={auction}/>
    </div>
    <figure className="map-feature">
      <a className="featured-link" href={classroomHref("svb_run", legacyOrigin)}>
        <img src="./images/svb-bank.webp" alt="硅谷银行加州圣克拉拉总部入口" fetchPriority="high" width="1280" height="960"/>
        <div className="feature-caption">
          <div><h2>{courseById.svb_run.title}</h2>
            <p>扮演企业财务负责人，从提款申请追到银行的待付队列。</p></div>
          <span className="feature-arrow"><Arrow/></span>
        </div>
      </a>
      <figcaption><span>加州圣克拉拉总部，2023 年 3 月 13 日</span><a href="./images/svb-credit.html">摄影与许可</a></figcaption>
    </figure>
  </section>;
}

const pathDiagrams: Record<string, ReactNode> = {
  market: <><path d="M3 3v23h33M6 6l25 17M6 22l25-16"/><circle cx="18" cy="14" r="2.5"/></>,
  information: <><path d="m7 15 11-9 13 9m-24 0 11 8 13-8"/><circle cx="6" cy="15" r="3"/>
    <circle cx="18" cy="6" r="3"/><circle cx="18" cy="23" r="3"/><circle cx="31" cy="15" r="3"/></>,
  emergence: <>{[5, 16, 27].map((x, col) => [5, 14, 23].map((y, row) => <circle key={`${x}-${y}`}
    cx={x} cy={y} r="2.7" fill={row >= col ? "currentColor" : undefined}/>))}</>,
  transmission: <><path d="M2 21h6l4-10 5 13 6-20 5 13h7"/><circle cx="23" cy="4" r="2.3"/></>,
};

function PathDiagram({ path }: { path: string }) {
  return <svg className="path-diagram" aria-hidden="true" viewBox="0 0 38 30" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{pathDiagrams[path]}</svg>;
}

function CourseRow({ course, legacyOrigin }: { course: Course; legacyOrigin: string }) {
  const native = hasClassroom(course.id);
  return <li>
    <article className="map-course" id={`lesson-${course.id}`} aria-labelledby={`title-${course.id}`}>
      <div className="course-main">
        <div className="course-title"><h4 id={`title-${course.id}`}>{course.title}</h4>
          <span>{course.caseKind}</span></div>
        <p>{course.question}</p>
        {course.after && <p className="course-before">
          <span>{course.after.length > 1 ? "建议先任选其一" : "建议先学"}</span>
          {course.after.map(id => <a key={id} href={`#lesson-${id}`}>{courseById[id].title}</a>)}
        </p>}
        <details className="course-concepts">
          <summary>先理解 {course.concepts.map(id => concepts[id].label).join("、")}</summary>
          <dl>{course.concepts.map(id => <div key={id}>
            <dt>{concepts[id].label}</dt>
            <dd>{concepts[id].definition}</dd>
          </div>)}</dl>
        </details>
      </div>
      <div className="course-entry">
        <a className="map-action" href={classroomHref(course.id, legacyOrigin)}
          aria-label={`进入课堂 · ${course.title}`}>
          进入课堂 <Arrow/>
        </a>
        {native && <a href={`${legacyOrigin}/learn/${course.id}`} className="original-course">原课堂与进度</a>}
      </div>
    </article>
  </li>;
}

export function CourseMap({ legacyOrigin }: { legacyOrigin: string }) {
  return <>
    <a className="skip-link" href="#main">跳到主要内容</a>
    <header className="site-header map-header">
      <div className="shell">
        <div className="map-masthead"><Brand/><span>经济仿真课堂</span></div>
        <nav aria-label="站点导航">
          <a href="./?view=guide">使用指南</a>
          <a href="#paths">学习路径</a>
          <a href={notesLink()}>实验笔记</a>
          <a href={`${legacyOrigin}/#model-api`}>模型设置</a>
        </nav>
      </div>
    </header>
    <main className="shell course-map" id="main" tabIndex={-1}>
      <StartingPoint legacyOrigin={legacyOrigin}/>
      <section className="map-paths" aria-labelledby="paths">
        <div className="paths-heading">
          <h2 id="paths" tabIndex={-1}>学习路径</h2>
          <p>四条路径 · 十二门实验课</p>
        </div>
        <nav className="path-jumps" aria-label="跳到一条学习路径">
          {pathways.map(path => <a key={path.id} href={`#${path.id}`}>
            <PathDiagram path={path.id}/>
            <span>{path.title}</span>
            <small>{path.courses.length} 门课</small>
          </a>)}
        </nav>
        {pathways.map(path => <section key={path.id} id={path.id} className="map-path"
          aria-labelledby={`title-${path.id}`}>
          <div className="path-intro">
            <h3 id={`title-${path.id}`}>{path.title}</h3>
            <p>{path.summary}</p>
          </div>
          <ol className="map-courses">
            {path.courses.map(course => <CourseRow key={course.id} course={course} legacyOrigin={legacyOrigin}/>)}
          </ol>
        </section>)}
      </section>
    </main>
  </>;
}
