import { useEffect, useState } from "react";
import { Brand } from "./Brand";
import { courseLink, courseProgress, notesLink } from "./learning-store.ts";
import "./first-lesson-guide.css";

const auction = { caseId: "double_auction" };
const tutorialHref = courseLink(auction, { tutorial: "1" });
const steps = [
  { title: "给书报个价", action: "在「开局限价」填你最多肯付多少代币，点「确认限价」。猜猜收盘前能不能买到，再点「观察个体决策」。拿不准就选「还不确定」。",
    look: "这个价格是你给自己定的上限。有没有人愿意卖给你，还要看市场里的卖家怎么报价。" },
  { title: "找到自己的买单", action: "点第一排最左边写着「你」的圆点，那就是买家 B01。点「单步前进」，让市场只走一个事件。想再看一遍就点「后退一步」。",
    look: "看看这一刻出现的是报价还是成交。看过一个人的行动后，点「观察群体变化」。" },
  { title: "看一笔买卖怎样影响大家", action: "点「播放」，到关键变化时回放会停下来。找出参与成交的买家和卖家，看看谁先报价，再往后看一条报价。",
    look: "看看后来的买家参考了哪笔成交价，再看全市场一共卖出了几本书。准备好后点「换个规则试试」。" },
  { title: "改一次收费，留下你的发现", action: "移动手续费滑块，猜成交量会增加、减少还是不变，点「运行并验证」。对照两次收盘时各卖了几本书。",
    look: "在「用自己的话说说发生了什么」里，两组各选一条记录，照着问题写下观察，再点「保存解释」。想检验自己会不会，就点「做本课独立练习」。" },
];

export default function FirstLessonGuide() {
  const [checkpoint, setCheckpoint] = useState<ReturnType<typeof courseProgress>>();
  useEffect(() => {
    function refresh() {
      try { setCheckpoint(courseProgress(localStorage, auction)); } catch { setCheckpoint(undefined); }
    }
    function findStage() {
      if (/^#stage-[1-4]$/.test(location.hash)) {
        const heading = document.getElementById(location.hash.slice(1));
        heading?.focus({ preventScroll: true });
        heading?.scrollIntoView({ block: "start" });
      }
    }
    refresh();
    findStage();
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("hashchange", findStage);
    return () => {
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("hashchange", findStage);
    };
  }, []);

  return <>
    <a className="skip-link" href="#guide-main">跳到主要内容</a>
    <header className="site-header guide-header"><div className="shell">
      <Brand/><nav aria-label="指南导航"><a href="./">课程地图</a><a href={notesLink()}>实验笔记</a></nav>
    </div></header>
    <main className="shell first-guide" id="guide-main" tabIndex={-1}>
      <div className="guide-opening">
        <div>
          <h1>第一次上课：<br/>跟着做一笔买卖</h1>
          <p>你是买家 B01，想买一本二手教材。在双向拍卖里，买家和卖家都能报价。先出一个你愿意付的价，最后看看收取手续费后，整个市场卖出了几本书。</p>
          <div className="guide-actions">
            <a className="primary guide-start" href={tutorialHref}>{checkpoint ? "继续我的第一课" : "开始我的第一课"}</a>
            <a className="guide-download" href="./guides/first-lesson.pdf" download="第一次上课-学生操作手册.pdf">下载两页操作手册（PDF）</a>
          </div>
          {checkpoint && <p className="guide-checkpoint">上次学到第 {checkpoint.stage} 步「{steps[checkpoint.stage - 1].title}」。</p>}
        </div>
        <figure className="guide-example">
          <img src="./images/tutorial-auction-board.webp" width="580" height="335"
            alt="双向拍卖的参与者画面。第一排最左边写着「你」的圆点已选中，旁边是 B02 和 B03。"/>
          <figcaption>第二步会用到这张图。「你」是买家 B01，S 开头的编号是卖家。</figcaption>
        </figure>
      </div>
      <section className="guide-sequence" aria-labelledby="guide-steps">
        <div className="guide-section-header"><h2 id="guide-steps">上课时怎么操作</h2>
          <button type="button" className="text-button" onClick={() => window.print()}>打印或存为 PDF</button>
        </div>
        <ol>{steps.map((step, index) => <li key={step.title}>
          <span aria-hidden="true" className="guide-number">{index + 1}</span>
          <div><h3 id={`stage-${index + 1}`} tabIndex={-1}>{step.title}</h3><p>{step.action}</p><p>{step.look}</p></div>
        </li>)}</ol>
      </section>
      <section className="guide-questions" aria-labelledby="guide-help">
        <h2 id="guide-help">卡住了怎么办？</h2>
        <details><summary>我还没弄懂报价，可以先试一次吗？</summary><p>打开二手书热身，同一本书可以试两种报价。热身可以重做，课堂会保留你在正式实验里自己的选择。<a href="./#warmup">试试二手书报价</a></p></details>
        <details><summary>按钮是灰色的，现在该点哪里？</summary><p>看课堂标题下面的提示，点提示旁的按钮就能找到要操作的位置。例如，先选一个参与者，再让时间向前走一步，就可以看全体的变化。</p></details>
        <details><summary>今天学不完，下次从哪里继续？</summary><p>用同一个浏览器打开同一个课堂地址，在课程地图点「继续上次学习」。解释写到一半会存成草稿；点过「保存解释」后，可以在「实验笔记」里找回。</p></details>
      </section>
    </main>
  </>;
}
