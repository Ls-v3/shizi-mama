const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const coursePath = path.join(root, 'data', 'course.json');
const videoDir = path.join(root, '拼音视频');

function readBox(fd, offset, limit) {
  const header = Buffer.alloc(16);
  const read = fs.readSync(fd, header, 0, 8, offset);
  if (read < 8) return null;
  let size = header.readUInt32BE(0);
  const type = header.toString('latin1', 4, 8);
  let headerSize = 8;
  if (size === 1) {
    if (fs.readSync(fd, header, 0, 16, offset) < 16) return null;
    size = Number(header.readBigUInt64BE(8));
    headerSize = 16;
  } else if (size === 0) {
    size = limit - offset;
  }
  if (!Number.isFinite(size) || size < headerSize) return null;
  return {
    type: type,
    size: size,
    end: Math.min(offset + size, limit),
    content: offset + headerSize
  };
}

function mp4Duration(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const total = fs.fstatSync(fd).size;
    let offset = 0;
    let moov = null;
    while (offset < total) {
      const box = readBox(fd, offset, total);
      if (!box) break;
      if (box.type === 'moov') {
        moov = box;
        break;
      }
      offset = box.end;
    }
    if (!moov) return 0;
    let cursor = moov.content;
    while (cursor < moov.end) {
      const box = readBox(fd, cursor, moov.end);
      if (!box) break;
      if (box.type === 'mvhd') {
        const data = Buffer.alloc(32);
        fs.readSync(fd, data, 0, 32, box.content);
        const version = data[0];
        if (version === 1) {
          const timescale = data.readUInt32BE(20);
          const duration = Number(data.readBigUInt64BE(24));
          return timescale ? duration / timescale : 0;
        }
        const timescale = data.readUInt32BE(12);
        const duration = data.readUInt32BE(16);
        return timescale ? duration / timescale : 0;
      }
      cursor = box.end;
    }
    return 0;
  } finally {
    fs.closeSync(fd);
  }
}

function normalizeLetter(token) {
  return String(token || '')
    .trim()
    .toLowerCase()
    .replace(/u:/g, 'ü')
    .replace(/v/g, 'ü');
}

function parseVideoFile(fileName) {
  const base = fileName.replace(/\.mp4$/i, '').trim();
  const match = base.match(/^(?:第\s*)?(\d+)\s*(?:集)?\s*[.．、_\-–—]?\s*(.+)$/);
  if (!match) throw new Error('无法从文件名识别集数与字母：' + fileName);
  const episode = Number(match[1]);
  const letters = match[2]
    .split(/[\s,，、/]+/)
    .map(normalizeLetter)
    .filter(Boolean);
  if (!Number.isInteger(episode) || episode < 1) throw new Error('无效集数：' + fileName);
  if (!letters.length) throw new Error('无法从文件名识别拼音字母：' + fileName);
  return { episode: episode, letters: letters };
}

if (!fs.existsSync(videoDir)) {
  console.error('未找到 拼音视频 文件夹：' + videoDir);
  process.exit(1);
}

const files = fs.readdirSync(videoDir).filter(function (name) { return /\.mp4$/i.test(name); });
if (!files.length) {
  console.error('拼音视频 文件夹中没有 MP4 文件');
  process.exit(1);
}

const parsed = files.map(function (name) {
  const info = parseVideoFile(name);
  const duration = mp4Duration(path.join(videoDir, name));
  return {
    fileName: name,
    episode: info.episode,
    letters: info.letters,
    duration: duration
  };
}).sort(function (a, b) { return a.episode - b.episode; });

const seen = new Set();
parsed.forEach(function (item) {
  if (seen.has(item.episode)) throw new Error('存在重复集数：第 ' + item.episode + ' 集');
  seen.add(item.episode);
});

const lessons = parsed.map(function (item) {
  const end = item.duration > 0 ? Math.round(item.duration * 100) / 100 : 0;
  return {
    id: 'P' + String(item.episode).padStart(3, '0'),
    episode: item.episode,
    title: item.letters.join(' '),
    letters: item.letters,
    video: {
      file: '拼音视频/' + item.fileName,
      start: 0,
      end: end
    }
  };
});

const course = JSON.parse(fs.readFileSync(coursePath, 'utf8'));
if (!Array.isArray(course.groups)) course.groups = [];
let group = course.groups.find(function (item) { return item && (item.id === 'pinyin' || item.type === 'pinyin'); });
if (!group) {
  group = {
    id: 'pinyin',
    title: '拼音',
    type: 'pinyin',
    hint: '先学拼音，再学汉字',
    lessons: []
  };
  course.groups.unshift(group);
}
group.id = group.id || 'pinyin';
group.title = group.title || '拼音';
group.type = 'pinyin';
group.hint = group.hint || '先学拼音，再学汉字';
group.lessons = lessons;

fs.writeFileSync(coursePath, JSON.stringify(course, null, 2) + '\n', 'utf8');

console.log('拼音目录已根据 拼音视频/ 更新，共 ' + lessons.length + ' 集：');
lessons.forEach(function (lesson) {
  console.log('  第 ' + lesson.episode + ' 集 ' + lesson.title + '（' + lesson.letters.length + ' 个字母，' +
    (lesson.video.end ? Math.round(lesson.video.end) + ' 秒' : '时长未知') + '）→ ' + lesson.video.file);
});
