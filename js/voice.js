/* ============================================================
   voice.js — 语音播报模块（Web Speech API）
   ============================================================ */

'use strict';

const Voice = (() => {
  let synth = window.speechSynthesis;
  let utterance = null;
  let currentText = '';
  let paused = false;
  let progressTimer = null;
  let onEndCallback = null;

  const bar = () => document.getElementById('voiceBar');
  const progress = () => document.getElementById('vbProgress');
  const label = () => document.getElementById('vbLabel');
  const pauseBtn = () => document.getElementById('vbPause');

  function supported() { return 'speechSynthesis' in window; }

  function getChineseVoice() {
    if (!synth) return null;
    const voices = synth.getVoices();
    // 优先中文女声
    const zh = voices.filter(v => /zh|cmn|Chinese/i.test(v.lang) || /中文|普通话/i.test(v.name));
    if (!zh.length) return null;
    return zh.find(v => /female|xiaoxiao|huihui|tingting|yaoyao|女/i.test(v.name)) || zh[0];
  }

  function speak(text, opts = {}) {
    if (!supported()) {
      if (window.showToast) showToast('当前浏览器不支持语音播报');
      return;
    }
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (!text) return;
    // 截断过长文本，避免浏览器卡死
    if (text.length > 1200) text = text.slice(0, 1200) + '……';

    stop(false);
    currentText = text;
    utterance = new SpeechSynthesisUtterance(text);
    const setting = Store.getVoiceSetting();
    utterance.lang = 'zh-CN';
    utterance.rate = opts.rate || setting.rate || 1;
    utterance.pitch = setting.pitch || 1;
    utterance.volume = 1;
    const v = getChineseVoice();
    if (v) utterance.voice = v;

    utterance.onstart = () => {
      paused = false;
      bar()?.classList.add('show');
      bar()?.classList.remove('paused');
      if (pauseBtn()) pauseBtn().textContent = '⏸';
      if (label()) label().textContent = opts.label || '正在播报';
      startProgress();
      document.querySelectorAll('.voice-action').forEach(b => b.classList.add('speaking'));
    };
    utterance.onend = () => {
      stopProgress();
      bar()?.classList.remove('show');
      document.querySelectorAll('.voice-action').forEach(b => b.classList.remove('speaking'));
      if (onEndCallback) { const cb = onEndCallback; onEndCallback = null; cb(); }
    };
    utterance.onerror = (e) => {
      if (e.error === 'interrupted' || e.error === 'canceled') return;
      console.warn('语音播报错误', e.error);
      stop(false);
    };

    onEndCallback = opts.onEnd || null;
    synth.speak(utterance);
  }

  function startProgress() {
    stopProgress();
    const start = Date.now();
    const est = Math.max(3000, currentText.length * 180); // 粗略估算时长
    progressTimer = setInterval(() => {
      if (paused) return;
      const pct = Math.min(95, ((Date.now() - start) / est) * 100);
      if (progress()) progress().style.width = pct + '%';
    }, 200);
  }
  function stopProgress() {
    if (progressTimer) { clearInterval(progressTimer); progressTimer = null; }
    if (progress()) progress().style.width = '0%';
  }

  function pause() {
    if (!synth || !utterance) return;
    if (paused) { synth.resume(); paused = false; bar()?.classList.remove('paused'); if (pauseBtn()) pauseBtn().textContent = '⏸'; }
    else { synth.pause(); paused = true; bar()?.classList.add('paused'); if (pauseBtn()) pauseBtn().textContent = '▶'; }
  }

  function stop(hideBar = true) {
    if (synth) { try { synth.cancel(); } catch (e) {} }
    utterance = null;
    paused = false;
    stopProgress();
    if (hideBar) bar()?.classList.remove('show');
    document.querySelectorAll('.voice-action').forEach(b => b.classList.remove('speaking'));
  }

  function isSpeaking() { return synth ? synth.speaking : false; }

  // 朗读文物介绍
  function speakArtifact(a) {
    if (!a) return;
    const parts = [`${a.name}。`];
    if (a.era && a.era !== '未知年代') parts.push(`年代，${a.era}。`);
    if (a.meta['材质/类别']) parts.push(`材质类别，${a.meta['材质/类别']}。`);
    if (a.intro) parts.push(a.intro);
    else if (a.detail) parts.push(a.detail);
    speak(parts.join('\n'), { label: `正在播报 · ${a.name}` });
  }

  function bindControls() {
    document.getElementById('vbPause')?.addEventListener('click', pause);
    document.getElementById('vbStop')?.addEventListener('click', () => stop());
    document.getElementById('vbRate')?.addEventListener('change', (e) => {
      const s = Store.getVoiceSetting();
      s.rate = parseFloat(e.target.value);
      Store.setVoiceSetting(s);
      if (isSpeaking()) { // 用新语速重播当前文本
        const txt = currentText;
        const lbl = label()?.textContent;
        stop(false);
        setTimeout(() => speak(txt, { label: lbl }), 100);
      }
    });
  }

  return { speak, stop, pause, isSpeaking, supported, speakArtifact, bindControls, getChineseVoice };
})();

window.Voice = Voice;
