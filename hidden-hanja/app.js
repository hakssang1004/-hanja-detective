/* ==========================================================
   숨은 한자 찾기 · 성어 편  (app.js)
   원본 학습지 HWPX 「숨은 한자 찾기(성어)」 · 18문제 (5번 다다익선 제외, 2026-12-05)
   ========================================================== */
(function () {
  "use strict";

  const DATA = window.HH_DATA || [];
  const TOTAL = DATA.length;
  const KEY = "hanjaHiddenSeong_v1";

  /* 그림 속 숨은 파자 좌표 · 생활 예문 붙이기 */
  const HOTS = window.HH_HOT || {};
  const EXS = window.HH_EX || {};
  const R_DEF = window.HH_R || 5.6;
  DATA.forEach((d) => {
    d.hot = (HOTS[d.id] || []).slice();
    d.ex = EXS[d.id] || "";
  });
  const fmtTime = (sec) => {
    if (sec == null) return "—";
    const m = Math.floor(sec / 60), s = sec % 60;
    return (m ? m + "분 " : "") + s + "초";
  };
  const statOf = (ids) => {
    let miss = 0, sec = 0, n = 0;
    ids.forEach((id) => {
      const st = store.stats[id];
      if (!st) return;
      miss += st.miss || 0; sec += st.sec || 0; n += st.n || 0;
    });
    return n ? { miss, sec, n } : null;
  };
  const accOf = (st) => {
    if (!st) return null;
    const total = st.n + st.miss;   // 찾은 개수 + 헛누른 횟수
    return total ? Math.round((st.n / total) * 100) : 100;
  };

  /* 4개 세트(4·5·5·4) — 잠금 없이 어느 세트든 바로 들어갈 수 있다 */
  const SETS = [
    { id: 1, from: 1, to: 4 },
    { id: 2, from: 5, to: 9 },
    { id: 3, from: 10, to: 14 },
    { id: 4, from: 15, to: 18 }
  ].map((s) => Object.assign(s, { items: DATA.filter((d) => d.id >= s.from && d.id <= s.to) }));
  const SET_SHAPE = SETS.map((s) => s.items.length).join("·");   // '4·5·5·4'
  const setOfStage = (id) => SETS.find((s) => id >= s.from && id <= s.to) || SETS[0];
  const setCleared = (s) => s.items.filter((d) => store.cleared[d.id]).length;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* 以의 왼쪽 파자(乚+丶) — 유니코드 1글자로 없는 모양이라 인라인 SVG로 그린다.
     Noto Serif KR(명조체)의 以 윤곽에서 왼쪽 부분만 떼어 같은 획 굵기·명조 느낌을 맞췄다. */
  const GLYPHS = {
    "以L": '<svg class="hh-svg" viewBox="0 0 665 818" aria-hidden="true" focusable="false"><path d="M366 130L355 139C416 195 498 289 524 359C602 410 647 246 366 130ZM18 715L61 800C71 796 79 785 82 774C264 691 400 619 501 566L495 552C403 586 310 619 230 647L220 55C245 51 253 41 254 27L154 18L164 669C102 690 51 707 18 715Z"/></svg>'
  };
  const glyphHTML = (p) => GLYPHS[p] || esc(p);
  const partsHTML = (s) => String(s == null ? "" : s).split("+").map((t) => glyphHTML(t.trim())).join("+");

  /* ---------------- 저장 ---------------- */
  const fresh = () => ({ found: {}, cleared: {}, quizBest: {}, stats: {}, hintUsed: {}, name: "", ban: "", sound: true, last: 1 });
  let store = fresh();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) store = Object.assign(fresh(), JSON.parse(raw));
  } catch (e) {}
  store.found = store.found || {};
  store.cleared = store.cleared || {};
  store.quizBest = store.quizBest || {};
  store.stats = store.stats || {};
  store.hintUsed = store.hintUsed || {};
  delete store.seen;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };
  const clearedCount = () => TOTAL - DATA.filter((d) => !store.cleared[d.id]).length;

  /* 진행 기록 이행 — 2026-12-05 다다익선(옛 5번)을 빼고 번호를 당겼다(옛 6~19번 → 5~18번).
     옛 기록이 남아 있는 기기에서도 도장·찾은 조각이 엉뚝한 문제로 옮겨 가지 않도록 옮겨 담는다. */
  const STORE_V = 2;
  const oldToNewId = (id) => {
    const n = Number(id);
    if (!isFinite(n) || n === 5) return null;
    return n > 5 ? n - 1 : n;
  };
  (function migrateStore() {
    if ((store.v || 1) >= STORE_V) return;
    const remap = (obj) => {
      const out = {};
      Object.keys(obj || {}).forEach((k) => {
        const n = oldToNewId(k);
        if (n != null) out[n] = obj[k];
      });
      return out;
    };
    store.found = remap(store.found);
    store.cleared = remap(store.cleared);
    store.stats = remap(store.stats);
    SETS.forEach((s) => {          // 1세트는 문제 수가 줄어 옛 최고 점수가 넘칠 수 있다
      const b = store.quizBest[s.id];
      if (b != null && b > s.items.length) store.quizBest[s.id] = s.items.length;
    });
    const last = oldToNewId(store.last);
    store.last = last == null ? 1 : last;
    store.v = STORE_V;
    save();
  })();

  /* ---------------- 소리 ---------------- */
  let actx = null;
  function AC() {
    if (!store.sound) return null;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      return actx;
    } catch (e) { return null; }
  }
  function tone(freq, dur, type, gain, delay, glideTo) {
    const ac = AC(); if (!ac) return;
    const t0 = ac.currentTime + (delay || 0);
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t0);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain == null ? 0.14 : gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  const sfx = {
    found() { tone(880, 0.11, "triangle", 0.12); tone(1320, 0.1, "sine", 0.07, 0.06); },
    untick() { tone(520, 0.08, "sine", 0.07); },
    tap() { tone(660, 0.05, "sine", 0.05); },
    wrong() { tone(200, 0.22, "sawtooth", 0.09); tone(150, 0.26, "sawtooth", 0.08, 0.1); },
    correct() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.24, "triangle", 0.11, i * 0.1)); },
    slam() { tone(120, 0.2, "square", 0.16, 0, 60); tone(70, 0.3, "sine", 0.18, 0.02); },
    fanfare() {
      const m = [[523.25, 0], [523.25, .14], [523.25, .28], [659.25, .42], [783.99, .62], [1046.5, .86], [783.99, 1.06], [1046.5, 1.22]];
      m.forEach(([f, d], i) => tone(f, i === 5 ? 0.5 : 0.26, "triangle", 0.12, d));
      [261.63, 329.63, 392.0].forEach((f, i) => tone(f, 1.0, "sine", 0.06, 0.86 + i * 0.02));
    }
  };

  /* ---------------- 화면 전환 ---------------- */
  function show(which) {
    ["screenHome", "screenSet", "screenPlay", "screenQuiz", "screenCert"].forEach((id) => $("#" + id).classList.toggle("hidden", id !== which));
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }
  function paintHeader() {
    const n = clearedCount();
    $("#stampCount").textContent = n + "/" + TOTAL;
    $("#boardCount").textContent = n + " / " + TOTAL;
    $("#playProgTxt").textContent = "도장 " + n + "/" + TOTAL;
    $("#playProgBar").style.width = (n / TOTAL) * 100 + "%";
    $("#soundBtn").textContent = store.sound ? "🔊" : "🔇";
    $("#soundBtn").title = store.sound ? "소리 끄기" : "소리 켜기";
  }

  const thumbOf = (d) => d.img.replace("images/stage", "images/thumbs/t").replace(".png", ".jpg");

  /* ---------------- 홈 ---------------- */
  const stageCardHtml = (d) => {
    const on = !!store.cleared[d.id];
    return `<button class="stage-card ${on ? "done" : ""}" data-id="${d.id}">
      <span class="thumb"><img loading="lazy" src="${thumbOf(d)}" alt=""></span>
      <span class="label"><span class="no">${d.id}</span><span class="word">${on ? d.word : "？？？"}</span></span>
      ${on ? '<span class="done-stamp">通</span>' : ""}
    </button>`;
  };
  const bindStageCards = (root) => {
    root.querySelectorAll(".stage-card").forEach((el) => {
      el.onclick = () => openStage(Number(el.dataset.id));
    });
  };

  function renderHome() {
    // 18칸 도장판 (전체 진행도)
    $("#stampGrid").innerHTML = DATA.map((d) => {
      const on = !!store.cleared[d.id];
      return `<div class="stamp-cell ${on ? "on" : ""}">${on ? "通" : "?"}<span class="num">${d.id}</span></div>`;
    }).join("");

    // 4개 세트 카드 (4·5·5·4)
    $("#setGrid").innerHTML = SETS.map((s) => {
      const n = s.items.length;
      const done = setCleared(s);
      const all = done >= n;
      const best = store.quizBest[s.id];
      const quizBadge = best == null ? `🏁 복습 퀴즈` : `✓ 퀴즈 ${best}/${n}`;
      return `<article class="set-card ${all ? "done" : ""}" data-set="${s.id}">
        <div class="set-top">
          <span class="set-no">${s.id}세트</span>
          <span class="set-range">${s.from} ~ ${s.to}번</span>
          <span class="set-prog">${done} / ${n}</span>
        </div>
        <p class="set-words">${s.items.map((d) => `<span class="${store.cleared[d.id] ? "on" : ""}">${esc(d.word)}</span>`).join("")}</p>
        <div class="set-bar"><i style="width:${(done / n) * 100}%"></i></div>
        <div class="set-btns">
          <button class="btn btn-primary small" data-go="${s.id}">${all ? "다시 보기" : "▶ " + (done ? "이어서" : "풀기")}</button>
          <button class="btn btn-ghost small ${best != null ? "quiz-done" : ""}" data-quiz="${s.id}">${quizBadge}</button>
        </div>
      </article>`;
    }).join("");
    $("#setGrid").querySelectorAll(".set-card").forEach((card) => {
      card.onclick = (ev) => {
        if (ev.target.closest("button")) return;
        openSet(Number(card.dataset.set));
      };
    });
    $("#setGrid").querySelectorAll("[data-go]").forEach((el) => {
      el.onclick = (ev) => { ev.stopPropagation(); openSet(Number(el.dataset.go)); };
    });
    $("#setGrid").querySelectorAll("[data-quiz]").forEach((el) => {
      el.onclick = (ev) => { ev.stopPropagation(); startQuiz(Number(el.dataset.quiz)); };
    });

    const n = clearedCount();
    const next = DATA.find((d) => !store.cleared[d.id]);
    const resume = $("#resumeBtn");
    if (n > 0 && next) {
      resume.classList.remove("hidden");
      resume.textContent = `이어서 하기 (${setOfStage(next.id).id}세트 · ${next.id}번)`;
      resume.onclick = () => openStage(next.id);
    } else {
      resume.classList.add("hidden");
    }
    if (n >= TOTAL) {
      $("#heroNote").textContent = `🎉 ${TOTAL}문제를 모두 통과했어요! 인증서를 확인해 보세요.`;
      $("#startBtn").textContent = "▶ 1번 문제부터 다시 보기";
    } else {
      $("#heroNote").textContent = `4세트(${SET_SHAPE}) · 그림은 학습지 원본 그대로 · 모은 도장 ` + n + "개";
    }
    paintHeader();
  }

  /* ---------------- 세트 화면 ---------------- */
  function openSet(id) {
    const s = SETS.find((x) => x.id === id) || SETS[0];
    const n = s.items.length;
    const done = setCleared(s);
    const best = store.quizBest[s.id];
    $("#setTitle").textContent = `${s.id}세트 · ${s.from}~${s.to}번`;
    $("#setSub").textContent = `성어 ${n}개 · ${done}/${n} 완료` + (best == null ? "" : ` · 퀴즈 최고 ${best}/${n}`);
    $("#setStageGrid").innerHTML = s.items.map(stageCardHtml).join("");
    bindStageCards($("#setStageGrid"));
    $("#setNextBtn").textContent = done >= n ? "↺ 처음부터 다시 보기" : `▶ 이어서 풀기 (${(s.items.find((d) => !store.cleared[d.id]) || s.items[0]).id}번)`;
    $("#setNextBtn").onclick = () => {
      const nx = s.items.find((d) => !store.cleared[d.id]) || s.items[0];
      openStage(nx.id);
    };
    $("#setQuizBtn").textContent = `🏁 ${s.id}세트 복습 퀴즈`;
    $("#setQuizBtn").onclick = () => startQuiz(s.id);
    paintHeader();
    show("screenSet");
  }

  /* ---------------- 문제 열기 ---------------- */
  let cur = null;       // 현재 문제
  let found = [];       // 찾은 조각 index
  let slotTiles = [null, null, null, null];
  let bankTiles = [];   // [{id, ch}]
  let wrongCount = 0;

  /* 찾기(그림 터치) 진행 상태 */
  let misses = 0;       // 이 문제에서 헛누른 횟수
  let combo = 0;        // 헛손질 없이 연속으로 찾은 수
  let missTimes = [];   // 막 누르기(난타) 감지용
  let paused = false;   // 잠깐 쉬어가기 중
  let findStart = 0;    // 찾기 시작 시각
  let hintTurn = 0;     // 힌트 돌아가며 보여주기
  const HINT_MAX = 3;   // 문제당 힌트(반짝) 사용 횟수
  const hintLeft = () => Math.max(0, HINT_MAX - (store.hintUsed[cur.id] || 0));
  function paintHintBtn() {
    const b = $("#hintBtn");
    if (!b || !cur) return;
    const left = hintLeft();
    b.textContent = left > 0 ? `💡 힌트 (${left}회 남음)` : "💡 힌트 소진 (0/3)";
    b.disabled = left === 0;
    b.classList.toggle("spent", left === 0);
  }

  function openStage(id) {
    cur = DATA.find((d) => d.id === id) || DATA[0];
    store.last = cur.id; save();
    found = (store.found[cur.id] || []).filter((i) => i >= 0 && i < cur.pieces.length);
    if (store.cleared[cur.id]) { store.hintUsed[cur.id] = 0; save(); }   // 다시 풀 때는 힌트 3회 새로
    wrongCount = 0;
    slotTiles = [null, null, null, null];
    misses = 0; combo = 0; missTimes = []; paused = false; findStart = 0; hintTurn = 0;

    $("#playStageNo").textContent = cur.id + " / " + TOTAL;
    $("#figureImg").onload = () => renderSpots();
    $("#figureImg").src = cur.img;
    $("#figureImg").alt = cur.id + "번 문제 그림";
    $("#figureTag").textContent = `그림 속에 ${cur.pieces.length}군데`;
    $("#hintBox").classList.add("hidden");
    paintHintBtn();
    $("#feedback").textContent = "";
    $("#feedback").className = "feedback";
    $("#revealBox").innerHTML = "";
    $("#composeBox").classList.remove("hidden");
    $("#slots").classList.remove("good");
    $("#pauseVeil").classList.add("hidden");
    $("#hotLayer").innerHTML = "";
    $("#zoomLayer").innerHTML = "";
    buildBank();
    renderPieces();
    renderSlots();
    paintHeader();
    showLearn(false);
    show("screenPlay");
  }

  /* 1단계 : 성어 먼저 알아보기 */
  function showLearn(replay) {
    const s = setOfStage(cur.id);
    $("#learnBox").classList.remove("hidden");
    $("#playGrid").classList.add("hidden");
    $("#wordBadge").classList.add("hidden");
    $("#learnNo").textContent = `${cur.id}번 문제 · ${s.id}세트`;
    $("#learnHanja").textContent = cur.hanja;
    $("#learnWord").textContent = cur.word;
    $("#learnMean").textContent = cur.meaning;
    $("#learnEx").innerHTML = cur.ex ? esc(cur.ex) : "";
    $("#learnEx").style.display = cur.ex ? "" : "none";
    $("#learnChars").innerHTML = Array.from(cur.hanja).map((c, i) =>
      `<li><b>${esc(c)}</b><span>${esc(cur.hun[i] || "")}</span></li>`).join("");
    const btn = $("#learnNext");
    btn.textContent = replay ? "← 그림으로 돌아가기" : "👀 뜻 확인했어요! 이제 그림에서 파자 찾기 →";
    btn.onclick = startFind;
  }

  /* 2단계 : 그림 속 파자 찾기 — 위쪽에 성어 요약 배지를 남긴다 */
  function startFind() {
    $("#learnBox").classList.add("hidden");
    $("#playGrid").classList.remove("hidden");
    $("#wordBadge").classList.remove("hidden");
    $("#wbHanja").textContent = cur.hanja;
    $("#wbWord").textContent = cur.word;
    $("#wbMean").textContent = cur.meaning;
    $("#wbOpen").onclick = () => showLearn(true);
    if (!findStart) findStart = Date.now();
    renderSpots();
    sfx.tap();
  }

  /* ---------- 그림 위 직접 터치 찾기 ---------- */
  const layers = () => [$("#hotLayer"), $("#zoomLayer")];
  const hotAt = (i) => {
    const h = cur.hot[i];
    return h ? { x: h[0], y: h[1], r: h[2] || R_DEF } : null;
  };
  const aspectOf = () => {
    const img = $("#figureImg");
    return img.naturalWidth ? img.naturalHeight / img.naturalWidth : 1.2;
  };

  /* 누른 지점이 어느 파자 자리인지 — 아직 못 찾은 자리를 먼저 고른다 */
  function hitTarget(xp, yp) {
    const asp = aspectOf();
    let best = -1, bestD = 1e9;        // 아직 못 찾은 자리 중 가장 가까운 곳
    let any = -1, anyD = 1e9;          // 이미 찾은 자리 포함 가장 가까운 곳
    cur.pieces.forEach((_, i) => {
      const h = hotAt(i);
      if (!h) return;
      const d = Math.hypot(xp - h.x, (yp - h.y) * asp);
      if (d > h.r) return;
      if (d < anyD) { anyD = d; any = i; }
      if (found.indexOf(i) < 0 && d < bestD) { bestD = d; best = i; }
    });
    return best >= 0 ? best : any;
  }

  /* 찾은 자리에 동그라미 찍기 (그림 + 확대 화면 두 곳 모두) */
  function renderSpots() {
    if (!cur) return;
    layers().forEach((L) => {
      if (!L) return;
      const W = L.clientWidth || 300;
      const have = {};
      L.querySelectorAll(".spot").forEach((el) => { have[el.dataset.i] = el; });
      Object.keys(have).forEach((k) => { if (found.indexOf(Number(k)) < 0) have[k].remove(); });
      found.forEach((i) => {
        const h = hotAt(i);
        if (!h) return;
        const size = Math.max(24, W * h.r * 2 / 100);
        const old = have[i];
        if (old) {
          old.style.left = h.x + "%";
          old.style.top = h.y + "%";
          old.style.width = old.style.height = size + "px";
          return;
        }
        const el = document.createElement("div");
        el.className = "spot";
        el.dataset.i = i;
        el.style.left = h.x + "%";
        el.style.top = h.y + "%";
        el.style.width = el.style.height = size + "px";
        el.style.setProperty("--tilt", (((i * 37) % 7) - 3) + "deg");
        el.innerHTML = `<i>${glyphHTML(cur.pieces[i])}</i><span class="num">${i + 1}</span>`;
        L.appendChild(el);
      });
    });
  }

  function missMark(xp, yp, msg) {
    layers().forEach((L) => {
      if (!L) return;
      const el = document.createElement("div");
      el.className = "miss";
      el.style.left = xp + "%";
      el.style.top = yp + "%";
      el.textContent = "✕";
      L.appendChild(el);
      const note = document.createElement("div");
      note.className = "hitmsg";
      note.style.left = Math.min(84, Math.max(16, xp)) + "%";
      note.style.top = Math.min(92, yp + 4.5) + "%";
      note.textContent = msg;
      L.appendChild(note);
      setTimeout(() => { el.remove(); note.remove(); }, 1500);
    });
  }

  let toastT = 0;
  function toast(msg, warn) {
    const el = $("#toast");
    el.textContent = msg;
    el.className = "toast" + (warn ? " warn" : "");
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.add("hidden"), 2000);
  }

  let comboB = 0;
  function showCombo(n) {
    const el = $("#comboBadge");
    el.textContent = `🔥 ${n}연속 발견!`;
    el.className = "combo-badge";
    clearTimeout(comboB);
    comboB = setTimeout(() => el.classList.add("hidden"), 1500);
    sfx.found();
  }

  /* 막 누르기(난타) 막기 — 짧은 쉬어가기 */
  function startPause() {
    paused = true;
    missTimes = [];
    // 확대 화면에서 막 눌렀다면 확대를 닫고 그림에서 쉬어가기 안내를 보여준다
    if (!$("#zoomModal").classList.contains("hidden")) {
      $("#zoomModal").classList.add("hidden");
      $("#zoomLayer").innerHTML = "";
    }
    const veil = $("#pauseVeil");
    veil.classList.remove("hidden");
    let n = 2;
    $("#pvCount").textContent = n;
    sfx.untick();
    const t = setInterval(() => {
      n--;
      if (n <= 0) {
        clearInterval(t);
        veil.classList.add("hidden");
        paused = false;
      } else $("#pvCount").textContent = n;
    }, 1000);
  }

  function registerMiss(xp, yp) {
    const now = Date.now();
    misses++;
    combo = 0;
    missTimes.push(now);
    missTimes = missTimes.filter((t) => now - t < 8000);
    const fast = missTimes.filter((t) => now - t < 2600).length;
    sfx.wrong();
    missMark(xp, yp, "여기는 아니에요! 그림을 조금 더 살펴보세요");
    // 빠르게 4번(2.6초 안) 또는 짧은 시간에 5번 둘러보지 않고 찍으면 잠깐 쉬어가기
    if (fast >= 4 || missTimes.length >= 5) startPause();
  }

  function allFound() {
    renderPieces();
    $("#composeBox").classList.remove("locked");
    toast("🎉 모두 찾았어요! 이제 사자성어를 완성해 볼까요?");
    sfx.correct();
    setTimeout(() => $("#composeBox").scrollIntoView({ behavior: "smooth", block: "nearest" }), 260);
  }

  /* 그림(또는 확대 그림)에서 누른 지점 처리 */
  function handleTap(xp, yp) {
    if (paused || !cur) return;
    const i = hitTarget(xp, yp);
    if (i < 0) { registerMiss(xp, yp); return; }
    if (found.indexOf(i) >= 0) {
      toast("여기는 이미 찾았어요! 다른 글자를 찾아보세요 👀");
      sfx.untick();
      return;
    }
    found.push(i);
    found.sort((a, b) => a - b);
    store.found[cur.id] = found.slice(); save();
    combo++;
    sfx.found();
    renderSpots();
    renderPieces();
    if (combo >= 2) showCombo(combo);
    if (found.length >= cur.pieces.length) allFound();
  }

  function bindLayer(el) {
    if (!el) return;
    const onTap = (ev) => {
      const img = el === $("#zoomLayer") ? $("#zoomImg") : $("#figureImg");
      const r = img.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const cx = (ev.touches ? ev.touches[0].clientX : ev.clientX);
      const cy = (ev.touches ? ev.touches[0].clientY : ev.clientY);
      const xp = ((cx - r.left) / r.width) * 100;
      const yp = ((cy - r.top) / r.height) * 100;
      if (xp < 0 || yp < 0 || xp > 100 || yp > 100) return;
      handleTap(xp, yp);
    };
    el.addEventListener("click", (ev) => { ev.preventDefault(); onTap(ev); });
    el.addEventListener("touchstart", (ev) => { ev.preventDefault(); onTap(ev); }, { passive: false });
  }

  /* 힌트 : 아직 못 찾은 파자 한 곳을 2초 동안 반짝 */
  function pulseHint() {
    const left = cur.pieces.map((_, i) => i).filter((i) => found.indexOf(i) < 0 && hotAt(i));
    if (!left.length) {
      toast("모두 찾았어요! 아래에서 사자성어를 완성해 보세요 ✏️");
      return;
    }
    const i = left[hintTurn++ % left.length];
    const h = hotAt(i);
    layers().forEach((L) => {
      if (!L) return;
      const d = Math.max(58, (L.clientWidth || 300) * 0.2);
      const el = document.createElement("div");
      el.className = "pulse";
      el.style.left = h.x + "%";
      el.style.top = h.y + "%";
      el.style.width = el.style.height = d + "px";
      L.appendChild(el);
      setTimeout(() => el.remove(), 2150);
    });
    sfx.tap();
  }

  function renderPieces() {
    const all = found.length >= cur.pieces.length;
    $("#pieceGrid").innerHTML = cur.pieces.map((p, i) => {
      const on = found.indexOf(i) >= 0;
      const isText = !GLYPHS[p] && p.length > 1;
      return `<div class="piece ${on ? "found" : ""}">
        <span class="glyph" style="${isText ? "font-size:14px;font-family:inherit;font-weight:900" : ""}">${glyphHTML(p)}</span>
        <span class="no">${i + 1}</span>
        <span class="soon">${on ? "찾음!" : "그림에서 찾기"}</span>
      </div>`;
    }).join("");
    const pct = cur.pieces.length ? (found.length / cur.pieces.length) * 100 : 0;
    $("#foundBar").style.width = pct + "%";
    $("#foundTxt").textContent = found.length + " / " + cur.pieces.length + " 찾음";
    $("#panelTitle").textContent = all ? "모두 찾았어요! 이제 사자성어를 완성해요 ✏️" : "숨어 있는 파자를 찾아보세요";
    $("#composeBox").classList.toggle("locked", !all);
    $("#lockNote").innerHTML = all ? "" : `🔒 그림 속 파자를 <b>모두 찾으면</b> 조합 단계가 열려요. (${found.length}/${cur.pieces.length})`;
    if (!all) $("#slots").classList.remove("good");
  }

  /* ---------------- 조합 ---------------- */
  function buildBank() {
    const answer = Array.from(cur.hanja);
    // 정답 글자 4장 + 헷갈리는 글자 2장
    const pool = [];
    DATA.forEach((d) => Array.from(d.hanja).forEach((c) => { if (answer.indexOf(c) < 0 && pool.indexOf(c) < 0) pool.push(c); }));
    const extras = [];
    const shuffled = pool.sort(() => Math.random() - 0.5);
    for (let i = 0; i < shuffled.length && extras.length < 2; i++) extras.push(shuffled[i]);
    const tiles = answer.map((c) => ({ ch: c })).concat(extras.map((c) => ({ ch: c })));
    bankTiles = tiles
      .map((t, i) => ({ id: i, ch: t.ch }))
      .sort(() => Math.random() - 0.5);
    slotTiles = [null, null, null, null];
  }

  function renderBank() {
    $("#bank").innerHTML = bankTiles.map((t) => {
      const used = slotTiles.indexOf(t.id) >= 0;
      return `<button class="tile ${used ? "used" : ""}" data-id="${t.id}">${esc(t.ch)}</button>`;
    }).join("");
    $("#bank").querySelectorAll(".tile").forEach((el) => {
      el.onclick = () => putTile(Number(el.dataset.id));
    });
  }

  function renderSlots() {
    const sortedKeys = [0, 1, 2, 3];
    $("#slots").innerHTML = sortedKeys.map((i) => {
      const id = slotTiles[i];
      const ch = id == null ? "" : bankTiles.find((t) => t.id === id).ch;
      return `<button class="slot ${ch ? "filled" : ""}" data-s="${i}">${esc(ch)}<span class="idx">${i + 1}</span></button>`;
    }).join("");
    $("#slots").querySelectorAll(".slot").forEach((el) => {
      el.onclick = () => takeBack(Number(el.dataset.s));
    });
    $("#checkBtn").disabled = slotTiles.some((t) => t == null);
    renderBank();
  }

  function putTile(id) {
    if (slotTiles.indexOf(id) >= 0) return;
    const i = slotTiles.indexOf(null);
    if (i < 0) { sfx.tap(); $("#feedback").textContent = "네 칸이 다 찼어요. 원을 눌러 다시 뺄 수 있어요."; $("#feedback").className = "feedback bad"; return; }
    slotTiles[i] = id;
    sfx.tap();
    $("#feedback").textContent = ""; $("#feedback").className = "feedback";
    $("#slots").classList.remove("good");
    renderSlots();
  }
  function takeBack(i) {
    if (slotTiles[i] == null) return;
    slotTiles[i] = null;
    sfx.untick();
    $("#slots").classList.remove("good");
    renderSlots();
  }

  function checkAnswer() {
    const guess = slotTiles.map((id) => (id == null ? "" : bankTiles.find((t) => t.id === id).ch)).join("");
    if (guess === cur.hanja) {
      winStage();
    } else {
      wrongCount++;
      sfx.wrong();
      const slots = $("#slots");
      slots.classList.add("bad");
      setTimeout(() => slots.classList.remove("bad"), 520);
      const fb = $("#feedback");
      fb.className = "feedback bad";
      fb.textContent = wrongCount === 1 ? "아직이에요! 순서와 글자를 다시 살펴보세요." : "조각을 다시 확인해 볼까요? 아래 힌트를 함께 봐요.";
      if (wrongCount >= 2) showHint();
    }
  }

  /* ---------------- 정답 ---------------- */
  function winStage() {
    const first = !store.cleared[cur.id];
    store.cleared[cur.id] = true;
    // 찾기 표시도 함께 저장
    if (found.length) { store.found[cur.id] = found.slice(); }
    // 걸린 시간 · 헛누른 횟수 기록 (더 좋은 기록으로 유지)
    const sec = findStart ? Math.max(1, Math.round((Date.now() - findStart) / 1000)) : 0;
    const prev = store.stats[cur.id];
    if (!prev || misses < prev.miss || (misses === prev.miss && sec < prev.sec)) {
      store.stats[cur.id] = { miss: misses, sec, n: cur.pieces.length };
    }
    save();
    sfx.correct();
    $("#slots").classList.add("good");
    $("#feedback").className = "feedback good";
    $("#feedback").textContent = "정답이에요! 🎉";
    paintHeader();
    renderReveal(first);
    if (first) {
      setTimeout(() => { slam(); sfx.slam(); }, 380);
      setTimeout(() => fireConfetti(1400), 500);
    }
  }

  function renderReveal(first) {
    const chars = Array.from(cur.hanja);
    const s = setOfStage(cur.id);
    const isSetLast = !nextStageOfSet(cur.id);
    const nextS = SETS.find((x) => x.id === s.id + 1);
    const allDone = clearedCount() >= TOTAL;
    $("#revealBox").innerHTML = `
      <div class="reveal">
        <div class="word-head">
          <div class="hanja">${esc(cur.hanja)}</div>
          <div class="ko"><span class="lbl">독음</span>${esc(cur.word)}</div>
          <div class="mean"><span class="lbl">뜻</span><span>${esc(cur.meaning)}</span></div>
        </div>
        <div class="char-row">
          ${chars.map((c, i) => `<div class="char-cell">
            <b>${esc(c)}</b>
            <span>${esc(cur.hun[i] || "")}</span>
            <i>${partsHTML(cur.parts[i] || "")}</i>
          </div>`).join("")}
        </div>
        <div class="note-box">💬 ${esc(cur.note)}</div>
        ${cur.ex ? `<div class="ex-line"><b>😄 생활 속 예문</b> · ${esc(cur.ex)}</div>` : ""}
        ${cur.sourceNote ? `<div class="note-box" style="background:#FFF9EC;border-color:#F0E0B8;color:#8A6E2E">✳️ ${esc(cur.sourceNote)}</div>` : ""}
        ${isSetLast ? `<div class="set-fin">🏁 <b>${setCleared(s) >= s.items.length ? `${s.id}세트 성어 ${s.items.length}개를 모두 풀었어요!` : `${s.id}세트의 마지막 문제예요!`}</b><span>이제 ${s.id}세트 복습 퀴즈로 기억을 확인해 볼까요?</span></div>` : ""}
        <div class="panel-tools">
          ${isSetLast
            ? `<button class="btn btn-primary" id="quizBtnReveal">🏁 ${s.id}세트 복습 퀴즈</button>`
            : `<button class="btn btn-mint" id="nextBtn">다음 문제 →</button>`}
          ${isSetLast && nextS ? `<button class="btn btn-ghost" id="nextSetBtn">${nextS.id}세트로 →</button>` : ""}
          ${allDone ? `<button class="btn btn-ghost" id="certBtnReveal">🎓 최종 완주 인증서</button>` : ""}
          <button class="btn btn-ghost" id="setBackBtn">${s.id}세트 목록</button>
        </div>
      </div>`;
    const nb = $("#nextBtn");
    if (nb) nb.onclick = () => { const nx = nextStage(); if (nx) openStage(nx.id); };
    const qb = $("#quizBtnReveal");
    if (qb) qb.onclick = () => startQuiz(s.id);
    const nsb = $("#nextSetBtn");
    if (nsb) nsb.onclick = () => openStage(nextS.items[0].id);
    const cb = $("#certBtnReveal");
    if (cb) cb.onclick = () => { renderCert(); show("screenCert"); };
    $("#setBackBtn").onclick = () => openSet(s.id);
    const rb = $("#revealBox");
    rb.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function nextStage() {
    const i = DATA.findIndex((d) => d.id === cur.id);
    return DATA[i + 1] || null;
  }

  function nextStageOfSet(id) {
    const s = setOfStage(id);
    const i = s.items.findIndex((d) => d.id === id);
    return s.items[i + 1] || null;
  }

  function showHint() {
    const box = $("#hintBox");
    box.classList.remove("hidden");
    box.innerHTML = `
      <div class="line"><b>내용</b> : ${esc(cur.meaning)}</div>
      <div class="line"><b>힌트</b> : ${esc(cur.hint)}</div>
      <div class="line"><b>숨어 있는 글자</b> : ${cur.pieces.map((p, i) => `${i + 1}) ${glyphHTML(p)}`).join("  ")}</div>
      ${cur.example ? '<div class="src">원본 학습지에서는 그림 설명에 답이 함께 적혀 있는 예시 문제예요.</div>' : ""}
    `;
  }

  /* ---------------- 도장 쾅 ---------------- */
  function slam() {
    const el = $("#slam");
    el.classList.remove("hidden");
    const seal = el.querySelector(".seal");
    seal.style.animation = "none";
    void seal.offsetWidth;
    seal.style.animation = "";
    setTimeout(() => el.classList.add("hidden"), 1150);
  }

  /* ---------------- 확대 ---------------- */
  let zoom = 1;
  function openZoom() {
    zoom = 1;
    $("#zoomImg").src = cur.img;
    $("#zoomTitle").textContent = `${cur.id}번 그림 · 크게 보기`;
    $("#zoomModal").classList.remove("hidden");
    applyZoom();
    setTimeout(renderSpots, 60);
  }
  function applyZoom() {
    const body = $("#zoomBody");
    const base = Math.max(240, (body.clientWidth || 360) - 24);
    $("#zoomHolder").style.width = Math.round(base * zoom) + "px";
    renderSpots();
  }
  $("#zoomIn").onclick = () => { zoom = Math.min(3.4, zoom + 0.55); applyZoom(); };
  $("#zoomOut").onclick = () => { zoom = Math.max(1, zoom - 0.55); applyZoom(); };
  $("#zoomClose").onclick = () => { $("#zoomModal").classList.add("hidden"); $("#zoomLayer").innerHTML = ""; };
  $("#zoomModal").onclick = (e) => { if (e.target.id === "zoomModal" || e.target.id === "zoomBody") $("#zoomModal").classList.add("hidden"); };

  /* ---------------- 꽃가루 ---------------- */
  const cv = $("#confetti");
  const ctx = cv.getContext("2d");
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
        x: window.innerWidth * (0.5 + (Math.random() - 0.5) * 0.8),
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
    parts.forEach((p) => {
      p.vy += 0.05; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      if (p.y > window.innerHeight + 40) p.life = 0;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    parts = parts.filter((p) => p.life > 0);
    if (parts.length && performance.now() < confUntil + 2500) confRAF = requestAnimationFrame(tick);
    else { ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); cv.classList.add("hidden"); parts = []; confRAF = 0; }
  }

  /* ---------------- 성어 복습 퀴즈 (세트별 · 전체) ---------------- */
  let quiz = null;

  function shuffled(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function startQuiz(setId) {
    const s = setId ? SETS.find((x) => x.id === setId) : null;
    const pool = s ? s.items : DATA;
    const items = shuffled(pool).map((d, idx) => {
      const type = idx % 2 === 0 ? "mean2word" : "word2mean";
      const others = shuffled(pool.filter((x) => x.id !== d.id)).slice(0, 3);
      const opts = [d].concat(others).map((x) => (type === "mean2word"
        ? { text: `${x.hanja} (${x.word})`, ok: x.id === d.id, d: x }
        : { text: x.meaning, ok: x.id === d.id, d: x }));
      return { d, type, opts: shuffled(opts), picked: null };
    });
    quiz = { items, i: 0, score: 0, setId: s ? s.id : "all", title: s ? `${s.id}세트 복습 퀴즈` : "전체 복습 퀴즈" };
    $("#quizTitle").textContent = "🏁 " + quiz.title;
    $("#quizSub").textContent = s
      ? `${s.id}세트 성어 ${pool.length}개 — 뜻과 한자를 다시 확인해 보세요.`
      : `사자성어 ${TOTAL}개 전체 — 마지막으로 한 번에 확인해 보세요.`;
    $("#quizPlay").classList.remove("hidden");
    $("#quizResult").classList.add("hidden");
    renderQuiz();
    show("screenQuiz");
  }

  function renderQuiz() {
    const q = quiz.items[quiz.i];
    const total = quiz.items.length;
    const mean2word = q.type === "mean2word";
    $("#qNo").textContent = `문제 ${quiz.i + 1} / ${total}`;
    $("#qProgBar").style.width = (quiz.i / total) * 100 + "%";
    $("#qScore").textContent = `맞힌 개수 ${quiz.score}`;
    $("#quizCard").innerHTML = `
      <p class="q-ask">${mean2word ? "이 뜻에 맞는 사자성어는?" : "이 사자성어의 뜻은?"}</p>
      ${mean2word
        ? `<div class="q-prompt mean"><span class="q-tag">뜻</span><p>${esc(q.d.meaning)}</p></div>`
        : `<div class="q-prompt word"><b>${esc(q.d.hanja)}</b><span class="q-ko">${esc(q.d.word)}</span></div>`}
      <div class="q-opts">${q.opts.map((o, i) => `<button class="q-opt" data-k="${i}">${mean2word
        ? `<b>${esc(o.d.hanja)}</b><span>${esc(o.d.word)}</span>`
        : `<span class="opt-mean">${esc(o.text)}</span>`}</button>`).join("")}</div>
      <div class="q-fb" id="qFb"></div>`;
    $("#quizCard").querySelectorAll(".q-opt").forEach((el) => {
      el.onclick = () => answerQuiz(Number(el.dataset.k));
    });
    $("#qNext").classList.add("hidden");
  }

  function answerQuiz(k) {
    const q = quiz.items[quiz.i];
    if (q.picked != null) return;
    q.picked = k;
    const right = !!q.opts[k].ok;
    if (right) quiz.score++;
    $("#quizCard").querySelectorAll(".q-opt").forEach((el, i) => {
      el.disabled = true;
      if (q.opts[i].ok) el.classList.add("ok");
      else if (i === k) el.classList.add("bad");
      else el.classList.add("dim");
    });
    const fb = $("#qFb");
    fb.className = "q-fb " + (right ? "ok" : "bad");
    fb.innerHTML = `<b>${right ? "⭕ 정답이에요!" : "❌ 아쉬워요."}</b>
      <span>${esc(q.d.hanja)} (${esc(q.d.word)}) — ${esc(q.d.meaning)}</span>`;
    right ? sfx.found() : sfx.wrong();
    $("#qScore").textContent = `맞힌 개수 ${quiz.score}`;
    const nb = $("#qNext");
    nb.classList.remove("hidden");
    nb.textContent = quiz.i + 1 < quiz.items.length ? "다음 문제 →" : "결과 보기 →";
  }

  function quizNext() {
    if (quiz.i + 1 < quiz.items.length) {
      quiz.i++;
      renderQuiz();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      renderQuizResult();
    }
  }

  function renderQuizResult() {
    const total = quiz.items.length;
    const sc = quiz.score;
    const perfect = sc === total;
    const pct = Math.round((sc / total) * 100);
    const key = String(quiz.setId);
    const prev = store.quizBest[key];
    if (prev == null || sc > prev) { store.quizBest[key] = sc; save(); }
    const s = quiz.setId === "all" ? null : SETS.find((x) => x.id === quiz.setId);
    const nextS = s ? SETS.find((x) => x.id === s.id + 1) : null;
    const allDone = clearedCount() >= TOTAL;
    const msg = perfect ? "만점이에요! 성어를 완벽하게 기억하고 있네요. 🎉"
      : pct >= 80 ? "아주 잘했어요! 조금만 더 다듬으면 만점이에요."
      : pct >= 60 ? "좋아요! 틀린 성어는 아래에서 한 번 더 읽어 보세요."
      : "괜찮아요. 아래 정리된 성어를 한 번 더 읽고 다시 도전해 봐요!";
    $("#quizPlay").classList.add("hidden");
    const box = $("#quizResult");
    box.classList.remove("hidden");
    box.innerHTML = `
      <div class="result-card">
        <span class="rs-badge">🏁 ${esc(quiz.title)}</span>
        <div class="rs-score">${sc}<span>/${total}</span></div>
        <h3>${perfect ? "만점! 완벽해요 🎉" : pct >= 80 ? "아주 잘했어요!" : "한 번 더 보면 더 좋아요"}</h3>
        <p class="rs-msg">${msg}</p>
        ${statChipsHtml((s ? s.items : DATA).map((d) => d.id))}
        <h4 class="rs-head">📖 성어 다시 보기</h4>
        <ul class="rs-list">${quiz.items.map((q) => {
          const ok = q.picked != null && q.opts[q.picked].ok;
          return `<li class="${ok ? "ok" : "bad"}"><em>${ok ? "⭕" : "❌"}</em><b>${esc(q.d.hanja)}</b><span>${esc(q.d.word)}</span><i>${esc(q.d.meaning)}</i></li>`;
        }).join("")}</ul>
        <div class="rs-btns">
          <button class="btn btn-primary" id="rsAgain">🔁 다시 풀기</button>
          ${nextS ? `<button class="btn btn-mint" id="rsNextSet">${nextS.id}세트로 →</button>` : ""}
          ${allDone ? `<button class="btn btn-mint" id="rsCert">🎓 최종 완주 인증서</button>` : ""}
          <button class="btn btn-ghost" id="rsHome">🏠 세트 목록</button>
        </div>
      </div>`;
    $("#rsAgain").onclick = () => startQuiz(s ? s.id : null);
    const ns = $("#rsNextSet"); if (ns) ns.onclick = () => openSet(nextS.id);
    const rc = $("#rsCert"); if (rc) rc.onclick = () => { renderCert(); show("screenCert"); };
    $("#rsHome").onclick = () => { renderHome(); show("screenHome"); };
    if (perfect) { fireConfetti(2400); sfx.fanfare(); }
    window.scrollTo({ top: 0 });
    paintHeader();
  }

  /* ---------------- 인증서 ---------------- */
  function statChipsHtml(ids) {
    const st = statOf(ids);
    if (!st) return `<div class="stat-chips"><span>그림 찾기 기록이 아직 없어요</span></div>`;
    return `<div class="stat-chips">
      <span class="${st.miss ? "warn" : ""}">🙈 헛누른 횟수 ${st.miss}번</span>
      <span>🎯 찾기 정확도 ${accOf(st)}%</span>
      <span>⏱️ 걸린 시간 ${fmtTime(st.sec)}</span>
    </div>`;
  }

  function renderCert() {
    const n = clearedCount();
    const all = n >= TOTAL;
    const today = new Date();
    const dateStr = `${today.getFullYear()}년 ${today.getMonth() + 1}월 ${today.getDate()}일`;
    $("#certBody").innerHTML = `
      <span class="badge">${all ? "🎉 완주 기념" : "🎓 완주 인증서"}</span>
      <h2>${all ? "숨은 한자 찾기 · 성어 편 완주!" : "숨은 한자 찾기 · 성어 편"}</h2>
      <p class="lead">${all
        ? `그림 속에 숨은 글자를 모두 찾아내고<br>사자성어 ${TOTAL}개를 완성했어요. 정말 대단해요!`
        : `지금까지 사자성어 <b>${n}개</b>를 완성했어요.<br>남은 ${TOTAL - n}문제를 풀면 완주 인증서가 완성돼요.`}</p>
      <div class="who">
        <input id="certBan" class="wide" placeholder="반 (예: 3-10)" value="${esc(store.ban)}" maxlength="10">
        <input id="certName" placeholder="이름" value="${esc(store.name)}" maxlength="10">
      </div>
      <div class="stat-row">
        <div class="stat"><b>${n}/${TOTAL}</b><span>완성한 사자성어</span></div>
        <div class="stat"><b>${n}</b><span>通 도장</span></div>
      </div>
      ${statChipsHtml(DATA.map((d) => d.id))}
      <div class="stampgrid">${DATA.map((d) => `<i>${store.cleared[d.id] ? "通" : "·"}</i>`).join("")}</div>
      <div class="foot">${dateStr} · 한문 수업 활동 ‘숨은 한자 찾기(성어)’<br>그림 원본: 숨은 한자 찾기(성어) 학습지</div>
      ${all ? '<div class="seal-fin">完走<br>通</div>' : ""}
    `;
    $("#certBody").classList.toggle("has-seal", all);
    const sync = () => {
      store.ban = $("#certBan").value.trim();
      store.name = $("#certName").value.trim();
      save();
    };
    $("#certBan").oninput = sync;
    $("#certName").oninput = sync;
    if (all) {
      fireConfetti(2600);
      sfx.fanfare();
    }
    paintHeader();
  }

  /* ---------------- 이벤트 ---------------- */
  $("#startBtn").onclick = () => { AC(); const nx = DATA.find((d) => !store.cleared[d.id]) || DATA[0]; openStage(nx.id); };
  $("#homeBtn").onclick = () => { renderHome(); show("screenHome"); };
  $("#backBtn").onclick = () => { if (cur) openSet(setOfStage(cur.id).id); else { renderHome(); show("screenHome"); } };
  $("#soundBtn").onclick = () => { store.sound = !store.sound; save(); paintHeader(); if (store.sound) { AC(); sfx.tap(); } };
  $("#stampBtn").onclick = () => { renderHome(); show("screenHome"); setTimeout(() => $(".stamp-board").scrollIntoView({ behavior: "smooth", block: "center" }), 60); };
  $("#certBtn").onclick = () => { renderCert(); show("screenCert"); };
  $("#quizBtn").onclick = () => { AC(); startQuiz(null); };
  $("#certQuiz").onclick = () => { AC(); startQuiz(null); };
  $("#setBack").onclick = () => { renderHome(); show("screenHome"); };
  $("#quizBack").onclick = () => {
    if (quiz && quiz.setId !== "all") openSet(quiz.setId);
    else { renderHome(); show("screenHome"); }
  };
  $("#qNext").onclick = quizNext;
  $("#hintBtn").onclick = () => {
    if (found.length >= cur.pieces.length) {
      toast("모두 찾았어요! 아래에서 사자성어를 완성해 보세요 ✏️");
      return;
    }
    if (hintLeft() <= 0) {
      toast("힌트는 문제당 3번까지예요. 이제 그림을 직접 살펴보세요 👀", true);
      return;
    }
    store.hintUsed[cur.id] = (store.hintUsed[cur.id] || 0) + 1;
    save();
    paintHintBtn();
    const b = $("#hintBox");
    if (b.classList.contains("hidden")) { showHint(); }
    pulseHint();
  };
  $("#clearFoundBtn").onclick = () => {
    found = [];
    store.found[cur.id] = [];
    misses = 0; combo = 0; missTimes = []; findStart = Date.now();
    save();
    renderSpots();
    renderPieces();
    toast("찾기 표시를 지웠어요. 처음부터 다시 찾아보세요!");
  };
  $("#checkBtn").onclick = checkAnswer;
  $("#undoBtn").onclick = () => { let i = -1; for (let k = 0; k < 4; k++) if (slotTiles[k] != null) i = k; if (i >= 0) takeBack(i); };
  $("#zoomBtn").onclick = openZoom;
  bindLayer($("#hotLayer"));
  bindLayer($("#zoomLayer"));
  window.addEventListener("resize", () => { if (cur) renderSpots(); });
  $("#originBtn").onclick = () => window.open(cur.img, "_blank");
  $("#certPrint").onclick = () => { document.body.classList.add("printing-cert"); setTimeout(() => { window.print(); document.body.classList.remove("printing-cert"); }, 60); };
  $("#certHome").onclick = () => { renderHome(); show("screenHome"); };
  $("#resetBtn").onclick = () => {
    if (!confirm("모든 通 도장과 찾기 기록이 지워집니다.\n정말 처음부터 다시 할까요?")) return;
    const sound = store.sound;
    store = fresh(); store.sound = sound; save();
    renderHome(); paintHeader();
  };

  renderHome();
  show("screenHome");
})();
