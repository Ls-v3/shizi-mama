(function () {
  'use strict';

  const $ = function (selector, root) { return (root || document).querySelector(selector); };
  const $$ = function (selector, root) { return Array.from((root || document).querySelectorAll(selector)); };

  const state = {
    view: 'learn',
    selectedLessonId: null,
    write: {
      lessonId: null,
      index: 0,
      mode: 'trace',
      force: false,
      lastFinish: null,
      customLesson: null
    },
    boards: {
      write: null
    },
    collapsedGroups: new Set(),
    toastTimer: null
  };

  const ICONS = {
    arrowRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>',
    eyeOpen: '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="eyeSclera" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.68" stop-color="#eef5f9"/><stop offset="1" stop-color="#c3d4e0"/></linearGradient><radialGradient id="eyeIris" cx="0.42" cy="0.4" r="0.66"><stop offset="0" stop-color="#8fdcf7"/><stop offset="0.42" stop-color="#2f8dc9"/><stop offset="0.8" stop-color="#154f80"/><stop offset="1" stop-color="#08283f"/></radialGradient><clipPath id="eyeClip"><path d="M5 32C11 19 20 13 32 13s21 6 27 19c-6 13-15 19-27 19S11 45 5 32Z"/></clipPath></defs><path d="M5 32C11 19 20 13 32 13s21 6 27 19c-6 13-15 19-27 19S11 45 5 32Z" fill="url(#eyeSclera)"/><g clip-path="url(#eyeClip)"><circle cx="32" cy="33" r="14" fill="url(#eyeIris)"/><circle cx="32" cy="33" r="14" fill="none" stroke="#082033" stroke-opacity="0.6" stroke-width="1.2"/><circle cx="32" cy="33" r="6.6" fill="#06111c"/><circle cx="27.6" cy="28.2" r="3.2" fill="#ffffff" fill-opacity="0.95"/><circle cx="37" cy="37.6" r="1.6" fill="#c9edff" fill-opacity="0.8"/><path d="M5 32C11 19 20 13 32 13s21 6 27 19c-7-5-16-9-27-9S12 27 5 32Z" fill="#10202d" fill-opacity="0.3"/><path d="M5 32c6 13 15 19 27 19s21-6 27-19c-6 9-15 14-27 14S11 41 5 32Z" fill="#10202d" fill-opacity="0.14"/></g><path d="M5 32C11 19 20 13 32 13s21 6 27 19" fill="none" stroke="#17324a" stroke-width="2.8" stroke-linecap="round"/><path d="M7 34c7 11 15 16 25 16s18-5 25-16" fill="none" stroke="#17324a" stroke-opacity="0.5" stroke-width="1.7" stroke-linecap="round"/><path d="M12 23 8 17M20 16.5 18 10.5M32 14V8M44 16.5 46 10.5M52 23l4-6" fill="none" stroke="#17324a" stroke-width="2.1" stroke-linecap="round"/></svg>',
    eyeOff: '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="lidBase" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe9d8"/><stop offset="0.62" stop-color="#efcfb1"/><stop offset="1" stop-color="#d3a27e"/></linearGradient><linearGradient id="lidShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b3d22" stop-opacity="0.38"/><stop offset="0.55" stop-color="#6b3d22" stop-opacity="0"/></linearGradient><clipPath id="lidClip"><path d="M5 30C11 17 20 11 32 11s21 6 27 19c-6 12-16 19-27 19S11 42 5 30Z"/></clipPath></defs><path d="M5 30C11 17 20 11 32 11s21 6 27 19c-6 12-16 19-27 19S11 42 5 30Z" fill="url(#lidBase)"/><g clip-path="url(#lidClip)"><path d="M5 30C11 17 20 11 32 11s21 6 27 19c-7-4-16-7-27-7S12 26 5 30Z" fill="url(#lidShade)"/><path d="M8 31c8 10 16 14 24 14s16-4 24-14" fill="none" stroke="#6d3f26" stroke-width="2.8" stroke-linecap="round"/><path d="M15 38l-4 5M22.5 42l-2 6M32 44v6M41.5 42l2 6M49 38l4 5" fill="none" stroke="#452614" stroke-width="2.1" stroke-linecap="round"/><path d="M31 18c5 0 9 1 13 3" fill="none" stroke="#9c6c4b" stroke-opacity="0.7" stroke-width="1.5" stroke-linecap="round"/></g><path d="M5 30C11 17 20 11 32 11s21 6 27 19" fill="none" stroke="#8f5c3a" stroke-width="1.6" stroke-linecap="round" stroke-opacity="0.85"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.3v13.4L19 12 8 5.3Z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="7" y="5" width="3.6" height="14" rx="1.2"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.2"/></svg>',
    volume: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5l4.5 3.8V5.7L7.5 9.5H4Z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
    muted: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5l4.5 3.8V5.7L7.5 9.5H4Z"/><path d="m16 9.5 5 5"/><path d="m21 9.5-5 5"/></svg>',
    expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>',
    collapseAll: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 14 5-5 5 5"/><path d="m7 9 5-5 5 5"/></svg>',
    expandAll: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 10 5 5 5-5"/><path d="m7 15 5 5 5-5"/></svg>',
    chevronDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
  };

  const PINYIN_SPEECH = {
    a: '啊', o: '噢', e: '鹅', i: '衣', u: '乌', 'ü': '迂', v: '迂',
    b: '玻', p: '坡', m: '摸', f: '佛', d: '得', t: '特', n: '讷', l: '勒',
    g: '哥', k: '科', h: '喝', j: '基', q: '七', x: '西',
    z: '资', c: '雌', s: '思', zh: '知', ch: '吃', sh: '诗', r: '日',
    y: '衣', w: '乌',
    ai: '哀', ei: '诶', ui: '威', ao: '凹', ou: '欧', iu: '优', ie: '耶', 'üe': '约', er: '儿',
    ia: '呀', iao: '腰', ian: '烟', iang: '央', iong: '雍',
    ua: '蛙', uo: '窝', uai: '歪', uan: '弯', uang: '汪', ueng: '翁',
    an: '安', en: '恩', in: '因', un: '温', 'ün': '晕', ang: '昂', eng: '鞥', ing: '英', ong: '嗡',
    zhi: '知', chi: '吃', shi: '诗', ri: '日', zi: '资', ci: '雌', si: '思',
    yi: '衣', wu: '乌', yu: '迂', ye: '耶', yue: '约', yuan: '渊', yin: '因', yun: '晕', ying: '英'
  };

  const PINYIN_AUDIO_KEYS = {
    a: 1, o: 1, e: 1, i: 1, u: 1, v: 1,
    b: 1, p: 1, m: 1, f: 1, d: 1, t: 1, n: 1, l: 1,
    g: 1, k: 1, h: 1, j: 1, q: 1, x: 1,
    z: 1, c: 1, s: 1, zh: 1, ch: 1, sh: 1, r: 1,
    ai: 1, ei: 1, ui: 1, ao: 1, ou: 1, iu: 1, ie: 1, ve: 1, er: 1,
    an: 1, en: 1, in: 1, un: 1, vn: 1, ang: 1, eng: 1, ing: 1, ong: 1
  };

  let player = null;
  let tipTarget = null;
  let quizLoopTimer = null;
  let quizLoopIndex = 0;
  let pronunciationAudio = null;
  const speech = { voice: null };

  function speechSupported() {
    return typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';
  }

  function loadSpeechVoices() {
    if (!speechSupported()) return;
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      speech.voice = voices.find(function (voice) { return /^zh[-_]?CN/i.test(voice.lang); }) ||
        voices.find(function (voice) { return /^zh/i.test(voice.lang); }) || null;
    } catch (err) {
      speech.voice = null;
    }
  }

  function stopPronunciationAudio() {
    if (!pronunciationAudio) return;
    const current = pronunciationAudio;
    pronunciationAudio = null;
    try { current.pause(); } catch (err) {}
    try { current.currentTime = 0; } catch (err) {}
  }

  function stopSpeech() {
    stopPronunciationAudio();
    if (!speechSupported()) return;
    try { window.speechSynthesis.cancel(); } catch (err) {}
  }

  function say(text) {
    if (!text || !speechSupported()) return;
    stopPronunciationAudio();
    try {
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(String(text));
      utterance.lang = 'zh-CN';
      utterance.rate = 0.95;
      utterance.pitch = 1.03;
      if (speech.voice) utterance.voice = speech.voice;
      window.speechSynthesis.speak(utterance);
    } catch (err) {}
  }

  function initSpeech() {
    if (speechSupported()) {
      loadSpeechVoices();
      try {
        if (typeof window.speechSynthesis.addEventListener === 'function') {
          window.speechSynthesis.addEventListener('voiceschanged', loadSpeechVoices);
        }
      } catch (err) {}
    }
  }

  function normalizePinyinLetter(letter) {
    return String(letter || '').trim().toLowerCase().replace(/u:/g, 'ü').replace(/v/g, 'ü');
  }

  function pinyinAudioKey(letter) {
    return normalizePinyinLetter(letter).replace(/ü/g, 'v');
  }

  function pinyinSpeechEntry(letter) {
    const key = normalizePinyinLetter(letter);
    const audioKey = pinyinAudioKey(letter);
    return {
      audio: PINYIN_AUDIO_KEYS[audioKey] ? 'audio/pinyin/' + audioKey + '.mp3' : '',
      text: PINYIN_SPEECH[key] || String(letter || '')
    };
  }

  function playPronunciationEntry(entry) {
    if (!entry) return;
    if (entry.audio) {
      stopPronunciationAudio();
      if (speechSupported()) {
        try { window.speechSynthesis.cancel(); } catch (err) {}
      }
      let audio = null;
      try {
        audio = new window.Audio(entry.audio);
        audio.preload = 'auto';
      } catch (err) {
        audio = null;
      }
      if (audio) {
        pronunciationAudio = audio;
        let fellBack = false;
        const fallback = function () {
          if (pronunciationAudio === audio) pronunciationAudio = null;
          if (fellBack) return;
          fellBack = true;
          if (entry.text) say(entry.text);
        };
        audio.addEventListener('ended', function () {
          if (pronunciationAudio === audio) pronunciationAudio = null;
        }, { once: true });
        audio.addEventListener('error', fallback, { once: true });
        let promise = null;
        try {
          promise = audio.play();
        } catch (err) {
          fallback();
          return;
        }
        if (promise && typeof promise.catch === 'function') {
          promise.catch(function () {
            if (audio.error) fallback();
          });
        }
        return;
      }
    }
    if (entry.text) say(entry.text);
  }

  function speakPinyinLetter(letter) {
    playPronunciationEntry(pinyinSpeechEntry(letter));
  }

  function stopQuizLoop() {
    if (quizLoopTimer) {
      clearTimeout(quizLoopTimer);
      quizLoopTimer = null;
    }
    stopPronunciationAudio();
  }

  function quizLoopItems(lesson) {
    if (!lesson) return [];
    if (lesson.type === 'pinyin') {
      return (lesson.letters || []).map(pinyinSpeechEntry).filter(function (entry) { return Boolean(entry.audio || entry.text); });
    }
    const ch = lesson.hanzi[state.write.index] || '';
    return ch ? [{ audio: '', text: ch }] : [];
  }

  const QUIZ_REPEAT = 3;

  function startQuizLoop() {
    stopQuizLoop();
    quizLoopIndex = 0;
    const tick = function () {
      quizLoopTimer = null;
      if (state.view !== 'write' || state.write.mode !== 'quiz' || state.write.lastFinish) {
        stopQuizLoop();
        return;
      }
      const lesson = currentWriteLesson();
      const items = quizLoopItems(lesson);
      if (!items.length) {
        stopQuizLoop();
        return;
      }
      const total = items.length * QUIZ_REPEAT;
      if (quizLoopIndex >= total) {
        stopQuizLoop();
        return;
      }
      const entry = items[Math.floor(quizLoopIndex / QUIZ_REPEAT)];
      quizLoopIndex += 1;
      playPronunciationEntry(entry);
      if (quizLoopIndex < total) {
        quizLoopTimer = window.setTimeout(tick, 2000);
      }
    };
    tick();
  }

  function tooltipElement() {
    let el = document.getElementById('app-tooltip');
    if (!el) {
      el = document.createElement('div');
      el.id = 'app-tooltip';
      el.className = 'app-tooltip';
      el.setAttribute('role', 'tooltip');
      el.hidden = true;
      document.body.appendChild(el);
    }
    return el;
  }

  function hideTooltip() {
    const el = document.getElementById('app-tooltip');
    if (el) {
      el.classList.remove('show');
      el.hidden = true;
    }
    tipTarget = null;
  }

  function showTooltip(target) {
    if (!target || !target.dataset || !target.dataset.tip) return;
    const el = tooltipElement();
    el.textContent = target.dataset.tip;
    tipTarget = target;
    el.hidden = false;
    el.style.left = '0px';
    el.style.top = '0px';
    el.classList.add('show');
    const rect = target.getBoundingClientRect();
    const tw = el.offsetWidth;
    const th = el.offsetHeight;
    const gap = 10;
    let placeAbove = false;
    if (rect.top > 140 && rect.top - th - gap >= 8) {
      placeAbove = true;
    } else if (rect.bottom + gap + th <= window.innerHeight - 8) {
      placeAbove = false;
    } else if (rect.top - th - gap >= 8) {
      placeAbove = true;
    }
    let top = placeAbove ? rect.top - th - gap : rect.bottom + gap;
    top = Math.max(8, Math.min(top, window.innerHeight - th - 8));
    let left = rect.left + rect.width / 2 - tw / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - tw - 8));
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(top) + 'px';
  }

  function initTooltips() {
    document.addEventListener('pointerover', function (event) {
      if (event.pointerType === 'touch') return;
      const target = event.target && event.target.closest ? event.target.closest('[data-tip]') : null;
      if (target) showTooltip(target);
    });
    document.addEventListener('pointerout', function (event) {
      const target = event.target && event.target.closest ? event.target.closest('[data-tip]') : null;
      if (!target) return;
      const related = event.relatedTarget;
      if (related && target.contains(related)) return;
      if (tipTarget === target) hideTooltip();
    });
    document.addEventListener('focusin', function (event) {
      const target = event.target && event.target.closest ? event.target.closest('[data-tip]') : null;
      if (!target) return;
      if (target.matches && !target.matches(':focus-visible')) return;
      showTooltip(target);
    });
    document.addEventListener('focusout', function () { hideTooltip(); });
    document.addEventListener('pointerdown', hideTooltip, true);
    window.addEventListener('scroll', hideTooltip, true);
    window.addEventListener('resize', hideTooltip);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') hideTooltip();
    });
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return m + ':' + String(s).padStart(2, '0');
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, kind) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      el.className = 'toast' + (kind ? ' ' + kind : '');
    }, 2800);
  }

  function currentLesson() {
    return Store.getLesson(state.selectedLessonId) || Store.getLastLesson();
  }

  function currentWriteLesson() {
    const custom = state.write.customLesson;
    if (custom && state.write.lessonId === custom.id) return custom;
    return Store.getLesson(state.write.lessonId) || Store.getLastLesson();
  }

  function setLearnDrawerOpen(open) {
    const view = $('#view-learn');
    if (!view) return;
    const isOpen = Boolean(open);
    view.classList.toggle('drawer-open', isOpen);
    const backdrop = $('#learn-dir-backdrop');
    if (backdrop) backdrop.hidden = !isOpen;
    const toggle = $('#btn-learn-dir-toggle');
    if (toggle) {
      const label = isOpen ? '收起课程目录' : '展开课程目录';
      toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      toggle.setAttribute('aria-label', label);
      toggle.title = label;
      toggle.dataset.tip = label;
    }
  }

  function openLearnDrawerWithSelection() {
    setLearnDrawerOpen(true);
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        const lesson = currentLesson();
        const id = state.selectedLessonId || (lesson && lesson.id) || '';
        const active = $('#course-stack .lesson-item.active') ||
          (id ? $('#course-stack .lesson-item[data-lesson-id="' + cssEscape(id) + '"]') : null);
        if (active) {
          try { active.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (err) {}
        }
      });
    });
  }

  function switchView(view) {
    if (view !== 'learn' && view !== 'write' && view !== 'read') return;
    state.view = view;
    setLearnDrawerOpen(false);
    if (view !== 'write') {
      stopQuizLoop();
      stopSpeech();
    }
    if (view !== 'read' && window.ReadView && typeof window.ReadView.leave === 'function') {
      window.ReadView.leave();
    }
    $$('.view').forEach(function (section) {
      section.hidden = section.dataset.view !== view;
    });
    $$('.tab').forEach(function (tab) {
      const active = tab.dataset.view === view;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const learnDirToggle = $('#btn-learn-dir-toggle');
    if (learnDirToggle) learnDirToggle.hidden = view !== 'learn';
    const readDirToggle = $('#btn-read-dir-toggle');
    if (readDirToggle) readDirToggle.hidden = view !== 'read';
    if (view === 'learn') {
      openLearnDrawerWithSelection();
    }
    if (view !== 'learn' && player && player.video && !player.video.paused) {
      try { player.video.pause(); } catch (err) {}
    }
    window.scrollTo(0, 0);
    if (view === 'write') {
      ensureWriteView();
      if (state.boards.write && typeof state.boards.write.resume === 'function') state.boards.write.resume();
    } else {
      if (state.boards.write && typeof state.boards.write.suspend === 'function') {
        state.boards.write.suspend();
      }
      if (view === 'read' && window.ReadView && typeof window.ReadView.enter === 'function') {
        window.ReadView.enter();
      }
    }
  }

  function scrollLessonIntoView(id) {
    const list = $('#course-stack');
    if (!list) return;
    const item = list.querySelector('.lesson-item[data-lesson-id="' + cssEscape(id) + '"]');
    if (!item) return;
    item.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'auto' });
  }

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(String(value));
    return String(value).replace(/["\\]/g, '\\$&');
  }

  const COLLAPSE_KEY = 'zishu.collapsedGroups';

  function loadCollapsedGroups() {
    let ids = [];
    try {
      const raw = JSON.parse(window.localStorage.getItem(COLLAPSE_KEY) || '[]');
      if (Array.isArray(raw)) ids = raw.map(String);
    } catch (err) {
      ids = [];
    }
    const validIds = new Set(Store.groups().map(function (group) { return group.id; }));
    state.collapsedGroups = new Set(ids.filter(function (id) { return validIds.has(id); }));
  }

  function saveCollapsedGroups() {
    try {
      window.localStorage.setItem(COLLAPSE_KEY, JSON.stringify(Array.from(state.collapsedGroups)));
    } catch (err) {}
  }

  function allGroupsCollapsed() {
    const groups = Store.groups();
    return groups.length > 0 && groups.every(function (group) { return state.collapsedGroups.has(group.id); });
  }

  function refreshCollapseAllButton() {
    const btn = $('#btn-collapse-all');
    if (!btn) return;
    const collapsed = allGroupsCollapsed();
    btn.innerHTML = collapsed ? ICONS.expandAll : ICONS.collapseAll;
    const label = collapsed ? '全部展开' : '全部收起';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
    btn.dataset.tip = label;
  }

  function toggleGroup(id) {
    if (!id) return;
    if (state.collapsedGroups.has(id)) state.collapsedGroups.delete(id);
    else state.collapsedGroups.add(id);
    saveCollapsedGroups();
    renderLessonList();
  }

  function toggleAllGroups() {
    if (allGroupsCollapsed()) state.collapsedGroups.clear();
    else Store.groups().forEach(function (group) { state.collapsedGroups.add(group.id); });
    saveCollapsedGroups();
    renderLessonList();
  }

  function renderLessonList() {
    const stack = $('#course-stack');
    if (!stack) return;
    const prevScroll = {};
    $$('.lesson-list', stack).forEach(function (listEl) {
      if (listEl.dataset.groupList) prevScroll[listEl.dataset.groupList] = listEl.scrollTop;
    });
    const course = Store.getCourse();
    const st = Store.stats();
    const meta = $('#course-meta');
    const pill = $('#learn-pill');
    if (meta) {
      if (course) {
        const parts = [];
        if (st.pinyinLessons) parts.push('拼音 ' + st.pinyinLessons + ' 集');
        if (st.hanziLessons) parts.push('汉字 ' + st.hanziLessons + ' 集');
        meta.textContent = parts.length ? parts.join(' · ') : course.name;
      } else {
        meta.textContent = '正在加载课程…';
      }
    }
    if (pill) pill.textContent = '已掌握 ' + st.mastered + ' / ' + st.chars + ' 字';

    stack.innerHTML = '';
    Store.groups().forEach(function (group) {
      const collapsed = state.collapsedGroups.has(group.id);
      const groupLabel = group.title || '';
      const section = document.createElement('section');
      section.className = 'card course-panel lesson-module' + (collapsed ? ' collapsed' : '');
      section.dataset.moduleId = group.id;

      const doneCount = group.lessons.filter(function (lesson) { return Store.lessonMastered(lesson); }).length;
      const head = document.createElement('button');
      head.type = 'button';
      head.className = 'module-head';
      head.dataset.groupToggle = group.id;
      head.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      head.dataset.tip = (collapsed ? '展开' : '收起') + groupLabel + '目录';
      head.innerHTML =
        '<span class="module-chevron" aria-hidden="true">' + ICONS.chevronDown + '</span>' +
        '<span class="module-titles">' +
          '<span class="module-title">' + escapeHtml(groupLabel) + '</span>' +
          (group.hint ? '<span class="module-hint">' + escapeHtml(group.hint) + '</span>' : '') +
        '</span>' +
        '<span class="module-count" title="已完成 / 总数">' + doneCount + ' / ' + group.lessons.length + '</span>';
      section.appendChild(head);

      const listEl = document.createElement('ol');
      listEl.className = 'lesson-list';
      listEl.dataset.groupList = group.id;
      listEl.setAttribute('aria-label', groupLabel + '目录');
      if (collapsed) listEl.hidden = true;
      group.lessons.forEach(function (lesson) {
        const itemLi = document.createElement('li');
        const btn = document.createElement('button');
        const mastered = Store.lessonMastered(lesson);
        const episode = lesson.episode || lesson.index;
        const isPinyin = lesson.type === 'pinyin';
        btn.type = 'button';
        btn.dataset.lessonId = lesson.id;
        if (isPinyin) {
          btn.className = 'lesson-item pinyin-item' + (lesson.id === state.selectedLessonId ? ' active' : '');
          btn.setAttribute('aria-label', '第 ' + episode + ' 集 ' + lesson.title);
          btn.innerHTML =
            '<span class="lesson-num">' + episode + '</span>' +
            '<span class="lesson-info">' +
              '<span class="lesson-letters">' + escapeHtml(lesson.title) + '</span>' +
            '</span>' +
            '<span class="lesson-state' + (mastered ? ' done' : '') + '">' + (mastered ? '已完成' : '') + '</span>';
        } else {
          btn.className = 'lesson-item' + (lesson.id === state.selectedLessonId ? ' active' : '');
          btn.setAttribute('aria-label', '第 ' + episode + ' 集 ' + lesson.title + ' ' + lesson.pinyin.join(' / '));
          btn.innerHTML =
            '<span class="lesson-num">' + episode + '</span>' +
            '<span class="lesson-char">' + escapeHtml(lesson.title) + '</span>' +
            '<span class="lesson-state' + (mastered ? ' done' : '') + '">' + (mastered ? '已掌握' : '') + '</span>';
        }
        itemLi.appendChild(btn);
        listEl.appendChild(itemLi);
      });
      section.appendChild(listEl);
      stack.appendChild(section);
    });
    $$('.lesson-list', stack).forEach(function (listEl) {
      const key = listEl.dataset.groupList;
      if (Object.prototype.hasOwnProperty.call(prevScroll, key)) listEl.scrollTop = prevScroll[key];
    });
    refreshCollapseAllButton();
  }

  function selectLesson(id, options) {
    const opts = options || {};
    const lesson = Store.getLesson(id);
    if (!lesson) return;
    stopQuizLoop();
    state.write.customLesson = null;
    state.selectedLessonId = lesson.id;
    if (opts.save !== false) Store.setLastLesson(lesson.id);
    if (state.write.lessonId !== lesson.id) {
      if (state.boards.write) {
        state.boards.write.destroy();
        state.boards.write = null;
      }
      state.write.lessonId = lesson.id;
      state.write.index = 0;
      state.write.mode = 'trace';
      state.write.lastFinish = null;
      state.write.force = true;
    }
    if (lesson.groupId && state.collapsedGroups.has(lesson.groupId)) {
      state.collapsedGroups.delete(lesson.groupId);
      saveCollapsedGroups();
      renderLessonList();
    }
    $$('.lesson-item').forEach(function (item) {
      item.classList.toggle('active', item.dataset.lessonId === lesson.id);
    });
    renderLesson(lesson);
    if (opts.scroll !== false) scrollLessonIntoView(lesson.id);
  }

  function renderLesson(lesson) {
    if (!lesson) return;
    const isPinyin = lesson.type === 'pinyin';
    const titleEl = $('.lesson-title');
    if (titleEl) titleEl.classList.toggle('is-pinyin', isPinyin);
    $('#lesson-hanzi').textContent = lesson.title;
    $('#lesson-pinyin').textContent = isPinyin ? '' : lesson.pinyin.join(' / ');
    renderVideo(lesson);
    updateGoWrite(lesson);
  }

  function updateGoWrite(lesson) {
    const btn = $('#btn-go-write');
    if (!btn || !lesson) return;
    const label = '去写「' + lesson.title + '」';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
    btn.dataset.tip = label;
  }

  function clearPlayer() {
    if (player && player.destroy) {
      try { player.destroy(); } catch (err) { console.warn('清理播放器失败', err); }
    }
    player = null;
  }

  function renderVideo(lesson) {
    const clip = Store.getVideo(lesson);
    const frame = $('#video-frame');
    clearPlayer();
    frame.innerHTML = '';

    if (!clip.src) {
      const isPinyin = lesson.type === 'pinyin';
      frame.innerHTML =
        '<div class="video-placeholder">' +
          '<span class="ph-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M10 9.2v5.6l4.6-2.8L10 9.2Z"/></svg></span>' +
          '<strong>' + (isPinyin ? '拼音视频还没有添加' : '这一集的视频还没有添加') + '</strong>' +
          '<p>' + (isPinyin ? '请在 data/course.json 的拼音课程中填写 video.file、start、end，并把视频放到对应目录。现在可以直接点笔形按钮进入拼音书写。' : '请在 data/course.json 中补充这一集的 video 信息。') + '</p>' +
        '</div>';
      return;
    }

    const clipDuration = Math.max(1, clip.end - clip.start);

    frame.innerHTML =
      '<div class="video-overlay" id="video-overlay">' +
        '<button type="button" class="video-big-btn" id="video-big-btn" aria-label="播放本集视频" title="播放" data-tip="播放">' + ICONS.play + '</button>' +
      '</div>' +
      '<div class="video-controls" id="video-controls">' +
        '<button type="button" class="video-ctrl-btn" id="video-toggle" aria-label="播放" title="播放">' + ICONS.play + '</button>' +
        '<input type="range" class="video-range" id="video-range" min="0" max="1000" step="1" value="0" aria-label="本集播放进度" />' +
        '<span class="video-time" id="video-time">0:00 / ' + formatTime(clipDuration) + '</span>' +
        '<button type="button" class="video-ctrl-btn" id="video-mute" aria-label="静音" title="静音">' + ICONS.volume + '</button>' +
        '<button type="button" class="video-ctrl-btn" id="video-fullscreen" aria-label="全屏播放" title="全屏">' + ICONS.expand + '</button>' +
      '</div>';

    const overlay = $('#video-overlay', frame);
    const bigBtn = $('#video-big-btn', frame);
    const toggleBtn = $('#video-toggle', frame);
    const range = $('#video-range', frame);
    const timeEl = $('#video-time', frame);
    const muteBtn = $('#video-mute', frame);
    const fullBtn = $('#video-fullscreen', frame);

    const video = document.createElement('video');
    video.src = clip.src;
    video.playsInline = true;
    video.preload = 'metadata';
    video.setAttribute('playsinline', '');
    video.setAttribute('aria-label', '第 ' + (lesson.episode || lesson.index) + ' 集 ' + lesson.title + ' 教学视频');
    frame.insertBefore(video, overlay);

    let clipStart = clip.start;
    let clipEnd = clip.end;
    let finished = false;
    let destroyed = false;

    function totalSpan() {
      return Math.max(0.1, clipEnd - clipStart);
    }

    function updateBar(current) {
      const elapsed = Math.max(0, Math.min(current - clipStart, totalSpan()));
      range.value = String(Math.round((elapsed / totalSpan()) * 1000));
      timeEl.textContent = formatTime(elapsed) + ' / ' + formatTime(totalSpan());
    }

    function syncButtons(playing) {
      toggleBtn.innerHTML = playing ? ICONS.pause : ICONS.play;
      toggleBtn.setAttribute('aria-label', playing ? '暂停' : '播放');
      toggleBtn.title = playing ? '暂停' : '播放';
      overlay.classList.toggle('is-playing', playing);
    }

    function playPause() {
      if (destroyed || finished) return;
      if (video.paused || video.ended) {
        if (video.currentTime < clipStart - 0.1 || video.currentTime >= clipEnd - 0.15) {
          try { video.currentTime = clipStart; } catch (err) {}
        }
        const promise = video.play();
        if (promise && promise.catch) {
          promise.catch(function () {
            showToast('视频暂时无法播放，请检查视频文件', 'warn');
          });
        }
      } else {
        video.pause();
      }
    }

    function finishClip() {
      if (finished || destroyed) return;
      finished = true;
      if (player) player.finished = true;
      try { video.pause(); } catch (err) {}
      overlay.classList.remove('is-playing');
      overlay.classList.add('is-finished');
      bigBtn.innerHTML = ICONS.check;
      bigBtn.setAttribute('aria-label', '本集已看完，点击重播');
      bigBtn.title = '重播';
      bigBtn.dataset.tip = '重播';
      updateBar(clipEnd);
      showToast('本集视频已看完，进入书写练习', 'ok');
      window.setTimeout(function () {
        if (destroyed || !finished) return;
        if (state.view !== 'learn') return;
        if (state.selectedLessonId !== lesson.id) return;
        startWriting(lesson, 0);
      }, 650);
    }

    function replay() {
      finished = false;
      if (player) player.finished = false;
      overlay.classList.remove('is-finished');
      bigBtn.innerHTML = ICONS.play;
      bigBtn.setAttribute('aria-label', '播放本集视频');
      bigBtn.title = '播放';
      bigBtn.dataset.tip = '播放';
      try { video.currentTime = clipStart; } catch (err) {}
      updateBar(clipStart);
      playPause();
    }

    overlay.addEventListener('click', function () {
      if (destroyed) return;
      if (finished) {
        replay();
        return;
      }
      playPause();
    });

    toggleBtn.addEventListener('click', function () {
      playPause();
    });

    range.addEventListener('input', function () {
      if (destroyed || finished) return;
      const ratio = Math.max(0, Math.min(1, Number(range.value) / 1000));
      const target = clipStart + ratio * totalSpan();
      try { video.currentTime = target; } catch (err) {}
      timeEl.textContent = formatTime(target - clipStart) + ' / ' + formatTime(totalSpan());
    });

    range.addEventListener('change', function () {
      if (destroyed || finished) return;
      if (Number(range.value) >= 997) finishClip();
    });

    muteBtn.addEventListener('click', function () {
      video.muted = !video.muted;
      muteBtn.innerHTML = video.muted ? ICONS.muted : ICONS.volume;
      muteBtn.setAttribute('aria-label', video.muted ? '取消静音' : '静音');
      muteBtn.title = video.muted ? '取消静音' : '静音';
    });

    fullBtn.addEventListener('click', function () {
      const fullscreenEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (fullscreenEl) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) exit.call(document);
        return;
      }
      const request = frame.requestFullscreen || frame.webkitRequestFullscreen;
      if (!request) {
        showToast('当前浏览器不支持全屏', 'warn');
        return;
      }
      try {
        const result = request.call(frame);
        if (result && result.catch) result.catch(function () {});
      } catch (err) {
        showToast('进入全屏失败', 'warn');
      }
    });

    video.addEventListener('loadedmetadata', function () {
      if (destroyed) return;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        clipStart = Math.max(0, Math.min(clip.start, Math.max(0, video.duration - 0.2)));
        clipEnd = Math.min(Math.max(clipStart + 0.5, clip.end), video.duration);
      }
      try { video.currentTime = clipStart; } catch (err) {}
      updateBar(clipStart);
    });

    video.addEventListener('timeupdate', function () {
      if (destroyed || finished) return;
      if (video.currentTime >= clipEnd - 0.08) {
        finishClip();
        return;
      }
      updateBar(video.currentTime);
    });

    video.addEventListener('play', function () {
      if (!destroyed && !finished) syncButtons(true);
    });

    video.addEventListener('pause', function () {
      if (!destroyed && !finished) syncButtons(false);
    });

    video.addEventListener('ended', function () {
      if (!destroyed && !finished) finishClip();
    });

    video.addEventListener('error', function () {
      if (destroyed) return;
      showToast('视频加载失败，请检查「' + clip.file + '」是否存在且为可播放的 MP4 视频。', 'warn');
    });

    player = {
      lessonId: lesson.id,
      video: video,
      clip: clip,
      finished: false,
      destroy: function () {
        destroyed = true;
        try { video.pause(); } catch (err) {}
        video.removeAttribute('src');
        try { video.load(); } catch (err) {}
      }
    };
  }

  function restoreWriteTarget() {
    const lastWrite = Store.getLastWrite();
    if (lastWrite) {
      state.write.lessonId = lastWrite.lessonId;
      state.write.index = lastWrite.charIndex;
      return;
    }
    const lesson = Store.getLastLesson();
    if (lesson) {
      state.write.lessonId = lesson.id;
      state.write.index = 0;
    }
  }

  function ensureWriteView() {
    if (!state.write.lessonId) restoreWriteTarget();
    const lesson = currentWriteLesson();
    if (!lesson) return;
    const maxIndex = lesson.type === 'pinyin' ? 0 : Math.max(0, lesson.hanzi.length - 1);
    if (state.write.index > maxIndex) state.write.index = 0;
    const force = state.write.force;
    state.write.force = false;
    renderWrite(lesson, state.write.index, force);
  }

  function startWriting(lesson, index) {
    if (!lesson) return;
    stopQuizLoop();
    const safeIndex = Math.min(Math.max(0, index || 0), Math.max(0, lesson.hanzi.length - 1));
    state.write.customLesson = null;
    state.write.lessonId = lesson.id;
    state.write.index = safeIndex;
    state.write.mode = 'trace';
    state.write.force = true;
    Store.setLastLesson(lesson.id);
    Store.setLastWrite(lesson.id, safeIndex);
    switchView('write');
  }

  function openCustomLesson(char, pinyin) {
    const custom = {
      id: 'read:' + char,
      custom: true,
      index: 1,
      episode: 1,
      type: 'hanzi',
      title: char,
      hanzi: [char],
      letters: [],
      pinyin: [pinyin || ''],
      subtitle: '',
      groupId: 'read',
      groupTitle: '读',
      groupType: 'hanzi',
      groupHint: '',
      groupCount: 1,
      video: {}
    };
    stopQuizLoop();
    stopSpeech();
    if (state.boards.write) {
      if (typeof state.boards.write.destroy === 'function') state.boards.write.destroy();
      state.boards.write = null;
    }
    state.write.customLesson = custom;
    state.write.lessonId = custom.id;
    state.write.index = 0;
    state.write.mode = 'trace';
    state.write.lastFinish = null;
    state.write.force = true;
    switchView('write');
  }

  function openCustomChar(char, pinyin) {
    const ch = String(char || '').trim();
    if (!/^[\u3400-\u9fff]$/.test(ch)) return;
    const py = String(pinyin || '').trim();
    const offline = window.__ZISHU_DATA__ && window.__ZISHU_DATA__.hanzi;
    const isLocal = !/^https?:$/.test(location.protocol);
    const hasOffline = Boolean(offline && Object.prototype.hasOwnProperty.call(offline, ch));
    const missing = function () {
      showToast('「' + ch + '」暂无笔顺数据，暂时不能描红和默写', 'warn');
    };
    if (isLocal) {
      if (hasOffline) openCustomLesson(ch, py);
      else missing();
      return;
    }
    fetch('data/hanzi/' + encodeURIComponent(ch) + '.json', { cache: 'force-cache' })
      .then(function (res) {
        if (!res.ok) throw new Error('missing');
        openCustomLesson(ch, py);
      })
      .catch(function () {
        if (hasOffline) openCustomLesson(ch, py);
        else missing();
      });
  }

  function leaveCustomWrite() {
    stopQuizLoop();
    if (state.boards.write) {
      if (typeof state.boards.write.destroy === 'function') state.boards.write.destroy();
      state.boards.write = null;
    }
    state.write.customLesson = null;
    state.write.lessonId = null;
    state.write.index = 0;
    state.write.mode = 'trace';
    state.write.lastFinish = null;
    state.write.force = false;
    switchView('read');
  }

  function refreshModeButton() {
    const btn = $('#btn-write-mode');
    if (!btn) return;
    const quiz = state.write.mode === 'quiz';
    btn.innerHTML = quiz ? ICONS.eyeOff : ICONS.eyeOpen;
    btn.setAttribute(
      'aria-label',
      quiz ? '当前不看默写，点击切换为看字描红' : '当前看字描红，点击切换为不看默写'
    );
    btn.setAttribute(
      'title',
      quiz ? '不看（默写）· 点击切换为看（描红）' : '看（描红）· 点击切换为不看（默写）'
    );
    btn.dataset.tip = quiz ? '点击切换为描红（看）' : '点击切换为默写（不看）';
  }

  function updateWriteHeader() {
    const lesson = currentWriteLesson();
    const isPinyin = lesson && lesson.type === 'pinyin';
    const isCustom = Boolean(lesson && lesson.custom);
    const eyebrow = $('#write-eyebrow');
    if (eyebrow) {
      eyebrow.textContent = isCustom ? '读 · 单字练习' : (isPinyin ? '拼音 · 书写 · 默写' : '书写 · 默写');
    }
    const backBtn = $('#btn-write-learn');
    if (backBtn) {
      const backLabel = isCustom ? '返回阅读' : '回去看视频';
      backBtn.setAttribute('aria-label', backLabel);
      backBtn.setAttribute('title', backLabel);
      backBtn.dataset.tip = backLabel;
    }
    const countEl = $('#write-stroke-count');
    if (countEl) {
      countEl.hidden = Boolean(isPinyin);
      if (!isPinyin) countEl.textContent = '— 画';
    }
    updateWritePrimaryAction();
  }

  function refreshWriteMask() {
    const lesson = currentWriteLesson();
    if (!lesson) return;
    const isPinyin = lesson.type === 'pinyin';
    const char = isPinyin ? (lesson.letters || []).join(' ') : (lesson.hanzi[state.write.index] || '');
    const pinyin = isPinyin ? '' : (lesson.pinyin[state.write.index] || '');
    const finish = state.write.lastFinish;
    const finishedQuiz = state.write.mode === 'quiz' && finish && finish.completed && finish.mode === 'quiz';
    const hide = state.write.mode === 'quiz' && !finishedQuiz;
    const wrap = $('#write-char-wrap');
    const charEl = $('#write-char');
    const pyEl = $('#write-pinyin');
    if (charEl) charEl.textContent = hide ? '？' : char;
    if (pyEl) pyEl.textContent = hide ? '' : pinyin;
    if (wrap) {
      wrap.hidden = hide;
      wrap.classList.toggle('is-pinyin', isPinyin);
    }
  }

  function refreshFinishButton() {
    const btn = $('#btn-write-finish');
    if (!btn) return;
    const lesson = currentWriteLesson();
    if (lesson && lesson.type === 'pinyin') {
      btn.hidden = Boolean(state.write.lastFinish);
      return;
    }
    btn.hidden = !(state.write.mode === 'quiz' && !state.write.lastFinish);
  }

  function updateWritePrimaryAction(result) {
    const nextBtn = $('#btn-write-next');
    const caption = $('#write-guide-caption');
    const lesson = currentWriteLesson();
    if (!nextBtn || !lesson) return;
    const finish = result === undefined ? state.write.lastFinish : result;
    const unitCount = lesson.type === 'pinyin' ? 1 : lesson.hanzi.length;
    const hasNextChar = unitCount > 1 && state.write.index < unitCount - 1;
    const wrapper = nextBtn.closest('.write-primary');

    // 写页不再提供「观看 / 学下一集」入口，仅在多字课程中保留「下一个字」
    if (hasNextChar) {
      if (wrapper) wrapper.hidden = false;
      nextBtn.hidden = false;
      nextBtn.innerHTML = ICONS.arrowRight;
      nextBtn.setAttribute('aria-label', '下一个字');
      nextBtn.setAttribute('title', '下一个字');
      nextBtn.dataset.tip = '下一个字';
      nextBtn.classList.toggle('idle', !finish);
      if (caption) {
        caption.hidden = false;
        caption.textContent = '下一个字';
      }
    } else {
      nextBtn.hidden = true;
      if (caption) {
        caption.hidden = true;
        caption.textContent = '';
      }
      if (wrapper) wrapper.hidden = true;
    }
    refreshModeButton();
    refreshWriteMask();
    refreshFinishButton();
  }

  function makeWriteFinishHandler() {
    return function (result) {
      if (result && result.mode === 'quiz') stopQuizLoop();
      state.write.lastFinish = result;
      updateWritePrimaryAction(result);
      recordResult(result);
      refreshCourseStates();
      if (result.kind === 'pinyin') {
        if (result.mode === 'quiz' && result.passed !== false) {
          showToast('拼音「' + result.char + '」书写完成', 'ok');
        }
        return;
      }
      if (result.mode === 'quiz' && result.mistakes === 0 && result.passed !== false) {
        showToast('默写正确，「' + result.char + '」已掌握', 'ok');
      }
    };
  }

  function renderWrite(lesson, index, force) {
    if (!lesson) return;
    const isPinyin = lesson.type === 'pinyin';
    const maxIndex = isPinyin ? 0 : Math.max(0, lesson.hanzi.length - 1);
    const charIndex = Math.min(Math.max(0, index), maxIndex);
    state.write.lessonId = lesson.id;
    state.write.index = charIndex;
    if (!lesson.custom) Store.setLastWrite(lesson.id, charIndex);
    const char = isPinyin ? '' : lesson.hanzi[charIndex];
    const unitKey = isPinyin ? ('pinyin:' + lesson.id) : char;
    const existing = state.boards.write;
    const keepExisting = !force && existing && existing.key === unitKey;

    if (!keepExisting) state.write.lastFinish = null;
    updateWriteHeader();

    const hanziBoard = $('#write-hanzi-board');
    const pinyinBoard = $('#pinyin-board');
    if (hanziBoard) hanziBoard.hidden = isPinyin;
    if (pinyinBoard) pinyinBoard.hidden = !isPinyin;

    if (keepExisting) {
      if (!isPinyin && existing.strokes) $('#write-stroke-count').textContent = existing.strokes + ' 画';
      return;
    }
    if (existing) {
      existing.destroy();
      state.boards.write = null;
    }

    if (isPinyin) {
      const board = new PinyinBoard({
        topRow: $('#pinyin-top-row'),
        bottomRow: $('#pinyin-bottom-row'),
        topGlyphs: $('#pinyin-top-glyphs'),
        bottomGlyphs: $('#pinyin-bottom-glyphs'),
        topStrokes: $('#pinyin-top-strokes'),
        bottomStrokes: $('#pinyin-bottom-strokes'),
        topLabel: $('#pinyin-top-label'),
        bottomLabel: $('#pinyin-bottom-label'),
        statusCard: $('#write-status-card'),
        statusTitle: $('#write-status-title'),
        statusText: $('#write-status-text'),
        progressFill: $('#write-progress-fill'),
        progressLabel: $('#write-progress-label'),
        onSpeak: say,
        onSpeakLetter: speakPinyinLetter,
        onFinish: makeWriteFinishHandler()
      });
      board.key = unitKey;
      state.boards.write = board;
      board.setLesson(lesson, state.write.mode).catch(function () {
        showToast('拼音内容加载失败', 'warn');
      });
      return;
    }

    const board = new DualPracticeBoard({
      leftHost: $('#write-left-host'),
      rightHost: $('#write-right-host'),
      leftGrid: $('#write-left-grid'),
      rightGrid: $('#write-right-grid'),
      leftLabel: $('#write-left-label'),
      rightLabel: $('#write-right-label'),
      statusCard: $('#write-status-card'),
      statusTitle: $('#write-status-title'),
      statusText: $('#write-status-text'),
      progressFill: $('#write-progress-fill'),
      progressLabel: $('#write-progress-label'),
      onLoaded: function (info) {
        $('#write-stroke-count').textContent = info.strokes + ' 画';
      },
      onSpeak: say,
      onFinish: makeWriteFinishHandler()
    });
    board.key = unitKey;
    state.boards.write = board;

    board.setChar(char, state.write.mode).catch(function () {
      showToast('汉字笔顺数据加载失败', 'warn');
    });
  }

  function goNextChar() {
    const lesson = currentWriteLesson();
    if (!lesson) return;
    const unitCount = lesson.type === 'pinyin' ? 1 : lesson.hanzi.length;
    if (!(unitCount > 1 && state.write.index < unitCount - 1)) return;
    stopQuizLoop();
    state.write.index += 1;
    if (!lesson.custom) Store.setLastWrite(lesson.id, state.write.index);
    renderWrite(lesson, state.write.index, true);
    if (state.write.mode === 'quiz' && !state.write.lastFinish) startQuizLoop();
    window.scrollTo(0, 0);
  }

  function recordResult(result) {
    if (!result) return;
    Store.recordPractice(result.key || result.char, result);
  }

  function refreshCourseStates() {
    renderLessonList();
  }

  function openSettings() {
    const course = Store.getCourse();
    const lesson = currentLesson();
    $('#settings-course').textContent = course ? course.name : '—';
    $('#settings-position').textContent = lesson ? '第 ' + (lesson.episode || lesson.index) + ' 集 ' + lesson.title : '—';
    $('#settings-modal').hidden = false;
    document.body.classList.add('modal-open');
  }

  function closeSettings() {
    $('#settings-modal').hidden = true;
    document.body.classList.remove('modal-open');
  }

  async function clearAllProgress() {
    if (!window.confirm('确定清空所有学习进度吗？')) return;
    Store.clearProgress();
    state.write.customLesson = null;
    state.write.lessonId = null;
    state.write.index = 0;
    state.write.mode = 'trace';
    if (state.boards.write) {
      state.boards.write.destroy();
      state.boards.write = null;
    }
    const first = Store.lessons()[0];
    state.selectedLessonId = null;
    renderLessonList();
    if (first) selectLesson(first.id, { save: false, scroll: true });
    closeSettings();
    switchView('learn');
    showToast('学习进度已清空', 'ok');
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    const register = function () {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function (err) {
        console.warn('Service Worker 注册失败', err);
      });
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }

  function bindEvents() {
    $$('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () { switchView(tab.dataset.view); });
    });

    $('#btn-settings').addEventListener('click', openSettings);

    const learnDirToggle = $('#btn-learn-dir-toggle');
    if (learnDirToggle) {
      learnDirToggle.addEventListener('click', function () {
        setLearnDrawerOpen(!$('#view-learn').classList.contains('drawer-open'));
      });
    }
    const learnDirBackdrop = $('#learn-dir-backdrop');
    if (learnDirBackdrop) learnDirBackdrop.addEventListener('click', function () { setLearnDrawerOpen(false); });

    $('#course-stack').addEventListener('click', function (event) {
      const groupHead = event.target.closest('[data-group-toggle]');
      if (groupHead) {
        toggleGroup(groupHead.dataset.groupToggle);
        return;
      }
      const item = event.target.closest('.lesson-item');
      if (item) {
        selectLesson(item.dataset.lessonId);
        setLearnDrawerOpen(false);
      }
    });
    $('#btn-collapse-all').addEventListener('click', toggleAllGroups);

    $('#btn-go-write').addEventListener('click', function () {
      const lesson = currentLesson();
      if (lesson) startWriting(lesson, 0);
    });

    $('#btn-write-mode').addEventListener('click', function () {
      const nextMode = state.write.mode === 'trace' ? 'quiz' : 'trace';
      state.write.mode = nextMode;
      state.write.lastFinish = null;
      updateWritePrimaryAction(null);
      if (state.boards.write) state.boards.write.setMode(nextMode);
      if (nextMode === 'quiz') startQuizLoop();
      else stopQuizLoop();
    });
    $('#btn-write-reset').addEventListener('click', function () {
      state.write.lastFinish = null;
      updateWritePrimaryAction(null);
      if (state.boards.write) state.boards.write.reset();
      if (state.write.mode === 'quiz') startQuizLoop();
      else stopQuizLoop();
    });
    $('#btn-write-finish').addEventListener('click', function () {
      if (state.boards.write && typeof state.boards.write.finish === 'function') {
        state.boards.write.finish();
      }
    });
    $('#btn-write-next').addEventListener('click', goNextChar);
    $('#btn-write-learn').addEventListener('click', function () {
      const lesson = currentWriteLesson();
      if (lesson && lesson.custom) {
        leaveCustomWrite();
        return;
      }
      if (lesson) {
        selectLesson(lesson.id);
        switchView('learn');
      }
    });

    $('#btn-settings-close').addEventListener('click', closeSettings);
    $('#btn-clear-progress').addEventListener('click', clearAllProgress);

    document.addEventListener('click', function (event) {
      const closer = event.target.closest('[data-close]');
      if (!closer) return;
      if (closer.dataset.close === 'settings') closeSettings();
    });

    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      if (!$('#settings-modal').hidden) closeSettings();
      if ($('#view-learn').classList.contains('drawer-open')) setLearnDrawerOpen(false);
    });
  }

  function renderFatal(err) {
    const main = document.querySelector('main');
    if (!main) return;
    main.innerHTML = '<div class="fatal"><strong>应用加载失败</strong><br />' +
      escapeHtml(err && err.message ? err.message : '未知错误') +
      '<br /><br />请确认 data/offline-data.js 与 data/course.json 是否存在且完整；若直接打开 index.html 失败，请先运行 npm run build:offline，或改用 npm start 通过本地服务器打开。</div>';
  }

  async function init() {
    bindEvents();
    initSpeech();
    initTooltips();
    try {
      await Store.loadCourse();
    } catch (err) {
      renderFatal(err);
      return;
    }
    loadCollapsedGroups();
    renderLessonList();
    const last = Store.getLastLesson();
    if (last) selectLesson(last.id, { save: false, scroll: true });
    restoreWriteTarget();
    switchView('learn');
    registerServiceWorker();
  }

  window.WriteApp = {
    openCustomChar: openCustomChar
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
