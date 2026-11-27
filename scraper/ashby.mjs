// Lowongan dari Ashby lewat API publik resminya (Job Postings API).
import { clean, extractCountryCodes, savePlatform, UA } from './common.mjs';

const BOARDS = [{ board: 'lilt-production', platform: 'Lilt' }];

function mapJob(j) {
  if (j.isListed === false) return null;
  const rawParts = [j.location, ...(j.secondaryLocations || []).map((s) => s?.location ?? s)]
    .map(clean)
    .filter(Boolean);
  const country = clean(j.address?.postalAddress?.addressCountry);

  // Deduplicate locations case-insensitively and avoid adding redundant country names
  const seen = new Set();
  const parts = [];
  for (const part of rawParts) {
    const key = part.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      parts.push(part);
    }
  }
  const existingCodes = new Set(extractCountryCodes(parts.join(' / ')));
  if (country) {
    const countryCodes = extractCountryCodes(country);
    const alreadyCovered =
      parts.some((p) => p.toLowerCase().includes(country.toLowerCase())) ||
      (countryCodes.length > 0 && countryCodes.every((c) => existingCodes.has(c)));
    if (!alreadyCovered) parts.push(country);
  }

  const loc = parts.join(' / ') || (j.isRemote ? 'Remote' : null);
  const comp = j.compensation?.compensationTierSummary || j.compensation?.scrapeableCompensationSalarySummary || null;
  return {
    project_name: clean(j.title),
    task_type: clean(j.team || j.department) || null,
    country: loc,
    raw_location: loc,
    country_codes: extractCountryCodes(loc),
    work_mode: j.workplaceType || (j.isRemote ? 'Remote' : null),
    pay: comp,
    source_url: j.jobUrl,
  };
}

const failed = [];
for (const { board, platform } of BOARDS) {
  try {
    const res = await fetch(
      `https://api.ashbyhq.com/posting-api/job-board/${board}?includeCompensation=true`,
      { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const jobs = Array.isArray(data.jobs) ? data.jobs : [];
    const items = jobs.map(mapJob).filter((i) => i && i.project_name && i.source_url);
    if (items[0]) console.log(`${platform} contoh:`, JSON.stringify(items[0]).slice(0, 400));
    await savePlatform(platform, items);
  } catch (e) {
    console.error(`${platform} GAGAL:`, e.message);
    failed.push(platform);
  }
}
if (failed.length) throw new Error('Gagal untuk: ' + failed.join(', '));
