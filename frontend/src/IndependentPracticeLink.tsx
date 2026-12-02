import { courseLink, notesLink, type CourseRef } from "./learning-store.ts";

const topics: Record<string, string> = {
  double_auction: "用一笔新成交分别算出买家、卖家和平台各得多少。",
  svb_run: "换一组提款数字，算出银行付了多少、还欠多少，并核对账面权益。",
  schelling_segregation: "邻居搬走后，给留在原地的住户重新数一遍邻居。",
  school_matching: "一名学生被首选学校拒绝，沿着志愿表找出下一轮的申请。",
  lemons_market: "给二手货换一个报价，逐件判断哪些卖家还愿意卖。",
  information_cascade: "把公开信息和一个人私下得到的线索放在一起，算出他的判断。",
  public_goods: "从四个人的贡献和公共池的分配，算出其中一人的最终收益。",
  commons_governance: "先扣掉这期实际取走的资源，再计算再生后还剩多少。",
  carbon_market: "比较两家工厂各自承担的减排量，找出成本最低的分法。",
  beer_game: "核对上周未到的货、本周下单和到货，算出还有几件在路上。",
  gamestop: "读一条消息从被看见、引发买单到实际成交的记录，找出成交量的证据。",
  flash_crash: "盘口先后出现成交、撤单和新报价，算出还剩多少可成交的数量。",
};

export function IndependentPracticeLink({ course, legacyOrigin, noteId }: { course: CourseRef; legacyOrigin: string; noteId?: string }) {
  const { caseId, market } = course;
  if (!Object.hasOwn(topics, caseId)) return null;
  const query = new URLSearchParams({ activity: "independent" });
  if (market) query.set("market", market);
  const returnUrl = new URL(noteId ? notesLink(noteId) : courseLink(course), location.href);
  const fragment = new URLSearchParams({ from: returnUrl.href });
  return <p><strong>换一组数据试试</strong>　{topics[caseId]}{" "}
    <a href={`${legacyOrigin}/learn/${encodeURIComponent(caseId)}?${query}#${fragment}`}>做本课独立练习</a>
  </p>;
}
