(function () {
  if (!window.AndroidTTS || typeof window.AndroidTTS.speak !== 'function') return;

  var current = null;
  var seq = 0;
  var voices = [{
    default: true,
    lang: 'zh-CN',
    localService: true,
    name: '系统中文语音',
    voiceURI: 'android-tts'
  }];

  function Utterance(text) {
    this.text = text == null ? '' : String(text);
    this.lang = 'zh-CN';
    this.rate = 1;
    this.pitch = 1;
    this.volume = 1;
    this.voice = null;
    this.onstart = null;
    this.onboundary = null;
    this.onend = null;
    this.onerror = null;
  }

  var synth = {
    paused: false,
    speaking: false,
    pending: false,
    getVoices: function () { return voices; },
    addEventListener: function () {},
    removeEventListener: function () {},
    pause: function () {},
    resume: function () {},
    cancel: function () {
      current = null;
      try { window.AndroidTTS.cancel(); } catch (err) {}
    },
    speak: function (utterance) {
      if (!utterance) return;
      var id = 'u' + (++seq);
      current = { id: id, utterance: utterance };
      var rate = (typeof utterance.rate === 'number' && utterance.rate > 0) ? utterance.rate : 1;
      try {
        window.AndroidTTS.speak(id, String(utterance.text || ''), rate);
      } catch (err) {
        current = null;
        if (typeof utterance.onerror === 'function') {
          utterance.onerror({ error: 'synthesis-failed', charIndex: 0 });
        }
      }
    },
    _event: function (kind, id, charIndex) {
      if (!current || current.id !== id) return;
      var utterance = current.utterance;
      if (kind === 'start') {
        if (typeof utterance.onstart === 'function') utterance.onstart({ type: 'start', charIndex: 0 });
      } else if (kind === 'boundary') {
        if (typeof utterance.onboundary === 'function') {
          utterance.onboundary({ name: 'word', charIndex: charIndex || 0, charLength: 1 });
        }
      } else if (kind === 'end') {
        current = null;
        if (typeof utterance.onend === 'function') utterance.onend({ type: 'end' });
      } else if (kind === 'error') {
        current = null;
        if (typeof utterance.onerror === 'function') {
          utterance.onerror({ error: 'synthesis-failed', charIndex: 0 });
        }
      }
    }
  };

  try {
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true });
  } catch (err) {
    window.SpeechSynthesisUtterance = Utterance;
    window.speechSynthesis = synth;
  }
})();
