const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dataDir = path.join(root, 'data');
const outFile = path.join(dataDir, 'offline-data.js');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

const course = readJson(path.join(dataDir, 'course.json'));

const readingDir = path.join(dataDir, 'reading');
const readingIndex = readJson(path.join(readingDir, 'index.json'));
const readingGrades = {};
for (const entry of fs.readdirSync(readingDir)) {
  if (!/\.json$/i.test(entry) || entry.toLowerCase() === 'index.json') continue;
  const id = entry.replace(/\.json$/i, '');
  readingGrades[id] = readJson(path.join(readingDir, entry));
}

const hanziDir = path.join(dataDir, 'hanzi');
const hanzi = {};
for (const entry of fs.readdirSync(hanziDir)) {
  if (!/\.json$/i.test(entry)) continue;
  const ch = entry.replace(/\.json$/i, '');
  hanzi[ch] = readJson(path.join(hanziDir, entry));
}

const bundle = {
  generatedAt: new Date().toISOString(),
  course: course,
  reading: { index: readingIndex, grades: readingGrades },
  hanzi: hanzi
};

const content = 'window.__ZISHU_DATA__ = ' + JSON.stringify(bundle)
  .replace(/\u2028/g, '\\u2028')
  .replace(/\u2029/g, '\\u2029') + ';\n';
fs.writeFileSync(outFile, content, 'utf8');

const groups = Array.isArray(course.groups) ? course.groups.length : 0;
console.log(`离线数据已生成：data/offline-data.js（${(Buffer.byteLength(content) / 1024 / 1024).toFixed(2)} MB）`);
console.log(`课程 ${groups} 组，阅读 ${Object.keys(readingGrades).length} 册，笔顺 ${Object.keys(hanzi).length} 字`);
