/* ============================================================
   ai-qa.js — 基于本地知识库的文物问答系统
   检索式问答：中文分词 + TF-IDF 相似度 + 意图识别 + 答案生成
   ============================================================ */

'use strict';

const AIQA = (() => {
  let docs = [];          // 文档：每件文物一个
  let inverted = new Map(); // 倒排索引 term -> [{docIdx, tf}]
  let df = new Map();      // 文档频率
  let termFreqOverall = new Map();
  let categoryIndex = new Map();
  let eraIndex = new Map();
  let levelIndex = new Map();
  let materialIndex = new Map();
  let built = false;
  let museumName = '南平市博物馆';
  let museumShort = '南博';

  // 领域停用词
  const STOP = new Set(['的', '了', '是', '在', '和', '与', '有', '吗', '呢', '吧', '啊', '这', '那', '我', '你', '他', '请', '问', '一下', '什么', '怎么', '哪些', '哪个', '多少', '介绍', '关于', '能否', '可以', '告诉', '说说', '讲解', '请问', '我想', '知道', '藏品', '文物', '南博', '南平市', '博物馆']);

  // ---------- 中文分词：二元 + 词典 ----------
  function tokenize(text) {
    text = String(text || '').toLowerCase().replace(/[^\u4e00-\u9fa5a-z0-9]/g, ' ');
    const segments = text.split(/\s+/).filter(Boolean);
    const terms = [];
    segments.forEach(seg => {
      if (/^[a-z0-9]+$/.test(seg)) { if (seg.length > 1) terms.push(seg); return; }
      // 单字（过滤停用词）
      for (let i = 0; i < seg.length; i++) {
        const ch = seg[i];
        if (!STOP.has(ch) && ch.length) terms.push(ch);
      }
      // 二元组
      for (let i = 0; i < seg.length - 1; i++) {
        const bg = seg.slice(i, i + 2);
        if (!STOP.has(bg)) terms.push(bg);
      }
      // 三元组（增强专名识别）
      for (let i = 0; i < seg.length - 2; i++) {
        terms.push(seg.slice(i, i + 3));
      }
    });
    return terms;
  }

  // ---------- 构建知识库 ----------
  function build(artifacts) {
    // 切换博物馆后重新构建索引
    docs = []; inverted = new Map(); df = new Map(); termFreqOverall = new Map();
    categoryIndex = new Map(); eraIndex = new Map(); levelIndex = new Map(); materialIndex = new Map();
    built = false;
    docs = artifacts.map((a, idx) => {
      const meta = a.meta || {};
      const fullText = [a.name, a.era, meta['分类'], meta['材质/类别'], meta['尺寸'], meta['级别'], a.intro, a.detail].filter(Boolean).join(' ');
      const d = {
        idx, id: a.id, name: a.name, a,
        era: a.era || '', category: a.category || '', level: meta['级别'] || '',
        material: meta['材质/类别'] || '', intro: a.intro || '', detail: a.detail || '',
        tokens: tokenize(fullText)
      };
      // 分类/年代/级别/材质倒排
      indexBy(categoryIndex, d.category, idx);
      indexBy(eraIndex, d.era, idx);
      indexBy(levelIndex, d.level, idx);
      indexBy(materialIndex, d.material, idx);
      return d;
    });

    // 构建倒排索引
    docs.forEach(d => {
      const tf = new Map();
      d.tokens.forEach(t => tf.set(t, (tf.get(t) || 0) + 1));
      tf.forEach((count, term) => {
        if (!inverted.has(term)) inverted.set(term, []);
        inverted.get(term).push({ docIdx: d.idx, tf: count });
        df.set(term, (df.get(term) || 0) + 1);
        termFreqOverall.set(term, (termFreqOverall.get(term) || 0) + count);
      });
      d.tf = tf;
    });
    built = true;
    if (document.getElementById('kbDocs')) document.getElementById('kbDocs').textContent = docs.length;
    if (document.getElementById('kbEntities')) document.getElementById('kbEntities').textContent = inverted.size + '+';
    const status = document.getElementById('kbStatus');
    if (status) {
      const ready = window.T ? T('知识库已就绪') : '知识库已就绪';
      const unit = window.T ? T('件藏品') : '件藏品';
      status.textContent = `${ready} · ${docs.length} ${unit}`;
      status.dataset.zhOrig = `知识库已就绪 · ${docs.length} 件藏品`;
    }
  }

  function indexBy(map, key, idx) {
    if (!key) return;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(idx);
  }

  // ---------- 意图识别 ----------
  function detectIntent(q) {
    // 统计类（询问馆藏总量）
    if (/多少件|多少藏品|几个|数量|总数|一共有多少|总共有多少|收录多少/.test(q)) return 'count';

    // 检查问题里是否命中了某个具体文物名 —— 命中则优先走文物检索
    let hitArtifact = false;
    for (const d of docs) {
      if (d.name.length >= 2 && q.includes(d.name)) { hitArtifact = true; break; }
    }
    if (hitArtifact) return 'search';

    // 国宝/级别
    if (/国宝|一级文物|哪些.*级别/.test(q)) return 'level';
    // 分类（仅当以"有哪些/什么"列举类目语境，且不是泛泛的"分类"二字）
    if (/哪些|什么|列举|都有/.test(q)) {
      for (const cat of categoryIndex.keys()) {
        if (q.includes(cat)) return { type: 'category', value: cat };
      }
      // 年代：要求问题里出现具体的年代词且带"有哪些"语境
      for (const era of eraIndex.keys()) {
        if (era && era.length >= 2 && era !== '年代不详' && q.includes(era)) return { type: 'era', value: era };
      }
      // 材质
      for (const mat of materialIndex.keys()) {
        if (mat && mat.length >= 2 && q.includes(mat)) return { type: 'material', value: mat };
      }
    }
    return 'search';
  }

  // ---------- TF-IDF 检索 ----------
  function search(query, topN = 5) {
    const qTerms = tokenize(query).filter(t => !STOP.has(t));
    if (!qTerms.length) return [];
    const N = docs.length;
    const scores = new Map();

    qTerms.forEach(term => {
      const postings = inverted.get(term);
      if (!postings) return;
      const idf = Math.log(1 + N / (1 + (df.get(term) || 0)));
      // 罕见词权重更高
      postings.forEach(p => {
        const tfWeight = 1 + Math.log(p.tf);
        const boost = term.length >= 3 ? 1.6 : (term.length === 2 ? 1.15 : 0.7);
        const add = idf * tfWeight * boost;
        scores.set(p.docIdx, (scores.get(p.docIdx) || 0) + add);
      });
    });

    // 名称精确匹配大幅加权
    docs.forEach(d => {
      if (query.includes(d.name) || d.name.includes(query.replace(/[的了吗呢？?]/g, ''))) {
        scores.set(d.idx, (scores.get(d.idx) || 0) + 50);
      } else {
        // 名称部分匹配
        for (let len = 2; len <= Math.min(6, d.name.length); len++) {
          if (query.includes(d.name.slice(0, len))) {
            scores.set(d.idx, (scores.get(d.idx) || 0) + 4 * len);
            break;
          }
        }
      }
    });

    return [...scores.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, topN)
      .map(([idx, score]) => ({ doc: docs[idx], score }));
  }

  // ---------- 答案生成 ----------
  function generateAnswer(query) {
    if (!built) return { text: '知识库尚未就绪。', refs: [] };
    const q = query.trim();
    const intent = detectIntent(q);

    // 统计意图
    if (intent === 'count') {
      const total = docs.length;
      const imgCount = docs.reduce((s, d) => s + (d.a.image_count || 0), 0);
      const cats = [...categoryIndex.entries()].map(([k, v]) => `${k}${v.length}件`).join('、');
      return {
        text: `${museumName}传统文脉数字化演示系统目前共收录 ${total} 件馆藏文物，配套 ${imgCount} 幅影像资料。\n\n藏品涵盖多个类别：${cats}。您可以点击分类标签或使用知识图谱进一步探索。`,
        refs: pickRefs([0, 3, 11, 36].filter(i => docs[i]).map(i => docs[i]), 4)
      };
    }

    // 级别意图
    if (intent === 'level' && /国宝|一级/.test(q)) {
      const list = docs.filter(d => /国宝|一级/.test(d.level));
      const sample = list.slice(0, 10);
      return {
        text: `馆内标注为「国宝级 / 一级」的藏品约有 ${list.length} 件，以下是其中部分代表：\n\n${sample.map(d => `· ${d.name}（${d.era || '年代不详'}）`).join('\n')}\n\n这些文物是${museumName}馆藏的代表，点击卡片可查看详细介绍与三维展示。`,
        refs: pickRefs(sample, 6)
      };
    }

    // 分类意图
    if (typeof intent === 'object' && intent.type === 'category') {
      const list = (categoryIndex.get(intent.value) || []).map(i => docs[i]);
      const sample = list.slice(0, 10);
      return {
        text: `「${intent.value}」类藏品共 ${list.length} 件。以下是部分代表：\n\n${sample.map(d => `· ${d.name}（${d.era || '年代不详'}）`).join('\n')}\n\n您可以点击右侧卡片进入三维展厅，自由旋转观察细节。`,
        refs: pickRefs(sample, 6)
      };
    }

    // 年代意图
    if (typeof intent === 'object' && intent.type === 'era' && /有哪些|什么|哪些/.test(q)) {
      const list = (eraIndex.get(intent.value) || []).map(i => docs[i]);
      const sample = list.slice(0, 10);
      return {
        text: `馆内属于「${intent.value}」时期的藏品共 ${list.length} 件，例如：\n\n${sample.map(d => `· ${d.name}`).join('\n')}\n\n点击卡片可查看这些文物的三维展示与详细档案。`,
        refs: pickRefs(sample, 6)
      };
    }

    // 材质意图
    if (typeof intent === 'object' && intent.type === 'material' && /有哪些|哪些/.test(q)) {
      const list = (materialIndex.get(intent.value) || []).map(i => docs[i]);
      const sample = list.slice(0, 10);
      return {
        text: `材质为「${intent.value}」的藏品共 ${list.length} 件，例如：\n\n${sample.map(d => `· ${d.name}（${d.era || '年代不详'}）`).join('\n')}`,
        refs: pickRefs(sample, 6)
      };
    }

    // 通用检索
    const results = search(q, 5);
    if (!results.length || results[0].score < 1.5) {
      return {
        text: `抱歉，我在知识库中暂时没有找到与「${q}」高度相关的内容。\n\n您可以尝试询问具体文物名称（如「宋茶洋窑青白釉高圈足葵口瓷碗」）、年代（如「宋代文物」）、类别（如「瓷器」）或材质，我会为您检索对应档案。`,
        refs: []
      };
    }

    const top = results[0].doc;
    const isExact = q.includes(top.name) || top.name.includes(q.replace(/[的了吗呢？?介绍说说]/g, ''));
    let text;
    if (isExact && /年代|时期|什么时候|哪个朝代/.test(q)) {
      text = `${top.name}，${top.era || '年代不详'}。\n\n${top.intro || top.detail || ''}`;
    } else if (isExact && /介绍|说说|讲讲|什么|怎样|如何|价值|特点/.test(q)) {
      text = `${top.name}（${top.era || '年代不详'}，${top.material || top.category || '藏品'}）\n\n${top.intro || ''}\n\n${top.detail && top.detail !== top.intro ? '【详细内容】\n' + top.detail : ''}`;
    } else if (isExact) {
      text = `为您找到「${top.name}」的档案：\n\n年代：${top.era || '不详'}\n类别：${top.category || '藏品'}\n材质：${top.material || '不详'}\n${top.level ? '级别：' + top.level + '\n' : ''}\n${(top.intro || top.detail || '').slice(0, 300)}`;
    } else {
      // 多结果概览
      text = `根据知识库检索，与「${q}」最相关的文物有以下几件：\n\n${results.slice(0, 4).map((r, i) => `${i + 1}. ${r.doc.name}（${r.doc.era || '年代不详'}）— ${(r.doc.intro || '').slice(0, 60)}…`).join('\n')}\n\n点击卡片可查看完整档案或继续提问。`;
    }
    return { text, refs: pickRefs(results.map(r => r.doc), Math.min(4, results.length)) };
  }

  function pickRefs(docsList, n) {
    return docsList.filter(Boolean).slice(0, n).map(d => d.a);
  }

  // ---------- 渲染到聊天界面 ----------
  function appendMessage(role, html, refs) {
    const chat = document.getElementById('aiChat');
    if (!chat) return;
    const wrap = document.createElement('div');
    wrap.className = 'ai-msg ' + role;
    const avatar = role === 'bot' ? '<div class="msg-avatar">文</div>' : '<div class="msg-avatar">我</div>';
    const plain = html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    let refsHtml = '';
    if (refs && refs.length) {
      refsHtml = '<div class="ai-refs">' + refs.map(a => `
        <div class="ai-ref-card" data-id="${a.id}">
          ${a.images[0] ? `<img src="${a.images[0].thumb}" alt="">` : ''}
          <span>${esc(a.name)}</span>
        </div>`).join('') + '</div>';
    }
    wrap.innerHTML = avatar + `<div class="msg-content"><div class="msg-bubble">${html}</div>${refsHtml}<div class="msg-actions"><button class="msg-voice" title="朗读此回答">🔊 朗读</button></div></div>`;
    chat.appendChild(wrap);
    // 绑定
    wrap.querySelectorAll('.ai-ref-card').forEach(c => {
      c.addEventListener('click', () => { if (window.openArtifactById) openArtifactById(c.dataset.id); });
    });
    wrap.querySelector('.msg-voice')?.addEventListener('click', () => {
      Voice.speak(plain, { label: 'AI 讲解' });
    });
    chat.scrollTop = chat.scrollHeight;
  }

  function ask(query) {
    query = String(query || '').trim();
    if (!query) return;
    appendMessage('user', esc(query));
    const chat = document.getElementById('aiChat');
    // 思考动画
    const typing = document.createElement('div');
    typing.className = 'ai-msg bot';
    typing.innerHTML = '<div class="msg-avatar">文</div><div class="msg-content"><div class="msg-bubble"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span></div></div>';
    chat?.appendChild(typing);
    if (chat) chat.scrollTop = chat.scrollHeight;

    setTimeout(() => {
      typing?.remove();
      const ans = generateAnswer(query);
      appendMessage('bot', esc(ans.text).replace(/\n/g, '<br>'), ans.refs);
    }, 450 + Math.random() * 350);
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function clear() {
    const chat = document.getElementById('aiChat');
    if (chat) chat.innerHTML = `<div class="ai-msg bot"><div class="msg-avatar">文</div><div class="msg-content"><div class="msg-bubble">对话已清空。我是南博数字讲解员，有什么关于文物的问题尽管问我吧！</div><div class="msg-actions"><button class="msg-voice">🔊 朗读</button></div></div></div>`;
  }

  function setMuseum(name, short) {
    museumName = name || '南平市博物馆';
    museumShort = short || '南博';
    const title = document.querySelector('.ai-side-head h3');
    if (title) { title.textContent = `${museumShort} · 数字讲解员`; title.dataset.zhOrig = title.textContent; }
    const prompts = document.getElementById('aiPrompts');
    if (prompts) {
      const list = museumShort === '甘博'
        ? ['甘博有多少件藏品？', '有哪些国宝级文物？', '介绍一下陶瓷器', '玉石器藏品有哪些？', '青铜器有哪些？']
        : ['南博有多少件藏品？', '有哪些珍贵文物？', '介绍一下宋代瓷器', '玉器类藏品有哪些？', '青铜器有哪些？'];
      prompts.innerHTML = list.map(x => `<button>${x}</button>`).join('');
      prompts.querySelectorAll('button').forEach(b => b.addEventListener('click', () => ask(b.textContent)));
    }
    clear();
  }

  return { build, ask, generateAnswer, search, clear, setMuseum, isBuilt: () => built };
})();

window.AIQA = AIQA;
