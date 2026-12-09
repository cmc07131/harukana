import React, { useState } from 'react';
import { Volume2, Snail, X, PenTool, Sparkles, BookOpen } from 'lucide-react';
import {
  type KanaItem,
  type ScriptMode,
  getKanaChar,
  getKanjiOrigin,
  getMnemonic,
} from '../data/kanaData';
import { speakJapanese, playTapSfx } from '../utils/audio';
import { KanaCanvas } from './KanaCanvas';

interface KanaDetailSheetProps {
  item: KanaItem;
  initialScript: ScriptMode;
  soundEffects: boolean;
  onClose: () => void;
}

export const KanaDetailSheet: React.FC<KanaDetailSheetProps> = ({
  item,
  initialScript,
  soundEffects,
  onClose,
}) => {
  const [script, setScript] = useState<ScriptMode>(initialScript);
  const [showWritePad, setShowWritePad] = useState(false);

  const char = getKanaChar(item, script);
  const origin = getKanjiOrigin(item, script);
  const mnemonic = getMnemonic(item, script);
  const strokeCount =
    script === 'hiragana' ? item.strokeCountHira : item.strokeCountKata;

  const handleSpeak = (slow = false) => {
    speakJapanese(char, slow);
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`${char} 假名學習卡`}
    >
      <div className="bottom-sheet">
        <div className="sheet-handle" />

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 14,
          }}
        >
          <div className="segmented-control" style={{ width: 196 }}>
            <button
              type="button"
              className={`segment-btn ${script === 'hiragana' ? 'active sakura' : ''}`}
              style={{ minHeight: 34, padding: '5px 8px', fontSize: '0.82rem' }}
              onClick={() => {
                playTapSfx(soundEffects);
                setScript('hiragana');
              }}
            >
              平假名 {item.hiragana}
            </button>
            <button
              type="button"
              className={`segment-btn ${script === 'katakana' ? 'active matcha' : ''}`}
              style={{ minHeight: 34, padding: '5px 8px', fontSize: '0.82rem' }}
              onClick={() => {
                playTapSfx(soundEffects);
                setScript('katakana');
              }}
            >
              片假名 {item.katakana}
            </button>
          </div>

          <button
            type="button"
            className="icon-circle-btn"
            onClick={onClose}
            aria-label="關閉視窗"
          >
            <X size={18} />
          </button>
        </div>

        <div className="study-card" style={{ padding: '18px 16px' }}>
          {showWritePad ? (
            <div style={{ width: '100%', marginBottom: 12 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 10,
                }}
              >
                <span
                  style={{
                    fontSize: '0.86rem',
                    fontWeight: 700,
                    color: 'var(--ink-secondary)',
                  }}
                >
                  筆順教學：「{char}」({item.romaji})
                </span>
                <button
                  type="button"
                  className="audio-pill"
                  style={{ padding: '6px 11px', fontSize: '0.78rem' }}
                  onClick={() => handleSpeak(false)}
                >
                  <Volume2 size={14} /> 聽發音
                </button>
              </div>
              <KanaCanvas
                character={char}
                strokeCount={strokeCount}
                soundEffects={soundEffects}
                compact
              />
            </div>
          ) : (
            <>
              <button
                type="button"
                className="study-kana-btn"
                style={{ width: 132, height: 132 }}
                onClick={() => handleSpeak(false)}
                aria-label={`播放 ${char} 發音`}
              >
                <span
                  className="study-kana-glyph"
                  style={{ fontSize: '4.6rem' }}
                >
                  {char}
                </span>
              </button>

              <div className="study-romaji-row">
                <span className="study-romaji">{item.romaji}</span>
                <span className="study-zhuyin">{item.zhuyinHint}</span>
              </div>

              <div className="audio-controls-row">
                <button
                  type="button"
                  className="audio-pill"
                  onClick={() => handleSpeak(false)}
                >
                  <Volume2 size={16} /> 標準發音
                </button>
                <button
                  type="button"
                  className="audio-pill slow"
                  onClick={() => handleSpeak(true)}
                >
                  <Snail size={16} /> 慢速聽清楚
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            className="btn-secondary"
            style={{
              width: '100%',
              marginBottom: 14,
              background: showWritePad ? 'var(--surface-subtle)' : 'var(--sakura-soft)',
              color: showWritePad ? 'var(--ink-primary)' : 'var(--sakura-deep)',
              borderColor: showWritePad ? 'var(--border-hairline)' : 'var(--sakura-border)',
            }}
            onClick={() => {
              playTapSfx(soundEffects);
              setShowWritePad((v) => !v);
            }}
          >
            <PenTool size={16} />
            <span>{showWritePad ? '回到假名記憶卡' : '學怎麼寫（筆順動畫＋跟筆教學）'}</span>
          </button>

          <div className="origin-row">
            <div className="hanko-seal" title="漢字由來">
              {origin}
            </div>
            <div>
              <div
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  color: 'var(--hanko)',
                  marginBottom: 3,
                }}
              >
                漢字由來・聯想記憶法
              </div>
              <p className="info-box-text" style={{ fontSize: '0.88rem' }}>
                {mnemonic}
              </p>
            </div>
          </div>

          <div className="info-box">
            <div className="info-box-title">
              <Sparkles size={13} /> 發音小撇步（繁中母語者重點）
            </div>
            <p className="info-box-text">{item.pronunciationTip}</p>
          </div>

          <div className="info-box" style={{ marginBottom: 0 }}>
            <div className="info-box-title">
              <BookOpen size={13} /> 生活實用單字（點擊聽發音）
            </div>
            <div className="word-list">
              {item.words.map((w, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="word-chip"
                  onClick={() => speakJapanese(w.kana, false)}
                >
                  <div className="word-chip-top">
                    <span className="word-kana">
                      {w.kana}
                      {w.kanji ? ` (${w.kanji})` : ''}
                    </span>
                    <Volume2 size={14} color="var(--sakura)" />
                  </div>
                  <span className="word-meaning">
                    {w.meaning} · {w.romaji}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
