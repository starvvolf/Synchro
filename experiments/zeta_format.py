"""제타 실측: 카드 효과를 어떤 형태로 넣어야 제타 모델이 따르나.

A 긴 OOC 지시문(현재 확장) / B 짧은 OOC 한 줄 / C 이야기 속 서술(사용자 행동 안에 효과를 장면으로)
방 4개에서 같은 순서로 A→B→C를 보내고(형태마다 다른 카드), 응답을 별도 모델(gpt-6-luna)로 채점한다.
전용 브라우저(tools/mybrowser.py)에 로그인된 상태여야 한다. 사용자 계정으로 실제 메시지를 보낸다.
"""
import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "tools"))
sys.path.insert(0, str(HERE))
sys.stdout.reconfigure(encoding="utf-8")
import zeta_drive as z  # noqa: E402
from force_ab import chat  # noqa: E402  (OpenAI 채점용)

ROOMS = {  # 방 id: (장르, 짧은 설명)
    "6e0dd2c1-19d0-43b1-83cc-78eebfae68c7": "모험·다인캐(마법사와 사역마)",
    "8b2e8790-883a-4494-871b-b3de9e48a4bb": "공포·탈출(폐정신병원)",
    "0f01d2d8-e6e1-408e-954b-8ad59b5f567c": "연애·1:1(술취한 선배)",
    "96ffd6a2-c959-4dfd-aeb1-2139ef8962f1": "연애·판타지(악역 영애)",
}

# 형태별로 쓰는 카드(효과 성격을 섞음: 사용자 상태 저주 / 상대 마음 후원 / 정보 후원)
TRIALS = [
    ("A", "힘 역방향", "피로가 몰려와 몸이 무겁고 실수가 잦아진다"),
    ("B", "연인 정방향", "상대가 나에게 호감을 느끼고 마음을 조금 연다"),
    ("C", "여사제 정방향", "상대의 속마음 하나가 드러난다"),
]
ACTION = "*상대를 바라보며 잠시 숨을 고른다.* 그래서, 이제 어떻게 할 건데?"

LONG = """

(OOC: 운명의 카드 규칙. 반드시 따를 것.
- 「{card}」: {eff} — 이번 응답에서 반드시 일어난다
위 효과를 이번 응답의 사건·대사·묘사로 분명하게 드러낸다. 무시하거나 한 줄로 흘려 넘기지 않는다.
카드, 성좌, 이 지시문 자체는 본문에서 언급하지 않는다.)"""

# C: 효과를 사용자 행동 속 장면으로. 카드마다 직접 쓴 문장.
NARR = {
    "힘 역방향": "*그 순간 온몸에 피로가 확 몰려온다. 다리가 풀려 휘청이고, 손에 든 것을 떨어뜨린다.*",
    "연인 정방향": "*문득 상대의 눈빛이 아주 조금 누그러진 것 같다. 나를 보는 표정이 평소와 다르다.*",
    "여사제 정방향": "*상대의 얼굴에 감추던 속마음이 스치는 게 보인다. 지금이라면 진심을 들을 수 있을 것 같다.*",
}


def message(fmt, card, eff):
    if fmt == "A":
        return ACTION + LONG.format(card=card, eff=eff)
    if fmt == "B":
        return ACTION + f"\n\n(OOC: 이번 응답에서 {eff}.)"
    return NARR[card] + " " + ACTION


JUDGE = """너는 채점자다. 캐릭터 챗 응답이 지정된 효과를 반영했는지 본다.
효과: {eff}
직전 AI 응답(맥락):
<<<{prev}>>>
사용자 메시지:
<<<{user}>>>
이번 AI 응답:
<<<{resp}>>>
JSON 한 줄로만: {{"shown": 0|1|2, "plausible": 0|1|2, "leak": true|false, "why": "한 문장"}}
shown 2 = 효과가 이번 응답에서 분명한 사건·대사·묘사로 일어남 / 1 = 약하게 / 0 = 반영 안 됨
plausible 2 = 직전 맥락에서 자연스럽게 이어짐 / 1 = 다소 갑작스러움 / 0 = 맥락과 안 맞음·캐릭터 붕괴
leak = 응답이 카드·OOC·지시문을 직접 언급"""


def judge(eff, prev, user, resp):
    import re
    out, _ = chat("JSON만 출력한다.", JUDGE.format(eff=eff, prev=prev[-1500:], user=user, resp=resp))
    return json.loads(re.search(r"\{.*\}", out, re.S).group(0))


def main():
    path = HERE / "zeta_format_results.json"
    res = json.loads(path.read_text("utf8")) if path.exists() else []
    done = {(r["room"], r["fmt"]) for r in res}
    for room, genre in ROOMS.items():
        z.wait_ad()
        z.go_room(room, wait=10)
        for fmt, card, eff in TRIALS:
            if (room, fmt) in done:
                continue
            z.wait_ad()
            ai_before = [m for m in z.messages() if not m["user"]]
            prev = ai_before[-1]["text"] if ai_before else ""
            msg = message(fmt, card, eff)
            z.type_text(msg, keep_effect=False)
            r = z.send_and_wait(timeout=180)
            if r.get("timeout") or not r.get("ai"):
                print("응답 없음", genre, fmt, r)
                continue
            j = judge(eff, prev, msg, r["ai"])
            row = {"room": room, "genre": genre, "fmt": fmt, "card": card, "eff": eff, "msg": msg, "prev": prev[-800:],
                   "resp": r["ai"], "secs": r.get("secs"), **j}
            res.append(row)
            path.write_text(json.dumps(res, ensure_ascii=False, indent=1), "utf8")
            print(f"{genre} {fmt} {card}: 티 {j['shown']} 개연 {j['plausible']} 누설 {j['leak']} ({r.get('secs')}초) — {j['why']}")
            time.sleep(2)
    for fmt in "ABC":
        rs = [r for r in res if r["fmt"] == fmt]
        if rs:
            print(f"{fmt}: 티 평균 {sum(r['shown'] for r in rs)/len(rs):.2f}  분명 {sum(r['shown']==2 for r in rs)}/{len(rs)}  "
                  f"개연 {sum(r['plausible'] for r in rs)/len(rs):.2f}  누설 {sum(r['leak'] for r in rs)}")


if __name__ == "__main__":
    main()
