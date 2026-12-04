/* ==========================================================
   숨은 한자 찾기 · 성어 편  (app.js)
   원본 학습지 HWPX 「숨은 한자 찾기(성어)」 · 19문제
   ========================================================== */
(function () {
  "use strict";

  const DATA = window.HH_DATA || [];
  const TOTAL = DATA.length;
  const KEY = "hanjaHiddenSeong_v1";
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------------- 저장 ---------------- */
  const fresh = () => ({ found: {}, cleared: {}, name: "", ban: "", sound: true, last: 1 });
  let store = fresh();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) store = Object.assign(fresh(), JSON.parse(raw));
  } catch (e) {}
  store.found = store.found || {};
  store.cleared = store.cleared || {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };
  const clearedCount = () => TOTAL - DATA.filter((d) => !store.cleared[d.id]).length;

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
    ["screenHome", "screenPlay", "screenCert"].forEach((id) => $("#" + id).classList.toggle("hidden", id !== which));
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }
  function paintHeader() {
    const n = clearedCount();
    $("#stampCount").textContent = n + "/" + TOTAL;
    $("#boardCount").textContent = n + " / " + TOTAL;
    $("#playProgTxt").textContent = n + "/" + TOTAL;
    $("#playProgBar").style.width = (n / TOTAL) * 100 + "%";
    $("#soundBtn").textContent = store.sound ? "🔊" : "🔇";
    $("#soundBtn").title = store.sound ? "소리 끄기" : "소리 켜기";
  }

  const thumbOf = (d) => d.img.replace("images/stage", "images/thumbs/t").replace(".png", ".jpg");

  /* ---------------- 홈 ---------------- */
  function renderHome() {
    // 도장판
    $("#stampGrid").innerHTML = DATA.map((d) => {
      const on = !!store.cleared[d.id];
      return `<div class="stamp-cell ${on ? "on" : ""}">${on ? "通" : "?"}<span class="num">${d.id}</span></div>`;
    }).join("");

    // 문제 카드
    $("#stageGrid").innerHTML = DATA.map((d) => {
      const on = !!store.cleared[d.id];
      return `<button class="stage-card ${on ? "done" : ""}" data-id="${d.id}">
        <span class="thumb"><img loading="lazy" src="${thumbOf(d)}" alt=""></span>
        <span class="label"><span class="no">${d.id}</span><span class="word">${on ? d.word : "？？？"}</span></span>
        ${on ? '<span class="done-stamp">通</span>' : ""}
      </button>`;
    }).join("");
    $("#stageGrid").querySelectorAll(".stage-card").forEach((el) => {
      el.onclick = () => openStage(Number(el.dataset.id));
    });

    const n = clearedCount();
    const next = DATA.find((d) => !store.cleared[d.id]);
    const resume = $("#resumeBtn");
    if (n > 0 && next) {
      resume.classList.remove("hidden");
      resume.textContent = `이어서 하기 (${next.id}번)`;
      resume.onclick = () => openStage(next.id);
    } else {
      resume.classList.add("hidden");
    }
    if (n >= TOTAL) {
      $("#heroNote").textContent = "🎉 19문제를 모두 통과했어요! 인증서를 확인해 보세요.";
      $("#startBtn").textContent = "▶ 1번 문제부터 다시 보기";
    } else {
      $("#heroNote").textContent = "19문제 · 그림은 학습지 원본 그대로 · 모은 도장 " + n + "개";
    }
    paintHeader();
  }

  /* ---------------- 문제 열기 ---------------- */
  let cur = null;       // 현재 문제
  let found = [];       // 찾은 조각 index
  let slotTiles = [null, null, null, null];
  let bankTiles = [];   // [{id, ch}]
  let wrongCount = 0;

  function openStage(id) {
    cur = DATA.find((d) => d.id === id) || DATA[0];
    store.last = cur.id; save();
    found = (store.found[cur.id] || []).slice();
    wrongCount = 0;
    slotTiles = [null, null, null, null];

    $("#playStageNo").textContent = cur.id + " / " + TOTAL;
    $("#figureImg").src = cur.img;
    $("#figureImg").alt = cur.id + "번 문제 그림";
    $("#figureTag").textContent = `그림 속에 ${cur.pieces.length}군데`;
    $("#hintBox").classList.add("hidden");
    $("#feedback").textContent = "";
    $("#feedback").className = "feedback";
    $("#revealBox").innerHTML = "";
    $("#composeBox").classList.remove("hidden");
    $("#slots").classList.remove("good");
    buildBank();
    renderPieces();
    renderSlots();
    paintHeader();
    show("screenPlay");
  }

  function renderPieces() {
    $("#pieceGrid").innerHTML = cur.pieces.map((p, i) => {
      const on = found.indexOf(i) >= 0;
      const isText = p.length > 1;
      return `<button class="piece ${on ? "found" : ""}" data-i="${i}">
        <span class="glyph" style="${isText ? "font-size:14px;font-family:inherit;font-weight:900" : ""}">${esc(p)}</span>
        <span class="no">${i + 1}</span>
      </button>`;
    }).join("");
    $("#pieceGrid").querySelectorAll(".piece").forEach((el) => {
      el.onclick = () => toggleFound(Number(el.dataset.i));
    });
    const pct = cur.pieces.length ? (found.length / cur.pieces.length) * 100 : 0;
    $("#foundBar").style.width = pct + "%";
    $("#foundTxt").textContent = found.length + " / " + cur.pieces.length + " 찾음";
    $("#panelTitle").textContent = found.length >= cur.pieces.length ? "모두 찾았어요! 이제 사자성어를 완성해요 ✏️" : "숨어 있는 글자를 찾아보세요";
  }

  function toggleFound(i) {
    const k = found.indexOf(i);
    if (k >= 0) { found.splice(k, 1); sfx.untick(); }
    else { found.push(i); sfx.found(); }
    found.sort((a, b) => a - b);
    store.found[cur.id] = found.slice(); save();
    renderPieces();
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
    const isLast = cur.id === DATA[DATA.length - 1] || clearedCount() >= TOTAL;
    $("#revealBox").innerHTML = `
      <div class="reveal">
        <div class="word-head">
          <div class="hanja">${esc(cur.hanja)}</div>
          <div class="ko">${esc(cur.word)}</div>
          <div class="mean">${esc(cur.meaning)}</div>
        </div>
        <div class="char-row">
          ${chars.map((c, i) => `<div class="char-cell">
            <b>${esc(c)}</b>
            <span>${esc(cur.hun[i] || "")}</span>
            <i>${esc(cur.parts[i] || "")}</i>
          </div>`).join("")}
        </div>
        <div class="note-box">💬 ${esc(cur.note)}</div>
        ${cur.sourceNote ? `<div class="note-box" style="background:#FFF9EC;border-color:#F0E0B8;color:#8A6E2E">✳️ ${esc(cur.sourceNote)}</div>` : ""}
        <div class="panel-tools">
          <button class="btn btn-mint" id="nextBtn">${nextStage() ? "다음 문제 →" : "🎓 인증서 보기"}</button>
          <button class="btn btn-ghost" id="listBtn2">문제 목록</button>
        </div>
      </div>`;
    const nb = $("#nextBtn");
    if (nb) nb.onclick = () => {
      const nx = nextStage();
      if (nx) openStage(nx.id); else { renderCert(); show("screenCert"); }
    };
    $("#listBtn2").onclick = () => { renderHome(); show("screenHome"); };
    const rb = $("#revealBox");
    rb.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function nextStage() {
    const i = DATA.findIndex((d) => d.id === cur.id);
    return DATA[i + 1] || null;
  }

  function showHint() {
    const box = $("#hintBox");
    box.classList.remove("hidden");
    box.innerHTML = `
      <div class="line"><b>내용</b> : ${esc(cur.meaning)}</div>
      <div class="line"><b>힌트</b> : ${esc(cur.hint)}</div>
      <div class="line"><b>숨어 있는 글자</b> : ${cur.pieces.map((p, i) => `${i + 1}) ${esc(p)}`).join("  ")}</div>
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
    applyZoom();
    $("#zoomModal").classList.remove("hidden");
  }
  function applyZoom() {
    const img = $("#zoomImg");
    img.style.width = Math.round(zoom * 100) + "%";
  }
  $("#zoomIn").onclick = () => { zoom = Math.min(3.4, zoom + 0.55); applyZoom(); };
  $("#zoomOut").onclick = () => { zoom = Math.max(1, zoom - 0.55); applyZoom(); };
  $("#zoomClose").onclick = () => $("#zoomModal").classList.add("hidden");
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

  /* ---------------- 인증서 ---------------- */
  function renderCert() {
    const n = clearedCount();
    const all = n >= TOTAL;
    const today = new Date();
    const dateStr = `${today.getFullYear()}년 ${today.getMonth() + 1}월 ${today.getDate()}일`;
    $("#certBody").innerHTML = `
      <span class="badge">${all ? "🎉 완주 기념" : "🎓 완주 인증서"}</span>
      <h2>${all ? "숨은 한자 찾기 · 성어 편 완주!" : "숨은 한자 찾기 · 성어 편"}</h2>
      <p class="lead">${all
        ? "그림 속에 숨은 글자를 모두 찾아내고<br>사자성어 19개를 완성했어요. 정말 대단해요!"
        : `지금까지 사자성어 <b>${n}개</b>를 완성했어요.<br>남은 ${TOTAL - n}문제를 풀면 완주 인증서가 완성돼요.`}</p>
      <div class="who">
        <input id="certBan" class="wide" placeholder="반 (예: 3-10)" value="${esc(store.ban)}" maxlength="10">
        <input id="certName" placeholder="이름" value="${esc(store.name)}" maxlength="10">
      </div>
      <div class="stat-row">
        <div class="stat"><b>${n}/${TOTAL}</b><span>완성한 사자성어</span></div>
        <div class="stat"><b>${n}</b><span>通 도장</span></div>
      </div>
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
  $("#backBtn").onclick = () => { renderHome(); show("screenHome"); };
  $("#soundBtn").onclick = () => { store.sound = !store.sound; save(); paintHeader(); if (store.sound) { AC(); sfx.tap(); } };
  $("#stampBtn").onclick = () => { renderHome(); show("screenHome"); setTimeout(() => $(".stamp-board").scrollIntoView({ behavior: "smooth", block: "center" }), 60); };
  $("#certBtn").onclick = () => { renderCert(); show("screenCert"); };
  $("#hintBtn").onclick = () => { const b = $("#hintBox"); if (b.classList.contains("hidden")) { showHint(); sfx.tap(); } else b.classList.add("hidden"); };
  $("#clearFoundBtn").onclick = () => { found = []; store.found[cur.id] = []; save(); renderPieces(); };
  $("#checkBtn").onclick = checkAnswer;
  $("#undoBtn").onclick = () => { let i = -1; for (let k = 0; k < 4; k++) if (slotTiles[k] != null) i = k; if (i >= 0) takeBack(i); };
  $("#zoomBtn").onclick = openZoom;
  $("#figureImg").onclick = openZoom;
  $("#figureImg").style.cursor = "zoom-in";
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
