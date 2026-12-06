"""docs/설명서.html → docs/싱크로_설명서.pdf

저장소 주소와 '확인하지 못한 것' 목록은 아래에서 고친 뒤 다시 만든다.
실행: pip install playwright && playwright install chromium && python docs/build_pdf.py
"""
import pathlib

from playwright.sync_api import sync_playwright

DOCS = pathlib.Path(__file__).resolve().parent

REPO_URL = "github.com/starvvolf/Synchro"
UNVERIFIED = [
    "여러 플롯·여러 판에서의 판정 정확도와 반영률",
    "키 없는 기본 모드의 답 읽기(키 문제를 고친 뒤 재확인 못 함)",
    "지시가 제타의 상태창에까지 반영되는지",
]

html = (DOCS / "설명서.html").read_text(encoding="utf8")
html = html.replace("{{REPO_URL}}", REPO_URL).replace("{{UNVERIFIED}}", " · ".join(UNVERIFIED) + ".")
tmp = DOCS / "_build.html"
tmp.write_text(html, encoding="utf8")

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page()
    page.goto(tmp.as_uri())
    page.pdf(path=str(DOCS / "싱크로_설명서.pdf"), format="A4", print_background=True)
    browser.close()
tmp.unlink()
print("만들었습니다:", DOCS / "싱크로_설명서.pdf")
