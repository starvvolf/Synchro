# 싱크로 (Synchro)

제타 채팅 중에 캐릭터와 같은 양자택일 질문에 각자 답하고, 같은 쪽을 골랐는지 보는 크롬 익스텐션입니다.
결과는 다음 메시지에 실려 캐릭터의 반응으로 돌아옵니다. 설명서: [`docs/싱크로_설명서.pdf`](docs/싱크로_설명서.pdf)

| 질문 | 공개 | 그 뒤 |
|---|---|---|
| ![질문](docs/img/live-1-ask.png) | ![공개](docs/img/live-2-reveal.png) | ![그 뒤](docs/img/live-4-after.png) |

## 설치

1. 이 저장소를 내려받습니다 (Code → Download ZIP 후 압축 해제).
2. 크롬에서 `chrome://extensions`를 엽니다.
3. 오른쪽 위 **개발자 모드**를 켭니다.
4. **압축해제된 확장 프로그램을 로드합니다** → `manifest.json`이 있는 폴더를 고릅니다.
5. [zeta-ai.io](https://zeta-ai.io) 대화방을 열거나 새로고침합니다.

## 사용

1. 입력창 위의 **◎ 싱크로**를 누릅니다. 처음 한 번은 바로, 그 뒤로는 메시지 4개마다 충전됩니다.
2. 선택지 둘 중 하나를 고릅니다.
3. 입력창에 붙은 두 줄 앞에 하고 싶은 말을 쓰고 보냅니다.
4. 캐릭터가 답하면 결과가 공개됩니다. 다음 메시지를 보내면 캐릭터가 결과에 반응합니다.

키 없이 동작합니다. ⚙에서 **LLM 사용**을 켜고 OpenAI API 키를 넣으면, 질문을 장면에 맞춰 만들고 캐릭터의 답을 Decisions API로 판정합니다. 이때 화면의 최근 대화 일부가 OpenAI로 전송됩니다.

## 구조

```
src/engine.js          한 판의 규칙 (순수 함수)
src/llm.js             LLM 요청 만들기 / 답 읽기 (순수 함수)
src/background.js      OpenAI 호출
src/adapters/zeta.js   제타 화면 선택자
src/veil.js            말풍선의 지시문 가리기
src/panel.js           패널과 공개 연출
src/content.js         연결부
src/strings.js         화면 문구 표
src/questions.js       기본 질문 20개
```

## 테스트

```
node --test tests/engine.test.js     # 규칙, LLM 입출력
python tests/e2e_mock.py             # 모의 화면에서 한 판 (playwright 필요)
```

## 한계

- 제타 화면 선택자는 2026-12-06 관찰값입니다. 화면이 바뀌면 `src/adapters/zeta.js`를 고쳐야 합니다.
- 지시문은 내 메시지에 실려 갑니다. 화면에서는 가리지만 대화 기록에는 남습니다.
- 캐릭터의 선택은 글에서 해석한 것이라 틀릴 수 있습니다.
