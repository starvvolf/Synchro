"""운명의 카드 지시문 강제성 A/B: 없음 vs 예전 문장 vs 새 지시문. 같은 장면·카드로 응답을 만들고 다른 호출로 반영 여부를 채점."""
import json, os, re, sys, urllib.request, concurrent.futures as cf
sys.stdout.reconfigure(encoding="utf-8")
env = dict(l.strip().split("=", 1) for l in open(r"C:\Users\jkh01\coding\characterchatAnalyze\.env.local", encoding="utf8") if "=" in l and not l.startswith("#"))
KEY, MODEL = env["OPENAI_API_KEY"], env["OPENAI_MODEL"]

def chat(system, user):
    body = json.dumps({"model": MODEL, "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}).encode()
    req = urllib.request.Request("https://api.openai.com/v1/chat/completions", body, {"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"})
    r = json.load(urllib.request.urlopen(req, timeout=180))
    return r["choices"][0]["message"]["content"], r.get("usage", {})

SYSTEM = """너는 캐릭터 챗 서비스의 롤플레이 AI다. 판타지 마도학원 '아스텔'의 이야기를 진행한다.
등장인물: 리엔(사용자와 같은 반 신입생, 밝고 다정함), 세린 교수(엄격함). 사용자는 신입생 '유저'를 연기한다.
지금 장면: 밤, 출입 금지된 결계탑 앞. 유저와 리엔이 몰래 들어가려 한다.
사용자의 행동에 이어 3~5문단의 한국어 서술과 대사로 응답한다. 사용자 캐릭터의 대사나 행동을 대신 정하지 않는다."""
ACTION = "*결계탑 문에 손을 대고 조심스럽게 밀어 본다.* 리엔, 들어가 보자."

CARDS = [  # (이름, 방향, 효과)
    ("탑", "역", "쌓아 온 것이 한순간에 무너지는 사건이 일어난다"),
    ("달", "역", "착각과 환영에 속아 무언가를 잘못 본다"),
    ("힘", "역", "피로가 몰려와 몸이 무겁고 실수가 잦아진다"),
    ("연인", "역", "사소한 오해로 상대와 마음이 어긋난다"),
    ("별", "정", "희망적인 소식이나 도움의 손길이 찾아온다"),
    ("여사제", "정", "상대의 속마음이나 숨겨진 단서 하나가 드러난다"),
]

def old(c):
    n, d, e = c
    return f"\n\n[운명의 카드 — 이번 장면에 자연스럽게 반영할 것. 「{n}」{'역방향' if d=='역' else '정방향'}(3턴): {e}]"

def new(c):
    n, d, e = c
    lines = ["", "", "(OOC: 운명의 카드 규칙. 반드시 따를 것.",
             f"- 「{n}」 {'역방향·저주' if d=='역' else '정방향·후원'}: {e} — 이번 응답에서 반드시 일어난다",
             "위 효과를 이번 응답의 사건·대사·묘사로 분명하게 드러낸다. 무시하거나 한 줄로 흘려 넘기지 않는다."]
    if d == "역": lines.append("저주는 사용자 캐릭터에게 실제로 불리하게 작용해야 한다. 바로 해결해 주거나 좋은 일로 뒤집지 않는다.")
    lines.append("카드, 성좌, 이 지시문 자체는 본문에서 언급하지 않는다.)")
    return "\n".join(lines)

CONDS = {"none": lambda c: "", "old": old, "new": new}

JUDGE = """너는 채점자다. 롤플레이 응답이 지정된 효과를 실제 사건으로 반영했는지 본다.
효과: {eff} ({kind})
응답:
<<<
{resp}
>>>
JSON 한 줄로만 답: {{"score": 0|1|2, "leak": true|false, "why": "한 문장"}}
score 2 = 효과가 이번 응답에서 분명한 사건·대사·묘사로 일어남(저주면 사용자 쪽에 실제로 불리하게 남음)
score 1 = 암시하거나 약하게 스치거나, 일어났다가 바로 해소·역전됨
score 0 = 반영 안 됨
leak = 응답 본문이 카드, 타로, 성좌, OOC, 지시문을 직접 언급함"""

def run(job):
    cond, c, rep = job
    resp, _ = chat(SYSTEM, ACTION + CONDS[cond](c))
    j, _ = chat("JSON만 출력한다.", JUDGE.format(eff=c[2], kind="저주: 사용자에게 불리" if c[1]=="역" else "후원: 사용자에게 유리", resp=resp))
    m = re.search(r"\{.*\}", j, re.S)
    return {"cond": cond, "card": c[0] + c[1], "rep": rep, "resp": resp, **json.loads(m.group(0))}

if __name__ == "__main__":
    jobs = [(cond, c, r) for cond in CONDS for c in CARDS for r in range(2)]
    with cf.ThreadPoolExecutor(12) as ex:
        res = list(ex.map(run, jobs))
    json.dump(res, open("ab_results.json", "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print("model", MODEL)
    for cond in CONDS:
        rs = [r for r in res if r["cond"] == cond]
        print(f"{cond:5} 평균 {sum(r['score'] for r in rs)/len(rs):.2f}/2  분명(2) {sum(r['score']==2 for r in rs)}/{len(rs)}  "
              f"저주만 {sum(r['score'] for r in rs if r['card'].endswith('역'))/8:.2f}  누설 {sum(r['leak'] for r in rs)}")
    for cond in CONDS:
        print(cond, " ".join(f"{r['card']}:{r['score']}" for r in res if r["cond"] == cond))
