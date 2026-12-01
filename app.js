(() => {
  'use strict';

  const STORAGE_KEY = 'the_grace_lottery_state_v1';

  const DEFAULT_STATE = {
    eventTitle: '歳末SALE 店頭大抽選会',
    eventSubtitle: 'ハンドルを回して抽選にチャレンジしてください',
    motif: 'gacha', // 'gacha' | 'garapon'
    mode: 'stock',  // 'stock' (A:在庫消化) | 'probability' (B:確率固定)
    showStock: true,
    soundEnabled: true,
    prizes: [
      {
        id: 'p1',
        rank: '特賞',
        name: '家具ご購入 10%OFF 優待券',
        desc: '対象アイテムにご利用いただけます。スタッフへ画面をご提示ください。',
        color: '#D4A137',
        initialStock: 2,
        remainingStock: 2,
        weight: 3,
        isGrand: true,
        imageData: ''
      },
      {
        id: 'p2',
        rank: '1等',
        name: 'インテリア雑貨 ギフトセット',
        desc: '暮らしを彩る厳選アイテムをお渡しいたします。',
        color: '#B82132',
        initialStock: 5,
        remainingStock: 5,
        weight: 10,
        isGrand: true,
        imageData: ''
      },
      {
        id: 'p3',
        rank: '2等',
        name: '木製メンテナンスケアキット',
        desc: '無垢材家具のお手入れに最適なケアセットです。',
        color: '#2A5E56',
        initialStock: 12,
        remainingStock: 12,
        weight: 22,
        isGrand: false,
        imageData: ''
      },
      {
        id: 'p4',
        rank: '3等',
        name: 'オリジナルコースターセット',
        desc: '日々の食卓に馴染む上質なコースターです。',
        color: '#2E4C7D',
        initialStock: 25,
        remainingStock: 25,
        weight: 30,
        isGrand: false,
        imageData: ''
      },
      {
        id: 'p5',
        rank: '参加賞',
        name: 'ささやかなノベルティ',
        desc: 'ご参加ありがとうございます。スタッフよりお受け取りください。',
        color: '#C7BFB1',
        initialStock: 60,
        remainingStock: 60,
        weight: 35,
        isGrand: false,
        imageData: ''
      }
    ],
    history: []
  };

  let state = loadState();
  let isDrawing = false;
  let audioCtx = null;
  let noiseBuffer = null;
  let grandBuffer = null;
  let normalBuffer = null;
  let soundsPreloaded = false;
  let activeResultSource = null;
  let activeResultAudio = null;
  let confettiTimer = null;
  let sequenceTimers = [];

  // DOM Elements
  const el = {
    eventTitle: document.getElementById('eventTitle'),
    eventSubtitle: document.getElementById('eventSubtitle'),
    stageSpotlight: document.getElementById('stageSpotlight'),
    flashOverlay: document.getElementById('flashOverlay'),
    gachaMachine: document.getElementById('gachaMachine'),
    garaponMachine: document.getElementById('garaponMachine'),
    gachaHandleGroup: document.getElementById('gachaHandleGroup'),
    garaponDrum: document.getElementById('garaponDrum'),
    garaponHandle: document.getElementById('garaponHandle'),
    ejectedCapsuleBottom: document.getElementById('ejectedCapsuleBottom'),
    ejectedBallFill: document.getElementById('ejectedBallFill'),
    spinBtn: document.getElementById('spinBtn'),
    spinBtnLabel: document.getElementById('spinBtnLabel'),
    stockNote: document.getElementById('stockNote'),
    soundToggleBtn: document.getElementById('soundToggleBtn'),
    soundLabel: document.getElementById('soundLabel'),
    staffTriggerBtn: document.getElementById('staffTriggerBtn'),

    revealStage: document.getElementById('revealStage'),
    heroCapsule: document.getElementById('heroCapsule'),
    heroCapsuleBottom: document.getElementById('heroCapsuleBottom'),
    heroBall: document.getElementById('heroBall'),

    resultOverlay: document.getElementById('resultOverlay'),
    resultCard: document.getElementById('resultCard'),
    resultOrb: document.getElementById('resultOrb'),
    resultRank: document.getElementById('resultRank'),
    resultName: document.getElementById('resultName'),
    resultDesc: document.getElementById('resultDesc'),
    resultImageWrap: document.getElementById('resultImageWrap'),
    resultImage: document.getElementById('resultImage'),
    nextDrawBtn: document.getElementById('nextDrawBtn'),

    adminOverlay: document.getElementById('adminOverlay'),
    closeAdminBtn: document.getElementById('closeAdminBtn'),
    doneAdminBtn: document.getElementById('doneAdminBtn'),
    inputEventTitle: document.getElementById('inputEventTitle'),
    inputEventSubtitle: document.getElementById('inputEventSubtitle'),
    motifSegmented: document.getElementById('motifSegmented'),
    modeSegmented: document.getElementById('modeSegmented'),
    modeHelpText: document.getElementById('modeHelpText'),
    inputShowStock: document.getElementById('inputShowStock'),
    inputSoundEnabled: document.getElementById('inputSoundEnabled'),
    prizesSummary: document.getElementById('prizesSummary'),
    prizeList: document.getElementById('prizeList'),
    resetStockBtn: document.getElementById('resetStockBtn'),
    addPrizeBtn: document.getElementById('addPrizeBtn'),
    historySummary: document.getElementById('historySummary'),
    historyBody: document.getElementById('historyBody'),
    exportJsonBtn: document.getElementById('exportJsonBtn'),
    importJsonInput: document.getElementById('importJsonInput'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    saveStatus: document.getElementById('saveStatus'),
    confettiCanvas: document.getElementById('confettiCanvas')
  };

  // ===== 永続化 =====
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_STATE),
        ...parsed,
        prizes: Array.isArray(parsed.prizes) && parsed.prizes.length > 0
          ? parsed.prizes
          : structuredClone(DEFAULT_STATE.prizes),
        history: Array.isArray(parsed.history) ? parsed.history : []
      };
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }

  function saveState(message = '保存しました') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (el.saveStatus) {
        el.saveStatus.textContent = message;
      }
    } catch {
      if (el.saveStatus) {
        el.saveStatus.textContent = '保存容量が上限に達しました（画像を小さくしてください）';
      }
    }
  }

  // ===== 本格シンセ強化 Web Audio API 効果音エンジン =====
  function ensureAudio() {
    if (!state.soundEnabled) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    preloadSoundBuffers(audioCtx);
    return audioCtx;
  }

  function preloadSoundBuffers(ctx) {
    if (soundsPreloaded) return;
    soundsPreloaded = true;
    const loadOne = (url, assign) => {
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('not ok'))))
        .then((buf) => ctx.decodeAudioData(buf))
        .then((decoded) => assign(decoded))
        .catch(() => {});
    };
    loadOne('./sounds/win-grand.mp3', (b) => { grandBuffer = b; });
    loadOne('./sounds/win-fanfare.mp3', (b) => { normalBuffer = b; });
  }

  function stopResultSound() {
    if (activeResultSource) {
      try { activeResultSource.stop(); } catch {}
      activeResultSource = null;
    }
    if (activeResultAudio) {
      try {
        activeResultAudio.pause();
        activeResultAudio.currentTime = 0;
      } catch {}
      activeResultAudio = null;
    }
  }

  function getNoiseBuffer(ctx) {
    if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
    const len = Math.floor(ctx.sampleRate * 1.5);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buffer;
    return buffer;
  }

  function playNoiseBurst(ctx, startTime, duration, filterFreq, q, gainPeak, filterType = 'bandpass') {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, startTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  function playTone(freq, startTime, duration, type = 'sine', gainPeak = 0.14, freqEnd = null) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, startTime + duration);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  // ブラス風ノート（ノコギリ波＋ローパスフィルターエンベロープ）
  function playBrassNote(ctx, freq, startTime, duration, gainPeak = 0.11) {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 1.003, startTime); // わずかなデチューンで厚み

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, startTime);
    filter.frequency.exponentialRampToValueAtTime(2400, startTime + 0.06);
    filter.frequency.exponentialRampToValueAtTime(1100, startTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, startTime + 0.035);
    gain.gain.setValueAtTime(gainPeak * 0.88, startTime + Math.max(0.05, duration - 0.12));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc2.start(startTime);
    osc.stop(startTime + duration + 0.03);
    osc2.stop(startTime + duration + 0.03);
  }

  // 金属の福引の鐘（非整数倍音ベル合成：カラン！）
  function playMetalBell(ctx, startTime, baseFreq = 1180, gainPeak = 0.14) {
    const ratios = [1, 2.0, 2.756, 4.07, 5.404];
    const decays = [0.65, 0.42, 0.34, 0.22, 0.15];
    const gains = [1.0, 0.48, 0.38, 0.22, 0.14];

    ratios.forEach((r, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * r, startTime);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(gainPeak * gains[idx], startTime + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + decays[idx]);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + decays[idx] + 0.02);
    });
  }

  // 1. ガチャ回転＆排出音（プラスチックギア＋カプセル転がり）
  function playGachaSpinSound() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1回転目のカリカリカリ・カチャン
    const clickTimes = [0.06, 0.15, 0.24, 0.33, 0.42, 0.52, 0.72, 0.81, 0.90, 0.99, 1.09, 1.19];
    clickTimes.forEach((offset, i) => {
      const t = now + offset;
      const isLatch = offset === 0.52 || offset === 1.19;
      playNoiseBurst(ctx, t, isLatch ? 0.075 : 0.038, isLatch ? 1350 : 2100 + (i % 3) * 240, 3.2, isLatch ? 0.24 : 0.14);
      playTone(isLatch ? 340 : 620 + (i % 2) * 140, t, 0.04, 'triangle', isLatch ? 0.14 : 0.06, isLatch ? 180 : 420);
    });

    // カプセルがシュートを転がり落ちる「コロコロ・コトン！」
    playNoiseBurst(ctx, now + 1.38, 0.09, 850, 2.2, 0.18);
    playTone(260, now + 1.40, 0.11, 'sine', 0.20, 140);
    playTone(380, now + 1.54, 0.09, 'triangle', 0.14, 210);
    playTone(310, now + 1.65, 0.07, 'sine', 0.10, 190);
  }

  // 2. ガラポン回転＆排出音（木製ドラム＋木玉のカラカラ音）
  function playGaraponSpinSound() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;

    for (let i = 0; i < 16; i++) {
      const t = now + 0.05 + i * 0.092 + (i % 2) * 0.014;
      const woodFreq = 520 + (i % 4) * 120;
      playNoiseBurst(ctx, t, 0.045, woodFreq, 4.5, 0.18);
      playTone(woodFreq * 0.58, t, 0.038, 'triangle', 0.09, woodFreq * 0.35);
    }

    // 玉が受け皿に落ちる「ポトン・コン！」
    playTone(620, now + 1.68, 0.10, 'sine', 0.18, 420);
    playNoiseBurst(ctx, now + 1.68, 0.05, 1100, 3.0, 0.14);
    playTone(540, now + 1.82, 0.08, 'sine', 0.12, 390);
  }

  // 3. 中央ズーム＆タメ音（上位賞はドラムロール＋上昇シマー）
  function playChargeSound(isGrand) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;

    // ズームインのシュッ
    playNoiseBurst(ctx, now, 0.24, 900, 1.4, 0.10);
    playTone(330, now, 0.28, 'sine', 0.10, 660);

    if (isGrand) {
      // クレッシェンド・ドラムロール（約0.85秒）
      const hits = 14;
      for (let i = 0; i < hits; i++) {
        const ratio = i / (hits - 1);
        const t = now + 0.22 + i * 0.058;
        playNoiseBurst(ctx, t, 0.048, 1600 + ratio * 900, 2.0, 0.05 + ratio * 0.18);
        playTone(180 + ratio * 60, t, 0.04, 'triangle', 0.04 + ratio * 0.08);
      }
      // 煌めき上昇アルペジオ
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((f, idx) => {
        playTone(f, now + 0.38 + idx * 0.11, 0.26, 'sine', 0.08);
      });
    } else {
      playTone(440, now + 0.26, 0.28, 'triangle', 0.08, 659.25);
    }
  }

  // 4. パカッと開封＆フラッシュ音
  function playCrackSound(isGrand) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;

    // ポップ音（パカッ！）
    playTone(280, now, 0.11, 'sine', 0.22, 820);
    playNoiseBurst(ctx, now, 0.09, 2400, 1.6, 0.20);

    // キラリーン高音シマー
    const sparkle = isGrand ? [1567.98, 2093.0, 2637.02, 3135.96] : [1318.5, 1760.0, 2093.0];
    sparkle.forEach((f, idx) => {
      playTone(f, now + 0.04 + idx * 0.045, 0.42, 'sine', 0.09);
    });
  }

  // 5. 結果発表ファンファーレ（参加賞のみラッパのファンファーレ、他はすべてレベルアップ）
  function playResultSound(prize) {
    if (!state.soundEnabled) return;
    stopResultSound();
    const ctx = ensureAudio();
    const isGrand = Boolean(prize && prize.isGrand);
    const isParticipation = Boolean(prize && /参加賞/.test(String(prize.rank || '') + String(prize.name || '')));
    const targetBuffer = isParticipation ? (grandBuffer || normalBuffer) : (normalBuffer || grandBuffer);
    const targetUrl = isParticipation ? './sounds/win-grand.mp3' : './sounds/win-fanfare.mp3';

    if (ctx && targetBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = targetBuffer;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(isGrand ? 0.95 : 0.88, ctx.currentTime);
      src.connect(gain);
      gain.connect(ctx.destination);
      src.onended = () => {
        if (activeResultSource === src) activeResultSource = null;
      };
      activeResultSource = src;
      src.start(ctx.currentTime);
      return;
    }

    // file:// 等でAudioBuffer未読込のときはHTMLAudioElementを試行し、失敗時のみシンセへフォールバック
    try {
      const audio = new Audio(targetUrl);
      audio.volume = isGrand ? 0.95 : 0.88;
      activeResultAudio = audio;
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => playSynthResultFallback(isGrand));
      }
      return;
    } catch {
      playSynthResultFallback(isGrand);
    }
  }

  function playSynthResultFallback(isGrand) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (isGrand) {
      playMetalBell(ctx, now + 0.02, 1180, 0.15);
      playMetalBell(ctx, now + 0.22, 1240, 0.14);
      playMetalBell(ctx, now + 0.42, 1318, 0.16);

      playBrassNote(ctx, 392.0, now + 0.08, 0.15, 0.10);
      playBrassNote(ctx, 523.25, now + 0.23, 0.15, 0.11);
      playBrassNote(ctx, 659.25, now + 0.38, 0.16, 0.12);
      [261.63, 523.25, 659.25, 783.99, 1046.5].forEach((f) => {
        playBrassNote(ctx, f, now + 0.54, 1.05, 0.085);
      });
      playNoiseBurst(ctx, now + 0.54, 1.05, 6200, 0.7, 0.13, 'highpass');
    } else {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        const t = now + idx * 0.09;
        playTone(f, t, 0.48, 'triangle', 0.14);
        playTone(f * 2, t, 0.24, 'sine', 0.05);
      });
    }
  }

  // ===== 豪華3D風 紙吹雪＆リボン＆星パーティクル（Canvas） =====
  function launchConfetti(isGrand) {
    const canvas = el.confettiCanvas;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = isGrand
      ? ['#D4A137', '#F6DF96', '#B82132', '#FFFDF8', '#E5B95C', '#C93848']
      : ['#D4A137', '#F2DC9B', '#FFFDF8', '#B82132'];

    const makeWave = (count, originXRatio, originYRatio, power) =>
      Array.from({ length: count }, () => {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.45;
        const speed = (6 + Math.random() * 11) * power;
        const kindRand = Math.random();
        const kind = kindRand < 0.22 ? 'ribbon' : kindRand < 0.36 ? 'star' : 'rect';
        return {
          kind,
          x: window.innerWidth * originXRatio + (Math.random() - 0.5) * 80,
          y: window.innerHeight * originYRatio,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2.5,
          w: kind === 'ribbon' ? 5 : 8 + Math.random() * 6,
          h: kind === 'ribbon' ? 18 + Math.random() * 10 : 5 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.22,
          tilt: Math.random() * Math.PI,
          vtilt: 0.12 + Math.random() * 0.14,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 1
        };
      });

    const particles = isGrand
      ? [
          ...makeWave(110, 0.5, 0.52, 1.18),
          ...makeWave(35, 0.22, 0.62, 1.0),
          ...makeWave(35, 0.78, 0.62, 1.0)
        ]
      : makeWave(64, 0.5, 0.5, 0.92);

    if (confettiTimer) cancelAnimationFrame(confettiTimer);
    let frames = 0;

    function drawStar(c, r) {
      c.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.fill();
    }

    function tick() {
      frames++;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx + Math.sin(frames * 0.05 + p.tilt) * 0.7;
        p.y += p.vy;
        p.vy += 0.22;
        p.vx *= 0.985;
        p.rot += p.vrot;
        p.tilt += p.vtilt;
        if (frames > (isGrand ? 115 : 85)) p.alpha -= 0.016;
        if (p.alpha > 0 && p.y < window.innerHeight + 40) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, Math.cos(p.tilt));
          ctx.fillStyle = p.color;
          if (p.kind === 'star') {
            drawStar(ctx, p.w * 0.62);
          } else {
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          }
          ctx.restore();
        }
      }
      if (alive) {
        confettiTimer = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    }
    tick();
  }

  function triggerFlash(isGrand) {
    el.flashOverlay.classList.remove('is-flash', 'is-flash-grand');
    void el.flashOverlay.offsetWidth;
    el.flashOverlay.classList.add(isGrand ? 'is-flash-grand' : 'is-flash');
  }

  function clearSequenceTimers() {
    sequenceTimers.forEach((id) => clearTimeout(id));
    sequenceTimers = [];
  }

  function schedule(fn, ms) {
    const id = setTimeout(fn, ms);
    sequenceTimers.push(id);
  }

  // ===== 抽選ロジック =====
  function getTotalRemaining() {
    return state.prizes.reduce((sum, p) => sum + Math.max(0, Number(p.remainingStock) || 0), 0);
  }

  function getTotalWeight() {
    return state.prizes.reduce((sum, p) => sum + Math.max(0, Number(p.weight) || 0), 0);
  }

  function drawPrize() {
    if (state.mode === 'stock') {
      const available = state.prizes.filter((p) => (Number(p.remainingStock) || 0) > 0);
      const total = available.reduce((s, p) => s + Number(p.remainingStock), 0);
      if (total <= 0) return null;
      let r = Math.random() * total;
      for (const p of available) {
        r -= Number(p.remainingStock);
        if (r < 0) {
          p.remainingStock = Math.max(0, Number(p.remainingStock) - 1);
          return p;
        }
      }
      const last = available[available.length - 1];
      last.remainingStock = Math.max(0, Number(last.remainingStock) - 1);
      return last;
    } else {
      const valid = state.prizes.filter((p) => (Number(p.weight) || 0) > 0);
      const total = valid.reduce((s, p) => s + Number(p.weight), 0);
      if (total <= 0) return null;
      let r = Math.random() * total;
      for (const p of valid) {
        r -= Number(p.weight);
        if (r < 0) return p;
      }
      return valid[valid.length - 1];
    }
  }

  // ===== メイン画面描画 =====
  function renderStage() {
    el.eventTitle.textContent = state.eventTitle || 'THE GRACE 店頭抽選会';
    el.eventSubtitle.textContent = state.eventSubtitle || '';

    const isGacha = state.motif === 'gacha';
    el.gachaMachine.classList.toggle('is-hidden', !isGacha);
    el.garaponMachine.classList.toggle('is-hidden', isGacha);

    el.soundToggleBtn.classList.toggle('is-muted', !state.soundEnabled);
    el.soundLabel.textContent = state.soundEnabled ? '音 ON' : '音 OFF';

    const totalRemaining = getTotalRemaining();
    const totalWeight = getTotalWeight();
    const canDraw = state.mode === 'stock' ? totalRemaining > 0 : totalWeight > 0;

    el.spinBtn.disabled = isDrawing || !canDraw;
    if (!canDraw) {
      el.spinBtnLabel.textContent = state.mode === 'stock' ? '本日の抽選は終了しました' : '景品を設定してください';
    } else {
      el.spinBtnLabel.textContent = isGacha ? 'ガチャを回す' : 'ガラポンを回す';
    }

    if (state.mode === 'stock' && state.showStock) {
      el.stockNote.textContent = `残り ${totalRemaining} 本`;
    } else {
      el.stockNote.textContent = '';
    }
  }

  // ===== 4段階の豪華抽選シーケンス =====
  function startDraw() {
    if (isDrawing) return;
    const prize = drawPrize();
    if (!prize) {
      renderStage();
      return;
    }

    clearSequenceTimers();
    isDrawing = true;
    el.spinBtn.disabled = true;

    // 履歴記録
    const nowStr = new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    state.history.unshift({
      time: nowStr,
      rank: prize.rank,
      name: prize.name,
      mode: state.mode === 'stock' ? '在庫型' : '確率型'
    });
    if (state.history.length > 200) state.history.length = 200;
    saveState();

    const isGacha = state.motif === 'gacha';
    const isGrand = Boolean(prize.isGrand);
    const prizeColor = prize.color || '#D4A137';
    const activeMachine = isGacha ? el.gachaMachine : el.garaponMachine;

    // リセット
    activeMachine.classList.remove('is-spinning', 'is-ejecting');
    el.revealStage.classList.remove('is-active', 'is-grand', 'phase-zoom', 'phase-charge', 'phase-crack');
    void activeMachine.offsetWidth;

    // フェーズ1：暗転スポットライト ＋ 筐体回転
    el.stageSpotlight.classList.add('is-active');
    if (isGacha) {
      el.ejectedCapsuleBottom.setAttribute('fill', prizeColor);
      el.heroCapsule.classList.remove('is-hidden');
      el.heroBall.classList.add('is-hidden');
      el.heroCapsuleBottom.style.background = prizeColor;
      activeMachine.classList.add('is-spinning');
      playGachaSpinSound();
    } else {
      el.ejectedBallFill.setAttribute('fill', prizeColor);
      el.heroCapsule.classList.add('is-hidden');
      el.heroBall.classList.remove('is-hidden');
      el.heroBall.style.background = prizeColor;
      activeMachine.classList.add('is-spinning');
      playGaraponSpinSound();
    }

    const ejectAt = isGacha ? 1320 : 1580;
    const zoomAt = ejectAt + 480;
    const chargeAt = zoomAt + 460;
    const crackAt = chargeAt + (isGrand ? 880 : 420);
    const resultAt = crackAt + 420;

    // 排出
    schedule(() => {
      activeMachine.classList.add('is-ejecting');
    }, ejectAt);

    // フェーズ2：中央へ大ズーム
    schedule(() => {
      el.revealStage.classList.add('is-active', 'phase-zoom');
      if (isGrand) el.revealStage.classList.add('is-grand');
      playChargeSound(isGrand);
    }, zoomAt);

    // 期待感の震え＆オーラチャージ
    schedule(() => {
      el.revealStage.classList.remove('phase-zoom');
      el.revealStage.classList.add('phase-charge');
    }, chargeAt);

    // フェーズ3：パカッと開封 ＋ 閃光フラッシュ ＋ 紙吹雪爆発
    schedule(() => {
      el.revealStage.classList.remove('phase-charge');
      el.revealStage.classList.add('phase-crack');
      playCrackSound(isGrand);
      triggerFlash(isGrand);
      launchConfetti(isGrand);
    }, crackAt);

    // フェーズ4：結果カード堂々発表
    schedule(() => {
      el.revealStage.classList.remove('is-active', 'is-grand', 'phase-zoom', 'phase-charge', 'phase-crack');
      showResult(prize);
    }, resultAt);
  }

  function showResult(prize) {
    const isGrand = Boolean(prize.isGrand);
    el.resultOverlay.classList.toggle('is-grand', isGrand);
    el.resultCard.classList.toggle('is-grand', isGrand);
    el.resultOrb.style.background = prize.color || '#D4A137';
    el.resultRank.textContent = prize.rank || '当選';
    el.resultName.textContent = prize.name || '';
    el.resultDesc.textContent = prize.desc || '';
    el.resultDesc.classList.toggle('is-hidden', !prize.desc);

    if (prize.imageData) {
      el.resultImage.src = prize.imageData;
      el.resultImageWrap.classList.remove('is-hidden');
    } else {
      el.resultImage.src = '';
      el.resultImageWrap.classList.add('is-hidden');
    }

    el.resultOverlay.classList.add('is-open');
    el.resultOverlay.setAttribute('aria-hidden', 'false');

    playResultSound(prize);
    renderStage();
  }

  function closeResult() {
    clearSequenceTimers();
    stopResultSound();
    el.resultOverlay.classList.remove('is-open', 'is-grand');
    el.resultOverlay.setAttribute('aria-hidden', 'true');
    el.stageSpotlight.classList.remove('is-active');
    el.revealStage.classList.remove('is-active', 'is-grand', 'phase-zoom', 'phase-charge', 'phase-crack');
    el.gachaMachine.classList.remove('is-spinning', 'is-ejecting');
    el.garaponMachine.classList.remove('is-spinning', 'is-ejecting');
    isDrawing = false;
    renderStage();
  }

  // ===== スタッフ設定モーダル =====
  function openAdmin() {
    if (isDrawing) return;
    renderAdminBasic();
    renderAdminPrizes();
    renderAdminHistory();
    el.adminOverlay.classList.add('is-open');
    el.adminOverlay.setAttribute('aria-hidden', 'false');
  }

  function closeAdmin() {
    el.adminOverlay.classList.remove('is-open');
    el.adminOverlay.setAttribute('aria-hidden', 'true');
    renderStage();
  }

  function renderAdminBasic() {
    el.inputEventTitle.value = state.eventTitle;
    el.inputEventSubtitle.value = state.eventSubtitle;
    el.inputShowStock.checked = Boolean(state.showStock);
    el.inputSoundEnabled.checked = Boolean(state.soundEnabled);

    el.motifSegmented.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.value === state.motif);
    });
    el.modeSegmented.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.value === state.mode);
    });

    el.modeHelpText.textContent = state.mode === 'stock'
      ? '設定した本数から箱引きのように抽選し、出た分だけ残数が減ります（0本で排出終了）。'
      : '設定した比率（%）で毎回独立して抽選します。在庫は減りません。';
  }

  function renderAdminPrizes() {
    const totalRem = getTotalRemaining();
    const totalInit = state.prizes.reduce((s, p) => s + (Number(p.initialStock) || 0), 0);
    const totalW = getTotalWeight();

    if (state.mode === 'stock') {
      el.prizesSummary.textContent = `現在の方式：A. 本数消化型 ／ 残り ${totalRem} 本（初期合計 ${totalInit} 本）`;
      el.resetStockBtn.classList.remove('is-hidden');
    } else {
      el.prizesSummary.textContent = `現在の方式：B. 確率固定型 ／ 比率合計 ${totalW}（自動で100%換算）`;
      el.resetStockBtn.classList.add('is-hidden');
    }

    el.prizeList.innerHTML = '';
    state.prizes.forEach((prize, index) => {
      const pct = totalW > 0 ? ((Number(prize.weight) || 0) / totalW * 100).toFixed(1) : '0.0';
      const card = document.createElement('div');
      card.className = 'prize-row';

      const stockOrProbHtml = state.mode === 'stock'
        ? `
          <div class="prize-field">
            <label>初期本数</label>
            <input type="number" min="0" max="9999" value="${prize.initialStock}" data-field="initialStock">
          </div>
          <div class="prize-field">
            <label>残り本数</label>
            <input type="number" min="0" max="9999" value="${prize.remainingStock}" data-field="remainingStock">
          </div>
        `
        : `
          <div class="prize-field">
            <label>確率/比率</label>
            <input type="number" min="0" max="1000" step="0.5" value="${prize.weight}" data-field="weight">
          </div>
          <div class="prize-field">
            <label>実確率</label>
            <input type="text" value="${pct}%" disabled>
          </div>
        `;

      card.innerHTML = `
        <div class="prize-row-top">
          <div class="prize-field">
            <label>玉色</label>
            <input type="color" value="${prize.color || '#D4A137'}" data-field="color">
          </div>
          <div class="prize-field">
            <label>等級</label>
            <input type="text" value="${escapeHtml(prize.rank)}" data-field="rank" placeholder="例：1等">
          </div>
          <div class="prize-field">
            <label>景品名</label>
            <input type="text" value="${escapeHtml(prize.name)}" data-field="name" placeholder="景品名を入力">
          </div>
          ${stockOrProbHtml}
        </div>
        <div class="prize-row-bottom">
          <input type="text" class="prize-desc-input" value="${escapeHtml(prize.desc || '')}" data-field="desc" placeholder="補足説明（任意）">
          <div class="prize-inline-controls">
            <label class="mini-check">
              <input type="checkbox" ${prize.isGrand ? 'checked' : ''} data-field="isGrand">
              <span>上位賞演出（鐘＋紙吹雪）</span>
            </label>
            ${prize.imageData
              ? `<span class="img-thumb-chip"><img src="${prize.imageData}" alt=""><button type="button" class="btn-ghost btn-xs" data-action="removeImg">画像削除</button></span>`
              : `<label class="btn-secondary btn-xs">画像追加<input type="file" accept="image/*" hidden data-action="uploadImg"></label>`
            }
            <button type="button" class="btn-danger-outline btn-xs" data-action="deletePrize" ${state.prizes.length <= 1 ? 'disabled' : ''}>削除</button>
          </div>
        </div>
      `;

      card.querySelectorAll('[data-field]').forEach((input) => {
        const field = input.dataset.field;
        const handler = () => {
          if (field === 'isGrand') {
            prize[field] = input.checked;
          } else if (field === 'initialStock' || field === 'remainingStock' || field === 'weight') {
            const val = Math.max(0, Number(input.value) || 0);
            prize[field] = val;
          } else {
            prize[field] = input.value;
          }
          saveState('自動保存しました');
          updatePrizeSummaryOnly();
        };
        input.addEventListener(input.type === 'checkbox' || input.type === 'color' ? 'change' : 'input', handler);
      });

      const uploadInput = card.querySelector('[data-action="uploadImg"]');
      if (uploadInput) {
        uploadInput.addEventListener('change', (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          compressImageFile(file, 480).then((dataUrl) => {
            prize.imageData = dataUrl;
            saveState('画像を保存しました');
            renderAdminPrizes();
          });
        });
      }

      const removeImgBtn = card.querySelector('[data-action="removeImg"]');
      if (removeImgBtn) {
        removeImgBtn.addEventListener('click', () => {
          prize.imageData = '';
          saveState('画像を削除しました');
          renderAdminPrizes();
        });
      }

      const delBtn = card.querySelector('[data-action="deletePrize"]');
      if (delBtn) {
        delBtn.addEventListener('click', () => {
          if (state.prizes.length <= 1) return;
          state.prizes.splice(index, 1);
          saveState('景品を削除しました');
          renderAdminPrizes();
        });
      }

      el.prizeList.appendChild(card);
    });
  }

  function updatePrizeSummaryOnly() {
    const totalRem = getTotalRemaining();
    const totalInit = state.prizes.reduce((s, p) => s + (Number(p.initialStock) || 0), 0);
    const totalW = getTotalWeight();
    if (state.mode === 'stock') {
      el.prizesSummary.textContent = `現在の方式：A. 本数消化型 ／ 残り ${totalRem} 本（初期合計 ${totalInit} 本）`;
    } else {
      el.prizesSummary.textContent = `現在の方式：B. 確率固定型 ／ 比率合計 ${totalW}（自動で100%換算）`;
      const rows = el.prizeList.querySelectorAll('.prize-row');
      rows.forEach((row, idx) => {
        const disabledInput = row.querySelector('input[disabled]');
        if (disabledInput && state.prizes[idx]) {
          const pct = totalW > 0 ? ((Number(state.prizes[idx].weight) || 0) / totalW * 100).toFixed(1) : '0.0';
          disabledInput.value = `${pct}%`;
        }
      });
    }
  }

  function renderAdminHistory() {
    el.historySummary.textContent = `抽選履歴：${state.history.length} 件`;
    if (state.history.length === 0) {
      el.historyBody.innerHTML = '<tr><td colspan="4" class="history-empty">まだ抽選履歴はありません</td></tr>';
      return;
    }
    el.historyBody.innerHTML = state.history
      .map((item) => `
        <tr>
          <td>${escapeHtml(item.time)}</td>
          <td><strong>${escapeHtml(item.rank)}</strong></td>
          <td>${escapeHtml(item.name)}</td>
          <td>${escapeHtml(item.mode)}</td>
        </tr>
      `)
      .join('');
  }

  function compressImageFile(file, maxSize) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ===== スタッフ設定トリガー（1.2秒長押し または 素早い3連タップ） =====
  function setupStaffTrigger() {
    let holdTimer = null;
    let tapCount = 0;
    let tapResetTimer = null;

    const startHold = (e) => {
      e.preventDefault();
      el.staffTriggerBtn.classList.add('is-holding');
      holdTimer = setTimeout(() => {
        el.staffTriggerBtn.classList.remove('is-holding');
        openAdmin();
      }, 1150);
    };

    const cancelHold = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      el.staffTriggerBtn.classList.remove('is-holding');
    };

    el.staffTriggerBtn.addEventListener('pointerdown', startHold);
    el.staffTriggerBtn.addEventListener('pointerup', () => {
      cancelHold();
      tapCount++;
      clearTimeout(tapResetTimer);
      if (tapCount >= 3) {
        tapCount = 0;
        openAdmin();
      } else {
        tapResetTimer = setTimeout(() => { tapCount = 0; }, 650);
      }
    });
    el.staffTriggerBtn.addEventListener('pointerleave', cancelHold);
    el.staffTriggerBtn.addEventListener('pointercancel', cancelHold);
  }

  // ===== イベント紐付け =====
  function bindEvents() {
    el.spinBtn.addEventListener('click', startDraw);
    el.gachaHandleGroup.addEventListener('click', startDraw);
    el.garaponDrum.addEventListener('click', startDraw);
    el.garaponHandle.addEventListener('click', startDraw);
    el.nextDrawBtn.addEventListener('click', closeResult);

    el.soundToggleBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      saveState();
      renderStage();
      if (state.soundEnabled) {
        const ctx = ensureAudio();
        if (ctx) playTone(659.25, ctx.currentTime, 0.14, 'triangle', 0.11);
      }
    });

    setupStaffTrigger();

    el.closeAdminBtn.addEventListener('click', closeAdmin);
    el.doneAdminBtn.addEventListener('click', closeAdmin);

    document.querySelectorAll('.admin-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        document.querySelectorAll('.admin-tab').forEach((t) => {
          const active = t.dataset.tab === target;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        document.querySelectorAll('.tab-pane').forEach((p) => {
          p.classList.toggle('is-active', p.dataset.pane === target);
        });
        if (target === 'prizes') renderAdminPrizes();
        if (target === 'history') renderAdminHistory();
      });
    });

    el.inputEventTitle.addEventListener('input', () => {
      state.eventTitle = el.inputEventTitle.value;
      saveState();
      renderStage();
    });
    el.inputEventSubtitle.addEventListener('input', () => {
      state.eventSubtitle = el.inputEventSubtitle.value;
      saveState();
      renderStage();
    });
    el.inputShowStock.addEventListener('change', () => {
      state.showStock = el.inputShowStock.checked;
      saveState();
      renderStage();
    });
    el.inputSoundEnabled.addEventListener('change', () => {
      state.soundEnabled = el.inputSoundEnabled.checked;
      saveState();
      renderStage();
    });

    el.motifSegmented.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.motif = btn.dataset.value;
        saveState();
        renderAdminBasic();
        renderStage();
      });
    });

    el.modeSegmented.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.value;
        saveState();
        renderAdminBasic();
        renderAdminPrizes();
        renderStage();
      });
    });

    el.addPrizeBtn.addEventListener('click', () => {
      state.prizes.push({
        id: 'p_' + Date.now(),
        rank: `${state.prizes.length + 1}等`,
        name: '新しい景品',
        desc: '',
        color: '#2E4C7D',
        initialStock: 10,
        remainingStock: 10,
        weight: 10,
        isGrand: false,
        imageData: ''
      });
      saveState('景品を追加しました');
      renderAdminPrizes();
    });

    el.resetStockBtn.addEventListener('click', () => {
      if (!confirm('すべての景品の「残り本数」を「初期本数」に戻しますか？')) return;
      state.prizes.forEach((p) => {
        p.remainingStock = Number(p.initialStock) || 0;
      });
      saveState('在庫を初期本数に戻しました');
      renderAdminPrizes();
      renderStage();
    });

    el.clearHistoryBtn.addEventListener('click', () => {
      if (!confirm('抽選履歴をすべて消去しますか？')) return;
      state.history = [];
      saveState('履歴をクリアしました');
      renderAdminHistory();
    });

    el.exportJsonBtn.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `the-grace-lottery-config-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    el.importJsonInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!Array.isArray(parsed.prizes) || parsed.prizes.length === 0) {
            alert('景品データが見つかりませんでした。');
            return;
          }
          state = { ...structuredClone(DEFAULT_STATE), ...parsed };
          saveState('設定を読み込みました');
          renderAdminBasic();
          renderAdminPrizes();
          renderAdminHistory();
          renderStage();
        } catch {
          alert('JSONファイルの形式が正しくありません。');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (el.adminOverlay.classList.contains('is-open')) closeAdmin();
      }
    });
  }

  // ===== Service Worker 登録 =====
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  bindEvents();
  renderStage();
})();
