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
  let confettiTimer = null;

  // DOM Elements
  const el = {
    eventTitle: document.getElementById('eventTitle'),
    eventSubtitle: document.getElementById('eventSubtitle'),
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

  // ===== Web Audio API 効果音 =====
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
    return audioCtx;
  }

  function playTone(freq, startTime, duration, type = 'sine', gainPeak = 0.14) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  function playGachaSpinSound() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    // カチカチ回転音
    for (let i = 0; i < 8; i++) {
      const t = now + i * 0.13;
      playTone(420 + (i % 2) * 90, t, 0.055, 'triangle', 0.11);
    }
    // カプセル排出音（コトン）
    playTone(210, now + 1.18, 0.14, 'sine', 0.18);
    playTone(320, now + 1.28, 0.12, 'triangle', 0.12);
  }

  function playGaraponSpinSound() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    // カラカラ木製ドラム回転音
    for (let i = 0; i < 12; i++) {
      const t = now + i * 0.11;
      playTone(260 + (i % 3) * 55, t, 0.045, 'square', 0.045);
      playTone(170, t + 0.02, 0.04, 'triangle', 0.08);
    }
    // 玉が受け皿に落ちる音（ポトン）
    playTone(540, now + 1.48, 0.12, 'sine', 0.16);
    playTone(410, now + 1.56, 0.14, 'sine', 0.12);
  }

  function playResultSound(isGrand) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (isGrand) {
      // 上位賞：鐘（カランカラン）＋ 華やかな和音ファンファーレ
      const bellTimes = [0, 0.18, 0.36];
      bellTimes.forEach((offset) => {
        playTone(1318.5, now + offset, 0.42, 'sine', 0.14); // E6
        playTone(1975.5, now + offset, 0.32, 'triangle', 0.07); // B6
      });
      const chord = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
      chord.forEach((f, idx) => {
        playTone(f, now + 0.42 + idx * 0.06, 0.7, 'triangle', 0.12);
      });
    } else {
      // 通常賞：上品なチャイム
      playTone(523.25, now, 0.25, 'sine', 0.13);
      playTone(659.25, now + 0.11, 0.28, 'sine', 0.13);
      playTone(783.99, now + 0.22, 0.45, 'sine', 0.14);
    }
  }

  // ===== 紙吹雪演出（Canvas） =====
  function launchConfetti(isGrand) {
    const canvas = el.confettiCanvas;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = isGrand
      ? ['#D4A137', '#F2DC9B', '#B82132', '#FAF7F2', '#E5B95C']
      : ['#D4A137', '#F2DC9B', '#FAF7F2'];

    const count = isGrand ? 95 : 36;
    const particles = Array.from({ length: count }, () => ({
      x: window.innerWidth * (0.2 + Math.random() * 0.6),
      y: window.innerHeight * 0.38,
      vx: (Math.random() - 0.5) * (isGrand ? 13 : 8),
      vy: -Math.random() * (isGrand ? 13 : 8) - 4,
      size: 6 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.22,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1
    }));

    if (confettiTimer) cancelAnimationFrame(confettiTimer);
    let frames = 0;

    function tick() {
      frames++;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.26;
        p.vx *= 0.99;
        p.rot += p.vrot;
        if (frames > 75) p.alpha -= 0.02;
        if (p.alpha > 0 && p.y < window.innerHeight + 30) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.62);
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

    // 音トグル表示
    el.soundToggleBtn.classList.toggle('is-muted', !state.soundEnabled);
    el.soundLabel.textContent = state.soundEnabled ? '音 ON' : '音 OFF';

    // 残数・ボタン状態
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

  // ===== 抽選シーケンス =====
  function startDraw() {
    if (isDrawing) return;
    const prize = drawPrize();
    if (!prize) {
      renderStage();
      return;
    }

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

    const activeMachine = state.motif === 'gacha' ? el.gachaMachine : el.garaponMachine;
    activeMachine.classList.remove('is-spinning', 'is-ejecting');
    void activeMachine.offsetWidth; // reflow

    if (state.motif === 'gacha') {
      el.ejectedCapsuleBottom.setAttribute('fill', prize.color || '#D4A137');
      activeMachine.classList.add('is-spinning');
      playGachaSpinSound();

      setTimeout(() => {
        activeMachine.classList.add('is-ejecting');
      }, 1050);

      setTimeout(() => {
        showResult(prize);
      }, 1780);
    } else {
      el.ejectedBallFill.setAttribute('fill', prize.color || '#D4A137');
      activeMachine.classList.add('is-spinning');
      playGaraponSpinSound();

      setTimeout(() => {
        activeMachine.classList.add('is-ejecting');
      }, 1350);

      setTimeout(() => {
        showResult(prize);
      }, 2100);
    }
  }

  function showResult(prize) {
    el.resultCard.classList.toggle('is-grand', Boolean(prize.isGrand));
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

    playResultSound(Boolean(prize.isGrand));
    launchConfetti(Boolean(prize.isGrand));
    renderStage();
  }

  function closeResult() {
    el.resultOverlay.classList.remove('is-open');
    el.resultOverlay.setAttribute('aria-hidden', 'true');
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

      // 入力イベント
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

      // 画像アップロード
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

      // 画像削除
      const removeImgBtn = card.querySelector('[data-action="removeImg"]');
      if (removeImgBtn) {
        removeImgBtn.addEventListener('click', () => {
          prize.imageData = '';
          saveState('画像を削除しました');
          renderAdminPrizes();
        });
      }

      // 景品削除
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
      // 実確率表示も即時更新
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
      if (state.soundEnabled) playTone(659.25, ensureAudio().currentTime, 0.12, 'sine', 0.1);
    });

    setupStaffTrigger();

    el.closeAdminBtn.addEventListener('click', closeAdmin);
    el.doneAdminBtn.addEventListener('click', closeAdmin);

    // タブ切替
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

    // 基本設定入力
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

    // 景品操作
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

    // 履歴・JSON入出力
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

    // Escキーでモーダルを閉じる（PC確認時用）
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

  // 初期化
  bindEvents();
  renderStage();
})();
