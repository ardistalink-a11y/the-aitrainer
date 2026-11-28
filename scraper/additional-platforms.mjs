// Scraper berbasis Playwright untuk platform yang merender daftar proyek di client (Alignerr, Productive Playhouse).
// Catatan: Meridial sudah pindah ke Greenhouse API (greenhouse.mjs) dan iMerit memakai feed jobs.json (public-feeds.mjs).
import { chromium } from 'playwright';
import countries from 'i18n-iso-countries';
import { clean, decodeHtmlEntities, extractCountryCodes, savePlatform, sleep } from './common.mjs';

const SOURCES = [
  { platform: 'Alignerr', url: 'https://www.alignerr.com/jobs', paths: /\/jobs?\/[^/]+/i, titleFromDetail: 'h1', dedup: true },
  { platform: 'Productive Playhouse', url: 'https://productiveplayhouse.applytojob.com/apply/', paths: /\/apply\/[a-z0-9]{6,}(?:\/[^/]*)?$/i, dedup: false },
];

function isCandidate(href, title, source) {
  if (!href || !title || title.length < 4) return false;
  if (/^(apply|apply now|details|read more|learn more|view role|view job)$/i.test(title.trim())) return false;
  try {
    const url = new URL(href);
    return /^https?:$/.test(url.protocol) && source.paths.test(url.pathname) && (!source.queryParam || url.searchParams.has(source.queryParam));
  } catch {
    return false;
  }
}

async function collectPage(page, source) {
  const jobs = new Map();
  let stable = 0;
  for (let attempt = 0; attempt < 30 && stable < 3; attempt++) {
    const cards = await page.evaluate((pathPattern) => {
      const out = [];
      for (const a of document.querySelectorAll('a[href]')) {
        const href = a.href;
        const linkText = (a.innerText || a.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
        if (!href || !linkText || !new RegExp(pathPattern, 'i').test(new URL(href).pathname)) continue;
        let node = a;
        let chosen = node;
        for (let n = 0; n < 6 && node.parentElement; n++) {
          node = node.parentElement;
          const text = (node.innerText || '').trim();
          if (text.length >= 50 && text.length < 2200 && /apply|remote|location|country|salary|\$|€|£/i.test(text)) {
            chosen = node;
            break;
          }
          chosen = node;
        }
        const card = chosen.closest('article,li,[data-job-id],[class*="job-card"],[class*="job-result"],[class*="role-card"],[class*="opportunity-card"],[class*="position-card"]') || chosen;
        const text = (card.innerText || '').trim().replace(/\s+/g, ' ');
        const heading = card.querySelector('h1,h2,h3,h4,[class*="title"]');
        const title = (heading?.innerText || linkText).trim().replace(/\s+/g, ' ');
        out.push({ href, title, text });
      }
      return out;
    }, source.paths.source);
    let added = 0;
    for (const job of cards) {
      if (!isCandidate(job.href, job.title, source)) continue;
      try {
        const url = new URL(job.href);
        url.hash = '';
        url.searchParams.delete('referralCode');
        for (const key of [...url.searchParams.keys()]) if (key.toLowerCase().startsWith('utm_')) url.searchParams.delete(key);
        if (!jobs.has(url.href)) {
          jobs.set(url.href, { ...job, href: url.href });
          added++;
        }
      } catch {}
    }
    const button = page.getByRole('button', { name: /load more|show more|view more/i }).first();
    if (await button.count()) {
      try { await button.click({ timeout: 1000 }); await page.waitForTimeout(700); } catch {}
    }
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(700);
    stable = added ? 0 : stable + 1;
  }
  return [...jobs.values()];
}

function normalizeAlignerrTitle(value) {
  let title = clean(value)
    .replace(/\s+(?:USD\s*)?[$€£]\s*[\d,.]+[\s\S]*$/i, '')
    .replace(/\s+(?:Remote\s+)?Apply(?:\s+Now)?$/i, '');
  const description = title.match(/\s+(?=(?:Put your|Use your|We['’]re looking|We are looking|Alignerr is|As a |Join our|In this role|You will|We need|Our client|Help us|Are you|The ideal|This role|What if|Looking for|Native\b|Fluent in\b))/i);
  if (description && description.index > 20) title = title.slice(0, description.index);
  if (title.length > 150) title = title.slice(0, 147).replace(/\s+\S*$/, '').trim() + '…';
  return title;
}

async function addAlignerrDetailTitles(jobs, source) {
  if (source.titleFromDetail !== 'h1') return jobs;
  const titled = [];
  const batchSize = 12;
  for (let start = 0; start < jobs.length; start += batchSize) {
    const batch = jobs.slice(start, start + batchSize);
    const details = await Promise.all(batch.map(async (job) => {
      try {
        const response = await fetch(job.href, {
          headers: {
            accept: 'text/html,application/xhtml+xml',
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
          },
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) return null;
        const html = await response.text();
        const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
        if (!heading) return null;
        const title = clean(decodeHtmlEntities(heading[1].replace(/<[^>]*>/g, ' ')));
        return title.length > 5 && title.length <= 180 && !/^alignerr$/i.test(title) ? title : null;
      } catch {
        return null;
      }
    }));
    batch.forEach((job, index) => titled.push({
      ...job,
      title: details[index] || normalizeAlignerrTitle(job.title),
    }));
  }
  return titled;
}

async function scrapeSource(page, source) {
  const all = new Map();
  const maxPages = source.pages || 1;
  for (let n = 1; n <= maxPages; n++) {
    const url = new URL(source.url);
    if (source.pages) url.searchParams.set('page', String(n));
    await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(1800);
    const jobs = await addAlignerrDetailTitles(await collectPage(page, source), source);
    if (!jobs.length) break;
    for (const job of jobs) all.set(job.href, job);
    if (!source.pages || jobs.length < 10) break;
  }
  return [...all.values()];
}

const PRODUCTIVE_PLAYHOUSE_TITLE_COUNTRY_HINTS = [
  [/\bKorean\b/i, 'KR'],
  [/\bTurkish\b/i, 'TR'],
  [/\bEgyptian Arabic\b/i, 'EG'],
  [/\bFrench\b/i, 'FR'],
  [/\bGujarati\b|\bHindi\b|\bTamil\b|\bTelugu\b|\bMarathi\b|\bKannada\b|\bBengali\b/i, 'IN'],
  [/\bThai\b/i, 'TH'],
  [/\bIndonesian\b|\bBahasa Indonesia\b/i, 'ID'],
  [/\bArmenian\b/i, 'AM'],
  [/\bGerman\b|\bDeutsch\b/i, 'DE'],
  [/\bJapanese\b/i, 'JP'],
  [/\bItalian\b|\bItaliano\b/i, 'IT'],
  [/\bDutch\b|\bNederlands\b/i, 'NL'],
  [/\bPolish\b|\bPolski\b/i, 'PL'],
  [/\bSwedish\b/i, 'SE'],
  [/\bNorwegian\b/i, 'NO'],
  [/\bFinnish\b/i, 'FI'],
  [/\bDanish\b/i, 'DK'],
  [/\bVietnamese\b/i, 'VN'],
  [/\bMalay\b/i, 'MY'],
  [/\bTagalog\b|\bFilipino\b/i, 'PH'],
  [/\bTraditional Chinese\b/i, 'TW'],
  [/\bCantonese\b/i, 'HK'],
  [/\bHebrew\b/i, 'IL'],
  [/\bGreek\b/i, 'GR'],
  [/\bCzech\b/i, 'CZ'],
  [/\bHungarian\b/i, 'HU'],
  [/\bRomanian\b/i, 'RO'],
  [/\bUkrainian\b/i, 'UA'],
];

function inferProductivePlayhouseCountryCodes(title) {
  const explicit = extractCountryCodes(title);
  if (explicit.length) return explicit;

  const matches = [...new Set(
    PRODUCTIVE_PLAYHOUSE_TITLE_COUNTRY_HINTS
      .filter(([pattern]) => pattern.test(title))
      .map(([, code]) => code)
  )];
  return matches.length === 1 ? matches : [];
}

function toItem(job, source) {
  // Jangan anggap kata "global" di kalimat deskripsi kartu (mis. "global AI team") sebagai lokasi Worldwide
  const locationOnlyText = clean(job.text)
    .replace(/\b(?:global|worldwide)\s+(?:ai|team|community|network|company|client|platform|leader|impact|mission|scale|reach|research|talent|workforce|experts?)\b/gi, '');
  const titleCodes = source.platform === 'Productive Playhouse'
    ? inferProductivePlayhouseCountryCodes(job.title)
    : extractCountryCodes(job.title, { allowWorldwide: false });
  const cardCodes = extractCountryCodes(locationOnlyText, { allowWorldwide: false });
  const explicitWorldwide = /\b(?:location|remote)\s*[:–—-]\s*(?:world\s*wide|global|anywhere|all\s+countries)\b/i.test(locationOnlyText);
  const codes = explicitWorldwide
    ? extractCountryCodes('Worldwide')
    : [...new Set([...titleCodes, ...cardCodes])].sort();

  const isRemote = /\bremote\b/i.test(job.text);
  let locStr;
  if (codes.length >= 200) {
    locStr = isRemote ? 'Worldwide (Remote)' : 'Worldwide';
  } else {
    const locations = codes.map((code) => countries.getName(code, 'en')).filter(Boolean);
    if (!locations.length && isRemote) locations.push('Remote');
    else if (isRemote && locations.length) locations.unshift('Remote');
    locStr = locations.join(' / ') || null;
  }

  const pay = job.text.match(/(?:[$€£]\s?[\d,.]+(?:\s?[-–]\s?[$€£]?\s?[\d,.]+)?\s*(?:\/\s*(?:hr|hour|task|project))?)/i)?.[0] ?? null;
  return {
    project_name: clean(job.title),
    task_type: null,
    country: locStr,
    raw_location: locStr,
    country_codes: codes,
    work_mode: isRemote ? 'Remote' : null,
    pay,
    source_url: job.href,
  };
}

function dedupItems(items) {
  const seen = new Map();
  for (const item of items) {
    const key = [
      item.project_name.toLowerCase(),
      (item.raw_location || '').toLowerCase(),
      (item.pay || '').toLowerCase(),
    ].join('|');
    if (!seen.has(key)) seen.set(key, item);
  }
  return [...seen.values()];
}

const browser = await chromium.launch();
const page = await browser.newPage();
const failed = [];
try {
  for (const source of SOURCES) {
    try {
      const jobs = await scrapeSource(page, source);
      let items = jobs.map((job) => toItem(job, source)).filter((item) => item.project_name && item.source_url);
      if (source.dedup) {
        const before = items.length;
        items = dedupItems(items);
        if (before !== items.length) {
          console.log(`${source.platform}: diringkas dari ${before} menjadi ${items.length} listing unik`);
        }
      }
      if (!items.length) throw new Error('Tidak ada listing yang cocok dengan struktur halaman');
      await savePlatform(source.platform, items);
      console.log(source.platform + ': ' + items.length + ' listing ditemukan');
    } catch (error) {
      console.error(source.platform + ' GAGAL:', error.message);
      failed.push(source.platform);
    }
  }
} finally {
  await browser.close();
}

if (failed.length) {
  const message = 'Source tidak diperbarui (data lama dipertahankan): ' + failed.join(', ');
  console.warn('PERINGATAN:', message);
  if (process.env.GITHUB_ACTIONS) console.log('::warning title=Partial source refresh::' + message);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFile } = await import('node:fs/promises');
    await appendFile(process.env.GITHUB_STEP_SUMMARY, '\n## Additional source warnings\n\n' + failed.map((name) => '- ' + name).join('\n') + '\n\nFailed sources were left untouched; old records were not closed.\n');
  }
}
