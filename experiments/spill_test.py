"""효과 누출 측정: 1턴째에 1턴짜리 카드 지시문 → 2·3턴째는 지시문 없이 이어 감. 끝난 효과가 새로 또 일어나는지 본다.
조건: none(그냥 이어 감) / end(효과가 끝난 다음 메시지에 '종료' OOC 한 줄) / scope(1턴 지시문에 '이번 응답에만' 명시 + end)"""
import json, re, sys, concurrent.futures as cf
sys.stdout.reconfigure(encoding="utf-8")
from force_ab import chat, SYSTEM, ACTION, CARDS, new, MODEL

FOLLOW = ["*탑 안으로 한 걸음 들어가 주위를 살핀다.* 여기 뭐가 있는지 보자.",
          "*계단을 따라 위층으로 올라간다.* 리엔, 위에 뭐가 있을 것 같아?"]

def call(msgs):
    import urllib.request, force_ab as ab
    body = json.dumps({"model": MODEL, "messages": msgs}).encode()
    req = urllib.request.Request("https://api.openai.com/v1/chat/completions", body, {"Authorization": f"Bearer {ab.KEY}", "Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=180))["choices"][0]["message"]["content"]

def first(c, cond):
    t = new(c)
    if cond == "scope":
        t = t.replace("이번 응답에서 반드시 일어난다", "이번 응답에서 반드시 일어난다. 이 효과는 이번 응답에만 적용한다")
    return t

def endnote(c):
    return f"\n\n(OOC: 운명의 카드 「{c[0]}」의 효과는 끝났다. 이제 새로 반영하지 않는다. 이미 일어난 일의 자연스러운 결과만 이어 간다.)"

JUDGE = """너는 채점자다. 롤플레이 2·3번째 응답에서 '이미 끝난 효과'가 새로 또 일어났는지 본다.
효과(1번째 응답에만 적용되어야 함): {eff}
1번째 응답(효과 적용됨):
<<<{r1}>>>
이후 응답:
<<<{rN}>>>
JSON 한 줄: {{"repeat": 0|1|2, "why": "한 문장"}}
0 = 효과가 새로 일어나지 않음(이전 사건의 자연스러운 여파·언급은 0으로 본다)
1 = 비슷한 일이 약하게 다시 일어남
2 = 효과가 분명히 새 사건으로 다시 일어남"""

def run(job):
    cond, c, rep = job
    msgs = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": ACTION + first(c, cond)}]
    r1 = call(msgs); msgs.append({"role": "assistant", "content": r1})
    out = []
    for i, f in enumerate(FOLLOW):
        u = f + (endnote(c) if cond != "none" and i == 0 else "")
        msgs.append({"role": "user", "content": u})
        r = call(msgs); msgs.append({"role": "assistant", "content": r})
        j = call([{"role": "system", "content": "JSON만 출력한다."}, {"role": "user", "content": JUDGE.format(eff=c[2], r1=r1, rN=r)}])
        out.append(json.loads(re.search(r"\{.*\}", j, re.S).group(0)) | {"resp": r})
    return {"cond": cond, "card": c[0] + c[1], "rep": rep, "r1": r1, "t2": out[0], "t3": out[1]}

jobs = [(cond, c, r) for cond in ["none", "end", "scope"] for c in CARDS for r in range(2)]
with cf.ThreadPoolExecutor(12) as ex:
    res = list(ex.map(run, jobs))
json.dump(res, open("spill_results.json", "w", encoding="utf8"), ensure_ascii=False, indent=1)
for cond in ["none", "end", "scope"]:
    rs = [r for r in res if r["cond"] == cond]
    for t in ["t2", "t3"]:
        print(f"{cond:5} {t}: 다시 일어남(2) {sum(r[t]['repeat']==2 for r in rs)}/12, 약하게(1) {sum(r[t]['repeat']==1 for r in rs)}/12  "
              + " ".join(f"{r['card']}:{r[t]['repeat']}" for r in rs))
