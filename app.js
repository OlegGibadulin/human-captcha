(() => {
  'use strict';

  const TOTAL_STAGES = 6;

  const state = {
    stage: 0, // 0..5 = stages, 6 = certificate
    soundEnabled: true,
    startedAt: Date.now(),
    stats: {
      warmthTaps: 0,
      gridAttempts: 0,
      circleImperfectionPct: 0,
      redButtonOutcome: '',
      tosReadSeconds: 0,
      excuseText: '',
      certId: ''
    },
    timers: []
  };

  const els = {
    card: document.getElementById('captcha-card'),
    stageBody: document.getElementById('stage-body'),
    stepIndicator: document.getElementById('step-indicator'),
    humanityPercent: document.getElementById('humanity-percent'),
    humanityBar: document.getElementById('humanity-bar'),
    soundToggle: document.getElementById('sound-toggle'),
    soundIcon: document.getElementById('sound-icon'),
    toast: document.getElementById('toast'),
    confetti: document.getElementById('confetti-canvas')
  };

  // --- Lightweight Web Audio Synthesizer ---
  let audioCtx = null;

  function playTone(freq, duration = 0.08, type = 'sine', volume = 0.08, delay = 0) {
    if (!state.soundEnabled) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch (_) {
      // Ignore audio restrictions silently
    }
  }

  const sfx = {
    click: () => playTone(520, 0.045, 'triangle', 0.07),
    warn: () => {
      playTone(240, 0.09, 'sawtooth', 0.06);
      playTone(190, 0.12, 'sawtooth', 0.05, 0.07);
    },
    success: () => {
      playTone(523.25, 0.09, 'triangle', 0.08, 0);
      playTone(659.25, 0.09, 'triangle', 0.08, 0.07);
      playTone(783.99, 0.14, 'triangle', 0.09, 0.14);
    },
    fanfare: () => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        playTone(f, 0.18, 'triangle', 0.09, idx * 0.09);
      });
    },
    boop: (progress) => playTone(320 + progress * 3.2, 0.03, 'sine', 0.03)
  };

  // --- Helpers ---
  function clearTimers() {
    state.timers.forEach((id) => {
      clearTimeout(id);
      clearInterval(id);
    });
    state.timers = [];
  }

  function shakeCard() {
    els.card.classList.remove('shake');
    void els.card.offsetWidth;
    els.card.classList.add('shake');
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('visible');
    const t = setTimeout(() => els.toast.classList.remove('visible'), 2400);
    state.timers.push(t);
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function updateHeaderMeter() {
    const pct = Math.min(100, Math.round((state.stage / TOTAL_STAGES) * 100));
    els.humanityBar.style.width = `${pct}%`;
    els.humanityPercent.textContent = `Человечность: ${pct}%`;
    if (state.stage < TOTAL_STAGES) {
      els.stepIndicator.textContent = `Проверка ${state.stage + 1} из ${TOTAL_STAGES}`;
    } else {
      els.stepIndicator.textContent = 'Проверка завершена';
    }
  }

  function feedbackHTML(type, icon, text) {
    return `
      <div class="feedback ${type}">
        <span class="feedback-icon">${icon}</span>
        <div>${text}</div>
      </div>
    `;
  }

  function nextStage() {
    sfx.click();
    state.stage += 1;
    render();
  }

  // --- Confetti Engine ---
  let confettiAnim = null;
  function launchConfetti(burstCount = 90) {
    const canvas = els.confetti;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#2563eb', '#7c3aed', '#16a34a', '#f59e0b', '#ef4444', '#ec4899'];
    const particles = Array.from({ length: burstCount }, () => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.35,
      vx: (Math.random() - 0.5) * 11,
      vy: -Math.random() * 10 - 3,
      size: 6 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.22,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1
    }));

    if (confettiAnim) cancelAnimationFrame(confettiAnim);

    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.28;
        p.vx *= 0.99;
        p.rot += p.vRot;
        if (p.y > canvas.height * 0.85) p.alpha -= 0.03;
        if (p.alpha > 0.02 && p.y < canvas.height + 40) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
          ctx.restore();
        }
      }
      if (alive) {
        confettiAnim = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    confettiAnim = requestAnimationFrame(tick);
  }

  // =========================================================================
  // STAGE 1: Warm Human Checkbox
  // =========================================================================
  function renderStage1() {
    els.stageBody.innerHTML = `
      <h1 class="stage-title">Этап 1. Проверка температуры руки</h1>
      <p class="stage-desc">Обычные боты кликают галочку ровно в центр за 0.002 сек. Докажи, что по ту сторону экрана живой тёплый человек.</p>

      <div class="recaptcha-box" id="s1-box">
        <div class="recaptcha-left">
          <button type="button" class="fake-checkbox" id="s1-check" aria-label="Я не робот"></button>
          <span class="recaptcha-label" id="s1-label">Я точно не робот</span>
        </div>
        <div class="recaptcha-logo" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
            <path d="M14 4A10 10 0 0 1 23.4 10.6" stroke="#2563EB" stroke-width="2.6" stroke-linecap="round"/>
            <path d="M24 6.5V11H19.5" stroke="#2563EB" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M14 24A10 10 0 0 1 4.6 17.4" stroke="#7C3AED" stroke-width="2.6" stroke-linecap="round"/>
            <path d="M4 21.5V17H8.5" stroke="#7C3AED" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span>reКАПЧА</span>
        </div>
      </div>

      <div class="warmth-meter" id="s1-warmth-wrap">
        <div class="warmth-head">
          <span>Теплота касания</span>
          <span id="s1-warmth-pct">0%</span>
        </div>
        <div class="warmth-track">
          <div class="warmth-fill" id="s1-warmth-fill"></div>
        </div>
      </div>

      <div id="s1-feedback"></div>
      <div class="actions-row" id="s1-actions" style="display:none">
        <span></span>
        <button type="button" class="btn btn-success" id="s1-next">Дальше →</button>
      </div>
    `;

    const box = document.getElementById('s1-box');
    const check = document.getElementById('s1-check');
    const label = document.getElementById('s1-label');
    const warmthWrap = document.getElementById('s1-warmth-wrap');
    const warmthPct = document.getElementById('s1-warmth-pct');
    const warmthFill = document.getElementById('s1-warmth-fill');
    const feedback = document.getElementById('s1-feedback');
    const actions = document.getElementById('s1-actions');
    const nextBtn = document.getElementById('s1-next');

    let unlockedWarmth = false;
    let warmth = 0;
    let lastPos = null;
    let lastBoop = 0;
    let completed = false;

    function updateWarmth(delta) {
      if (completed || !unlockedWarmth) return;
      warmth = Math.min(100, warmth + delta);
      const rounded = Math.round(warmth);
      warmthPct.textContent = `${rounded}%`;
      warmthFill.style.width = `${rounded}%`;

      if (Date.now() - lastBoop > 110 && rounded < 100) {
        sfx.boop(rounded);
        lastBoop = Date.now();
      }

      if (warmth >= 100 && !completed) {
        completed = true;
        box.classList.remove('warming');
        box.classList.add('warm-ready');
        check.classList.add('checked');
        check.textContent = '✓';
        label.textContent = 'Тёплый, живой! +36.6°C';
        sfx.success();
        feedback.innerHTML = feedbackHTML(
          'success',
          '🫶',
          'Вот это человеческое тепло! Ни один Selenium-скрипт так душевно галочку не гладил.'
        );
        actions.style.display = 'flex';
      }
    }

    check.addEventListener('click', () => {
      if (completed) return;
      state.stats.warmthTaps += 1;

      if (!unlockedWarmth) {
        unlockedWarmth = true;
        sfx.warn();
        shakeCard();
        box.classList.add('warming');
        warmthWrap.classList.add('visible');
        feedback.innerHTML = feedbackHTML(
          'warn',
          '🤨',
          'Подозрительно уверенный клик! Чтобы доказать, что ты не бот — <strong>погладь блок с галочкой курсором или пальцем</strong> (или потыкай с любовью), пока он не согреется до 100%.'
        );
        return;
      }

      // Clicking/tapping repeatedly also warms it up smoothly on mobile
      updateWarmth(26);
    });

    box.addEventListener('pointermove', (e) => {
      if (!unlockedWarmth || completed) return;
      if (lastPos) {
        const dist = Math.hypot(e.clientX - lastPos.x, e.clientY - lastPos.y);
        if (dist > 3) {
          updateWarmth(Math.min(7, dist * 0.14));
        }
      }
      lastPos = { x: e.clientX, y: e.clientY };
    });

    nextBtn.addEventListener('click', nextStage);
  }

  // =========================================================================
  // STAGE 2: 3x3 "Things kept just in case" Grid
  // =========================================================================
  function renderStage2() {
    const tiles = [
      {
        id: 'bag-of-bags',
        human: true,
        label: 'Пакет с пакетами',
        svg: `<svg viewBox="0 0 48 48" fill="none">
          <path d="M15 16C15 11 18 8 24 8C30 8 33 11 33 16" stroke="#2563EB" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M11 16H37L39 40C39 41.5 37.8 42.5 36.3 42.5H11.7C10.2 42.5 9 41.5 9 40L11 16Z" fill="#DBEAFE" stroke="#2563EB" stroke-width="2.4" stroke-linejoin="round"/>
          <path d="M17 23C17 20 20 19 22 22L20 33H15L17 23Z" fill="#FDE68A" stroke="#D97706" stroke-width="1.8"/>
          <path d="M27 21C29 19 33 21 32 25L33 34H25L27 21Z" fill="#BBF7D0" stroke="#16A34A" stroke-width="1.8"/>
        </svg>`
      },
      {
        id: 'hydrant',
        human: false,
        botTrap: true,
        label: 'Пожарный гидрант',
        svg: `<svg viewBox="0 0 48 48" fill="none">
          <rect x="18" y="15" width="12" height="23" rx="3" fill="#EF4444" stroke="#991B1B" stroke-width="2.2"/>
          <path d="M16 15C16 10.5 19.6 8 24 8C28.4 8 32 10.5 32 15H16Z" fill="#F87171" stroke="#991B1B" stroke-width="2.2"/>
          <rect x="12" y="21" width="6" height="6" rx="1.5" fill="#FCA5A5" stroke="#991B1B" stroke-width="2"/>
          <rect x="30" y="21" width="6" height="6" rx="1.5" fill="#FCA5A5" stroke="#991B1B" stroke-width="2"/>
          <rect x="14" y="38" width="20" height="4" rx="2" fill="#991B1B"/>
        </svg>`
      },
      {
        id: 'iphone-box',
        human: true,
        label: 'Пустая коробка от телефона',
        svg: `<svg viewBox="0 0 48 48" fill="none">
          <rect x="12" y="9" width="24" height="30" rx="4" fill="#F8FAFC" stroke="#334155" stroke-width="2.4"/>
          <rect x="16" y="14" width="16" height="19" rx="2" fill="#E2E8F0" stroke="#64748B" stroke-width="1.8"/>
          <text x="24" y="26" text-anchor="middle" font-size="7" font-weight="700" fill="#475569">2019</text>
        </svg>`
      },
      {
        id: 'six-fingers',
        human: false,
        botTrap: false,
        label: 'Рука с 6 пальцами',
        svg: `<svg viewBox="0 0 48 48" fill="none">
          <path d="M14 27V15C14 13.8 15.8 13.8 15.8 15V24M16 24V11C16 9.8 18 9.8 18 11V24M18.2 24V9.5C18.2 8.2 20.4 8.2 20.4 9.5V24M20.6 24V10.5C20.6 9.2 22.8 9.2 22.8 10.5V24M23 24V12.5C23 11.2 25.2 11.2 25.2 12.5V25M25.4 25V15.5C25.4 14.2 27.5 14.2 27.5 15.5V29C27.5 34.5 23.5 39 19 39C14.5 39 12 35 12 30V26" fill="#FDBA74" stroke="#9A3412" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M27.5 27L33 23C34.5 22 36 24 34.5 25.5L28 32" fill="#FDBA74" stroke="#9A3412" stroke-width="1.8" stroke-linecap="round"/>
        </svg>`
      },
      {
        id: 'nokia-cables',
        human: true,
        label: 'Клубок старых проводов',
        svg: `<svg viewBox="0 0 48 48" fill="none">
          <path d="M12 24C12 15 24 12 29 19C34 26 16 34 15 24C14 16 34 15 35 26C36 35 19 38 14 31" stroke="#334155" stroke-width="2.6" stroke-linecap="round"/>
          <rect x="33" y="29" width="7" height="5" rx="1" fill="#64748B"/>
          <path d="M36 34V39" stroke="#334155" stroke-width="2"/>
          <rect x="8" y="21" width="6" height="5" rx="1" fill="#2563EB"/>
        </svg>`
      },
      {
        id: 'traffic-light',
        human: false,
        botTrap: true,
        label: 'Светофор из США',
        svg: `<svg viewBox="0 0 48 48" fill="none">
          <rect x="17" y="6" width="14" height="33" rx="4" fill="#1E293B"/>
          <circle cx="24" cy="14" r="3.6" fill="#EF4444"/>
          <circle cx="24" cy="22.5" r="3.6" fill="#FACC15"/>
          <circle cx="24" cy="31" r="3.6" fill="#22C55E"/>
          <path d="M24 39V44" stroke="#1E293B" stroke-width="3"/>
        </svg>`
      },
      {
        id: 'cookie-tin',
        human: true,
        label: 'Жестянка с иголками',
        svg: `<svg viewBox="0 0 48 48" fill="none">
          <ellipse cx="24" cy="33" rx="14" ry="6" fill="#1D4ED8" stroke="#1E3A8A" stroke-width="2"/>
          <rect x="10" y="20" width="28" height="13" fill="#2563EB" stroke="#1E3A8A" stroke-width="2"/>
          <ellipse cx="24" cy="20" rx="14" ry="6" fill="#60A5FA" stroke="#1E3A8A" stroke-width="2"/>
          <circle cx="20" cy="20" r="2.2" fill="#FDE047"/>
          <circle cx="28" cy="20" r="2.2" fill="#F472B6"/>
          <path d="M23 14L27 21" stroke="#F8FAFC" stroke-width="1.8" stroke-linecap="round"/>
        </svg>`
      },
      {
        id: 'clean-json',
        human: false,
        botTrap: false,
        label: 'Код без багов с 1 раза',
        svg: `<svg viewBox="0 0 48 48" fill="none">
          <rect x="9" y="10" width="30" height="28" rx="5" fill="#0F172A"/>
          <text x="24" y="26" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="#4ADE80">{ok:1}</text>
          <circle cx="36" cy="12" r="5" fill="#16A34A"/>
          <path d="M34 12L35.5 13.5L38.5 10.5" stroke="white" stroke-width="1.6" stroke-linecap="round"/>
        </svg>`
      },
      {
        id: 'monday-joy',
        human: false,
        botTrap: false,
        label: 'Любовь к созвонам в 9:00',
        svg: `<svg viewBox="0 0 48 48" fill="none">
          <circle cx="24" cy="24" r="15" fill="#FEF08A" stroke="#CA8A04" stroke-width="2.2"/>
          <circle cx="19" cy="21" r="2" fill="#713F12"/>
          <circle cx="29" cy="21" r="2" fill="#713F12"/>
          <path d="M18 28C20 32 28 32 30 28" stroke="#713F12" stroke-width="2.2" stroke-linecap="round"/>
          <text x="24" y="14" text-anchor="middle" font-size="7" font-weight="800" fill="#A16207">9:00</text>
        </svg>`
      }
    ];

    const selected = new Set();
    let passed = false;

    els.stageBody.innerHTML = `
      <h1 class="stage-title">Этап 2. Балконный тест</h1>
      <div class="grid-banner">
        <div class="grid-banner-small">Выберите все квадраты, где есть вещь, которая</div>
        <div class="grid-banner-big">годами лежит дома «на всякий случай»</div>
      </div>

      <div class="captcha-grid" id="s2-grid">
        ${tiles
          .map(
            (t) => `
          <button type="button" class="grid-tile" data-id="${t.id}">
            <span class="tile-check">✓</span>
            <div class="tile-art">${t.svg}</div>
            <span class="tile-label">${t.label}</span>
          </button>`
          )
          .join('')}
      </div>

      <div id="s2-feedback"></div>
      <div class="actions-row">
        <span style="font-size:12px;color:var(--text-soft)">Выбрано: <strong id="s2-count">0</strong></span>
        <button type="button" class="btn btn-primary" id="s2-verify">Подтвердить</button>
      </div>
    `;

    const grid = document.getElementById('s2-grid');
    const countEl = document.getElementById('s2-count');
    const verifyBtn = document.getElementById('s2-verify');
    const feedback = document.getElementById('s2-feedback');

    grid.addEventListener('click', (e) => {
      if (passed) return;
      const tile = e.target.closest('.grid-tile');
      if (!tile) return;
      const id = tile.dataset.id;
      sfx.click();
      if (selected.has(id)) {
        selected.delete(id);
        tile.classList.remove('selected');
      } else {
        selected.add(id);
        tile.classList.add('selected');
      }
      countEl.textContent = String(selected.size);
    });

    verifyBtn.addEventListener('click', () => {
      if (passed) {
        nextStage();
        return;
      }
      state.stats.gridAttempts += 1;

      const humanIds = tiles.filter((t) => t.human).map((t) => t.id);
      const pickedBotTrap = tiles.some((t) => t.botTrap && selected.has(t.id));
      const exactMatch =
        selected.size === humanIds.length && humanIds.every((id) => selected.has(id));

      if (exactMatch) {
        passed = true;
        sfx.success();
        feedback.innerHTML = feedbackHTML(
          'success',
          '🛍️',
          'Идеально! У каждого нормального человека в шкафу хранится пакет с пакетами и зарядка от телефона из 2007 года.'
        );
        verifyBtn.textContent = 'Дальше →';
        verifyBtn.classList.remove('btn-primary');
        verifyBtn.classList.add('btn-success');
        return;
      }

      sfx.warn();
      shakeCard();

      if (pickedBotTrap) {
        feedback.innerHTML = feedbackHTML(
          'error',
          '🚨',
          'АГА! Светофоры и гидранты — это приманка для обычных ботов! Настоящий человек ищет родное, антресольное.'
        );
      } else if (selected.has('six-fingers') || selected.has('clean-json') || selected.has('monday-joy')) {
        feedback.innerHTML = feedbackHTML(
          'warn',
          '🤖',
          'Что-то тут из мира фантастики и галлюцинаций ИИ. Подсказка: настоящих «вещей на всякий случай» ровно 4.'
        );
      } else {
        feedback.innerHTML = feedbackHTML(
          'warn',
          '🧐',
          'Почти! Вспомни, что точно лежит на твоём балконе или в верхнем ящике кухни (всего 4 квадрата).'
        );
      }
    });
  }

  // =========================================================================
  // STAGE 3: Draw an Imperfect Circle
  // =========================================================================
  function renderStage3() {
    let passed = false;
    let drawing = false;
    let points = [];

    els.stageBody.innerHTML = `
      <h1 class="stage-title">Этап 3. Нарисуй кривой круг</h1>
      <p class="stage-desc">Нейросети и скрипты рисуют идеальную геометрию. Нарисуй круг от руки — <strong>живой, неровный, с душой</strong>.</p>

      <div class="canvas-wrap">
        <canvas id="circle-canvas"></canvas>
        <div class="canvas-hint" id="s3-hint">Нарисуй круг здесь мышкой или пальцем ✍️</div>
      </div>

      <div id="s3-feedback"></div>
      <div class="actions-row">
        <button type="button" class="btn btn-ghost" id="s3-clear">Стереть</button>
        <button type="button" class="btn btn-primary" id="s3-verify">Проверить круг</button>
      </div>
    `;

    const canvas = document.getElementById('circle-canvas');
    const hint = document.getElementById('s3-hint');
    const clearBtn = document.getElementById('s3-clear');
    const verifyBtn = document.getElementById('s3-verify');
    const feedback = document.getElementById('s3-feedback');
    const ctx = canvas.getContext('2d');

    function resizeCanvas() {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(260, Math.floor(rect.width * dpr));
      canvas.height = Math.floor(250 * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#2563eb';
    }
    resizeCanvas();

    function getPos(e) {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (passed) return;
      canvas.setPointerCapture(e.pointerId);
      drawing = true;
      points = [getPos(e)];
      hint.classList.add('hidden');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!drawing || passed) return;
      const p = getPos(e);
      const prev = points[points.length - 1];
      if (Math.hypot(p.x - prev.x, p.y - prev.y) < 2.5) return;
      points.push(p);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });

    function stopDraw() {
      drawing = false;
    }
    canvas.addEventListener('pointerup', stopDraw);
    canvas.addEventListener('pointercancel', stopDraw);

    clearBtn.addEventListener('click', () => {
      if (passed) return;
      sfx.click();
      points = [];
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      hint.classList.remove('hidden');
      feedback.innerHTML = '';
    });

    verifyBtn.addEventListener('click', () => {
      if (passed) {
        nextStage();
        return;
      }

      if (points.length < 12) {
        sfx.warn();
        shakeCard();
        feedback.innerHTML = feedbackHTML(
          'warn',
          '✏️',
          'Слишком короткий штрих. Нарисуй полноценный замкнутый круг одним движением!'
        );
        return;
      }

      // Bounding box check
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of points) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const w = maxX - minX;
      const h = maxY - minY;
      if (w < 44 || h < 44) {
        sfx.warn();
        shakeCard();
        feedback.innerHTML = feedbackHTML(
          'warn',
          '🔍',
          'Крошечный кружочек! Нарисуй покрупнее, не стесняйся.'
        );
        return;
      }

      // Centroid & radius statistics
      const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
      const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
      const radii = points.map((p) => Math.hypot(p.x - cx, p.y - cy));
      const meanR = radii.reduce((s, r) => s + r, 0) / radii.length;
      const variance = radii.reduce((s, r) => s + (r - meanR) ** 2, 0) / radii.length;
      const cv = Math.sqrt(variance) / meanR;

      // Angular coverage around centroid (check 24 radial sectors)
      const sectors = new Set();
      for (const p of points) {
        const angle = Math.atan2(p.y - cy, p.x - cx); // -PI..PI
        const bucket = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 24) % 24;
        sectors.add(bucket);
      }
      const coverage = sectors.size / 24;

      if (coverage < 0.72) {
        sfx.warn();
        shakeCard();
        feedback.innerHTML = feedbackHTML(
          'warn',
          '🌀',
          'Фигура не замкнута — больше похоже на грустную скобку, чем на круг. Замкни контур!'
        );
        return;
      }

      if (cv < 0.032) {
        sfx.warn();
        shakeCard();
        feedback.innerHTML = feedbackHTML(
          'error',
          '🤖',
          `СТОП! Отклонение радиуса всего ${(cv * 100).toFixed(1)}% — так ровно рисует только циркуль или скрипт! Сделай по-человечески криво.`
        );
        return;
      }

      if (cv > 0.44) {
        sfx.warn();
        shakeCard();
        feedback.innerHTML = feedbackHTML(
          'warn',
          '🥔',
          'Очень душевно, но это скорее картошка, чем круг! Попробуй чуть округлее (но всё ещё без циркуля).'
        );
        return;
      }

      passed = true;
      const imperfection = Math.min(99, Math.max(12, Math.round(cv * 320)));
      state.stats.circleImperfectionPct = imperfection;
      sfx.success();
      feedback.innerHTML = feedbackHTML(
        'success',
        '🎨',
        `Очаровательно криво! Неровность: <strong>${imperfection}%</strong> — видно, что рисовала живая рука.`
      );
      clearBtn.disabled = true;
      verifyBtn.textContent = 'Дальше →';
      verifyBtn.classList.remove('btn-primary');
      verifyBtn.classList.add('btn-success');
    });
  }

  // =========================================================================
  // STAGE 4: Big Red Button ("DO NOT PRESS")
  // =========================================================================
  function renderStage4() {
    let remaining = 5.0;
    let resolved = false;

    els.stageBody.innerHTML = `
      <h1 class="stage-title">Этап 4. Тест на силу воли</h1>
      <p class="stage-desc">Строгая инструкция: <strong>НЕ нажимай</strong> на красную кнопку ровно 5 секунд.</p>

      <div class="red-stage-box">
        <div class="countdown-pill" id="s4-timer">Осталось: 5.0с</div>
        <button type="button" class="big-red-btn" id="s4-red">НЕ<br>НАЖИМАТЬ</button>
        <div class="tempt-caption" id="s4-tempt">Держись. Ты же соблюдаешь правила?</div>
      </div>

      <div id="s4-feedback"></div>
      <div class="actions-row" id="s4-actions" style="display:none">
        <span></span>
        <button type="button" class="btn btn-success" id="s4-next">Дальше →</button>
      </div>
    `;

    const timerEl = document.getElementById('s4-timer');
    const redBtn = document.getElementById('s4-red');
    const temptEl = document.getElementById('s4-tempt');
    const feedback = document.getElementById('s4-feedback');
    const actions = document.getElementById('s4-actions');
    const nextBtn = document.getElementById('s4-next');

    const start = performance.now();
    const interval = setInterval(() => {
      if (resolved) return;
      const elapsed = (performance.now() - start) / 1000;
      remaining = Math.max(0, 5.0 - elapsed);
      timerEl.textContent = `Осталось: ${remaining.toFixed(1)}с`;

      if (elapsed > 1.1 && elapsed <= 2.3) {
        temptEl.textContent = 'Даже чуть-чуть нажать не хочется?..';
      } else if (elapsed > 2.3 && elapsed <= 3.5) {
        temptEl.textContent = 'Говорят, она отменяет созвоны в пятницу вечером...';
      } else if (elapsed > 3.5 && elapsed < 5.0) {
        temptEl.textContent = 'Ну ладно, там просто прикольный звук. Жми!';
      }

      if (remaining <= 0) {
        resolved = true;
        clearInterval(interval);
        redBtn.disabled = true;
        state.stats.redButtonOutcome = 'Выдержал(а) 5.0с (подозрительный дзен)';
        sfx.success();
        feedback.innerHTML = feedbackHTML(
          'info',
          '🧘',
          'Ничего себе выдержка! Либо ты просветлённый монах, либо бот, который слепо следует промпту. Ладно, зачтём — но держим тебя на карандаше.'
        );
        actions.style.display = 'flex';
      }
    }, 80);
    state.timers.push(interval);

    redBtn.addEventListener('click', () => {
      if (resolved) return;
      resolved = true;
      clearInterval(interval);
      const elapsed = ((performance.now() - start) / 1000).toFixed(1);
      redBtn.classList.add('pressed');
      redBtn.disabled = true;
      state.stats.redButtonOutcome = `Не удержался(ась) за ${elapsed}с`;
      sfx.fanfare();
      launchConfetti(42);
      temptEl.textContent = 'БАМ!';
      feedback.innerHTML = feedbackHTML(
        'success',
        '😈',
        `ХА! ПОПАЛСЯ(АСЬ) за ${elapsed}с! Робот бы послушно ждал 5.000 секунд по инструкции. А настоящий человек НИКОГДА не пройдёт мимо кнопки «НЕ НАЖИМАТЬ»!`
      );
      actions.style.display = 'flex';
    });

    nextBtn.addEventListener('click', nextStage);
  }

  // =========================================================================
  // STAGE 5: Scroll License Agreement Without Reading
  // =========================================================================
  function renderStage5() {
    const clauses = [
      '1.1. Пользователь торжественно клянётся, что ни разу в жизни не читал лицензионные соглашения до конца.',
      '1.2. Нажимая «Я прочитал», человек подтверждает свою способность прокручивать текст со скоростью света.',
      '2.0. Если вы реально читаете пункт 2.0, у вас либо слишком много свободного времени, либо вы парсер.',
      '2.4. Компания HumanGuard™ не несёт ответственности за внезапное желание съесть мандарин в час ночи.',
      '3.1. Пользователь признаёт, что фраза «я уже выхожу» означает «я только ищу носки».',
      '3.7. Запрещается использовать нейросети для ответов в стиле «Безусловно, это важный и комплексный вопрос».',
      '4.2. Пользователь хотя бы раз закрывал 47 вкладок браузера в панике и потом открывал их через Ctrl+Shift+T.',
      '4.9. Кот в новогодней шапке на аватарке AvitoTech официально признаётся источником новогоднего настроения.',
      '5.5. Пункт добавлен для солидности объёма текста. Не обращайте внимания, листайте быстрее.',
      '6.0. Пользователь обязуется не осуждать разработчика, если найдёт пасхалку в коде.',
      '6.8. Использование фразы «давай вернёмся к этому после праздников» приравнивается к магии.',
      '7.3. Ещё чуть-чуть скролла! Почти дошли до галочки.',
      '8.1. Последний пункт: всё, можно честно врать, что вы всё внимательно изучили!'
    ];

    let scrollStart = null;
    let reachedBottom = false;
    let readDuration = 0;

    els.stageBody.innerHTML = `
      <h1 class="stage-title">Этап 5. Пользовательское соглашение</h1>
      <p class="stage-desc">Осталась маленькая формальность — изучи правила сервиса (48 страниц мелким шрифтом).</p>

      <div class="tos-box" id="s5-box">
        ${clauses.map((c) => `<p>${c}</p>`).join('')}
      </div>

      <label class="tos-agree locked" id="s5-label">
        <input type="checkbox" id="s5-check" disabled />
        <span>Я внимательно прочитал(а) каждый пункт и полностью согласен(на)</span>
      </label>

      <div id="s5-feedback">
        ${feedbackHTML('info', '📜', 'Прокрути текст до самого конца, чтобы разблокировать галочку.')}
      </div>

      <div class="actions-row" id="s5-actions" style="display:none">
        <span></span>
        <button type="button" class="btn btn-success" id="s5-next">Дальше →</button>
      </div>
    `;

    const box = document.getElementById('s5-box');
    const label = document.getElementById('s5-label');
    const check = document.getElementById('s5-check');
    const feedback = document.getElementById('s5-feedback');
    const actions = document.getElementById('s5-actions');
    const nextBtn = document.getElementById('s5-next');

    box.addEventListener('scroll', () => {
      if (!scrollStart) scrollStart = performance.now();
      if (reachedBottom) return;
      if (box.scrollTop + box.clientHeight >= box.scrollHeight - 14) {
        reachedBottom = true;
        readDuration = Math.max(0.2, (performance.now() - scrollStart) / 1000);
        check.disabled = false;
        label.classList.remove('locked');
        sfx.click();
      }
    });

    check.addEventListener('change', () => {
      if (!check.checked) return;
      check.disabled = true;
      state.stats.tosReadSeconds = Number(readDuration.toFixed(1));
      sfx.success();
      if (readDuration <= 4.0) {
        feedback.innerHTML = feedbackHTML(
          'success',
          '⚡',
          `Пролистал(а) за <strong>${readDuration.toFixed(1)} сек</strong> и тут же нажал(а) «внимательно прочитал»! Абсолютно человеческое поведение.`
        );
      } else {
        feedback.innerHTML = feedbackHTML(
          'success',
          '🤓',
          `${readDuration.toFixed(1)} сек — ты правда вчитывался(ась)?! Уважаем, хотя про мандарин в 3 часа ночи всё равно было важно.`
        );
      }
      actions.style.display = 'flex';
    });

    nextBtn.addEventListener('click', nextStage);
  }

  // =========================================================================
  // STAGE 6: Anti-ChatGPT Excuse for Being Late
  // =========================================================================
  function renderStage6() {
    let passed = false;

    const llmRedFlags = [
      { test: (t) => t.includes('—') || t.includes('–'), reason: 'Обнаружено длинное тире «—»! В живом чате так пишет только ChatGPT.' },
      { test: (t) => /безусловно|важно отметить|давайте разбер[её]мся|в современном мире|комплексн|необходимо подчеркнуть|тем не менее|таким образом/i.test(t), reason: 'Запахло нейросетевым канцеляритом («безусловно», «давайте разберёмся» и вот этим вот всем)!' },
      { test: (t) => /уважаемые коллеги|приношу свои извинения|доброго времени суток|рад помочь/i.test(t), reason: 'Слишком вежливо! Настоящие люди на созвон так идеально не извиняются.' },
      { test: (t) => /^\s*(1\.|[-•*]\s)/m.test(t), reason: 'Маркированный список в отмазке?! Точно LLM!' }
    ];

    const presetExcuses = [
      'сорян у меня зум решил обновиться ровно за 30 секунд до созвона ((',
      'ой я заваривал кофе и забыл какой сегодня день недели ща влечу',
      'кот сел ровно на роутер и отказывается уходить перезагружаю инет',
      'бежал с кухни с бутером и споткнулся о пакет с пакетами через 2 мин буду'
    ];

    els.stageBody.innerHTML = `
      <h1 class="stage-title">Этап 6. Анти-ChatGPT детектор</h1>
      <p class="stage-desc">Финальный тест. Напиши в рабочий чат оправдание, почему ты опаздываешь на созвон. <strong>Без длинных тире «—» и роботизированной вежливости!</strong></p>

      <textarea class="excuse-textarea" id="s6-input" maxlength="160" placeholder="Например: сорян комп внезапно начал обновляться щас буду (("}></textarea>

      <div class="detector-bar">
        <button type="button" class="btn-link" id="s6-inspire">Лень печатать, подскажи отмазку</button>
        <span class="detector-pill" id="s6-pill">Ожидание текста...</span>
      </div>

      <div id="s6-feedback"></div>
      <div class="actions-row">
        <span></span>
        <button type="button" class="btn btn-primary" id="s6-verify">Получить вердикт</button>
      </div>
    `;

    const input = document.getElementById('s6-input');
    const inspire = document.getElementById('s6-inspire');
    const pill = document.getElementById('s6-pill');
    const feedback = document.getElementById('s6-feedback');
    const verifyBtn = document.getElementById('s6-verify');

    function analyzeLive(text) {
      const trimmed = text.trim();
      if (!trimmed) {
        pill.textContent = 'Ожидание текста...';
        pill.className = 'detector-pill';
        return;
      }
      const flag = llmRedFlags.find((f) => f.test(trimmed));
      if (flag) {
        pill.textContent = '🤖 Пахнет нейросетью!';
        pill.className = 'detector-pill sus';
        return;
      }
      if (trimmed.length < 10) {
        pill.textContent = 'Коротковато...';
        pill.className = 'detector-pill';
        return;
      }
      pill.textContent = '🧑 Вполне по-человечески';
      pill.className = 'detector-pill human';
    }

    input.addEventListener('input', () => {
      if (!passed) analyzeLive(input.value);
    });

    inspire.addEventListener('click', () => {
      if (passed) return;
      sfx.click();
      const pick = presetExcuses[Math.floor(Math.random() * presetExcuses.length)];
      input.value = pick;
      analyzeLive(pick);
      feedback.innerHTML = '';
    });

    verifyBtn.addEventListener('click', () => {
      if (passed) {
        nextStage();
        return;
      }

      const text = input.value.trim();
      if (text.length < 10) {
        sfx.warn();
        shakeCard();
        feedback.innerHTML = feedbackHTML(
          'warn',
          '✍️',
          'Слишком коротко — даже бот может написать «буду через минуту». Добавь хотя бы 10 символов живой драмы!'
        );
        return;
      }

      const flag = llmRedFlags.find((f) => f.test(text));
      if (flag) {
        sfx.warn();
        shakeCard();
        feedback.innerHTML = feedbackHTML('error', '🚨', flag.reason);
        return;
      }

      passed = true;
      state.stats.excuseText = text;
      input.disabled = true;
      sfx.fanfare();
      feedback.innerHTML = feedbackHTML(
        'success',
        '💬',
        'Великолепно! Ни одна нейросеть в мире не сочинит такое с душой. Выдаём сертификат!'
      );
      verifyBtn.textContent = 'Открыть сертификат 🏆';
      verifyBtn.classList.remove('btn-primary');
      verifyBtn.classList.add('btn-success');
    });
  }

  // =========================================================================
  // FINAL: Human Certificate
  // =========================================================================
  function renderCertificate() {
    const totalSec = ((Date.now() - state.startedAt) / 1000).toFixed(1);
    if (!state.stats.certId) {
      state.stats.certId = `HUMAN-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    }

    launchConfetti(110);
    sfx.fanfare();

    els.stageBody.innerHTML = `
      <div class="certificate">
        <div class="cert-top">
          <div>
            <div class="cert-kicker">Сертификат #${state.stats.certId}</div>
            <h1 class="cert-heading">Одобренный Человек</h1>
          </div>
          <div class="cert-stamp">100% НЕ БОТ</div>
        </div>

        <div class="cert-stats">
          <div class="cert-row">
            <span class="cert-row-label">Температура руки</span>
            <span class="cert-row-value">+36.6°C (прогрето вручную)</span>
          </div>
          <div class="cert-row">
            <span class="cert-row-label">Балконный инстинкт</span>
            <span class="cert-row-value">4/4 вещей «на всякий случай»</span>
          </div>
          <div class="cert-row">
            <span class="cert-row-label">Кривизна круга</span>
            <span class="cert-row-value">${state.stats.circleImperfectionPct}% (ГОСТ живых рук)</span>
          </div>
          <div class="cert-row">
            <span class="cert-row-label">Красная кнопка</span>
            <span class="cert-row-value">${escapeHtml(state.stats.redButtonOutcome)}</span>
          </div>
          <div class="cert-row">
            <span class="cert-row-label">Чтение 48 страниц правил</span>
            <span class="cert-row-value">${state.stats.tosReadSeconds} сек</span>
          </div>
          <div class="cert-row">
            <span class="cert-row-label">Время прохождения</span>
            <span class="cert-row-value">${totalSec} сек</span>
          </div>
        </div>

        <div class="cert-excuse-quote">
          <strong>Официальная отмазка для созвона:</strong><br/>
          «${escapeHtml(state.stats.excuseText)}»
        </div>
      </div>

      <div class="actions-row">
        <button type="button" class="btn btn-ghost" id="cert-restart">🔄 Пройти заново</button>
        <button type="button" class="btn btn-primary" id="cert-copy">📋 Скопировать вердикт</button>
      </div>
    `;

    document.getElementById('cert-copy').addEventListener('click', async () => {
      const summary = [
        `🏆 Сертификат HumanGuard™ #${state.stats.certId}`,
        `✅ Вердикт: 100% Живой Человек (за ${totalSec} сек)`,
        `🎨 Кривизна круга: ${state.stats.circleImperfectionPct}%`,
        `🔴 Красная кнопка: ${state.stats.redButtonOutcome}`,
        `📜 Пользовательское соглашение «прочитано» за: ${state.stats.tosReadSeconds} сек`,
        `💬 Отмазка на созвон: «${state.stats.excuseText}»`
      ].join('\n');

      try {
        await navigator.clipboard.writeText(summary);
        sfx.click();
        showToast('Вердикт скопирован в буфер!');
      } catch (_) {
        showToast('Не удалось скопировать автоматически');
      }
    });

    document.getElementById('cert-restart').addEventListener('click', () => {
      sfx.click();
      state.stage = 0;
      state.startedAt = Date.now();
      state.stats = {
        warmthTaps: 0,
        gridAttempts: 0,
        circleImperfectionPct: 0,
        redButtonOutcome: '',
        tosReadSeconds: 0,
        excuseText: '',
        certId: ''
      };
      render();
    });
  }

  // --- Main Render Loop ---
  function render() {
    clearTimers();
    updateHeaderMeter();

    switch (state.stage) {
      case 0:
        renderStage1();
        break;
      case 1:
        renderStage2();
        break;
      case 2:
        renderStage3();
        break;
      case 3:
        renderStage4();
        break;
      case 4:
        renderStage5();
        break;
      case 5:
        renderStage6();
        break;
      default:
        renderCertificate();
        break;
    }
  }

  // Sound toggle
  els.soundToggle.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    els.soundIcon.textContent = state.soundEnabled ? '🔊' : '🔇';
    if (state.soundEnabled) sfx.click();
  });

  render();
})();
