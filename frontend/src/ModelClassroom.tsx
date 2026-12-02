import { Studio } from "./Studio";
import { observedPrediction, type MigratedLesson } from "./models/course-lesson.ts";

export function ModelClassroom({ lesson }: { lesson: MigratedLesson }) {
  const setup = lesson.decisions[0], prediction = lesson.decisions[1];
  return <Studio lesson={lesson} review={(session, send) => {
    if (!session.run) return null;
    const choice = "options" in setup ? setup.options.find(option => option.id === session.choices[0]) : undefined;
    const guess = "options" in prediction ? prediction.options.find(option => option.id === session.choices[1]) : undefined;
    const evidence = observedPrediction(lesson, session.run, session.choices[0], session.cursor);
    const unsure = guess?.id === "prediction-unknown";
    return <details className="trace-details prediction-review">
      <summary>{evidence ? `看看事件 ${evidence.tick}，和你猜的一样吗？` : "我刚才是怎么猜的？"}</summary>
      <p>你选择了「{choice?.label}」。{prediction.prompt}</p>
      <p>{unsure ? "你当时还不确定。" : `你当时猜「${guess?.label}」。`}</p>
      {evidence ? <>
        <p><strong>事件 {evidence.tick}</strong> · {evidence.observation}</p>
        <p>{evidence.supportedChoice && (unsure ? "现在可以用这条记录来判断。" :
          evidence.supportedChoice === guess?.id ? "这次发生的事和你猜的一样。" : "这次发生的事和你猜的不同。")}{evidence.reading}</p>
        {session.stage === 3 && evidence.tick !== session.cursor && <button className="text-button" onClick={() =>
          send({ type: "locate", tick: evidence.tick, actorId: evidence.actorId, metricId: lesson.teaching.target })}>
          回到事件 {evidence.tick}
        </button>}
      </> : <p>{session.cursor === session.run.frames.length - 1 ? "看到最后，也没有遇到能验证这个猜想的事。" :
        "回放到这里，还没有看到可核对的记录。"}{lesson.teaching.predictionReview.cue}</p>}
    </details>;
  }}/>;
}
