import json
import re
from pathlib import Path
from urllib.parse import urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright


CASES = Path(__file__).resolve().parents[2] / "cases"


def test_every_practice_link_opens_the_published_independent_item(local_app, launch_education_browser):
    with sync_playwright() as playwright:
        browser = launch_education_browser(playwright)
        page = browser.new_page()
        for case_id in json.loads((CASES / "catalog.json").read_text()):
            pack = json.loads((CASES / case_id / "learning-v3.json").read_text())
            items = {item["id"]: item for item in pack["items"] if item["assessment_role"] == "independent"}
            activity = next(row for row in pack["activities"] if row["phase"] == "explain" and row["content_ref"] in items)
            page.goto(f"{local_app}/learn/{case_id}?activity=independent")
            task = page.get_by_role("region", name="课堂练习")
            expect(task.get_by_role("group", name=items[activity["content_ref"]]["prompt"], exact=True)).to_be_visible()
            expect(task.get_by_role("button", name="提交作答")).to_be_enabled()
            expect(task.get_by_text("上次作答已保存", exact=False)).to_have_count(0)
        page.goto(local_app + "/learn/double_auction?activity=independent&market=no-overlap")
        expect(page.get_by_role("link", name="返回本课实验")).to_have_attribute(
            "href", "/classroom/?lesson=double_auction&market=no-overlap")
        for target in ("javascript:alert(1)", "https://other.example/?lesson=double_auction",
                       local_app + "/settings?lesson=double_auction", local_app + "/?lesson=svb_run",
                       local_app + "/?lesson=double_auction&redirect=elsewhere"):
            page.goto(local_app + "/learn/double_auction?activity=independent#" + urlencode({"from": target}))
            expect(page.get_by_role("link", name="返回上一页")).to_have_count(0)
            expect(page.get_by_role("link", name="返回本课实验")).to_have_attribute(
                "href", "/classroom/?lesson=double_auction")
        browser.close()


def test_partial_explanation_resumes_and_leads_to_a_real_attempt(local_app, launch_education_browser):
    with sync_playwright() as playwright:
        browser = launch_education_browser(playwright)
        context = browser.new_context(viewport={"width": 390, "height": 844})
        page = context.new_page()
        page.goto(local_app + "/classroom/?lesson=double_auction")

        def click(name):
            page.get_by_role("button", name=name, exact=True).click()

        def compare(prediction):
            page.get_by_role("radio", name=prediction, exact=True).check()
            click("运行并验证")

        page.get_by_label("开局限价（代币）").fill("96")
        click("确认限价")
        click("不会成交")
        click("观察个体决策")
        page.get_by_role("button", name=re.compile("你 · 买家 B01")).click()
        click("单步前进")
        click("观察群体变化")
        click("快进到收盘")
        click("换个规则试试")
        page.get_by_role("slider").press("End")
        compare("减少")
        form = page.get_by_role("region", name="用自己的话说说发生了什么")
        form.get_by_label("原规则下的记录").select_option("0")
        form.get_by_label("新规则下的记录").select_option("1")
        rule = form.locator("[name=rule]")
        page.evaluate("""() => {
          const write = Storage.prototype.setItem;
          Storage.prototype.setItem = function(key, value) {
            if (key.startsWith('ecosimedu:progressive:explanation-draft:')) {
              Storage.prototype.setItem = write;
              throw new DOMException('test', 'QuotaExceededError');
            }
            return write.call(this, key, value);
          };
        }""")
        rule.fill("这是我自己留下的半句")
        expect(form.get_by_text("本浏览器未能保存草稿", exact=False)).to_be_visible()
        form.locator("[name=calculation]").fill("等待下次核对")
        expect(form.get_by_text("草稿已自动保存在本浏览器。")).to_be_visible()
        page.reload()
        expect(rule).to_have_value("这是我自己留下的半句")
        expect(form.locator("[name=calculation]")).to_have_value("等待下次核对")
        expect(form.get_by_label("原规则下的记录")).to_have_value("0")
        expect(form.get_by_label("新规则下的记录")).to_have_value("1")
        expect(form.get_by_text("已恢复上次未完成的草稿。")).to_be_visible()
        assert page.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('ecosimedu:progressive:explanation:v1:')).length") == 0
        click("再做一组对照")
        compare("增加")
        expect(rule).to_have_value("")
        rule.fill("另外一次预测的草稿")
        click("再做一组对照")
        compare("减少")
        expect(rule).to_have_value("这是我自己留下的半句")
        for field, value in {"calculation": "先读开盘和第一张报价。", "difference": "比较各轮的成交件数。",
                             "hypothesis": "核对现实中的收费规则。"}.items():
            form.locator(f"[name={field}]").fill(value)
        with page.expect_download():
            click("导出含解释的结果")
        expect(form.get_by_role("link", name="在实验笔记打开已保存的解释")).to_have_count(0)
        click("保存解释")
        expect(form.get_by_role("status")).to_contain_text("解释已保存在本浏览器")
        count_notes = "Object.keys(localStorage).filter(k=>k.startsWith('ecosimedu:progressive:explanation:v1:')).length"
        click("保存解释")
        assert page.evaluate(count_notes) == 1
        rule.fill("我修改后的解释")
        click("保存解释")
        assert page.evaluate(count_notes) == 2
        assert page.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('ecosimedu:progressive:explanation-draft:v1:')).length") == 1
        link = form.get_by_role("link", name="做本课独立练习")
        expect(link).to_have_attribute("href", re.compile(re.escape(local_app) + r"/learn/double_auction\?activity=independent#from="))
        page.reload()
        expect(link).to_be_visible()
        form.get_by_role("link", name="在实验笔记打开已保存的解释").click()
        note_url = page.url
        page.get_by_role("link", name="做本课独立练习").click()
        page.get_by_role("link", name="返回上一页").click()
        expect(page).to_have_url(note_url)
        # A separate origin and a fresh tab have neither the original storage nor back history.
        href = page.get_by_role("link", name="做本课独立练习").get_attribute("href")
        fresh = page.context.new_page()
        fresh.goto(href.replace(urlsplit(local_app).hostname, "localhost", 1))
        expect(fresh.get_by_role("link", name="返回上一页")).to_have_attribute("href", note_url)
        fresh.get_by_role("link", name="返回上一页").click()
        expect(fresh.get_by_text("我修改后的解释")).to_be_visible()
        fresh.close()
        page.get_by_role("link", name="做本课独立练习").click()
        task = page.get_by_role("region", name="课堂练习")
        for label, value in {"买方剩余": 6, "卖方剩余": 9, "平台收入": 6, "三方合计": 21}.items():
            task.get_by_label(f"{label}（代币）").fill(str(value))
        task.get_by_role("button", name="提交作答").click()
        expect(task.get_by_text("首次无本题帮助。", exact=True)).to_be_visible()
        page.reload()
        expect(task.get_by_text("上次作答已保存 · 首次无本题帮助", exact=True)).to_be_visible()
        expect(task.get_by_role("heading", name="核对正确")).to_be_visible()
        for label, value in {"买方剩余": 6, "卖方剩余": 9, "平台收入": 6, "三方合计": 21}.items():
            expect(task.get_by_label(f"{label}（代币）")).to_have_value(str(value))
        expect(task.locator("summary")).to_have_text("查看本课尝试（1）")
        task.get_by_role("button", name="还不确定").click()
        expect(task.get_by_text("已见同题反馈。", exact=True)).to_be_visible()
        browser.close()
