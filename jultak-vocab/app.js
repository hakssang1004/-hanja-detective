/* ==========================================================
   app.js — 빠작 한자어휘 · 줄탁동시 탐험대
   ========================================================== */
(function () {
  "use strict";

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const LS_KEY = "jultak-vocab-v1";

  /* ---------------- 저장소 ---------------- */
  function defaultStore() {
    return {
      score: 0,
      cleared: {},          // "1":true ...
      name: "",
      studentId: "",
      xw: {},               // left/right: {cells:{}, solved:[], hints:0}
      played: 0,            // 맞힌 항목 수
      wrong: []             // 오답 기록 [{stage, no, type, at}]
    };
  }
  let store = defaultStore();
  try {
    const raw = JSON.parse(localStorage.getItem(LS_KEY) || "null");
    if (raw && typeof raw === "object") store = Object.assign(defaultStore(), raw);
  } catch (e) { /* ignore */ }
  store.cleared = store.cleared || {};
  store.xw = store.xw || {};
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch (e) { /* ignore */ }
  }

  /* ---------------- 섹션/보기 상속 ---------------- */
  STAGES.forEach(st => {
    let sec = "", bank = null;
    st.questions.forEach(q => {
      if (q.sec) { sec = q.sec; bank = q.bank || null; }
      if (q.bank) bank = q.bank;
      q.sec = sec;
      if (!q.bank) q.bank = bank;
    });
    st.total = st.questions.reduce((a, q) => a + (q.count || 0), 0);
  });

  /* ---------------- 유틸 ---------------- */
  function norm(s) {
    return String(s || "")
      .replace(/[\s\u00a0]/g, "")
      .replace(/[.,!?~'"‘’“”()\[\]<>〈〉]/g, "")
      .replace(/[·・]/g, "")
      .toLowerCase();
  }
  function won(n) { return (n || 0).toLocaleString("ko-KR"); }

  /* ---------------- 한자 음·뜻 사전 ---------------- */
  const DICT_BY_NORM = (() => {
    const m = {};
    Object.keys(HANJA_DICT || {}).forEach(k => { m[norm(k)] = k; });
    return m;
  })();

  function dictEntry(word) {
    if (!word) return null;
    let key = String(word).trim();
    let hit = DICT_BY_NORM[norm(key)];
    if (!hit) {
      // ‘④ 巳’, ‘① 二十一 (21)’ 같은 보기 표기에서 한자/숫자만 남겨 찾기
      const stripped = key.replace(/^[①-⑤⑥⑦⑧⑨⑩]\s*/, "").replace(/\s*\([^)]*\)\s*$/, "");
      hit = DICT_BY_NORM[norm(stripped)];
    }
    if (!hit) return null;
    return Object.assign({ key: hit, word: hit }, HANJA_DICT[hit]);
  }

  function hanjaCardHTML(entry) {
    if (!entry) return "";
    const chars = (entry.chars || []).map(([c, hun, eum]) =>
      `<span class="hj-char"><b>${esc(c)}</b><span class="hj-hun">${esc(hun)}</span><span class="hj-eum">${esc(eum)}</span></span>`
    ).join("");
    const badge = entry.kind ? `<span class="hj-badge">${esc(entry.kind)}</span>` : "";
    return `<div class="hj-card">
      <div class="hj-head">
        <span class="hj-word">${esc(entry.word)}</span>
        ${entry.hanja ? `<span class="hj-hanja">${esc(entry.hanja)}</span>` : ""}
        ${badge}
      </div>
      <div class="hj-cap">📖 한자 음·뜻</div>
      ${chars ? `<div class="hj-chars">${chars}</div>` : ""}
      <div class="hj-def"><b>사전 뜻</b> ${esc(entry.def || "")}</div>
      ${entry.ex ? `<div class="hj-ex"><b>예</b> ${esc(entry.ex)}</div>` : ""}
      ${entry.note ? `<div class="hj-note">${esc(entry.note)}</div>` : ""}
    </div>`;
  }

  function hanjaCardsFor(words) {
    const seen = new Set();
    const cards = [];
    (words || []).forEach(w => {
      const e = dictEntry(w);
      if (!e || seen.has(e.key)) return;
      seen.add(e.key);
      cards.push(hanjaCardHTML(e));
    });
    return cards.length ? `<div class="hj-cards">${cards.join("")}</div>` : "";
  }

  function qAnswerWords(q) {
    if (!q) return [];
    if (q.dictWords) return q.dictWords.slice();
    if (q.type === "match") return (q.pairs || []).map(p => p[1]);
    if (Array.isArray(q.ans)) return q.ans.slice();
    if (typeof q.ans === "string") return [q.ans];
    return [];
  }
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 1900);
  }
  function buzz() { if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} } }

  /* ---------------- 화면 전환 ---------------- */
  const screens = ["home", "quiz", "xw", "final"];
  function show(name) {
    screens.forEach(s => $("#screen-" + s).classList.toggle("hidden", s !== name));
    window.scrollTo(0, 0);
  }

  /* ---------------- 점수 ---------------- */
  function addScore(points) {
    store.score = Math.max(0, (store.score || 0) + points);
    save();
    updateScoreChips();
  }
  function updateScoreChips() {
    const hs = $("#homeScore"); if (hs) hs.textContent = won(store.score);
    const qs = $("#quizScore"); if (qs) qs.textContent = won(store.score) + "점";
    const xs = $("#xwScore"); if (xs) xs.textContent = won(store.score) + "점";
  }

  /* ---------------- 홈 ---------------- */
  const ALL_STAGES = [
    ...STAGES.map(st => ({ kind: "quiz", id: st.id, stage: st })),
    { kind: "xw", id: 4, xw: XWORDS.left },
    { kind: "xw", id: 5, xw: XWORDS.right }
  ];

  function stampHTML(id, on) {
    return `<span class="stamp ${on ? "on" : ""}">${on ? "通" : id}</span>`;
  }

  function renderHome() {
    const stamps = ALL_STAGES.map(s => stampHTML(s.id, !!store.cleared[s.id])).join("");
    $("#homeStamps").innerHTML = stamps;
    updateScoreChips();

    $("#stageGrid").innerHTML = ALL_STAGES.map(s => {
      const done = !!store.cleared[s.id];
      if (s.kind === "quiz") {
        const st = s.stage;
        return `<button class="stage-card ${done ? "done" : ""}" data-theme="${st.theme}" data-go="quiz" data-id="${st.id}">
          <span class="stage-emoji">${st.emoji}</span>
          <span class="stage-body">
            <span class="stage-kicker">STAGE ${st.id} · ${st.side}</span>
            <span class="stage-name">${st.name}</span>
            <span class="stage-desc">${st.desc}</span>
          </span>
          <span class="stage-mini-stamp">${done ? "通" : "?"}</span>
        </button>`;
      }
      const xw = s.xw;
      return `<button class="stage-card ${done ? "done" : ""}" data-theme="${xw.theme}" data-go="xw" data-id="${xw.stage}">
        <span class="stage-emoji">${xw.emoji}</span>
        <span class="stage-body">
          <span class="stage-kicker">STAGE ${xw.stage} · ${xw.side}</span>
          <span class="stage-name">${xw.title}</span>
          <span class="stage-desc">${xw.desc}</span>
        </span>
        <span class="stage-mini-stamp">${done ? "通" : "?"}</span>
      </button>`;
    }).join("");

    $$("#stageGrid .stage-card").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = Number(btn.dataset.id);
        if (btn.dataset.go === "quiz") startStage(id);
        else startXW(id === 4 ? "left" : "right");
      });
    });
  }

  $("#btnCert").addEventListener("click", () => { renderFinal(); show("final"); });

  /* ---------------- 📚 한자 어휘 사전 (모달) ---------------- */
  let dictAllOpen = false;

  function dictWordsByStage() {
    const out = { 1: [], 2: [], 3: [], 4: [], 5: [] };
    const seen = new Set();
    const push = (word, fallbackStage) => {
      const e = dictEntry(word);
      if (!e || seen.has(e.key)) return;
      seen.add(e.key);
      const st = e.stage || fallbackStage;
      (out[st] = out[st] || []).push(e);
    };
    STAGES.forEach(st => (st.questions || []).forEach(q => {
      qAnswerWords(q).forEach(w => push(w, st.id));
    }));
    ["left", "right"].forEach(side => (XWORDS[side].entries || []).forEach(en => {
      push(en.answer, XWORDS[side].stage);
    }));
    // 보기·해설에만 나오는 어휘도 해당 스테이지에 함께 넣기
    Object.keys(HANJA_DICT).forEach(k => push(k, HANJA_DICT[k].stage || 1));
    return out;
  }

  function renderDict() {
    const body = $("#dictBody");
    if (!body) return;
    const groups = dictWordsByStage();
    body.innerHTML = [1, 2, 3, 4, 5].map(st => {
      const words = groups[st] || [];
      if (!words.length) return "";
      const open = !!store.cleared[st] || dictAllOpen;
      const head = `<div class="dict-sec ${open ? "" : "locked"}">
        <span class="dict-sec-t">${esc(HANJA_STAGE_TITLES[st] || ("STAGE " + st))}</span>
        <span class="dict-sec-n">${words.length}개 어휘 ${open ? "" : "· 🔒"}</span>
      </div>`;
      if (!open) {
        return head + `<p class="dict-lockmsg">🔒 STAGE ${st} 완주 후 공개 — 이 스테이지 어휘 ${words.length}개는 아직 숨겨 두었어요. (스포일러 방지)</p>`;
      }
      const items = words.map(e => `
        <div class="dict-item">
          <div class="di-top">
            <span class="di-word">${esc(e.word)}</span>
            ${e.hanja ? `<span class="di-hanja">${esc(e.hanja)}</span>` : ""}
            ${e.kind ? `<span class="hj-badge">${esc(e.kind)}</span>` : ""}
          </div>
          ${e.chars && e.chars.length ? `<div class="di-chars">` + e.chars.map(([c, hun, eum]) =>
            `<span class="di-char"><b>${esc(c)}</b><i>${esc(hun)}</i><em>${esc(eum)}</em></span>`).join("") + `</div>` : ""}
          <div class="di-def">${esc(e.def || "")}</div>
          ${e.ex ? `<div class="di-ex">예: ${esc(e.ex)}</div>` : ""}
          ${e.note ? `<div class="di-note">${esc(e.note)}</div>` : ""}
        </div>`).join("");
      return head + `<div class="dict-grid">${items}</div>`;
    }).join("");
  }

  function openDict() {
    dictAllOpen = !!(($("#dictAll") || {}).checked);
    renderDict();
    $("#dictOverlay").classList.remove("hidden");
  }
  function closeDict() { $("#dictOverlay").classList.add("hidden"); }
  $("#btnDict").addEventListener("click", openDict);
  $("#dictClose").addEventListener("click", closeDict);
  $("#dictAll").addEventListener("change", e => { dictAllOpen = e.target.checked; renderDict(); });
  $("#dictOverlay").addEventListener("click", e => { if (e.target.id === "dictOverlay") closeDict(); });
  $("#btnReset").addEventListener("click", () => {
    if (!confirm("모든 점수와 通 도장, 퍼즐 기록이 지워집니다.\n정말 처음부터 다시 할까요?")) return;
    store = defaultStore();
    save();
    renderHome();
    toast("새로 시작해요! 화이팅 ✨");
  });

  /* ==========================================================
     퀴즈(스테이지 1~3)
     ========================================================== */
  let run = null;

  function startStage(id) {
    const stage = STAGES.find(s => s.id === id);
    run = { stage, qi: 0, combo: 0, done: 0, busy: false, wrongCount: 0, matchWrong: 0 };
    $("#quizTitle").textContent = `STAGE ${stage.id} · ${stage.side} ${stage.name}`;
    $("#quizBack").onclick = () => { renderHome(); show("home"); };
    show("quiz");
    renderQuestion();
  }

  function updateQuizBar() {
    const st = run.stage;
    const pct = st.total ? Math.min(100, Math.round((run.done / st.total) * 100)) : 0;
    $("#quizProgress").style.width = pct + "%";
    const c = $("#quizCombo");
    c.textContent = "🔥 " + run.combo;
    c.classList.toggle("on", run.combo > 0);
    updateScoreChips();
  }

  function renderQuestion() {
    const st = run.stage;
    if (run.qi >= st.questions.length) return finishStage();
    const q = st.questions[run.qi];
    run.busy = false;
    run.hintUsed = false;
    run.wrongCount = 0;
    run.matchWrong = 0;
    updateQuizBar();

    const wrap = $("#quizStage");
    const card = document.createElement("div");
    card.className = "qcard";
    card.dataset.type = q.type;

    const tagText = q.tag ? q.tag : (q.type === "match" ? "짝 찾기" : q.type === "fillq" ? "빈칸 완성" : q.type === "choice" || q.type === "imgchoice" ? "고르기" : q.type === "ox" ? "O / X" : "쓰기");

    let inner = `
      <div class="qno">
        <span class="qno-num">${q.no}</span>
        <span class="qno-tag">${tagText}</span>
      </div>`;

    if (q.sec) inner += `<div class="qsec">${esc(q.sec)}</div>`;

    if (q.img) {
      inner += `<div class="qimg"><img src="${q.img}" alt="${esc(q.imgAlt || "")}" loading="lazy"></div>`;
    }

    if (q.prompt) inner += `<div class="qprompt">${hl(q.prompt)}</div>`;

    if (q.pattern) {
      inner += `<div class="pattern">` +
        q.pattern.map(p => p ? `<span class="ptile">${esc(p)}</span>` : `<span class="ptile blank">?</span>`).join("") +
        `</div>`;
    }

    if (q.jamo) {
      inner += `<div class="jamo">` + q.jamo.map(j => `<span>${esc(j)}</span>`).join("") + `</div>`;
    }

    if (q.bank) {
      inner += `<div class="bank"><span class="bank-label">〈보기〉</span>` +
        q.bank.map(b => `<span class="bank-item">${esc(b)}</span>`).join("") + `</div>`;
    }

    inner += `<div class="qbody"></div>
      <div class="feedback" id="qFeedback"></div>
      <div class="q-actions" id="qActions"></div>`;

    card.innerHTML = inner;
    wrap.innerHTML = "";
    wrap.appendChild(card);

    const body = $(".qbody", card);
    const actions = $("#qActions", card);

    if (q.type === "write" || q.type === "fillq") {
      body.innerHTML = `<div class="answer-row">
        <input class="answer-input" id="qInput" type="text" autocomplete="off" autocapitalize="off"
          spellcheck="false" placeholder="정답을 쓰고 확인을 눌러요" enterkeyhint="done">
      </div>`;
      const input = $("#qInput", card);
      input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); checkWrite(q); } });
      setTimeout(() => { try { input.focus({ preventScroll: true }); } catch (e) {} }, 60);
      actions.innerHTML = `
        <button class="btn btn-primary" id="qCheck">확인</button>
        <button class="btn btn-hint" id="qHint">💡 힌트</button>`;
      $("#qCheck", card).onclick = () => checkWrite(q);
      $("#qHint", card).onclick = () => useHint(q);
    }

    if (q.type === "choice" || q.type === "imgchoice" || q.type === "ox") {
      let opts = q.type === "ox" ? ["○", "×"] : q.opts;
      if (q.shuffle && q.type !== "ox") {
        opts = opts.slice();
        for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
      }
      body.innerHTML = `<div class="opts" style="${q.type === "ox" ? "grid-template-columns:1fr 1fr" : ""}">` +
        opts.map((o, i) => `<button class="opt ${String(o).length > 14 ? "long" : ""}" data-i="${i}">
            <span class="k">${q.type === "ox" ? (i === 0 ? "O" : "X") : "ABCDE"[i]}</span>
            <span>${esc(o)}</span></button>`).join("") + `</div>`;
      $$(".opt", card).forEach(b => {
        b.onclick = () => checkChoice(q, b, opts[Number(b.dataset.i)], b.dataset.i);
      });
      actions.innerHTML = `<button class="btn btn-hint" id="qHint">💡 힌트</button>`;
      $("#qHint", card).onclick = () => useHint(q);
    }

    if (q.type === "match") {
      body.innerHTML = `<div class="match-wrap" id="matchWrap"></div>`;
      buildMatch(q, $("#matchWrap", card));
      actions.innerHTML = `<button class="btn btn-hint" id="qHint">💡 힌트</button>`;
      $("#qHint", card).onclick = () => useHint(q);
    }

    if (q.type === "maze") {
      actions.innerHTML = `<button class="btn btn-mint" id="qSkip">${nextButtonLabel()}</button>`;
      $("#qSkip", card).onclick = () => nextQuestion();
    }

  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }
  function hl(text) {
    return esc(text)
      .replace(/\( ○○ \)/g, '<span class="hl">( ? )</span>')
      .replace(/\( ○ \)/g, '<span class="hl">( ? )</span>')
      .replace(/\[ ○○ \]/g, '<span class="hl">[ ? ]</span>')
      .replace(/\( ○○○ \)/g, '<span class="hl">( ? )</span>');
  }

  function feedback(kind, msg) {
    const fb = $("#qFeedback", $("#quizStage"));
    if (!fb) return;
    fb.className = "feedback show " + kind;
    fb.innerHTML = msg;
  }

  function useHint(q) {
    if (!run || run.busy) return;
    if (run.hintUsed) { toast("힌트는 문제마다 한 번!"); return; }
    run.hintUsed = true;
    addScore(-3);
    feedback("ok", "💡 <b>힌트</b> " + esc(q.hint || "정답의 뜻을 다시 생각해 보세요.") +
      (q.jamo ? ` <span style="opacity:.7">(초성 ${esc(q.jamo.join(" "))})</span>` : ""));
    const inp = $("#qInput", $("#quizStage"));
    if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) {} }
  }

  function checkWrite(q) {
    if (!run || run.busy) return;
    const input = $("#qInput", $("#quizStage"));
    if (!input) return;
    const val = input.value.trim();
    if (!val) { toast("정답을 먼저 써 주세요!"); input.focus(); return; }
    const ok = (q.ans || []).some(a => norm(a) === norm(val));
    if (ok) correct(q, val);
    else wrong(input);
  }

  function checkChoice(q, btn, label, idx) {
    if (run.busy) return;
    const ok = norm(label) === norm(q.ans) || norm(q.ans).includes(norm(label)) && norm(label).length > 1;
    if (ok) {
      btn.classList.add("right");
      $$(".opt", btn.parentElement).forEach(b => { if (b !== btn) b.classList.add("dim"); });
      correct(q, label);
    } else {
      btn.classList.add("wrong");
      setTimeout(() => btn.classList.remove("wrong"), 420);
      wrong(btn);
    }
  }

  function answerText(q) {
    if (q.type === "match") return (q.pairs || []).map(p => p[1]).join(", ");
    if (Array.isArray(q.ans)) return q.ans[0] || "";
    return q.ans || "";
  }

  /* ---------------- 정답 확인 칸 — 정답·해설·한자 카드 + 안내 & 다음 버튼 ----------------
     맞히든 두 번 틀리든 무조건 이 칸이 열리고, 아이가 ‘다음 문제 →’ 버튼을
     누를 때까지 그대로 머무릅니다. (자동 넘김 없음) */
  function nextButtonLabel() {
    if (!run) return "다음 문제 →";
    const last = run.qi + 1 >= run.stage.questions.length;
    return last ? "스테이지 결과 보기 →" : "다음 문제 →";
  }

  /* 정답·오답 직후 정답 확인 칸을 띄웁니다. 스스로 넘기지 않습니다.
     opt.wrong=true → 2번 틀린 자동 오답 처리(점수 0점 · 오답 기록)
     opt.gain       → 맞혔을 때 얻은 점수 */
  function showAnswerPanel(q, opt) {
    opt = opt || {};
    if (!run) return;
    run.busy = true;
    lockQuestion();

    if (q.type === "choice" || q.type === "imgchoice" || q.type === "ox") {
      $$("#quizStage .opt").forEach(b => {
        const label = b.querySelector("span:last-child");
        const isAns = label && norm(label.textContent) === norm(q.ans);
        b.classList.add("dim");
        b.disabled = true;
        if (isAns) { b.classList.remove("dim"); b.classList.add("right"); }
      });
    }

    let msg;
    if (q.type === "match") {
      msg = (opt.wrong ? "" : "세 짝을 모두 찾았어요! ") + "정답은 " +
        (q.pairs || []).map(p => `<b>${esc(p[1])}</b> <span style='opacity:.75'>(${esc(p[0])})</span>`).join(" · ") + " 이에요.";
      if (q.explain) msg += `<br><span style='opacity:.9'>${esc(q.explain)}</span>`;
    } else {
      const answer = (opt.shown != null && opt.shown !== "") ? opt.shown : answerText(q);
      msg = `정답은 <b>${esc(answer)}</b> 이에요.`;
      if (q.explain) msg += `<br><span style='opacity:.9'>${esc(q.explain)}</span>`;
      else if (q.hint) msg += ` <span style='opacity:.75'>— ${esc(q.hint)}</span>`;
    }

    if (opt.wrong) {
      msg += `<br><span class="ans-flag">❌ 오답 처리 · 점수 0점 · 오답 기록에 남겼어요</span>`;
    } else {
      msg += `<br><span class="ans-flag">✅ 정답 · +${opt.gain || 0}점` +
        (opt.bonus ? ` (콤보 +${opt.bonus})` : "") + `</span>`;
    }
    const fb = $("#qFeedback", $("#quizStage"));
    if (fb) {
      fb.className = "feedback show reveal-panel " + (opt.wrong ? "reveal" : "ok");
      fb.innerHTML = `<div class="reveal-head">🔎 정답 확인</div>
        <div class="reveal-body">${msg}</div>
        ${hanjaCardsFor(qAnswerWords(q))}
        <div class="reveal-next" id="qRevealNext">
          <p class="reveal-guide">정답과 뜻을 확인한 뒤 아래 버튼을 눌러 다음으로 넘어가세요.</p>
          <button class="btn btn-primary btn-next" id="qNext">${nextButtonLabel()}</button>
        </div>`;
      const next = $("#qNext", fb);
      if (next) next.onclick = () => nextQuestion();
      const jump = $("#qRevealNext", fb);
      if (jump) setTimeout(() => {
        try { jump.scrollIntoView({ behavior: "smooth", block: "center" }); }
        catch (e) { try { jump.scrollIntoView(false); } catch (e2) {} }
      }, 120);
    }
    const actions = $("#qActions", $("#quizStage"));
    if (actions) actions.innerHTML = "";
  }

  function lockQuestion() {
    const card = $("#quizStage .qcard");
    if (!card) return;
    $$(".opt", card).forEach(b => { b.disabled = true; });
    $$(".match-item", card).forEach(b => { b.disabled = true; });
    const inp = $("#qInput", card);
    if (inp) { inp.disabled = true; try { inp.blur(); } catch (e) {} }
  }

  /* 오답 기록 — 스테이지·문항 번호를 저장해 둡니다 */
  function recordWrong(q) {
    store.wrong = store.wrong || [];
    store.wrong.push({ stage: run.stage.id, no: q.no, type: q.type, at: new Date().toISOString() });
    save();
  }

  function wrong(node) {
    if (!run || run.busy) return;
    run.combo = 0;
    run.wrongCount = (run.wrongCount || 0) + 1;
    updateQuizBar();
    buzz();
    if (node) { node.classList.add("wrong"); setTimeout(() => node.classList.remove("wrong"), 420); }
    const q = run.stage.questions[run.qi];
    if (run.wrongCount >= 2) {
      run.busy = true;
      const qi = run.qi;
      recordWrong(q);
      run.done += (q.count == null ? 1 : q.count);
      updateQuizBar();
      feedback("bad", "아쉬워요! 두 번 틀렸으니 <b>오답 처리</b>하고 정답과 해설을 볼게요.");
      setTimeout(() => {
        if (!run || run.qi !== qi) return;
        showAnswerPanel(q, { wrong: true });
      }, 550);
      return;
    }
    feedback("bad", "아쉬워요! 다시 도전해 볼까요? 💪 <span style='opacity:.75'>(콤보가 초기화되었어요 · 한 번 더 틀리면 정답을 보여 줘요)</span>");
    const input = $("#qInput", $("#quizStage"));
    if (input) { try { input.focus({ preventScroll: true }); } catch (e) {} }
  }

  function correct(q, shown) {
    if (!run || run.busy) return;
    const items = q.count == null ? 1 : q.count;
    run.combo += 1;
    const bonus = run.hintUsed ? 0 : Math.min(run.combo - 1, 6) * 2;
    const gain = 10 * items + bonus;
    addScore(gain);
    store.played = (store.played || 0) + items;
    save();
    run.done += items;
    updateQuizBar();
    buzz();
    showAnswerPanel(q, {
      gain, bonus,
      shown: (q.type === "write" || q.type === "fillq") ? shown : null
    });
  }

  function nextQuestion() {
    if (!run) return;
    run.qi += 1;
    renderQuestion();
  }

  /* ---------- 짝 찾기 ---------- */
  function buildMatch(q, wrap) {
    const pairs = q.pairs;
    wrap.innerHTML = `<div class="match-col left" id="mLeft"></div><div class="match-col right" id="mRight"></div>`;
    const L = $("#mLeft", wrap), R = $("#mRight", wrap);
    // 왼쪽: 뜻 (원래 순서), 오른쪽: 어휘 섞기
    L.innerHTML = pairs.map((p, i) => `<button class="match-item left" data-p="${i}"><span class="dot"></span><span>${esc(p[0])}</span></button>`).join("");
    const order = pairs.map((p, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    R.innerHTML = order.map(i => `<button class="match-item right" data-p="${i}"><span class="dot"></span><span>${esc(pairs[i][1])}</span></button>`).join("");

    let selL = null, selR = null, matched = 0;
    const tap = (node, side) => {
      if (node.classList.contains("paired")) return;
      if (side === "left") { if (selL) selL.classList.remove("sel"); selL = node; }
      else { if (selR) selR.classList.remove("sel"); selR = node; }
      node.classList.add("sel");
      if (selL && selR) {
        if (selL.dataset.p === selR.dataset.p) {
          selL.classList.remove("sel"); selR.classList.remove("sel");
          selL.classList.add("paired"); selR.classList.add("paired");
          matched++;
          addScore(8); run.combo += 1; run.done += 1; store.played = (store.played || 0) + 1; save();
          updateQuizBar();
          selL = selR = null;
          if (matched === pairs.length) {
            addScore(6);
            showAnswerPanel(q, { gain: 6 });
          } else {
            feedback("ok", `짝을 찾았어요! (${matched}/${pairs.length})`);
          }
        } else {
          const a = selL, b = selR;
          a.classList.add("wrong"); b.classList.add("wrong");
          run.combo = 0; updateQuizBar(); buzz();
          run.matchWrong = (run.matchWrong || 0) + 1;
          selL = selR = null;
          if (run.matchWrong >= 2) {
            run.busy = true;
            const qi = run.qi;
            recordWrong(q);
            run.done += (q.count == null ? 1 : q.count);
            updateQuizBar();
            $$(".match-item", wrap).forEach(n => { n.classList.add("dim"); n.disabled = true; });
            feedback("bad", "아쉬워요! 짝을 두 번 잘못 골랐으니 <b>오답 처리</b>하고 정답과 해설을 볼게요.");
            setTimeout(() => {
              if (!run || run.qi !== qi) return;
              showAnswerPanel(q, { wrong: true });
            }, 550);
            return;
          }
          feedback("bad", "짝이 아니에요. 다시 골라 볼까요?");
          setTimeout(() => { a.classList.remove("wrong", "sel"); b.classList.remove("wrong", "sel"); }, 420);
        }
      }
    };
    $$(".match-item.left", wrap).forEach(n => n.onclick = () => tap(n, "left"));
    $$(".match-item.right", wrap).forEach(n => n.onclick = () => tap(n, "right"));
  }

  /* ---------- 스테이지 클리어 ---------- */
  function finishStage() {
    const st = run.stage;
    const first = !store.cleared[st.id];
    store.cleared[st.id] = true;
    save();
    fireConfetti(1400);
    $("#clearStamp").textContent = "通";
    $("#clearTitle").textContent = `STAGE ${st.id} 클리어!`;
    $("#clearSub").innerHTML = `${esc(st.side)} ${esc(st.name)} 완료!<br>‘通’ 도장을 받았어요.` +
      (first ? "<br><span style='color:#C08FB0'>새 도장 +1 🎉</span>" : "");
    const nextQuiz = STAGES.find(s => s.id === st.id + 1);
    const nextIsXW = st.id === 3;
    let html = "";
    if (nextQuiz) html += `<button class="btn btn-primary" id="clNext">다음 스테이지 →</button>`;
    else if (nextIsXW) html += `<button class="btn btn-primary" id="clNext">가로세로 퍼즐 ① →</button>`;
    html += `<button class="btn btn-ghost" id="clHome">스테이지 선택</button>`;
    $("#clearActions").innerHTML = html;
    const nx = $("#clNext");
    if (nx) nx.onclick = () => {
      hideClear();
      if (nextQuiz) startStage(nextQuiz.id); else startXW("left");
    };
    $("#clHome").onclick = () => { hideClear(); renderHome(); show("home"); };
    $("#clearOverlay").classList.remove("hidden");
  }
  function hideClear() { $("#clearOverlay").classList.add("hidden"); }

  /* ==========================================================
     가로세로 낱말 퍼즐 (스테이지 4~5)
     ========================================================== */
  let xw = null;

  function xwState(id) {
    if (!store.xw[id]) store.xw[id] = { cells: {}, solved: [], hints: 0 };
    store.xw[id].cells = store.xw[id].cells || {};
    store.xw[id].solved = store.xw[id].solved || [];
    return store.xw[id];
  }

  function entryKey(e) { return e.dir + "-" + e.num; }
  function entryCells(e) {
    const cells = [];
    for (let i = 0; i < e.len; i++) {
      cells.push(e.dir === "across" ? [e.row, e.col + i] : [e.row + i, e.col]);
    }
    return cells;
  }
  function cellKey(r, c) { return r + "," + c; }

  /* 풀린 열쇠의 한자 음·뜻 카드 (방금 푼 낱말은 계속 보여 줍니다) */
  function renderXWHanja(e, force) {
    const box = $("#xwHanja");
    if (!box) return;
    if (e && (force || xw.st.solved.includes(entryKey(e)))) {
      const card = hanjaCardsFor([e.answer]);
      box.innerHTML = card
        ? `<details class="hj-details"${force ? " open" : ""}><summary>📖 ‘${esc(e.answer)}’ 한자 음·뜻 보기</summary>${card}</details>`
        : "";
    } else if (force === false) {
      box.innerHTML = "";
    }
  }

  function startXW(id) {
    const data = XWORDS[id];
    xw = {
      data,
      st: xwState(id),
      active: null,
      combo: 0
    };
    data.entries.forEach(e => { if (!e.cells) e.cells = entryCells(e); });
    $("#xwTitle").textContent = `STAGE ${data.stage} · ${data.side} ${data.title}`;
    $("#xwBack").onclick = () => { renderHome(); show("home"); };
    const hjBox = $("#xwHanja");
    if (hjBox) hjBox.innerHTML = "";
    buildGrid();
    buildClues();
    // 첫 미해결 열쇠 선택
    const firstUnsolved = data.entries.find(e => !xw.st.solved.includes(entryKey(e))) || data.entries[0];
    selectEntry(firstUnsolved);
    updateXWBar();
    show("xw");
  }

  function buildGrid() {
    const data = xw.data;
    const grid = $("#xwGrid");
    grid.innerHTML = "";
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const cell = document.createElement("div");
        cell.className = "xc";
        cell.dataset.r = r; cell.dataset.c = c;
        if (data.blocked[r][c] === "1") {
          cell.classList.add("block");
        } else {
          const num = data.numbers[r + "," + c];
          if (num) {
            const n = document.createElement("span");
            n.className = "n";
            n.textContent = num;
            cell.appendChild(n);
          }
          const txt = document.createElement("span");
          txt.className = "ch";
          cell.appendChild(txt);
          cell.addEventListener("click", () => onCellClick(r, c));
        }
        grid.appendChild(cell);
      }
    }
    paintGrid();
  }

  function paintGrid() {
    const data = xw.data, st = xw.st;
    const act = xw.active;
    const actCells = act ? new Set(act.cells.map(([r, c]) => cellKey(r, c))) : new Set();
    const solvedCells = new Set();
    data.entries.forEach(e => {
      if (st.solved.includes(entryKey(e))) {
        const upto = Math.min(e.len, (e.answer || "").length + (e.spare ? 0 : 0));
        e.cells.forEach(([r, c], i) => {
          if (i < ((e.answer || "").length)) solvedCells.add(cellKey(r, c));
        });
      }
    });
    $$("#xwGrid .xc").forEach(cell => {
      const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
      const k = cellKey(r, c);
      const ch = $(".ch", cell);
      if (cell.classList.contains("block")) return;
      const letter = st.cells[k] || "";
      if (ch) ch.textContent = letter;
      cell.classList.toggle("hl", actCells.has(k));
      cell.classList.toggle("done", solvedCells.has(k));
      // spare 칸 표시 (정답 길이보다 긴 칸)
      let spare = false;
      data.entries.forEach(e => {
        if (e.spare && e.cells.some(([er, ec], i) => er === r && ec === c && i >= (e.answer || "").length)) {
          if (xw.active === e || st.solved.includes(entryKey(e))) spare = true;
        }
      });
      cell.classList.toggle("spare", spare);
      if (spare && !letter && ch) ch.textContent = "·";
    });
    // 현재 칸 표시
    const cur = xw.cursor;
    if (cur) {
      const cell = $(`#xwGrid .xc[data-r="${cur[0]}"][data-c="${cur[1]}"]`);
      if (cell) cell.classList.add("cur");
    }
  }

  function buildClues() {
    const data = xw.data, st = xw.st;
    const groups = [
      { dir: "across", label: "가로 열쇠 ➡️" },
      { dir: "down", label: "세로 열쇠 ⬇️" }
    ];
    $("#xwClues").innerHTML = groups.map(g => {
      const list = data.entries.filter(e => e.dir === g.dir)
        .sort((a, b) => a.row - b.row || a.col - b.col);
      return `<div class="clue-box" data-dir="${g.dir}">
        <div class="clue-head">${g.label}</div>
        ${list.map(e => {
          const solved = st.solved.includes(entryKey(e));
          return `<div class="clue-item ${solved ? "solved" : ""}" data-key="${entryKey(e)}">
            <span class="clue-no">${circle(e.num)}</span>
            <span class="clue-txt">${esc(e.clue)}</span>
            <span class="clue-len">${(e.answer || "").length}글자</span>
          </div>`;
        }).join("")}
      </div>`;
    }).join("");

    $$("#xwClues .clue-item").forEach(item => {
      item.addEventListener("click", () => {
        const [dir, num] = item.dataset.key.split("-");
        const e = xw.data.entries.find(x => x.dir === dir && x.num === Number(num));
        if (e) selectEntry(e);
      });
    });
  }

  function circle(n) {
    // 1~20 원숫자
    const chars = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫", "⑬", "⑭", "⑮", "⑯", "⑰", "⑱", "⑲", "⑳"];
    return chars[n - 1] || String(n);
  }

  function onCellClick(r, c) {
    const data = xw.data;
    const here = data.entries.filter(e => e.cells.some(([er, ec]) => er === r && ec === c));
    if (!here.length) return;
    // 같은 칸을 다시 누르면 방향 전환
    if (xw.active && xw.active.cells.some(([er, ec]) => er === r && ec === c) && here.length > 1) {
      const other = here.find(e => e !== xw.active);
      if (other) { selectEntry(other, [r, c]); return; }
    }
    // 현재 방향 우선
    const prefer = here.find(e => e.dir === (xw.active ? xw.active.dir : "across")) || here[0];
    selectEntry(prefer, [r, c]);
  }

  function selectEntry(e, cursor) {
    xw.active = e;
    xw.cursor = cursor || null;
    const num = $("#xwActiveNum"), dir = $("#xwActiveDir"), clue = $("#xwActiveClue");
    num.textContent = circle(e.num);
    dir.textContent = e.dir === "across" ? "가로 ➡️" : "세로 ⬇️";
    clue.textContent = e.clue;
    // 입력창에 현재까지의 글자
    const cur = e.cells.map(([r, c]) => xw.st.cells[cellKey(r, c)] || "").join("");
    const input = $("#xwInput");
    input.disabled = false;
    input.value = cur.replace(/·/g, "");
    input.maxLength = e.len;
    const clen = e.spare ? (e.answer || "").length : e.len;
    input.placeholder = `${clen}칸 · 답을 쓰고 확인!`;
    $("#xwMsg").textContent = e.note || "";
    $("#xwMsg").className = "xw-msg";
    const acts = $("#xwActions");
    if (acts) acts.innerHTML = "";
    if (xw.st.solved.includes(entryKey(e))) renderXWHanja(e);
    // 열쇠 목록 하이라이트
    $$("#xwClues .clue-item").forEach(i => i.classList.toggle("active", i.dataset.key === entryKey(e)));
    paintGrid();
    if (e.dir === "across") { /* 자동 포커스는 모바일 키보드 방해 → 직접 입력 시에만 */ }
  }

  $("#xwInput").addEventListener("focus", () => {
    // 현재 열쇠의 첫 빈 칸을 커서로
    if (!xw || !xw.active) return;
    const idx = xw.active.cells.findIndex(([r, c]) => !xw.st.cells[cellKey(r, c)]);
    xw.cursor = xw.active.cells[idx < 0 ? 0 : idx];
    paintGrid();
  });
  $("#xwInput").addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); checkXW(); }
  });
  $("#xwCheck").addEventListener("click", checkXW);
  $("#xwHint").addEventListener("click", hintXW);

  function placeAnswer(e, answer) {
    const letters = answer.split("");
    e.cells.forEach(([r, c], i) => {
      if (i < letters.length) xw.st.cells[cellKey(r, c)] = letters[i];
    });
    if (!xw.st.solved.includes(entryKey(e))) xw.st.solved.push(entryKey(e));
    save();
  }

  function checkXW() {
    const e = xw.active;
    if (!e) return;
    if (xw.st.solved.includes(entryKey(e))) { msgXW("이미 완성한 열쇠예요! 다른 열쇠를 골라 보세요.", "ok"); return; }
    const raw = $("#xwInput").value;
    const val = norm(raw);
    if (!val) { msgXW("답을 먼저 써 주세요!", "bad"); return; }
    const cands = [e.answer, ...(e.alt || [])].map(norm);
    if (cands.includes(val)) {
      xw.combo += 1;
      e.answer && placeAnswer(e, e.answer);
      const bonus = Math.min(xw.combo - 1, 6) * 2;
      addScore(12 + bonus);
      store.played = (store.played || 0) + 1;
      save();
      renderXWHanja(e, true);
      updateXWBar();
      buildClues();
      paintGrid();
      buzz();
      /* 정답을 확인한 뒤 ‘다음 열쇠 →’(마지막 낱말이면 ‘퍼즐 완료 →’)를 눌러 넘어갑니다.
         저절로 다른 열쇠로 넘어가지 않아요. */
      const nextE = xw.data.entries.find(x => !xw.st.solved.includes(entryKey(x)));
      const inp = $("#xwInput");
      inp.value = "";
      inp.disabled = true;
      msgXW(`정답! ${e.answer}  +${12 + bonus}점 🎉`, "ok", {
        label: nextE ? "다음 열쇠 →" : "퍼즐 완료 →",
        fn: () => {
          if (nextE) { inp.disabled = false; selectEntry(nextE); }
          else xwComplete();
        }
      });
    } else {
      xw.combo = 0;
      updateXWBar();
      msgXW("아쉬워요, 다시 도전! (힌트를 눌러 한 글자씩 볼 수 있어요)", "bad");
      const box = $("#xwActive");
      box.classList.remove("wrong");
      void box.offsetWidth;
      buzz();
      $("#xwInput").select();
    }
  }

  function hintXW() {
    const e = xw.active;
    if (!e) return;
    if (xw.st.solved.includes(entryKey(e))) { msgXW("이미 완성한 열쇠예요!", "ok"); return; }
    const answer = e.answer || "";
    let idx = -1;
    for (let i = 0; i < Math.min(e.len, answer.length); i++) {
      const [r, c] = e.cells[i];
      if (xw.st.cells[cellKey(r, c)] !== answer[i]) { idx = i; break; }
    }
    if (idx < 0) { msgXW("이미 다 채워졌어요! 확인을 눌러 보세요.", "ok"); return; }
    const [r, c] = e.cells[idx];
    xw.st.cells[cellKey(r, c)] = answer[idx];
    addScore(-3);
    xw.st.hints = (xw.st.hints || 0) + 1;
    save();
    $("#xwInput").value = e.cells.map(([rr, cc], i) => (i < answer.length ? (xw.st.cells[cellKey(rr, cc)] || "") : "")).join("");
    paintGrid();
    msgXW(`힌트! ${idx + 1}번째 글자는 ‘${answer[idx]}’`, "ok");
  }

  function msgXW(text, kind, action) {
    const m = $("#xwMsg");
    const acts = $("#xwActions");
    m.className = "xw-msg " + (kind || "");
    if (acts) acts.innerHTML = "";
    if (!action) { m.textContent = text; return; }
    m.innerHTML = `<span class="xw-msg-t">${esc(text)}</span>
      <span class="xw-guide">한자 뜻을 확인한 뒤 아래 버튼을 눌러 이어 가세요.</span>`;
    if (!acts) return;
    acts.innerHTML = `<button class="btn btn-primary xw-next" id="xwNext">${esc(action.label)}</button>`;
    const btn = $("#xwNext", acts);
    if (btn) btn.onclick = action.fn;
  }

  function updateXWBar() {
    const total = xw.data.entries.length;
    const done = xw.st.solved.length;
    $("#xwProgress").style.width = Math.round((done / total) * 100) + "%";
    const c = $("#xwCombo");
    c.textContent = "🔥 " + xw.combo;
    c.classList.toggle("on", xw.combo > 0);
    updateScoreChips();
  }

  function xwComplete() {
    const data = xw.data;
    const first = !store.cleared[data.stage];
    store.cleared[data.stage] = true;
    save();
    fireConfetti(1600);
    $("#clearStamp").textContent = "通";
    $("#clearTitle").textContent = `STAGE ${data.stage} 클리어!`;
    $("#clearSub").innerHTML = `${esc(data.side)} ${esc(data.title)} 완성!<br>낱말 ${data.entries.length}개를 모두 채웠어요.` +
      (first ? "<br><span style='color:#C08FB0'>새 도장 +1 🎉</span>" : "");
    const nextId = data.stage === 4 ? 5 : null;
    let html = "";
    if (nextId) html += `<button class="btn btn-primary" id="clNext">가로세로 퍼즐 ② →</button>`;
    else html += `<button class="btn btn-primary" id="clNext">🎓 완주 인증서 보기</button>`;
    html += `<button class="btn btn-ghost" id="clHome">스테이지 선택</button>`;
    $("#clearActions").innerHTML = html;
    $("#clNext").onclick = () => {
      hideClear();
      if (nextId) startXW(nextId === 5 ? "right" : "left");
      else { renderFinal(); show("final"); }
    };
    $("#clHome").onclick = () => { hideClear(); renderHome(); show("home"); };
    $("#clearOverlay").classList.remove("hidden");
  }

  /* ==========================================================
     완주 인증서
     ========================================================== */
  function renderFinal() {
    const clearedAll = ALL_STAGES.every(s => store.cleared[s.id]);
    const date = new Date();
    const dateStr = `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;
    $("#finalWrap").innerHTML = `
      <div class="final-hero">
        <h2>${clearedAll ? "🎉 줄탁동시 탐험대 완주!" : "🎓 완주 인증서"}</h2>
        <p>${clearedAll ? "5개 스테이지를 모두 통과했어요. 정말 대단해요!" : "아직 남은 스테이지가 있어요. 인증서는 언제든 다시 볼 수 있어요."}</p>
      </div>
      <div class="cert" id="cert">
        <div class="cert-title">수 료 증</div>
        <div class="cert-main">한자 어휘 탐험대</div>
        <div class="cert-name" id="certName">${esc(store.name || "이름을 적어 주세요")}</div>
        <div class="cert-no" id="certNo">${store.studentId ? esc(store.studentId) : "학번"}</div>
        <p class="cert-body">
          위 사람은 <b>[빠작] 한자 어휘 교재 활용 학습자료</b>의<br>
          5개 스테이지(어휘 학습 ${TOTAL_ITEMS}문항 · 가로세로 낱말 퍼즐 2종)를<br>
          성실히 완수하였으므로 이 증서를 드립니다.
        </p>
        <div class="cert-date">${dateStr}</div>
        <div class="cert-seal">通</div>
      </div>
      <div class="cert-form">
        <input id="inName" type="text" placeholder="이름" value="${esc(store.name || "")}" maxlength="12">
        <input id="inNo" type="text" placeholder="학번 (예: 3-5)" value="${esc(store.studentId || "")}" maxlength="12">
        <button class="btn btn-primary" id="saveCert">저장</button>
      </div>
      <div class="stat-row">
        <div class="stat"><b>${won(store.score)}</b><span>모은 점수</span></div>
        <div class="stat"><b>${Object.keys(store.cleared).filter(k => store.cleared[k]).length}/5</b><span>通 도장</span></div>
        <div class="stat"><b>${store.played || 0}</b><span>맞힌 문제</span></div>
      </div>
      <p class="foot-note">오답 기록 ${(store.wrong || []).length}개 · 두 번 틀린 문제는 자동으로 오답 처리되고 정답·해설을 확인해요. 정답을 본 뒤 ‘다음 문제 →’ 버튼을 눌러 넘어가요.</p>
      <div class="home-tools" style="margin-top:16px">
        <button class="mini-btn" id="printCert">🖨️ 인쇄 / PDF 저장</button>
        <button class="mini-btn ghost" id="backHome">← 처음으로</button>
      </div>`;

    $("#saveCert").onclick = () => {
      store.name = $("#inName").value.trim();
      store.studentId = $("#inNo").value.trim();
      save();
      $("#certName").textContent = store.name || "이름을 적어 주세요";
      $("#certNo").textContent = store.studentId || "학번";
      toast("저장했어요! 🎓");
    };
    $("#printCert").onclick = () => {
      document.body.classList.add("printing-cert");
      setTimeout(() => { window.print(); document.body.classList.remove("printing-cert"); }, 60);
    };
    $("#backHome").onclick = () => { renderHome(); show("home"); };
  }

  /* ==========================================================
     꽃가루
     ========================================================== */
  const cv = $("#confetti");
  let ctx = cv.getContext("2d");
  let parts = [], confUntil = 0, confRAF = 0;
  function sizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = window.innerWidth * dpr;
    cv.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", sizeCanvas);

  function fireConfetti(ms) {
    sizeCanvas();
    cv.classList.remove("hidden");
    const colors = ["#F486AC", "#9C86E8", "#5FC9A3", "#E0AE2E", "#5FA9E4", "#F09A5F", "#FFD8E6"];
    for (let i = 0; i < 110; i++) {
      parts.push({
        x: window.innerWidth * (0.5 + (Math.random() - 0.5) * 0.7),
        y: -20 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 3.4,
        vy: 2 + Math.random() * 4,
        w: 6 + Math.random() * 7,
        h: 8 + Math.random() * 10,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.28,
        c: colors[(Math.random() * colors.length) | 0],
        life: 1
      });
    }
    confUntil = performance.now() + (ms || 1500);
    if (!confRAF) confRAF = requestAnimationFrame(tick);
  }

  function tick(t) {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    parts.forEach(p => {
      p.vy += 0.05;
      p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      if (p.y > window.innerHeight + 40) p.life = 0;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    parts = parts.filter(p => p.life > 0);
    if (parts.length && performance.now() < confUntil + 2500) {
      confRAF = requestAnimationFrame(tick);
    } else {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      cv.classList.add("hidden");
      parts = []; confRAF = 0;
    }
  }

  /* ---------------- 시작 ---------------- */
  renderHome();
  show("home");
})();
