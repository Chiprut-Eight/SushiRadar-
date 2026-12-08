import React from 'react';
import { useTranslation } from 'react-i18next';
import { Clock } from 'lucide-react';
import type { OpeningHoursData } from '../services/firebase';
import { getLiveOpeningStatus } from '../utils/openingHours';
import './OpeningHoursLine.css';

interface OpeningHoursLineProps {
  openingHours?: OpeningHoursData;
  variant?: 'card' | 'radar';
}

const OpeningHoursLine: React.FC<OpeningHoursLineProps> = ({
  openingHours,
  variant = 'card',
}) => {
  const { i18n } = useTranslation();
  const lang: 'he' | 'en' = i18n.language === 'he' ? 'he' : 'en';
  const status = getLiveOpeningStatus(openingHours, lang);

  if (!status) return null;

  if (variant === 'radar') {
    return (
      <div className={`hours-radar-pill state-${status.state}`} aria-label={status.label}>
        <span className="hours-dot" />
        <Clock size={12} />
        <span>{status.shortLabel}</span>
      </div>
    );
  }

  return (
    <div className={`hours-card-line state-${status.state}`} aria-label={status.label}>
      <span className="hours-dot" />
      <span>{status.label}</span>
    </div>
  );
};

export default OpeningHoursLine;
