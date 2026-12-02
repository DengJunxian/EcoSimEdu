import type { Session } from "./lesson.ts";

export function SvbReview({ session }: { session: Session }) {
  if (session.stage !== 2 || !session.run) return null;
  const frames = session.run.frames.slice(0, session.cursor + 1);
  const application = frames.find(frame => frame.events.some(event => event.actorId === "D01" && event.kind === "request"));
  if (!application) return null;
  const paymentFrame = frames.find(frame => frame.events.some(event => event.actorId === "D01" && event.kind === "payment"));
  const payment = paymentFrame?.events.find(event => event.actorId === "D01" && event.kind === "payment");
  return <section className="prediction-review" aria-label="核对入场预测">
    <h2>银行什么时候把钱付出去了？</h2>
    <p>{session.choices[1] === "at-request" ? "你猜的是交申请的那一刻。看看银行当时记下了什么。" :
      session.choices[1] === "at-payment" ? "你猜的是实际支付时。对照下面两笔记录，看看钱在哪一步离开银行。" :
      "你刚才还不确定。先找到这家公司的申请，再找银行付钱的记录。"}</p>
    <p>D01 在第 {application.tick} 轮提出申请。银行先把这笔工资款记为待付。
      {payment && paymentFrame ? `第 ${paymentFrame.tick} 轮，银行实际付给 D01 ${payment.deltas.paid} 个资金单位。付出的这部分才从银行现金和公司的存款余额里扣掉。` :
        (session.cursor < session.run.frames.length - 1 ? "看到这里，D01 还没收到钱。可以再往前走一轮。" : "到这一轮结束，仍没有 D01 收到钱的记录。")}
    </p>
  </section>;
}
