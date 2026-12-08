import { useEffect } from 'react';
import type { Restaurant } from '../services/firebase';
import { buildOpeningHoursSchema } from './openingHours';

export const SITE_ORIGIN = 'https://sushiradar-app.web.app';
export const OG_IMAGE_URL = `${SITE_ORIGIN}/og-cover.jpg`;
export const SITE_NAME = 'SushiRadar';

export interface PageSeoConfig {
  title: string;
  description: string;
  path: string;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

function setMetaAttr(selector: string, attr: string, value: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(selector) as HTMLMetaElement | HTMLLinkElement | null;
  if (!el) {
    if (selector.startsWith('link')) {
      el = document.createElement('link');
      const relMatch = selector.match(/rel="([^"]+)"/);
      if (relMatch) el.setAttribute('rel', relMatch[1]);
    } else {
      el = document.createElement('meta');
      const propMatch = selector.match(/property="([^"]+)"/);
      const nameMatch = selector.match(/name="([^"]+)"/);
      if (propMatch) el.setAttribute('property', propMatch[1]);
      else if (nameMatch) el.setAttribute('name', nameMatch[1]);
    }
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

export function usePageSeo({ title, description, path, jsonLd }: PageSeoConfig): void {
  const serializedJsonLd = jsonLd ? JSON.stringify(jsonLd) : '';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const canonicalUrl = `${SITE_ORIGIN}${normalizedPath === '/' ? '/' : normalizedPath}`;

    document.title = title;
    setMetaAttr('meta[name="description"]', 'content', description);
    setMetaAttr('link[rel="canonical"]', 'href', canonicalUrl);

    setMetaAttr('meta[property="og:title"]', 'content', title);
    setMetaAttr('meta[property="og:description"]', 'content', description);
    setMetaAttr('meta[property="og:url"]', 'content', canonicalUrl);
    setMetaAttr('meta[property="og:image"]', 'content', OG_IMAGE_URL);

    setMetaAttr('meta[name="twitter:title"]', 'content', title);
    setMetaAttr('meta[name="twitter:description"]', 'content', description);
    setMetaAttr('meta[name="twitter:image"]', 'content', OG_IMAGE_URL);

    let ldScript = document.getElementById('radar-jsonld') as HTMLScriptElement | null;
    if (serializedJsonLd) {
      if (!ldScript) {
        ldScript = document.createElement('script');
        ldScript.id = 'radar-jsonld';
        ldScript.type = 'application/ld+json';
        document.head.appendChild(ldScript);
      }
      ldScript.textContent = serializedJsonLd;
    } else if (ldScript) {
      ldScript.remove();
    }
  }, [title, description, path, serializedJsonLd]);
}

export function buildWebsiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'SushiRadar — מכ"ם הסושי של ישראל',
    alternateName: 'סושי רדאר',
    url: `${SITE_ORIGIN}/`,
    inLanguage: 'he',
    description:
      'מכ"ם הסושי החי של ישראל — דירוג יומי ואובייקטיבי של סושיות ומסעדות יפניות בישראל לפי מיקום, אזור ועיר.',
  };
}

export function buildRestaurantListJsonLd(params: {
  name: string;
  description: string;
  path: string;
  restaurants: Restaurant[];
}) {
  const { name, description, path, restaurants } = params;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    description,
    url: `${SITE_ORIGIN}${normalizedPath}`,
    numberOfItems: restaurants.length,
    itemListOrder: 'https://schema.org/ItemListOrderAscending',
    itemListElement: restaurants.slice(0, 10).map((r, idx) => {
      const hoursSpec = buildOpeningHoursSchema(r.opening_hours);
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
            ? {
                geo: {
                  '@type': 'GeoCoordinates',
                  latitude: r.lat,
                  longitude: r.lng,
                },
              }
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

export function buildFaqJsonLd(items: { question: string; answer: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}

export function buildGameJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'אתגר חיתוך הרול — SushiRadar',
    url: `${SITE_ORIGIN}/play`,
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any',
    inLanguage: 'he',
    description:
      'משחק אינטראקטיבי לחיתוך רול פוטומאקי ל-8 חתיכות שוות בסימטריה ודיוק לפי העין.',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'ILS',
    },
  };
}
