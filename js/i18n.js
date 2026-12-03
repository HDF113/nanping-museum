/* ============================================================
   i18n.js — 中英文切换（界面文案）
   ============================================================ */
'use strict';

const I18N = (() => {
  const KEY = 'heritage_lang';
  let lang = localStorage.getItem(KEY) || 'zh';

  const DICT = {
    // 导航
    'AI 助手': 'AI Guide', '知识图谱': 'Knowledge Graph', '讨论区': 'Forum',
    '文物游戏': 'Culture Quiz', '收藏夹': 'Favorites',
    '返回展厅': 'Back to Gallery', '三维数字展厅 · 在线': '3D Gallery · Online',
    // Hero
    '南平市博物馆 · 传统文脉数字化': 'Nanping Municipal Museum · Digital Heritage',
    '甘肃省博物馆 · 传统文脉数字化': 'Gansu Provincial Museum · Digital Heritage',
    '穿越千年': 'Across a Thousand Years', '触手可及的文明': 'Civilization at Your Fingertips',
    '以三维数字技术重现珍贵文物，让每一件藏品都能被自由旋转、细致观察。': 'Precious artifacts recreated in 3D — rotate, zoom and examine every detail.',
    '指尖轻触，跨越时空，与历史面对面。': 'A simple touch bridges time and brings you face to face with history.',
    '件珍贵藏品': 'Artifacts', '幅高清影像': 'HD Images', '自由视角观测': 'Free-angle Viewing',
    '开始探索': 'Start Exploring', '点击文物进入详情': 'Click the artifact for details',
    '南博典藏精品': 'NPM Collection Highlights', '甘博典藏精品': 'GSM Collection Highlights',
    '向下滚动探索': 'Scroll to explore',
    // 快捷区
    '精选珍品 · 三维细览': 'Featured Treasures · 3D View',
    '进入三维展厅': 'Enter 3D Gallery', '探索工具': 'Explore Tools',
    'AI 数字讲解员': 'AI Digital Docent', '关于南博，有问必答': 'Ask anything about NPM',
    '关于甘博，有问必答': 'Ask anything about GSM',
    '文物知识图谱': 'Artifact Knowledge Graph', '探索文物之间的关联': 'Explore connections between artifacts',
    '游客讨论区': 'Visitor Forum', '分享你的观展心得': 'Share your visiting experience',
    '语音导览': 'Audio Guide', '让文物开口讲故事': 'Let artifacts tell their stories',
    '文物知识挑战': 'Culture Quiz', '闯关识物，赢取达人称号': 'Level up and become a culture master',
    '上一件': 'Previous', '下一件': 'Next', '珍贵文物': 'Precious artifact',
    // 展厅
    '数字藏品展厅': 'Digital Collection Gallery',
    '选择一件文物，开启沉浸式三维探索之旅': 'Select an artifact and begin an immersive 3D journey',
    '搜索文物名称、年代、材质...': 'Search name, era, material...',
    '件藏品': 'artifacts', '全部': 'All', '瓷器': 'Porcelain', '书画': 'Painting & Calligraphy',
    '玉器': 'Jade', '青铜器': 'Bronze', '其他藏品': 'Others',
    '陶瓷器': 'Ceramics', '书画文献': 'Paintings & Documents', '玉石器': 'Jade Ware',
    '木雕泥塑': 'Wood & Clay Sculpture', '金银器': 'Gold & Silver', '织锦刺绣': 'Textiles',
    '石刻碑刻': 'Stone Carvings', '其他': 'Others',
    '默认排序': 'Default order', '影像最多': 'Most images', '名称排序': 'By name', '随机排列': 'Random',
    '加载更多藏品 ': 'Load more artifacts ', '重置筛选': 'Reset filters',
    '没有找到匹配的藏品': 'No matching artifacts', '试试其他关键词或重置筛选': 'Try another keyword or reset filters',
    // 详情
    '三维细览': '3D Close-up', '自动旋转': 'Auto rotate', '重置视角': 'Reset view',
    '放大': 'Zoom in', '缩小': 'Zoom out', '全屏查看': 'Full screen', '语音播报介绍': 'Read aloud',
    '拖拽旋转 · 滚轮缩放 · 双击全屏': 'Drag to rotate · Scroll to zoom · Double-click for full screen',
    '文物影像加载中...': 'Loading artifact images...', '暂无介绍文字': 'No description available',
    '数字档案': 'Digital Archive', '藏品编号': 'Archive No.', '影像数量': 'Images',
    '介绍': 'Introduction', '相关推荐': 'Related Artifacts', '点赞': 'Like', '收藏': 'Favorite',
    '已收藏': 'Favorited', '转发': 'Share', '朗读': 'Read', '已加入收藏夹': 'Added to favorites',
    '已取消收藏': 'Removed from favorites', '已点赞': 'Liked', '已取消点赞': 'Unliked',
    '已开启自动旋转': 'Auto rotation on', '已关闭自动旋转': 'Auto rotation off',
    '视角已重置': 'View reset', '信息': 'Info', '暂无更多元数据': 'No more details',
    // AI
    '知识库': 'Knowledge Base', '结构化文档': 'Structured Docs', '知识实体': 'Knowledge Entities',
    '输入你的问题，例如：宋茶洋窑青白釉瓷碗有什么特点？': 'Ask a question, e.g. What are the features of this Song bowl?',
    '清空对话': 'Clear chat', '知识库尚未就绪。': 'Knowledge base is not ready.',
    '知识库已就绪': 'Knowledge base ready',
    '南博 · 数字讲解员': 'NPM · Digital Docent', '甘博 · 数字讲解员': 'GSM · Digital Docent',
    '快捷提问': 'Quick Questions', '知识库状态': 'Knowledge Base',
    '南博有多少件藏品？': 'How many artifacts does NPM have?',
    '甘博有多少件藏品？': 'How many artifacts does GSM have?',
    '有哪些珍贵文物？': 'Which artifacts are precious?',
    '有哪些国宝级文物？': 'Which artifacts are national treasures?',
    '介绍一下宋代瓷器': 'Introduce Song dynasty porcelain',
    '介绍一下陶瓷器': 'Introduce ceramics',
    '玉器类藏品有哪些？': 'Which jade artifacts are there?',
    '玉石器藏品有哪些？': 'Which jade artifacts are there?',
    '青铜器有哪些？': 'Which bronze artifacts are there?',
    // 图谱
    '重新布局': 'Rearrange', '适配视图': 'Fit view',
    // 讨论区
    '你的昵称（选填）': 'Your name (optional)',
    '分享你对某件文物或本次展览的看法...': 'Share your thoughts about an artifact or the exhibition...',
    '发布留言': 'Post comment', '全部讨论': 'All discussions', '最新': 'Latest', '最热': 'Popular',
    '请先写下你的想法': 'Please write something first', '留言发布成功': 'Comment posted',
    '回复': 'Reply', '删除': 'Delete', '匿名游客': 'Anonymous visitor',
    // 收藏夹
    '还没有收藏任何文物': 'No favorites yet', '在文物详情页点击「收藏」即可添加': 'Tap Favorite on an artifact page to add it',
    // 游戏
    'CULTURE QUIZ': 'CULTURE QUIZ', '闯关识文物，赢取文博达人称号': 'Challenge yourself and become a culture master',
    '最高分': 'Best Score', '已通关': 'Cleared', '开始 →': 'Start →',
    '看图识物': 'Identify the Artifact', '观察文物图片，选出正确的文物名称': 'Look at the artifact and choose its name',
    '按名选图': 'Match Name to Image', '根据文物名称，选出对应的文物图片': 'Choose the correct image for the artifact name',
    '文物归类': 'Classify Artifact', '判断文物属于哪个类别': 'Which category does the artifact belong to?',
    '连线匹配': 'Pair Matching', '将文物图片与名称一一配对': 'Match each image with its name',
    '知识问答': 'Knowledge Quiz', '关于文物年代、材质、背景的知识挑战': 'Questions about era, material and background',
    '年代排序': 'Chronological Order', '按年代从早到晚排列文物': 'Put artifacts in chronological order',
    '材质探秘': 'Material Detective', '观察文物，判断它的材质类别': 'Identify the material of the artifact',
    '细节放大镜': 'Detail Zoom', '观察局部特写，猜出文物名称': 'Guess the artifact from a close-up detail',
    '真假鉴定': 'True or False', '找出描述中不符合文物的一项': 'Find the statement that is NOT correct',
    '名称填空': 'Name Completion', '补全文物名称中缺失的字': 'Fill in the missing characters of the name',
    '记忆翻牌': 'Memory Flip', '翻开卡片，配对称量与名称': 'Flip cards to match images and names',
    '同类找异': 'Odd One Out', '找出与其他三件不同类别的文物': 'Find the artifact from a different category',
    '关 · 每题 10 分': 'levels · 10 pts each', '关 · 每题 20 分': 'levels · 20 pts each',
    '退出': 'Quit', '关卡': 'Level', '得分': 'Score', '连击': 'Combo',
    '挑战完成！': 'Challenge Complete!', '本次得分': 'Score', '正确': 'Correct',
    '总题数': 'Total', '正确率': 'Accuracy', '最高连击': 'Best Combo',
    '再来一次': 'Try Again', '返回游戏首页': 'Back to Quiz Home',
    '文博大师！': 'Culture Master!', '表现出色！': 'Great Job!', '继续加油！': 'Keep Going!', '再接再厉！': 'Try Again!',
    '挑战完成': 'Challenge Complete',
    '请观察下方文物，选出它的正确名称': 'Observe the artifact and select its correct name',
    '请从下方选出与名称对应的文物图片': 'Select the image matching this name',
    '这件文物属于哪个类别？': 'Which category does this artifact belong to?',
    '文物知识挑战': 'Culture Quiz',
    '点击左侧图片，再点击右侧对应名称完成配对（共 4 组）': 'Click an image, then its matching name (4 pairs)',
    '文物图片': 'Artifact Image', '文物名称': 'Artifact Name',
    '按年代从早到晚依次点击文物': 'Click artifacts from earliest to latest',
    '这件文物的材质是？': 'What is this artifact made of?',
    '这是哪件文物的局部特写？': 'Which artifact is this close-up from?',
    '下列关于这件文物的描述，哪一项是错误的？': 'Which statement about this artifact is INCORRECT?',
    '请补全文物名称': 'Complete the artifact name',
    '点击卡片翻面，找出图片与名称的配对': 'Flip cards to match images with names',
    '找出与其他三件类别不同的文物': 'Find the artifact of a different category',
    '回答正确！': 'Correct!', '回答错误，正确答案是：': 'Incorrect. The answer is: ',
    '配对正确！': 'Correct match!', '配对错误，请再试一次': 'Wrong pair, try again',
    '本组全部配对完成！': 'All pairs matched!', '请先点击左侧的文物图片': 'Select an image on the left first',
    '题库生成失败，请刷新重试': 'Failed to build questions, please refresh',
    '确定退出当前挑战吗？': 'Quit the current challenge?',
    '按年代从早到晚': 'Earliest to latest',
    '年代': 'Era', '材质': 'Material', '属于哪个年代？': 'belongs to which era?',
    '的材质是？': 'is made of?', '朝': ' dynasty',
    '点击卡片翻面，找出图片与名称的配对': 'Flip cards to match images with names',
    // 通用
    '关闭': 'Close', '放大': 'Zoom in', '缩小': 'Zoom out', '适配视图': 'Fit view',
    '当前浏览器不支持语音播报': 'Speech is not supported in this browser',
    '语音播报设置': 'Voice Settings', '语速': 'Speed', '音调': 'Pitch',
    '慢': 'Slow', '正常': 'Normal', '快': 'Fast',
    '正在播报': 'Speaking', '暂停/继续': 'Pause / Resume', '停止': 'Stop',
    '切换博物馆 / Switch museum': 'Switch museum / 切换博物馆',
    '中 / EN': 'EN / 中', '切换语言 / Switch language': 'Switch language / 切换语言',
    '使用帮助': 'Help', '全屏模式': 'Fullscreen', '语音播报设置': 'Voice settings',
  };

  function t(s) {
    if (lang === 'zh' || s == null) return s;
    return DICT[String(s)] || s;
  }

  function isLeaf(el) {
    return !Array.from(el.children).some(c => c.tagName !== 'SVG' && c.tagName !== 'PATH');
  }

  function applyOnce(root) {
    if (lang === 'zh') return;
    const nodes = (root || document).querySelectorAll('*');
    nodes.forEach(el => {
      if (el.dataset && el.dataset.i18nSkip) return;
      if (el.closest && el.closest('[data-i18n-skip]')) return;
      const ph = el.getAttribute && el.getAttribute('placeholder');
      if (ph && DICT[ph]) {
        if (el.dataset.phOrig === undefined) el.dataset.phOrig = ph;
        el.setAttribute('placeholder', t(ph));
      }
      const title = el.getAttribute && el.getAttribute('title');
      if (title && DICT[title]) {
        if (el.dataset.titleOrig === undefined) el.dataset.titleOrig = title;
        el.setAttribute('title', t(title));
      }
      // 混合内容（文字 + <br> / 图标 / 子标签）
      if (!isLeaf(el)) {
        Array.from(el.childNodes).forEach((node, idx) => {
          if (node.nodeType !== 3) return;
          const k0 = node.textContent.trim();
          if (!k0 || !DICT[k0]) return;
          const dk = 'zhOrigMix' + idx;
          if (el.dataset[dk] === undefined) el.dataset[dk] = node.textContent;
          node.textContent = node.textContent.replace(k0, t(k0));
        });
        return;
      }
      const raw = el.dataset.zhOrig !== undefined ? el.dataset.zhOrig : el.textContent;
      if (!raw || !raw.trim()) return;
      const key = raw.trim();
      if (DICT[key]) {
        if (el.dataset.zhOrig === undefined) el.dataset.zhOrig = raw;
        el.textContent = raw.replace(key, t(key));
      }
    });
  }

  let obs = null, obsTimer = null;
  function observe() {
    if (obs) return;
    obs = new MutationObserver(() => {
      if (applying) return;
      clearTimeout(obsTimer);
      obsTimer = setTimeout(() => applyOnce(document.body), 80);
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  let applying = false;
  function setLang(next) {
    lang = next === 'en' ? 'en' : 'zh';
    localStorage.setItem(KEY, lang);
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    applying = true;
    if (lang === 'zh') {
      document.querySelectorAll('[data-zh-orig]').forEach(el => {
        el.textContent = el.dataset.zhOrig;
      });
      document.querySelectorAll('[data-ph-orig]').forEach(el => el.setAttribute('placeholder', el.dataset.phOrig));
      document.querySelectorAll('[data-title-orig]').forEach(el => el.setAttribute('title', el.dataset.titleOrig));
      document.querySelectorAll('*').forEach(el => {
        Array.from(el.attributes || []).forEach(attr => {
          if (!attr.name.startsWith('data-zh-orig-mix')) return;
          const idx = +attr.name.replace('data-zh-orig-mix', '');
          const node = el.childNodes[idx];
          if (node && node.nodeType === 3) node.textContent = attr.value;
        });
      });
    } else {
      applyOnce(document.body);
    }
    applying = false;
    const btn = document.getElementById('langSwitchBtn');
    if (btn) btn.textContent = lang === 'en' ? 'EN / 中' : '中 / EN';
    window.dispatchEvent(new CustomEvent('langchange', { detail: { lang } }));
  }

  function init() {
    observe();
    if (lang === 'en') setLang('en');
    document.getElementById('langSwitchBtn')?.addEventListener('click', () => setLang(lang === 'en' ? 'zh' : 'en'));
  }

  return { init, setLang, apply: applyOnce, t, get lang() { return lang; }, dict: DICT };
})();

window.I18N = I18N;
window.T = I18N.t;
