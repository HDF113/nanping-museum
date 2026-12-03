/* ============================================================
   store.js — 本地持久化存储（收藏/点赞/讨论/设置）
   ============================================================ */

'use strict';

const Store = (() => {
  const PREFIX = 'ganbo_';
  const KEY_FAVS = PREFIX + 'favorites';
  const KEY_LIKES = PREFIX + 'likes';
  const KEY_POSTS = PREFIX + 'posts';
  const KEY_NAME = PREFIX + 'nickname';
  const KEY_VOICE = PREFIX + 'voice_setting';

  function read(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) { return fallback; }
  }
  function write(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  // 收藏
  function getFavorites() { return read(KEY_FAVS, []); }
  function isFavorite(id) { return getFavorites().includes(id); }
  function toggleFavorite(id) {
    const list = getFavorites();
    const i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1); else list.push(id);
    write(KEY_FAVS, list);
    return list.includes(id);
  }
  function removeFavorite(id) {
    const list = getFavorites().filter(x => x !== id);
    write(KEY_FAVS, list);
  }

  // 点赞
  function getLikes() { return read(KEY_LIKES, {}); }
  function isLiked(id) { return !!getLikes()[id]; }
  function toggleLike(id) {
    const likes = getLikes();
    if (likes[id]) delete likes[id]; else likes[id] = Date.now();
    write(KEY_LIKES, likes);
    return !!likes[id];
  }
  function likeCountFor(id, base) {
    return (base || 0) + (isLiked(id) ? 1 : 0);
  }

  // 讨论区
  function getPosts() { return read(KEY_POSTS, null) || seedPosts(); }
  function savePosts(posts) { write(KEY_POSTS, posts); }
  function addPost(post) {
    const posts = getPosts();
    posts.unshift(post);
    savePosts(posts);
    return post;
  }
  function deletePost(id) {
    savePosts(getPosts().filter(p => p.id !== id));
  }
  function togglePostLike(id) {
    const posts = getPosts();
    const p = posts.find(x => x.id === id);
    if (p) { p.liked = !p.liked; p.likes += (p.liked ? 1 : -1); savePosts(posts); }
    return p;
  }
  function addReply(postId, reply) {
    const posts = getPosts();
    const p = posts.find(x => x.id === postId);
    if (p) { p.replies.push(reply); savePosts(posts); }
    return p;
  }
  function likeReply(postId, replyIdx) {
    const posts = getPosts();
    const p = posts.find(x => x.id === postId);
    if (p && p.replies[replyIdx]) {
      const r = p.replies[replyIdx];
      r.liked = !r.liked; r.likes += (r.liked ? 1 : -1);
      savePosts(posts);
    }
  }
  function seedPosts() {
    const now = Date.now();
    const seeds = [
      { author: '闽北访客', text: '在数字展厅里把宋茶洋窑青白釉葵口瓷碗转到侧面看，釉色和圈足细节都清楚了，古人制瓷的手艺太精妙了！', likes: 128, ts: now - 3600e3 * 2 },
      { author: '小雅', text: '清吴东槐达摩一苇渡江图的笔墨细节很耐看，配合语音导览听完介绍，感觉像是上了一堂生动的历史课。', likes: 86, ts: now - 3600e3 * 5 },
      { author: '延平本地人', text: '作为南平人，看到家乡的文物用这种方式被活化传播，特别自豪。知识图谱把文物之间的关系梳理得很清楚，点赞！', likes: 64, ts: now - 86400e3 },
    ];
    const posts = seeds.map((s, i) => ({
      id: 'seed' + i, author: s.author, text: s.text, likes: s.likes,
      liked: false, ts: s.ts, replies: i === 0 ? [
        { author: '管理员', text: '感谢分享！宋代瓷器是南博馆藏的一大亮点，欢迎继续探索其他珍品。', likes: 12, liked: false }
      ] : []
    }));
    savePosts(posts);
    return posts;
  }

  // 昵称
  function getNickname() { return read(KEY_NAME, ''); }
  function setNickname(name) { write(KEY_NAME, name); }

  // 语音设置
  function getVoiceSetting() { return read(KEY_VOICE, { rate: 1, pitch: 1, autoPlay: false }); }
  function setVoiceSetting(s) { write(KEY_VOICE, s); }

  return {
    getFavorites, isFavorite, toggleFavorite, removeFavorite,
    getLikes, isLiked, toggleLike, likeCountFor,
    getPosts, addPost, deletePost, togglePostLike, addReply, likeReply,
    getNickname, setNickname, getVoiceSetting, setVoiceSetting
  };
})();

window.Store = Store;
