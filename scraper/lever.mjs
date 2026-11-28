// Mengambil lowongan dari Lever lewat API publik resminya (Postings API).
// Catatan: Appen sudah pindah dari Lever ke Greenhouse (lihat greenhouse.mjs).
import countries from 'i18n-iso-countries';
import { clean, extractCountryCodes, formatPayRange, savePlatform } from './common.mjs';

const SITES = [
  { site: 'weloglobal', platform: 'Welo', dedupByTitle: false },
  { site: 'rws', platform: 'RWS', dedupByTitle: false },
  { site: 'tsmg', platform: 'TSMG', dedupByTitle: true },
];

function salary(r) {
  if (!r || (!r.min && !r.max)) return null;
  return formatPayRange({
    min: r.min,
    max: r.max,
    currency: r.currency || 'USD',
    unit: r.interval || '',
  });
}

function summarizeLocations(locs, codes) {
  const uniqueLocs = [...new Set(locs.map(clean).filter(Boolean))];
  const isRemote = uniqueLocs.some((l) => /\bremote\b/i.test(l));
  if (codes.length >= 200 || uniqueLocs.some((l) => /\b(?:world\s*wide|global|anywhere|all\s+countries)\b/i.test(l))) {
    return isRemote ? 'Worldwide (Remote)' : 'Worldwide';
  }
  if (uniqueLocs.length <= 4) return uniqueLocs.join(' / ') || null;
  const countryNames = [...new Set(codes.map((c) => countries.getName(c, 'en')).filter(Boolean))];
  if (countryNames.length === 1) {
    return `${countryNames[0]} (${uniqueLocs.length} locations)`;
  }
  if (countryNames.length > 1 && countryNames.length <= 5) {
    return `${countryNames.join(' / ')} (${uniqueLocs.length} locations)`;
  }
  if (countryNames.length > 5) {
    return `${countryNames.slice(0, 4).join(' / ')} +${countryNames.length - 4} countries`;
  }
  return `${uniqueLocs.slice(0, 4).join(' / ')} +${uniqueLocs.length - 4} more`;
}

function mapPosting(p) {
  const c = p.categories || {};
  const title = clean(p.text);
  const locs =
    Array.isArray(c.allLocations) && c.allLocations.length
      ? c.allLocations
      : c.location
        ? [c.location]
        : [];
  const rawJoined = locs.join(' / ');

  // Jika judul secara eksplisit mencantumkan 1 negara di dalam kurung seperti "(Singapore)" atau "(Thailand)",
  // dan location utama Lever juga sesuai, gunakan negara tersebut agar distrik lokal tidak menimbulkan false positive.
  const parenMatch = title.match(/\(([^()]{2,40})\)\s*$/);
  const titleParenCodes = parenMatch ? extractCountryCodes(parenMatch[1], { allowWorldwide: false }) : [];
  const primaryLocCodes = c.location ? extractCountryCodes(c.location, { allowWorldwide: true }) : [];
  let codes;
  if (
    titleParenCodes.length === 1 &&
    (primaryLocCodes.length === 0 || primaryLocCodes.includes(titleParenCodes[0]))
  ) {
    codes = titleParenCodes;
  } else {
    codes = extractCountryCodes(rawJoined);
  }

  const locSummary = summarizeLocations(locs, codes);
  return {
    project_name: title,
    task_type: clean(c.team || c.department) || null,
    country: locSummary,
    raw_location: locSummary,
    country_codes: codes,
    work_mode: p.workplaceType || null,
    pay: salary(p.salaryRange),
    source_url: p.hostedUrl,
    _locs: locs,
  };
}

function dedupByTitle(items) {
  const groups = new Map();
  for (const item of items) {
    const key = item.project_name.toLowerCase();
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        ...item,
        _locs: [...item._locs],
        _codes: new Set(item.country_codes),
      });
    } else {
      existing._locs.push(...item._locs);
      for (const c of item.country_codes) existing._codes.add(c);
      if (!existing.pay && item.pay) existing.pay = item.pay;
      if (!existing.task_type && item.task_type) existing.task_type = item.task_type;
      if (!existing.work_mode && item.work_mode) existing.work_mode = item.work_mode;
    }
  }
  return [...groups.values()].map(({ _locs, _codes, ...item }) => {
    const codes = [..._codes].sort();
    const summary = summarizeLocations(_locs, codes);
    return {
      ...item,
      country: summary,
      raw_location: summary,
      country_codes: codes,
    };
  });
}

const failed = [];

for (const { site, platform, dedupByTitle: shouldDedup } of SITES) {
  try {
    const res = await fetch(`https://api.lever.co/v0/postings/${site}?mode=json`, {
      headers: { 'User-Agent': 'digestai.job job-board aggregator' },
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = await res.json();
    if (!Array.isArray(list)) throw new Error('Format respons tidak dikenali');
    let items = list.map(mapPosting).filter((i) => i.project_name && i.source_url);
    if (shouldDedup) {
      const before = items.length;
      items = dedupByTitle(items);
      console.log(`${platform}: diringkas dari ${before} menjadi ${items.length} role unik`);
    } else {
      items = items.map(({ _locs, ...rest }) => rest);
    }
    if (items[0]) console.log(`${platform} contoh:`, JSON.stringify(items[0]).slice(0, 400));
    await savePlatform(platform, items);
  } catch (e) {
    console.error(`${platform} GAGAL:`, e.message);
    failed.push(platform);
  }
}

if (failed.length) throw new Error('Gagal untuk: ' + failed.join(', '));
