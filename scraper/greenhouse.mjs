// Lowongan dari Greenhouse lewat API publik resminya (Job Board API).
// Mencakup Appen (pindah dari Lever) dan Meridial (board 'agency').
import { clean, extractCountryCodes, normalizePay, savePlatform, UA } from './common.mjs';

const BOARDS = [
  { board: 'appen', platform: 'Appen', withContent: false },
  { board: 'agency', platform: 'Meridial', withContent: false },
];

function extractMetadataPay(metadata) {
  if (!Array.isArray(metadata)) return null;
  for (const field of metadata) {
    const name = String(field?.name || '');
    const val = field?.value;
    if (!val) continue;
    if (/pay|rate|salary|compensation|hourly/i.test(name)) {
      const str = Array.isArray(val) ? val.join(', ') : String(val);
      const cleaned = normalizePay(str);
      if (cleaned) return cleaned;
    }
  }
  return null;
}

function mapJob(j) {
  const title = clean(j.title);
  const rawLocation = clean(j.location?.name) || null;
  const departments = Array.isArray(j.departments)
    ? j.departments.map((d) => clean(d?.name)).filter(Boolean)
    : [];
  const pay = extractMetadataPay(j.metadata);
  const isRemote = /\bremote\b/i.test(rawLocation || '') || /\bremote\b/i.test(title);
  return {
    project_name: title,
    task_type: departments.join(' / ') || null,
    country: rawLocation,
    raw_location: rawLocation,
    country_codes: extractCountryCodes(rawLocation),
    work_mode: isRemote ? 'Remote' : null,
    pay,
    source_url: j.absolute_url,
  };
}

const failed = [];
for (const { board, platform, withContent } of BOARDS) {
  try {
    const url = `https://boards-api.greenhouse.io/v1/boards/${board}/jobs${withContent ? '?content=true' : ''}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const jobs = Array.isArray(data.jobs) ? data.jobs : [];
    const items = jobs.map(mapJob).filter((i) => i.project_name && i.source_url);
    if (items[0]) console.log(`${platform} contoh:`, JSON.stringify(items[0]).slice(0, 400));
    await savePlatform(platform, items);
  } catch (e) {
    console.error(`${platform} GAGAL:`, e.message);
    failed.push(platform);
  }
}

if (failed.length) throw new Error('Gagal untuk: ' + failed.join(', '));
