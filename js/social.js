/* ============================================================
   social.js — 游客讨论区 + 收藏夹
   ============================================================ */

'use strict';

const Social = (() => {
  let allArtifacts = [];
  let currentSort = 'new';
  let currentTab = 'fav';
  let replyingTo = null;

  const AVATAR_COLORS = ['#3ce6d0', '#e9b872', '#a78bfa', '#f472b6', '#4a8fe7', '#4ade80'];

  function init(artifacts) {
    allArtifacts = artifacts;
    bindForum();
    bindFavorites();
    renderForum();
    renderFavorites();
    refreshFavBadge();
  }

  function setArtifacts(artifacts) {
    allArtifacts = artifacts || [];
    renderForum();
    renderFavorites();
    refreshFavBadge();
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function colorFor(name) {
    let h = 0;
    for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
    return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
  }

  function timeAgo(ts) {
    const diff = Date.now() - ts;
    if (diff < 60000) return '刚刚';
    if (diff < 3600e3) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 86400e3) return Math.floor(diff / 3600e3) + ' 小时前';
    if (diff < 86400e3 * 30) return Math.floor(diff / 86400e3) + ' 天前';
    return new Date(ts).toLocaleDateString('zh-CN');
  }

  // ---------- 讨论区 ----------
  function bindForum() {
    const nameInput = document.getElementById('forumName');
    const saved = Store.getNickname();
    if (saved && nameInput) nameInput.value = saved;

    const textarea = document.getElementById('forumText');
    textarea?.addEventListener('input', () => {
      const cc = document.getElementById('forumCharCount');
      if (cc) cc.textContent = `${textarea.value.length} / 500`;
    });

    document.getElementById('forumSubmit')?.addEventListener('click', submitPost);
    document.querySelectorAll('[data-fsort]').forEach(btn => {
      btn.addEventListener('click', () => {
        currentSort = btn.dataset.fsort;
        document.querySelectorAll('[data-fsort]').forEach(b => b.classList.toggle('active', b === btn));
        renderForum();
      });
    });
  }

  function submitPost() {
    const nameInput = document.getElementById('forumName');
    const textarea = document.getElementById('forumText');
    const text = textarea?.value.trim();
    if (!text) { if (window.showToast) showToast('请先写下你的想法'); textarea?.focus(); return; }
    const name = (nameInput?.value.trim() || '匿名游客').slice(0, 16);
    Store.setNickname(name);
    Store.addPost({
      id: 'p' + Date.now(), author: name, text, likes: 0, liked: false,
      ts: Date.now(), replies: [], mine: true
    });
    if (textarea) textarea.value = '';
    const cc = document.getElementById('forumCharCount');
    if (cc) cc.textContent = '0 / 500';
    renderForum();
    if (window.showToast) showToast('留言发布成功');
  }

  function renderForum() {
    const list = document.getElementById('forumList');
    if (!list) return;
    let posts = Store.getPosts();
    if (currentSort === 'hot') posts = [...posts].sort((a, b) => (b.likes + b.replies.length * 2) - (a.likes + a.replies.length * 2));
    else posts = [...posts].sort((a, b) => b.ts - a.ts);

    const countEl = document.getElementById('forumCount');
    if (countEl) countEl.textContent = posts.length;

    if (!posts.length) {
      list.innerHTML = '<div class="empty-state" style="padding:40px"><p>还没有留言，来抢个沙发吧</p></div>';
      return;
    }

    list.innerHTML = posts.map(p => {
      const color = colorFor(p.author);
      const repliesHtml = p.replies && p.replies.length ? `
        <div class="replies">
          ${p.replies.map((r, ri) => `<div class="reply"><b style="color:${colorFor(r.author)}">${esc(r.author)}</b><span>${esc(r.text)}</span> <button class="post-action like ${r.liked ? 'active' : ''}" data-reply-like="${p.id}" data-ri="${ri}" style="font-size:10px;margin-left:8px">♥ ${r.likes}</button></div>`).join('')}
        </div>` : '';
      return `
        <div class="forum-post" data-id="${p.id}">
          <div class="post-top">
            <div class="post-avatar" style="background:${color}">${esc(p.author.slice(0, 1))}</div>
            <div><div class="post-author">${esc(p.author)}</div><div class="post-time">${timeAgo(p.ts)}</div></div>
            ${p.mine ? `<button class="post-del" data-del="${p.id}">删除</button>` : ''}
          </div>
          <div class="post-text">${esc(p.text)}</div>
          <div class="post-actions">
            <button class="post-action like ${p.liked ? 'active' : ''}" data-like="${p.id}">♥ <span>${p.likes}</span></button>
            <button class="post-action" data-reply="${p.id}">💬 回复 (${(p.replies || []).length})</button>
          </div>
          ${repliesHtml}
          ${replyingTo === p.id ? `<div class="reply-form"><input type="text" placeholder="写下你的回复..." data-reply-input="${p.id}"><button data-reply-send="${p.id}">发送</button></div>` : ''}
        </div>`;
    }).join('');

    // 绑定事件
    list.querySelectorAll('[data-like]').forEach(b => b.addEventListener('click', () => {
      Store.togglePostLike(b.dataset.like); renderForum();
    }));
    list.querySelectorAll('[data-reply]').forEach(b => b.addEventListener('click', () => {
      replyingTo = b.dataset.reply; renderForum();
      const inp = list.querySelector(`[data-reply-input="${replyingTo}"]`);
      inp?.focus();
    }));
    list.querySelectorAll('[data-reply-send]').forEach(b => b.addEventListener('click', () => sendReply(b.dataset.replySend)));
    list.querySelectorAll('[data-reply-input]').forEach(inp => {
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') sendReply(inp.dataset.replyInput); });
    });
    list.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
      Store.deletePost(b.dataset.del); renderForum();
      if (window.showToast) showToast('留言已删除');
    }));
    list.querySelectorAll('[data-reply-like]').forEach(b => b.addEventListener('click', () => {
      Store.likeReply(b.dataset.replyLike, +b.dataset.ri); renderForum();
    }));
  }

  function sendReply(postId) {
    const inp = document.querySelector(`[data-reply-input="${postId}"]`);
    const text = inp?.value.trim();
    if (!text) return;
    const name = (document.getElementById('forumName')?.value.trim() || '匿名游客').slice(0, 16);
    Store.addReply(postId, { author: name, text, likes: 0, liked: false });
    replyingTo = null;
    renderForum();
    if (window.showToast) showToast('回复成功');
  }

  // ---------- 收藏夹 ----------
  function bindFavorites() {
    document.querySelectorAll('[data-ftab]').forEach(btn => {
      btn.addEventListener('click', () => {
        currentTab = btn.dataset.ftab;
        document.querySelectorAll('[data-ftab]').forEach(b => b.classList.toggle('active', b === btn));
        renderFavorites();
      });
    });
  }

  function renderFavorites() {
    const grid = document.getElementById('favoritesGrid');
    const empty = document.getElementById('favEmpty');
    if (!grid) return;
    let ids;
    if (currentTab === 'fav') ids = Store.getFavorites();
    else ids = Object.keys(Store.getLikes());

    const items = ids.map(id => allArtifacts.find(a => a.id === id)).filter(Boolean);
    const favCount = Store.getFavorites().length;
    const likeCount = Object.keys(Store.getLikes()).length;
    const ftc = document.getElementById('favTabCount'), ltc = document.getElementById('likeTabCount');
    if (ftc) ftc.textContent = favCount;
    if (ltc) ltc.textContent = likeCount;

    if (!items.length) {
      grid.innerHTML = '';
      if (empty) {
        empty.style.display = 'block';
        empty.querySelector('p:first-of-type').textContent = currentTab === 'fav' ? '还没有收藏任何文物' : '还没有点赞任何文物';
      }
      return;
    }
    if (empty) empty.style.display = 'none';
    grid.innerHTML = items.map(a => `
      <div class="fav-item" data-id="${a.id}">
        ${a.images[0] ? `<img src="${a.images[0].thumb}" alt="">` : '<div style="height:150px;display:flex;align-items:center;justify-content:center;font-size:40px;color:var(--text-dim)">◇</div>'}
        <div class="fi-name" title="${esc(a.name)}">${esc(a.name)}</div>
        <button class="fav-remove" data-remove="${a.id}" title="移除">×</button>
      </div>`).join('');

    grid.querySelectorAll('.fav-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (e.target.closest('.fav-remove')) return;
        if (window.openArtifactById) openArtifactById(item.dataset.id);
      });
    });
    grid.querySelectorAll('[data-remove]').forEach(btn => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.remove;
      if (currentTab === 'fav') Store.removeFavorite(id);
      else { const likes = Store.getLikes(); delete likes[id]; localStorage.setItem('ganbo_likes', JSON.stringify(likes)); }
      renderFavorites(); refreshFavBadge();
      if (window.showToast) showToast('已移除');
    }));
  }

  function refreshFavBadge() {
    const badge = document.getElementById('favBadge');
    if (!badge) return;
    const n = Store.getFavorites().length;
    badge.textContent = n;
    badge.style.display = n ? 'block' : 'none';
  }

  return { init, setArtifacts, renderForum, renderFavorites, refreshFavBadge };
})();

window.Social = Social;
window.refreshFavBadge = Social.refreshFavBadge;
