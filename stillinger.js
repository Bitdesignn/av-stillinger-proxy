// Vercel serverless function — henter ledige stillinger fra NAV og cacher i 12 timer

let cache = null;
let cacheTime = 0;
const CACHE_DURATION = 12 * 60 * 60 * 1000; // 12 timer i millisekunder

export default async function handler(req, res) {
  // Tillat kall fra alle domener (CORS)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET');
  res.setHeader('Content-Type', 'application/json');

  // Returner cache hvis den er fersk
  if (cache && Date.now() - cacheTime < CACHE_DURATION) {
    return res.status(200).json({ source: 'cache', ...cache });
  }

  try {
    const params = new URLSearchParams({
      county: 'MØRE_OG_ROMSDAL',
      municipal: 'MØRE_OG_ROMSDAL.HUSTADVIKA',
      size: 100,
      sort: 'published',
      order: 'desc',
    });

    const navRes = await fetch(
      `https://arbeidsplassen.nav.no/stillinger-backend/api/v2/ads?${params}`,
      { headers: { Accept: 'application/json' } }
    );

    if (!navRes.ok) {
      throw new Error(`NAV API svarte med status ${navRes.status}`);
    }

    const data = await navRes.json();

    const jobs = (data.content || []).map((j) => ({
      uuid: j.uuid,
      title: j.title || j.jobTitle || '',
      employer: j.employer?.name || j.businessName || '',
      location: (j.locationList || []).map((l) => l.city).filter(Boolean)[0] || '',
      extent: j.extent || '',
      applicationDue: j.applicationDue || '',
      categories: (j.categoryList || []).map((c) => c.name).filter(Boolean),
      url: `https://arbeidsplassen.nav.no/stillinger/stilling/${j.uuid}`,
    }));

    cache = { jobs, total: jobs.length, updated: new Date().toISOString() };
    cacheTime = Date.now();

    return res.status(200).json({ source: 'live', ...cache });
  } catch (err) {
    // Returner gammel cache ved feil, om tilgjengelig
    if (cache) {
      return res.status(200).json({ source: 'stale-cache', ...cache });
    }
    return res.status(500).json({ error: err.message });
  }
}
