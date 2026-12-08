import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(FRONTEND_DIR, 'dist');

const SITE_ORIGIN = 'https://sushiradar-app.web.app';
const OG_IMAGE_URL = `${SITE_ORIGIN}/og-cover.jpg`;
const REGIONS = [
  { id: 'center', nameHe: 'מרכז' },
  { id: 'north', nameHe: 'צפון' },
  { id: 'south', nameHe: 'דרום' },
  { id: 'sharon', nameHe: 'שרון' },
  { id: 'shfela', nameHe: 'שפלה' },
];

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeXml(str) {
  return escapeHtml(str);
}

function injectRouteHtml(templateHtml, routeMeta) {
  const canonicalUrl = `${SITE_ORIGIN}${routeMeta.path === '/' ? '/' : routeMeta.path}`;
  const safeTitle = escapeHtml(routeMeta.title);
  const safeDesc = escapeHtml(routeMeta.description);
  const safeUrl = escapeHtml(canonicalUrl);
  const jsonLdScript = routeMeta.jsonLd
    ? `<script type="application/ld+json" id="radar-jsonld">${JSON.stringify(routeMeta.jsonLd).replace(/</g, '\\u003c')}</script>`
    : '';

  let out = templateHtml;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${safeTitle}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta name="description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    () => `<link rel="canonical" href="${safeUrl}" />`
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta property="og:title" content="${safeTitle}" />`
  );
  out = out.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta property="og:description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta property="og:url" content="${safeUrl}" />`
  );
  out = out.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta property="og:image" content="${OG_IMAGE_URL}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta name="twitter:title" content="${safeTitle}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    () => `<meta name="twitter:description" content="${safeDesc}" />`
  );

  if (jsonLdScript) {
    out = out.replace(/<\/head>/i, () => `    ${jsonLdScript}\n  </head>`);
  }

  out = out.replace(
    /<div id="root"><\/div>/i,
    () => `<div id="root">${routeMeta.bodyHtml}</div>`
  );

  return out;
}

const SCHEMA_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function buildOpeningHoursSpec(hours) {
  const periods = hours?.periods;
  if (!Array.isArray(periods) || periods.length === 0) return undefined;
  if (
    periods.length === 1 &&
    periods[0].open?.day === 0 &&
    periods[0].open?.hour === 0 &&
    periods[0].open?.minute === 0 &&
    !periods[0].close
  ) {
    return SCHEMA_DAYS.map((dayOfWeek) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek,
      opens: '00:00',
      closes: '23:59',
    }));
  }
  const pad2 = (n) => String(n).padStart(2, '0');
  const specs = periods
    .filter((p) => p.open && p.close)
    .map((p) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: SCHEMA_DAYS[p.open.day] || 'Sunday',
      opens: `${pad2(p.open.hour % 24)}:${pad2(p.open.minute || 0)}`,
      closes: `${pad2(p.close.hour % 24)}:${pad2(p.close.minute || 0)}`,
    }));
  return specs.length > 0 ? specs : undefined;
}

function buildItemListJsonLd(name, description, pathStr, restaurants) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    description,
    url: `${SITE_ORIGIN}${pathStr}`,
    numberOfItems: restaurants.length,
    itemListOrder: 'https://schema.org/ItemListOrderAscending',
    itemListElement: restaurants.slice(0, 10).map((r, idx) => {
      const hoursSpec = buildOpeningHoursSpec(r.opening_hours);
      const meta = r.google_meta;
      return {
        '@type': 'ListItem',
        position: idx + 1,
        item: {
          '@type': 'Restaurant',
          name: r.name,
          servesCuisine: ['Sushi', 'Japanese'],
          url: `${SITE_ORIGIN}/?spot=${encodeURIComponent(String(r.id))}`,
          address: {
            '@type': 'PostalAddress',
            streetAddress: r.address && r.address !== r.city ? r.address : r.city,
            addressLocality: r.city,
            addressCountry: 'IL',
          },
          ...(typeof r.lat === 'number' && typeof r.lng === 'number'
            ? { geo: { '@type': 'GeoCoordinates', latitude: r.lat, longitude: r.lng } }
            : {}),
          ...(meta?.phone ? { telephone: meta.phone } : {}),
          ...(meta?.price_level ? { priceRange: meta.price_level } : {}),
          ...(meta?.website ? { sameAs: meta.website } : {}),
          ...(meta?.summary ? { description: meta.summary } : {}),
          ...(hoursSpec ? { openingHoursSpecification: hoursSpec } : {}),
        },
      };
    }),
  };
}

function renderSemanticBody(h1, subtitle, restaurants, cities) {
  const listItems = restaurants
    .slice(0, 10)
    .map(
      (r, idx) =>
        `<li><a href="/?spot=${encodeURIComponent(String(r.id))}">#${idx + 1} ${escapeHtml(r.name)} — ${escapeHtml(r.city)} (${Number(r.bayesian_average).toFixed(1)}%)</a></li>`
    )
    .join('');

  const regionLinks = REGIONS.map(
    (reg) => `<a href="/region/${reg.id}">סושי באזור ${escapeHtml(reg.nameHe)}</a>`
  ).join(' | ');

  const cityLinks = cities
    .slice(0, 15)
    .map((c) => `<a href="/city/${encodeURIComponent(c.slug)}">סושי ב${escapeHtml(c.city)}</a>`)
    .join(' | ');

  return (
    `<main dir="rtl" style="max-width:800px;margin:0 auto;padding:1.5rem;font-family:Heebo,sans-serif;color:#fff7ed;background:#07090e">` +
    `<h1>${escapeHtml(h1)}</h1>` +
    `<p>${escapeHtml(subtitle)}</p>` +
    (listItems ? `<ol>${listItems}</ol>` : '') +
    `<nav aria-label="אזורים וערים"><p>${regionLinks} | <a href="/near-me">סושי קרוב אלי</a> | <a href="/play">אתגר חיתוך הרול</a></p><p>${cityLinks}</p></nav>` +
    `</main>`
  );
}

function writeRouteFile(routePath, html) {
  if (routePath === '/') {
    fs.writeFileSync(path.join(DIST_DIR, 'index.html'), html, 'utf-8');
    return;
  }
  const cleanRel = routePath.replace(/^\/+/, '');
  const targetDir = path.join(DIST_DIR, cleanRel);
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf-8');
}

function main() {
  const templateHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf-8');
  const restaurants = JSON.parse(
    fs.readFileSync(path.join(FRONTEND_DIR, 'src/data/restaurants_data.json'), 'utf-8')
  ).sort((a, b) => b.bayesian_average - a.bayesian_average);
  const citySlugs = JSON.parse(
    fs.readFileSync(path.join(FRONTEND_DIR, 'src/data/city_slugs.json'), 'utf-8')
  );

  // Build indexed cities list (3+ venues)
  const byCity = new Map();
  for (const r of restaurants) {
    if (!r.city) continue;
    const arr = byCity.get(r.city) || [];
    arr.push(r);
    byCity.set(r.city, arr);
  }
  const indexedCities = [];
  for (const [city, list] of byCity.entries()) {
    if (list.length < 3) continue;
    const slug = citySlugs[city] || encodeURIComponent(city.trim().replace(/\s+/g, '-'));
    indexedCities.push({ city, slug, restaurants: list, count: list.length });
  }
  indexedCities.sort((a, b) => b.count - a.count || b.restaurants[0].bayesian_average - a.restaurants[0].bayesian_average);

  const routes = [];

  // 1. Home (/)
  routes.push({
    path: '/',
    priority: '1.0',
    changefreq: 'daily',
    title: 'SushiRadar — מכ"ם הסושי של ישראל | הדירוג החי',
    description:
      'איפה אוכלים היום סושי באמת טוב? היכנסו למכ"ם החי של ישראל — דירוג יומי ואובייקטיבי של הסושיות המובילות לפי ביקורות אמת, אזור וקרבה אליכם.',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'SushiRadar — מכ"ם הסושי של ישראל',
        alternateName: 'סושי רדאר',
        url: `${SITE_ORIGIN}/`,
        inLanguage: 'he',
      },
      buildItemListJsonLd('10 הסושיות המובילות בישראל', 'הדירוג הארצי היומי של SushiRadar', '/', restaurants),
    ],
    bodyHtml: renderSemanticBody(
      'SushiRadar — הסושי מאסטר של ישראל',
      'דירוג יומי ואובייקטיבי של הסושיות המובילות בישראל לפי ביקורות אמת, אזור ומיקום GPS.',
      restaurants,
      indexedCities
    ),
  });

  // 2. Near Me (/near-me)
  routes.push({
    path: '/near-me',
    priority: '0.9',
    changefreq: 'daily',
    title: 'סושי קרוב אלי | 10 הסושיות הטובות סביבך — SushiRadar',
    description: 'מצאו את 10 הסושיות המומלצות ביותר קרוב אליכם לפי מיקום GPS או בחירת עיר, עם ניווט ישיר ל-Waze ו-Google Maps.',
    jsonLd: null,
    bodyHtml: renderSemanticBody(
      '10 הסושיות הטובות ביותר קרוב אליך',
      'איתור מהיר של הסושיות המובילות בישראל לפי מיקום GPS או בחירת עיר.',
      restaurants,
      indexedCities
    ),
  });

  // 3. Play (/play)
  routes.push({
    path: '/play',
    priority: '0.8',
    changefreq: 'weekly',
    title: 'אתגר חיתוך הרול — משחק סושי מאסטר | SushiRadar',
    description: 'קחו את הסכין וחתכו רול פוטומאקי ל-8 חתיכות שוות בסימטריה לפי העין בלבד — שחקו ושתפו תוצאה!',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'אתגר חיתוך הרול — SushiRadar',
      url: `${SITE_ORIGIN}/play`,
      applicationCategory: 'GameApplication',
      operatingSystem: 'Any',
      inLanguage: 'he',
    },
    bodyHtml: renderSemanticBody(
      'אתגר חיתוך הרול — SushiRadar',
      'משחק חיתוך רול פוטומאקי ל-8 חתיכות שוות בסימטריה לפי העין בלבד.',
      [],
      indexedCities
    ),
  });

  // 4. 5 Regions
  for (const reg of REGIONS) {
    const regList = restaurants.filter((r) => r.region === reg.id);
    const p = `/region/${reg.id}`;
    routes.push({
      path: p,
      priority: '0.85',
      changefreq: 'daily',
      title: `הסושיות המומלצות באזור ${reg.nameHe} | SushiRadar`,
      description: `טבלת דירוג הסושיות המובילות באזור ${reg.nameHe} — עדכון יומי חי לפי גוגל, וולט, תן ביס וניתוח ביקורות.`,
      jsonLd: buildItemListJsonLd(
        `הסושיות המומלצות באזור ${reg.nameHe}`,
        `דירוג הסושיות באזור ${reg.nameHe} לפי SushiRadar`,
        p,
        regList
      ),
      bodyHtml: renderSemanticBody(
        `הסושיות המובילות באזור ${reg.nameHe}`,
        `הסושי מאסטר של אזור ${reg.nameHe} וטבלת המובילות היומית.`,
        regList,
        indexedCities
      ),
    });
  }

  // 5. All Indexed Cities (3+ venues)
  for (const c of indexedCities) {
    const p = `/city/${c.slug}`;
    routes.push({
      path: p,
      priority: '0.8',
      changefreq: 'daily',
      title: `הסושיות המומלצות ב${c.city} | דירוג חי — SushiRadar`,
      description: `איפה אוכלים סושי מצוין ב${c.city}? גלו את דירוג הסושיות המובילות ב${c.city} — עדכון יומי חי לפי ביקורות אמת וניווט מהיר ב-Waze.`,
      jsonLd: buildItemListJsonLd(
        `הסושיות המומלצות ב${c.city}`,
        `טבלת הדירוג היומית של סושיות ב${c.city} לפי SushiRadar`,
        p,
        c.restaurants
      ),
      bodyHtml: renderSemanticBody(
        `הסושיות המומלצות ב${c.city}`,
        `דירוג הסושיות המובילות בעיר ${c.city} לפי ציון המכ"ם היומי של SushiRadar.`,
        c.restaurants,
        indexedCities
      ),
    });
  }

  for (const r of routes) {
    const rendered = injectRouteHtml(templateHtml, r);
    writeRouteFile(r.path, rendered);
  }

  const today = new Date().toISOString().slice(0, 10);
  const sitemapEntries = routes
    .map(
      (r) =>
        `  <url>\n` +
        `    <loc>${escapeXml(`${SITE_ORIGIN}${r.path === '/' ? '/' : r.path}`)}</loc>\n` +
        `    <lastmod>${today}</lastmod>\n` +
        `    <changefreq>${r.changefreq}</changefreq>\n` +
        `    <priority>${r.priority}</priority>\n` +
        `  </url>`
    )
    .join('\n');

  const sitemapXml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${sitemapEntries}\n` +
    `</urlset>\n`;

  fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf-8');
  console.log(
    `[postbuild-seo] Pre-rendered ${routes.length} routes (${indexedCities.length} city pages) & generated sitemap.xml`
  );
}

main();
