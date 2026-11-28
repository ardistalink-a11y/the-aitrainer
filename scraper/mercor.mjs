// Mercor: ambil daftar lengkap dari __NEXT_DATA__ di /explore.
// Pakai fetch dengan header browser dulu; jika diblokir (403/429) dari IP CI, otomatis fallback ke Playwright Chromium.
import * as cheerio from 'cheerio';
import countries from 'i18n-iso-countries';
import {
  ALL_COUNTRY_CODES,
  clean,
  extractCountryCodes,
  formatPayRange,
  savePlatform,
  sleep,
  textParts,
} from './common.mjs';

const BASE = 'https://work.mercor.com';
const US_RE = /\b(US|U\.S\.|USA|United States)\b/;
const PAY_RE = /\$[\d,.]+(?:\s*-\s*\$?[\d,.]+)?\s*\/\s*[A-Za-z]+/;
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function toIso2List(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const code of arr) {
    const upper = String(code || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(upper)) {
      out.push(upper);
    } else if (/^[A-Z]{3}$/.test(upper)) {
      const iso2 = countries.alpha3ToAlpha2(upper);
      if (iso2) out.push(iso2);
    }
  }
  return [...new Set(out)].sort();
}

function resolveMercorGeo(listing) {
  const eligible = [
    ...new Set([
      ...toIso2List(listing.eligibleLocation),
      ...toIso2List(listing.eligibleResidenceLocation),
    ]),
  ].sort();
  const ineligible = new Set([
    ...toIso2List(listing.ineligibleLocation),
    ...toIso2List(listing.ineligibleResidenceLocation),
  ]);
  const isRemote =
    String(listing.workArrangement || '').toLowerCase() === 'remote' ||
    /\bremote\b/i.test(listing.location || '');
  const locText = clean(listing.location);

  if (eligible.length > 0) {
    const names = eligible.map((c) => countries.getName(c, 'en')).filter(Boolean);
    const display =
      locText && locText.toLowerCase() !== 'remote'
        ? locText
        : names.length <= 5
          ? names.join(' / ')
          : `${names.slice(0, 4).join(' / ')} +${names.length - 4} countries`;
    return {
      country_codes: eligible,
      raw_location: isRemote && !/\bremote\b/i.test(display) ? `${display} (Remote)` : display,
      indonesia_status: eligible.includes('ID') ? 'indonesia' : 'excluded',
    };
  }

  if (ineligible.size > 0) {
    const allowed = ALL_COUNTRY_CODES.filter((c) => !ineligible.has(c));
    const names = allowed.map((c) => countries.getName(c, 'en')).filter(Boolean);
    let display;
    if (allowed.length <= 5 && names.length) {
      display = isRemote ? `${names.join(' / ')} (Remote)` : names.join(' / ');
    } else if (allowed.length >= 180) {
      display = isRemote ? 'Worldwide (Remote)' : 'Worldwide';
    } else {
      display = locText || (isRemote ? 'Remote (Selected countries)' : 'Selected countries');
    }
    return {
      country_codes: allowed,
      raw_location: display,
      indonesia_status: allowed.includes('ID')
        ? allowed.length >= 180
          ? 'worldwide'
          : 'indonesia'
        : 'excluded',
    };
  }

  if (US_RE.test(listing.title || '') || US_RE.test(locText)) {
    return {
      country_codes: ['US'],
      raw_location: isRemote ? 'United States (Remote)' : 'United States',
      indonesia_status: 'excluded',
    };
  }

  const parsedCodes = extractCountryCodes(locText);
  if (parsedCodes.length > 0 && parsedCodes.length < 200) {
    return {
      country_codes: parsedCodes,
      raw_location: locText,
      indonesia_status: parsedCodes.includes('ID') ? 'indonesia' : 'excluded',
    };
  }

  return {
    country_codes: [...ALL_COUNTRY_CODES],
    raw_location: isRemote ? 'Worldwide (Remote)' : locText || 'Worldwide',
    indonesia_status: 'worldwide',
  };
}

function parseFromNextData(html) {
  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) return null;
  const data = JSON.parse(match[1]);
  const queries = data?.props?.pageProps?.dehydratedState?.queries || [];
  const listingQuery = queries.find((q) => Array.isArray(q?.state?.data?.listings));
  if (!listingQuery) return null;

  const listings = listingQuery.state.data.listings;
  const items = [];
  for (const l of listings) {
    if (!l?.listingId || !l?.title) continue;
    if (l.deletedAt || l.disableApplications || l.isPrivate) continue;
    if (l.status && l.status !== 'active') continue;

    const geo = resolveMercorGeo(l);
    const pay = formatPayRange({
      min: l.rateMin ?? l.hourlyPayRate,
      max: l.rateMax ?? l.hourlyPayRate,
      currency: 'USD',
      unit: l.payRateFrequency || l.commitment || 'hr',
    });
    const workMode = l.workArrangement
      ? String(l.workArrangement).charAt(0).toUpperCase() + String(l.workArrangement).slice(1).toLowerCase()
      : 'Remote';

    items.push({
      project_name: clean(l.title),
      task_type: clean(l.listingDomain) || null,
      pay,
      country: geo.raw_location,
      raw_location: geo.raw_location,
      country_codes: geo.country_codes,
      indonesia_status: geo.indonesia_status,
      work_mode: workMode,
      source_url: `${BASE}/jobs/${l.listingId}`,
    });
  }
  return items;
}

function parseFallbackHtml(html) {
  const $ = cheerio.load(html);
  const seen = new Map();
  $('a[href*="/jobs/list_"]').each((_, a) => {
    const u = new URL($(a).attr('href'), BASE);
    const idMatch = u.pathname.match(/\/jobs\/(list_[A-Za-z0-9_-]+)/);
    if (!idMatch) return;
    const canonical = `${BASE}/jobs/${idMatch[1]}`;
    const parts = textParts(a);
    const text = clean(parts.join(' '));
    const title = clean(text.split(/\s+Apply\b/)[0]) || parts[0];
    if (!title) return;
    const isUsOnly = US_RE.test(title);
    seen.set(canonical, {
      project_name: title,
      task_type: null,
      pay: text.match(PAY_RE)?.[0] ?? null,
      country: isUsOnly ? 'United States (Remote)' : 'Worldwide (Remote)',
      raw_location: isUsOnly ? 'United States (Remote)' : 'Worldwide (Remote)',
      country_codes: isUsOnly ? ['US'] : [...ALL_COUNTRY_CODES],
      work_mode: 'Remote',
      indonesia_status: isUsOnly ? 'excluded' : 'worldwide',
      source_url: canonical,
    });
  });
  return [...seen.values()];
}

async function fetchMercorHtml() {
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${BASE}/explore`, {
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      if (html.includes('__NEXT_DATA__') || html.includes('/jobs/list_')) return html;
      throw new Error('Respons HTML tidak memuat data proyek');
    } catch (err) {
      lastErr = err;
      console.warn(`Mercor fetch percobaan ${attempt + 1} gagal:`, err.message);
      if (attempt === 0) await sleep(2000);
    }
  }

  console.log('Mercor: fallback ke Playwright Chromium...');
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      userAgent: BROWSER_UA,
      locale: 'en-US',
    });
    const page = await context.newPage();
    await page.goto(`${BASE}/explore`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(2500);
    const html = await page.content();
    if (!html.includes('__NEXT_DATA__') && !html.includes('/jobs/list_')) {
      throw lastErr || new Error('Playwright tidak menemukan data Mercor');
    }
    return html;
  } finally {
    await browser.close();
  }
}

const html = await fetchMercorHtml();
let items = parseFromNextData(html);
if (!items || items.length === 0) {
  console.warn('Mercor: __NEXT_DATA__ tidak ditemukan, memakai fallback HTML');
  items = parseFallbackHtml(html);
}

if (items.length === 0) {
  throw new Error('Mercor: tidak ada proyek terbaca (halaman berubah atau diblokir)');
}

console.log(`Mercor: ${items.length} proyek aktif terbaca`);
console.log('Mercor contoh:', JSON.stringify(items[0]).slice(0, 400));
await savePlatform('Mercor', items);
