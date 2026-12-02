"""Exercise the student-facing SVB lesson using only built static assets."""
import json
from pathlib import Path
import sys

from chart_probe import click_turning_point
from playwright.sync_api import expect, sync_playwright


base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8878"
engine = sys.argv[2] if len(sys.argv) > 2 else "chromium"


def walk(page):
    page.goto(base + "/?lesson=svb_run")
    heading = page.get_by_role("heading", level=1)
    expect(heading).to_have_text("银行有资产，工资款为什么还没到账？")
    expect(page.get_by_text("本次工资款", exact=True)).to_be_visible()
    expect(page.get_by_text("19 资金单位", exact=True)).to_be_visible()
    expect(page.get_by_text("储户、金额和轮次来自教学模型", exact=False)).to_be_visible()
    expect(page.locator(".lesson-prompt")).to_contain_text("4.87 亿美元")
    expect(page.locator(".lesson-prompt")).to_contain_text("公司现金及现金等价物的约 26%")
    expect(page.locator(".lesson-prompt")).to_contain_text("虚构企业 D01")
    terms = page.locator(".beginner-terms")
    terms.locator("summary").press("Enter")
    expect(terms.locator("dt")).to_have_text(["银行现金", "银行权益"])
    expect(terms.locator("dd").last).to_contain_text("100 万元")
    terms.locator("summary").press("Enter")
    expect(page.get_by_role("region", name="微观个体画布")).to_have_count(0)
    expect(page.get_by_role("slider")).to_have_count(0)
    page.get_by_text("查看历史来源", exact=True).press("Enter")
    expect(page.get_by_role("link", name="美联储《硅谷银行监管复盘》", exact=False)).to_be_visible()
    expect(page.get_by_role("link", name="Roku 向 SEC 提交的 Form 8-K", exact=False)).to_have_attribute(
        "href", "https://www.sec.gov/Archives/edgar/data/1428439/000142843923000010/wk-20230310.htm"
    )
    page.get_by_text("查看历史来源", exact=True).press("Enter")

    page.get_by_role("button", name="第一轮提交", exact=True).press("Enter")
    unsure = page.viewport_size["width"] < 760
    page.get_by_role("button", name="还不确定" if unsure else "提交申请时", exact=True).press("Enter")
    page.get_by_role("button", name="观察个体决策").press("Enter")
    expect(heading).to_have_text("追踪个体决策")
    expect(heading).to_be_focused()
    board = page.get_by_role("region", name="微观个体画布")
    nodes = board.locator("svg").get_by_role("button")
    expect(nodes).to_have_count(30)
    assert nodes.evaluate_all("nodes => nodes.every(n => n.getAttribute('aria-label').startsWith(n.querySelector('text').textContent))")
    expect(page.get_by_role("region", name="宏观指标曲线")).to_have_count(0)
    expect(page.get_by_role("slider")).to_have_count(0)
    page.get_by_role("button", name="去选参与者").press("Enter")
    expect(nodes.first).to_be_focused()
    expect(nodes.first).to_have_attribute("aria-pressed", "false")
    board.get_by_role("button", name="你 · D01 企业", exact=False).press("Enter")
    inspector = page.get_by_role("complementary", name="个体决策透视")
    expect(inspector).to_contain_text("存款 45")
    if page.viewport_size["width"] < 760:
        board.get_by_role("link", name="查看 D01 的行动依据").press("Enter")
        expect(inspector).to_be_focused()
    clock = page.get_by_role("group", name="时间轴")
    expect(clock.get_by_role("button")).to_have_count(4)
    page.get_by_role("button", name="找到单步前进").press("Enter")
    expect(clock.get_by_role("button", name="单步前进")).to_be_focused()
    expect(page.get_by_role("button", name="观察群体变化")).to_be_disabled()
    clock.get_by_role("button", name="单步前进").press("Enter")
    prediction = page.get_by_role("region", name="核对入场预测")
    expect(prediction).to_contain_text("D01 在第 1 轮提出申请")
    expect(prediction).to_contain_text("你刚才还不确定" if unsure else "你猜的是交申请的那一刻")
    expect(prediction).to_contain_text("银行实际付给 D01 19 个资金单位")
    expect(inspector).to_contain_text("D01 到账 19")
    page.get_by_role("button", name="后退一步").press("Enter")
    expect(inspector).to_contain_text("存款 45")
    expect(prediction).to_have_count(0)
    clock.get_by_role("button", name="单步前进").press("Enter")
    board.get_by_role("button", name="第 31–60 位", exact=True).press("Enter")
    expect(nodes).to_have_count(30)
    board.get_by_role("button", name="储户 D60", exact=False).press("Enter")
    expect(inspector.get_by_role("heading", name="储户 D60")).to_be_visible()
    page.get_by_role("button", name="观察群体变化").press("Enter")

    expect(heading).to_have_text("从个体看总体")
    macro = page.get_by_role("region", name="宏观指标曲线")
    expect(macro.locator("canvas")).to_be_visible()
    guide = macro.get_by_text("第一次读这张图？", exact=True)
    guide.press("Enter")
    expect(macro.get_by_text("从左往右看", exact=False)).to_contain_text("0 表示实际记录为零")
    guide.press("Enter")
    clock.get_by_role("button", name="播放").click()
    expect(page.locator(".turning-point")).to_contain_text("待付 107")
    expect(clock.get_by_role("button", name="暂停")).to_be_disabled()
    expect(page.locator('[data-financial-move="down"]')).to_have_text("-1")
    expect(page.locator('[data-financial-move="down"]')).to_have_css("color", "rgb(20, 98, 71)")
    expect(macro.locator(".bank-readout div").filter(has_text="银行权益")).to_contain_text("155")
    expect(board.locator(".actor-contributor").first).to_be_visible()
    expect(page.get_by_role("slider")).to_have_count(0)
    page.get_by_text("核对本轮银行账表", exact=True).press("Enter")
    expect(page.get_by_text("待付 = 累计申请", exact=False)).to_be_visible()

    board.get_by_role("button", name="储户 D02", exact=False).press("Enter")
    expect(inspector).to_contain_text("去掉已见邻居项便低于阈值")
    inspector.get_by_role("button", name="查看 D01 的第 1 轮申请").press("Enter")
    expect(board.get_by_text("第 1 轮", exact=True)).to_be_visible()
    expect(inspector).to_contain_text("D01 到账 19")
    click_turning_point(macro.locator("canvas"))
    expect(board.get_by_text("第 2 轮", exact=True)).to_be_visible()

    clock.get_by_role("button", name="单步前进").press("Enter")
    expect(board.get_by_text("第 3 轮", exact=True)).to_be_visible()
    board.get_by_role("button", name="你 · D01 企业", exact=False).press("Enter")
    expect(inspector).to_contain_text("上轮待付 107")
    expect(inspector).to_contain_text("其他信号已足以达到阈值")
    trace = page.locator(".actor-trace")
    trace.locator("summary").press("Enter")
    points = trace.get_by_role("combobox", name="定位相关时点")
    assert points.locator("option").evaluate_all(
        "(options) => options.every(o => !o.value || Number(o.value) <= 3)"
    )
    points.select_option("1")
    expect(trace).to_contain_text("D01 到账 19")
    expect(trace).to_contain_text("待付金额 +19 资金单位")
    expect(trace).to_contain_text("待付金额 -19 资金单位")
    expect(board.get_by_text("第 1 轮", exact=True)).to_be_visible()
    page.get_by_role("combobox", name="追踪指标").select_option("cash")
    expect(macro.get_by_role("heading", name="银行现金")).to_be_visible()
    expect(trace).to_contain_text("同一时点的银行现金")
    points.select_option("3")
    expect(inspector.get_by_role("heading", name="你 · D01 企业")).to_be_visible()
    trace.locator("summary").press("Enter")
    inspector.get_by_role("button", name="查看影响决策的第 2 轮指标").press("Enter")
    expect(page.locator(".turning-point")).to_contain_text("权益为 155")
    page.get_by_text("从指标数值反查事件", exact=True).press("Enter")
    expect(page.get_by_role("button", name="定位第 4 轮")).to_have_count(0)
    page.get_by_role("button", name="换个规则试试").press("Enter")

    expect(heading).to_have_text("换个规则再试一次")
    expect(page.get_by_role("heading", name="为什么用同一个随机种子？")).to_be_visible()
    run = page.get_by_role("button", name="运行并验证")
    expect(run).to_be_disabled()
    page.get_by_role("button", name="找到滑块").press("Enter")
    expect(page.get_by_role("slider")).to_be_focused()
    page.get_by_role("slider").fill("400")
    expect(run).to_be_disabled()
    page.get_by_role("button", name="去选预测").press("Enter")
    expect(page.get_by_role("radio").first).to_be_focused()
    expect(page.get_by_role("radio").first).not_to_be_checked()
    page.get_by_role("radio", name="增加").check()
    run.press("Enter")
    result = page.get_by_role("region", name="改规则后，结果怎样？")
    expect(result.get_by_role("heading", name="改规则后，结果怎样？")).to_be_focused()
    assert result.locator("xpath=following::section[@aria-labelledby='explanation-heading']").count() == 1
    expect(result.get_by_text("原预测：增加。实际：减少。", exact=False)).to_be_visible()
    expect(result).to_contain_text("97 − 257 = -160 资金单位")
    expect(result).to_contain_text("负数表示换规则后的数值更低")
    expect(result.get_by_text("期末待付金额 257 资金单位")).to_be_visible()
    expect(result.get_by_text("期末待付金额 97 资金单位")).to_be_visible()
    expect(result.get_by_text("期末银行权益 -120 资金单位")).to_be_visible()
    expect(result.locator("canvas")).to_have_count(2)
    form = page.locator(".studio-explanation")
    form.get_by_label("原规则下的记录").select_option("2")
    preview = form.locator(".evidence-preview")
    preview.locator("summary").press("Enter")
    row = preview.get_by_role("row").filter(has_text="待付金额")
    expect(row.get_by_role("cell")).to_have_text(["0", "107"])
    with page.expect_download() as downloaded:
        form.get_by_role("button", name="导出两次运行").press("Enter")
    work = json.loads(Path(downloaded.value.path()).read_text())
    left, right = work["observations"]
    assert work["caseIdentity"] == "历史事件" and [x["policy"]["setting"] for x in (left, right)] == [0, 400]
    events = left["events"][2]["actions"]
    assert sum(e["deltas"].get("queued", 0) for e in events) == 107
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")


with sync_playwright() as playwright:
    browser = getattr(playwright, engine).launch(**({"channel": "chrome"} if engine == "chromium" else {}))
    for width in (1180, 390):
        page = browser.new_page(viewport={"width": width, "height": 920}, reduced_motion="reduce")
        errors, unexpected = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))

        def local_only(route):
            url = route.request.url
            if url.startswith(base + "/") and "/api/" not in url and route.request.method == "GET":
                route.continue_()
            else:
                unexpected.append(url)
                route.abort()

        page.route("**/*", local_only)
        walk(page)
        assert not errors and not unexpected, (errors, unexpected)
        print(f"{engine} {width}px: inputs, queue, both directions of trace, and fixed-seed policy verified")
        page.close()
    browser.close()
