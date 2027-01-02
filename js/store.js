(function (global) {
  'use strict';

  const KEYS = {
    lastLesson: 'zishu.lastLessonId',
    lastWrite: 'zishu.lastWrite',
    progress: 'zishu.progress'
  };

  const HAN_RE = /[\u3400-\u9fff]/;

  function read(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn('本地数据写入失败', err);
    }
  }

  let courseData = null;
  let coursePromise = null;

  function normalizeLesson(raw, index, group) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const meta = group || {};
    const type = meta.type === 'pinyin' ? 'pinyin' : 'hanzi';
    const title = String(source.title || source.name || '').trim();
    let hanzi = [];
    let letters = [];
    let pinyin = [];

    if (type === 'pinyin') {
      letters = Array.isArray(source.letters) ? source.letters.map(String).filter(Boolean) : [];
      if (!letters.length) letters = title.split(/\s+/).filter(Boolean);
      if (!letters.length) letters = Array.from(title).filter(function (ch) { return !/\s/.test(ch); });
    } else {
      hanzi = Array.isArray(source.hanzi) ? source.hanzi.map(String).filter(Boolean) : [];
      if (!hanzi.length) hanzi = Array.from(title).filter(function (ch) { return HAN_RE.test(ch); });
      if (Array.isArray(source.pinyin)) pinyin = source.pinyin.map(String);
      else if (source.pinyin) pinyin = [String(source.pinyin)];
    }

    const episode = Math.max(1, Math.floor(Number(source.episode) || (index + 1)));
    const prefix = type === 'pinyin' ? 'P' : 'L';
    return {
      id: String(source.id || prefix + String(episode).padStart(3, '0')),
      index: index + 1,
      episode: episode,
      type: type,
      title: title || (type === 'pinyin' ? letters.join(' ') : hanzi.join('')),
      hanzi: hanzi,
      letters: letters,
      pinyin: pinyin,
      subtitle: String(source.subtitle || ''),
      groupId: String(meta.id || (type === 'pinyin' ? 'pinyin' : 'hanzi')),
      groupTitle: String(meta.title || (type === 'pinyin' ? '拼音' : '汉字')),
      groupType: type,
      groupHint: String(meta.hint || ''),
      groupCount: Array.isArray(meta.lessons) ? meta.lessons.length : 0,
      video: source.video && typeof source.video === 'object' ? source.video : {}
    };
  }

  function offlineData() {
    const data = global.__ZISHU_DATA__;
    return data && typeof data === 'object' ? data : null;
  }

  function isLocalProtocol() {
    const protocol = global.location && global.location.protocol;
    return Boolean(protocol) && !/^https?:$/.test(protocol);
  }

  async function loadCourse(force) {
    if (courseData && !force) return courseData;
    const offline = offlineData();
    const rawPromise = isLocalProtocol() && offline && offline.course
      ? Promise.resolve(offline.course)
      : fetch('data/course.json', { cache: force ? 'no-store' : 'default' })
        .then(function (res) {
          if (!res.ok) throw new Error('课程数据加载失败（HTTP ' + res.status + '）');
          return res.json();
        })
        .catch(function (err) {
          if (offline && offline.course) return offline.course;
          throw err;
        });
    coursePromise = rawPromise
      .then(function (raw) {
        const groupsRaw = raw && Array.isArray(raw.groups) && raw.groups.length
          ? raw.groups
          : [{ id: 'hanzi', title: '汉字', type: 'hanzi', hint: '中华 3000 字', lessons: raw && Array.isArray(raw.lessons) ? raw.lessons : [] }];
        const groups = [];
        const allLessons = [];

        groupsRaw.forEach(function (groupRaw, groupIndex) {
          const source = groupRaw && typeof groupRaw === 'object' ? groupRaw : {};
          const type = source.type === 'pinyin' ? 'pinyin' : 'hanzi';
          const rawLessons = Array.isArray(source.lessons) ? source.lessons : [];
          const meta = {
            id: String(source.id || (type === 'pinyin' ? 'pinyin' : 'group-' + (groupIndex + 1))),
            title: String(source.title || (type === 'pinyin' ? '拼音' : '汉字')),
            type: type,
            hint: String(source.hint || ''),
            lessons: rawLessons
          };
          const group = {
            id: meta.id,
            title: meta.title,
            type: meta.type,
            hint: meta.hint,
            lessons: []
          };
          rawLessons.forEach(function (lessonRaw, lessonIndex) {
            const lesson = normalizeLesson(lessonRaw, lessonIndex, meta);
            lesson.groupCount = rawLessons.length;
            group.lessons.push(lesson);
            allLessons.push(lesson);
          });
          if (group.lessons.length) groups.push(group);
        });

        if (!allLessons.length) throw new Error('课程数据为空，请检查 data/course.json');
        courseData = {
          name: String(raw.name || '识字课程'),
          description: String(raw.description || ''),
          groups: groups,
          lessons: allLessons
        };
        return courseData;
      })
      .catch(function (err) {
        coursePromise = null;
        throw err;
      });
    return coursePromise;
  }

  function getCourse() {
    return courseData;
  }

  function lessons() {
    return courseData ? courseData.lessons : [];
  }

  function groups() {
    return courseData ? courseData.groups : [];
  }

  function getLesson(id) {
    return lessons().find(function (lesson) { return lesson.id === id; }) || null;
  }

  function nextLesson(id) {
    const all = lessons();
    const idx = all.findIndex(function (lesson) { return lesson.id === id; });
    return idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;
  }

  function getLastLessonId() {
    return read(KEYS.lastLesson, null);
  }

  function setLastLesson(id) {
    if (id) write(KEYS.lastLesson, id);
  }

  function getLastLesson() {
    return getLesson(getLastLessonId()) || lessons()[0] || null;
  }

  function getLastWrite() {
    const value = read(KEYS.lastWrite, null);
    if (!value || !getLesson(value.lessonId)) return null;
    return {
      lessonId: value.lessonId,
      charIndex: Math.max(0, Number(value.charIndex) || 0)
    };
  }

  function setLastWrite(lessonId, charIndex) {
    if (!lessonId) return;
    write(KEYS.lastWrite, {
      lessonId: lessonId,
      charIndex: Math.max(0, Number(charIndex) || 0)
    });
  }

  function progressMap() {
    const value = read(KEYS.progress, {});
    return value && typeof value === 'object' ? value : {};
  }

  function charProgress(ch) {
    return progressMap()[ch] || null;
  }

  function recordPractice(ch, result) {
    if (!ch || !result || !result.completed) return null;
    const all = progressMap();
    const entry = all[ch] || {
      attempts: 0,
      mistakes: 0,
      traced: 0,
      clean: 0,
      mastered: false,
      lastAt: 0,
      lastMode: null
    };
    entry.attempts += 1;
    entry.mistakes += Number(result.mistakes) || 0;
    entry.lastAt = Date.now();
    entry.lastMode = result.mode;
    if (!result.mistakes && result.passed !== false) {
      if (result.mode === 'quiz') {
        entry.mastered = true;
        entry.clean += 1;
      } else {
        entry.traced += 1;
      }
    }
    all[ch] = entry;
    write(KEYS.progress, all);
    return entry;
  }

  function clearProgress() {
    try {
      global.localStorage.removeItem(KEYS.progress);
      global.localStorage.removeItem(KEYS.lastLesson);
      global.localStorage.removeItem(KEYS.lastWrite);
    } catch (err) {
      console.warn('清空进度失败', err);
    }
  }

  function encodeVideoPath(file) {
    return String(file || '').split('/').map(encodeURIComponent).join('/');
  }

  function getVideo(lesson) {
    const video = lesson && lesson.video ? lesson.video : {};
    const start = Math.max(0, Number(video.start) || 0);
    const end = Math.max(start, Number(video.end) || 0);
    const file = String(video.file || '');
    return {
      file: file,
      src: file ? encodeVideoPath(file) : '',
      start: start,
      end: end
    };
  }

  function lessonMastered(lesson) {
    if (!lesson) return false;
    const map = progressMap();
    if (lesson.type === 'pinyin') {
      const entry = map['pinyin:' + lesson.id];
      return Boolean(entry && entry.mastered);
    }
    return lesson.hanzi.length > 0 && lesson.hanzi.every(function (ch) {
      return map[ch] && map[ch].mastered;
    });
  }

  function stats() {
    const map = progressMap();
    let chars = 0;
    let practiced = 0;
    let mastered = 0;
    let hanziLessons = 0;
    let pinyinLessons = 0;
    let pinyinDone = 0;
    lessons().forEach(function (lesson) {
      if (lesson.type === 'pinyin') {
        pinyinLessons += 1;
        const entry = map['pinyin:' + lesson.id];
        if (entry && entry.mastered) pinyinDone += 1;
        return;
      }
      hanziLessons += 1;
      lesson.hanzi.forEach(function (ch) {
        chars += 1;
        const entry = map[ch];
        if (entry && entry.attempts > 0) practiced += 1;
        if (entry && entry.mastered) mastered += 1;
      });
    });
    return {
      lessons: lessons().length,
      hanziLessons: hanziLessons,
      pinyinLessons: pinyinLessons,
      pinyinDone: pinyinDone,
      groups: groups().length,
      chars: chars,
      practiced: practiced,
      mastered: mastered
    };
  }

  global.Store = {
    loadCourse: loadCourse,
    getCourse: getCourse,
    groups: groups,
    lessons: lessons,
    getLesson: getLesson,
    nextLesson: nextLesson,
    getLastLesson: getLastLesson,
    getLastLessonId: getLastLessonId,
    setLastLesson: setLastLesson,
    getLastWrite: getLastWrite,
    setLastWrite: setLastWrite,
    charProgress: charProgress,
    progressMap: progressMap,
    recordPractice: recordPractice,
    clearProgress: clearProgress,
    getVideo: getVideo,
    lessonMastered: lessonMastered,
    stats: stats
  };
})(window);
