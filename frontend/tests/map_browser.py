"""Verify that the map loads offline and opens the published classrooms."""
import json
from pathlib import Path
import sys

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[2]
cases = json.loads((ROOT / "cases/catalog.json").read_text())
base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8878"
legacy = sys.argv[2] if len(sys.argv) > 2 else "http://127.0.0.1:8877"
engine = sys.argv[3] if len(sys.argv) > 3 else "chromium"


def opening(case_id):
    scenes = json.loads((ROOT / f"cases/{case_id}/lesson-v2.json").read_text())["scenes"]
    return scenes[0]["title"]


with sync_playwright() as playwright:
    browser = getattr(playwright, engine).launch(**({"channel": "chrome"} if engine == "chromium" else {}))
    for width in (1180, 390):
        page = browser.new_page(viewport={"width": width, "height": 844}, reduced_motion="reduce")
        allow_legacy = False
        rejected, errors, requests = [], [], []
        page.on("pageerror", lambda error: errors.append(str(error)))

        def rules(route):
            url = route.request.url
            requests.append(url)
            if route.request.method == "GET" and (url.startswith(base + "/") and "/api/" not in url
                    or allow_legacy and url.startswith(legacy + "/")):
                route.continue_()
            else:
                rejected.append(url)
                route.abort()

        page.route("**/*", rules)
        page.goto(base + "/")
        expect(page.get_by_role("heading", level=1)).to_have_text("从一笔交易，看见经济系统")
        guide = page.get_by_role("link", name="使用指南", exact=True)
        expect(guide).to_have_attribute("href", "./?view=guide")
        tutorial = page.get_by_role("link", name="跟着教程学", exact=True)
        expect(tutorial).to_have_attribute("href", "?lesson=double_auction&tutorial=1")
        expect(page.locator(".map-start-actions .primary")).to_have_text("跟着教程学")
        expect(tutorial).to_be_in_viewport()
        expect(page.get_by_role("link", name="从双向拍卖开始")).to_be_in_viewport()
        expect(page.locator(".map-path")).to_have_count(4)
        expect(page.get_by_role("article")).to_have_count(12)
        for case_id in cases:
            case = json.loads((ROOT / f"cases/{case_id}/case.json").read_text())
            expect(page.locator(f"#lesson-{case_id} .course-title span")).to_have_text(case["identity_label"])
        assert page.locator(".map-feature img").evaluate("photo => photo.complete && photo.naturalWidth > 0")
        assert not any("Classroom" in url or "MetricChart" in url for url in requests), requests
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")

        page.keyboard.press("Alt+Tab" if engine == "webkit" else "Tab")
        skip = page.get_by_role("link", name="跳到主要内容")
        expect(skip).to_be_focused()
        skip.press("Enter")
        expect(page.locator("main")).to_be_focused()
        primer = page.get_by_text("试做一道二手书报价题", exact=True)
        first_example = page.get_by_text("假设只有你和一位卖家。", exact=False)
        expect(first_example).to_be_hidden()
        primer.press("Enter")
        expect(first_example).to_be_visible()
        warmup = page.locator(".map-primer")
        result = warmup.get_by_role("status")
        expect(result).to_be_empty()
        lower_offer = warmup.get_by_role("button", name="报 22 元")
        lower_offer.press("Enter")
        lower_offer.hover()
        expect(lower_offer).to_have_css("background-color", "rgb(24, 89, 75)")
        expect(result).to_contain_text("这两张报价还不能成交")
        warmup.get_by_role("button", name="报 27 元").press("Enter")
        expect(result).to_contain_text("按先挂出的 25 元成交")
        expect(warmup.get_by_role("button", name="报 22 元")).to_have_attribute("aria-pressed", "false")
        expect(warmup).to_contain_text("还不确定")
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        primer.press("Enter")
        expect(first_example).to_be_hidden()
        guide.press("Enter")
        expect(page).to_have_url(base + "/?view=guide")
        warmup_link = page.get_by_role("link", name="试试二手书报价")
        page.locator("details").filter(has=page.locator('a[href="./#warmup"]')).locator("summary").press("Enter")
        warmup_link.press("Enter")
        expect(lower_offer).to_be_focused()
        expect(lower_offer).to_be_in_viewport(ratio=1)
        page.reload()
        expect(lower_offer).to_be_focused()
        expect(lower_offer).to_be_in_viewport(ratio=1)
        expect(result).to_be_empty()
        lower_offer.press("Enter")
        warmup.get_by_role("link", name="进入双向拍卖课堂").press("Enter")
        expect(page.get_by_role("heading", level=1)).to_have_text("你的报价会以什么价格成交？")
        expect(page.get_by_label("开局限价（代币）")).to_be_visible()
        page.goto(base + "/")
        expect(page.get_by_role("link", name="继续上次学习")).to_have_count(0)
        tutorial.press("Enter")
        task = page.get_by_role("region", name="当前任务")
        task.get_by_role("button", name="去填最高价").press("Enter")
        price = page.get_by_label("开局限价（代币）")
        expect(price).to_be_focused()
        price.fill("96")
        page.get_by_role("button", name="确认限价", exact=True).press("Enter")
        expect(task.get_by_role("button", name="去猜会不会买到")).to_be_visible()
        page.goto(base + "/")
        resume = page.get_by_role("link", name="继续上次学习", exact=True)
        expect(resume).to_have_attribute("href", "?lesson=double_auction&tutorial=1")
        resume.press("Enter")
        expect(task.get_by_role("button", name="去猜会不会买到")).to_be_visible()
        page.goto(base + "/")
        page.get_by_role("navigation", name="跳到一条学习路径").get_by_role(
            "link", name="复杂系统与宏观金融传导").press("Enter")
        assert page.evaluate("location.hash") == "#transmission"

        svb = page.get_by_role("article", name="硅谷银行挤兑")
        svb.get_by_text("先理解 存量与流量、流动性与权益").press("Enter")
        expect(svb.get_by_text("余额对应一个时点，流量对应一个区间。", exact=False)).to_be_visible()
        svb.get_by_role("link", name="啤酒游戏").press("Enter")
        assert page.evaluate("location.hash") == "#lesson-beer_game"
        expect(svb.get_by_role("link", name="原课堂与进度")).to_have_attribute("href", f"{legacy}/learn/svb_run")
        svb.get_by_role("link", name="进入课堂 · 硅谷银行挤兑").press("Enter")
        expect(page.get_by_role("heading", level=1)).to_have_text("银行有资产，工资款为什么还没到账？")
        page.get_by_role("link", name="学习路径", exact=True).press("Enter")
        expect(page.get_by_role("article")).to_have_count(12)
        assert all(url.startswith(base + "/") for url in requests), requests

        page.get_by_role("link", name="摄影与许可").press("Enter")
        expect(page.get_by_role("heading", name="硅谷银行总部入口")).to_be_visible()
        expect(page.get_by_role("link", name="CC BY-SA 4.0")).to_be_visible()
        page.get_by_role("link", name="返回课程地图").press("Enter")
        page.get_by_role("link", name="扮演企业财务负责人，从提款申请追到银行的待付队列。").press("Enter")
        expect(page.get_by_role("heading", level=1)).to_have_text("银行有资产，工资款为什么还没到账？")
        page.get_by_role("button", name="第一轮提交", exact=True).click()
        page.goto(base + "/")
        expect(page.locator(".map-resume")).to_contain_text("接下来猜一猜会发生什么")
        expect(page.locator(".map-start-actions .primary")).to_have_text("继续上次学习")
        expect(guide).to_be_in_viewport()
        expect(tutorial).to_have_attribute("href", "?lesson=double_auction&tutorial=1")
        expect(resume).to_have_attribute("href", "?lesson=svb_run")
        resume.press("Enter")
        expect(page.get_by_role("button", name="实际支付时", exact=True)).to_be_visible()
        page.goto(base + "/")

        if width == 1180:
            allow_legacy = True
            for case_id in cases:
                card = page.locator(f"#lesson-{case_id}")
                card.get_by_role("link", name="原课堂与进度", exact=True).click()
                expect(page).to_have_url(f"{legacy}/learn/{case_id}?scene=intro")
                expect(page.get_by_role("heading", level=1)).to_have_text(opening(case_id))
                page.goto(base + "/")
            page.get_by_role("link", name="进入课堂 · 双向拍卖", exact=True).click()
            expect(page.get_by_role("heading", level=1)).to_have_text("你的报价会以什么价格成交？")
            page.goto(base + "/")
            page.get_by_role("link", name="实验笔记").click()
            expect(page).to_have_url(f"{base}/?view=notes")
            expect(page.get_by_role("heading", name="实验笔记")).to_be_visible()
            page.get_by_role("link", name="原版实验笔记与学习记录").click()
            expect(page).to_have_url(f"{legacy}/notes")
            expect(page.get_by_role("heading", name="实验笔记")).to_be_visible()
            page.goto(base + "/")
            page.get_by_role("link", name="模型设置").press("Enter")
            expect(page).to_have_url(f"{legacy}/#model-api")
            expect(page.get_by_label("API 密钥")).to_have_attribute("type", "password")
        assert not errors and not rejected, (errors, rejected)
        print(f"{engine} {width}px: offline map, concepts, and progressive classroom" +
              (", twelve existing classrooms and notes" if width == 1180 else ""))
        page.close()
    browser.close()
