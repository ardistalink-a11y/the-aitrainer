// Hybrid AI Location & Language Enricher memakai Gemini Flash.
// Hanya memproses proyek open yang lokasinya ambigu/kosong atau berpotensi bentrok — hemat kuota (masuk free tier).
// GEMINI_API_KEY dibaca eksklusif dari GitHub Actions Secrets (tidak pernah tersimpan di repo/frontend).
import countries from 'i18n-iso-countries';
import { ALL_COUNTRY_CODES, classifyIndonesia, clean, db, normalizeLocation, sleep } from './common.mjs';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const MAX_ROWS_PER_RUN = Number(process.env.AI_ENRICH_MAX_ROWS || 80);
const BATCH_SIZE = 20;
const VALID_ISO2 = new Set(ALL_COUNTRY_CODES);

if (!GEMINI_API_KEY) {
  console.log('AI enrich: GEMINI_API_KEY belum diset di GitHub Secrets; langkah AI dilewati.');
  process.exit(0);
}

async function callGeminiBatch(batch) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;

  const prompt = [
    'You are a strict geographic & language classifier for remote AI training job listings.',
    'For each job below, determine the exact eligible countries (ISO 3166-1 alpha-2 uppercase codes) based on project_name, raw_location, and platform.',
    'Rules:',
    '- If the role explicitly specifies one country or region in title or location (e.g. "(Singapore)", "(Thailand)", "US only", "Bangkok / Jakarta / Hanoi / Manila"), return ONLY those exact ISO-2 codes and set is_worldwide=false.',
    '- Do NOT confuse Singapore districts (Sengkang, Tampines, Punggol, Woodlands, etc.) with Indonesia or Malaysia.',
    '- Set is_worldwide=true ONLY when the listing is genuinely open globally / worldwide with no country restriction.',
    '- If a listing only says "Remote" and the title does NOT restrict country (only mentions a skill like Python or Chemistry), set is_worldwide=false and country_codes=[] (keep unknown rather than guessing).',
    '- Also extract clean_location (concise human-readable location like "Singapore (Remote)" or "Worldwide (Remote)") and language if a specific language is required (e.g. "Indonesian", "Spanish", "Japanese", else null).',
    '- Return a JSON array with one object per input job: { "id": string, "country_codes": string[], "is_worldwide": boolean, "clean_location": string | null, "language": string | null }.',
    '',
    'Jobs JSON:',
    JSON.stringify(
      batch.map((r) => ({
        id: r.id,
        platform: r.platform,
        project_name: r.project_name,
        raw_location: r.raw_location,
        current_codes: r.country_codes,
      }))
    ),
  ].join('\n');

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
      },
    }),
    signal: AbortSignal.timeout(40000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Gemini HTTP ${res.status}: ${text.slice(0, 240)}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
  const parsed = JSON.parse(rawText);
  return Array.isArray(parsed) ? parsed : [];
}

// 1. Ambil proyek open yang belum punya country_codes (dan bukan worldwide)
const { data: missingLoc, error: err1 } = await db
  .from('projects')
  .select('id, platform, project_name, raw_location, country_codes, indonesia_status, language')
  .eq('status', 'open')
  .neq('indonesia_status', 'worldwide')
  .eq('country_codes', '{}')
  .order('last_seen', { ascending: false })
  .limit(MAX_ROWS_PER_RUN);

if (err1) throw err1;

// 2. Ambil juga proyek yang berpotensi bentrok judul vs multi-negara (mis. judul "(Singapore)" tapi punya >1 kode negara)
const { data: suspicious, error: err2 } = await db
  .from('projects')
  .select('id, platform, project_name, raw_location, country_codes, indonesia_status, language')
  .eq('status', 'open')
  .neq('indonesia_status', 'worldwide')
  .ilike('project_name', '%(%')
  .order('last_seen', { ascending: false })
  .limit(200);

if (err2) throw err2;

const suspiciousFiltered = (suspicious || []).filter((r) => {
  const codes = Array.isArray(r.country_codes) ? r.country_codes : [];
  if (codes.length <= 1 || codes.length >= 200) return false;
  return /\((?:Singapore|Thailand|Indonesia|Malaysia|Philippines|Vietnam|Japan|Korea|India|Mexico|Brazil|Spain|France|Germany|Italy|UK|US|USA|Canada|Australia|China|Taiwan|Hong Kong)\)/i.test(
    r.project_name || ''
  );
});

const dedupMap = new Map();
for (const r of [...suspiciousFiltered, ...(missingLoc || [])]) {
  if (!dedupMap.has(r.id)) dedupMap.set(r.id, r);
}
const candidates = [...dedupMap.values()].slice(0, MAX_ROWS_PER_RUN);

if (!candidates.length) {
  console.log('AI enrich: semua proyek open sudah terklasifikasi dengan bersih.');
  process.exit(0);
}

console.log(`AI enrich (${GEMINI_MODEL}): memeriksa ${candidates.length} proyek ambigu...`);

const byId = new Map(candidates.map((c) => [c.id, c]));
let updated = 0;

for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
  const batch = candidates.slice(i, i + BATCH_SIZE);
  try {
    const results = await callGeminiBatch(batch);
    for (const item of results) {
      const orig = byId.get(item?.id);
      if (!orig) continue;

      const isWorldwide = Boolean(item.is_worldwide);
      const validCodes = isWorldwide
        ? [...ALL_COUNTRY_CODES]
        : [...new Set((Array.isArray(item.country_codes) ? item.country_codes : [])
            .map((c) => String(c || '').toUpperCase().trim())
            .filter((c) => VALID_ISO2.has(c)))].sort();

      // Jangan timpa dengan kosong kalau sebelumnya juga kosong dan tidak ada info baru
      if (!isWorldwide && validCodes.length === 0 && !item.language) continue;

      let nextLoc = orig.raw_location;
      if (isWorldwide) {
        nextLoc = 'Worldwide (Remote)';
      } else if (item.clean_location && clean(item.clean_location).length >= 2) {
        nextLoc = normalizeLocation(item.clean_location, { countryCodes: validCodes });
      } else if (validCodes.length > 0 && validCodes.length <= 4) {
        const names = validCodes.map((c) => countries.getName(c, 'en')).filter(Boolean);
        if (names.length) nextLoc = names.join(' / ');
      }

      const nextStatus = isWorldwide ? 'worldwide' : classifyIndonesia(nextLoc, validCodes);
      const patch = {
        country_codes: validCodes,
        indonesia_status: nextStatus,
        raw_location: nextLoc,
        country: nextLoc,
      };
      if (item.language && !orig.language) {
        patch.language = clean(item.language);
      }

      const resUp = await db.from('projects').update(patch).eq('id', orig.id);
      if (!resUp.error) updated++;
    }
  } catch (err) {
    console.warn(`AI enrich batch ${i / BATCH_SIZE + 1} gagal:`, err.message);
  }
  if (i + BATCH_SIZE < candidates.length) await sleep(500);
}

console.log(`AI enrich selesai: ${updated} proyek diperbarui oleh ${GEMINI_MODEL}.`);
