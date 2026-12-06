"""모의 제타 화면(mock-zeta.html)에 콘텐츠 스크립트를 넣고 한 판을 끝까지 돌려 본다.

실제 제타가 아니라 구조만 흉내 낸 화면이다. 확인하는 것: 패널 흐름, 지시문이 입력창에 붙고 떼어지는지,
말풍선에서 가려지는지, 흘러나오는 답에서 선택을 읽는지, LLM 모드와 실패 시 대체.
chrome.* API는 메모리에 저장하는 가짜로 대신한다. LLM 응답도 가짜다(window.__llm).

실행: pip install playwright && playwright install chromium && python tests/e2e_mock.py
스크린샷은 tests/shots/에 남는다.
"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots"
SHOTS.mkdir(exist_ok=True)
SCRIPTS = json.loads((ROOT / "manifest.json").read_text(encoding="utf8"))["content_scripts"][1]["js"]

CHROME_SHIM = """
window.__store = %s;
window.chrome = {
  storage: { local: {
      get: async (k) => (k in window.__store ? { [k]: JSON.parse(JSON.stringify(window.__store[k])) } : {}),
      set: async (o) => { Object.assign(window.__store, JSON.parse(JSON.stringify(o))); },
      remove: async (k) => { delete window.__store[k]; } },
    onChanged: { addListener() {} } },
  runtime: { sendMessage: async (m) => {
      await new Promise((r) => setTimeout(r, 400));
      if (m.type === 'sync-ask') { window.__asked = m.recent; return window.__llm ? { ok: true, q: window.__llm } : { ok: false, why: 'HTTP 401' }; }
      if (m.type === 'sync-read') { window.__read = m; return window.__judge ? { ok: true, ...window.__judge } : { ok: false, why: 'HTTP 401' }; }
  } },
};
"""

EFFECT = "[OOC: 싱크로"
checks = []


def check(name, ok, detail=""):
    checks.append(ok)
    print(("  ok  " if ok else "FAIL  ") + name + (f" — {detail}" if detail and not ok else ""))


def open_page(browser, store):
    page = browser.new_page(viewport={"width": 920, "height": 760})
    page.goto((ROOT / "tests" / "mock-zeta.html").as_uri())
    page.evaluate(CHROME_SHIM % json.dumps(store))
    for src in SCRIPTS:
        if src.endswith("content.js"):  # 모의 화면을 제타로 인식시키고 방 ID를 준다(실제로는 바깥 페이지가 보낸다)
            page.evaluate("ZETA_ADAPTER.matches = () => true; ZETA_ADAPTER.roomId = 'mock-room'")
        page.add_script_tag(path=str(ROOT / src))
    page.wait_for_selector(".go", state="attached")
    return page


def go(page):
    """접혀 있으면 펼친 뒤 싱크로 버튼을 누른다."""
    if page.locator(".wrap.mini").count():
        page.click(".head")
    page.click(".go")


def send(page, text):
    box = page.locator("textarea[name=message]")
    box.focus()
    page.wait_for_timeout(50)
    page.keyboard.type(text)
    sent = box.input_value()
    page.keyboard.press("Enter")
    page.wait_for_timeout(200)
    return sent


def basic_mode(browser):
    print("기본 모드 (LLM 없음)")
    page = open_page(browser, {})
    box = page.locator("textarea[name=message]")
    check("처음에 바로 시작할 수 있다", page.locator(".go.ready").count() == 1)
    page.screenshot(path=SHOTS / "1-idle.png")

    go(page)
    page.wait_for_selector(".opt")
    a, b = page.locator(".opt").all_inner_texts()
    check("질문이 뜨고 아직 입력창은 비어 있다", box.input_value() == "")
    page.screenshot(path=SHOTS / "2-ask.png")

    page.click(".opt[data-side=a]")
    check("고르면 질문 지시문이 입력창에 붙는다", EFFECT + " 질문" in box.input_value())
    check("내 선택은 지시문에 들어가지 않는다", "유저의 선택" not in box.input_value())

    # 상대는 b를 고르는 답을 한다 → 어긋남
    page.evaluate("b => window.mockReply = () => `피닉스가 턱을 괸다.\\n\\n\\\"고민할 것도 없네. 「${b}」. 난 그런 쪽이야.\\\"`", b)
    sent = send(page, "갑자기 궁금한 게 있는데.")
    check("내 글이 지시문 앞에 들어간다", sent.startswith("갑자기 궁금한 게 있는데.") and EFFECT in sent, sent[:60])
    check("보낸 뒤에는 기다리는 단계가 되고 입력창이 빈다", page.locator(".note.wait").count() == 1 and box.input_value() == "")
    veiled = page.locator("[data-sync-veil]")
    check("말풍선의 지시문이 칩으로 가려진다", veiled.count() == 1 and veiled.first.get_attribute("data-sync-veil") == "싱크로 · 질문")
    page.screenshot(path=SHOTS / "3-listen.png")

    page.wait_for_selector(".overlay", timeout=8000)
    check("흘러나온 답에서 상대의 선택을 읽어 결과를 띄운다", page.locator(".overlay.miss").count() == 1)
    page.wait_for_timeout(2600)
    page.screenshot(path=SHOTS / "4-reveal-miss.png")
    page.click(".overlay button")
    check("패널에 결과가 남고 결과 지시문이 붙는다", page.locator(".res.miss").count() == 1 and "결과: 불일치" in box.input_value())

    send(page, "의외네. 넌 그쪽일 줄 몰랐어.")
    page.wait_for_timeout(1200)
    check("결과를 보내면 판이 끝나고 입력창이 깨끗하다", page.locator(".go").count() == 1 and box.input_value() == "")
    check("결과 말풍선도 가려진다", page.locator("[data-sync-veil='싱크로 · 어긋났다']").count() == 1)
    check("충전 전에는 다시 시작할 수 없다", page.locator(".go:disabled").count() == 1)
    page.screenshot(path=SHOTS / "5-after.png")

    # 답을 못 읽으면(두 문구가 다 나옴) 직접 눌러 준다
    page.evaluate("window.mockReply = () => '\"그래서?\"'")
    for i in range(2):
        send(page, f"그냥 한마디 {i}")
    check("메시지 4개를 보내면 충전된다", page.locator(".go.ready").count() == 1)
    go(page)
    page.wait_for_selector(".opt")
    a, b = page.locator(".opt").all_inner_texts()
    page.click(".opt[data-side=b]")
    page.evaluate("([a, b]) => window.mockReply = () => `\\\"${a}도 좋고 ${b}도 좋은데.\\\"`", [a, b])
    send(page, "이건 어때?")
    page.wait_for_timeout(3000)
    check("둘 다 나온 답은 읽지 않고 기다린다", page.locator(".overlay").count() == 0 and page.locator(".manual button").count() == 2)
    page.click(".manual button[data-side=b]")
    page.wait_for_selector(".overlay")
    check("직접 누르면 결판난다(일치)", page.locator(".overlay:not(.miss)").count() == 1)
    page.close()


def llm_mode(browser):
    print("LLM 모드 (가짜 응답): 질문 만들기 + 답 판정")
    store = {"sync:settings": {"LLM_ON": True, "apiKey": "test", "model": "m", "TURNS_PER_CHARGE": 4}}
    page = open_page(browser, store)
    box = page.locator("textarea[name=message]")
    page.evaluate("window.__llm = { character: '피닉스', question: '계약을 맺는다면?', a: '강한 사역마', b: '솔직한 사역마' }")
    go(page)
    check("질문을 만드는 동안 기다림 표시가 뜬다", page.locator(".loading").count() == 1)
    page.wait_for_selector(".opt")
    asked = page.evaluate("window.__asked")
    check("LLM에 최근 대화를 보낸다", len(asked) == 3 and asked[1]["user"] is True)
    check("장면에 맞춘 질문이 보인다", "계약을 맺는다면?" in page.locator(".q").inner_text())
    page.screenshot(path=SHOTS / "6-llm-ask.png")

    page.click(".opt[data-side=b]")
    check("고른 뒤 이야기 줄에 인물 이름과 질문이 들어간다", "문득 피닉스의 머릿속에 생각 하나가 스친다. 계약을 맺는다면?" in box.input_value())
    # 제타의 답: 두 선택지를 다 떠올리고 돌려서 결론을 낸다(문구 찾기로는 못 읽는 답). 판정은 LLM이 한다.
    page.evaluate("""window.mockReply = () => '피닉스의 시선이 잠시 멈춘다.\\n\\n강한 사역마, 솔직한 사역마. 힘은 길러 주면 된다. 하지만 속이는 놈은 고쳐 쓸 수가 없지.';
                     window.__judge = { pick: 'b', why: '"속이는 놈은 고쳐 쓸 수 없다"며 솔직한 쪽으로 기울었다' }""")
    send(page, "그 눈빛은 뭐야?")
    page.wait_for_selector(".overlay", timeout=8000)
    read = page.evaluate("window.__read")
    check("판정 요청에 질문과 제타의 답이 들어간다", read["round"]["a"] == "강한 사역마" and "고쳐 쓸 수가 없지" in read["reply"])
    check("LLM 판정으로 결판난다(일치)", page.locator(".overlay:not(.miss)").count() == 1)
    check("판정 근거가 공개 화면에 보인다", "솔직한 쪽으로 기울었다" in page.locator(".why").inner_text())
    page.wait_for_timeout(2600)
    page.screenshot(path=SHOTS / "7-reveal-match.png")
    page.click(".overlay button")
    value = box.input_value()
    check("결과 지시문에 양쪽 선택이 들어간다", "피닉스의 선택: 「솔직한 사역마」" in value and "유저의 선택: 「솔직한 사역마」" in value and "결과: 일치" in value)
    check("게이지가 오른다", page.locator(".gauge .num").inner_text().startswith("1"))
    send(page, "역시 통하네.")
    page.wait_for_timeout(600)
    check("결과 줄이 '통했다' 칩으로 가려진다", page.locator("[data-sync-veil='싱크로 · 통했다']").count() == 1)
    page.screenshot(path=SHOTS / "8-llm-after.png")

    # 새로고침해도 방별 상태가 남는다
    saved = page.evaluate("window.__store")
    page.close()
    page = open_page(browser, saved)
    check("새로고침 뒤에도 연속 기록이 남고, 지난 메시지를 새 턴으로 세지 않는다",
          page.locator(".gauge .num").inner_text().startswith("1") and page.locator(".go:disabled").count() == 1)
    page.close()

    # LLM이 실패하면: 질문은 기본 질문으로, 판정은 문구 찾기로 넘어간다
    page = open_page(browser, store)
    go(page)
    page.wait_for_selector(".opt")
    check("질문 만들기 실패 시 기본 질문으로 대체하고 알린다", "LLM 연결 실패" in page.locator(".note").inner_text())
    a, b = page.locator(".opt").all_inner_texts()
    page.click(".opt[data-side=a]")
    page.evaluate("a => window.mockReply = () => `\\\"……「${a}」. 그쪽이지.\\\"`", a)
    send(page, "넌 어때?")
    page.wait_for_selector(".overlay", timeout=8000)
    check("판정 실패 시 문구 찾기로 읽는다", page.locator(".overlay:not(.miss)").count() == 1)
    page.close()


with sync_playwright() as p:
    browser = p.chromium.launch()
    basic_mode(browser)
    llm_mode(browser)
    browser.close()

print(f"\n{sum(checks)}/{len(checks)} 통과")
sys.exit(0 if all(checks) else 1)
