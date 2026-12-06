// LLM 실호출 확인: 장면 몇 개를 넣고 질문·선택이 쓸 만하게 나오는지 눈으로 본다. 비용이 드는 호출이라 자동 테스트에는 넣지 않는다.
// 실행: OPENAI_API_KEY=... [OPENAI_MODEL=...] node tests/llm_live.js
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "src", "llm.js"), "utf8"));

const SCENES = {
  "학원·긴장": [
    { user: false, text: "피닉스\n강당 안의 공기가 팽팽하게 당겨졌다. \"넌 강해? 솔직하게 대답해. 여기서 거짓말하면, 그 순간 계약은 없어.\"" },
    { user: true, text: "솔직히 말하면 아직 약해. 그래도 도망은 안 쳐." },
    { user: false, text: "피닉스\n피닉스가 부채를 접으며 눈을 가늘게 뜬다. \"흥. 대답은 마음에 드네. 하지만 말뿐인 녀석은 질색이야.\"" },
  ],
  "일상·로맨스": [
    { user: false, text: "서하\n퇴근길, 서하가 편의점 봉지를 흔들며 옆에 선다. \"오늘도 야근했어? 얼굴이 반쪽이네. 자, 네 거.\"" },
    { user: true, text: "고마워. 근데 너는 왜 맨날 내 것까지 사 와?" },
    { user: false, text: "서하\n\"그냥. 혼자 먹으면 맛없잖아.\" 서하는 시선을 피하며 빨대를 꽂는다." },
  ],
  "모험·전투 직후": [
    { user: false, text: "카일\n무너진 성문 앞, 카일이 피 묻은 검을 닦는다. \"절반은 잃었어. 그래도 문은 열렸지. 넌 어떡할 거냐, 대장.\"" },
    { user: true, text: "부상자부터 뒤로 보내. 나머지는 나랑 들어간다." },
  ],
};

(async () => {
  for (const [name, recent] of Object.entries(SCENES)) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(buildRequest(recent, process.env.OPENAI_MODEL || LLM_DEFAULTS.model)),
    });
    if (!res.ok) { console.log(name, "HTTP", res.status, (await res.text()).slice(0, 200)); continue; }
    const j = await res.json();
    console.log(`\n[${name}]`, JSON.stringify(parseReply(j.choices[0].message.content), null, 1), "| tokens", j.usage && j.usage.total_tokens);
  }
})();
