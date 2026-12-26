import type { BannerItem } from '../components/AdBanner';

export const SUSHI_AD_WHATSAPP_URL = `https://wa.me/972523445081?text=${encodeURIComponent(
  'שלום! הגעתי מ-SushiRadar ואני מעוניין לשמוע על אפשרויות הפרסום באתר 🍣'
)}`;

export const SUSHI_HOUSE_PT_BANNER: BannerItem = {
  imageUrl: '/banners/sushi-house-pt.jpg',
  altText: 'סושי האוס כשר פתח תקווה - המכבים 3, פתח תקווה',
  linkUrl:
    'https://www.google.com/maps/search/?api=1&query=%D7%A1%D7%95%D7%A9%D7%99+%D7%94%D7%90%D7%95%D7%A1+%D7%9B%D7%A9%D7%A8+%D7%A4%D7%AA%D7%97+%D7%AA%D7%A7%D7%95%D7%95%D7%94+%D7%94%D7%9E%D7%9B%D7%91%D7%99%D7%9D+3+%D7%A4%D7%AA%D7%97+%D7%AA%D7%A7%D7%95%D7%95%D7%94&query_place_id=ChIJDSzeOqQ3HRURiFnwL9wMEqw',
};

export const SUSHI_SELF_PROMO_BANNER: BannerItem = {
  imageUrl: '/banners/advertise-sushiradar.jpg',
  altText: 'גלו כמה משתלם לפרסם בסושי רדאר',
  linkUrl: SUSHI_AD_WHATSAPP_URL,
  ctaText: '',
};

export const TOP_ADVERTISER_BANNERS: BannerItem[] = [
  SUSHI_HOUSE_PT_BANNER,
  SUSHI_SELF_PROMO_BANNER,
];

export const GAME_ADVERTISER_BANNERS: BannerItem[] = [
  SUSHI_HOUSE_PT_BANNER,
  SUSHI_SELF_PROMO_BANNER,
];

export const BOTTOM_ADVERTISER_BANNERS: BannerItem[] = [SUSHI_SELF_PROMO_BANNER];

export const REGIONAL_DEFAULT_BANNERS: BannerItem[] = [SUSHI_SELF_PROMO_BANNER];
