import { classifyIndonesia, db, extractCountryCodes } from './common.mjs';

const PAGE_SIZE = 1000;
const rows = [];

for (let offset = 0; ; offset += PAGE_SIZE) {
  const result = await db
    .from('projects')
    .select('id, raw_location, country, country_codes, indonesia_status')
    .eq('status', 'open')
    .order('id', { ascending: true })
    .range(offset, offset + PAGE_SIZE - 1);
  if (result.error) throw result.error;
  rows.push(...result.data);
  if (result.data.length < PAGE_SIZE) break;
}

const groups = new Map();
let unresolved = 0;

for (const row of rows) {
  const raw = row.raw_location ?? row.country;
  const existingCodes = Array.isArray(row.country_codes) ? row.country_codes : [];
  const extracted = extractCountryCodes(raw);
  const mergedCodes = [...new Set([...existingCodes, ...extracted])].sort();
  const nextStatus = classifyIndonesia(raw, mergedCodes);

  if (!mergedCodes.length) unresolved++;

  const codesChanged =
    mergedCodes.length !== existingCodes.length ||
    mergedCodes.some((c, i) => c !== existingCodes[i]);
  const statusChanged = nextStatus !== row.indonesia_status;

  if (!codesChanged && !statusChanged) continue;

  const key = JSON.stringify({ country_codes: mergedCodes, indonesia_status: nextStatus });
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(row.id);
}

let updated = 0;
for (const [key, ids] of groups) {
  const payload = JSON.parse(key);
  for (let offset = 0; offset < ids.length; offset += 200) {
    const batch = ids.slice(offset, offset + 200);
    const result = await db
      .from('projects')
      .update(payload)
      .in('id', batch);
    if (result.error) throw result.error;
    updated += batch.length;
  }
}

console.log(`Country & Indonesia backfill: ${updated} open rows updated, ${unresolved} open rows still have no country-specific location`);
