/* ============================================================
   南博·数字文脉 — 传统文脉数字化三维演示系统
   核心应用逻辑
   ============================================================ */

'use strict';

// ---------- 全局状态 ----------
const STATE = {
  museum: 'nanping',
  data: null,
  cutouts: [],
  allArtifacts: [],
  filtered: [],
  currentArtifact: null,
  category: '全部',
  search: '',
  sort: 'default',
  displayCount: 30,
  currentView: 0,
  lightboxIndex: 0,
};

const $ = (id) => document.getElementById(id);

// ---------- 初始化 ----------
async function init() {
  try {
    const savedMuseum = localStorage.getItem('heritage_museum') || 'nanping';
    STATE.museum = window.__MUSEUM_DATA__ && window.__MUSEUM_DATA__[savedMuseum] ? savedMuseum : 'nanping';
    const ds = window.__MUSEUM_DATA__ ? window.__MUSEUM_DATA__[STATE.museum] : null;
    if (ds) {
      STATE.data = ds.artifacts;
      STATE.cutouts = Array.isArray(ds.cutouts) ? ds.cutouts : (ds.cutouts?.items || []);
    } else if (window.__ARTIFACTS_DATA__) {
      STATE.data = window.__ARTIFACTS_DATA__;
      STATE.cutouts = window.__CUTOUTS_DATA__ ? window.__CUTOUTS_DATA__.items : [];
    } else {
      const res = await fetch('data/artifacts.json');
      STATE.data = await res.json();
      STATE.cutouts = (await (await fetch('data/cutouts.json')).json()).items || [];
    }
    STATE.allArtifacts = STATE.data.artifacts;
    STATE.filtered = [...STATE.allArtifacts];
    updateMuseumUI();
  } catch (e) {
    console.error('数据加载失败', e);
    alert('数据加载失败，请通过本地服务器运行（参见 README）。');
    return;
  }

  $('statCount').textContent = STATE.data.total;
  $('statImages').textContent = STATE.data.total_images || '129';

  buildCategoryChips();
  renderGrid(true);
  bindEvents();
  if (window.I18N) I18N.init();
  initBackgroundParticles();
  initThree();
  animate();

  // 滚动渐显
  observeReveal();
}

// ---------- 分类标签 ----------
function buildCategoryChips() {
  const wrap = $('categoryChips');
  const cats = ['全部', ...Object.keys(STATE.data.categories || {})];
  wrap.innerHTML = cats.map(c =>
    `<button class="chip${c === '全部' ? ' active' : ''}" data-cat="${c}">${c}</button>`
  ).join('');
  wrap.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      STATE.category = chip.dataset.cat;
      wrap.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c === chip));
      applyFilters();
    });
  });
}

// ---------- 筛选与排序 ----------
function applyFilters() {
  const q = STATE.search.trim().toLowerCase();
  let list = STATE.allArtifacts.filter(a => {
    const catOk = STATE.category === '全部' || a.category === STATE.category;
    if (!catOk) return false;
    if (!q) return true;
    const hay = `${a.name} ${a.era} ${a.meta['材质/类别'] || ''} ${a.meta['分类'] || ''} ${a.intro}`.toLowerCase();
    return hay.includes(q);
  });

  switch (STATE.sort) {
    case 'images': list.sort((x, y) => y.image_count - x.image_count); break;
    case 'name': list.sort((x, y) => x.name.localeCompare(y.name, 'zh')); break;
    case 'random': list.sort(() => Math.random() - 0.5); break;
  }
  STATE.filtered = list;
  STATE.displayCount = 30;
  renderGrid(true);
}

// ---------- 渲染网格 ----------
function renderGrid(reset) {
  const grid = $('artifactGrid');
  const list = STATE.filtered;
  $('resultCount').textContent = list.length;
  $('emptyState').style.display = list.length === 0 ? 'block' : 'none';

  const show = list.slice(0, STATE.displayCount);
  if (reset) grid.innerHTML = '';

  const frag = document.createDocumentFragment();
  show.forEach((a, i) => {
    if (!reset && i < (STATE.displayCount - 30)) return;
    const card = document.createElement('div');
    card.className = 'artifact-card';
    card.style.animationDelay = `${Math.min(i, 20) * 0.025}s`;
    const thumb = cutoutFor(a) || a.images[0]?.thumb || '';
    const isCut = !!cutoutFor(a);
    const levelClass = a.meta['级别'] ? ' level' : '';
    const badge = a.meta['级别'] || (a.category || '藏品');
    card.innerHTML = `
      <div class="card-scan"></div>
      <div class="card-img-wrap">
        ${thumb ? `<img class="${isCut ? 'is-cutout' : ''}${isElongated(a) ? ' is-elongated' : ''}" src="${thumb}" alt="${esc(a.name)}" loading="lazy">` : '<div style="color:var(--text-dim);font-size:40px">◇</div>'}
        <span class="card-badge${levelClass}">${esc(badge)}</span>
        <span class="card-views">▦ ${a.image_count}</span>
      </div>
      <div class="card-info">
        <div class="card-name" title="${esc(a.name)}">${esc(a.name)}</div>
        <div class="card-meta">
          <span class="era">${esc(a.era)}</span>
          <span>${esc(a.category || '藏品')}</span>
        </div>
      </div>
      <div class="card-arrow">↗</div>
    `;
    card.addEventListener('click', () => openArtifact(a.id));
    frag.appendChild(card);
  });
  grid.appendChild(frag);

  $('loadMoreWrap').style.display = list.length > STATE.displayCount ? 'block' : 'none';
}

// ---------- 打开文物详情 ----------
function openArtifact(id) {
  const a = STATE.allArtifacts.find(x => x.id === id);
  if (!a) return;
  STATE.currentArtifact = a;
  STATE.currentView = 0;

  // 切换视图
  $('homeView').classList.remove('active');
  $('detailView').classList.add('active');
  window.scrollTo(0, 0);

  // 填充信息
  $('viewerIndex').textContent = `NO.${a.id}`;
  $('viewerTitle').textContent = a.name;
  $('infoCategory').textContent = a.category || '数字藏品';
  $('infoTitle').textContent = a.name;
  $('infoLevel').textContent = a.meta['级别'] || '';
  $('infoLevel').style.display = a.meta['级别'] ? '' : 'none';
  $('introText').textContent = a.intro || a.detail || '暂无介绍文字';
  $('detailText').textContent = a.detail || '';
  $('detailBlock').style.display = a.detail && a.detail !== a.intro ? 'block' : 'none';
  $('archiveId').textContent = a.meta['藏品编号'] || a.id;
  $('archiveImgs').textContent = `${a.image_count} 幅`;

  // 元数据网格
  const metaOrder = ['年代/时期', '分类', '材质/类别', '尺寸'];
  const metaGrid = $('metaGrid');
  metaGrid.innerHTML = metaOrder.map(k => {
    const v = a.meta[k];
    if (!v) return '';
    return `<div class="meta-cell"><div class="mk">${k}</div><div class="mv">${esc(v)}</div></div>`;
  }).join('') || '<div class="meta-cell"><div class="mk">信息</div><div class="mv">暂无更多元数据</div></div>';

  // 视角缩略图
  buildViewStrip(a);

  // 推荐
  buildRelated(a);

  // 载入 3D 纹理
  loadArtifactImages(a);
}

// ---------- 视角条 ----------
function buildViewStrip(a) {
  const strip = $('viewStrip');
  strip.innerHTML = a.images.map((img, i) => `
    <div class="view-thumb${i === 0 ? ' active' : ''}" data-i="${i}" title="视角 ${i + 1}">
      <img class="${i === 0 && cutoutFor(a) ? 'is-cutout' : ''}" src="${i === 0 ? (cutoutFor(a) || img.thumb) : img.thumb}" alt="视角${i + 1}">
      <span class="thumb-num">${String(i + 1).padStart(2, '0')}</span>
    </div>
  `).join('');
  strip.querySelectorAll('.view-thumb').forEach(t => {
    t.addEventListener('click', () => {
      STATE.currentView = +t.dataset.i;
      strip.querySelectorAll('.view-thumb').forEach(x => x.classList.toggle('active', x === t));
      showCurrentView(true);
    });
  });
}

// ---------- 同类推荐 ----------
function buildRelated(a) {
  let pool = STATE.allArtifacts.filter(x => x.id !== a.id && x.category === a.category);
  if (pool.length < 3) pool = STATE.allArtifacts.filter(x => x.id !== a.id);
  // 简单取相邻的
  const picks = pool.slice(0, 3);
  $('relatedGrid').innerHTML = picks.map(x => `
    <div class="related-item" data-id="${x.id}">
      <div class="ri-img">${x.images[0] ? `<img class="${cutoutFor(x) ? 'is-cutout' : ''}" src="${cutoutFor(x) || x.images[0].thumb}" alt="">` : ''}</div>
      <div class="ri-name" title="${esc(x.name)}">${esc(x.name)}</div>
    </div>
  `).join('');
  $('relatedGrid').querySelectorAll('.related-item').forEach(el => {
    el.addEventListener('click', () => {
      openArtifact(el.dataset.id);
      $('detailView').scrollTop = 0;
    });
  });
}

// ---------- 返回首页 ----------
function backToHome() {
  $('detailView').classList.remove('active');
  $('homeView').classList.add('active');
  window.scrollTo(0, 0);
  STATE.currentArtifact = null;
}

// ---------- 工具 ----------
// 优先返回去背景抠图，保证轮播/展厅只呈现文物本身
function cutoutFor(a) {
  if (!a) return '';
  const c = STATE.cutouts.find(x => x.id === a.id);
  return c ? c.cutout : '';
}

// 是否为极端细长的文物（毛笔、尺、簪等）：竖置会在卡片里缩成一条线，横置更易辨识
function isElongated(a) {
  if (!a) return false;
  const c = STATE.cutouts.find(x => x.id === a.id);
  if (!c || !c.w || !c.h) return false;
  const r = c.w / c.h;
  return r > 4.2 || r < 1 / 4.2;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function showToast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------- 背景粒子画布 ----------
let bgCtx, bgW, bgH, bgParticles = [];
function initBackgroundParticles() {
  const canvas = $('bgCanvas');
  bgCtx = canvas.getContext('2d');
  const resize = () => {
    bgW = canvas.width = window.innerWidth;
    bgH = canvas.height = window.innerHeight;
  };
  resize();
  window.addEventListener('resize', resize);
  for (let i = 0; i < 70; i++) {
    bgParticles.push({
      x: Math.random() * bgW, y: Math.random() * bgH,
      r: Math.random() * 1.6 + 0.4,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
      a: Math.random() * 0.5 + 0.15,
    });
  }
  drawBg();
}

function drawBg() {
  bgCtx.clearRect(0, 0, bgW, bgH);
  bgParticles.forEach(p => {
    p.x += p.vx; p.y += p.vy;
    if (p.x < 0 || p.x > bgW) p.vx *= -1;
    if (p.y < 0 || p.y > bgH) p.vy *= -1;
    bgCtx.beginPath();
    bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    bgCtx.fillStyle = `rgba(90, 210, 210, ${p.a})`;
    bgCtx.fill();
  });
  requestAnimationFrame(drawBg);
}

// ---------- 滚动 reveal ----------
function observeReveal() {
  // CSS 动画已在首屏触发，这里仅保留扩展接口
}

// ============================================================
//  THREE.JS 三维展示
// ============================================================
let renderer, scene, camera, artifactGroup, frontMesh, backMesh;
let textures = [];
let planeAspect = 1;
let isDragging = false, prevX = 0, prevY = 0;
let velX = 0, velY = 0;
let targetRotX = 0, targetRotY = 0;
let curRotX = 0, curRotY = 0;
let autoRotate = false;
let baseDistance = 4.2;   // 由 fitToView 动态计算
let minDistance = 2.0;
let zoom = 1;
let transitionAlpha = 1;
let switching = false;

function initThree() {
  const canvas = $('threeCanvas');
  const stage = $('viewerStage');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.z = baseDistance;

  artifactGroup = new THREE.Group();
  scene.add(artifactGroup);

  // 主平面（正面）：双面均可显示
  const geo = new THREE.PlaneGeometry(2.6, 2.6, 1, 1);
  const mat = new THREE.MeshBasicMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
  frontMesh = new THREE.Mesh(geo, mat);
  artifactGroup.add(frontMesh);

  // 背面镜像平面（让旋转到背面也能看到图像，模拟全息双面）
  backMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.35,
  }));
  backMesh.rotation.y = Math.PI;
  backMesh.scale.set(1, 1, 1);
  artifactGroup.add(backMesh);

  // 光环装饰
  const ringGeo = new THREE.RingGeometry(2.0, 2.03, 96);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x3ce6d0, transparent: true, opacity: 0.18, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 2.2;
  artifactGroup.add(ring);
  artifactGroup.userData.ring = ring;

  // 三维空间点阵
  const pts = [];
  for (let i = 0; i < 160; i++) {
    const r = 2.5 + Math.random() * 2;
    const th = Math.random() * Math.PI * 2;
    const ph = (Math.random() - 0.5) * 2;
    pts.push(r * Math.cos(th), ph * 2.5, r * Math.sin(th));
  }
  const ptGeo = new THREE.BufferGeometry();
  ptGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const ptMat = new THREE.PointsMaterial({ color: 0x4fd8cc, size: 0.035, transparent: true, opacity: 0.5 });
  const points = new THREE.Points(ptGeo, ptMat);
  scene.add(points);
  artifactGroup.userData.points = points;

  // 事件
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('dblclick', () => openLightbox());

  const ro = new ResizeObserver(resizeThree);
  ro.observe(stage);
  resizeThree();
}

function resizeThree() {
  const stage = $('viewerStage');
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  fitToView();
}

// 根据图片真实宽高比与容器尺寸，计算让整张图完整显示的相机距离
function fitToView() {
  if (!frontMesh || !frontMesh.geometry.parameters) return;
  const pw = frontMesh.geometry.parameters.width;
  const ph = frontMesh.geometry.parameters.height;
  const vFov = camera.fov * Math.PI / 180;
  const margin = 1.18; // 四周留白
  // 距离 d 时可见高度 = 2*d*tan(vFov/2)
  const dForHeight = (ph * margin / 2) / Math.tan(vFov / 2);
  const dForWidth = (pw * margin / 2) / (Math.tan(vFov / 2) * camera.aspect);
  baseDistance = Math.max(dForHeight, dForWidth, 2.0);
  minDistance = Math.max(1.2, baseDistance * 0.42);
}

function loadArtifactImages(a) {
  $('loadingOverlay').classList.remove('hidden');
  textures.forEach(t => t.dispose());
  textures = [];
  let pending = a.images.length;
  if (!pending) { $('loadingOverlay').classList.add('hidden'); return; }

  a.images.forEach((img, i) => {
    const loader = new THREE.TextureLoader();
    loader.load(i === 0 ? (cutoutFor(a) || img.display) : img.display, tex => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      textures[i] = tex;
      if (i === 0) {
        const aspect = tex.image.width / tex.image.height;
        planeAspect = aspect;
        applyPlaneAspect();
      }
      pending--;
      if (pending <= 0) {
        $('loadingOverlay').classList.add('hidden');
        showCurrentView(false);
      }
    }, undefined, () => {
      pending--;
      if (pending <= 0) $('loadingOverlay').classList.add('hidden');
    });
  });
}

function applyPlaneAspect() {
  // 使用图片真实宽高比，避免拉伸变形；完整显示交给 fitToView
  const baseH = 2.6;
  const w = baseH * planeAspect;
  frontMesh.geometry.dispose();
  frontMesh.geometry = new THREE.PlaneGeometry(w, baseH);
  backMesh.geometry.dispose();
  backMesh.geometry = new THREE.PlaneGeometry(w, baseH);
  // 光环按文物较宽尺寸适配
  const ring = artifactGroup.userData.ring;
  if (ring) {
    const s = Math.max(0.62, Math.min(1.15, Math.max(w, baseH) / 3.4));
    ring.scale.set(s, s, s);
  }
  fitToView();
}

function showCurrentView(animate) {
  const tex = textures[STATE.currentView];
  if (!tex) return;
  if (!animate) {
    frontMesh.material.map = tex;
    frontMesh.material.opacity = 1;
    frontMesh.material.needsUpdate = true;
    backMesh.material.map = tex;
    backMesh.material.needsUpdate = true;
    const aspect = tex.image.width / tex.image.height;
    planeAspect = aspect;
    applyPlaneAspect();
  } else {
    // 淡出->换图->淡入
    switching = true;
    transitionAlpha = 1;
  }
}

function onPointerDown(e) {
  isDragging = true;
  prevX = e.clientX; prevY = e.clientY;
  velX = velY = 0;
}
function onPointerMove(e) {
  if (!isDragging) return;
  const dx = e.clientX - prevX;
  const dy = e.clientY - prevY;
  velX = dx * 0.008;
  velY = dy * 0.008;
  targetRotY += velX;
  targetRotX += velY;
  targetRotX = Math.max(-Math.PI / 1.8, Math.min(Math.PI / 1.8, targetRotX));
  prevX = e.clientX; prevY = e.clientY;
}
function onPointerUp() { isDragging = false; }

function onWheel(e) {
  e.preventDefault();
  zoom += (e.deltaY > 0 ? -0.12 : 0.12);
  zoom = Math.max(0.5, Math.min(2.6, zoom));
}

// ---------- 主渲染循环 ----------
function animate() {
  requestAnimationFrame(animate);

  // 惯性
  if (!isDragging) {
    targetRotY += velX;
    targetRotX += velY;
    velX *= 0.94; velY *= 0.94;
    if (autoRotate) targetRotY += 0.006;
  }
  targetRotX = Math.max(-Math.PI / 1.8, Math.min(Math.PI / 1.8, targetRotX));

  // 平滑
  curRotX += (targetRotX - curRotX) * 0.12;
  curRotY += (targetRotY - curRotY) * 0.12;
  artifactGroup.rotation.x = curRotX;
  artifactGroup.rotation.y = curRotY;

  // 缩放（限制最近距离，避免穿过平面）
  let targetZ = baseDistance / zoom;
  targetZ = Math.max(minDistance, targetZ);
  camera.position.z += (targetZ - camera.position.z) * 0.12;

  // 切换动画
  if (switching) {
    transitionAlpha -= 0.09;
    frontMesh.material.opacity = Math.max(0, transitionAlpha);
    if (transitionAlpha <= 0) {
      const tex = textures[STATE.currentView];
      if (tex) {
        frontMesh.material.map = tex;
        frontMesh.material.needsUpdate = true;
        backMesh.material.map = tex;
        backMesh.material.needsUpdate = true;
        const aspect = tex.image.width / tex.image.height;
        planeAspect = aspect;
        applyPlaneAspect();
      }
    }
    if (transitionAlpha <= -0.1) {
      frontMesh.material.opacity = 1;
      switching = false;
    }
  }

  // 装饰动画
  if (artifactGroup.userData.ring) artifactGroup.userData.ring.rotation.z += 0.002;
  if (artifactGroup.userData.points) artifactGroup.userData.points.rotation.y += 0.0006;

  renderer.render(scene, camera);
}

// ---------- 灯箱 ----------
function openLightbox() {
  const a = STATE.currentArtifact;
  if (!a || !a.images.length) return;
  STATE.lightboxIndex = STATE.currentView;
  updateLightbox();
  $('lightbox').classList.add('show');
}
function updateLightbox() {
  const a = STATE.currentArtifact;
  const img = a.images[STATE.lightboxIndex];
  $('lightboxContent').innerHTML = `<img class="${STATE.lightboxIndex === 0 && cutoutFor(a) ? 'is-cutout' : ''}" src="${STATE.lightboxIndex === 0 ? (cutoutFor(a) || img.display) : img.display}" alt="">`;
  $('lightboxCaption').textContent = `${a.name} — 视角 ${STATE.lightboxIndex + 1} / ${a.image_count}`;
}
function closeLightbox() { $('lightbox').classList.remove('show'); }
function navLightbox(dir) {
  const a = STATE.currentArtifact;
  STATE.lightboxIndex = (STATE.lightboxIndex + dir + a.image_count) % a.image_count;
  updateLightbox();
}

// ---------- 博物馆 / 语言切换 ----------
function updateMuseumUI() {
  const cfg = window.__MUSEUMS__ && window.__MUSEUMS__[STATE.museum];
  if (!cfg) return;
  const tr = window.I18N ? I18N.t.bind(I18N) : s => s;
  const setText = (el, zh, en) => {
    if (!el) return;
    const value = tr(I18N && I18N.lang === 'en' ? en : zh);
    el.textContent = value;
    el.dataset.zhOrig = zh;
  };
  setText(document.querySelector('.brand-cn'), cfg.brand.zh, cfg.brand.en);
  const be = document.querySelector('.brand-en');
  if (be) { be.textContent = cfg.brandEn; be.dataset.zhOrig = cfg.brandEn; }
  setText(document.getElementById('heroBadgeText'), cfg.badge.zh, cfg.badge.en);
  setText(document.getElementById('museumSwitchLabel'), cfg.name.zh, cfg.name.en);
  setText(document.getElementById('orbCaption'), cfg.orbCaption.zh, cfg.orbCaption.en);
  const toolAi = document.querySelector('.tool-ai .tool-text p');
  setText(toolAi, cfg.toolAi.zh, cfg.toolAi.en);
  document.querySelectorAll('.switch-option').forEach(b =>
    b.classList.toggle('active', b.dataset.museum === STATE.museum));
}

function switchMuseum(id) {
  if (!window.__MUSEUM_DATA__ || !window.__MUSEUM_DATA__[id] || id === STATE.museum) return;
  localStorage.setItem('heritage_museum', id);
  STATE.museum = id;
  const ds = window.__MUSEUM_DATA__[id];
  STATE.data = ds.artifacts;
  STATE.cutouts = Array.isArray(ds.cutouts) ? ds.cutouts : (ds.cutouts?.items || []);
  STATE.allArtifacts = STATE.data.artifacts;
  STATE.filtered = [...STATE.allArtifacts];
  STATE.category = '全部'; STATE.search = ''; STATE.sort = 'default';
  STATE.currentArtifact = null; STATE.currentView = 0;
  $('statCount').textContent = STATE.data.total;
  $('statImages').textContent = STATE.data.total_images || STATE.allArtifacts.reduce((n, a) => n + (a.image_count || 0), 0);
  $('searchInput').value = ''; $('clearSearch').classList.remove('show'); $('sortSelect').value = 'default';
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  $('homeView').classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  buildCategoryChips();
  renderGrid(true);
  updateMuseumUI();
  const cfg = window.__MUSEUMS__ && window.__MUSEUMS__[id];
  if (window.AIQA) { AIQA.setMuseum(cfg.name.zh, cfg.short.zh); AIQA.build(STATE.allArtifacts); }
  if (window.KG) KG.buildGraph(STATE.allArtifacts);
  if (window.Social) Social.setArtifacts(STATE.allArtifacts);
  if (window.Game) Game.reload(STATE.allArtifacts, STATE.cutouts);
  if (window.Enhance) Enhance.reload(STATE.allArtifacts, STATE.cutouts);
  if (window.I18N) I18N.apply(document.body);
  window.scrollTo(0, 0);
  showToast(I18N && I18N.lang === 'en' ? `Switched to ${cfg.name.en}` : `已切换至${cfg.name.zh}`);
}
window.switchMuseum = switchMuseum;

// ---------- 事件绑定 ----------
function bindEvents() {
  $('brandHome').addEventListener('click', backToHome);

  // 博物馆切换
  const mBtn = $('museumSwitchBtn'), mMenu = $('museumMenu');
  mBtn?.addEventListener('click', e => { e.stopPropagation(); mMenu.classList.toggle('open'); });
  mMenu?.querySelectorAll('.switch-option').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      mMenu.classList.remove('open');
      switchMuseum(btn.dataset.museum);
    });
  });
  document.addEventListener('click', e => {
    if (mMenu && !mMenu.contains(e.target) && e.target !== mBtn) mMenu.classList.remove('open');
  });
  window.addEventListener('langchange', updateMuseumUI);
  $('exploreBtn').addEventListener('click', () => $('gallerySection').scrollIntoView({ behavior: 'smooth' }));
  $('backBtn').addEventListener('click', backToHome);

  const searchInput = $('searchInput');
  searchInput.addEventListener('input', () => {
    STATE.search = searchInput.value;
    $('clearSearch').classList.toggle('show', !!searchInput.value);
    applyFilters();
  });
  $('clearSearch').addEventListener('click', () => {
    searchInput.value = ''; STATE.search = '';
    $('clearSearch').classList.remove('show');
    applyFilters();
  });
  $('sortSelect').addEventListener('change', e => { STATE.sort = e.target.value; applyFilters(); });
  $('loadMoreBtn').addEventListener('click', () => { STATE.displayCount += 30; renderGrid(false); });
  $('resetFilters').addEventListener('click', () => {
    STATE.search = ''; STATE.category = '全部';
    searchInput.value = ''; $('clearSearch').classList.remove('show');
    document.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.dataset.cat === '全部'));
    applyFilters();
  });

  // 3D 控制
  $('autoRotateBtn').addEventListener('click', () => {
    autoRotate = !autoRotate;
    $('autoRotateBtn').classList.toggle('active', autoRotate);
    showToast(autoRotate ? '已开启自动旋转' : '已关闭自动旋转');
  });
  $('resetViewBtn').addEventListener('click', () => {
    targetRotX = targetRotY = 0; velX = velY = 0; zoom = 1;
    showToast('视角已重置');
  });
  $('zoomInBtn').addEventListener('click', () => { zoom = Math.min(2.6, zoom + 0.2); });
  $('zoomOutBtn').addEventListener('click', () => { zoom = Math.max(0.5, zoom - 0.2); });
  $('fullViewBtn').addEventListener('click', () => openLightbox());
  $('fullscreenBtn').addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  });

  // 帮助
  $('helpBtn').addEventListener('click', () => $('helpModal').classList.add('show'));
  $('helpClose').addEventListener('click', () => $('helpModal').classList.remove('show'));
  $('helpModal').addEventListener('click', e => { if (e.target === $('helpModal')) $('helpModal').classList.remove('show'); });

  // 灯箱
  $('lightboxClose').addEventListener('click', closeLightbox);
  $('lightboxPrev').addEventListener('click', () => navLightbox(-1));
  $('lightboxNext').addEventListener('click', () => navLightbox(1));
  $('lightbox').addEventListener('click', e => { if (e.target === $('lightbox')) closeLightbox(); });

  // 键盘
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeLightbox(); $('helpModal').classList.remove('show'); }
    if ($('lightbox').classList.contains('show')) {
      if (e.key === 'ArrowLeft') navLightbox(-1);
      if (e.key === 'ArrowRight') navLightbox(1);
    }
  });
}

// 启动
window.addEventListener('DOMContentLoaded', init);
