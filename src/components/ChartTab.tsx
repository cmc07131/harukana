import React, { useState, useRef, useEffect } from 'react';
import { Volume2, BookOpen, Play, Square } from 'lucide-react';
import {
  SEION_ROWS,
  DAKUON_ROWS,
  type KanaItem,
  type KanaRow,
  type ScriptMode,
  getKanaChar,
  getKanaKey,
} from '../data/kanaData';
import { speakJapanese, stopSpeaking, playTapSfx } from '../utils/audio';

interface ChartTabProps {
  script: ScriptMode;
  mastery: Record<string, number>;
  soundEffects: boolean;
  slowSpeech: boolean;
  onChangeScript: (script: ScriptMode) => void;
  onInspectKana: (item: KanaItem) => void;
}

type ChartCategory = 'hiragana' | 'katakana' | 'dakuon';
type TapAction = 'speak' | 'inspect';

export const ChartTab: React.FC<ChartTabProps> = ({
  script,
  mastery,
  soundEffects,
  slowSpeech,
  onChangeScript,
  onInspectKana,
}) => {
  const [category, setCategory] = useState<ChartCategory>(script);
  const [tapAction, setTapAction] = useState<TapAction>('speak');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [playingRowId, setPlayingRowId] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);

  const effectiveScript: ScriptMode =
    category === 'dakuon' ? script : category;
  const rows: KanaRow[] = category === 'dakuon' ? DAKUON_ROWS : SEION_ROWS;

  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearTimers();
      stopSpeaking();
    };
  }, []);

  const handleTileClick = (item: KanaItem) => {
    clearTimers();
    setPlayingRowId(null);

    if (tapAction === 'speak') {
      const char = getKanaChar(item, effectiveScript);
      setActiveId(item.id);
      speakJapanese(char, slowSpeech);
      const t = window.setTimeout(() => setActiveId(null), 550);
      timersRef.current.push(t);
    } else {
      playTapSfx(soundEffects);
      onInspectKana(item);
    }
  };

  const handlePlayRow = (row: KanaRow) => {
    if (playingRowId === row.id) {
      clearTimers();
      stopSpeaking();
      setPlayingRowId(null);
      setActiveId(null);
      return;
    }

    clearTimers();
    stopSpeaking();
    setPlayingRowId(row.id);

    const stepMs = slowSpeech ? 950 : 720;
    row.items.forEach((item, idx) => {
      const t = window.setTimeout(() => {
        setActiveId(item.id);
        speakJapanese(getKanaChar(item, effectiveScript), slowSpeech);
      }, idx * stepMs);
      timersRef.current.push(t);
    });

    const endT = window.setTimeout(() => {
      setPlayingRowId(null);
      setActiveId(null);
    }, row.items.length * stepMs + 250);
    timersRef.current.push(endT);
  };

  const colHeaders = ['a', 'i', 'u', 'e', 'o'];

  return (
    <div>
      <div className="chart-toolbar">
        <div className="segmented-control">
          <button
            type="button"
            className={`segment-btn ${category === 'hiragana' ? 'active sakura' : ''}`}
            onClick={() => {
              playTapSfx(soundEffects);
              setCategory('hiragana');
              onChangeScript('hiragana');
            }}
          >
            平假名
          </button>
          <button
            type="button"
            className={`segment-btn ${category === 'katakana' ? 'active matcha' : ''}`}
            onClick={() => {
              playTapSfx(soundEffects);
              setCategory('katakana');
              onChangeScript('katakana');
            }}
          >
            片假名
          </button>
          <button
            type="button"
            className={`segment-btn ${category === 'dakuon' ? 'active indigo' : ''}`}
            onClick={() => {
              playTapSfx(soundEffects);
              setCategory('dakuon');
            }}
          >
            濁音・半濁音
          </button>
        </div>

        <div className="chart-mode-bar">
          <div className="mode-chip-group">
            <button
              type="button"
              className={`mode-chip ${tapAction === 'speak' ? 'active' : ''}`}
              onClick={() => {
                playTapSfx(soundEffects);
                setTapAction('speak');
              }}
            >
              <Volume2 size={14} /> 輕點發音
            </button>
            <button
              type="button"
              className={`mode-chip ${tapAction === 'inspect' ? 'active' : ''}`}
              onClick={() => {
                playTapSfx(soundEffects);
                setTapAction('inspect');
              }}
            >
              <BookOpen size={14} /> 看記憶卡
            </button>
          </div>

          <span
            style={{
              fontSize: '0.73rem',
              color: 'var(--ink-muted)',
              paddingRight: 4,
            }}
          >
            綠點 = 已精熟
          </span>
        </div>
      </div>

      <div className="chart-col-headers">
        <span />
        {colHeaders.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>

      <div className="chart-rows">
        {rows.map((row) => {
          const slots: (KanaItem | null)[] = [null, null, null, null, null];
          row.items.forEach((it) => {
            slots[it.colIndex] = it;
          });
          const isPlayingRow = playingRowId === row.id;

          return (
            <div key={row.id} className="chart-row">
              <button
                type="button"
                className={`chart-row-play ${isPlayingRow ? 'playing' : ''}`}
                onClick={() => handlePlayRow(row)}
                aria-label={`連播 ${row.labelHira}`}
                title="連播整行發音"
              >
                {isPlayingRow ? (
                  <Square size={12} fill="currentColor" />
                ) : (
                  <Play size={12} fill="currentColor" />
                )}
                <span>{getKanaChar(row.items[0], effectiveScript)}</span>
              </button>

              {slots.map((item, colIdx) => {
                if (!item) {
                  return <div key={colIdx} className="kana-tile-empty" />;
                }
                const isMastered =
                  (mastery[getKanaKey(item, effectiveScript)] || 0) >= 3;
                const isSpeaking = activeId === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`kana-tile ${isMastered ? 'mastered' : ''} ${isSpeaking ? 'speaking' : ''}`}
                    onClick={() => handleTileClick(item)}
                    aria-label={`${getKanaChar(item, effectiveScript)} ${item.romaji}`}
                  >
                    <span className="char">
                      {getKanaChar(item, effectiveScript)}
                    </span>
                    <span className="romaji">{item.romaji}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
};
