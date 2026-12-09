import React, { useState } from 'react';
import {
  Play,
  CheckCircle2,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Volume2,
} from 'lucide-react';
import {
  SEION_ROWS,
  DAKUON_ROWS,
  type KanaRow,
  type KanaItem,
  type ScriptMode,
  getKanaChar,
  getKanaKey,
} from '../data/kanaData';
import { speakJapanese, playTapSfx } from '../utils/audio';

interface LearnTabProps {
  script: ScriptMode;
  mastery: Record<string, number>;
  soundEffects: boolean;
  onChangeScript: (script: ScriptMode) => void;
  onStartLesson: (row: KanaRow) => void;
  onInspectKana: (item: KanaItem) => void;
}

export const LearnTab: React.FC<LearnTabProps> = ({
  script,
  mastery,
  soundEffects,
  onChangeScript,
  onStartLesson,
  onInspectKana,
}) => {
  const [showDakuon, setShowDakuon] = useState(false);

  const getRowMasteredCount = (row: KanaRow) =>
    row.items.filter((it) => (mastery[getKanaKey(it, script)] || 0) >= 3).length;

  const seionMastered = SEION_ROWS.reduce(
    (sum, r) => sum + getRowMasteredCount(r),
    0
  );
  const seionTotal = SEION_ROWS.reduce((sum, r) => sum + r.items.length, 0);

  // Recommend the first row that isn't completely mastered yet
  const nextRow =
    SEION_ROWS.find((r) => getRowMasteredCount(r) < r.items.length) ||
    SEION_ROWS[0];
  const allSeionDone = seionMastered >= seionTotal;

  const renderRowCard = (row: KanaRow) => {
    const masteredCount = getRowMasteredCount(row);
    const total = row.items.length;
    const isDone = masteredCount === total;
    const firstChar = getKanaChar(row.items[0], script);

    return (
      <div
        key={row.id}
        className={`row-step-card ${isDone ? 'completed' : ''}`}
      >
        <div className="row-step-top">
          <div className="row-step-title-group">
            <div
              className={`row-badge-num ${
                row.isDakuon
                  ? 'dakuon'
                  : script === 'katakana'
                    ? 'katakana'
                    : ''
              }`}
            >
              {firstChar}
            </div>
            <div>
              <div className="row-step-name">
                <span>
                  {script === 'hiragana' ? row.labelHira : row.labelKata}
                </span>
                <span
                  style={{
                    fontFamily: 'var(--font-latin)',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    color: 'var(--ink-muted)',
                  }}
                >
                  {row.romajiLabel}
                </span>
              </div>
              <div className="row-step-sub">{row.subtitle}</div>
            </div>
          </div>

          <span className={`row-mastery-pill ${isDone ? 'done' : ''}`}>
            {isDone && <CheckCircle2 size={13} />}
            {masteredCount}/{total}
          </span>
        </div>

        <div className="row-kana-preview">
          {row.items.map((it) => {
            const isM = (mastery[getKanaKey(it, script)] || 0) >= 3;
            return (
              <button
                key={it.id}
                type="button"
                className={`mini-kana-pill ${isM ? 'mastered' : ''}`}
                onClick={() => {
                  playTapSfx(soundEffects);
                  speakJapanese(getKanaChar(it, script), false);
                  onInspectKana(it);
                }}
                aria-label={`查看 ${getKanaChar(it, script)} 記憶卡`}
              >
                <span className="k">{getKanaChar(it, script)}</span>
                <span className="r">{it.romaji}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="btn-secondary"
          style={{
            width: '100%',
            background: isDone
              ? 'var(--matcha-soft)'
              : script === 'katakana'
                ? '#f3f8f4'
                : 'var(--sakura-soft)',
            color: isDone
              ? 'var(--matcha-deep)'
              : script === 'katakana'
                ? 'var(--matcha-deep)'
                : 'var(--sakura-deep)',
            borderColor: 'transparent',
            fontWeight: 700,
          }}
          onClick={() => {
            playTapSfx(soundEffects);
            onStartLesson(row);
          }}
        >
          <Play size={15} fill="currentColor" />
          <span>{isDone ? '再複習一次這一行' : '開始 3 分鐘互動學習'}</span>
        </button>
      </div>
    );
  };

  return (
    <div>
      {/* Script Switcher */}
      <div className="segmented-control" style={{ marginBottom: 16 }}>
        <button
          type="button"
          id="btn-script-hiragana"
          className={`segment-btn ${script === 'hiragana' ? 'active sakura' : ''}`}
          onClick={() => {
            playTapSfx(soundEffects);
            onChangeScript('hiragana');
          }}
        >
          <span>平假名</span>
          <span style={{ fontFamily: 'var(--font-kana)', opacity: 0.78 }}>
            あいう
          </span>
        </button>
        <button
          type="button"
          id="btn-script-katakana"
          className={`segment-btn ${script === 'katakana' ? 'active matcha' : ''}`}
          onClick={() => {
            playTapSfx(soundEffects);
            onChangeScript('katakana');
          }}
        >
          <span>片假名</span>
          <span style={{ fontFamily: 'var(--font-kana)', opacity: 0.78 }}>
            アイウ
          </span>
        </button>
      </div>

      {/* Hero Next Lesson Card */}
      <section
        className={`hero-card ${script === 'katakana' ? 'katakana-mode' : ''}`}
        aria-label="今日學習推薦"
      >
        <div className="hero-kicker">
          <Sparkles size={14} />
          <span>
            {allSeionDone
              ? '太厲害了！清音已全部開花'
              : seionMastered === 0
                ? '零基礎第一步・從這裡開始'
                : '接著學習下一行'}
          </span>
        </div>

        <div className="hero-row-header">
          <h2 className="hero-heading">
            {script === 'hiragana' ? nextRow.labelHira : nextRow.labelKata}
          </h2>
          <span
            style={{
              fontFamily: 'var(--font-latin)',
              fontSize: '0.84rem',
              fontWeight: 700,
              color: 'var(--ink-muted)',
            }}
          >
            {seionMastered} / {seionTotal} 精熟
          </span>
        </div>

        <p className="hero-desc">{nextRow.subtitle}</p>

        <div className="hero-kana-strip">
          {nextRow.items.map((it) => (
            <button
              key={it.id}
              type="button"
              className="hero-kana-chip"
              onClick={() => speakJapanese(getKanaChar(it, script), false)}
              aria-label={`試聽 ${getKanaChar(it, script)}`}
            >
              <span className="ch">{getKanaChar(it, script)}</span>
              <span className="rm">{it.romaji}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          id="btn-start-recommended"
          className={`btn-primary ${script === 'katakana' ? 'matcha' : ''}`}
          onClick={() => {
            playTapSfx(soundEffects);
            onStartLesson(nextRow);
          }}
        >
          <Play size={18} fill="currentColor" />
          <span>
            {allSeionDone
              ? `複習 ${script === 'hiragana' ? nextRow.labelHira : nextRow.labelKata}`
              : `開始學習 ${script === 'hiragana' ? nextRow.labelHira : nextRow.labelKata}`}
          </span>
        </button>
      </section>

      {/* Main Seion Path */}
      <div className="section-label">
        <h2>五十音清音旅程（46 字）</h2>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Volume2 size={13} /> 點字塊可聽發音
        </span>
      </div>

      <div className="journey-list">
        {SEION_ROWS.map((row) => renderRowCard(row))}
      </div>

      {/* Expandable Dakuon / Handakuon Section */}
      <div style={{ marginTop: 18 }}>
        <button
          type="button"
          className="washi-card interactive"
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '15px 18px',
          }}
          onClick={() => {
            playTapSfx(soundEffects);
            setShowDakuon((v) => !v);
          }}
        >
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--indigo)' }}>
              進階挑戰：濁音・半濁音（25 字）
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: 2 }}>
              が行・ざ行・だ行・ば行・ぱ行（兩點「゛」與小圈「゜」）
            </div>
          </div>
          {showDakuon ? (
            <ChevronUp size={20} color="var(--ink-muted)" />
          ) : (
            <ChevronDown size={20} color="var(--ink-muted)" />
          )}
        </button>

        {showDakuon && (
          <div className="journey-list" style={{ marginTop: 12 }}>
            {DAKUON_ROWS.map((row) => renderRowCard(row))}
          </div>
        )}
      </div>
    </div>
  );
};
