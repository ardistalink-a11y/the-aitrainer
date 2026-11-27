import { appendFile } from 'node:fs/promises';
import {
  ALL_COUNTRY_CODES,
  clean,
  decodeHtmlEntities,
  extractCountryCodes,
  formatPayRange,
  savePlatform,
  sleep,
} from './common.mjs';

const MICRO1_RESTRICTED = new Set([
  'AF', 'BY', 'CN', 'CU', 'CD', 'HK', 'IR', 'IQ', 'LY', 'MO', 'MM', 'KP', 'RU',
  'SO', 'SS', 'SD', 'SY', 'VE', 'UA', 'YE', 'ET',
]);
const MICRO1_COUNTRIES = ALL_COUNTRY_CODES.filter((code) => !MICRO1_RESTRICTED.has(code));

async function getText(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(25000),
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36' },
  });
  if (!response.ok) throw new Error('HTTP ' + response.status + ' from ' + url);
  return response.text();
}

async function getJson(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(25000),
    headers: {
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    },
  });
  if (!response.ok) throw new Error('HTTP ' + response.status + ' from ' + url);
  return response.json();
}

function reportFailure(platform, error) {
  const message = clean(error?.message || error);
  console.error(platform + ' GAGAL:', message);
  if (process.env.GITHUB_ACTIONS) {
    console.log('::warning title=' + platform + ' scraper::' + message);
  }
}

async function scrapeImerit() {
  const data = await getJson('https://imerit.ai/jobs.json');
  const jobs = Array.isArray(data) ? data : (Array.isArray(data?.jobs) ? data.jobs : []);
  if (!jobs.length) throw new Error('jobs.json tidak berisi lowongan');

  const now = Date.now();
  const items = [];
  for (const job of jobs) {
    const title = clean(job.title);
    if (!title) continue;
    if (job.expiry_date) {
      const exp = Date.parse(job.expiry_date);
      if (Number.isFinite(exp) && exp < now - 86400000) continue;
    }
    const locParts = [clean(job.country), clean(job.location), clean(job.state)].filter(Boolean);
    const dedupLoc = [];
    const seenLoc = new Set();
    for (const part of locParts) {
      const key = part.toLowerCase();
      if (!seenLoc.has(key)) {
        seenLoc.add(key);
        dedupLoc.push(part);
      }
    }
    const rawLocation = dedupLoc.join(' / ') || 'Remote';
    const rawRate = clean(job.pay_rate);
    const pay = rawRate
      ? (/^\d+(?:\.\d+)?$/.test(rawRate) ? `$${rawRate} / hr` : rawRate)
      : null;
    const sourceUrl = clean(job.apply_link)
      || (job.job_id && /^https?:\/\//i.test(job.job_id) ? job.job_id : null)
      || (job.job_id ? `https://imerit.ai/careers-listing/?job=${encodeURIComponent(job.job_id)}` : null);
    if (!sourceUrl) continue;

    items.push({
      project_name: title,
      task_type: clean(job.department || job.type) || null,
      language: clean(job.language) || null,
      country: rawLocation,
      raw_location: rawLocation,
      country_codes: extractCountryCodes(rawLocation),
      work_mode: /contractor|remote|scholar/i.test(String(job.type || '')) ? 'Remote' : null,
      pay,
      source_url: sourceUrl,
    });
  }

  if (!items.length) throw new Error('Tidak ada lowongan aktif iMerit yang valid');
  await savePlatform('iMerit', items);
  console.log('iMerit: ' + items.length + ' listing disimpan dari jobs.json');
}

function parseMicro1Field(text, regex) {
  const match = text.match(regex);
  if (!match) return null;
  let val = clean(match[1]);
  // Cut off if next section header bled into the same line
  val = val.replace(/\s+(?:Compensation|Pay\s*rate|Pay|Schedule|About\s+the\s+role|About|Role\s+Overview|Requirements|Responsibilities|Location|Role\s+Location)\s*[:：]?[\s\S]*$/i, '').trim();
  if (!val || val.length > 140) return null;
  return val;
}

async function fetchMicro1Detail(sourceUrl) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const html = await getText(sourceUrl);
      const decoded = decodeHtmlEntities(html);
      const titleMatch = decoded.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const title = clean(titleMatch?.[1]).replace(/\s*\|\s*Apply on Job.*$/i, '');
      if (!title || /^404\b|not found/i.test(title)) return null;

      // Convert block tags into newlines BEFORE stripping remaining tags
      const text = decoded
        .replace(/<script[\s\S]*?<\/script>/gi, (m) => {
          // Keep Next RSC payload text decoded for Location/Compensation extraction, strip scripts without job copy
          return /Location:|Compensation:|Pay\s*rate:/i.test(m) ? m : ' ';
        })
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(?:p|li|div|h[1-6]|tr)>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\\n/g, '\n');

      if (/no longer available|no longer accepting applications|position has been filled|this job has closed/i.test(text)) {
        return null;
      }

      const rawLocation = parseMicro1Field(text, /(?:Role\s+Location|Location)\s*[:：]\s*([^\n"\\]{1,180})/i);
      const pay = parseMicro1Field(text, /(?:Pay\s*rate|Compensation|Hourly\s+Rate)\s*[:：]\s*([^\n"\\]{1,120})/i);

      // Extract explicit countries FIRST; only fall back to MICRO1_COUNTRIES when location is unrestricted Remote/Worldwide
      const explicitCodes = extractCountryCodes(rawLocation);
      const isGenericRemote = rawLocation && /\b(?:remote|world\s*wide|global|anywhere)\b/i.test(rawLocation);
      const countryCodes = explicitCodes.length > 0
        ? explicitCodes
        : (isGenericRemote ? MICRO1_COUNTRIES : []);

      return {
        project_name: title,
        task_type: null,
        country: rawLocation,
        raw_location: rawLocation,
        country_codes: countryCodes,
        work_mode: isGenericRemote ? 'Remote' : null,
        pay,
        source_url: sourceUrl,
      };
    } catch (error) {
      if (attempt === 1) {
        console.warn('micro1 detail skipped:', sourceUrl, error.message);
        return null;
      }
      await sleep(800);
    }
  }
  return null;
}

async function scrapeMicro1() {
  const sitemap = await getText('https://jobs.micro1.ai/sitemap.xml');
  const urls = [...new Set(
    [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/gi)]
      .map((match) => decodeHtmlEntities(match[1]).trim())
      .filter((url) => {
        try {
          const parsed = new URL(url);
          return parsed.hostname === 'jobs.micro1.ai' && /^\/post\/[a-z0-9-]+$/i.test(parsed.pathname);
        } catch {
          return false;
        }
      })
  )];
  if (!urls.length) throw new Error('Sitemap tidak berisi URL lowongan');

  const items = [];
  const batchSize = 6;
  for (let index = 0; index < urls.length; index += batchSize) {
    const batch = await Promise.all(urls.slice(index, index + batchSize).map(fetchMicro1Detail));
    items.push(...batch.filter(Boolean));
    if (index + batchSize < urls.length) await sleep(150);
  }
  if (!items.length) throw new Error('Tidak ada detail lowongan aktif yang terbaca dari sitemap');
  await savePlatform('micro1', items);
  console.log('micro1: ' + items.length + ' listing disimpan dari sitemap (' + urls.length + ' URL)');
}

async function scrapeSme() {
  const base = 'https://api.sme.careers/v1/jobs/paginated/open';
  const query = new URLSearchParams({ page: '1', size: '25', include: 'applicants-count', countryPayrates: 'true' });
  const first = await getJson(base + '?' + query.toString());
  const totalPages = Math.max(1, Number(first.page?.totalPages) || 1);
  const jobs = [...(first.data || [])];
  for (let page = 2; page <= totalPages; page++) {
    query.set('page', String(page));
    const response = await getJson(base + '?' + query.toString());
    jobs.push(...(response.data || []));
  }
  const items = jobs.map((job) => {
    const countriesList = Array.isArray(job.countries) ? job.countries : [];
    const codes = [...new Set(countriesList.map((entry) => String(entry.countryCode || '').toUpperCase()).filter((code) => /^[A-Z]{2}$/.test(code)))];
    const names = [...new Set(countriesList.map((entry) => clean(entry.name)).filter(Boolean))];
    const isWorldwide = countriesList.some((entry) => String(entry.countryCode).toUpperCase() === 'WW');
    const countryCodes = isWorldwide ? [...ALL_COUNTRY_CODES] : codes;
    const rawLocation = isWorldwide
      ? 'Worldwide (Remote)'
      : (names.join(' / ') || clean(job.workLocation) || 'Remote');
    const pay = formatPayRange({
      min: job.hourlyRateMin ?? job.rateMin,
      max: job.hourlyRateMax ?? job.rateMax,
      currency: job.currencyCode || 'USD',
      unit: job.payUnit || 'hr',
    });
    return {
      project_name: clean(job.title),
      task_type: clean(job.category || job.domain) || null,
      country: rawLocation,
      raw_location: rawLocation,
      country_codes: countryCodes.length ? countryCodes : extractCountryCodes(rawLocation),
      indonesia_status: isWorldwide ? 'worldwide' : undefined,
      work_mode: 'Remote',
      pay,
      source_url: 'https://sme.careers/jobs/?jobPostingId=' + encodeURIComponent(job.jobPostingId),
    };
  }).filter((item) => item.project_name && item.source_url);
  if (!items.length) throw new Error('API mengembalikan 0 lowongan');
  await savePlatform('SME Careers', items);
  console.log('SME Careers: ' + items.length + ' listing disimpan (' + totalPages + ' halaman API)');
}

async function scrapeCactus() {
  const base = 'https://jobs.cactusglobal.com/api/jobs';
  let page = 1;
  let totalPages = 1;
  const jobs = [];
  while (page <= totalPages) {
    const response = await getJson(base + '?page=' + page);
    const records = Array.isArray(response.jobs) ? response.jobs : [];
    jobs.push(...records.map((entry) => entry.data || entry).filter(Boolean));
    const pageSize = Number(response.filter?.displayLimit) || records.length || 10;
    const total = Number(response.totalCount ?? response.count) || records.length;
    totalPages = Math.max(totalPages, Math.ceil(total / pageSize));
    if (!records.length) break;
    page++;
  }
  const items = jobs.filter((job) => job.searchable !== false).map((job) => {
    const rawLocation = clean(job.full_location || job.short_location || job.location_name) || null;
    const code = String(job.country_code || '').toUpperCase();
    // Union primary country_code AND all countries mentioned in full_location (e.g. "Brazil; Indonesia; Philippines; India")
    const parsedCodes = extractCountryCodes(rawLocation);
    const countryCodes = [...new Set([
      ...parsedCodes,
      ...(/^[A-Z]{2}$/.test(code) ? [code] : []),
    ])].sort();

    const sourceUrl = job.meta_data?.canonical_url || ('https://jobs.cactusglobal.com/jobs/' + encodeURIComponent(job.slug) + '?lang=' + encodeURIComponent(job.language || 'en-us'));
    const pay = job.salary_value || formatPayRange({
      min: job.salary_min_value,
      max: job.salary_max_value,
      currency: job.salary_currency || 'USD',
      unit: job.salary_unit || '',
    });
    return {
      project_name: clean(job.title),
      task_type: clean(job.department || (Array.isArray(job.category) ? job.category.join(', ') : job.category)) || null,
      country: rawLocation,
      raw_location: rawLocation,
      country_codes: countryCodes,
      work_mode: /work-from-home|remote/i.test(String(job.title || '') + ' ' + String(rawLocation || '')) ? 'Remote' : null,
      pay,
      source_url: sourceUrl,
    };
  }).filter((item) => item.project_name && item.source_url);
  if (!items.length) throw new Error('API mengembalikan 0 lowongan');
  await savePlatform('CACTUS', items);
  console.log('CACTUS: ' + items.length + ' listing disimpan');
}

async function scrapeRex() {
  const payload = await getJson('https://www.rex.zone/open-opportunities/_payload.json');
  const cache = new Map();
  const at = (index) => {
    if (typeof index !== 'number') return index;
    if (index < 0) return undefined;
    if (cache.has(index)) return cache.get(index);
    const node = payload[index];
    if (Array.isArray(node)) {
      if (['ShallowReactive', 'Reactive', 'Ref', 'ShallowRef', 'Computed', 'Readonly'].includes(node[0])) {
        const value = at(node[1]);
        cache.set(index, value);
        return value;
      }
      const value = [];
      cache.set(index, value);
      for (const reference of node) value.push(at(reference));
      return value;
    }
    if (node && typeof node === 'object') {
      const value = {};
      cache.set(index, value);
      for (const [key, reference] of Object.entries(node)) value[key] = at(reference);
      return value;
    }
    return node;
  };

  const state = at(0)?.data;
  const jobs = state?.['open-opportunities'];
  if (!Array.isArray(jobs) || !jobs.length) throw new Error('Payload tidak berisi peluang aktif');
  const items = jobs.map((job) => {
    const eligibleCountries = Array.isArray(job.countries) ? job.countries.map(clean).filter(Boolean) : [];
    const worldwide = eligibleCountries.some((country) => country.toUpperCase() === 'ALL');
    const countryNames = eligibleCountries.filter((country) => country.toUpperCase() !== 'ALL');
    const rawLocation = worldwide
      ? 'Worldwide (Remote)'
      : countryNames.join(' / ') || (/\bremote\b/i.test(job.jobDescription || '') ? 'Remote' : null);
    const countryCodes = worldwide
      ? [...ALL_COUNTRY_CODES]
      : [...new Set(countryNames.flatMap((country) => extractCountryCodes(country)))].sort();
    return {
      project_name: clean(job.jobTitle),
      task_type: Array.isArray(job.jobCategory) ? job.jobCategory.join(', ') : clean(job.jobCategory) || null,
      country: rawLocation,
      raw_location: rawLocation,
      country_codes: countryCodes,
      indonesia_status: worldwide ? 'worldwide' : undefined,
      work_mode: 'Remote',
      pay: clean(job.compensation) || null,
      source_url: 'https://www.rex.zone/open-opportunities/detail?jobId=' + encodeURIComponent(job.jobId),
    };
  }).filter((item) => item.project_name && item.source_url);
  if (!items.length) throw new Error('Payload REX tidak menghasilkan listing');
  await savePlatform('RemoExperts', items);
  console.log('RemoExperts: ' + items.length + ' listing disimpan dari payload publik');
}

const failed = [];
async function run(platform, scrape) {
  try {
    await scrape();
  } catch (error) {
    reportFailure(platform, error);
    failed.push(platform);
  }
}

await run('iMerit', scrapeImerit);
await run('micro1', scrapeMicro1);
await run('RemoExperts', scrapeRex);
await run('SME Careers', scrapeSme);
await run('CACTUS', scrapeCactus);

if (process.env.GITHUB_STEP_SUMMARY) {
  const statusNote = failed.length
    ? `\n\n**Warnings:** Failed to refresh: ${failed.join(', ')}. Old records were kept.`
    : '\n\nAll public job feeds refreshed successfully.';
  await appendFile(
    process.env.GITHUB_STEP_SUMMARY,
    '## Public job feeds\n\niMerit, micro1, RemoExperts (REX), SME Careers, and CACTUS.' + statusNote + '\n'
  );
}
