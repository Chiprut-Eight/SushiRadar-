import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { getAllRankedRestaurants } from '../services/firebase';
import { getIndexedCities } from '../utils/cities';
import './SeoFooterSection.css';

export const SUSHI_FAQ_HE = [
  {
    question: 'איך SushiRadar מחשב ומדרג את הסושיות הטובות בישראל?',
    answer:
      'המכ"ם משקלל מדי יום מוניטין ארוך שנים בגוגל, מדדי שביעות רצון ממשלוחים ב-Wolt וב-10Bis, וניתוח סנטימנט בעברית (NLP) של ביקורות אמת אחרונות על טריות הדג, איכות האורז והשירות — תוך כיול הוגן לסושיות שף שאינן עובדות במשלוחים.',
  },
  {
    question: 'כל כמה זמן מתעדכן דירוג הסושיות באתר?',
    answer:
      'סריקת הרדאר פועלת מדי לילה באופן אוטונומי, מעדכנת ציונים ומבקרת מקומות שנסגרו, כך שהטבלה הארצית, דירוגי האזורים ודפי הערים משקפים את איכות הסושיות העדכנית.',
  },
  {
    question: 'איך מוצאים סושי מומלץ קרוב אליי לפי עיר או GPS?',
    answer:
      'ניתן להשתמש בעמוד "קרוב אלי" לפי מיקום GPS מדויק, או לבחור ישירות באחד מדפי הערים והאזורים (מרכז, תל אביב, חיפה, פתח תקווה, ירושלים, נתניה ועוד) ולנווט בקליק ל-Waze או ל-Google Maps.',
  },
  {
    question: 'איך בעל סושייה יכול לשתף את המיקום שלו ברדאר?',
    answer:
      'בלחיצה על כל סושייה בטבלה או בחיפוש ניתן להעתיק קישור זרקור ישיר לעסק (?spot=...) ולהוריד תמונת כבוד ב-HD לסטורי — בחינם לכל עסק המופיע במכ"ם.',
  },
];

export const SUSHI_FAQ_EN = [
  {
    question: 'How does SushiRadar rank the best sushi spots in Israel?',
    answer:
      'SushiRadar daily combines long-term Google reputation, Wolt and 10Bis delivery ratings with fair calibration for dine-in chef sushi bars, and live Hebrew NLP sentiment on recent diner reviews.',
  },
  {
    question: 'How often are sushi rankings updated?',
    answer:
      'Our autonomous pipeline scans and recalculates rankings every night across authentic sushi bars and Japanese restaurants in Israel.',
  },
  {
    question: 'How can I find recommended sushi near me?',
    answer:
      'Use the Near Me GPS finder or jump straight to your city page (Tel Aviv, Haifa, Jerusalem, Petah Tikva, Rishon LeZion, and more) with one-tap Waze and Google Maps navigation.',
  },
  {
    question: 'Can sushi bars share their ranking page on social media?',
    answer:
      'Yes — tapping any venue provides a free direct Spotlight link (?spot=...) and an instant HD Story image card ready to share.',
  },
];

const SeoFooterSection: React.FC = () => {
  const { i18n } = useTranslation();
  const isHe = i18n.language === 'he';

  const cities = useMemo(() => {
    const all = getAllRankedRestaurants();
    return getIndexedCities(all, 3);
  }, []);

  const topCities = cities.slice(0, 10);
  const moreCities = cities.slice(10);
  const faqItems = isHe ? SUSHI_FAQ_HE : SUSHI_FAQ_EN;

  return (
    <section
      className="seo-footer-section"
      dir={isHe ? 'rtl' : 'ltr'}
      aria-label={isHe ? 'דירוג לפי ערים ושאלות נפוצות' : 'Cities and FAQ'}
    >
      {cities.length > 0 && (
        <div className="seo-cities-bar">
          <span className="seo-cities-label">
            {isHe ? 'סושי לפי עיר:' : 'Sushi by City:'}
          </span>
          <div className="seo-cities-pills">
            {topCities.map((c) => (
              <Link key={c.slug} to={`/city/${c.slug}`} className="seo-city-pill">
                {c.city}
              </Link>
            ))}
          </div>

          {moreCities.length > 0 && (
            <details className="seo-more-cities">
              <summary className="seo-more-cities-summary">
                <span>
                  {isHe ? `עוד ערים (${moreCities.length})` : `More cities (${moreCities.length})`}
                </span>
                <ChevronDown size={13} />
              </summary>
              <div className="seo-cities-pills seo-more-pills">
                {moreCities.map((c) => (
                  <Link key={c.slug} to={`/city/${c.slug}`} className="seo-city-pill">
                    {c.city}
                  </Link>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      <details className="seo-faq-drawer">
        <summary className="seo-faq-drawer-summary">
          <span>{isHe ? 'שאלות נפוצות על דירוג הסושי בישראל' : 'Frequently Asked Questions'}</span>
          <ChevronDown size={15} />
        </summary>
        <div className="seo-faq-list">
          {faqItems.map((item, idx) => (
            <details key={idx} className="seo-faq-item">
              <summary className="seo-faq-q">{item.question}</summary>
              <p className="seo-faq-a">{item.answer}</p>
            </details>
          ))}
        </div>
      </details>
    </section>
  );
};

export default SeoFooterSection;
