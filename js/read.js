(function (global) {
  'use strict';

  const $ = function (selector, root) { return (root || document).querySelector(selector); };
  const $$ = function (selector, root) { return Array.from((root || document).querySelectorAll(selector)); };

  const INDEX_URL = 'data/reading/index.json';
  const GRADE_URL = 'data/reading/';

  const KEYS = {
    last: 'zishu.lastRead',
    visited: 'zishu.readVisited',
    collapsed: 'zishu.readCollapsedGrades'
  };

  const ICONS = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>',
    collapseAll: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 14 5-5 5 5"/><path d="m7 9 5-5 5 5"/></svg>',
    expandAll: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 10 5 5 5-5"/><path d="m7 15 5 5 5-5"/></svg>',
    chevronDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
  };

  const state = {
    ready: false,
    initPromise: null,
    index: null,
    grades: {},
    gradePromises: {},
    current: null,
    collapsed: new Set(),
    hidePinyin: false,
    fullscreen: false,
    visited: new Set(),
    voice: null,
    speaking: {
      token: 0,
      mode: null,
      target: null,
      highlighted: null,
      hitEl: null,
      timer: null,
      charTimer: null,
      charStartTimer: null,
      charEl: null,
      charTrack: null
    }
  };

  let toastTimer = null;
  let charStepEstimate = 195;

  function readLocal(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function saveLocal(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {}
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cssEscape(value) {
    if (global.CSS && typeof global.CSS.escape === 'function') return global.CSS.escape(String(value));
    return String(value).replace(/["\\]/g, '\\$&');
  }

  function showToast(message, kind) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.className = 'toast' + (kind ? ' ' + kind : '');
    }, 2400);
  }

  function speechSupported() {
    return typeof global.speechSynthesis !== 'undefined' && typeof global.SpeechSynthesisUtterance !== 'undefined';
  }

  function loadVoice() {
    if (!speechSupported()) return;
    try {
      const voices = global.speechSynthesis.getVoices() || [];
      state.voice = voices.find(function (voice) { return /^zh[-_]?CN/i.test(voice.lang); }) ||
        voices.find(function (voice) { return /^zh/i.test(voice.lang); }) || null;
    } catch (err) {
      state.voice = null;
    }
  }

  function initSpeech() {
    if (!speechSupported()) return;
    loadVoice();
    try {
      if (typeof global.speechSynthesis.addEventListener === 'function') {
        global.speechSynthesis.addEventListener('voiceschanged', loadVoice);
      }
    } catch (err) {}
  }

  function offlineJson(url) {
    const offline = global.__ZISHU_DATA__;
    if (!offline || !offline.reading) return null;
    if (url === INDEX_URL) return offline.reading.index || null;
    const value = String(url || '');
    if (value.indexOf(GRADE_URL) === 0 && /\.json$/i.test(value)) {
      const id = value.slice(GRADE_URL.length, -5);
      if (offline.reading.grades && Object.prototype.hasOwnProperty.call(offline.reading.grades, id)) {
        return offline.reading.grades[id];
      }
    }
    return null;
  }

  function isLocalProtocol() {
    const protocol = global.location && global.location.protocol;
    return Boolean(protocol) && !/^https?:$/.test(protocol);
  }

  function fetchJson(url) {
    if (isLocalProtocol()) {
      const offline = offlineJson(url);
      if (offline) return Promise.resolve(offline);
    }
    return fetch(url, { cache: 'no-cache' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).catch(function (err) {
      const offline = offlineJson(url);
      if (offline) return offline;
      throw err;
    });
  }

  function totalArticles() {
    if (!state.index) return 0;
    return state.index.grades.reduce(function (sum, grade) {
      return sum + (grade.articles ? grade.articles.length : 0);
    }, 0);
  }

  function visitedCount() {
    if (!state.index) return 0;
    let count = 0;
    state.index.grades.forEach(function (grade) {
      (grade.articles || []).forEach(function (article) {
        if (state.visited.has(grade.id + ':' + article.id)) count++;
      });
    });
    return count;
  }

  function findGrade(gradeId) {
    if (!state.index) return null;
    return state.index.grades.find(function (grade) { return grade.id === gradeId; }) || null;
  }

  function findArticleMeta(grade, articleId) {
    if (!grade) return null;
    return (grade.articles || []).find(function (article) { return article.id === articleId; }) || null;
  }

  function findArticleButton(gradeId, articleId) {
    const dir = $('#read-directory');
    if (!dir) return null;
    return dir.querySelector('.read-article-item[data-grade-id="' + cssEscape(gradeId) + '"][data-article-id="' + cssEscape(articleId) + '"]');
  }

  function restorePrefs() {
    const index = state.index;
    const validGrades = new Set(index.grades.map(function (grade) { return grade.id; }));

    const last = readLocal(KEYS.last, null);
    let current = null;
    if (last && typeof last === 'object') {
      const grade = findGrade(String(last.gradeId || ''));
      if (grade && findArticleMeta(grade, String(last.articleId || ''))) {
        current = { gradeId: grade.id, articleId: String(last.articleId) };
      }
    }
    state.current = current;

    const visitedRaw = readLocal(KEYS.visited, []);
    state.visited = new Set(Array.isArray(visitedRaw) ? visitedRaw.map(String) : []);

    state.hidePinyin = false;

    const collapsedRaw = readLocal(KEYS.collapsed, null);
    if (Array.isArray(collapsedRaw)) {
      state.collapsed = new Set(collapsedRaw.map(String).filter(function (id) { return validGrades.has(id); }));
    } else {
      state.collapsed = new Set(index.grades.map(function (grade) { return grade.id; }));
      const expandId = state.current ? state.current.gradeId : (index.grades[0] && index.grades[0].id);
      if (expandId) state.collapsed.delete(expandId);
    }
  }

  function saveCollapsed() {
    saveLocal(KEYS.collapsed, Array.from(state.collapsed));
  }

  function updateReadMeta() {
    if (!state.index) return;
    const meta = $('#read-meta');
    const pill = $('#read-pill');
    if (meta) meta.textContent = '小学必背课文 · ' + state.index.grades.length + ' 册 · ' + totalArticles() + ' 篇';
    if (pill) pill.textContent = '已读 ' + visitedCount() + ' / ' + totalArticles();
  }

  function allGradesCollapsed() {
    if (!state.index) return false;
    return state.index.grades.every(function (grade) { return state.collapsed.has(grade.id); });
  }

  function refreshCollapseAllButton() {
    const btn = $('#btn-read-collapse-all');
    if (!btn) return;
    const collapsed = allGradesCollapsed();
    btn.innerHTML = collapsed ? ICONS.expandAll : ICONS.collapseAll;
    const label = collapsed ? '全部展开' : '全部收起';
    btn.setAttribute('aria-label', label);
    btn.title = label;
    btn.dataset.tip = label;
  }

  function renderDirectory() {
    const dir = $('#read-directory');
    if (!dir || !state.index) return;
    const scrollTop = dir.scrollTop;
    const html = state.index.grades.map(function (grade) {
      const collapsed = state.collapsed.has(grade.id);
      const items = (grade.articles || []).map(function (article) {
        const active = state.current && state.current.gradeId === grade.id && state.current.articleId === article.id;
        const visited = state.visited.has(grade.id + ':' + article.id);
        return '<button type="button" class="read-article-item' + (active ? ' active' : '') + (visited ? ' visited' : '') +
          '" data-grade-id="' + escapeHtml(grade.id) + '" data-article-id="' + escapeHtml(article.id) + '" title="' + escapeHtml(article.title) + '">' +
          '<span class="read-item-no">' + escapeHtml(article.no) + '</span>' +
          '<span class="read-item-title">' + escapeHtml(article.title) + '</span>' +
          '<span class="read-item-mark" aria-hidden="true">' + (visited ? ICONS.check : '') + '</span>' +
          '</button>';
      }).join('');
      return '<section class="read-module' + (collapsed ? ' collapsed' : '') + '" data-read-module="' + escapeHtml(grade.id) + '">' +
        '<button type="button" class="read-module-head" data-read-grade-toggle="' + escapeHtml(grade.id) + '" aria-expanded="' + (collapsed ? 'false' : 'true') + '">' +
          '<span class="read-module-chevron" aria-hidden="true">' + ICONS.chevronDown + '</span>' +
          '<span class="read-module-title">' + escapeHtml(grade.shortTitle || grade.title) + '</span>' +
          '<span class="read-module-count">' + (grade.articles ? grade.articles.length : 0) + ' 篇</span>' +
        '</button>' +
        '<div class="read-article-list">' + items + '</div>' +
      '</section>';
    }).join('');
    dir.innerHTML = html;
    dir.scrollTop = scrollTop;
    refreshCollapseAllButton();
  }

  function renderDirectoryError(err) {
    const dir = $('#read-directory');
    if (dir) {
      dir.innerHTML = '<div class="read-error">' +
        '<strong>课文目录加载失败</strong>' +
        '<p>' + escapeHtml(err && err.message ? err.message : '请检查网络后重试') + '</p>' +
        '<button type="button" class="read-tool-btn" id="btn-read-retry">重新加载</button>' +
        '</div>';
      const retry = $('#btn-read-retry');
      if (retry) {
        retry.addEventListener('click', function () {
          state.initPromise = null;
          ensureInit();
        });
      }
    }
    const meta = $('#read-meta');
    if (meta) meta.textContent = '小学必背课文';
  }

  function syncModuleCollapsed(gradeId) {
    const module = $('#read-directory .read-module[data-read-module="' + cssEscape(gradeId) + '"]');
    if (!module) return;
    const collapsed = state.collapsed.has(gradeId);
    module.classList.toggle('collapsed', collapsed);
    const head = module.querySelector('.read-module-head');
    if (head) head.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  }

  function toggleGrade(gradeId) {
    if (!gradeId) return;
    if (state.collapsed.has(gradeId)) state.collapsed.delete(gradeId);
    else state.collapsed.add(gradeId);
    saveCollapsed();
    syncModuleCollapsed(gradeId);
    refreshCollapseAllButton();
  }

  function toggleAllGrades() {
    if (!state.index) return;
    const collapse = !allGradesCollapsed();
    if (collapse) state.index.grades.forEach(function (grade) { state.collapsed.add(grade.id); });
    else state.index.grades.forEach(function (grade) { state.collapsed.delete(grade.id); });
    saveCollapsed();
    state.index.grades.forEach(function (grade) { syncModuleCollapsed(grade.id); });
    refreshCollapseAllButton();
  }

  function loadGrade(gradeId) {
    if (state.grades[gradeId]) return Promise.resolve(state.grades[gradeId]);
    if (state.gradePromises[gradeId]) return state.gradePromises[gradeId];
    const promise = fetchJson(GRADE_URL + gradeId + '.json').then(function (data) {
      state.grades[gradeId] = data;
      delete state.gradePromises[gradeId];
      return data;
    }).catch(function (err) {
      delete state.gradePromises[gradeId];
      throw err;
    });
    state.gradePromises[gradeId] = promise;
    return promise;
  }

  function markDirectoryActive() {
    const dir = $('#read-directory');
    if (!dir) return;
    $$('.read-article-item', dir).forEach(function (item) {
      const active = !!state.current &&
        item.dataset.gradeId === state.current.gradeId &&
        item.dataset.articleId === state.current.articleId;
      item.classList.toggle('active', active);
    });
  }

  function markVisited(gradeId, articleId) {
    const key = gradeId + ':' + articleId;
    if (state.visited.has(key)) return;
    state.visited.add(key);
    const list = Array.from(state.visited);
    saveLocal(KEYS.visited, list.length > 400 ? list.slice(list.length - 400) : list);
    const item = findArticleButton(gradeId, articleId);
    if (item && !item.classList.contains('visited')) {
      item.classList.add('visited');
      const mark = item.querySelector('.read-item-mark');
      if (mark) mark.innerHTML = ICONS.check;
    }
    updateReadMeta();
  }

  function applyPinyinPref() {
    const articleEl = $('#read-article');
    if (articleEl) articleEl.classList.toggle('pinyin-hidden', state.hidePinyin);
    const btn = $('#btn-read-pinyin');
    if (!btn) return;
    const label = state.hidePinyin ? '显示拼音' : '隐藏拼音';
    const span = btn.querySelector('span');
    if (span) span.textContent = label;
    btn.setAttribute('aria-pressed', state.hidePinyin ? 'true' : 'false');
    btn.classList.toggle('is-hiding', state.hidePinyin);
    btn.title = label;
    btn.dataset.tip = label;
  }

  function togglePinyin() {
    state.hidePinyin = !state.hidePinyin;
    applyPinyinPref();
  }

  function applyReadFullscreen() {
    const on = Boolean(state.fullscreen);
    document.body.classList.toggle('read-fullscreen', on);
    const btn = $('#btn-read-fullscreen');
    if (!btn) return;
    const label = on ? '退出全屏' : '全屏显示';
    btn.classList.toggle('is-fullscreen', on);
    btn.setAttribute('aria-label', on ? '退出全屏显示' : '全屏显示文章');
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = label;
    btn.dataset.tip = label;
  }

  function toggleReadFullscreen() {
    if (!state.current) return;
    state.fullscreen = !state.fullscreen;
    applyReadFullscreen();
  }

  function exitReadFullscreen() {
    if (!state.fullscreen) return;
    state.fullscreen = false;
    applyReadFullscreen();
  }

  function setReadDrawerOpen(open) {
    const view = $('#view-read');
    if (!view) return;
    const isOpen = Boolean(open);
    view.classList.toggle('drawer-open', isOpen);
    const backdrop = $('#read-dir-backdrop');
    if (backdrop) backdrop.hidden = !isOpen;
    const toggle = $('#btn-read-dir-toggle');
    if (toggle) {
      const label = isOpen ? '收起文章目录' : '展开文章目录';
      toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      toggle.setAttribute('aria-label', label);
      toggle.title = label;
      toggle.dataset.tip = label;
    }
  }

  function scrollReadSelectionIntoView() {
    const dir = $('#read-directory');
    if (!dir) return;
    let target = null;
    if (state.current) {
      target = dir.querySelector('.read-article-item.active') ||
        dir.querySelector('.read-module[data-read-module="' + cssEscape(state.current.gradeId) + '"] .read-module-head');
    }
    if (!target) target = dir.querySelector('.read-module:not(.collapsed) .read-module-head') || dir.querySelector('.read-module-head');
    if (target) {
      try { target.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (err) {}
    } else {
      dir.scrollTop = 0;
    }
  }

  function openReadDrawerWithSelection() {
    setReadDrawerOpen(true);
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(scrollReadSelectionIntoView);
    });
  }

  const TRANS_WORD_CHAR_RE = /[\p{L}\p{N}]/u;

  function transTextHtml(text) {
    return Array.from(String(text || '')).map(function (ch) {
      if (/\s/.test(ch)) return ch;
      const cls = TRANS_WORD_CHAR_RE.test(ch) ? 'read-trans-char' : 'read-trans-punct';
      return '<span class="' + cls + '">' + escapeHtml(ch) + '</span>';
    }).join('');
  }

  function buildTranslationHtml(article) {
    const trans = Array.isArray(article.trans) ? article.trans : [];
    if (!trans.length) return '';
    const items = trans.map(function (item, index) {
      const orig = String(item && item.o ? item.o : '');
      const text = String(item && item.t ? item.t : '');
      if (!text) return '';
      return '<div class="read-trans-item" data-trans-index="' + index + '">' +
        (orig ? '<div class="read-trans-orig" data-text="' + escapeHtml(orig) + '">' + transTextHtml(orig) + '</div>' : '') +
        '<div class="read-trans-text" data-text="' + escapeHtml(text) + '">' + transTextHtml(text) + '</div>' +
        '</div>';
    }).join('');
    if (!items) return '';
    return '<section class="read-trans" aria-label="译文">' +
      '<div class="read-trans-head"><h2>译文</h2><span>参考译文 · 点击句子朗读</span></div>' +
      '<div class="read-trans-list">' + items + '</div>' +
      '</section>';
  }

  function renderArticle(grade, meta, article) {
    const eyebrow = $('#read-eyebrow');
    const title = $('#read-title');
    const container = $('#read-article');
    if (!container) return;
    if (eyebrow) eyebrow.textContent = (grade.shortTitle || grade.title) + ' · 第 ' + meta.no + ' 篇';
    if (title) title.textContent = article.title || meta.title;

    const html = article.lines.map(function (line, lineIndex) {
      let text = '';
      const inner = line.cells.map(function (cell) {
        const han = escapeHtml(cell[0]);
        text += cell[0];
        const py = cell[1] ? escapeHtml(cell[1]) : '';
        if (!py) return '<span class="read-punct">' + han + '</span>';
        const cls = 'read-cell' + (cell[2] ? ' is-poly' : '');
        return '<ruby class="' + cls + '"><span class="read-han">' + han + '</span><rt class="read-py">' + py + '</rt></ruby>';
      }).join('');
      return '<div class="read-line' + (line.align === 'center' ? ' is-center' : '') +
        '" data-line="' + lineIndex + '" data-text="' + escapeHtml(text) + '">' + inner + '</div>';
    }).join('');

    container.innerHTML = html + buildTranslationHtml(article);
    applyPinyinPref();
    clearSpeakingUI();
    const empty = $('#read-empty');
    const content = $('#read-content');
    if (empty) empty.hidden = true;
    if (content) content.hidden = false;
    container.scrollTop = 0;
  }

  function openArticle(gradeId, articleId) {
    if (!state.ready) return;
    const grade = findGrade(gradeId);
    const meta = findArticleMeta(grade, articleId);
    if (!grade || !meta) return;

    stopSpeaking();
    state.current = { gradeId: gradeId, articleId: articleId };
    saveLocal(KEYS.last, state.current);

    // 每次打开文章都默认显示拼音
    if (state.hidePinyin) {
      state.hidePinyin = false;
      applyPinyinPref();
    }

    if (state.collapsed.has(gradeId)) {
      state.collapsed.delete(gradeId);
      saveCollapsed();
      syncModuleCollapsed(gradeId);
      refreshCollapseAllButton();
    }
    markDirectoryActive();

    loadGrade(gradeId).then(function (data) {
      if (!state.current || state.current.gradeId !== gradeId || state.current.articleId !== articleId) return;
      const article = data && data.articles ? data.articles[articleId] : null;
      if (!article || !article.lines || !article.lines.length) {
        showToast('这篇课文暂无内容', 'warn');
        return;
      }
      markVisited(gradeId, articleId);
      renderArticle(grade, meta, article);
      const item = findArticleButton(gradeId, articleId);
      if (item) {
        try { item.scrollIntoView({ block: 'nearest' }); } catch (err) {}
      }
    }).catch(function () {
      if (!state.current || state.current.gradeId !== gradeId || state.current.articleId !== articleId) return;
      showToast('课文内容加载失败，请稍后重试', 'warn');
    });
  }

  function clearSpeakingUI() {
    const root = $('#read-article');
    if (!root) return;
    $$('.is-speaking', root).forEach(function (el) { el.classList.remove('is-speaking'); });
    $$('.is-hit', root).forEach(function (el) { el.classList.remove('is-hit'); });
    $$('.is-current', root).forEach(function (el) { el.classList.remove('is-current'); });
    state.speaking.charEl = null;
  }

  function stopCharTracking() {
    if (state.speaking.charTrack) {
      state.speaking.charTrack.stop();
      state.speaking.charTrack = null;
    }
    if (state.speaking.charTimer) {
      clearTimeout(state.speaking.charTimer);
      state.speaking.charTimer = null;
    }
    if (state.speaking.charStartTimer) {
      clearTimeout(state.speaking.charStartTimer);
      state.speaking.charStartTimer = null;
    }
    if (state.speaking.charEl) {
      state.speaking.charEl.classList.remove('is-current');
      state.speaking.charEl = null;
    }
  }

  function punctuationDwellFactor(el) {
    if (!el || !el.classList.contains('read-punct')) return 1;
    const text = (el.textContent || '').trim();
    if (/[。！？!?]/.test(text)) return 2.1;
    if (/[，、；：,;:]/.test(text)) return 1.5;
    return 1.2;
  }

  function calibrateCharStep(spokenAt, task, rate) {
    if (!spokenAt || !task || !task.charEls || task.charEls.length < 3) return;
    const now = global.performance && typeof global.performance.now === 'function'
      ? global.performance.now() : Date.now();
    const elapsed = now - spokenAt;
    if (elapsed < 200) return;
    const step = Math.max(90, Math.round(charStepEstimate / (rate || 0.86)));
    let factorSum = 0;
    for (let k = 0; k < task.charEls.length; k++) factorSum += punctuationDwellFactor(task.charEls[k]);
    const predicted = step * factorSum;
    if (!(predicted > 0)) return;
    const ratio = elapsed / predicted;
    if (!(ratio > 0.45 && ratio < 2.2)) return;
    const next = charStepEstimate * (0.55 + 0.45 * ratio);
    charStepEstimate = Math.round(Math.min(380, Math.max(130, next)));
  }

  function startCharTracking(els, token, rate) {
    if (token !== state.speaking.token) return null;
    stopCharTracking();
    if (!els || !els.length) return null;
    const step = Math.max(90, Math.round(charStepEstimate / (rate || 0.86)));
    let i = 0;
    let timer = null;

    function paint() {
      const el = els[i];
      const highlightable = el && (el.classList.contains('read-cell') || el.classList.contains('read-trans-char'));
      if (highlightable) {
        if (state.speaking.charEl !== el) {
          if (state.speaking.charEl) state.speaking.charEl.classList.remove('is-current');
          state.speaking.charEl = el;
          el.classList.add('is-current');
        }
      } else if (state.speaking.charEl) {
        // 标点符号和空白不显示高亮
        state.speaking.charEl.classList.remove('is-current');
        state.speaking.charEl = null;
      }
    }

    function clearTimer() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    }

    function schedule() {
      clearTimer();
      if (i >= els.length - 1) return;
      timer = setTimeout(tick, Math.max(40, Math.round(step * punctuationDwellFactor(els[i]))));
    }

    function tick() {
      timer = null;
      if (token !== state.speaking.token) return;
      if (i >= els.length - 1) return;
      i += 1;
      paint();
      schedule();
    }

    const track = {
      seek: function (index) {
        if (token !== state.speaking.token) return;
        if (typeof index !== 'number' || index < 0) return;
        i = Math.min(index, els.length - 1);
        paint();
        schedule();
      },
      stop: function () {
        clearTimer();
      }
    };

    state.speaking.charTrack = track;
    paint();
    schedule();
    return track;
  }

  function collectLineCharEls(lineEl) {
    const out = [];
    if (!lineEl) return out;
    $$('.read-cell, .read-punct', lineEl).forEach(function (el) {
      const labelEl = el.classList.contains('read-cell') ? el.querySelector('.read-han') : el;
      const text = labelEl ? labelEl.textContent : '';
      Array.from(String(text || '')).forEach(function (ch) {
        if (!/\s/.test(ch)) out.push(el);
      });
    });
    return out;
  }

  function collectTransCharEls(partEl) {
    const out = [];
    if (!partEl) return out;
    $$('.read-trans-char, .read-trans-punct', partEl).forEach(function (el) {
      if (!/\s/.test(el.textContent || '')) out.push(el);
    });
    return out;
  }

  function setSpeakingTarget(target) {
    const root = $('#read-article');
    if (root) {
      $$('.is-speaking', root).forEach(function (el) { el.classList.remove('is-speaking'); });
    }
    if (!target) return;
    target.classList.add('is-speaking');
    state.speaking.highlighted = target;
    try { target.scrollIntoView({ block: 'nearest' }); } catch (err) {}
  }

  function stopSpeaking() {
    state.speaking.token++;
    state.speaking.mode = null;
    state.speaking.target = null;
    state.speaking.highlighted = null;
    state.speaking.hitEl = null;
    if (state.speaking.timer) {
      clearTimeout(state.speaking.timer);
      state.speaking.timer = null;
    }
    stopCharTracking();
    if (speechSupported()) {
      try { global.speechSynthesis.cancel(); } catch (err) {}
    }
    clearSpeakingUI();
  }

  function splitTextForSpeech(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    const chars = Array.from(clean);
    const chunks = [];
    let current = '';
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      current += ch;
      const isEnd = /[。！？!?；;]/.test(ch);
      const isComma = /[，,、：:]/.test(ch);
      if (isEnd || (isComma && current.length >= 14) || current.length >= 32) {
        chunks.push(current);
        current = '';
      }
    }
    if (current.trim()) chunks.push(current);
    return chunks.map(function (part) { return part.trim(); }).filter(Boolean);
  }

  function speakSequence(items, mode) {
    if (!speechSupported()) {
      showToast('当前浏览器不支持朗读', 'warn');
      return;
    }
    stopSpeaking();
    if (!state.voice) loadVoice();
    const token = state.speaking.token;
    state.speaking.mode = mode;
    state.speaking.target = items.length && items[0] ? (items[0].target || null) : null;

    const tasks = [];
    items.forEach(function (item) {
      if (!item) return;
      const target = item.target || null;
      const lineChars = item.lineEl ? collectLineCharEls(item.lineEl) : (item.charEls || null);
      let charOffset = 0;
      splitTextForSpeech(item.text || '').forEach(function (chunk) {
        let charEls = null;
        let charStarts = null;
        if (lineChars) {
          let unit = 0;
          let count = 0;
          charStarts = [];
          Array.from(String(chunk)).forEach(function (ch) {
            if (!/\s/.test(ch)) {
              charStarts.push(unit);
              count += 1;
            }
            unit += ch.length;
          });
          charEls = lineChars.slice(charOffset, charOffset + count);
          charOffset += count;
        }
        tasks.push({ text: chunk, target: target, charEls: charEls, charStarts: charStarts });
      });
    });

    if (!tasks.length) {
      state.speaking.mode = null;
      state.speaking.target = null;
      return;
    }

    let index = 0;
    const gap = 50;

    function finish() {
      if (token !== state.speaking.token) return;
      state.speaking.mode = null;
      state.speaking.target = null;
      state.speaking.highlighted = null;
      state.speaking.hitEl = null;
      stopCharTracking();
      clearSpeakingUI();
    }

    function next() {
      if (token !== state.speaking.token) return;
      if (index >= tasks.length) {
        finish();
        return;
      }
      const task = tasks[index++];
      if (task.target && task.target !== state.speaking.highlighted) {
        setSpeakingTarget(task.target);
      }
      stopCharTracking();
      const utterance = new global.SpeechSynthesisUtterance(task.text);
      const rate = 0.8;
      utterance.lang = 'zh-CN';
      utterance.rate = rate;
      utterance.pitch = 1.03;
      if (state.voice) utterance.voice = state.voice;

      let charStarted = false;
      let spokenAt = 0;
      let track = null;
      const beginChars = function () {
        if (charStarted || token !== state.speaking.token) return;
        charStarted = true;
        spokenAt = global.performance && typeof global.performance.now === 'function'
          ? global.performance.now() : Date.now();
        if (state.speaking.charStartTimer) {
          clearTimeout(state.speaking.charStartTimer);
          state.speaking.charStartTimer = null;
        }
        if (task.charEls && task.charEls.length) track = startCharTracking(task.charEls, token, rate);
      };
      utterance.onstart = beginChars;
      utterance.onboundary = function (event) {
        if (!track || token !== state.speaking.token) return;
        if (!event || typeof event.charIndex !== 'number' || !task.charStarts || !task.charStarts.length) return;
        let idx = 0;
        for (let k = 0; k < task.charStarts.length; k++) {
          if (task.charStarts[k] <= event.charIndex) idx = k;
          else break;
        }
        track.seek(idx);
      };
      utterance.onend = function () {
        if (token !== state.speaking.token) return;
        calibrateCharStep(spokenAt, task, rate);
        stopCharTracking();
        state.speaking.timer = setTimeout(next, gap);
      };
      utterance.onerror = function () {
        if (token !== state.speaking.token) return;
        stopCharTracking();
        state.speaking.timer = setTimeout(next, gap);
      };
      try {
        if (global.speechSynthesis.paused) {
          try { global.speechSynthesis.resume(); } catch (err) {}
        }
        global.speechSynthesis.speak(utterance);
      } catch (err) {
        stopCharTracking();
        state.speaking.timer = setTimeout(next, gap);
      }
      if (task.charEls && task.charEls.length) {
        state.speaking.charStartTimer = setTimeout(function () {
          state.speaking.charStartTimer = null;
          beginChars();
        }, 140);
      }
    }

    // Chrome 在 cancel() 后立即 speak 容易吞掉开头，稍等引擎清空后再开始
    state.speaking.timer = setTimeout(next, 180);
  }

  let longPressTimer = null;
  let longPressStart = null;
  let longPressFired = false;
  const LONG_PRESS_MS = 600;
  const LONG_PRESS_MOVE = 10;

  function clearLongPressTimer() {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  }

  function handleArticlePointerDown(event) {
    longPressFired = false;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const cell = event.target && event.target.closest ? event.target.closest('.read-cell') : null;
    if (!cell) return;
    const hanEl = cell.querySelector('.read-han');
    const char = hanEl ? hanEl.textContent.trim() : '';
    if (!char) return;
    const pyEl = cell.querySelector('.read-py');
    const pinyin = pyEl ? pyEl.textContent.trim() : '';
    longPressStart = { x: event.clientX, y: event.clientY };
    clearLongPressTimer();
    longPressTimer = setTimeout(function () {
      longPressTimer = null;
      longPressStart = null;
      longPressFired = true;
      stopSpeaking();
      if (global.WriteApp && typeof global.WriteApp.openCustomChar === 'function') {
        global.WriteApp.openCustomChar(char, pinyin);
      } else {
        showToast('长按进入书写功能暂不可用', 'warn');
      }
    }, LONG_PRESS_MS);
  }

  function handleLongPressMove(event) {
    if (!longPressTimer || !longPressStart) return;
    if (Math.abs(event.clientX - longPressStart.x) > LONG_PRESS_MOVE ||
        Math.abs(event.clientY - longPressStart.y) > LONG_PRESS_MOVE) {
      clearLongPressTimer();
      longPressStart = null;
    }
  }

  function handleLongPressEnd() {
    clearLongPressTimer();
    longPressStart = null;
  }

  function handleArticleContextMenu(event) {
    if (event.target && event.target.closest && event.target.closest('.read-cell')) {
      event.preventDefault();
    }
  }

  function handleArticleClick(event) {
    if (!event.target || !event.target.closest) return;
    if (longPressFired) {
      longPressFired = false;
      return;
    }

    const transItem = event.target.closest('.read-trans-item');
    if (transItem) {
      if (state.speaking.mode === 'trans' && state.speaking.target === transItem) {
        stopSpeaking();
        return;
      }
      const origEl = transItem.querySelector('.read-trans-orig');
      const textEl = transItem.querySelector('.read-trans-text');
      const orig = origEl ? (origEl.dataset.text || '') : '';
      const trans = textEl ? (textEl.dataset.text || '') : '';
      const items = [];
      if (orig) items.push({ text: orig, target: transItem, charEls: collectTransCharEls(origEl) });
      if (trans) items.push({ text: trans, target: transItem, charEls: collectTransCharEls(textEl) });
      if (!items.length) return;
      speakSequence(items, 'trans');
      return;
    }

    const line = event.target.closest('.read-line');
    if (!line) return;

    const cell = event.target.closest('.read-cell');
    if (cell) {
      const hanEl = cell.querySelector('.read-han');
      const charText = hanEl ? hanEl.textContent.trim() : '';
      if (!charText) return;
      if (state.speaking.mode === 'char' && state.speaking.hitEl === cell) {
        stopSpeaking();
        return;
      }
      speakSequence([{ text: charText, target: line }], 'char');
      state.speaking.hitEl = cell;
      cell.classList.add('is-hit');
      return;
    }

    const lineText = line.dataset.text || '';
    if (!lineText) return;
    if (state.speaking.mode === 'line' && state.speaking.target === line) {
      stopSpeaking();
      return;
    }
    speakSequence([{ text: lineText, target: line, lineEl: line }], 'line');
  }

  function bindEvents() {
    const dir = $('#read-directory');
    if (dir) {
      dir.addEventListener('click', function (event) {
        const head = event.target.closest('[data-read-grade-toggle]');
        if (head) {
          toggleGrade(head.dataset.readGradeToggle);
          return;
        }
        const item = event.target.closest('.read-article-item');
        if (item) {
          openArticle(item.dataset.gradeId, item.dataset.articleId);
          setReadDrawerOpen(false);
        }
      });
    }
    const readDirToggle = $('#btn-read-dir-toggle');
    if (readDirToggle) {
      readDirToggle.addEventListener('click', function () {
        setReadDrawerOpen(!$('#view-read').classList.contains('drawer-open'));
      });
    }
    const readDirBackdrop = $('#read-dir-backdrop');
    if (readDirBackdrop) readDirBackdrop.addEventListener('click', function () { setReadDrawerOpen(false); });
    const collapseAll = $('#btn-read-collapse-all');
    if (collapseAll) collapseAll.addEventListener('click', toggleAllGrades);

    const article = $('#read-article');
    if (article) {
      article.addEventListener('click', handleArticleClick);
      article.addEventListener('pointerdown', handleArticlePointerDown);
      article.addEventListener('contextmenu', handleArticleContextMenu);
    }
    document.addEventListener('pointermove', handleLongPressMove, true);
    document.addEventListener('pointerup', handleLongPressEnd, true);
    document.addEventListener('pointercancel', handleLongPressEnd, true);

    const pinyinBtn = $('#btn-read-pinyin');
    if (pinyinBtn) pinyinBtn.addEventListener('click', togglePinyin);

    const fullscreenBtn = $('#btn-read-fullscreen');
    if (fullscreenBtn) fullscreenBtn.addEventListener('click', toggleReadFullscreen);
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      setReadDrawerOpen(false);
      exitReadFullscreen();
    });
  }

  function ensureInit() {
    if (state.ready) return Promise.resolve();
    if (state.initPromise) return state.initPromise;
    state.initPromise = fetchJson(INDEX_URL)
      .then(function (index) {
        if (!index || !Array.isArray(index.grades) || !index.grades.length) {
          throw new Error('课文目录为空');
        }
        state.index = index;
        restorePrefs();
        renderDirectory();
        updateReadMeta();
        applyPinyinPref();
        state.ready = true;
        if (state.current) {
          openArticle(state.current.gradeId, state.current.articleId);
        }
      })
      .catch(function (err) {
        state.initPromise = null;
        renderDirectoryError(err);
      });
    return state.initPromise;
  }

  function enter() {
    if (state.ready) {
      openReadDrawerWithSelection();
      return;
    }
    setReadDrawerOpen(true);
    ensureInit().then(function () {
      if (!state.ready) return;
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(scrollReadSelectionIntoView);
      });
    });
  }

  function leave() {
    setReadDrawerOpen(false);
    exitReadFullscreen();
    stopSpeaking();
  }

  initSpeech();
  bindEvents();
  applyPinyinPref();
  applyReadFullscreen();

  global.ReadView = {
    enter: enter,
    leave: leave
  };
})(window);
