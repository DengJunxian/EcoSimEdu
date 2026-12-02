"""Walk the auction tutorial over real classroom controls, including a saved draft and note."""
import re
import sys
from playwright.sync_api import expect, sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8878"
engine = sys.argv[2] if len(sys.argv) > 2 else "chromium"
width = int(sys.argv[3]) if len(sys.argv) > 3 else 390


def walk(page):
    task = page.get_by_role("region", name="当前任务")
    def button(label):
        return page.get_by_role("button", name=label, exact=True)
    def point(label, target):
        task.get_by_role("button", name=label, exact=True).press("Enter")
        expect(target).to_be_focused()
    def guide(stage):
        link = task.get_by_role("link", name="使用指南（在新标签页打开）")
        with page.context.expect_page() as opened:
            link.click()
        guide_page = opened.value
        expect(guide_page).to_have_url(f"{base}/?view=guide#stage-{stage}")
        expect(guide_page.locator(f"#stage-{stage}")).to_be_visible()
        guide_page.close()
        page.bring_to_front()

    page.goto(base + "/?lesson=double_auction&tutorial=1")
    amount = page.get_by_label("开局限价（代币）")
    point("去填最高价", amount)
    expect(task.locator("button.primary")).to_have_text("去填最高价")
    expect(button("观察个体决策")).to_have_count(0)
    amount.fill("96")
    guide(1)
    expect(amount).to_have_value("96")
    button("退出带做").press("Enter")
    expect(amount).to_have_value("96")
    expect(page).to_have_url(base + "/?lesson=double_auction")
    button("继续带做").press("Enter")
    button("确认限价").press("Enter")
    page.reload()
    point("去猜会不会买到", button("会成交"))
    button("还不确定").press("Enter")
    expect(task.locator("button.primary")).to_have_text("观察个体决策")
    button("观察个体决策").press("Enter")

    me = page.locator("[data-actor-id='B01']")
    expect(task).to_contain_text("第一排左边")
    point("找到买家 B01", me)
    expect(button("观察群体变化")).to_have_count(0)
    expect(me).to_have_attribute("aria-pressed", "false")
    me.press("Enter")
    guide(2)
    expect(me).to_have_attribute("aria-pressed", "true")
    point("找到单步前进", button("单步前进"))
    button("单步前进").press("Enter")
    button("观察群体变化").press("Enter")
    guide(3)
    point("找到播放按钮", button("播放"))
    button("播放").press("Enter")
    point("去看后续报价", button("下一步 · 查看后续报价"))
    button("下一步 · 查看后续报价").press("Enter")
    point("找到下一阶段", button("换个规则试试"))
    button("换个规则试试").press("Enter")

    fee = page.get_by_role("slider")
    point("找到滑块", fee)
    fee.fill("6")
    point("去选预测", page.get_by_role("radio").first)
    page.get_by_role("radio", name="减少").check()
    point("找到运行按钮", button("运行并验证"))
    button("运行并验证").press("Enter")
    original = page.locator("[name='baselineEvent']")
    revised = page.locator("[name='comparisonEvent']")
    point("去选两组记录", original)
    original.select_option("4")
    point("去选新规则记录", revised)
    revised.select_option("4")
    rule = page.locator("[name='rule']")
    point("去写行动规则", rule)
    sentence = "B01 先报限价，卖家的报价与它相遇后，按在簿订单的价格结算。"
    rule.fill(sentence)
    guide(4)
    expect(rule).to_have_value(sentence)
    page.reload()
    expect(rule).to_have_value(sentence)
    expect(original).to_have_value("4")
    for hint, name, answer in [
        ("去写计算过程", "calculation", "我比较了两条事件记录，并核对了成交件数。"),
        ("去写两组对照", "difference", "新规则下买卖双方都需要支付手续费。"),
        ("去写新情形的判断", "hypothesis", "如果新买家的限价不足以覆盖费用，这笔买卖可能无法成交。"),
    ]:
        field = page.locator(f"[name='{name}']")
        point(hint, field)
        field.fill(answer)
    point("找到保存按钮", button("保存解释"))
    button("保存解释").press("Enter")
    expect(page.get_by_text("你已完成双向拍卖带做。", exact=True)).to_be_visible()
    practice = page.get_by_role("link", name="做本课独立练习")
    point("找到独立练习", practice)
    expect(practice).to_have_attribute("href", re.compile(r"activity=independent"))
    page.reload()
    expect(task.get_by_role("button", name="找到独立练习")).to_be_visible()
    rule.fill(sentence + " 我又查了一次原报价。")
    expect(page.get_by_text("你已完成双向拍卖带做。", exact=True)).to_have_count(0)
    expect(practice).to_have_count(0)
    point("找到保存按钮", button("保存解释"))
    page.reload()
    expect(task.get_by_role("button", name="找到保存按钮")).to_be_visible()
    button("保存解释").press("Enter")
    expect(page.get_by_text("你已完成双向拍卖带做。", exact=True)).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")


with sync_playwright() as playwright:
    browser = getattr(playwright, engine).launch(**({"channel": "chrome"} if engine == "chromium" else {}))
    page = browser.new_page(viewport={"width": width, "height": 840}, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    walk(page)
    assert not errors, errors
    browser.close()
    print(f"{engine} {width}px: auction tutorial, guide return, resume, explanation and independent-practice handoff passed")
