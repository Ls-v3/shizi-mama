(function (global) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const FONT_FAMILY = '"Pinyin Standard", "Microsoft YaHei", sans-serif';
  const COLORS = {
    standard: '#17324a',
    guide: '#c3ccd8',
    stroke: '#2563eb'
  };

  class PinyinBoard {
    constructor(options) {
      const opts = options || {};
      const self = this;
      this.topRow = opts.topRow;
      this.bottomRow = opts.bottomRow;
      this.topGlyphs = opts.topGlyphs;
      this.bottomGlyphs = opts.bottomGlyphs;
      this.topStrokes = opts.topStrokes;
      this.bottomStrokes = opts.bottomStrokes;
      this.topLabel = opts.topLabel || null;
      this.bottomLabel = opts.bottomLabel || null;
      this.statusCard = opts.statusCard || null;
      this.statusTitle = opts.statusTitle || null;
      this.statusText = opts.statusText || null;
      this.progressFill = opts.progressFill || null;
      this.progressLabel = opts.progressLabel || null;
      this.onFinish = typeof opts.onFinish === 'function' ? opts.onFinish : null;
      this.onSpeak = typeof opts.onSpeak === 'function' ? opts.onSpeak : null;
      this.onSpeakLetter = typeof opts.onSpeakLetter === 'function' ? opts.onSpeakLetter : null;

      this.lesson = null;
      this.letters = [];
      this.mode = 'trace';
      this.finished = false;
      this.key = '';
      this.char = '';
      this.strokes = 0;

      this._destroyed = false;
      this._token = 0;
      this._mountTries = 0;
      this._xRatio = 0.43;
      this._slots = { top: [], bottom: [] };
      this._glyphModes = { top: 'none', bottom: 'none' };
      this._live = { top: null, bottom: null };
      this._resizeTimer = null;
      this._lastSizes = '';

      this._rows = {
        top: { row: this.topRow, glyphs: this.topGlyphs, strokes: this.topStrokes, label: this.topLabel },
        bottom: { row: this.bottomRow, glyphs: this.bottomGlyphs, strokes: this.bottomStrokes, label: this.bottomLabel }
      };

      this._onTopDown = function (event) { self.handlePointerDown('top', event); };
      this._onBottomDown = function (event) { self.handlePointerDown('bottom', event); };
      this._onTopClick = function (event) { self.handleExampleClick(event); };
      this._onPointerMove = function (event) { self.handlePointerMove(event); };
      this._onPointerUp = function (event) { self.handlePointerUp(event); };
      this._onResize = function () { self.scheduleResize(); };

      if (this.topRow) this.topRow.addEventListener('pointerdown', this._onTopDown);
      if (this.topRow) this.topRow.addEventListener('click', this._onTopClick);
      if (this.bottomRow) this.bottomRow.addEventListener('pointerdown', this._onBottomDown);
      global.addEventListener('pointermove', this._onPointerMove);
      global.addEventListener('pointerup', this._onPointerUp);
      global.addEventListener('pointercancel', this._onPointerUp);
      global.addEventListener('resize', this._onResize);
      global.addEventListener('orientationchange', this._onResize);
    }

    async setLesson(lesson, mode) {
      if (mode === 'trace' || mode === 'quiz') this.mode = mode;
      this.lesson = lesson;
      this.letters = Array.isArray(lesson.letters) ? lesson.letters.slice() : [];
      this.key = 'pinyin:' + lesson.id;
      this.char = lesson.title || this.letters.join(' ');
      this.strokes = this.letters.length;
      this._destroyed = false;
      this._mountTries = 0;
      this.setStatus('info', '正在加载拼音…', '');
      this.setProgress(0, 0);
      await this.ensureFont();
      if (this._destroyed) return;
      this.startRun();
    }

    async ensureFont() {
      try {
        if (document.fonts && document.fonts.load) {
          await document.fonts.load('400 100px "Pinyin Standard"');
        }
      } catch (err) {}
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        ctx.font = '400 100px ' + FONT_FAMILY;
        const metrics = ctx.measureText('x');
        const ascent = metrics && metrics.actualBoundingBoxAscent ? metrics.actualBoundingBoxAscent : 43;
        this._xRatio = ascent / 100 > 0.2 ? ascent / 100 : 0.43;
      } catch (err) {
        this._xRatio = 0.43;
      }
    }

    startRun() {
      this._token += 1;
      const token = this._token;
      this.clearLiveAll();
      this.finished = false;
      if (this._destroyed || !this.lesson || !this.topRow || !this.bottomRow) return;

      const topRect = this.topRow.getBoundingClientRect();
      const bottomRect = this.bottomRow.getBoundingClientRect();
      const w = Math.floor(Math.min(topRect.width, bottomRect.width));
      const hTop = Math.floor(topRect.height);
      const hBottom = Math.floor(bottomRect.height);
      if (w < 40 || hTop < 40 || hBottom < 40) {
        this._mountTries += 1;
        if (this._mountTries > 12) {
          this.setStatus('error', '四线三格显示异常', '请重新进入页面再试。');
          return;
        }
        const self = this;
        global.setTimeout(function () {
          if (token === self._token && !self._destroyed) self.startRun();
        }, 120);
        return;
      }

      this._mountTries = 0;
      this._lastSizes = w + 'x' + hTop + 'x' + hBottom;
      this.clearStrokes();
      this._slots = {
        top: this.letters.map(function () { return false; }),
        bottom: this.letters.map(function () { return false; })
      };
      if (this.topRow) {
        const clickable = this.mode === 'trace';
        this.topRow.classList.toggle('is-example-clickable', clickable);
        if (clickable) this.topRow.setAttribute('title', '点击拼音字母听读音');
        else this.topRow.removeAttribute('title');
      }

      if (this.mode === 'trace') {
        this._glyphModes = { top: 'standard', bottom: 'guide' };
        this.setLabels('规范演示 · 点击听读音', '我来写');
        this.setStatus('info', '描红引导', '看上面四线三格，在下面描写拼音字母；点击上面的字母可以听读音');
        this.speak('看上面的四线三格，在下面描写这' + this.letters.length + '个拼音字母。');
      } else {
        this._glyphModes = { top: 'none', bottom: 'none' };
        this.setLabels('默写 · 上', '默写 · 下');
        this.setStatus('info', '默写挑战', '上下两个四线三格各默写一遍，写完点「写好了」');
        this.speak('请在上下两个四线三格里各默写一遍，写完点写好了。');
      }

      this.renderRow('top');
      this.renderRow('bottom');
      this.updateProgress();
    }

    renderRow(rowKey) {
      const item = this._rows[rowKey];
      if (!item || !item.row || !item.glyphs || !item.strokes) return;
      const w = item.row.clientWidth;
      const h = item.row.clientHeight;
      if (!w || !h) return;
      [item.glyphs, item.strokes].forEach(function (svg) {
        svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
        svg.setAttribute('preserveAspectRatio', 'none');
      });
      item.glyphs.innerHTML = '';
      const glyphMode = this._glyphModes[rowKey];
      if (glyphMode === 'none' || !this.letters.length) return;

      let measureCtx = null;
      try {
        const canvas = document.createElement('canvas');
        measureCtx = canvas.getContext('2d');
        measureCtx.font = '400 100px ' + FONT_FAMILY;
      } catch (err) {}

      const count = this.letters.length;
      const slotWidth = w / count;
      const middleSpace = h / 3;
      const baseFont = middleSpace / this._xRatio;
      const fill = glyphMode === 'guide' ? COLORS.guide : COLORS.standard;

      this.letters.forEach(function (letter, index) {
        let fontSize = baseFont;
        if (measureCtx) {
          const measured = measureCtx.measureText(letter).width || 50;
          const fitSize = (slotWidth * 0.82 / measured) * 100;
          if (fitSize < fontSize) fontSize = fitSize;
        }
        const text = document.createElementNS(SVG_NS, 'text');
        text.setAttribute('x', String(Math.round((index + 0.5) * slotWidth)));
        text.setAttribute('y', String(Math.round(middleSpace * 2)));
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('font-family', FONT_FAMILY);
        text.setAttribute('font-size', String(Math.round(fontSize * 10) / 10));
        text.setAttribute('font-weight', '400');
        text.setAttribute('fill', fill);
        text.textContent = letter;
        item.glyphs.appendChild(text);
      });
    }

    clearStrokes() {
      const self = this;
      ['top', 'bottom'].forEach(function (key) {
        const item = self._rows[key];
        if (item && item.strokes) item.strokes.innerHTML = '';
        self._live[key] = null;
      });
    }

    clearLiveAll() {
      const self = this;
      ['top', 'bottom'].forEach(function (key) {
        self._live[key] = null;
      });
    }

    canWrite(rowKey) {
      if (this._destroyed || this.finished || !this.lesson) return false;
      if (this.mode === 'trace') return rowKey === 'bottom';
      return rowKey === 'top' || rowKey === 'bottom';
    }

    pressureWidth(event, height) {
      let pressure = 0.5;
      if (event.pointerType !== 'mouse' && typeof event.pressure === 'number' && event.pressure > 0) {
        pressure = Math.max(0, Math.min(1, event.pressure));
      }
      const minW = Math.max(2, height * 0.018);
      const maxW = Math.max(minW + 2, height * 0.075);
      return minW + (maxW - minW) * pressure;
    }

    handleExampleClick(event) {
      if (this._destroyed || this.mode !== 'trace' || !this.lesson || !this.letters.length) return;
      const glyphs = this.topGlyphs;
      if (!glyphs) return;
      const rect = glyphs.getBoundingClientRect();
      if (!rect.width) return;
      const ratio = (event.clientX - rect.left) / rect.width;
      const index = Math.max(0, Math.min(this.letters.length - 1, Math.floor(ratio * this.letters.length)));
      this.speakLetter(this.letters[index]);
    }

    speakLetter(letter) {
      if (this.onSpeakLetter) this.onSpeakLetter(letter);
    }

    handlePointerDown(rowKey, event) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.isPrimary === false) return;
      if (!this.canWrite(rowKey)) return;
      const item = this._rows[rowKey];
      if (!item || !item.row || !item.strokes) return;
      this.settleLive(rowKey);
      const rect = item.strokes.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      if (!width || !height) return;
      const count = Math.max(1, this.letters.length);
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const slot = Math.max(0, Math.min(count - 1, Math.floor((x / width) * count)));
      const group = document.createElementNS(SVG_NS, 'g');
      group.setAttribute('class', 'pinyin-stroke');
      group.setAttribute('data-slot', String(slot));
      item.strokes.appendChild(group);
      this._live[rowKey] = {
        group: group,
        pointerId: event.pointerId,
        rect: rect,
        slot: slot,
        lastX: x,
        lastY: y,
        lastW: this.pressureWidth(event, height),
        moved: false
      };
    }

    handlePointerMove(event) {
      if (this._live.top && this._live.top.pointerId === event.pointerId) this.addPressureMove('top', event);
      if (this._live.bottom && this._live.bottom.pointerId === event.pointerId) this.addPressureMove('bottom', event);
    }

    addPressureMove(rowKey, event) {
      const live = this._live[rowKey];
      if (!live) return;
      const height = live.rect.height;
      let points = [event];
      try {
        if (typeof event.getCoalescedEvents === 'function') {
          const coalesced = event.getCoalescedEvents();
          if (coalesced && coalesced.length) points = coalesced;
        }
      } catch (err) {}
      for (const ev of points) {
        const x = ev.clientX - live.rect.left;
        const y = ev.clientY - live.rect.top;
        const dx = x - live.lastX;
        const dy = y - live.lastY;
        if (dx * dx + dy * dy < 0.5) continue;
        const targetW = this.pressureWidth(ev, height);
        const width = live.moved ? live.lastW * 0.5 + targetW * 0.5 : targetW;
        const line = document.createElementNS(SVG_NS, 'line');
        line.setAttribute('x1', live.lastX.toFixed(2));
        line.setAttribute('y1', live.lastY.toFixed(2));
        line.setAttribute('x2', x.toFixed(2));
        line.setAttribute('y2', y.toFixed(2));
        line.setAttribute('stroke', COLORS.stroke);
        line.setAttribute('stroke-width', width.toFixed(2));
        line.setAttribute('stroke-linecap', 'round');
        live.group.appendChild(line);
        live.lastX = x;
        live.lastY = y;
        live.lastW = width;
        live.moved = true;
      }
    }

    handlePointerUp(event) {
      const self = this;
      ['top', 'bottom'].forEach(function (rowKey) {
        const live = self._live[rowKey];
        if (!live || live.pointerId !== event.pointerId) return;
        if (event.type === 'pointercancel') {
          if (live.group && live.group.parentNode) live.group.parentNode.removeChild(live.group);
          self._live[rowKey] = null;
          return;
        }
        if (live.moved) {
          self._slots[rowKey][live.slot] = true;
        } else if (live.group && live.group.parentNode) {
          live.group.parentNode.removeChild(live.group);
        }
        self._live[rowKey] = null;
        self.updateProgress();
        if (!self.finished) {
          const count = self.letters.length;
          if (self.mode === 'trace') {
            self.setStatus('info', '继续书写', '把 ' + count + ' 个拼音字母都写完，再点「写好了」');
          } else {
            self.setStatus('info', '继续书写', '上下两行共 ' + (count * 2) + ' 个拼音字母，写完点「写好了」');
          }
        }
      });
    }

    settleLive(rowKey) {
      const live = this._live[rowKey];
      if (!live) return;
      if (live.moved) this._slots[rowKey][live.slot] = true;
      else if (live.group && live.group.parentNode) live.group.parentNode.removeChild(live.group);
      this._live[rowKey] = null;
    }

    updateProgress() {
      const count = this.letters.length;
      const rows = this.mode === 'trace' ? ['bottom'] : ['top', 'bottom'];
      let total = 0;
      let done = 0;
      const self = this;
      rows.forEach(function (key) {
        total += count;
        (self._slots[key] || []).forEach(function (filled) { if (filled) done += 1; });
      });
      this.setProgress(done, total);
    }

    finish() {
      if (!this.lesson || this.finished) return;
      this.settleLive('top');
      this.settleLive('bottom');
      this.updateProgress();
      const count = this.letters.length;
      if (this.mode === 'trace') {
        const complete = this._slots.bottom.length === count && this._slots.bottom.every(Boolean);
        if (!complete) {
          this.setStatus('info', '还没写完', '请把下面四线三格的 ' + count + ' 个拼音字母都写完，再点「写好了」');
          this.speak('请把下面的拼音字母都写完，再点写好了。');
          return;
        }
        this.finishRun('trace');
        return;
      }
      const topDone = this._slots.top.length === count && this._slots.top.every(Boolean);
      const bottomDone = this._slots.bottom.length === count && this._slots.bottom.every(Boolean);
      if (!topDone || !bottomDone) {
        this.setStatus('info', '还没写完', '请把上下两个四线三格的拼音都写完，再点「写好了」');
        this.speak('请把上下两行的拼音都写完，再点写好了。');
        return;
      }
      this.finishRun('quiz');
    }

    finishRun(mode) {
      this.finished = true;
      const count = this.letters.length;
      if (mode === 'trace') {
        this._glyphModes = { top: 'standard', bottom: 'none' };
        this.renderRow('top');
        this.renderRow('bottom');
        this.setLabels('规范写法 · 点击听读音', '我的书写');
        this.setProgress(count, count);
        this.setStatus('ok', '描红完成', '点击眼睛，自己默写吧');
        this.speak('描红完成，点击眼睛，自己默写吧。');
        this.emitFinish('trace', true);
        return;
      }
      this._glyphModes = { top: 'standard', bottom: 'none' };
      const topItem = this._rows.top;
      if (topItem && topItem.strokes) topItem.strokes.innerHTML = '';
      this.renderRow('top');
      this.renderRow('bottom');
      this.setLabels('规范写法', '我的书写');
      this.setProgress(count * 2, count * 2);
      this.setStatus('ok', '书写完成', '对比上面规范写法与下面你的书写');
      this.speak('写好了！上面是规范拼音，下面是你的书写，对比一下。');
      this.emitFinish('quiz', true);
    }

    emitFinish(mode, passed) {
      if (!this.onFinish || !this.lesson) return;
      this.onFinish({
        char: this.lesson.title,
        key: 'pinyin:' + this.lesson.id,
        kind: 'pinyin',
        mode: mode,
        mistakes: 0,
        completed: true,
        passed: passed
      });
    }

    reset() {
      if (!this.lesson) return;
      this.startRun();
    }

    setMode(mode) {
      if (mode !== 'trace' && mode !== 'quiz') return;
      if (this.mode === mode) return;
      this.mode = mode;
      if (!this.lesson) return;
      this.startRun();
    }

    scheduleResize() {
      if (!this.lesson) return;
      global.clearTimeout(this._resizeTimer);
      const self = this;
      this._resizeTimer = global.setTimeout(function () {
        if (self._destroyed || !self.lesson || !self.topRow || !self.bottomRow) return;
        const topRect = self.topRow.getBoundingClientRect();
        const bottomRect = self.bottomRow.getBoundingClientRect();
        const key = Math.floor(Math.min(topRect.width, bottomRect.width)) + 'x' + Math.floor(topRect.height) + 'x' + Math.floor(bottomRect.height);
        if (key === self._lastSizes) return;
        self.startRun();
      }, 250);
    }

    setLabels(top, bottom) {
      if (this.topLabel) this.topLabel.textContent = top;
      if (this.bottomLabel) this.bottomLabel.textContent = bottom;
    }

    setStatus(kind, title, text) {
      if (this.statusCard) this.statusCard.dataset.kind = kind;
      if (this.statusTitle) this.statusTitle.textContent = title;
      if (this.statusText) this.statusText.textContent = text || '';
    }

    setProgress(done, total) {
      const safeTotal = Math.max(0, Number(total) || 0);
      const safeDone = Math.max(0, Math.min(Number(done) || 0, safeTotal));
      if (this.progressFill) {
        this.progressFill.style.width = safeTotal ? Math.round((safeDone / safeTotal) * 100) + '%' : '0%';
      }
      if (this.progressLabel) {
        this.progressLabel.textContent = safeDone + ' / ' + safeTotal + ' 个';
      }
    }

    speak(text) {
      if (this.onSpeak) this.onSpeak(text);
    }

    destroy() {
      this._destroyed = true;
      this._token += 1;
      global.clearTimeout(this._resizeTimer);
      if (this.topRow) this.topRow.removeEventListener('pointerdown', this._onTopDown);
      if (this.topRow) this.topRow.removeEventListener('click', this._onTopClick);
      if (this.bottomRow) this.bottomRow.removeEventListener('pointerdown', this._onBottomDown);
      global.removeEventListener('pointermove', this._onPointerMove);
      global.removeEventListener('pointerup', this._onPointerUp);
      global.removeEventListener('pointercancel', this._onPointerUp);
      global.removeEventListener('resize', this._onResize);
      global.removeEventListener('orientationchange', this._onResize);
      this.clearStrokes();
      const self = this;
      ['top', 'bottom'].forEach(function (key) {
        const item = self._rows[key];
        if (item && item.glyphs) item.glyphs.innerHTML = '';
      });
      this.lesson = null;
      this.letters = [];
    }
  }

  global.PinyinBoard = PinyinBoard;
})(window);
