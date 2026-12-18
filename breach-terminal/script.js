(() => {
  const cfg = window.ESCAPE_CONFIG;
  const locks = cfg.locks;
  const ai = Object.assign(
    { name: "AI", greeting: [], onSelect: [], onWrong: [], onCorrect: [], defeat: [] },
    cfg.ai || {}
  );
  const finalPw = cfg.finalPassword.toUpperCase();
  const STORAGE_KEY = "escape-room-progress-v5";
  const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@*?!";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const $ = (id) => document.getElementById(id);
  const $terminal = $("terminal");
  const $locks = $("locks");
  const $log = $("log");
  const $form = $("prompt-form");
  const $input = $("prompt-input");
  const $label = $("prompt-label");
  const $final = $("final");
  const $finalProgress = $("final-progress");
  const $status = $("term-status");
  const $aiState = $("ai-state");
  const $eye = $("eye");
  const $flash = $("flash");
  const $target = $("target");
  const $targetName = $("target-name");
  const $targetMeta = $("target-meta");
  const $crt = document.querySelector(".crt");
  const $destruct = $("destruct");
  const $count = $("destruct-count");
  const $ending = $("ending");
  const $endingText = $("ending-text");
  const $finalPanel = document.querySelector(".final-panel");
  const $stageEntry = $("stage-entry");
  const $digits = $("digits");
  const $stageForm = $("stage-form");
  const $stageInput = $("stage-input");
  const $stageMsg = $("stage-msg");
  const $stageLabel = $("stage-label");
  const FINAL_ANSWER = normalize(cfg.finalAnswer || "147");
  let inStage = false;
  const $timer = $("override-timer");
  const $timerValue = $("override-timer-value");
  let endingStarted = false;

  $("term-title").textContent = cfg.title;
  $("ai-name").textContent = ai.name;
  $("final-label").textContent = `${ai.name} MASTER OVERRIDE CODE`;
  document.title = `${ai.name} // Breach Terminal`;

  // --- Which final-password letters unscramble at each step -------------
  // The Nth ball potted (whichever one it is) reveals the Nth chunk, in a
  // fixed shuffled order so the code doesn't fill in left to right.
  const revealOrder = seededShuffle(
    [...finalPw].map((c, i) => i).filter((i) => finalPw[i] !== " "),
    hash(finalPw)
  );
  const revealsByStep = locks.map((_, k) => {
    const start = Math.floor((k * revealOrder.length) / locks.length);
    const end = Math.floor(((k + 1) * revealOrder.length) / locks.length);
    return revealOrder.slice(start, end);
  });

  // --- State -------------------------------------------------------------
  let escaped = false; // true once the override code has been entered
  let opened = loadProgress();
  let selected = null; // index of the ball currently loaded, or null
  const allOpen = () => opened.size >= locks.length;

  // --- Ball list ---------------------------------------------------------
  function renderLocks() {
    $locks.innerHTML = "";
    locks.forEach((lock, i) => {
      const isOpen = opened.has(i);
      const li = document.createElement("li");
      li.className = [isOpen ? "solved" : "locked", i === selected ? "selected" : ""].join(" ").trim();
      li.style.setProperty("--ball", lock.color || "#888");
      li.innerHTML = `
        <div class="ball-btn" data-index="${i}">
          <span class="num">${i + 1}</span>
          <span class="ball"></span>
          <span class="name">${escapeHtml(lock.label)}</span>
          <span class="type">${isOpen ? "POTTED ✓" : lock.type === "numeric" ? "[0-9]" : "[A-Z]"}</span>
          ${lock.hint && !isOpen ? `<span class="hint">${escapeHtml(lock.hint)}</span>` : ""}
        </div>`;
      $locks.appendChild(li);
    });
    $status.textContent = `BALLS POTTED: ${opened.size}/${locks.length}`;
    const integrity = Math.round(100 - (opened.size / locks.length) * 100);
    $aiState.textContent = !allOpen()
      ? `AI INTEGRITY: ${integrity}%`
      : escaped ? `${ai.name} STATUS: OFFLINE` : "AI INTEGRITY: CRITICAL";
  }

  function selectBall(i) {
    if (allOpen()) return;
    const lock = locks[i];
    if (opened.has(i)) {
      log(`${lock.label} ALREADY POTTED. CHOOSE ANOTHER BALL (1-${locks.length}).`, "warn");
      return;
    }
    if (selected === i) return;
    selected = i;
    renderLocks();
    updatePrompt();

    // Ball list: spin, ripples and a light sweep on the chosen row
    const li = $locks.children[i];
    li.classList.add("just-selected");
    const ball = li.querySelector(".ball");
    for (let r = 0; r < 3; r++) {
      const ring = document.createElement("span");
      ring.className = "ripple";
      ball.appendChild(ring);
    }
    setTimeout(() => {
      li.classList.remove("just-selected");
      ball.querySelectorAll(".ripple").forEach((r) => r.remove());
    }, 1400);

    // Target panel: reticle locks on, ball rolls in, breach bar fills
    const color = lock.color || "#888";
    $target.style.setProperty("--ball", color);
    document.documentElement.style.setProperty("--sel", color);
    $target.classList.remove("potting", "rattle");
    $target.classList.add("has-target");
    replay($target, "acquiring");
    clearTimeout(selectBall.t);
    selectBall.t = setTimeout(() => $target.classList.remove("acquiring"), 1000);
    decodeText($targetName, lock.label, 600);
    $targetMeta.textContent = "breaching firewall...";
    clearTimeout(selectBall.m);
    selectBall.m = setTimeout(() => {
      if (selected === i) {
        $targetMeta.textContent =
          lock.type === "numeric" ? "firewall exposed // NUMERIC code required" : "firewall exposed // PASSPHRASE required";
      }
    }, 1000);

    flash(color);
    $eye.classList.add("watching");

    log("");
    log(`> Targeting node ${lock.label}...`, "warn");
    log(`> Injecting payload... OK`);
    log(`${ai.name}: ${pick(ai.onSelect, lock.label)}`, "ai");
    if (lock.hint) log(`INTEL: ${lock.hint}`);
    log(`Enter the ${lock.type === "numeric" ? "numeric code" : "passphrase"}. Type another ball number to switch, or 0 for the menu.`);
    $input.focus();
  }

  function deselect() {
    if (selected === null) return;
    log(`> Disengaging from ${locks[selected].label}.`, "echo");
    selected = null;
    renderLocks();
    updatePrompt();
    clearTarget();
    log(`Choose a ball (1-${locks.length}).`);
  }

  function clearTarget() {
    $target.classList.remove("has-target", "acquiring", "rattle");
    document.documentElement.style.removeProperty("--sel");
    $targetName._decode = null; // stop any running decode effect
    $targetName.textContent = "NONE";
    $targetMeta.textContent = allOpen() ? `${ai.name} neutralised` : `type a ball number (1-${locks.length}) to begin the breach`;
    $eye.classList.remove("watching");
  }

  // --- Final code --------------------------------------------------------
  function revealedSet() {
    const set = new Set();
    for (let k = 0; k < opened.size; k++) revealsByStep[k].forEach((i) => set.add(i));
    if (allOpen()) [...finalPw].forEach((_, i) => set.add(i));
    return set;
  }

  let finalSpans = [];
  function buildFinal() {
    // Letters are grouped into words so a line never breaks mid-word
    $final.innerHTML = "";
    let word = null;
    finalSpans = [...finalPw].map((c) => {
      const s = document.createElement("span");
      if (c === " ") {
        s.className = "ch space";
        s.textContent = "\u00a0";
        $final.appendChild(s);
        word = null;
      } else {
        if (!word) {
          word = document.createElement("span");
          word.className = "word";
          $final.appendChild(word);
        }
        s.className = "ch";
        s.textContent = randomGlyph();
        word.appendChild(s);
      }
      return s;
    });
  }

  function updateFinal(animateNew = false) {
    const revealed = revealedSet();
    finalSpans.forEach((s, i) => {
      if (finalPw[i] === " ") return;
      if (revealed.has(i) && !s.classList.contains("revealed")) {
        s.textContent = finalPw[i];
        s.classList.add("revealed");
        if (!animateNew) s.style.animation = "none";
      }
    });
    const total = finalPw.replace(/ /g, "").length;
    const pct = Math.round((revealed.size / Math.max(total, 1)) * 100);
    $finalProgress.textContent = allOpen()
      ? "DECRYPTION COMPLETE"
      : `DECRYPTION ${Math.min(pct, 100)}%  ${bar(pct)}`;
  }

  // Scramble animation for unrevealed letters
  setInterval(() => {
    finalSpans.forEach((s, i) => {
      if (finalPw[i] !== " " && !s.classList.contains("revealed") && Math.random() < 0.5) {
        s.textContent = randomGlyph();
      }
    });
  }, 90);

  function updatePrompt() {
    if (allOpen()) {
      $label.textContent = "OVERRIDE>";
      $input.placeholder = "type the master override code";
      $input.inputMode = "text";
    } else if (selected === null) {
      $label.textContent = `SELECT BALL [1-${locks.length}]>`;
      $input.placeholder = "type a ball number";
      $input.inputMode = "numeric";
    } else {
      const lock = locks[selected];
      $label.textContent = `${lock.label}>`;
      $input.placeholder = lock.type === "numeric" ? "enter numeric code (0 = menu)" : "enter passphrase (0 = menu)";
      $input.inputMode = lock.type === "numeric" ? "numeric" : "text";
    }
  }

  // --- Log with typewriter effect ---------------------------------------
  const queue = [];
  let typing = false;
  let logGen = 0;

  function log(text, cls = "", instant = false) {
    queue.push({ text, cls, instant });
    if (!typing) pump();
  }

  async function pump() {
    typing = true;
    const gen = logGen;
    while (queue.length && gen === logGen) {
      const { text, cls, instant } = queue.shift();
      const div = document.createElement("div");
      div.className = `line ${cls}`;
      $log.appendChild(div);
      // Skip the typing effect if lines are piling up, so the log never lags
      if (instant || reducedMotion || !text || queue.length > 4) {
        div.textContent = text;
      } else {
        const step = cls === "ai" ? 1 : 3;
        const delay = cls === "ai" ? 18 : 6;
        for (let n = step; n < text.length && gen === logGen; n += step) {
          div.textContent = text.slice(0, n) + "█";
          $log.scrollTop = $log.scrollHeight;
          await sleep(delay);
        }
        div.textContent = text;
      }
      $log.scrollTop = $log.scrollHeight;
    }
    typing = false;
    if (queue.length) pump();
  }

  // --- Effects ------------------------------------------------------------
  function replay(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }
  function flash(color) {
    $flash.style.setProperty("--flash", color);
    replay($flash, "go");
  }
  function eyeReact(cls) {
    $eye.classList.remove("angry", "hurt");
    replay($eye, cls);
    clearTimeout(eyeReact.t);
    eyeReact.t = setTimeout(() => $eye.classList.remove(cls), 900);
  }
  function decodeText(el, text, dur) {
    const token = (el._decode = {});
    if (reducedMotion) { el.textContent = text; return; }
    const start = performance.now();
    const tick = (t) => {
      if (el._decode !== token) return;
      const p = Math.min((t - start) / dur, 1);
      const n = Math.floor(p * text.length);
      el.textContent =
        text.slice(0, n) + [...text.slice(n)].map((c) => (c === " " ? " " : randomGlyph())).join("");
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // --- Input handling ----------------------------------------------------
  $form.addEventListener("submit", (e) => {
    e.preventDefault();
    const raw = $input.value.trim();
    $input.value = "";
    if (!raw) return;

    log(`${$label.textContent} ${raw.toUpperCase()}`, "echo", true);

    if (raw.toLowerCase() === "/reset") {
      resetGame();
      return;
    }

    const guess = normalize(raw);


    // Game-master shortcut: pot every ball and jump to the final puzzle
    if (cfg.masterCode && guess === normalize(cfg.masterCode)) {
      if (overrideActive) return;
      log("MASTER OVERRIDE ACCEPTED. FORCING ALL NODES...", "warn");
      opened = new Set(locks.map((_, i) => i));
      selected = null;
      saveProgress();
      clearTarget();
      renderLocks();
      updateFinal(true);
      updatePrompt();
      flash("#39ff7a");
      eyeReact("hurt");
      startOverride(null, true);
      return;
    }

    // Final stage: everything potted, waiting for the override code
    if (overrideActive) return;
    if (allOpen()) return;

    // 0 = back to the ball menu; 1-8 = switch to that ball, at any time
    if (/^\d+$/.test(guess)) {
      const n = parseInt(guess, 10);
      if (n === 0) {
        if (selected === null) log(`Choose a ball (1-${locks.length}).`);
        else deselect();
        return;
      }
      if (n >= 1 && n <= locks.length) {
        if (selected === n - 1) log(`${locks[n - 1].label} is already loaded. Enter its code.`);
        else selectBall(n - 1);
        return;
      }
    }

    if (selected === null) {
      log(`INVALID SELECTION. TYPE A BALL NUMBER FROM 1 TO ${locks.length}.`, "err");
      shake($form);
      return;
    }

    const lock = locks[selected];

    if (lock.type === "numeric" && !/^\d+$/.test(guess)) {
      log("ERROR: NUMERIC INPUT REQUIRED.", "err");
      shake($form);
      replay($target, "rattle");
      return;
    }

    if (guess !== normalize(lock.answer)) {
      log("ACCESS DENIED.", "err");
      log(`${ai.name}: ${pick(ai.onWrong, lock.label)}`, "ai");
      shake($form);
      replay($target, "rattle");
      replay($terminal, "glitch");
      eyeReact("angry");
      flash("#ff2d55");
      return;
    }

    // Correct: pot the ball
    opened.add(selected);
    selected = null;
    saveProgress();
    $target.classList.remove("acquiring", "rattle");
    replay($target, "potting");
    setTimeout(() => {
      $target.classList.remove("potting");
      if (selected === null && !overrideActive) clearTarget();
    }, 750);
    flash("#39ff7a");
    eyeReact("hurt");

    log(`ACCESS GRANTED. ${lock.label} POTTED.`, "ok");
    renderLocks();
    updateFinal(true);
    updatePrompt();

    if (allOpen()) {
      startOverride(lock.label);
    } else {
      log(`${ai.name}: ${pick(ai.onCorrect, lock.label)}`, "ai");
      log(`${locks.length - opened.size} ball(s) remaining. Type the number of your next target.`);
    }
  });

  // --- Final stage: override code against a (never-ending) countdown ---
  // The clock runs normally for the first 80 seconds, then slows down
  // more and more as it approaches zero, so it never actually gets there.
  let overrideActive = false;
  let overrideStart = 0;
  let timerRaf = 0;
  const firedTaunts = new Set();
  const OVERRIDE_SECONDS = cfg.overrideSeconds || 100;
  const SLOW_AFTER = Math.max(OVERRIDE_SECONDS - 20, 0); // seconds of normal speed
  const SLOW_FROM = OVERRIDE_SECONDS - SLOW_AFTER;        // value where slowing starts

  function remainingAt(elapsed) {
    if (elapsed <= SLOW_AFTER) return OVERRIDE_SECONDS - elapsed;
    // Hyperbolic decay: same speed at the hand-over, then ever slower
    return SLOW_FROM / (1 + (elapsed - SLOW_AFTER) / SLOW_FROM);
  }

  function formatTime(sec) {
    sec = Math.max(sec, 0.01);
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    return `${String(m).padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}`;
  }

  function startOverride(lastLabel, animate = !!lastLabel) {
    overrideActive = true;
    selected = null;
    $input.disabled = true;
    if (lastLabel) log(`${ai.name}: ${pick(ai.onCorrect, lastLabel)}`, "ai");
    log("*** ALL BALLS POTTED. MASTER OVERRIDE CODE DECRYPTED. ***", "ok");
    enterStage(animate).then(() => {
      if (!overrideActive) return;
      (ai.overrideStart || []).forEach((line, k) =>
        setTimeout(() => stageSay(`${ai.name}: ${line.replace(/\{seconds\}/g, OVERRIDE_SECONDS)}`), k * 3500)
      );
      startTimer();
    });
  }

  // Rearrange the screen: side panels fly off, the code panel takes over
  async function enterStage(animate) {
    renderDigits("");
    $stageLabel.textContent = cfg.finalPrompt || "ENTER THE BREAK";
    if (animate && !reducedMotion) {
      await sleep(1200); // let the last ball drop first
      replay($terminal, "glitch");
      flash("#ff2d55");
      document.body.classList.add("stage-leaving");
      await sleep(850);
      const first = $finalPanel.getBoundingClientRect();
      document.body.classList.remove("stage-leaving");
      showStageLayout();
      const last = $finalPanel.getBoundingClientRect();
      $finalPanel.animate(
        [
          {
            transformOrigin: "top left",
            transform: `translate(${first.left - last.left}px, ${first.top - last.top}px) scale(${first.width / last.width}, ${first.height / last.height})`,
          },
          { transformOrigin: "top left", transform: "none" },
        ],
        { duration: 900, easing: "cubic-bezier(.2,.8,.2,1)" }
      );
      await sleep(900);
    } else {
      showStageLayout();
    }
    $stageInput.focus();
  }

  function showStageLayout() {
    inStage = true;
    $("final-label").textContent = cfg.finalHeading || "SELF DESTRUCT SEQUENCE INITIATED";
    document.body.classList.add("stage", "override");
    $stageEntry.hidden = false;
    $stageMsg.hidden = false;
    $timer.hidden = false;
    $eye.className = "eye watching";
  }

  function stageSay(text) {
    $stageMsg.textContent = "";
    decodeText($stageMsg, text, Math.min(400 + text.length * 25, 2000));
  }

  function renderDigits(value) {
    $digits.innerHTML = "";
    for (let k = 0; k < FINAL_ANSWER.length; k++) {
      const d = document.createElement("span");
      d.className = "digit";
      if (k < value.length) {
        d.textContent = value[k];
        d.classList.add("filled");
      } else if (k === value.length) {
        d.classList.add("next");
      }
      $digits.appendChild(d);
    }
  }

  let stageBusy = false;
  $stageInput.addEventListener("input", () => {
    const v = $stageInput.value;
    if (v.startsWith("/")) return; // game-master command, wait for Enter
    const clean = v.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, FINAL_ANSWER.length);
    $stageInput.value = clean;
    if (stageBusy) return;
    renderDigits(clean);
    if (clean.length === FINAL_ANSWER.length) {
      stageBusy = true;
      setTimeout(() => checkStage(clean), 350);
    }
  });
  $stageForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if ($stageInput.value.trim().toLowerCase() === "/reset") resetGame();
    $stageInput.value = "";
    if (!stageBusy) renderDigits("");
  });

  function startTimer() {
    overrideStart = performance.now();
    firedTaunts.clear();
    cancelAnimationFrame(timerRaf);
    const tick = () => {
      if (!overrideActive) return;
      const elapsed = (performance.now() - overrideStart) / 1000;
      const left = remainingAt(elapsed);
      $timerValue.textContent = formatTime(left);
      $timer.classList.toggle("urgent", left <= 20);
      $timer.classList.toggle("critical", left <= 5);
      const taunts = ai.timerTaunts || {};
      for (const key of Object.keys(taunts).sort((a, b) => b - a)) {
        const at = Number(key);
        if (left <= at && !firedTaunts.has(at)) {
          firedTaunts.add(at);
          stageSay(`${ai.name}: ${taunts[key]}`);
        }
      }
      timerRaf = requestAnimationFrame(tick);
    };
    tick();
  }

  function checkStage(value) {
    if (!overrideActive) return;
    if (value === FINAL_ANSWER) {
      $digits.classList.add("right");
      decodeText($("final-label"), cfg.finalSuccessHeading || "SELF DESTRUCT SEQUENCE CANCELLED", 700);
      overrideActive = false;
      cancelAnimationFrame(timerRaf);
      $timer.classList.remove("urgent", "critical");
      $timer.classList.add("stopped");
      escaped = true;
      saveProgress();
      $stageInput.disabled = true;
      document.body.classList.remove("override");
      document.body.classList.add("complete");
      log("MASTER OVERRIDE ACCEPTED.", "ok");
      eyeReact("hurt");
      flash("#39ff7a");
      (async () => {
        for (const line of ai.defeat) {
          stageSay(`${ai.name}: ${line}`);
          await sleep(reducedMotion ? 300 : 1800);
        }
        selfTerminate();
      })();
    } else {
      replay($digits, "wrong");
      stageSay(`${ai.name}: ${pick(ai.onWrong, "")}`);
      replay($terminal, "glitch");
      eyeReact("angry");
      flash("#ff2d55");
      setTimeout(() => {
        $digits.classList.remove("wrong");
        $stageInput.value = "";
        renderDigits("");
        stageBusy = false;
      }, 700);
    }
  }

  async function selfTerminate() {
    if (endingStarted) return;
    endingStarted = true;

    await sleep(reducedMotion ? 300 : 800);

    // Countdown with alarms and a shuddering terminal
    document.body.classList.add("alarm");
    $terminal.classList.add("meltdown");
    $eye.className = "eye watching angry";
    $destruct.hidden = false;
    for (let n = 5; n >= 1; n--) {
      $count.textContent = n;
      replay($count, "tick");
      if (n === 3) $terminal.classList.add("stage-2");
      if (n === 1) $terminal.classList.add("stage-3");
      flash("#ff2d55");
      await sleep(reducedMotion ? 300 : 1000);
    }
    $destruct.hidden = true;

    // Panels break apart and fall away
    [...$terminal.children].forEach((el) => {
      el.style.setProperty("--dx", `${Math.round(Math.random() * 60 - 30)}vw`);
      el.style.setProperty("--rot", `${Math.round(Math.random() * 90 - 45)}deg`);
    });
    $terminal.classList.remove("meltdown", "stage-2", "stage-3");
    $terminal.classList.add("shatter");
    flash("#ffffff");
    await sleep(reducedMotion ? 200 : 1200);

    // Old CRT switching off
    document.body.classList.remove("alarm");
    $crt.classList.add("power-off");
    await sleep(reducedMotion ? 200 : 1200);

    showEnding(false);
  }

  async function showEnding(instant) {
    endingStarted = true;
    $terminal.style.display = "none";
    $destruct.hidden = true;
    $ending.hidden = false;
    $endingInput.focus();
    const msg = cfg.endingMessage || "";
    const cursor = '<span class="cursor">█</span>';
    if (instant || reducedMotion) {
      $endingText.innerHTML = escapeHtml(msg) + cursor;
      return;
    }
    $endingText.innerHTML = cursor;
    await sleep(1800);
    for (let n = 1; n <= msg.length; n++) {
      $endingText.innerHTML = escapeHtml(msg.slice(0, n)) + cursor;
      const ch = msg[n - 1];
      await sleep(ch === "." ? 900 : ch === " " ? 90 : 70);
    }
  }

  function resetGame() {
    opened = new Set();
    escaped = false;
    saveProgress();
    location.reload();
  }

  // On the ending screen an invisible input catches /reset + Enter
  const $endingInput = $("ending-input");
  $("ending-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if ($endingInput.value.trim().toLowerCase().endsWith("/reset")) resetGame();
    $endingInput.value = "";
  });

  // Escape also backs out of the loaded ball
  $input.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && selected !== null) {
      $input.value = "";
      deselect();
    }
  });

  // Keep the input focused (kiosk friendly)
  document.addEventListener("click", () =>
    (!$ending.hidden ? $endingInput : inStage ? $stageInput : $input).focus()
  );

  // --- Persistence -------------------------------------------------------
  function loadProgress() {
    if (!cfg.rememberProgress) return new Set();
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      escaped = data.escaped === true;
      const arr = Array.isArray(data.opened) ? data.opened : [];
      return new Set(arr.filter((n) => Number.isInteger(n) && n >= 0 && n < locks.length));
    } catch {
      return new Set();
    }
  }
  function saveProgress() {
    if (!cfg.rememberProgress) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ opened: [...opened], escaped }));
  }

  // --- Helpers -----------------------------------------------------------
  const lastPick = new Map();
  function pick(lines, ball) {
    if (!lines || !lines.length) return "...";
    let idx = Math.floor(Math.random() * lines.length);
    if (lines.length > 1 && idx === lastPick.get(lines)) idx = (idx + 1) % lines.length;
    lastPick.set(lines, idx);
    return lines[idx].replace(/\{ball\}/g, ball);
  }
  function shake(el) { replay(el, "shake"); }
  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
  function normalize(s) { return String(s).toUpperCase().replace(/\s+/g, ""); }
  function randomGlyph() { return GLYPHS[Math.floor(Math.random() * GLYPHS.length)]; }
  function bar(pct) {
    const n = Math.round(pct / 5);
    return "[" + "█".repeat(n) + "░".repeat(20 - n) + "]";
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function hash(str) {
    let h = 2166136261;
    for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  }
  function seededShuffle(arr, seed) {
    const a = arr.slice();
    let s = seed || 1;
    const rand = () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5) >>> 0) / 4294967296;
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // --- Boot --------------------------------------------------------------
  function boot() {
    renderLocks();
    updateFinal(false);
    updatePrompt();
    clearTarget();
    log(`${cfg.title}`, "ok");
    log("Connecting to hall mainframe... CONNECTED");
    log(`WARNING: hostile AI "${ai.name}" detected in control systems.`, "warn");
    // Game-master check: answers 0-8 can never be entered (they switch balls)
    locks.forEach((l) => {
      if (/^[0-8]$/.test(normalize(l.answer))) {
        log(`CONFIG WARNING: ${l.label}'s answer "${l.answer}" clashes with ball numbers and can't be entered.`, "err");
      }
    });
    if (allOpen() && escaped) {
      document.body.classList.add("complete");
      showEnding(true);
      return;
    }
    if (allOpen()) {
      // Refreshed during the final stage: start the countdown again
      startOverride(null);
      return;
    }
    if (opened.size > 0) {
      log(`Session restored: ${opened.size} ball(s) already potted.`, "warn");
      log(`${ai.name}: You came back. How tiresome.`, "ai");
    } else {
      ai.greeting.forEach((line) => log(`${ai.name}: ${line}`, "ai"));
    }
    log(`Type a ball number (1-${locks.length}) to target its node. Pot them in any order.`);
    $input.focus();
  }

  buildFinal();
  boot();
})();
