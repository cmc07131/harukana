import React, { useState } from 'react';
import {
  Flame,
  Volume2,
  Snail,
  Smartphone,
  RotateCcw,
  Sparkles,
  Share,
  History,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  ALL_SEION_KANA,
  ALL_KANA,
  type KanaItem,
  type ScriptMode,
  getKanaChar,
  getKanaKey,
} from '../data/kanaData';
import { APP_VERSION, VERSION_HISTORY } from '../data/versionHistory';
import type { ProgressState, AppSettings } from '../hooks/useProgress';
import { speakJapanese, playTapSfx } from '../utils/audio';

interface ProgressTabProps {
  state: ProgressState;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetProgress: () => void;
  onInspectKana: (item: KanaItem, script: ScriptMode) => void;
}

// Artistic SVG Sakura Branch that blooms more blossoms as you master kana!
const SakuraGardenSvg: React.FC<{ ratio: number }> = ({ ratio }) => {
  const blossoms = [
    { cx: 66, cy: 62, r: 13 },
    { cx: 108, cy: 42, r: 15 },
    { cx: 148, cy: 66, r: 14 },
    { cx: 186, cy: 36, r: 16 },
    { cx: 224, cy: 60, r: 13 },
    { cx: 258, cy: 40, r: 15 },
    { cx: 128, cy: 84, r: 11 },
    { cx: 204, cy: 82, r: 12 },
  ];
  const bloomedCount = Math.max(1, Math.round(ratio * blossoms.length));

  return (
    <svg
      viewBox="0 0 320 116"
      style={{ width: '100%', maxWidth: 320, height: 'auto', display: 'block', margin: '0 auto 10px' }}
      aria-hidden="true"
    >
      {/* Gentle spring branch */}
      <path
        d="M 18 96 Q 92 78, 162 64 T 302 36"
        fill="none"
        stroke="#8C6D58"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M 118 72 Q 134 52, 168 44"
        fill="none"
        stroke="#8C6D58"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M 192 56 Q 214 68, 240 62"
        fill="none"
        stroke="#8C6D58"
        strokeWidth="2.8"
        strokeLinecap="round"
      />

      {/* Matcha leaves */}
      <ellipse cx="88" cy="78" rx="9" ry="4.5" transform="rotate(-24 88 78)" fill="#6C9B74" opacity="0.85" />
      <ellipse cx="236" cy="48" rx="9" ry="4.5" transform="rotate(18 236 48)" fill="#6C9B74" opacity="0.85" />

      {/* Blossoms */}
      {blossoms.map((b, idx) => {
        const isBloomed = idx < bloomedCount;
        return (
          <g key={idx} transform={`translate(${b.cx}, ${b.cy})`}>
            {isBloomed ? (
              <>
                {[0, 72, 144, 216, 288].map((deg) => (
                  <ellipse
                    key={deg}
                    cx="0"
                    cy={-b.r * 0.56}
                    rx={b.r * 0.38}
                    ry={b.r * 0.54}
                    transform={`rotate(${deg})`}
                    fill={idx % 2 === 0 ? '#E48491' : '#F2A9B3'}
                  />
                ))}
                <circle cx="0" cy="0" r={b.r * 0.22} fill="#FFF6DC" />
              </>
            ) : (
              /* Unbloomed spring bud */
              <circle cx="0" cy="0" r="5" fill="#E8CFD2" stroke="#D46372" strokeWidth="1.2" opacity="0.7" />
            )}
          </g>
        );
      })}
    </svg>
  );
};

export const ProgressTab: React.FC<ProgressTabProps> = ({
  state,
  onUpdateSettings,
  onResetProgress,
  onInspectKana,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [showAllVersions, setShowAllVersions] = useState(true);

  const hiraMastered = ALL_SEION_KANA.filter(
    (it) => (state.mastery[getKanaKey(it, 'hiragana')] || 0) >= 3
  ).length;
  const kataMastered = ALL_SEION_KANA.filter(
    (it) => (state.mastery[getKanaKey(it, 'katakana')] || 0) >= 3
  ).length;

  const totalSeion = ALL_SEION_KANA.length;
  const combinedRatio = (hiraMastered + kataMastered) / (totalSeion * 2);

  // Weak kana from mistakes
  const weakList = Object.entries(state.mistakes)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([key, count]) => {
      const [prefix, id] = key.split(':');
      const script: ScriptMode = prefix === 'k' ? 'katakana' : 'hiragana';
      const item = ALL_KANA.find((k) => k.id === id);
      return item ? { item, script, count, key } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <div>
      {/* Sakura Garden Hero */}
      <section className="garden-card">
        <SakuraGardenSvg ratio={combinedRatio} />
        <h2
          style={{
            margin: '0 0 4px',
            fontFamily: 'var(--font-serif)',
            fontSize: '1.38rem',
          }}
        >
          我的春櫻花園
        </h2>
        <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
          {hiraMastered + kataMastered === 0
            ? '完成第一課「あ行」，讓第一朵春櫻綻放吧！'
            : `已綻放 ${hiraMastered + kataMastered} / ${totalSeion * 2} 個五十音清音假名`}
        </p>
      </section>

      {/* Stats Grid */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">平假名清音</div>
          <div className="stat-value" style={{ color: 'var(--sakura-deep)' }}>
            {hiraMastered}
            <span style={{ fontSize: '0.9rem', color: 'var(--ink-muted)' }}>
              /{totalSeion}
            </span>
          </div>
          <div className="stat-bar">
            <div
              className="stat-bar-fill"
              style={{
                width: `${(hiraMastered / totalSeion) * 100}%`,
                background: 'var(--sakura)',
              }}
            />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">片假名清音</div>
          <div className="stat-value" style={{ color: 'var(--matcha-deep)' }}>
            {kataMastered}
            <span style={{ fontSize: '0.9rem', color: 'var(--ink-muted)' }}>
              /{totalSeion}
            </span>
          </div>
          <div className="stat-bar">
            <div
              className="stat-bar-fill"
              style={{
                width: `${(kataMastered / totalSeion) * 100}%`,
                background: 'var(--matcha)',
              }}
            />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">連續學習天數</div>
          <div className="stat-value" style={{ color: 'var(--gold)', display: 'flex', alignItems: 'center', gap: 5 }}>
            <Flame size={20} /> {state.streakDays} 天
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">限時賽最高分</div>
          <div className="stat-value">{state.bestSprintScore} 分</div>
        </div>
      </div>

      {/* Weak Spots */}
      <div className="washi-card" style={{ marginBottom: 16 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: '0.92rem',
            fontWeight: 700,
            marginBottom: 10,
          }}
        >
          <Sparkles size={16} color="var(--sakura-deep)" />
          <span>待加強假名</span>
        </div>

        {weakList.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-muted)', lineHeight: 1.5 }}>
            目前沒有常錯的假名！在測驗或小遊戲裡答錯的字會自動收集到這裡，方便你一鍵複習。
          </p>
        ) : (
          <div className="chip-scroll">
            {weakList.map(({ item, script, key }) => {
              const char = getKanaChar(item, script);
              return (
                <button
                  key={key}
                  type="button"
                  className="mini-kana-pill"
                  style={{
                    minWidth: 58,
                    background: 'var(--hanko-soft)',
                    borderColor: 'rgba(194, 75, 68, 0.2)',
                  }}
                  onClick={() => {
                    playTapSfx(state.settings.soundEffects);
                    speakJapanese(char, state.settings.slowSpeech);
                    onInspectKana(item, script);
                  }}
                >
                  <span className="k">{char}</span>
                  <span className="r">{item.romaji}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Settings */}
      <div className="washi-card" style={{ marginBottom: 16 }}>
        <h3 style={{ margin: '0 0 6px', fontSize: '0.92rem', fontWeight: 700 }}>
          學習偏好設定
        </h3>

        <div className="setting-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Volume2 size={18} color="var(--ink-secondary)" />
            <div>
              <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>按鍵與答題音效</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                柔和的日式五聲音階提示音
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={state.settings.soundEffects}
            className={`switch-track ${state.settings.soundEffects ? 'on' : ''}`}
            onClick={() =>
              onUpdateSettings({ soundEffects: !state.settings.soundEffects })
            }
          >
            <div className="switch-thumb" />
          </button>
        </div>

        <div className="setting-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Snail size={18} color="var(--ink-secondary)" />
            <div>
              <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>預設慢速日語朗讀</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                適合剛開始仔細聽母音與子音差異
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={state.settings.slowSpeech}
            className={`switch-track ${state.settings.slowSpeech ? 'on' : ''}`}
            onClick={() =>
              onUpdateSettings({ slowSpeech: !state.settings.slowSpeech })
            }
          >
            <div className="switch-thumb" />
          </button>
        </div>

        <div className="setting-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <RotateCcw size={18} color="var(--hanko)" />
            <div>
              <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>重設學習進度</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                清除本機紀錄並重新開始
              </div>
            </div>
          </div>
          {confirmReset ? (
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.78rem' }}
                onClick={() => setConfirmReset(false)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{
                  minHeight: 34,
                  padding: '4px 10px',
                  fontSize: '0.78rem',
                  background: 'var(--hanko)',
                  color: '#fff',
                  borderColor: 'var(--hanko)',
                }}
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                }}
              >
                確認清除
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn-secondary"
              style={{ minHeight: 34, padding: '5px 12px', fontSize: '0.8rem' }}
              onClick={() => setConfirmReset(true)}
            >
              重設
            </button>
          )}
        </div>
      </div>

      {/* iOS Add to Home Screen Guide */}
      <div
        className="washi-card"
        style={{
          background: 'var(--surface-subtle)',
          display: 'flex',
          gap: 12,
          alignItems: 'flex-start',
        }}
      >
        <div
          style={{
            width: 38,
            height: 38,
            borderRadius: 12,
            background: 'var(--surface-card)',
            border: '1px solid var(--border-hairline)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            color: 'var(--sakura-deep)',
          }}
        >
          <Smartphone size={19} />
        </div>
        <div>
          <div style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: 4 }}>
            iPhone / iPad 全螢幕使用小技巧
          </div>
          <p
            style={{
              margin: 0,
              fontSize: '0.8rem',
              color: 'var(--ink-secondary)',
              lineHeight: 1.55,
            }}
          >
            在 Safari 開啟春假名後，點選下方工具列的「分享」圖示{' '}
            <Share size={13} style={{ verticalAlign: '-2px' }} /> → 選擇「加入主畫面」，就能像原生 iOS App 一樣隨時滑開學五十音！
          </p>
        </div>
      </div>

      {/* Version History Card */}
      <section
        id="version-history-card"
        className="washi-card"
        style={{ marginTop: 16 }}
        aria-label="版本紀錄"
      >
        <button
          type="button"
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
          onClick={() => {
            playTapSfx(state.settings.soundEffects);
            setShowAllVersions((v) => !v);
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <History size={16} color="var(--sakura-deep)" />
            <span style={{ fontSize: '0.92rem', fontWeight: 700 }}>
              版本紀錄（{APP_VERSION}）
            </span>
          </div>
          {showAllVersions ? (
            <ChevronUp size={18} color="var(--ink-muted)" />
          ) : (
            <ChevronDown size={18} color="var(--ink-muted)" />
          )}
        </button>

        {showAllVersions && (
          <div className="version-list">
            {VERSION_HISTORY.map((rel, idx) => (
              <div
                key={rel.version}
                className={`version-entry ${idx === 0 ? 'latest' : ''}`}
              >
                <div className="version-header">
                  <span className="version-tag">
                    {rel.version}
                    {idx === 0 ? ' · 最新' : ''}
                  </span>
                  <span className="version-date">{rel.date}</span>
                </div>
                <p className="version-title">{rel.title}</p>
                <ul className="version-bullets">
                  {rel.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <p
        style={{
          textAlign: 'center',
          fontSize: '0.72rem',
          color: 'var(--ink-muted)',
          margin: '14px 0 0',
        }}
      >
        日語發音採用自然人聲語音 · 筆順資料來源 KanjiVG（CC BY-SA 3.0）
      </p>
    </div>
  );
};
