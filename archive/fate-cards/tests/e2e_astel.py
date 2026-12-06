"""브라우저에 확장 프로그램을 올려 시제품(아스텔) 화면에서 끝까지 돌려 본다.

준비: 시제품 서버가 http://localhost:8765 에서 떠 있어야 한다(가짜 모델로 0원).
실행: python tests/e2e_astel.py  → 스크린샷 tests/e2e-*.png
"""
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

EXT = str(Path(__file__).resolve().parents[1])
OUT = Path(__file__).resolve().parent
sys.stdout.reconfigure(encoding="utf-8")

SHADOW = "[...document.body.children].find(e => e.shadowRoot && e.shadowRoot.querySelector('.wrap')).shadowRoot"


def panel_text(page):
    return page.evaluate(f"() => {SHADOW}.querySelector('.body').innerText")


def shadow_click(page, selector):
    page.evaluate(f"(sel) => {SHADOW}.querySelector(sel).click()", selector)


def send(page, text):
    page.fill("#input", text + page.input_value("#input"))  # 앞에 행동을 쓰고, 붙어 있던 효과는 그대로 둔다
    page.click("#sendBtn")
    page.wait_for_timeout(2500)


with sync_playwright() as p:
    profile = tempfile.mkdtemp()  # 브라우저가 파일을 잡고 있어 자동 삭제는 하지 않는다
    ctx = p.chromium.launch_persistent_context(
        profile, channel="msedge", headless=False,
        args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}", "--window-position=-2400,0"],
        viewport={"width": 1280, "height": 900},
    )
    page = ctx.new_page()
    page.goto("http://localhost:8765/")
    page.wait_for_timeout(1500)
    # 가짜 모델로 세션 시작(0원)
    page.evaluate("""() => {
        for (const id of ['judgeProvider', 'narratorProvider']) {
            const s = document.getElementById(id);
            s.add(new Option('mock', 'mock')); s.value = 'mock';
        }
    }""")
    page.click("#startBtn")
    page.wait_for_timeout(1500)
    print("패널 처음:", panel_text(page).replace("\n", " / "))

    # 덱을 눌러 한 장 뽑기 → 뒤집기 연출 → 입력창에 효과
    shadow_click(page, "button.deck")
    page.wait_for_timeout(1800)
    page.screenshot(path=str(OUT / "e2e-1-reveal.png"))
    shadow_click(page, ".overlay button")
    val = page.input_value("#input")
    print("뽑은 뒤 입력창:", val.strip())
    assert "(OOC: 운명의 카드" in val, "효과 문장이 입력창에 들어가지 않음"

    # 메시지를 보내면 남은 턴이 줄고, 남아 있으면 입력창에 다시 채워진다(중복 없이)
    for i in range(3):
        send(page, f"*주위를 둘러본다 {i}.*")
        v = page.input_value("#input")
        print(f"{i + 1}턴 후 입력창:", v.strip() or "(비어 있음)")
        assert v.count("(OOC: 운명의 카드") <= 1, "효과가 중복으로 붙음"
    print("3턴 후 패널:", panel_text(page).replace("\n", " / "))

    # 3턴마다 충전 → 다시 뽑기
    shadow_click(page, "button.deck")
    page.wait_for_timeout(1800)
    shadow_click(page, ".overlay button")
    page.screenshot(path=str(OUT / "e2e-2-panel.png"))

    # 걸려 있는 작은 카드를 누르면 크게 보인다
    shadow_click(page, ".slot[data-i]")
    page.wait_for_timeout(300)
    page.screenshot(path=str(OUT / "e2e-3-zoom.png"))
    shadow_click(page, ".overlay button")

    # 패널의 ⚙로 설정 화면을 열어 시뮬레이션 → 너프 0장으로 저장 → 패널에 바로 반영
    with ctx.expect_page() as opt_info:
        shadow_click(page, ".gear")
    opt = opt_info.value
    opt.wait_for_load_state()
    opt.click("#simulate")
    print("시뮬레이션:", opt.inner_text("#sim"))
    opt.fill('input[name="NERF_COUNT"]', "0")
    opt.click("#save")
    opt.wait_for_timeout(300)
    opt.screenshot(path=str(OUT / "e2e-4-options.png"), full_page=True)
    page.wait_for_timeout(300)
    odds = page.evaluate(f"() => {SHADOW}.querySelector('.odds').innerText")
    print("설정 저장 뒤 패널:", odds)
    assert "저주 0" in odds and "확률 0%" in odds, "설정이 패널에 반영되지 않음"
    opt.close()

    # 새로고침해도 카드가 남는지(대화방별 저장), 지난 메시지를 새 턴으로 세지 않는지
    before = panel_text(page)
    page.reload()
    page.wait_for_timeout(2500)
    after = panel_text(page)
    print("새로고침 후 패널:", after.replace("\n", " / "))
    assert before.split("\n")[0] == after.split("\n")[0], "새로고침 후 상태가 달라짐"
    ctx.close()
    print("E2E OK")
