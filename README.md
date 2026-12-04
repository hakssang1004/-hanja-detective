# 漢字語 탐정단 — 격자 속 한국의 한자어 찾기

중학교 한문 수업 활동용 웹 게임 (미션 10). 격자 속에서 분야별 한자어를 찾아 사건을 종결합니다.

- 대상: 중학교 한문 수업 (모둠 활동)
- 구성: 미션 01~10 (디지털·마음·법정·병원·도시·경제·환경·스포츠·고고학·영화)
- 방식: 격자 위를 드래그해 한자어를 찾고, 도전 문제까지 풀면 사건 종결
- 실행: `index.html` 단일 파일 (인터넷 없이도 동작)

made with 하루 (Pickle)

## [빠작] 한자어휘 · 줄탁동시 탐험대 (`jultak-vocab/`)

2026학년도 학기말 어휘력 키우기 도움 자료 — [빠작] 한자 어휘 교재 활용 학습지(4쪽)를 웹 게임으로 만든 페이지.

- URL: https://hakssang1004.github.io/-hanja-detective/jultak-vocab/
- 교사용 정답표: https://hakssang1004.github.io/-hanja-detective/jultak-vocab/answer.html
- 구성: STAGE 1~3 (1·2·3쪽 어휘 54문항 + 자투리 연산·뱀 한자), STAGE 4~5 (4쪽 가로세로 낱말 퍼즐 2종)
- 특징: 스테이지마다 `通` 도장(localStorage), 콤보 점수, 초성·힌트, 완주 인증서(이름·학번 입력 후 인쇄)
- 한자 학습: 정답을 맞힌 직후 **📖 한자 음·뜻 카드**(한자 표기·글자별 훈음·사전 뜻)가 펼쳐지고, 홈의 **📚 한자 어휘 사전**(모달)에서 스테이지별로 복습. 데이터는 `hanja-dict.js`
- 실행: `jultak-vocab/index.html` (hanja-dict.js · data.js · app.js · styles.css · img/)

## 한문 방탈출 · 교실을 탈출하라! (`escape-room/`)

주연 님이 만든 수업용 한문 방탈출 게임(v1.2) 단독 HTML을 그대로 올린 페이지.

- URL: https://hakssang1004.github.io/-hanja-detective/escape-room/
- 구성: 교실 7곳(칠판·교탁 등) 사자성어·고사 문제 → 답 숫자 7자리 암호, 제한 시간·힌트·모둠(A~I조) 진행
- 교사용: `교사` 버튼에서 시간·정답·단서·모둠별 보기 순서 설정, 모둠별 학생용 HTML 내려받기
- 실행: `escape-room/index.html` 단일 파일 (외부 의존성 없음)

## 🔍 숨은 한자 찾기 · 성어 편 (`hidden-hanja/`)

주연 님이 보내신 「숨은 한자 찾기(성어)」 HWPX 학습지(19문제)를 웹 게임으로 만든 페이지. 그림은 학습지 원본 이미지를 그대로 사용했다.

- URL: https://hakssang1004.github.io/-hanja-detective/hidden-hanja/
- 구성: 19문제(과유불급~이심전심) — 그림 속에 흩어져 숨어 있는 글자(부수)를 찾아 누르고, 조각을 모아 사자성어 4글자 완성
- 특징: 문제마다 `通` 도장(localStorage) · 그림 확대 보기 · 원본 학습지 보기 · 힌트(내용·힌트·숨어 있는 글자) · 정답 후 음·뜻·글자풀이 해설 · 완주 꽃가루·팡파레·인증서(반·이름)
- 실행: `hidden-hanja/index.html` (data.js · app.js · styles.css · images/)
