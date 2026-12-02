import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def test_first_time_guide_leads_to_the_buyers_first_decision_and_retains_it(local_app, launch_education_browser):
    with sync_playwright() as playwright:
        browser = launch_education_browser(playwright)
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.goto(local_app)
        guide = page.get_by_role("link", name="第一次使用指南", exact=True)
        expect(guide).to_be_in_viewport()
        guide.click()
        expect(page).to_have_url(local_app + "/classroom/?view=guide")
        expect(page.get_by_role("heading", name=re.compile(r"第一次上课：\s*跟着做一笔买卖"), level=1)).to_be_visible()
        with page.expect_download() as download:
            page.get_by_role("link", name="下载两页操作手册（PDF）").click()
        assert download.value.suggested_filename == "第一次上课-学生操作手册.pdf"
        handout = Path(__file__).resolve().parents[2] / "frontend/public/guides/first-lesson.pdf"
        assert Path(download.value.path()).read_bytes() == handout.read_bytes()
        page.get_by_role("link", name="开始我的第一课", exact=True).click()
        expect(page).to_have_url(local_app + "/classroom/?lesson=double_auction&tutorial=1")
        page.get_by_label("开局限价（代币）").fill("96")
        page.get_by_role("button", name="确认限价").click()
        page.goto(local_app)
        page.get_by_role("link", name="第一次使用指南", exact=True).click()
        page.get_by_role("link", name="继续我的第一课", exact=True).click()
        expect(page.get_by_text("开局限价 96 代币", exact=True)).to_be_visible()
        expect(page.get_by_role("button", name="还不确定", exact=True)).to_be_visible()
        browser.close()


def test_student_home_opens_same_origin_classroom_and_preserves_its_return_path(local_app, launch_education_browser):
    with sync_playwright() as playwright:
        browser = launch_education_browser(playwright)
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.goto(local_app)
        page.get_by_role("link", name="进入渐进课堂").click()
        expect(page).to_have_url(local_app + "/classroom/")
        expect(page.locator(".map-feature img")).to_be_visible()
        assert page.locator(".map-feature img").evaluate("async img => { await img.decode(); return img.naturalWidth > 0 }")
        page.get_by_role("link", name="扮演企业财务负责人，从提款申请追到银行的待付队列。").click()
        expect(page.get_by_role("heading", level=1)).to_contain_text("工资款")
        page.get_by_role("button", name="第一轮提交", exact=True).click()
        page.get_by_role("link", name="学习路径", exact=True).click()
        page.get_by_role("link", name="继续上次学习", exact=True).click()
        expect(page.get_by_role("button", name="实际支付时", exact=True)).to_be_visible()
        page.get_by_role("link", name="原课堂与进度").click()
        expect(page).to_have_url(local_app + "/learn/svb_run?scene=intro")
        browser.close()
