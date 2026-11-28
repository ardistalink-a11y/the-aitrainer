import countries from 'i18n-iso-countries';
import { CountryStateCity } from '@tansuasici/country-state-city';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SECRET_KEY belum diisi');

export const db = createClient(url, key);

const COUNTRY_NAMES = Object.entries(countries.getNames('en'));
export const ALL_COUNTRY_CODES = COUNTRY_NAMES.map(([code]) => code).sort();
const EUROPE_COUNTRY_CODES = 'AD AL AT BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM UA VA'.split(' ');
const LATAM_COUNTRY_CODES = 'AR BO BR CL CO CR CU DO EC GT HN MX NI PA PE PR PY SV UY VE'.split(' ');
const NORTH_AMERICA_COUNTRY_CODES = ['US', 'CA', 'MX'];
const AFRICA_COUNTRY_CODES = 'DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW'.split(' ');
const SOUTHEAST_ASIA_COUNTRY_CODES = 'BN ID KH LA MM MY PH SG TH TL VN'.split(' ');
const APAC_COUNTRY_CODES = 'AU BD BN CN HK ID IN JP KH KR LA LK MM MY NZ PH PK SG TH TW VN'.split(' ');

const COUNTRY_ALIASES = [
  [/\bUSA\b/i, 'US'],
  [/\bUS\b/, 'US'],
  [/U\.S\.A?\.?/i, 'US'],
  [/\bUnited States(?:\s+of\s+America)?\b/i, 'US'],
  [/\bUK\b/i, 'GB'],
  [/\bU\.K\./i, 'GB'],
  [/\bUnited Kingdom\b/i, 'GB'],
  [/\bGreat Britain\b/i, 'GB'],
  [/\bEngland\b/i, 'GB'],
  [/\bScotland\b/i, 'GB'],
  [/\bWales\b/i, 'GB'],
  [/\bUAE\b/i, 'AE'],
  [/\bUnited Arab Emirates\b/i, 'AE'],
  [/\bChina\b|\bPRC\b/i, 'CN'],
  [/\bBrasil\b/i, 'BR'],
  [/\bSouth Korea\b/i, 'KR'],
  [/\bRepublic of Korea\b/i, 'KR'],
  [/\bKorea\b/i, 'KR'],
  [/\bCzech Republic\b/i, 'CZ'],
  [/\bCzechia\b/i, 'CZ'],
  [/\bVietnam\b/i, 'VN'],
  [/\bViet Nam\b/i, 'VN'],
  [/\bRussia\b/i, 'RU'],
  [/\bTaiwan\b/i, 'TW'],
  [/\bHong Kong\b/i, 'HK'],
  [/\bT[uü]rkiye\b/i, 'TR'],
  [/\bTurkey\b/i, 'TR'],
  [/\bHolland\b/i, 'NL'],
  [/\bDeutschland\b/i, 'DE'],
  [/\bEspa[nñ]a\b/i, 'ES'],
  [/\bItalia\b/i, 'IT'],
  [/\bM[eé]xico\b/i, 'MX'],
  [/\bPolska\b/i, 'PL'],
  [/\bSchweiz\b/i, 'CH'],
  [/\bSuisse\b/i, 'CH'],
  [/\bÖsterreich\b/i, 'AT'],
];

const CITY_COUNTRY_OVERRIDES = new Map();
for (const [code, names] of Object.entries({
  DE: 'Aalen|Augsburg|Baden-Baden|Bamberg|Bayreuth|Berlin|Erfurt|Frankfurt|Freiburg|Freiburg im Breisgau|Hamburg|Heidelberg|Kaiserslautern|Karlsruhe|Kassel|Koblenz|Landshut|Mainz|Marburg|Munich|München|Passau|Regensburg|Reutlingen|Stuttgart|Trier|Würzburg|Wiesbaden|Pforzheim|Villingen-Schwenningen|Weiden in der Oberpfalz|Albstadt|Heilbronn|Idar-Oberstein|Bad Kreuznach|Lichtenfels|Suhl|Ulm|Ehingen|Münster|Gera|Nuremberg|Bad Mergentheim|Leipzig|Schwäbisch Gmünd|Schwäbisch Hall|Steinau an der Straße|Rosenheim|Cologne|Ingolstadt|Siegen|Neubrandenburg|Aachen|Bad Hersfeld|Oldenburg|Mannheim|Kindsbach|Dresden|Hannover|Essen|Halle (Saale)|Dortmund|Rostock|Chemnitz|Bremen|Bochum|Bonn|Ansbach',
  US: 'Atlanta|Austin|Boston|Chicago|Cincinnati|Columbus|Dallas|Houston|Indianapolis|Las Vegas|Los Angeles|Louisville|Miami|Nashville|New Orleans|New York|Orlando|Philadelphia|Phoenix|Palo Alto|San Diego|San Francisco|Seattle|Tampa|Washington|Mountain View|Sunnyvale|Redmond|Burlingame|Kirkland|Kirkland Washington|California|Texas|Florida|Hawaii',
  FR: 'Paris|Valence|Toulouse|Lyon|Bordeaux|Dijon|Mont-de-Marsan|Montmorillon|Brive-la-Gaillarde|Nantes|Angouleme|Rodez|Clermont-Ferrand|Rignac|Bayonne|Ales|Alençon|Annecy|Chalon-sur-Saône|Albi|Cesson-Sevigne|Charleville-Mézières|Brest|Bourges|Agen|Albaret-Sainte-Marie|Caen|Cahors|Biscarrosse',
  BE: 'Brussels|Leuven|Bruges|Antwerp|Ghent',
  GB: 'London|Bristol|Birmingham|Cambridge|Manchester|Edinburgh|Leeds|Glasgow',
  NL: 'Amsterdam|Rotterdam|The Hague|Hague|Amersfoort|Eindhoven|Eindhover|Almere|Utrecht',
  CH: 'Bern|Geneva|Zurich|Zürich|St. Gallen|St Gallen|Furttal|Lausanne|Basel|Chur',
  PL: 'Krakow|Kraków|Warsaw|Gdańsk|Wrocław|Poznań',
  IT: 'Milan|Rome|Turin|Bologna|Ravenna|Naples|Prato|Foligno|Brescia|Verona|Grosseto|Cuneo|Crotone|Avezzano|Campobasso|Albenga|Alba',
  IE: 'Dublin|Cork|Galway',
  AT: 'Vienna|Graz|Salzburg',
  PT: 'Lisbon|Porto|Coimbra|Aveiro',
  CZ: 'Prague|Brno',
  SE: 'Stockholm|Gothenburg|Malmö',
  EE: 'Tallinn',
  UA: 'Lviv|Kyiv',
  FI: 'Helsinki',
  NO: 'Oslo|Lørenskog|Bergen',
  IN: 'Hyderabad|New Delhi|Delhi|Mumbai|Bangalore|Bengaluru|Chennai|Kolkata|Pune|Odisha|Assam|Noida|Gurgaon|Gurugram|Andhra Pradesh|Andra Pradesh|Telangana|Karnataka|Maharashtra|Tamil Nadu|Uttar Pradesh|West Bengal|Gujarat|Kerala|Rajasthan',
  TH: 'Bangkok|Chiang Mai|Chonburi',
  MY: 'Kuala Lumpur|Butterworth|Penang',
  BR: 'Sao Paulo|São Paulo|San Paulo|Salvador|Fortaleza|Belo Horizonte|Manaus|Curitiba|Belém|Porto Alegre|Goiânia|Campinas|Guarulhos|São Luís|Maceió|Natal|João Pessoa|Recife|Rio de Janeiro',
  RO: 'Bucharest|Craiova|Cluj-Napoca|Brașov',
  HU: 'Budapest',
  BG: 'Sofia|Varna',
  LV: 'Riga',
  CA: 'Toronto|Ottawa|Montreal|Vancouver|Calgary|Edmonton',
  AU: 'Sydney|Melbourne|Brisbane|Perth|Adelaide',
  ID: 'Jakarta|Bandung|Surabaya|Yogyakarta|Bali|Medan|Semarang',
  ES: 'Madrid|Barcelona|Pamplona|Bilbao|Zaragoza|Vigo|Murcia|Lugo|Santiago de Compostela|Seville|Vitoria-Gasteiz|Santander|Jerez de la Frontera|Valencia|Tarragona|Cordoba|Antequera|Castuera|Cabanillas del Campo|Astorga|Alovera|Ciudad Rodrigo',
  JP: 'Tokyo|Kawasaki|Funabashi|Saitama|Osaka|Yokohama',
  VN: 'Hanoi|Da Nang|Ho Chi Minh City',
  SA: 'Riyadh|Jeddah',
  PH: 'Manila|Davao City|Cebu City|Mandaue|Dasmariñas|Angeles|Calamba|Caloocan|Cebu',
  RS: 'Belgrade',
  SK: 'Bratislava|Trnava',
  SI: 'Ljubljana',
  TW: 'Taipei',
  SG: 'Singapore|Ang Mo Kio|Orchard Road|Punggol|Sengkang|Serangoon|Woodlands|Bukit Timah|Choa Chu Kang|Hougang|Tampines|Pasir Ris|Sembawang|Toa Payoh|Yishun|Jurong|Bedok|Clementi|Bishan|Bukit Batok|Queenstown|Novena|Marina Bay',
  NZ: 'Wellington|Auckland',
  ZA: 'Cape Town|Johannesburg',
  LT: 'Vilnius',
  AE: 'Dubai|Abu Dhabi',
  DK: 'Copenhagen',
  GR: 'Thessaloniki|Athens',
  CY: 'Nicosia',
  TR: 'Istanbul|Ankara',
  QA: 'Doha',
  MD: 'Chișinău|Bălți',
  HR: 'Zagreb',
})) {
  for (const name of names.split('|')) CITY_COUNTRY_OVERRIDES.set(normalizeKey(name), code);
}

const CITY_COUNTRIES = new Map();
for (const country of CountryStateCity.getAllCountries()) {
  const code = country.iso2;
  if (!code) continue;
  for (const city of CountryStateCity.getCitiesByCountryId(country.id) || []) {
    const key = normalizeKey(city.name);
    if (!key) continue;
    const matches = CITY_COUNTRIES.get(key) || new Set();
    matches.add(code);
    CITY_COUNTRIES.set(key, matches);
  }
}

const US_STATES = new Set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' '));
const CA_PROVINCES = new Set('AB BC MB NB NL NS NT NU ON PE QC SK YT'.split(' '));
const WORLDWIDE_RE = /\b(?:world\s*wide|global|anywhere|all\s+countries|any\s+country)\b/i;

function normalizeKey(value) {
  return String(value || '').toLocaleLowerCase('en').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const normalizeCountryText = (value) =>
  String(value || '').toLocaleLowerCase('en').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function cityCountryCode(value) {
  const key = normalizeKey(value);
  const override = CITY_COUNTRY_OVERRIDES.get(key);
  if (override) return override;
  const matches = CITY_COUNTRIES.get(key);
  return matches?.size === 1 ? [...matches][0] : null;
}

function cityCountryCodes(raw, { overridesOnly = false } = {}) {
  const found = new Set();
  for (const part of String(raw || '').split(/[\/;|]+/)) {
    const cleanedPart = part.replace(/\((?:remote|hybrid|on-?site)\)/gi, '').trim();
    const pieces = cleanedPart.split(',').map((piece) => piece.trim()).filter(Boolean);
    const suffix = (pieces.at(-1) || '').toUpperCase().replace(/[.]/g, '');
    const usSuffix = pieces.length > 1 && US_STATES.has(suffix);
    const caSuffix = pieces.length > 1 && CA_PROVINCES.has(suffix);
    if (usSuffix) {
      found.add('US');
      continue;
    }
    if (caSuffix) {
      found.add('CA');
      continue;
    }
    for (const candidate of new Set([cleanedPart, pieces[0]].filter(Boolean))) {
      const key = normalizeKey(candidate);
      const code = overridesOnly ? CITY_COUNTRY_OVERRIDES.get(key) : cityCountryCode(candidate);
      if (code) found.add(code);
    }
  }
  return [...found];
}

export function extractCountryCodes(raw, { allowWorldwide = true } = {}) {
  const text = String(raw || '');
  if (!text.trim()) return [];
  const normalized = ' ' + normalizeCountryText(text) + ' ';
  if (allowWorldwide && WORLDWIDE_RE.test(text)) {
    return [...ALL_COUNTRY_CODES];
  }
  const explicit = new Set();
  if (/\bEurope\b/i.test(text)) {
    for (const code of EUROPE_COUNTRY_CODES) explicit.add(code);
  }
  if (/\b(?:Latin America|LATAM)\b/i.test(text)) {
    for (const code of LATAM_COUNTRY_CODES) explicit.add(code);
  }
  if (/\b(?:North(?:ern)? America)\b/i.test(text)) {
    for (const code of NORTH_AMERICA_COUNTRY_CODES) explicit.add(code);
  }
  if (/\bAfrica\b/i.test(text)) {
    for (const code of AFRICA_COUNTRY_CODES) explicit.add(code);
  }
  if (/\bSoutheast Asia\b/i.test(text)) {
    for (const code of SOUTHEAST_ASIA_COUNTRY_CODES) explicit.add(code);
  }
  if (/\bAPAC\b|\bAsia[\s-]Pacific\b/i.test(text)) {
    for (const code of APAC_COUNTRY_CODES) explicit.add(code);
  }
  for (const [pattern, code] of COUNTRY_ALIASES) {
    if (pattern.test(text)) explicit.add(code);
  }
  for (const [code, name] of COUNTRY_NAMES) {
    const normName = normalizeCountryText(name);
    if (normName && normalized.includes(' ' + normName + ' ')) explicit.add(code);
  }

  // Jika teks sudah menyebut nama negara eksplisit (mis. "Singapore / Ang Mo Kio / Sengkang"),
  // hanya pakai override kota yang terverifikasi agar nama distrik lokal tidak bentrok dengan negara lain.
  const cityCodes = cityCountryCodes(text, { overridesOnly: explicit.size > 0 });
  const found = new Set([...explicit, ...cityCodes]);
  return [...found].sort();
}

export const UA = 'Mozilla/5.0 (compatible; TheAITrainerBot/1.0; +https://theaitrainer.vercel.app)';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

export function decodeHtmlEntities(value) {
  return String(value || '')
    .replace(/\\u003c/gi, '<')
    .replace(/\\u003e/gi, '>')
    .replace(/\\u0026/gi, '&')
    .replace(/\\u0027/gi, "'")
    .replace(/\\u0022/gi, '"')
    .replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_, code) => {
      const point = code[0].toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : parseInt(code, 10);
      return Number.isFinite(point) ? String.fromCodePoint(point) : _;
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

export function normalizeTitle(value) {
  return clean(decodeHtmlEntities(value))
    .replace(/\s*\|\s*Apply on Job.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeLocation(raw, { maxParts = 6, countryCodes = null } = {}) {
  const text = clean(decodeHtmlEntities(raw));
  const isAllCountries =
    (Array.isArray(countryCodes) && countryCodes.length >= 200) ||
    WORLDWIDE_RE.test(text) ||
    /Andorra.*United Arab Emirates.*Afghanistan/i.test(text);
  if (isAllCountries) {
    return /\bremote\b/i.test(text) ? 'Worldwide (Remote)' : 'Worldwide';
  }
  if (!text) return null;
  const seen = new Set();
  const parts = [];
  for (const piece of text.split(/\s*\/\s*|\s*;\s*|\s*\|\s*|\s*•\s*|\s*[\r\n]+\s*/)) {
    const trimmed = clean(piece.replace(/,+$/, ''));
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(trimmed);
  }
  if (!parts.length) return null;
  if (parts.length <= maxParts) return parts.join(' / ');
  return `${parts.slice(0, maxParts).join(' / ')} +${parts.length - maxParts} more`;
}

export function formatPayRange({ min, max, currency = 'USD', unit = 'hr' } = {}) {
  const numMin = min != null && min !== '' ? Number(min) : null;
  const numMax = max != null && max !== '' ? Number(max) : null;
  const validMin = Number.isFinite(numMin) && numMin > 0.1 ? numMin : null;
  const validMax = Number.isFinite(numMax) && numMax > 0.1 ? numMax : null;
  if (validMin == null && validMax == null) return null;

  const fmtNum = (n) => Number.isInteger(n) ? n.toLocaleString('en-US') : n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const cur = String(currency || 'USD').toUpperCase();
  const prefix = cur === 'USD' ? '$' : cur === 'EUR' ? '€' : cur === 'GBP' ? '£' : `${cur} `;

  let range;
  if (validMin != null && validMax != null && validMin !== validMax) {
    const lo = Math.min(validMin, validMax);
    const hi = Math.max(validMin, validMax);
    range = `${prefix}${fmtNum(lo)}–${prefix}${fmtNum(hi)}`;
  } else {
    range = `${prefix}${fmtNum(validMin ?? validMax)}`;
  }

  const rawUnit = String(unit || '').toLowerCase()
    .replace(/^per[-_\s]*/, '')
    .replace(/[-_\s]*(salary|wage)$/, '')
    .trim();
  const unitMap = {
    hour: 'hr',
    hourly: 'hr',
    hr: 'hr',
    month: 'mo',
    monthly: 'mo',
    year: 'yr',
    yearly: 'yr',
    annual: 'yr',
    annually: 'yr',
    day: 'day',
    daily: 'day',
    week: 'wk',
    weekly: 'wk',
    task: 'task',
    project: 'project',
    'one-time': 'one-time',
  };
  const normUnit = unitMap[rawUnit] || rawUnit;
  return normUnit ? `${range} / ${normUnit}` : range;
}

export function normalizePay(raw) {
  const text = clean(decodeHtmlEntities(raw));
  if (!text) return null;
  // Filter out bogus placeholder rates like "USD 0.01 - 0.01 / one-time"
  if (/^\s*(?:USD|\$)?\s*0\.0[01]\s*(?:[-–]\s*(?:USD|\$)?\s*0\.0[01])?/i.test(text)) return null;
  return text
    .replace(/\bUSD\s*\$/gi, '$')
    .replace(/\s*-to-\s*/gi, '–')
    .replace(/\s+to\s+/gi, '–')
    .replace(/\s*[-–]\s*/g, '–')
    .replace(/\s*(?:per|\/)\s*(?:hour|hr)\b/gi, ' / hr')
    .replace(/\s*(?:per|\/)\s*month\b/gi, ' / mo')
    .replace(/\s*(?:per|\/)\s*year\b/gi, ' / yr')
    .replace(/\s*(?:per|\/)\s*task\b/gi, ' / task')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function getHtml(pageUrl) {
  const res = await fetch(pageUrl, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status + ' untuk ' + pageUrl);
  return res.text();
}

export function textParts(node, out = []) {
  if (!node) return out;
  if (node.type === 'text') {
    const t = clean(node.data);
    if (t) out.push(t);
  } else if (node.type !== 'script' && node.type !== 'style' && node.children) {
    for (const c of node.children) textParts(c, out);
  }
  return out;
}

export function classifyIndonesia(raw, countryCodes = null) {
  const codes = Array.isArray(countryCodes) ? countryCodes : [];
  const t = clean(raw).toLowerCase();

  if (WORLDWIDE_RE.test(t) || codes.length >= 200) return 'worldwide';
  if (/\bindonesia\b/.test(t) || codes.includes('ID')) return 'indonesia';
  if (!t && codes.length === 0) return 'unknown';
  if (/\+\s*\d+\s*more/.test(t) && codes.length === 0) return 'unknown';
  if (codes.length === 0 && (t === 'remote' || t.split(/[\/;|]/).every((s) => !s.trim() || s.trim() === 'remote'))) {
    return 'unknown';
  }
  return 'excluded';
}

export async function savePlatform(platform, items, { closeMissing = true } = {}) {
  if (items.length === 0) {
    throw new Error(platform + ': 0 proyek terbaca, data lama tidak diubah');
  }
  const runStart = new Date().toISOString();
  const unique = new Map(items.map((i) => [i.source_url, i]));
  const rows = [...unique.values()].map((i) => {
    const rawInput = i.raw_location ?? i.country ?? null;
    const countryCodes = [...new Set(
      (i.country_codes && i.country_codes.length ? i.country_codes : extractCountryCodes(rawInput))
        .map((c) => String(c || '').toUpperCase())
        .filter((c) => /^[A-Z]{2}$/.test(c))
    )].sort();
    const normalizedLoc = normalizeLocation(rawInput, { countryCodes });
    return {
      ...i,
      project_name: normalizeTitle(i.project_name),
      task_type: i.task_type ? clean(decodeHtmlEntities(i.task_type)) : null,
      country: normalizedLoc,
      raw_location: normalizedLoc,
      pay: normalizePay(i.pay),
      country_codes: countryCodes,
      indonesia_status: i.indonesia_status ?? classifyIndonesia(rawInput, countryCodes),
      platform,
      status: 'open',
      last_seen: runStart,
    };
  }).filter((r) => r.project_name && r.source_url);

  for (let i = 0; i < rows.length; i += 200) {
    const up = await db
      .from('projects')
      .upsert(rows.slice(i, i + 200), { onConflict: 'source_url' });
    if (up.error) throw up.error;
  }

  if (closeMissing) {
    const closed = await db
      .from('projects')
      .update({ status: 'closed' })
      .eq('platform', platform)
      .eq('status', 'open')
      .lt('last_seen', runStart)
      .select('id');
    if (closed.error) throw closed.error;

    console.log(platform + ': ' + rows.length + ' proyek disimpan, ' + closed.data.length + ' ditandai closed');
  } else {
    console.log(platform + ': ' + rows.length + ' proyek disimpan sebagian; listing lain tetap dipertahankan');
  }
}
