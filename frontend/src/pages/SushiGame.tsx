import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  Clock,
  Home as HomeIcon,
  Play,
  RotateCcw,
  Scissors,
  Share2,
  Sparkles,
  Trophy,
  User,
  Utensils,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  IDEAL_PIECE_MM,
  MIN_CUT_SPACING,
  REQUIRED_CUTS,
  ROUND_DURATION_SEC,
  TARGET_PIECES,
  evaluateRollCuts,
  getPersonalBest,
  getRoleLabelHe,
  getSavedPlayerGender,
  getSavedPlayerName,
  savePersonalBestIfHigher,
  savePlayerGender,
  savePlayerName,
  type GamePhase,
  type PieceGrade,
  type PlayerGender,
  type RollEvaluation,
} from '../game/sushiGameConfig';
import { SushiSoundEngine } from '../game/sushiSoundEffects';
import SushiRollCanvas from '../components/game/SushiRollCanvas';
import ShareDrawer from '../components/game/ShareDrawer';
import AdBanner from '../components/AdBanner';
import { GAME_ADVERTISER_BANNERS } from '../data/banners';
import { generateSushiShareCard } from '../utils/sushiShareCardGenerator';
import { buildGameJsonLd, usePageSeo } from '../utils/seo';
import { trackUserAction } from '../services/analytics';
import './SushiGame.css';

const CONFETTI_PIECES = Array.from({ length: 24 }, (_, idx) => ({
  id: idx,
  left: `${(idx * 37 + 7) % 96}%`,
  delay: `${(idx % 7) * 0.18}s`,
  duration: `${2.2 + (idx % 5) * 0.35}s`,
  color: idx % 3 === 0 ? '#f43f5e' : idx % 3 === 1 ? '#4ade80' : '#facc15',
}));

const PREVIEW_SLICES = Array.from({ length: TARGET_PIECES }, (_, idx) => idx);
const CUT_PIPS = Array.from({ length: REQUIRED_CUTS }, (_, idx) => idx);

function gradeChipLabel(grade: PieceGrade, isHe: boolean): string {
  if (grade === 'bullseye') return isHe ? '🎯 בול!' : '🎯 Bullseye';
  if (grade === 'great') return isHe ? '🔥 מדויק' : '🔥 Tight';
  if (grade === 'close') return isHe ? '👌 קרוב' : '👌 Close';
  return isHe ? '😅 סטה' : '😅 Wide';
}

const SushiGame: React.FC = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const isHe = i18n.language === 'he';
  const langKey: 'he' | 'en' = isHe ? 'he' : 'en';

  usePageSeo({
    title: isHe ? 'אתגר חיתוך הרול — משחק סושי מאסטר | SushiRadar' : 'Futomaki Roll Slicing Challenge | SushiRadar',
    description: isHe
      ? 'קחו את הסכין וחתכו רול פוטומאקי ל-8 חתיכות שוות בסימטריה לפי העין בלבד — שחקו ושתפו תוצאה!'
      : 'Grab the knife and slice a Futomaki roll into 8 symmetric pieces blindly by eye!',
    path: '/play',
    jsonLd: buildGameJsonLd(),
  });

  const [phase, setPhase] = useState<GamePhase>('intro');
  const [playerName, setPlayerName] = useState<string>(() => getSavedPlayerName());
  const [gender, setGender] = useState<PlayerGender | null>(() => getSavedPlayerGender());
  const [nameError, setNameError] = useState<boolean>(false);
  const [genderError, setGenderError] = useState<boolean>(false);
  const [personalBest, setPersonalBest] = useState<number | null>(() => getPersonalBest());
  const [isNewBest, setIsNewBest] = useState<boolean>(false);

  const [roundId, setRoundId] = useState<number>(0);
  const [cuts, setCuts] = useState<number[]>([]);
  const [timeLeft, setTimeLeft] = useState<number>(ROUND_DURATION_SEC);
  const [isFinishing, setIsFinishing] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [cutFeedbackMsg, setCutFeedbackMsg] = useState<string | null>(null);

  const [evaluation, setEvaluation] = useState<RollEvaluation | null>(null);
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [cardPreviewUrl, setCardPreviewUrl] = useState<string | null>(null);
  const [cardGenFailed, setCardGenFailed] = useState<boolean>(false);
  const [isShareOpen, setIsShareOpen] = useState<boolean>(false);

  const cutsRef = useRef<number[]>([]);
  const isFinishingRef = useRef<boolean>(false);
  const roundFinishedRef = useRef<boolean>(false);
  const deadlineRef = useRef<number>(0);
  const flourishTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const soundRef = useRef<SushiSoundEngine | null>(null);
  const sliceTriggerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const engine = new SushiSoundEngine();
    soundRef.current = engine;
    return () => {
      if (flourishTimerRef.current !== null) window.clearTimeout(flourishTimerRef.current);
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
      engine.dispose();
      soundRef.current = null;
    };
  }, []);

  const resolvedGender: PlayerGender = gender ?? 'male';

  const finishRound = useCallback(
    (finalCuts?: number[]) => {
      if (roundFinishedRef.current) return;
      roundFinishedRef.current = true;
      isFinishingRef.current = false;

      if (flourishTimerRef.current !== null) {
        window.clearTimeout(flourishTimerRef.current);
        flourishTimerRef.current = null;
      }

      setIsFinishing(false);
      setCutFeedbackMsg(null);

      const usedCuts = finalCuts ?? cutsRef.current;
      const roundEval = evaluateRollCuts(usedCuts, resolvedGender);
      soundRef.current?.playFinish(roundEval.overallAccuracy);

      const beatBest = savePersonalBestIfHigher(roundEval.overallAccuracy);
      setIsNewBest(beatBest);
      setPersonalBest(getPersonalBest());

      setCardBlob(null);
      setCardPreviewUrl(null);
      setCardGenFailed(false);
      setEvaluation(roundEval);
      setPhase('results');
      void trackUserAction('game_complete');
    },
    [resolvedGender]
  );

  const finishRoundRef = useRef(finishRound);
  useEffect(() => {
    finishRoundRef.current = finishRound;
  }, [finishRound]);

  // Countdown timer loop during 'playing'
  useEffect(() => {
    if (phase !== 'playing') return;

    deadlineRef.current = Date.now() + ROUND_DURATION_SEC * 1000;
    let lastShownSec = ROUND_DURATION_SEC;

    const timerId = window.setInterval(() => {
      if (isFinishingRef.current || roundFinishedRef.current) return;

      const remainingMs = deadlineRef.current - Date.now();
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));

      if (remainingSec !== lastShownSec) {
        lastShownSec = remainingSec;
        setTimeLeft(remainingSec);
        if (remainingSec > 0 && remainingSec <= 5) {
          soundRef.current?.playTick(remainingSec <= 3);
        }
      }

      if (remainingMs <= 0) {
        window.clearInterval(timerId);
        finishRoundRef.current();
      }
    }, 100);

    return () => {
      window.clearInterval(timerId);
    };
  }, [phase, roundId]);

  // Desktop Space / Enter keyboard shortcut for cutting
  useEffect(() => {
    if (phase !== 'playing') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        soundRef.current?.unlock();
        sliceTriggerRef.current?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase]);

  // Generate HD PNG share card whenever results arrive or language toggles
  useEffect(() => {
    if (phase !== 'results' || !evaluation) return;
    let cancelled = false;

    const buildCard = async () => {
      try {
        const result = await generateSushiShareCard({
          playerName,
          gender: resolvedGender,
          evaluation,
          lang: langKey,
          siteHost: window.location.host || 'sushiradar-app.web.app',
        });
        if (!cancelled) {
          setCardBlob(result.blob);
          setCardPreviewUrl(result.dataUrl);
          setCardGenFailed(false);
        }
      } catch (err) {
        console.error('Failed to generate sushi share card:', err);
        if (!cancelled) {
          setCardGenFailed(true);
        }
      }
    };

    void buildCard();
    return () => {
      cancelled = true;
    };
  }, [phase, evaluation, playerName, resolvedGender, langKey]);

  // Scroll to top cleanly on screen transitions
  useEffect(() => {
    const scrollTop = () => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };
    scrollTop();
    const rafId = window.requestAnimationFrame(scrollTop);
    const timerId = window.setTimeout(scrollTop, 60);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [phase, roundId]);

  const startRound = useCallback(
    (chosenName: string, chosenGender: PlayerGender | null) => {
      const clean = chosenName.trim();
      const missingName = !clean;
      const missingGender = !chosenGender;
      setNameError(missingName);
      setGenderError(missingGender);
      if (missingName || missingGender) return;

      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      if (flourishTimerRef.current !== null) {
        window.clearTimeout(flourishTimerRef.current);
        flourishTimerRef.current = null;
      }

      savePlayerName(clean);
      savePlayerGender(chosenGender);
      setPlayerName(clean);
      setGender(chosenGender);

      soundRef.current?.unlock();
      roundFinishedRef.current = false;
      isFinishingRef.current = false;
      cutsRef.current = [];
      setCuts([]);
      setCutFeedbackMsg(null);
      setIsFinishing(false);
      setTimeLeft(ROUND_DURATION_SEC);
      setEvaluation(null);
      setCardBlob(null);
      setCardPreviewUrl(null);
      setCardGenFailed(false);
      setIsShareOpen(false);
      setRoundId((prev) => prev + 1);
      setPhase('playing');
      void trackUserAction('game_start');
    },
    []
  );

  const handleIntroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startRound(playerName, gender);
  };

  const handleCommitCut = useCallback(
    (normX: number): boolean => {
      if (roundFinishedRef.current || isFinishingRef.current) return false;
      if (cutsRef.current.length >= REQUIRED_CUTS) return false;

      const tooCloseToExisting = cutsRef.current.some(
        (existing) => Math.abs(existing - normX) < MIN_CUT_SPACING
      );
      const tooCloseToEnds = normX < MIN_CUT_SPACING || normX > 1 - MIN_CUT_SPACING;

      if (tooCloseToExisting || tooCloseToEnds) {
        soundRef.current?.playInvalidCut();
        setCutFeedbackMsg(t('game_cut_too_close'));
        if (feedbackTimerRef.current !== null) {
          window.clearTimeout(feedbackTimerRef.current);
        }
        feedbackTimerRef.current = window.setTimeout(() => {
          setCutFeedbackMsg(null);
        }, 1200);
        return false;
      }

      const nextCuts = [...cutsRef.current, normX];
      cutsRef.current = nextCuts;
      setCuts(nextCuts);
      setCutFeedbackMsg(null);
      soundRef.current?.playSlice(nextCuts.length);

      if (nextCuts.length >= REQUIRED_CUTS) {
        isFinishingRef.current = true;
        setIsFinishing(true);
        flourishTimerRef.current = window.setTimeout(() => {
          finishRoundRef.current(nextCuts);
        }, 550);
      }

      return true;
    },
    [t]
  );

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundRef.current?.setMuted(next);
    if (!next) {
      soundRef.current?.unlock();
    }
  };

  const isGeneratingCard =
    phase === 'results' && evaluation !== null && cardPreviewUrl === null && !cardGenFailed;
  const cutsRemaining = Math.max(0, REQUIRED_CUTS - cuts.length);
  const timerPercent = Math.max(0, Math.min(100, (timeLeft / ROUND_DURATION_SEC) * 100));
  const timerStateClass = timeLeft <= 5 ? 'critical' : timeLeft <= 10 ? 'warning' : '';

  return (
    <div className="sushi-game-page" dir={isHe ? 'rtl' : 'ltr'}>
      {/* ======================== PHASE 1: INTRO ======================== */}
      {phase === 'intro' && (
        <section className="game-card game-intro-card">
          <div className="game-badge-pill">
            <Utensils size={15} />
            <span>{t('game_badge')}</span>
          </div>

          <h1 className="game-title">{t('game_page_title')}</h1>
          <p className="game-subtitle">{t('game_intro_subtitle')}</p>

          {personalBest !== null && (
            <div className="game-best-pill">
              <Trophy size={15} />
              <span>{t('game_personal_best', { score: personalBest })}</span>
            </div>
          )}

          {/* Visual 8-Slice Futomaki Preview */}
          <div className="intro-roll-showcase" aria-hidden="true">
            <div className="intro-roll-board">
              <div className="intro-roll-slices">
                {PREVIEW_SLICES.map((idx) => (
                  <div key={idx} className="intro-roll-piece">
                    <span className="intro-piece-core" />
                  </div>
                ))}
              </div>
            </div>
            <div className="intro-roll-caption">
              <span>{t('game_showcase_caption', { mm: IDEAL_PIECE_MM })}</span>
            </div>
          </div>

          <div className="intro-rules-strip">
            <span>🔪 {t('game_rule_cuts')}</span>
            <span>🔒 {t('game_rule_blind')}</span>
            <span>⏱️ {t('game_rule_timer', { seconds: ROUND_DURATION_SEC })}</span>
          </div>

          <form className="intro-name-form" onSubmit={handleIntroSubmit} noValidate>
            <label htmlFor="player-name-input" className="intro-name-label">
              <User size={16} />
              <span>{t('game_name_label')}</span>
            </label>
            <input
              id="player-name-input"
              type="text"
              maxLength={24}
              value={playerName}
              onChange={(e) => {
                setPlayerName(e.target.value);
                if (nameError && e.target.value.trim()) setNameError(false);
              }}
              placeholder={t('game_name_placeholder')}
              className={`intro-name-input ${nameError ? 'has-error' : ''}`}
              autoComplete="name"
            />
            {nameError && <p className="intro-error-text">{t('game_name_required')}</p>}

            <div className="intro-gender-block">
              <span className="intro-gender-label">{t('game_gender_label')}</span>
              <div
                className={`intro-gender-options ${genderError ? 'has-error' : ''}`}
                role="radiogroup"
                aria-label={t('game_gender_label')}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={gender === 'male'}
                  className={`gender-option-btn ${gender === 'male' ? 'selected' : ''}`}
                  onClick={() => {
                    setGender('male');
                    setGenderError(false);
                  }}
                >
                  <span className="gender-option-title">{t('game_gender_male')}</span>
                  <span className="gender-option-role">{t('game_gender_male_role')}</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={gender === 'female'}
                  className={`gender-option-btn ${gender === 'female' ? 'selected' : ''}`}
                  onClick={() => {
                    setGender('female');
                    setGenderError(false);
                  }}
                >
                  <span className="gender-option-title">{t('game_gender_female')}</span>
                  <span className="gender-option-role">{t('game_gender_female_role')}</span>
                </button>
              </div>
              {genderError && <p className="intro-error-text">{t('game_gender_required')}</p>}
            </div>

            <button type="submit" className="game-primary-btn intro-submit-btn">
              <Play size={18} />
              <span>{t('game_start_btn')}</span>
            </button>

            <div className="intro-footer-actions">
              <button
                type="button"
                className={`intro-sound-btn ${isMuted ? 'is-muted' : ''}`}
                onClick={toggleMute}
              >
                {isMuted ? <Volume2 size={16} /> : <VolumeX size={16} />}
                <span>{isMuted ? t('game_unmute_sound_btn') : t('game_mute_sound_btn')}</span>
              </button>

              <button
                type="button"
                className="game-home-link-btn"
                onClick={() => navigate('/')}
              >
                <HomeIcon size={15} />
                <span>{t('game_go_radar_home_btn')}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ======================== PHASE 2: PLAYING ======================== */}
      {phase === 'playing' && (
        <section className="game-card game-play-card">
          {/* Top HUD */}
          <div className="play-hud">
            <div className="hud-player-pill">
              <User size={15} />
              <span>{playerName}</span>
            </div>

            <div className={`hud-timer-box ${timerStateClass}`}>
              <Clock size={16} />
              <span className="hud-timer-digits">
                00:{String(timeLeft).padStart(2, '0')}
              </span>
              <div className="hud-timer-bar-track">
                <div
                  className="hud-timer-bar-fill"
                  style={{ width: `${timerPercent}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              className="hud-sound-btn"
              onClick={toggleMute}
              aria-label={isMuted ? t('game_sound_on') : t('game_sound_off')}
              title={isMuted ? t('game_sound_on') : t('game_sound_off')}
            >
              {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
          </div>

          {/* 7-Cut Symmetry Status Strip */}
          <div className="cut-progress-banner">
            <div className="cut-progress-text">
              <span className="cut-progress-main">
                {t('game_cuts_status', {
                  done: cuts.length,
                  total: REQUIRED_CUTS,
                  pieces: TARGET_PIECES,
                })}
              </span>
              <span className="cut-progress-sub">
                {isFinishing
                  ? t('game_completing_round')
                  : t('game_cuts_left', { left: cutsRemaining })}
              </span>
            </div>

            <div className="cut-pips-row" aria-hidden="true">
              {CUT_PIPS.map((idx) => (
                <span
                  key={idx}
                  className={`cut-pip ${idx < cuts.length ? 'done' : idx === cuts.length ? 'next' : ''}`}
                />
              ))}
            </div>
          </div>

          {/* Interactive Hinoki Board & Futomaki Roll */}
          <SushiRollCanvas
            key={roundId}
            cuts={cuts}
            disabled={isFinishing}
            isFinishing={isFinishing}
            onCommitCut={handleCommitCut}
            sliceTriggerRef={sliceTriggerRef}
            isHe={isHe}
          />

          {cutFeedbackMsg && (
            <div className="cut-warning-toast">{cutFeedbackMsg}</div>
          )}

          {/* Direct Tap / Aim Cut Button */}
          <button
            type="button"
            className="slice-action-btn"
            disabled={isFinishing}
            onClick={() => {
              soundRef.current?.unlock();
              sliceTriggerRef.current?.();
            }}
          >
            <Scissors size={20} />
            <span>{t('game_cut_here_btn')}</span>
          </button>

          <p className="play-controls-hint">{t('game_controls_hint')}</p>
        </section>
      )}

      {/* ======================== PHASE 3: RESULTS ======================== */}
      {phase === 'results' && evaluation && (
        <section className="game-card game-results-card">
          {evaluation.overallAccuracy >= 72 && (
            <div className="results-confetti-layer" aria-hidden="true">
              {CONFETTI_PIECES.map((piece) => (
                <span
                  key={piece.id}
                  className="confetti-dot"
                  style={{
                    left: piece.left,
                    animationDelay: piece.delay,
                    animationDuration: piece.duration,
                    backgroundColor: piece.color,
                  }}
                />
              ))}
            </div>
          )}

          <div className="results-hero">
            <div className="results-player-row">
              <span className="results-player-chip">
                <User size={14} />{' '}
                {isHe ? `${getRoleLabelHe(resolvedGender)}: ${playerName}` : playerName}
              </span>
              {isNewBest && (
                <span className="results-new-best-chip">
                  <Sparkles size={14} /> {t('game_new_record')}
                </span>
              )}
            </div>

            <div className="results-hero-main">
              <div className="results-rank-copy">
                <h1 className="results-rank-title">
                  {isHe ? evaluation.rank.titleHe : evaluation.rank.titleEn}
                </h1>
                <p className="results-rank-subtitle">
                  {isHe ? evaluation.rank.subtitleHe : evaluation.rank.subtitleEn}
                </p>
              </div>

              {/* Circular Overall Symmetry Ring */}
              <div className="results-score-ring-wrap">
                <svg className="results-score-ring" viewBox="0 0 120 120">
                  <circle className="ring-track" cx="60" cy="60" r="50" />
                  <circle
                    className="ring-progress"
                    cx="60"
                    cy="60"
                    r="50"
                    style={{
                      stroke: evaluation.rank.badgeColor,
                      strokeDashoffset: `${314.16 * (1 - evaluation.overallAccuracy / 100)}`,
                    }}
                  />
                </svg>
                <div className="results-score-center">
                  <span className="results-score-num">{evaluation.overallAccuracy}%</span>
                  <span className="results-score-label">{t('game_overall_accuracy')}</span>
                </div>
              </div>
            </div>

            {/* 3 Quick Symmetry KPI Pills */}
            <div className="results-kpi-strip">
              <div className="results-kpi-pill">
                <span className="rkpi-label">{t('game_metric_cuts')}</span>
                <strong className="rkpi-value">
                  {evaluation.cutsMade}/{REQUIRED_CUTS}
                </strong>
              </div>
              <div className="results-kpi-pill">
                <span className="rkpi-label">{t('game_metric_avg_dev')}</span>
                <strong className="rkpi-value">{evaluation.avgDeviationMm} mm</strong>
              </div>
              <div className="results-kpi-pill">
                <span className="rkpi-label">{t('game_metric_spread')}</span>
                <strong className="rkpi-value">{evaluation.spreadMm} mm</strong>
              </div>
            </div>
          </div>

          {/* Visual Proportional 8-Piece Roll Breakdown */}
          <div className="results-roll-reveal">
            <div className="reveal-header">
              <span>{t('game_reveal_title', { mm: IDEAL_PIECE_MM })}</span>
              <span className="reveal-legend">{t('game_reveal_dashed_hint')}</span>
            </div>

            <div className="reveal-bar-outer" dir="ltr">
              <div className="reveal-pieces-flex">
                {evaluation.pieces.map((piece) => (
                  <div
                    key={piece.index}
                    className={`reveal-slice grade-${piece.grade}`}
                    style={{ flexGrow: piece.widthRatio, flexBasis: 0 }}
                    title={`#${piece.index}: ${piece.widthMm}mm (${piece.accuracy}%)`}
                  >
                    <span className="reveal-slice-num">#{piece.index}</span>
                    <span className="reveal-slice-acc">{piece.accuracy}%</span>
                  </div>
                ))}
              </div>
              {/* Ideal 1/8 dashed reference markers */}
              <div className="reveal-ideal-markers" aria-hidden="true">
                {CUT_PIPS.map((idx) => (
                  <span
                    key={idx}
                    className="reveal-ideal-line"
                    style={{ left: `${((idx + 1) / TARGET_PIECES) * 100}%` }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* 8 Slice Symmetry Breakdown Cards */}
          <div className="results-slices-grid">
            {evaluation.pieces.map((piece) => {
              const deltaText =
                piece.absDiffMm <= 0.4
                  ? t('game_delta_exact')
                  : piece.diffMm > 0
                  ? `+${piece.diffMm} mm`
                  : `${piece.diffMm} mm`;

              return (
                <div key={piece.index} className={`slice-result-card grade-${piece.grade}`}>
                  <div className="slice-result-top">
                    <span className="slice-index-tag">
                      <span className="slice-index-full">{t('game_slice_num', { num: piece.index })}</span>
                      <span className="slice-index-short">#{piece.index}</span>
                    </span>
                    <span className={`slice-acc-badge grade-${piece.grade}`}>
                      {piece.accuracy}%
                    </span>
                  </div>
                  <div className="slice-size-main">{piece.widthMm.toFixed(1)} mm</div>
                  <div className="slice-result-foot">
                    <span className="slice-delta">{deltaText}</span>
                    <span className={`slice-grade-pill grade-${piece.grade}`}>
                      {gradeChipLabel(piece.grade, isHe)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Primary Actions */}
          <div className="results-cta-row">
            <button
              type="button"
              className="game-primary-btn results-share-btn"
              onClick={() => setIsShareOpen(true)}
            >
              <Share2 size={19} />
              <span>{t('game_share_results_btn')}</span>
            </button>

            <button
              type="button"
              className="game-secondary-btn results-replay-btn"
              onClick={() => startRound(playerName, resolvedGender)}
            >
              <RotateCcw size={18} />
              <span>{t('game_play_again_btn')}</span>
            </button>

            <button
              type="button"
              className="game-ghost-btn"
              onClick={() => {
                setIsShareOpen(false);
                setPhase('intro');
              }}
            >
              <User size={16} />
              <span>{t('game_change_name_btn')}</span>
            </button>

            <button
              type="button"
              className="game-ghost-btn results-home-btn"
              onClick={() => navigate('/')}
            >
              <HomeIcon size={16} />
              <span>{t('game_back_home_btn')}</span>
            </button>
          </div>

          {isShareOpen && (
            <ShareDrawer
              isOpen={isShareOpen}
              onClose={() => setIsShareOpen(false)}
              onShareComplete={() => {
                setIsShareOpen(false);
                navigate('/');
              }}
              playerName={playerName}
              gender={resolvedGender}
              evaluation={evaluation}
              cardBlob={cardBlob}
              cardPreviewUrl={cardPreviewUrl}
              isGenerating={isGeneratingCard}
            />
          )}
        </section>
      )}

      <AdBanner banners={GAME_ADVERTISER_BANNERS} rotationInterval={5000} compact />
    </div>
  );
};

export default SushiGame;
