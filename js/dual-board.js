(function (global) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const COLORS = {
    stroke: '#1f2937',
    outline: '#c3cad4',
    highlight: '#f59e0b',
    drawing: '#2563eb',
    userStroke: '#2563eb'
  };

  const dataCache = new Map();

  function loadData(char) {
    if (dataCache.has(char)) return dataCache.get(char);
    const offline = global.__ZISHU_DATA__ && global.__ZISHU_DATA__.hanzi;
    const protocol = global.location && global.location.protocol;
    const isLocal = Boolean(protocol) && !/^https?:$/.test(protocol);
    const hasOffline = Boolean(offline && Object.prototype.hasOwnProperty.call(offline, char));
    const promise = isLocal && hasOffline
      ? Promise.resolve(offline[char])
      : new Promise(function (resolve, reject) {
          const local = 'data/hanzi/' + encodeURIComponent(char) + '.json';
          fetch(local, { cache: 'force-cache' })
            .then(function (res) {
              if (!res.ok) throw new Error('local data missing');
              return res.json();
            })
            .catch(function () {
              if (hasOffline) return offline[char];
              const remote = 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1/' + encodeURIComponent(char) + '.json';
              return fetch(remote).then(function (res) {
                if (!res.ok) throw new Error('remote data missing');
                return res.json();
              });
            })
            .then(resolve)
            .catch(reject);
        });
    dataCache.set(char, promise);
    promise.catch(function () { dataCache.delete(char); });
    return promise;
  }

  class DualPracticeBoard {
    constructor(options) {
      const opts = options || {};
      const self = this;
      this.leftHost = opts.leftHost;
      this.rightHost = opts.rightHost;
      this.leftGrid = opts.leftGrid || null;
      this.rightGrid = opts.rightGrid || null;
      this.leftLabel = opts.leftLabel || null;
      this.rightLabel = opts.rightLabel || null;
      this.statusCard = opts.statusCard || null;
      this.statusTitle = opts.statusTitle || null;
      this.statusText = opts.statusText || null;
      this.progressFill = opts.progressFill || null;
      this.progressLabel = opts.progressLabel || null;
      this.onFinish = typeof opts.onFinish === 'function' ? opts.onFinish : null;
      this.onLoaded = typeof opts.onLoaded === 'function' ? opts.onLoaded : null;
      this.onSpeak = typeof opts.onSpeak === 'function' ? opts.onSpeak : null;

      this.char = '';
      this.mode = 'trace';
      this.data = null;
      this.strokes = 0;
      this.leftWriter = null;
      this.rightWriter = null;
      this.leftOverlay = null;
      this.rightOverlay = null;

      this._token = 0;
      this._state = null;
      this._sizeL = 0;
      this._sizeR = 0;
      this._mountTries = 0;
      this._destroyed = false;
      this._leftDemo = false;
      this._traceStarted = false;
      this._leftDemoTimer = null;
      this._resizeTimer = null;
      this._lastMistakeSpeech = 0;
      this._live = { left: null, right: null };
      this._quizReady = { left: false, right: false };
      this._pressureSupported = typeof global.PointerEvent !== 'undefined';

      this._onLeftDown = function (event) { self.handlePointerDown('left', event); };
      this._onRightDown = function (event) { self.handlePointerDown('right', event); };
      this._onLeftClick = function () { self.handleExampleClick(); };
      this._onPointerMove = function (event) { self.handlePointerMove(event); };
      this._onPointerUp = function (event) { self.handlePointerUp(event); };
      this._onResize = this.scheduleResize.bind(this);

      if (this.leftHost) this.leftHost.addEventListener('click', this._onLeftClick, true);
      if (this._pressureSupported) {
        if (this.leftHost) this.leftHost.addEventListener('pointerdown', this._onLeftDown, true);
        if (this.rightHost) this.rightHost.addEventListener('pointerdown', this._onRightDown, true);
        global.addEventListener('pointermove', this._onPointerMove, true);
        global.addEventListener('pointerup', this._onPointerUp, true);
        global.addEventListener('pointercancel', this._onPointerUp, true);
      }
      global.addEventListener('resize', this._onResize);
      global.addEventListener('orientationchange', this._onResize);
    }

    async setChar(char, mode) {
      if (mode === 'trace' || mode === 'quiz') this.mode = mode;
      this.char = String(char);
      this._destroyed = false;
      this._mountTries = 0;
      this.setStatus('info', '正在加载汉字…', '');
      this.setProgress(0, 0);
      let data;
      try {
        data = await loadData(this.char);
      } catch (err) {
        this.setStatus('error', '这个字暂时无法练习', '缺少笔顺数据，请检查 data/hanzi 目录。');
        throw err;
      }
      if (this._destroyed) return;
      this.data = data;
      this.strokes = data && Array.isArray(data.strokes) ? data.strokes.length : 0;
      if (this.onLoaded) this.onLoaded({ char: this.char, strokes: this.strokes });
      this.startRun();
    }

    measure(host) {
      if (!host) return 0;
      const rect = host.getBoundingClientRect();
      const width = rect.width || host.clientWidth;
      const height = rect.height || host.clientHeight;
      const size = Math.floor(Math.min(width, height));
      return size > 80 ? size : 0;
    }

    startRun() {
      this._token += 1;
      const token = this._token;
      this.clearLeftDemoTimer();
      this.clearLiveAll();
      this._leftDemo = false;
      this._traceStarted = false;
      this._quizReady = { left: false, right: false };
      this.destroyWriters();
      this.clearOverlays();
      this._state = null;
      if (this._destroyed || !this.char || !this.data) return;

      const sizeL = this.measure(this.leftHost);
      const sizeR = this.measure(this.rightHost);
      if (!sizeL || !sizeR) {
        this._mountTries += 1;
        if (this._mountTries > 12) {
          this.setStatus('error', '田字格显示异常', '请重新进入本页面再试。');
          return;
        }
        const self = this;
        global.setTimeout(function () {
          if (token === self._token && !self._destroyed) self.startRun();
        }, 120);
        return;
      }

      this._mountTries = 0;
      this._sizeL = sizeL;
      this._sizeR = sizeR;
      this._state = {
        leftDone: false,
        rightDone: false,
        leftMistakes: 0,
        rightMistakes: 0,
        leftStrokesDone: 0,
        rightStrokesDone: 0,
        leftStrokeCount: 0,
        rightStrokeCount: 0,
        finished: false
      };
      this.leftOverlay = this.makeOverlay(this.leftGrid, sizeL);
      this.rightOverlay = this.makeOverlay(this.rightGrid, sizeR);
      if (this.leftGrid) {
        const clickable = this.mode === 'trace';
        this.leftGrid.classList.toggle('is-example-clickable', clickable);
        if (clickable) this.leftGrid.setAttribute('title', '点击示例汉字听读音');
        else this.leftGrid.removeAttribute('title');
      }

      if (this.mode === 'trace') this.startTrace(token);
      else this.startQuiz(token);
    }

    makeOverlay(grid, size) {
      if (!grid) return null;
      const old = grid.querySelector('svg.user-strokes');
      if (old) old.remove();
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'user-strokes');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
      svg.setAttribute('preserveAspectRatio', 'none');
      grid.appendChild(svg);
      return svg;
    }

    clearOverlays() {
      [this.leftGrid, this.rightGrid].forEach(function (grid) {
        if (!grid) return;
        const el = grid.querySelector('svg.user-strokes');
        if (el) el.remove();
      });
      this.leftOverlay = null;
      this.rightOverlay = null;
    }

    clearLiveAll() {
      const self = this;
      ['left', 'right'].forEach(function (side) {
        const live = self._live[side];
        if (live && live.timer) global.clearTimeout(live.timer);
        self._live[side] = null;
      });
    }

    destroyWriters() {
      [this.leftWriter, this.rightWriter].forEach(function (writer) {
        if (!writer) return;
        try { writer.cancelQuiz(); } catch (err) {}
        try { if (typeof writer.pauseAnimation === 'function') writer.pauseAnimation(); } catch (err) {}
      });
      this.leftWriter = null;
      this.rightWriter = null;
      if (this.leftHost) this.leftHost.innerHTML = '';
      if (this.rightHost) this.rightHost.innerHTML = '';
    }

    destroyLeftWriter() {
      if (this.leftWriter) {
        try { this.leftWriter.cancelQuiz(); } catch (err) {}
        try { if (typeof this.leftWriter.pauseAnimation === 'function') this.leftWriter.pauseAnimation(); } catch (err) {}
        this.leftWriter = null;
      }
      if (this.leftHost) this.leftHost.innerHTML = '';
    }

    createWriter(host, size, options) {
      const opts = options || {};
      const padding = Math.round(size * 0.07);
      return new global.HanziWriter(host, {
        width: size,
        height: size,
        padding: padding,
        strokeColor: opts.transparentStroke ? 'rgba(0,0,0,0)' : COLORS.stroke,
        outlineColor: COLORS.outline,
        highlightColor: COLORS.highlight,
        drawingColor: opts.transparentDrawing ? 'rgba(0,0,0,0)' : COLORS.drawing,
        drawingWidth: Math.max(4, Math.round(size * 0.012)),
        strokeAnimationSpeed: 1,
        strokeFadeDuration: 200,
        delayBetweenStrokes: 220,
        showCharacter: opts.showCharacter !== false,
        showOutline: false,
        charDataLoader: function (char, onLoad, onError) {
          loadData(char).then(onLoad, onError);
        }
      });
    }

    handleExampleClick() {
      if (this._destroyed || this.mode !== 'trace' || !this.char) return;
      this.speak(this.char);
    }

    canWrite(side) {
      if (this._destroyed || !this._state || this._state.finished) return false;
      if (!this._quizReady[side]) return false;
      if (this.mode === 'trace') return side === 'right';
      if (side === 'left') return !this._state.leftDone;
      return !this._state.rightDone;
    }

    pressureWidth(event, size) {
      let pressure = 0.5;
      if (event.pointerType !== 'mouse' && typeof event.pressure === 'number' && event.pressure > 0) {
        pressure = Math.max(0, Math.min(1, event.pressure));
      }
      const minW = Math.max(2, size * 0.006);
      const maxW = Math.max(minW + 2, size * 0.038);
      return minW + (maxW - minW) * pressure;
    }

    handlePointerDown(side, event) {
      if (!this._pressureSupported) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.isPrimary === false) return;
      if (!this.canWrite(side)) return;
      this.settleLive(side, this.mode === 'quiz');
      const host = side === 'left' ? this.leftHost : this.rightHost;
      const overlay = side === 'left' ? this.leftOverlay : this.rightOverlay;
      if (!host || !overlay) return;
      const rect = host.getBoundingClientRect();
      const size = side === 'left' ? this._sizeL : this._sizeR;
      if (!rect.width || !rect.height || !size) return;
      const group = document.createElementNS(SVG_NS, 'g');
      group.setAttribute('class', 'user-stroke');
      overlay.appendChild(group);
      const live = {
        group: group,
        pointerId: event.pointerId,
        rect: rect,
        scaleX: size / rect.width,
        scaleY: size / rect.height,
        lastX: (event.clientX - rect.left) * (size / rect.width),
        lastY: (event.clientY - rect.top) * (size / rect.height),
        lastW: this.pressureWidth(event, size),
        moved: false,
        done: false,
        decision: null,
        timer: null
      };
      this._live[side] = live;
    }

    handlePointerMove(event) {
      if (!this._pressureSupported) return;
      if (this._live.left && this._live.left.pointerId === event.pointerId) this.addPressureMove('left', event);
      if (this._live.right && this._live.right.pointerId === event.pointerId) this.addPressureMove('right', event);
    }

    addPressureMove(side, event) {
      const live = this._live[side];
      if (!live || live.done) return;
      const size = side === 'left' ? this._sizeL : this._sizeR;
      let points = [event];
      try {
        if (typeof event.getCoalescedEvents === 'function') {
          const coalesced = event.getCoalescedEvents();
          if (coalesced && coalesced.length) points = coalesced;
        }
      } catch (err) {}
      for (const ev of points) {
        const x = (ev.clientX - live.rect.left) * live.scaleX;
        const y = (ev.clientY - live.rect.top) * live.scaleY;
        const dx = x - live.lastX;
        const dy = y - live.lastY;
        if (dx * dx + dy * dy < 0.5) continue;
        const targetW = this.pressureWidth(ev, size);
        const width = live.moved ? live.lastW * 0.5 + targetW * 0.5 : targetW;
        const line = document.createElementNS(SVG_NS, 'line');
        line.setAttribute('x1', live.lastX.toFixed(2));
        line.setAttribute('y1', live.lastY.toFixed(2));
        line.setAttribute('x2', x.toFixed(2));
        line.setAttribute('y2', y.toFixed(2));
        line.setAttribute('stroke', COLORS.userStroke);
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
      if (!this._pressureSupported) return;
      const self = this;
      ['left', 'right'].forEach(function (side) {
        const live = self._live[side];
        if (!live || live.pointerId !== event.pointerId) return;
        if (event.type === 'pointercancel') {
          self.settleLive(side, false);
          return;
        }
        live.done = true;
        if (!live.moved) {
          live.decision = false;
          self.applyDecision(side);
          return;
        }
        if (live.decision !== null) {
          self.applyDecision(side);
          return;
        }
        live.timer = global.setTimeout(function () {
          live.timer = null;
          if (self._live[side] !== live) return;
          if (live.decision === null) live.decision = self.mode === 'quiz';
          self.applyDecision(side);
        }, 350);
      });
    }

    resolveStroke(side, keep) {
      const live = this._live[side];
      if (!live) return;
      live.decision = keep;
      if (live.timer) {
        global.clearTimeout(live.timer);
        live.timer = null;
      }
      this.applyDecision(side);
    }

    settleLive(side, keepIfUnknown) {
      const live = this._live[side];
      if (!live) return;
      if (live.timer) {
        global.clearTimeout(live.timer);
        live.timer = null;
      }
      if (!live.moved) live.decision = false;
      else if (live.decision === null) live.decision = Boolean(keepIfUnknown);
      live.done = true;
      this.applyDecision(side);
    }

    applyDecision(side) {
      const live = this._live[side];
      if (!live || !live.done || live.decision === null) return;
      if (live.timer) {
        global.clearTimeout(live.timer);
        live.timer = null;
      }
      if (!live.decision && live.group && live.group.parentNode) {
        live.group.parentNode.removeChild(live.group);
      }
      this._live[side] = null;
    }

    startTrace(token) {
      const self = this;
      this.setLabels('规范演示 · 点击听读音', '我来写');
      this.setStatus('info', '描红引导', '看左边演示，在右边灰色字上描写；点击左边示例汉字可以听读音');
      this.setProgress(0, this.strokes);
      this.speak('看左边的笔顺演示，在右边描写这个字。');

      const left = this.createWriter(this.leftHost, this._sizeL, { showCharacter: false });
      this.leftWriter = left;
      left.setCharacter(this.char).then(function () {
        if (token !== self._token || self._destroyed) return;
        self._traceStarted = true;
        self._leftDemo = true;
        self.loopLeftDemo(left, token);
      }).catch(function () {
        self.failChar(token);
      });

      const right = this.createWriter(this.rightHost, this._sizeR, {
        showCharacter: true,
        transparentStroke: true,
        transparentDrawing: this._pressureSupported
      });
      this.rightWriter = right;
      right.setCharacter(this.char).then(function () {
        if (token !== self._token || self._destroyed) return;
        try { right.showOutline({ duration: 0 }); } catch (err) {}
        try {
          self._quizReady.right = true;
          right.quiz(self.quizOptions('right', token, { showOutline: true }));
        } catch (err) {
          self.failChar(token);
        }
      }).catch(function () {
        self.failChar(token);
      });
    }

    startQuiz(token) {
      const self = this;
      this.setLabels('默写 · 左', '默写 · 右');
      this.setStatus('info', '默写挑战', '左右两个田字格各默写一遍，写完点「写好了」');
      this.setProgress(0, this.strokes * 2);
      this.speak('请在左右两个田字格里各默写一遍，写完点写好了。');

      const left = this.createWriter(this.leftHost, this._sizeL, {
        showCharacter: true,
        transparentStroke: true,
        transparentDrawing: this._pressureSupported
      });
      this.leftWriter = left;
      left.setCharacter(this.char).then(function () {
        if (token !== self._token || self._destroyed) return;
        try { left.hideOutline({ duration: 0 }); } catch (err) {}
        try {
          self._quizReady.left = true;
          left.quiz(self.quizOptions('left', token, { showOutline: false }));
        } catch (err) {
          self.failChar(token);
        }
      }).catch(function () {
        self.failChar(token);
      });

      const right = this.createWriter(this.rightHost, this._sizeR, {
        showCharacter: true,
        transparentStroke: true,
        transparentDrawing: this._pressureSupported
      });
      this.rightWriter = right;
      right.setCharacter(this.char).then(function () {
        if (token !== self._token || self._destroyed) return;
        try { right.hideOutline({ duration: 0 }); } catch (err) {}
        try {
          self._quizReady.right = true;
          right.quiz(self.quizOptions('right', token, { showOutline: false }));
        } catch (err) {
          self.failChar(token);
        }
      }).catch(function () {
        self.failChar(token);
      });
    }

    loopLeftDemo(writer, token) {
      const self = this;
      if (token !== this._token || this._destroyed || !this._leftDemo || this.mode !== 'trace' || this.leftWriter !== writer) return;
      const promise = writer.animateCharacter({
        onComplete: function () {
          if (token !== self._token || self._destroyed || !self._leftDemo || self.leftWriter !== writer) return;
          self._leftDemoTimer = global.setTimeout(function () {
            self._leftDemoTimer = null;
            if (token !== self._token || self._destroyed || !self._leftDemo || self.leftWriter !== writer) return;
            self.loopLeftDemo(writer, token);
          }, 900);
        }
      });
      if (promise && promise.catch) promise.catch(function () {});
    }

    quizOptions(side, token, options) {
      const self = this;
      const opts = options || {};
      return {
        showOutline: Boolean(opts.showOutline),
        showHintAfterMisses: opts.showOutline ? 1 : 2,
        highlightOnComplete: false,
        onMistake: function () {
          if (token !== self._token || self._destroyed || !self._state) return;
          if (side === 'left') self._state.leftMistakes += 1;
          else self._state.rightMistakes += 1;
          self.resolveStroke(side, false);
          self.handleMistake();
        },
        onCorrectStroke: function (data) {
          if (token !== self._token || self._destroyed || !self._state) return;
          if (side === 'left') {
            self._state.leftStrokesDone = Number(data.strokeNum) + 1;
            if (self.mode === 'quiz') self._state.leftStrokeCount += 1;
          } else {
            self._state.rightStrokesDone = Number(data.strokeNum) + 1;
            if (self.mode === 'quiz') self._state.rightStrokeCount += 1;
          }
          self.resolveStroke(side, true);
          self.handleStroke(side);
        },
        onComplete: function (summary) {
          if (token !== self._token || self._destroyed || !self._state) return;
          self._quizReady[side] = false;
          const mistakes = summary && typeof summary.totalMistakes === 'number' ? summary.totalMistakes : null;
          if (side === 'left') {
            self._state.leftDone = true;
            self._state.leftStrokesDone = self.strokes;
            if (mistakes !== null) self._state.leftMistakes = mistakes;
          } else {
            self._state.rightDone = true;
            self._state.rightStrokesDone = self.strokes;
            if (mistakes !== null) self._state.rightMistakes = mistakes;
          }
          self.handleSideComplete(side, token);
        }
      };
    }

    handleStroke() {
      const st = this._state;
      if (!st || st.finished) return;
      this.updateProgress();
      if (this.mode === 'trace') {
        this.setStatus('info', '笔顺正确，继续', '已写 ' + st.rightStrokesDone + ' / ' + this.strokes + ' 画');
      } else {
        const total = this.strokes * 2;
        const done = st.leftStrokesDone + st.rightStrokesDone;
        this.setStatus('info', '笔顺正确，继续', '已写 ' + done + ' / ' + total + ' 画');
      }
    }

    handleMistake() {
      if (!this._state || this._state.finished) return;
      this.setStatus(
        'warn',
        '这一笔不对',
        this.mode === 'trace' ? '看左边演示，再写一次' : '对照笔顺提示，再写一次'
      );
      const now = Date.now();
      if (now - this._lastMistakeSpeech > 1800) {
        this._lastMistakeSpeech = now;
        this.speak('这一笔不对，再试一次。');
      }
    }

    handleSideComplete(side, token) {
      const st = this._state;
      if (!st || st.finished) return;
      this.updateProgress();
      if (this.mode === 'trace') {
        this.finishTrace(token);
        return;
      }
      if (st.leftDone && st.rightDone) {
        this.setStatus('info', '两侧已写完', '点击「写好了」查看书写对比');
        this.speak('两边都写好了，点击写好了查看对比。');
      } else if (st.leftDone) {
        this.setStatus('info', '左边完成', '请在右边田字格里再写一遍');
        this.speak('左边写好了，请在右边再写一遍。');
      } else {
        this.setStatus('info', '右边完成', '请在左边田字格里再写一遍');
        this.speak('右边写好了，请在左边再写一遍。');
      }
    }

    finishTrace(token) {
      const st = this._state;
      if (!st || st.finished) return;
      st.finished = true;
      this._quizReady.left = false;
      this._quizReady.right = false;
      this.settleLive('left', false);
      this.settleLive('right', false);
      const total = st.rightMistakes;
      this.stopLeftDemo();
      this.showStandardLeft(token);
      this.revealRightUserStrokes();
      this.setLabels('规范写法 · 点击听读音', '我的书写');
      this.setProgress(this.strokes, this.strokes);
      if (total === 0) {
        this.setStatus('ok', '描红完成', '点击眼睛，自己默写吧');
        this.speak('描红完成，点击眼睛，自己默写吧。');
      } else {
        this.setStatus('warn', '描红完成，有错笔', '点击眼睛，自己默写吧');
        this.speak('描红完成，有几笔写错了。点击眼睛，自己默写吧。');
      }
      if (this.onFinish) {
        this.onFinish({ char: this.char, mode: 'trace', mistakes: total, completed: true });
      }
    }

    finish() {
      if (this.mode !== 'quiz') return;
      const st = this._state;
      if (!st || st.finished || this._destroyed) return;
      this.settleLive('left', true);
      this.settleLive('right', true);
      if (!st.leftStrokeCount || !st.rightStrokeCount) {
        this.setStatus('info', '还没写完', '左右两个田字格各写一遍，再点「写好了」');
        this.speak('左右两个田字格都要写一遍，再点写好了。');
        return;
      }
      this.finishQuiz(this._token);
    }

    finishQuiz(token) {
      const st = this._state;
      if (!st || st.finished) return;
      st.finished = true;
      this._quizReady.left = false;
      this._quizReady.right = false;
      this.settleLive('left', true);
      this.settleLive('right', true);
      const total = st.leftMistakes + st.rightMistakes;
      const passed = Boolean(st.leftDone && st.rightDone && total === 0);
      if (this.leftWriter) {
        try { this.leftWriter.cancelQuiz(); } catch (err) {}
      }
      if (this.rightWriter) {
        try { this.rightWriter.cancelQuiz(); } catch (err) {}
      }
      this.showStandardLeft(token);
      this.revealRightUserStrokes();
      this.setLabels('规范写法', '我的书写');
      this.setProgress(this.strokes * 2, this.strokes * 2);
      if (passed) {
        this.setStatus('ok', '默写正确', '左边规范写法，右边你的书写，对比一下');
        this.speak('默写正确！左边是规范写法，右边是你写的字，对比一下。');
      } else {
        this.setStatus('warn', '默写完成', '对比左边规范写法与右边你的书写');
        this.speak('写好了！左边是规范写法，右边是你写的字，对比一下。');
      }
      if (this.onFinish) {
        this.onFinish({ char: this.char, mode: 'quiz', mistakes: total, completed: true, passed: passed });
      }
    }

    showStandardLeft(token) {
      this.stopLeftDemo();
      this.destroyLeftWriter();
      if (this.leftOverlay) this.leftOverlay.innerHTML = '';
      const live = this._live.left;
      if (live && live.timer) global.clearTimeout(live.timer);
      this._live.left = null;
      const left = this.createWriter(this.leftHost, this._sizeL, { showCharacter: true });
      this.leftWriter = left;
      left.setCharacter(this.char).then(function () {
        if (token !== this._token || this._destroyed) return;
        const promise = left.animateCharacter({});
        if (promise && promise.catch) promise.catch(function () {});
      }).catch(function () {});
    }

    revealRightUserStrokes() {
      const writer = this.rightWriter;
      if (writer) {
        try {
          const result = writer.hideCharacter({ duration: 0 });
          if (result && result.catch) result.catch(function () {});
        } catch (err) {}
      }
    }

    stopLeftDemo() {
      this._leftDemo = false;
      this.clearLeftDemoTimer();
    }

    clearLeftDemoTimer() {
      if (this._leftDemoTimer) {
        global.clearTimeout(this._leftDemoTimer);
        this._leftDemoTimer = null;
      }
    }

    updateProgress() {
      const st = this._state;
      if (!st) return;
      if (this.mode === 'trace') this.setProgress(st.rightStrokesDone, this.strokes);
      else this.setProgress(st.leftStrokesDone + st.rightStrokesDone, this.strokes * 2);
    }

    failChar(token) {
      if (token !== this._token || this._destroyed) return;
      this.setStatus('error', '汉字加载失败', '请检查笔顺数据或刷新重试。');
    }

    setLabels(left, right) {
      if (this.leftLabel) this.leftLabel.textContent = left;
      if (this.rightLabel) this.rightLabel.textContent = right;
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
        this.progressLabel.textContent = safeDone + ' / ' + safeTotal + ' 画';
      }
    }

    speak(text) {
      if (this.onSpeak) this.onSpeak(text);
    }

    reset() {
      if (!this.char) return;
      if (!this.data) {
        this.setChar(this.char, this.mode);
        return;
      }
      this.startRun();
    }

    setMode(mode) {
      if (mode !== 'trace' && mode !== 'quiz') return;
      if (this.mode === mode) return;
      this.mode = mode;
      if (!this.char || !this.data) return;
      this.startRun();
    }

    suspend() {
      if (!this._leftDemo) return;
      this._leftDemo = false;
      this.clearLeftDemoTimer();
    }

    resume() {
      if (this.mode !== 'trace' || !this._state || this._state.finished) return;
      if (!this._traceStarted || this._leftDemo || !this.leftWriter) return;
      this._leftDemo = true;
      this.loopLeftDemo(this.leftWriter, this._token);
    }

    scheduleResize() {
      if (!this.char || !this.data) return;
      global.clearTimeout(this._resizeTimer);
      const self = this;
      this._resizeTimer = global.setTimeout(function () {
        if (self._destroyed || !self.char) return;
        const sizeL = self.measure(self.leftHost);
        const sizeR = self.measure(self.rightHost);
        if (!sizeL || !sizeR) return;
        if (Math.abs(sizeL - self._sizeL) < 16 && Math.abs(sizeR - self._sizeR) < 16) return;
        self.startRun();
      }, 300);
    }

    destroy() {
      this._destroyed = true;
      this._token += 1;
      this.clearLeftDemoTimer();
      this.clearLiveAll();
      global.clearTimeout(this._resizeTimer);
      global.removeEventListener('resize', this._onResize);
      global.removeEventListener('orientationchange', this._onResize);
      if (this.leftHost) this.leftHost.removeEventListener('click', this._onLeftClick, true);
      if (this._pressureSupported) {
        if (this.leftHost) this.leftHost.removeEventListener('pointerdown', this._onLeftDown, true);
        if (this.rightHost) this.rightHost.removeEventListener('pointerdown', this._onRightDown, true);
        global.removeEventListener('pointermove', this._onPointerMove, true);
        global.removeEventListener('pointerup', this._onPointerUp, true);
        global.removeEventListener('pointercancel', this._onPointerUp, true);
      }
      this.destroyWriters();
      this.clearOverlays();
      this.char = '';
      this.data = null;
      this._state = null;
    }
  }

  global.DualPracticeBoard = DualPracticeBoard;
})(window);
