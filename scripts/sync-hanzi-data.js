const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const coursePath = path.join(root, 'data', 'course.json');
const srcDir = path.join(root, 'node_modules', 'hanzi-writer-data');
const dstDir = path.join(root, 'data', 'hanzi');

const course = JSON.parse(fs.readFileSync(coursePath, 'utf8'));
const allLessons = Array.isArray(course.groups)
  ? course.groups.flatMap(function (group) { return group.lessons || []; })
  : (course.lessons || []);
const chars = new Set();
for (const lesson of allLessons) {
  if (lesson.letters || lesson.type === 'pinyin') continue;
  for (const ch of lesson.hanzi || []) chars.add(ch);
  for (const ch of lesson.title || '') if (/\p{Script=Han}/u.test(ch)) chars.add(ch);
}

// 读模块课文正文中的汉字（长按汉字进入写页时需要笔顺数据）
const readingDir = path.join(root, 'data', 'reading');
const readingIndexPath = path.join(readingDir, 'index.json');
if (fs.existsSync(readingIndexPath)) {
  const readingIndex = JSON.parse(fs.readFileSync(readingIndexPath, 'utf8'));
  for (const grade of readingIndex.grades || []) {
    const gradePath = path.join(readingDir, grade.id + '.json');
    if (!fs.existsSync(gradePath)) continue;
    const gradeData = JSON.parse(fs.readFileSync(gradePath, 'utf8'));
    for (const article of Object.values(gradeData.articles || {})) {
      for (const line of article.lines || []) {
        for (const cell of line.cells || []) {
          for (const ch of Array.from(cell[0] || '')) {
            if (/\p{Script=Han}/u.test(ch)) chars.add(ch);
          }
        }
      }
    }
  }
}

fs.mkdirSync(dstDir, { recursive: true });
let copied = 0;
const missing = [];
for (const ch of chars) {
  const src = path.join(srcDir, `${ch}.json`);
  const dst = path.join(dstDir, `${ch}.json`);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dst);
    copied++;
  } else {
    missing.push(ch);
  }
}

console.log(`共 ${chars.size} 个汉字，已同步 ${copied} 个笔顺数据到 data/hanzi`);
if (missing.length) {
  console.log(`缺少笔顺数据（请在 hanzi-writer-data 中确认）：${missing.join(' ')}`);
}
