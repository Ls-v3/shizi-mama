const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'data', 'reading');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const SOURCE_PAGE = 'https://www.cngwzj.com/jiaocai/#hjidx-cls-3260';

const GRADE_DEFS = [
  { id: 'g1a', grade: '一年级', term: '上册', title: '一年级上册必背课文', sourceId: '3275' },
  { id: 'g1b', grade: '一年级', term: '下册', title: '一年级下册必背课文', sourceId: '3276' },
  { id: 'g2a', grade: '二年级', term: '上册', title: '二年级上册必背课文', sourceId: '3277' },
  { id: 'g2b', grade: '二年级', term: '下册', title: '二年级下册必背课文', sourceId: '3278' },
  { id: 'g3a', grade: '三年级', term: '上册', title: '三年级上册必背课文', sourceId: '3279' },
  { id: 'g3b', grade: '三年级', term: '下册', title: '三年级下册必背课文', sourceId: '3280' },
  { id: 'g4a', grade: '四年级', term: '上册', title: '四年级上册必背课文', sourceId: '3281' },
  { id: 'g4b', grade: '四年级', term: '下册', title: '四年级下册必背课文', sourceId: '3282' },
  { id: 'g5a', grade: '五年级', term: '上册', title: '五年级上册必背课文', sourceId: '3283' },
  { id: 'g5b', grade: '五年级', term: '下册', title: '五年级下册必背课文', sourceId: '3284' }
];

const INVISIBLE_RE = /[\u200b-\u200f\u202a-\u202e\ufeff]/g;
const SPACE_RE = /[\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/g;

function decodeCodePoint(code, raw) {
  try {
    if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return raw;
    return String.fromCodePoint(code);
  } catch (err) {
    return raw;
  }
}

function decodeEntities(s) {
  let out = String(s == null ? '' : s);
  for (let round = 0; round < 3; round++) {
    const next = out
      .replace(/&#x([0-9a-fA-F]+);/g, function (match, n) { return decodeCodePoint(parseInt(n, 16), match); })
      .replace(/&#(\d+);/g, function (match, n) { return decodeCodePoint(Number(n), match); })
      .replace(/&nbsp;/g, ' ')
      .replace(/&emsp;/g, '\u2003')
      .replace(/&ensp;/g, '\u2002')
      .replace(/&thinsp;/g, '\u2009')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'");
    if (next === out) break;
    out = next;
  }
  return out.replace(INVISIBLE_RE, '');
}

async function fetchWithRetry(url, retries) {
  const max = retries || 3;
  let lastErr = null;
  for (let i = 0; i < max; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, 'Referer': 'https://www.cngwzj.com/jiaocai/' }
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    } catch (err) {
      lastErr = err;
      await new Promise(function (resolve) { setTimeout(resolve, 700 * (i + 1)); });
    }
  }
  throw lastErr || new Error('fetch failed: ' + url);
}

function parseHeji(html) {
  const start = html.indexOf('id="volList"');
  const region = start >= 0 ? html.slice(start) : html;
  const re = /<a class="tl-item" href="([^"]+)">\s*<span class="tl-no">([^<]*)<\/span>\s*<span class="tl-name">([^<]*)<\/span>/g;
  const articles = [];
  let m;
  while ((m = re.exec(region))) {
    const href = m[1];
    const idMatch = href.match(/(\d+)\/?$/);
    articles.push({
      id: idMatch ? idMatch[1] : href,
      no: m[2].trim(),
      title: decodeEntities(m[3]).trim(),
      source: href
    });
  }
  return articles;
}

function findSheetRegion(html) {
  const startMatch = /<section class="gwzj-sheet" aria-label="《[^"]*》全文注音">/.exec(html);
  let start = startMatch ? startMatch.index : html.indexOf('id="quanwenBlock"');
  if (start < 0) start = html.indexOf('id="quanwen"');
  if (start < 0) return '';

  const openRe = /<section\b/gi;
  const closeRe = /<\/section>/gi;
  const firstOpen = html.indexOf('<section', start);
  if (firstOpen < 0) return '';
  openRe.lastIndex = firstOpen;
  let depth = 0;
  let cursor = firstOpen;
  while (cursor < html.length) {
    openRe.lastIndex = cursor;
    closeRe.lastIndex = cursor;
    const open = openRe.exec(html);
    const close = closeRe.exec(html);
    if (!close) return html.slice(firstOpen);
    if (open && open.index < close.index) {
      depth++;
      cursor = open.index + open[0].length;
    } else {
      depth--;
      cursor = close.index + close[0].length;
      if (depth <= 0) return html.slice(firstOpen, cursor);
    }
  }
  return html.slice(firstOpen);
}

function htmlToText(html) {
  return decodeEntities(String(html || '').replace(/<[^>]*>/g, '')).replace(SPACE_RE, ' ').trim();
}

function parseTranslations(html) {
  const detailStart = html.indexOf('id="detail"');
  if (detailStart < 0) return [];
  let detailEnd = html.indexOf('id="comments"', detailStart);
  if (detailEnd < 0) detailEnd = html.length;
  const region = html.slice(detailStart, detailEnd);
  const blockRe = /<div class=['"]s_spans['"]>([\s\S]*?)<\/div>/g;
  const list = [];
  let bm;
  while ((bm = blockRe.exec(region))) {
    const inner = bm[1];
    const ywMatch = /<ul[^>]*class=['"][^'"]*s_yw[^'"]*['"][^>]*>([\s\S]*?)<\/ul>/.exec(inner);
    const fyMatch = /<ul[^>]*class=['"][^'"]*s_fy[^'"]*['"][^>]*>([\s\S]*?)<\/ul>/.exec(inner);
    if (!fyMatch) continue;
    const trans = htmlToText(fyMatch[1]);
    if (!trans || trans.indexOf('未匹配到译文') !== -1) continue;
    let orig = '';
    if (ywMatch) {
      const withoutNotes = ywMatch[1].replace(/<li[^>]*class=['"][^'"]*s_js[^'"]*['"][^>]*>[\s\S]*?<\/li>/g, '');
      orig = htmlToText(withoutNotes);
    }
    list.push({ o: orig, t: trans });
  }
  return list;
}

function parseJuyiTranslations(html) {
  const start = html.indexOf('id="juyi"');
  if (start < 0) return [];
  let end = html.indexOf('id="yuanwen"', start);
  if (end < 0) end = html.indexOf('id="detail"', start);
  if (end < 0) end = html.length;
  const region = html.slice(start, end);
  const itemRe = /<div class=['"]jy-item['"]>/g;
  const marks = [];
  let m;
  while ((m = itemRe.exec(region))) marks.push(m.index);
  const list = [];
  for (let i = 0; i < marks.length; i++) {
    const seg = region.slice(marks[i], i + 1 < marks.length ? marks[i + 1] : region.length);
    let orig = '';
    const lineMatch = /<div class=['"]gwzj-line[^'"]*['"]>([\s\S]*?)<\/div>/.exec(seg);
    if (lineMatch) {
      const cellRe = /<span class=['"]gwzj-han[^'"]*['"]>([\s\S]*?)<\/span>/g;
      const parts = [];
      let cm;
      while ((cm = cellRe.exec(lineMatch[1]))) {
        const han = decodeEntities(cm[1]).replace(SPACE_RE, '');
        if (han) parts.push(han);
      }
      orig = parts.join('');
    }
    let trans = '';
    const transMatch = /<p class=['"]([^'"]*jy-trans[^'"]*)['"]>([\s\S]*?)<\/p>/.exec(seg);
    if (transMatch) {
      const cls = transMatch[1];
      const body = transMatch[2].replace(/<span[^>]*class=['"][^'"]*jy-tag[^'"]*['"][^>]*>[\s\S]*?<\/span>/g, '');
      const text = htmlToText(body);
      if (cls.indexOf('jy-trans-missing') === -1 && text.indexOf('未匹配到译文') === -1) trans = text;
    }
    list.push({ o: orig, t: trans });
  }
  return list;
}

function pickTranslations(detail, juyi) {
  const validJuyi = juyi.filter(function (item) { return Boolean(item.t); });
  const juyiComplete = validJuyi.length > 0 && validJuyi.length === juyi.length;
  if (juyiComplete && validJuyi.length >= detail.length) return validJuyi;
  if (detail.length) return detail;
  return validJuyi;
}

function parseLines(html) {
  const region = findSheetRegion(html);
  if (!region) return [];
  const lineRe = /<div class=['"]gwzj-line([^'"]*)['"]>([\s\S]*?)<\/div>/g;
  const lines = [];
  let lm;
  while ((lm = lineRe.exec(region))) {
    const cls = lm[1] || '';
    const inner = lm[2];
    const cellRe = /<span class=['"]gwzj-han([^'"]*)['"]>([\s\S]*?)<\/span>(?:<rt class=['"]gwzj-py['"]>([\s\S]*?)<\/rt>)?/g;
    const cells = [];
    let cm;
    while ((cm = cellRe.exec(inner))) {
      const han = decodeEntities(cm[2]).replace(SPACE_RE, '');
      const py = decodeEntities(cm[3] || '').replace(SPACE_RE, ' ').trim();
      if (!han) continue;
      const red = /gwzj-red/.test(cm[1]) ? 1 : 0;
      cells.push([han, py, red]);
    }
    if (cells.length) {
      const align = /gwzj-center/.test(cls) ? 'center' : (/gwzj-right/.test(cls) ? 'right' : 'left');
      lines.push({ align: align, cells: cells });
    }
  }
  return lines;
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  }
  const runners = [];
  for (let i = 0; i < Math.min(limit, items.length); i++) runners.push(run());
  await Promise.all(runners);
  return results;
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const index = {
    source: SOURCE_PAGE,
    updatedAt: new Date().toISOString().slice(0, 10),
    grades: []
  };
  const failures = [];
  let totalArticles = 0;
  let totalTranslated = 0;

  for (const def of GRADE_DEFS) {
    const hejiUrl = 'https://www.cngwzj.com/heji/' + def.sourceId + '/';
    const hejiHtml = await fetchWithRetry(hejiUrl);
    const articles = parseHeji(hejiHtml);
    if (!articles.length) {
      failures.push({ grade: def.id, reason: '目录解析为空' });
      continue;
    }

    const articleData = {};
    await mapLimit(articles, 4, async function (article) {
      const url = article.source.startsWith('http') ? article.source : 'https://www.cngwzj.com' + article.source;
      try {
        const html = await fetchWithRetry(url);
        const lines = parseLines(html);
        const detailTrans = parseTranslations(html);
        const juyiTrans = parseJuyiTranslations(html);
        const trans = pickTranslations(detailTrans, juyiTrans);
        if (!lines.length) failures.push({ grade: def.id, id: article.id, title: article.title, reason: '正文解析为空' });
        if (trans.length) totalTranslated++;
        const entry = { title: article.title, lines: lines };
        if (trans.length) entry.trans = trans;
        articleData[article.id] = entry;
      } catch (err) {
        failures.push({ grade: def.id, id: article.id, title: article.title, reason: err.message });
        articleData[article.id] = { title: article.title, lines: [] };
      }
    });

    const gradeJson = { id: def.id, title: def.title, articles: articleData };
    fs.writeFileSync(path.join(outDir, def.id + '.json'), JSON.stringify(gradeJson), 'utf8');

    index.grades.push({
      id: def.id,
      grade: def.grade,
      term: def.term,
      shortTitle: def.grade + def.term,
      title: def.title,
      sourceUrl: hejiUrl,
      articleCount: articles.length,
      articles: articles.map(function (a) { return { id: a.id, no: a.no, title: a.title, source: a.source }; })
    });
    totalArticles += articles.length;
    console.log(def.id, def.grade + def.term, '已同步', articles.length, '篇');
  }

  fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index, null, 2) + '\n', 'utf8');
  console.log('共 ' + index.grades.length + ' 个年级合集、' + totalArticles + ' 篇文章（其中 ' + totalTranslated + ' 篇含古诗文译文）→ data/reading');
  if (failures.length) {
    console.error('以下文章解析失败：');
    failures.forEach(function (f) { console.error(' ', JSON.stringify(f)); });
    process.exitCode = 1;
  }
}

main().catch(function (err) {
  console.error(err);
  process.exit(1);
});
