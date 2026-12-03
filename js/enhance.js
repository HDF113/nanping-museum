/* ============================================================
   enhance.js — 增强功能整合与桥接
   ============================================================ */

'use strict';

(function () {
  let artifacts = [];
  let cutouts = [];
  let featuredIds = [];
  let featuredIdx = 0;
  let featTimer = null;

  // 等待主应用数据就绪
  function waitForData(cb, tries = 0) {
    // STATE 是 app.js 中用 const 声明的全局绑定，不会挂到 window，需用 typeof 检测
    if (typeof STATE !== 'undefined' && STATE.allArtifacts && STATE.allArtifacts.length) {
      cb(STATE.allArtifacts);
    } else if (tries < 100) {
      setTimeout(() => waitForData(cb, tries + 1), 100);
    }
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ---------- 初始化 ----------
  window.addEventListener('DOMContentLoaded', () => {
    waitForData(async (data) => {
      artifacts = data;
      // 加载抠图数据
      try {
        if (window.__CUTOUTS_DATA__) {
          cutouts = window.__CUTOUTS_DATA__.items || [];
        } else {
          const res = await fetch('data/cutouts.json');
          const cj = await res.json();
          cutouts = cj.items || [];
        }
      } catch (e) { console.warn('抠图数据加载失败', e); }
      window.__cutouts = cutouts;

      // 构建 AI 知识库
      AIQA.build(artifacts);
      // 构建知识图谱数据
      KG.buildGraph(artifacts);
      // 初始化社交模块
      Social.init(artifacts);
      // 初始化游戏
      if (window.Game) Game.init(artifacts, cutouts);
      // 语音控制
      Voice.bindControls();
      // 精选文物
      setupFeatured();
      // Hero 圆形文物轮播
      setupOrbCarousel(cutouts);
      // 绑定所有事件
      bindEnhanceEvents();
      // 桥接详情页互动状态
      bridgeDetail();
      console.log('[enhance] 所有增强模块已就绪，文物数:', artifacts.length, '抠图:', cutouts.length);
    });
  });

  // ---------- Hero 圆形文物轮播 ----------
  let orbList = [], orbIdx = 0, orbTimer = null;
  function setupOrbCarousel(cutouts) {
    // 只展示已去背景的抠图，按文物去重
    const seen = new Set();
    orbList = cutouts.filter(c => !seen.has(c.id) && seen.add(c.id) !== undefined);
    if (!orbList.length) return;
    const img = document.getElementById('orbImg');
    const core = document.querySelector('.orb-core');
    const caption = document.getElementById('orbCaption');
    core?.classList.add('has-img');
    renderOrb();
    // 圆点
    const dots = document.getElementById('orbDots');
    if (dots) {
      dots.innerHTML = orbList.map((_, i) => `<button class="${i === 0 ? 'active' : ''}" data-i="${i}"></button>`).join('');
      dots.querySelectorAll('button').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation(); stopOrb(); orbIdx = +b.dataset.i; renderOrb();
      }));
    }
    // 点击圆圈进入详情
    const orbEl = document.getElementById('heroOrb');
    if (orbEl && !orbEl.dataset.bound) {
      orbEl.dataset.bound = '1';
      orbEl.addEventListener('click', (e) => {
        if (e.target.closest('.orb-dots')) return;
        const item = orbList[orbIdx];
        const a = artifacts.find(x => x.id === item.id);
        if (a && window.openArtifactById) openArtifactById(a.id);
      });
    }
    startOrb();
  }

  function renderOrb() {
    if (!orbList.length) return;
    const item = orbList[orbIdx];
    const img = document.getElementById('orbImg');
    const caption = document.getElementById('orbCaption');
    if (img) {
      img.classList.remove('show');
      setTimeout(() => {
        img.src = item.cutout;
        img.classList.add('is-cutout');
        img.alt = item.name;
        void img.offsetWidth;
        img.classList.add('show');
      }, 180);
    }
    if (caption) { caption.style.opacity = '0'; setTimeout(() => { caption.textContent = item.name; caption.style.opacity = '1'; }, 200); }
    document.querySelectorAll('.orb-dots button').forEach((b, i) => b.classList.toggle('active', i === orbIdx));
  }
  function moveOrb(dir) { orbIdx = (orbIdx + dir + orbList.length) % orbList.length; renderOrb(); }
  function startOrb() { orbTimer = setInterval(() => moveOrb(1), 2600); }
  function stopOrb() { if (orbTimer) { clearInterval(orbTimer); orbTimer = null; } }

  // ---------- 精选文物轮播 ----------
  function setupFeatured() {
    // 选国宝级且有图的文物
    const treasures = artifacts.filter(a => /国宝|一级/.test(a.meta?.级别 || '') && a.images.length);
    const pool = (treasures.length >= 6 ? treasures : artifacts.filter(a => a.images.length)).slice(0, 8);
    featuredIds = pool.map(a => a.id);
    if (!featuredIds.length) return;
    featuredIdx = 0;
    renderFeatured();
    const bindOnce = (id, fn) => {
      const el = document.getElementById(id);
      if (el && !el.dataset.bound) { el.dataset.bound = '1'; el.addEventListener('click', fn); }
    };
    bindOnce('featPrev', () => { stopFeatAuto(); moveFeatured(-1); });
    bindOnce('featNext', () => { stopFeatAuto(); moveFeatured(1); });
    bindOnce('featuredGo', () => {
      const a = artifacts.find(x => x.id === featuredIds[featuredIdx]);
      if (a && window.openArtifactById) openArtifactById(a.id);
    });
    startFeatAuto();
  }

  function renderFeatured() {
    const a = artifacts.find(x => x.id === featuredIds[featuredIdx]);
    if (!a) return;
    const img = document.getElementById('featuredImg');
    const cut = cutouts.find(c => c.id === a.id);
    if (img) {
      img.src = cut?.cutout || a.images[0]?.display || '';
      img.classList.toggle('is-cutout', !!cut?.cutout);
      img.alt = a.name; img.style.animation = 'none'; void img.offsetWidth; img.style.animation = '';
    }
    const era = document.getElementById('featuredEra');
    if (era) era.textContent = a.era && a.era !== '未知年代' ? a.era : (a.meta['级别'] || '珍贵文物');
    const name = document.getElementById('featuredName');
    if (name) name.textContent = a.name;
    const desc = document.getElementById('featuredDesc');
    if (desc) desc.textContent = a.intro || a.detail || '';
    // 圆点
    const dots = document.getElementById('featuredDots');
    if (dots) {
      dots.innerHTML = featuredIds.map((_, i) => `<button class="${i === featuredIdx ? 'active' : ''}" data-i="${i}"></button>`).join('');
      dots.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        stopFeatAuto(); featuredIdx = +b.dataset.i; renderFeatured();
      }));
    }
  }

  function moveFeatured(dir) {
    featuredIdx = (featuredIdx + dir + featuredIds.length) % featuredIds.length;
    renderFeatured();
  }
  function startFeatAuto() { featTimer = setInterval(() => moveFeatured(1), 5000); }
  function stopFeatAuto() { if (featTimer) { clearInterval(featTimer); featTimer = null; } }

  // ---------- 视图切换 ----------
  const VIEW_MAP = { ai: 'aiView', graph: 'graphView', forum: 'forumView', favorites: 'favoritesView', game: 'gameView' };
  function openView(name) {
    // 关闭所有 view
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const targetId = VIEW_MAP[name];
    const target = targetId && document.getElementById(targetId);
    if (target) {
      target.classList.add('active');
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.nav === name));
      if (name === 'graph') { KG.start(); }
      else { KG.stop(); }
      if (name === 'forum') Social.renderForum();
      if (name === 'favorites') Social.renderFavorites();
      if (name === 'game' && window.Game) Game.goHome();
      if (name === 'ai') { setTimeout(() => document.getElementById('aiInput')?.focus(), 300); }
    }
    window.scrollTo(0, 0);
  }

  function closeOverlayViews() {
    document.querySelectorAll('.overlay-view').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    KG.stop();
  }

  // 强制回到展厅首页：关闭所有覆盖面板 + 详情页 + 停止各处媒体
  function goHomeForce() {
    closeOverlayViews();
    document.getElementById('detailView')?.classList.remove('active');
    document.getElementById('homeView')?.classList.add('active');
    if (typeof STATE !== 'undefined') STATE.currentArtifact = null;
    if (window.Voice) Voice.stop();
    if (window.Game) Game.goHome();
    window.scrollTo(0, 0);
  }

  // ---------- 事件绑定 ----------
  function bindEnhanceEvents() {
    // 顶部导航
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const nav = btn.dataset.nav;
        if (btn.classList.contains('active')) { closeOverlayViews(); restoreHomeOrDetail(); }
        else openView(nav);
      });
    });
    // 返回按钮
    document.querySelectorAll('[data-back]').forEach(btn => btn.addEventListener('click', () => {
      closeOverlayViews(); restoreHomeOrDetail();
    }));
    // 点击左上角系统名返回首页（无论当前在全屏面板还是详情页）
    document.getElementById('brandHome')?.addEventListener('click', () => {
      goHomeForce();
    });
    // 首页工具卡
    document.querySelectorAll('[data-tool]').forEach(card => card.addEventListener('click', () => {
      const tool = card.dataset.tool;
      if (tool === 'voice') {
        // 语音导览：随机播报一件国宝
        const t = artifacts.find(a => /国宝/.test(a.meta?.级别 || '') && a.images.length) || artifacts[0];
        Voice.speakArtifact(t);
        if (window.showToast) showToast(`正在为您播报：${t.name}`);
      } else openView(tool);
    }));

    // 语音设置
    document.getElementById('voiceGlobalBtn')?.addEventListener('click', () => showVoiceSettings());

    // AI 助手
    const aiInput = document.getElementById('aiInput');
    document.getElementById('aiSend')?.addEventListener('click', () => { AIQA.ask(aiInput.value); aiInput.value = ''; });
    aiInput?.addEventListener('keydown', e => { if (e.key === 'Enter') { AIQA.ask(aiInput.value); aiInput.value = ''; } });
    document.getElementById('aiClearBtn')?.addEventListener('click', () => AIQA.clear());
    document.querySelectorAll('#aiPrompts button').forEach(b => b.addEventListener('click', () => AIQA.ask(b.textContent)));
    document.getElementById('aiVoiceInput')?.addEventListener('click', () => startVoiceInput());

    // 图谱缩放已在 KG 内绑定
  }

  function restoreHomeOrDetail() {
    // 如果之前在详情页，返回详情页；否则回首页
    if (typeof STATE !== 'undefined' && STATE.currentArtifact) {
      document.getElementById('homeView')?.classList.remove('active');
      document.getElementById('detailView')?.classList.add('active');
    } else {
      document.getElementById('detailView')?.classList.remove('active');
      document.getElementById('homeView')?.classList.add('active');
    }
  }

  // ---------- 语音输入（Web Speech Recognition） ----------
  let recognition = null;
  function startVoiceInput() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { if (window.showToast) showToast('当前浏览器不支持语音输入，请使用 Chrome 或 Edge'); return; }
    if (!recognition) {
      recognition = new SR();
      recognition.lang = 'zh-CN';
      recognition.interimResults = false;
      recognition.onresult = (e) => {
        const text = e.results[0][0].transcript;
        const input = document.getElementById('aiInput');
        if (input) { input.value = text; AIQA.ask(text); input.value = ''; }
      };
      recognition.onerror = () => { if (window.showToast) showToast('语音识别失败，请重试'); };
      recognition.onend = () => document.getElementById('aiVoiceInput')?.classList.remove('listening');
    }
    document.getElementById('aiVoiceInput')?.classList.add('listening');
    try { recognition.start(); } catch (e) {}
  }

  // ---------- 语音设置弹窗 ----------
  function showVoiceSettings() {
    const s = Store.getVoiceSetting();
    const overlay = document.getElementById('helpModal');
    const modal = overlay?.querySelector('.modal');
    if (!modal) return;
    const original = modal.innerHTML;
    const voice = Voice.getChineseVoice();
    modal.innerHTML = `
      <button class="modal-close" id="vsClose">×</button>
      <div class="modal-kicker">VOICE SETTINGS</div>
      <h2>语音播报设置</h2>
      <div class="voice-setting-row"><span>语音引擎状态</span><b style="color:${Voice.supported() ? '#4ade80' : '#f87171'}">${Voice.supported() ? '可用' : '不可用'}</b></div>
      <div class="voice-setting-row"><span>当前语音</span><span style="color:var(--text-soft);font-size:12px">${voice ? esc(voice.name) : '系统默认中文语音'}</span></div>
      <div class="voice-setting-row"><span>语速</span><input type="range" id="vsRate" min="0.5" max="2" step="0.1" value="${s.rate}"></div>
      <div class="voice-setting-row"><span>音调</span><input type="range" id="vsPitch" min="0.5" max="1.5" step="0.1" value="${s.pitch}"></div>
      <div style="margin-top:20px;font-size:11px;color:var(--text-dim);line-height:1.8">提示：语音播报使用浏览器内置的语音合成引擎。在文物详情页点击麦克风图标即可朗读介绍；在 AI 助手中可朗读回答。建议使用 Edge 或 Chrome 浏览器以获得最佳中文语音效果。</div>`;
    overlay.classList.add('show');
    document.getElementById('vsClose').addEventListener('click', () => {
      overlay.classList.remove('show');
      setTimeout(() => { modal.innerHTML = original; restoreHelpEvents(); }, 350);
    });
    document.getElementById('vsRate').addEventListener('change', e => { s.rate = +e.target.value; Store.setVoiceSetting(s); });
    document.getElementById('vsPitch').addEventListener('change', e => { s.pitch = +e.target.value; Store.setVoiceSetting(s); });
  }

  function restoreHelpEvents() {
    // 帮助弹窗内容被替换后，重新绑定关闭（简单重载事件）
    document.getElementById('helpClose')?.addEventListener('click', () => document.getElementById('helpModal')?.classList.remove('show'));
  }

  // ---------- 桥接详情页互动按钮 ----------
  function bridgeDetail() {
    // 包装全局 openArtifact，在打开详情后同步互动按钮状态
    if (typeof window.openArtifact === 'function') {
      const originalOpen = window.openArtifact;
      window.openArtifact = function (id) {
        originalOpen(id);
        setTimeout(() => syncSocialButtons(id), 50);
      };
    }
    // 提供统一的按 ID 打开入口
    window.openArtifactById = function (id) {
      closeOverlayViews();
      if (typeof window.openArtifact === 'function') window.openArtifact(id);
      setTimeout(() => syncSocialButtons(id), 50);
    };

    // 绑定互动按钮
    document.getElementById('likeBtn')?.addEventListener('click', () => {
      const a = STATE.currentArtifact; if (!a) return;
      const now = Store.toggleLike(a.id);
      const btn = document.getElementById('likeBtn');
      btn.classList.toggle('active', now);
      const base = 42 + (parseInt(a.id) % 60);
      document.getElementById('likeCount').textContent = Store.likeCountFor(a.id, base);
      Social.refreshFavBadge();
      if (window.showToast) showToast(now ? '已点赞' : '已取消点赞');
    });
    document.getElementById('favBtn')?.addEventListener('click', () => {
      const a = STATE.currentArtifact; if (!a) return;
      const now = Store.toggleFavorite(a.id);
      const btn = document.getElementById('favBtn');
      btn.classList.toggle('active', now);
      btn.querySelector('#favLabel').textContent = now ? '已收藏' : '收藏';
      Social.refreshFavBadge();
      if (window.showToast) showToast(now ? '已加入收藏夹' : '已取消收藏');
    });
    document.getElementById('shareBtn')?.addEventListener('click', () => {
      const a = STATE.currentArtifact; if (!a) return;
      KG.shareArtifact(a);
    });
    document.getElementById('voiceBtn')?.addEventListener('click', () => {
      const a = STATE.currentArtifact; if (!a) return;
      if (Voice.isSpeaking()) Voice.stop();
      else Voice.speakArtifact(a);
    });
    document.getElementById('detailVoiceBtn')?.addEventListener('click', () => {
      const a = STATE.currentArtifact; if (!a) return;
      Voice.speakArtifact(a);
    });
  }

  function syncSocialButtons(id) {
    const a = artifacts.find(x => x.id === id) || (STATE.currentArtifact);
    if (!a) return;
    const liked = Store.isLiked(id), fav = Store.isFavorite(id);
    const likeBtn = document.getElementById('likeBtn');
    likeBtn?.classList.toggle('active', liked);
    const base = 42 + (parseInt(id) % 60);
    const likeCount = document.getElementById('likeCount');
    if (likeCount) likeCount.textContent = Store.likeCountFor(id, base);
    const favBtn = document.getElementById('favBtn');
    favBtn?.classList.toggle('active', fav);
    const favLabel = document.getElementById('favLabel');
    if (favLabel) favLabel.textContent = fav ? '已收藏' : '收藏';
  }

  // ---------- 切换博物馆后刷新增强模块 ----------
  function reload(arts, cuts) {
    stopOrb();
    stopFeatAuto();
    artifacts = arts || [];
    cutouts = cuts || [];
    window.__cutouts = cutouts;
    setupFeatured();
    setupOrbCarousel(cutouts);
  }

  window.Enhance = { reload };
})();
