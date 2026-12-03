/* ============================================================
   knowledge-graph.js — 科技感交互式文物知识图谱（Canvas 力导向图）
   支持：拖动节点、缩放平移、点击节点查看知识卡片、点赞收藏转发
   ============================================================ */

'use strict';

const KG = (() => {
  let canvas, ctx, stage;
  let nodes = [], links = [];
  let width = 0, height = 0;
  let transform = { x: 0, y: 0, scale: 1 };
  let running = false, animId;
  let dragging = null, panning = false, panStart = null;
  let hovered = null;
  let alpha = 1;
  let initialized = false;
  let selectedNode = null;

  const COLORS = {
    category: '#e9b872', // 类别 - 金
    era: '#a78bfa',      // 年代 - 紫
    level: '#f472b6',    // 级别 - 粉
    artifact: '#3ce6d0', // 文物 - 青
  };
  const NODE_TYPES = [
    { key: 'category', label: '文物类别', color: COLORS.category },
    { key: 'era', label: '历史年代', color: COLORS.era },
    { key: 'level', label: '文物级别', color: COLORS.level },
    { key: 'artifact', label: '代表文物', color: COLORS.artifact },
  ];

  // ---------- 构建图数据 ----------
  function buildGraph(artifacts) {
    nodes = []; links = [];
    const eraMap = new Map(), catMap = new Map();

    // 选取代表文物：国宝级优先 + 每类最多 12 件 + 图片多的
    const picked = new Set();
    const national = artifacts.filter(a => /国宝|一级/.test(a.meta?.级别 || '')).slice(0, 40);
    national.forEach(a => picked.add(a.id));
    const perCat = {};
    artifacts.forEach(a => {
      const c = a.category || '其他';
      perCat[c] = perCat[c] || 0;
      if (perCat[c] < 12 && picked.size < 220) { picked.add(a.id); perCat[c]++; }
    });
    const chosen = artifacts.filter(a => picked.has(a.id)).slice(0, 240);

    // 创建中心节点
    const centerId = '__center__';
    const centerLabel = (window.__MUSEUMS__ && typeof STATE !== 'undefined' && window.__MUSEUMS__[STATE.museum])
      ? window.__MUSEUMS__[STATE.museum].short.zh + '典藏' : '南博典藏';
    nodes.push({ id: centerId, type: 'category', label: centerLabel, isCenter: true, r: 20, x: 0, y: 0, vx: 0, vy: 0 });

    // 类别节点 & 年代节点
    chosen.forEach(a => {
      const cat = a.category || '其他';
      const era = a.era || '年代不详';
      if (!catMap.has(cat)) {
        const id = 'cat_' + cat;
        catMap.set(cat, id);
        nodes.push({ id, type: 'category', label: cat, r: 12, x: rand(-150, 150), y: rand(-150, 150), vx: 0, vy: 0, count: 0 });
        links.push({ source: centerId, target: id });
      }
      catMap.get(cat) && (nodes.find(n => n.id === catMap.get(cat)).count++);
      if (era && era !== '未知年代' && !eraMap.has(era)) {
        const id = 'era_' + era;
        eraMap.set(era, id);
        nodes.push({ id, type: 'era', label: era, r: 9, x: rand(-150, 150), y: rand(-150, 150), vx: 0, vy: 0, count: 0 });
        links.push({ source: centerId, target: id });
      }
      if (era && era !== '未知年代') eraMap.get(era) && (nodes.find(n => n.id === eraMap.get(era)).count++);
    });

    // 文物节点
    chosen.forEach(a => {
      const id = 'art_' + a.id;
      const isTreasure = /国宝|一级/.test(a.meta?.级别 || '');
      nodes.push({
        id, type: 'artifact', label: a.name, artifact: a,
        r: isTreasure ? 6.5 : 4.5, x: rand(-250, 250), y: rand(-250, 250), vx: 0, vy: 0
      });
      const cat = a.category || '其他';
      if (catMap.has(cat)) links.push({ source: id, target: catMap.get(cat) });
      const era = a.era || '年代不详';
      if (era && era !== '未知年代' && eraMap.has(era)) links.push({ source: id, target: eraMap.get(era) });
    });

    // 建立引用
    nodes.forEach(n => { n.links = []; });
    links.forEach(l => {
      l.s = nodes.find(n => n.id === l.source);
      l.t = nodes.find(n => n.id === l.target);
      if (l.s && l.t) { l.s.links.push(l.t); l.t.links.push(l.s); }
    });

    alpha = 1;
    renderLegend();
    if (document.getElementById('graphStats')) {
      document.getElementById('graphStats').innerHTML =
        `节点 <b>${nodes.length}</b> · 关系 <b>${links.length}</b><br>文物 <b>${chosen.length}</b> · 类别 <b>${catMap.size}</b> · 年代 <b>${eraMap.size}</b>`;
    }
  }

  function rand(a, b) { return a + Math.random() * (b - a); }

  function renderLegend() {
    const el = document.getElementById('graphLegend');
    if (!el) return;
    el.innerHTML = NODE_TYPES.map(t =>
      `<div class="legend-item"><span class="legend-dot" style="background:${t.color};box-shadow:0 0 8px ${t.color}"></span>${t.label}</div>`
    ).join('');
  }

  // ---------- 初始化 ----------
  function init() {
    canvas = document.getElementById('graphCanvas');
    stage = document.getElementById('graphStage');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    resize();
    new ResizeObserver(resize).observe(stage);

    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('click', onClick);

    document.getElementById('graphRebuild')?.addEventListener('click', () => {
      nodes.forEach(n => { n.x = rand(-250, 250); n.y = rand(-250, 250); n.vx = n.vy = 0; });
      alpha = 1; transform = { x: 0, y: 0, scale: 1 };
    });
    document.getElementById('graphZoomIn')?.addEventListener('click', () => zoomBy(1.2));
    document.getElementById('graphZoomOut')?.addEventListener('click', () => zoomBy(1 / 1.2));
    document.getElementById('graphFit')?.addEventListener('click', () => { transform = { x: 0, y: 0, scale: 1 }; });
    document.getElementById('kcClose')?.addEventListener('click', closeCard);
  }

  function resize() {
    if (!stage) return;
    width = stage.clientWidth; height = stage.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr; canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function toWorld(sx, sy) {
    return { x: (sx - width / 2 - transform.x) / transform.scale, y: (sy - height / 2 - transform.y) / transform.scale };
  }
  function nodeAt(sx, sy) {
    const p = toWorld(sx, sy);
    // 逆序（后画的在上面）
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const dx = p.x - n.x, dy = p.y - n.y;
      if (dx * dx + dy * dy <= (n.r + 6) * (n.r + 6)) return n;
    }
    return null;
  }

  function onDown(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    const n = nodeAt(sx, sy);
    if (n) { dragging = n; n.fixed = true; alpha = Math.max(alpha, 0.3); }
    else { panning = true; panStart = { x: e.clientX, y: e.clientY, tx: transform.x, ty: transform.y }; }
  }
  function onMove(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    if (dragging) {
      const p = toWorld(sx, sy);
      dragging.x = p.x; dragging.y = p.y; dragging.vx = dragging.vy = 0;
      alpha = Math.max(alpha, 0.3);
    } else if (panning && panStart) {
      transform.x = panStart.tx + (e.clientX - panStart.x);
      transform.y = panStart.ty + (e.clientY - panStart.y);
    } else {
      hovered = nodeAt(sx, sy);
      canvas.style.cursor = hovered ? 'pointer' : 'grab';
    }
  }
  function onUp(e) {
    if (dragging) { dragging.fixed = false; dragging = null; }
    panning = false; panStart = null;
  }
  function onWheel(e) {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    const before = toWorld(sx, sy);
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    transform.scale = Math.max(0.3, Math.min(3, transform.scale * factor));
    const after = toWorld(sx, sy);
    transform.x += (after.x - before.x) * transform.scale;
    transform.y += (after.y - before.y) * transform.scale;
  }
  function zoomBy(f) { transform.scale = Math.max(0.3, Math.min(3, transform.scale * f)); }

  function onClick(e) {
    if (panning) return;
    const rect = canvas.getBoundingClientRect();
    const n = nodeAt(e.clientX - rect.left, e.clientY - rect.top);
    if (n && n.type === 'artifact' && n.artifact) showCard(n.artifact);
    else if (n && !n.isCenter) showGroupCard(n);
  }

  // ---------- 力导向模拟 ----------
  function simulate() {
    if (alpha < 0.005) return;
    const n = nodes.length;
    // 斥力
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = nodes[i], b = nodes[j];
        let dx = b.x - a.x, dy = b.y - a.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 0.01) { dx = rand(-1, 1); dy = rand(-1, 1); d2 = dx * dx + dy * dy; }
        const dist = Math.sqrt(d2);
        const minD = a.r + b.r + 12;
        const repulse = (1800 / d2) * alpha;
        const f = repulse + (dist < minD ? (minD - dist) * 0.05 : 0);
        const fx = (dx / dist) * f, fy = (dy / dist) * f;
        if (!a.fixed) { a.vx -= fx; a.vy -= fy; }
        if (!b.fixed) { b.vx += fx; b.vy += fy; }
      }
    }
    // 弹簧引力
    links.forEach(l => {
      const a = l.s, b = l.t;
      if (!a || !b) return;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const target = a.isCenter || b.isCenter ? 120 : 60;
      const f = (dist - target) * 0.012 * alpha;
      const fx = (dx / dist) * f, fy = (dy / dist) * f;
      if (!a.fixed) { a.vx += fx; a.vy += fy; }
      if (!b.fixed) { b.vx -= fx; b.vy -= fy; }
    });
    // 向心力 + 阻尼
    nodes.forEach(nd => {
      if (nd.fixed) return;
      nd.vx -= nd.x * 0.0009 * alpha;
      nd.vy -= nd.y * 0.0009 * alpha;
      nd.vx *= 0.85; nd.vy *= 0.85;
      nd.x += Math.max(-20, Math.min(20, nd.vx));
      nd.y += Math.max(-20, Math.min(20, nd.vy));
    });
    alpha *= 0.992;
  }

  // ---------- 绘制 ----------
  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2 + transform.x, height / 2 + transform.y);
    ctx.scale(transform.scale, transform.scale);

    // 连线
    links.forEach(l => {
      if (!l.s || !l.t) return;
      const active = selectedNode && (l.s === selectedNode || l.t === selectedNode);
      ctx.beginPath();
      ctx.moveTo(l.s.x, l.s.y);
      ctx.lineTo(l.t.x, l.t.y);
      ctx.strokeStyle = active ? 'rgba(60,230,208,0.55)' : 'rgba(90,150,180,0.14)';
      ctx.lineWidth = active ? 1.6 : 0.7;
      ctx.stroke();
    });

    // 节点
    nodes.forEach(nd => {
      const color = COLORS[nd.type] || COLORS.artifact;
      const isHover = nd === hovered || nd === selectedNode;
      const r = nd.r * (isHover ? 1.35 : 1);
      // 光晕
      const glow = ctx.createRadialGradient(nd.x, nd.y, 0, nd.x, nd.y, r * 3.2);
      glow.addColorStop(0, hexA(color, isHover ? 0.5 : 0.25));
      glow.addColorStop(1, hexA(color, 0));
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(nd.x, nd.y, r * 3.2, 0, Math.PI * 2); ctx.fill();
      // 本体
      ctx.beginPath(); ctx.arc(nd.x, nd.y, r, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = isHover ? 1.5 : 0.6; ctx.stroke();
      // 中心节点环
      if (nd.isCenter) {
        ctx.beginPath(); ctx.arc(nd.x, nd.y, r + 8, 0, Math.PI * 2);
        ctx.strokeStyle = hexA(color, 0.4); ctx.lineWidth = 1; ctx.stroke();
      }
      // 标签
      const showLabel = nd.isCenter || nd.type !== 'artifact' || isHover || transform.scale > 1.5;
      if (showLabel) {
        ctx.font = `${nd.isCenter ? 'bold 13px' : '10px'} 'Microsoft YaHei',sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        const label = nd.label.length > 12 ? nd.label.slice(0, 11) + '…' : nd.label;
        const ty = nd.y + r + 5;
        ctx.fillStyle = 'rgba(4,8,16,0.75)';
        const tw = ctx.measureText(label).width;
        ctx.fillRect(nd.x - tw / 2 - 3, ty - 1, tw + 6, 13);
        ctx.fillStyle = isHover ? '#fff' : 'rgba(200,220,235,0.85)';
        ctx.fillText(label, nd.x, ty);
      }
    });
    ctx.restore();
  }

  function hexA(hex, a) {
    const h = hex.replace('#', '');
    const r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  }

  function loop() {
    if (!running) return;
    simulate();
    draw();
    animId = requestAnimationFrame(loop);
  }

  function start() {
    if (running) return;
    running = true;
    if (!initialized) { init(); initialized = true; }
    loop();
  }
  function stop() { running = false; if (animId) cancelAnimationFrame(animId); }

  // ---------- 知识卡片 ----------
  function showCard(a) {
    selectedNode = nodes.find(n => n.artifact && n.artifact.id === a.id) || null;
    const card = document.getElementById('knowledgeCard');
    const body = document.getElementById('kcBody');
    if (!card || !body) return;
    const liked = Store.isLiked(a.id);
    const fav = Store.isFavorite(a.id);
    const baseLikes = 42 + (parseInt(a.id) % 60);
    const likeCount = Store.likeCountFor(a.id, baseLikes);
    body.innerHTML = `
      <div class="kc-hero">
        <span class="kc-type">${esc(a.category || '文物')}</span>
        ${a.images[0] ? `<img src="${a.images[0].display}" alt="">` : ''}
      </div>
      <div class="kc-content">
        <h3>${esc(a.name)}</h3>
        <div class="kc-tags">
          ${a.era && a.era !== '未知年代' ? `<span class="kc-tag">◷ ${esc(a.era)}</span>` : ''}
          ${a.meta['材质/类别'] ? `<span class="kc-tag">◇ ${esc(a.meta['材质/类别'])}</span>` : ''}
          ${a.meta['级别'] ? `<span class="kc-tag">✦ ${esc(a.meta['级别'])}</span>` : ''}
        </div>
        <div class="kc-desc">${esc(a.intro || a.detail || '暂无介绍').slice(0, 240)}</div>
        <div class="kc-actions">
          <button id="kcLike" class="${liked ? 'active' : ''}">♥ <span>${likeCount}</span></button>
          <button id="kcFav" class="${fav ? 'active' : ''}">${fav ? '★' : '☆'} <span>${fav ? '已收藏' : '收藏'}</span></button>
          <button id="kcShare">↗ <span>转发</span></button>
        </div>
        <button class="kc-enter" id="kcEnter">进入三维展厅细览 →</button>
      </div>`;
    card.classList.add('show');

    document.getElementById('kcLike').addEventListener('click', (e) => {
      const now = Store.toggleLike(a.id);
      e.currentTarget.classList.toggle('active', now);
      e.currentTarget.querySelector('span').textContent = Store.likeCountFor(a.id, baseLikes);
      if (window.refreshFavBadge) refreshFavBadge();
    });
    document.getElementById('kcFav').addEventListener('click', (e) => {
      const now = Store.toggleFavorite(a.id);
      e.currentTarget.classList.toggle('active', now);
      e.currentTarget.innerHTML = `${now ? '★' : '☆'} <span>${now ? '已收藏' : '收藏'}</span>`;
      if (window.refreshFavBadge) refreshFavBadge();
      if (window.showToast) showToast(now ? '已加入收藏夹' : '已取消收藏');
    });
    document.getElementById('kcShare').addEventListener('click', () => shareArtifact(a));
    document.getElementById('kcEnter').addEventListener('click', () => {
      if (window.openArtifactById) { closeCard(); openArtifactById(a.id); }
    });
  }

  function showGroupCard(n) {
    const card = document.getElementById('knowledgeCard');
    const body = document.getElementById('kcBody');
    if (!card || !body) return;
    const related = n.links.filter(x => x.type === 'artifact').slice(0, 8);
    body.innerHTML = `
      <div class="kc-hero" style="height:110px">
        <span class="kc-type">${n.type === 'era' ? '历史年代' : n.type === 'category' ? '文物类别' : '知识节点'}</span>
        <div style="font-size:34px;font-weight:800;color:${COLORS[n.type]};text-shadow:0 0 24px ${COLORS[n.type]}">${esc(n.label)}</div>
      </div>
      <div class="kc-content">
        <h3>${esc(n.label)}</h3>
        <p class="kc-desc">该节点关联 ${n.links.length} 个知识实体${n.count ? '，收录文物 ' + n.count + ' 件' : ''}。以下为关联的代表文物：</p>
        <div class="kc-tags" style="margin-top:12px">
          ${related.map(x => `<span class="kc-tag" data-id="${x.artifact?.id || ''}" style="cursor:pointer">${esc(x.label)}</span>`).join('')}
        </div>
        <div class="kc-desc" style="margin-top:14px;font-size:11px">点击上方标签查看文物知识卡片，或拖动图谱探索更多关联。</div>
      </div>`;
    card.classList.add('show');
    body.querySelectorAll('.kc-tag[data-id]').forEach(t => {
      t.addEventListener('click', () => { if (t.dataset.id) showCardByArtifactId(t.dataset.id); });
    });
  }

  function showCardByArtifactId(id) {
    const n = nodes.find(x => x.artifact && x.artifact.id === id);
    if (n && n.artifact) showCard(n.artifact);
  }

  function closeCard() {
    document.getElementById('knowledgeCard')?.classList.remove('show');
    selectedNode = null;
  }

  function shareArtifact(a) {
    const url = location.href.split('#')[0] + '#artifact=' + a.id;
    const short = (window.__MUSEUMS__ && typeof STATE !== 'undefined' && window.__MUSEUMS__[STATE.museum])
      ? window.__MUSEUMS__[STATE.museum].short.zh : '南博';
    const text = `我在「${short}·数字文脉」发现了一件珍贵的文物——${a.name}（${a.era || ''}），快来一起三维细览吧！`;
    if (navigator.share) {
      navigator.share({ title: a.name, text, url }).catch(() => {});
    } else {
      copyText(url + '\n' + text);
      if (window.showToast) showToast('分享链接已复制到剪贴板');
    }
  }

  function copyText(text) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  return { buildGraph, start, stop, closeCard, shareArtifact, copyText };
})();

window.KG = KG;
