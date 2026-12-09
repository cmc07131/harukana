import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Headphones,
  Shuffle,
  Timer,
  PenTool,
  ArrowLeft,
  Volume2,
  Flame,
  Trophy,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  SEION_ROWS,
  ALL_SEION_KANA,
  type KanaItem,
  type ScriptMode,
  getKanaChar,
  getKanaKey,
} from '../data/kanaData';
import {
  speakJapanese,
  playTapSfx,
  playCorrectSfx,
  playWrongSfx,
  playCelebrateSfx,
} from '../utils/audio';
import { KanaCanvas } from './KanaCanvas';

interface PracticeTabProps {
  script: ScriptMode;
  mastery: Record<string, number>;
  bestSprintScore: number;
  soundEffects: boolean;
  slowSpeech: boolean;
  onChangeScript: (script: ScriptMode) => void;
  onRecordCorrect: (kanaKey: string, boost?: number) => void;
  onRecordMistake: (kanaKey: string) => void;
  onUpdateBestSprint: (score: number) => void;
}

type GameMode = 'hub' | 'listen' | 'match' | 'sprint' | 'write';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface MatchTile {
  uid: string;
  kanaId: string;
  label: string;
  kind: 'hiragana' | 'katakana';
  romaji: string;
}

export const PracticeTab: React.FC<PracticeTabProps> = ({
  script,
  mastery,
  bestSprintScore,
  soundEffects,
  slowSpeech,
  onChangeScript,
  onRecordCorrect,
  onRecordMistake,
  onUpdateBestSprint,
}) => {
  const [mode, setMode] = useState<GameMode>('hub');
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>(['a', 'ka', 'sa']);

  // Pool of characters based on selected rows
  const pool: KanaItem[] = useMemo(() => {
    const items = SEION_ROWS.filter((r) => selectedRowIds.includes(r.id)).flatMap(
      (r) => r.items
    );
    return items.length >= 4 ? items : ALL_SEION_KANA.slice(0, 10);
  }, [selectedRowIds]);

  const toggleRowId = (id: string) => {
    playTapSfx(soundEffects);
    setSelectedRowIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((x) => x !== id);
      }
      return [...prev, id];
    });
  };

  const selectLearnedRows = () => {
    playTapSfx(soundEffects);
    const learned = SEION_ROWS.filter((r) =>
      r.items.some((it) => (mastery[getKanaKey(it, script)] || 0) >= 1)
    ).map((r) => r.id);
    setSelectedRowIds(learned.length > 0 ? learned : ['a', 'ka']);
  };

  const selectAllRows = () => {
    playTapSfx(soundEffects);
    setSelectedRowIds(SEION_ROWS.map((r) => r.id));
  };

  // --- GAME 1 & 3: LISTEN (10 rounds) & SPRINT (60s) ---
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60);
  const [finished, setFinished] = useState(false);
  const [targetItem, setTargetItem] = useState<KanaItem>(ALL_SEION_KANA[0]);
  const [options, setOptions] = useState<KanaItem[]>([]);
  const [pickedId, setPickedId] = useState<string | null>(null);

  const buildNextQuestion = useCallback(
    (sourcePool: KanaItem[], speakNow: boolean) => {
      const target = sourcePool[Math.floor(Math.random() * sourcePool.length)];
      const others = shuffle(
        sourcePool.filter((x) => x.id !== target.id && x.romaji !== target.romaji)
      ).slice(0, 3);
      // Fallback if pool is tiny (e.g. ya row only has 3)
      while (others.length < 3) {
        const extra = ALL_SEION_KANA.find(
          (x) =>
            x.id !== target.id && !others.some((o) => o.id === x.id)
        );
        if (!extra) break;
        others.push(extra);
      }
      setTargetItem(target);
      setOptions(shuffle([target, ...others]));
      setPickedId(null);
      if (speakNow) {
        speakJapanese(getKanaChar(target, script), slowSpeech);
      }
    },
    [script, slowSpeech]
  );

  const startListenGame = () => {
    playTapSfx(soundEffects);
    setMode('listen');
    setRound(1);
    setScore(0);
    setCombo(0);
    setFinished(false);
    buildNextQuestion(pool, true);
  };

  const startSprintGame = () => {
    playTapSfx(soundEffects);
    setMode('sprint');
    setRound(1);
    setScore(0);
    setCombo(0);
    setTimeLeft(60);
    setFinished(false);
    buildNextQuestion(pool, false);
  };

  // Sprint timer
  useEffect(() => {
    if (mode !== 'sprint' || finished) return;
    const id = window.setTimeout(() => {
      if (timeLeft <= 1) {
        setTimeLeft(0);
        setFinished(true);
        onUpdateBestSprint(score);
        playCelebrateSfx(soundEffects);
      } else {
        setTimeLeft((t) => t - 1);
      }
    }, 1000);
    return () => window.clearTimeout(id);
  }, [mode, finished, timeLeft, score, onUpdateBestSprint, soundEffects]);

  const handleAnswerQuiz = (opt: KanaItem) => {
    if (pickedId !== null || finished) return;
    setPickedId(opt.id);
    const right = opt.id === targetItem.id;
    const key = getKanaKey(targetItem, script);

    if (right) {
      playCorrectSfx(soundEffects);
      onRecordCorrect(key, 1);
      const nextScore = score + 1;
      setScore(nextScore);
      setCombo((c) => c + 1);
      if (mode === 'sprint') {
        speakJapanese(getKanaChar(targetItem, script), false);
      }
    } else {
      playWrongSfx(soundEffects);
      onRecordMistake(key);
      setCombo(0);
      speakJapanese(getKanaChar(targetItem, script), slowSpeech);
    }

    const delay = mode === 'sprint' ? (right ? 320 : 700) : right ? 580 : 1050;
    window.setTimeout(() => {
      if (mode === 'listen') {
        if (round >= 10) {
          setFinished(true);
          playCelebrateSfx(soundEffects);
        } else {
          setRound((r) => r + 1);
          buildNextQuestion(pool, true);
        }
      } else if (mode === 'sprint') {
        setRound((r) => r + 1);
        buildNextQuestion(pool, false);
      }
    }, delay);
  };

  // --- GAME 2: HIRAGANA <-> KATAKANA PAIR-UP ---
  const [matchTiles, setMatchTiles] = useState<MatchTile[]>([]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [wrongUids, setWrongUids] = useState<string[]>([]);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);

  const startMatchGame = () => {
    playTapSfx(soundEffects);
    const chosen = shuffle(pool).slice(0, Math.min(6, pool.length));
    const tiles: MatchTile[] = shuffle(
      chosen.flatMap((it) => [
        {
          uid: `h-${it.id}`,
          kanaId: it.id,
          label: it.hiragana,
          kind: 'hiragana' as const,
          romaji: it.romaji,
        },
        {
          uid: `k-${it.id}`,
          kanaId: it.id,
          label: it.katakana,
          kind: 'katakana' as const,
          romaji: it.romaji,
        },
      ])
    );
    setMatchTiles(tiles);
    setSelectedUid(null);
    setWrongUids([]);
    setMatchedIds([]);
    setMoves(0);
    setFinished(false);
    setMode('match');
  };

  const handleTapMatchTile = (tile: MatchTile) => {
    if (matchedIds.includes(tile.kanaId) || wrongUids.length > 0) return;
    if (selectedUid === tile.uid) {
      setSelectedUid(null);
      return;
    }

    speakJapanese(tile.label, false);

    if (!selectedUid) {
      playTapSfx(soundEffects);
      setSelectedUid(tile.uid);
      return;
    }

    const first = matchTiles.find((t) => t.uid === selectedUid);
    if (!first) return;
    setMoves((m) => m + 1);

    if (first.kanaId === tile.kanaId && first.kind !== tile.kind) {
      // Matched!
      playCorrectSfx(soundEffects);
      const nextMatched = [...matchedIds, tile.kanaId];
      setMatchedIds(nextMatched);
      setSelectedUid(null);
      onRecordCorrect(`h:${tile.kanaId}`, 1);
      onRecordCorrect(`k:${tile.kanaId}`, 1);

      const totalPairs = matchTiles.length / 2;
      if (nextMatched.length >= totalPairs) {
        window.setTimeout(() => {
          setFinished(true);
          playCelebrateSfx(soundEffects);
        }, 350);
      }
    } else {
      playWrongSfx(soundEffects);
      setWrongUids([first.uid, tile.uid]);
      setSelectedUid(null);
      window.setTimeout(() => setWrongUids([]), 550);
    }
  };

  // --- GAME 4: FREEHAND SKETCHPAD ---
  const [writeIndex, setWriteIndex] = useState(0);

  const startWriteMode = () => {
    playTapSfx(soundEffects);
    setWriteIndex(0);
    setMode('write');
  };

  // HUB VIEW
  if (mode === 'hub') {
    return (
      <div>
        <div className="segmented-control" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={`segment-btn ${script === 'hiragana' ? 'active sakura' : ''}`}
            onClick={() => {
              playTapSfx(soundEffects);
              onChangeScript('hiragana');
            }}
          >
            練習平假名
          </button>
          <button
            type="button"
            className={`segment-btn ${script === 'katakana' ? 'active matcha' : ''}`}
            onClick={() => {
              playTapSfx(soundEffects);
              onChangeScript('katakana');
            }}
          >
            練習片假名
          </button>
        </div>

        {/* Scope Selector Card */}
        <div className="washi-card" style={{ padding: '14px 16px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 10,
            }}
          >
            <span style={{ fontSize: '0.86rem', fontWeight: 700 }}>
              挑選練習範圍（已選 {pool.length} 字）
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="mode-chip active"
                style={{ padding: '4px 9px', fontSize: '0.73rem' }}
                onClick={selectLearnedRows}
              >
                只練學過的
              </button>
              <button
                type="button"
                className="mode-chip"
                style={{
                  padding: '4px 9px',
                  fontSize: '0.73rem',
                  background: 'var(--surface-subtle)',
                }}
                onClick={selectAllRows}
              >
                全部清音
              </button>
            </div>
          </div>

          <div className="chip-scroll">
            {SEION_ROWS.map((row) => {
              const active = selectedRowIds.includes(row.id);
              return (
                <button
                  key={row.id}
                  type="button"
                  className={`filter-chip ${active ? 'active' : ''}`}
                  onClick={() => toggleRowId(row.id)}
                >
                  {script === 'hiragana' ? row.labelHira : row.labelKata}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 Playable Games */}
        <div className="game-grid">
          <button
            type="button"
            id="btn-game-listen"
            className="game-card"
            onClick={startListenGame}
          >
            <div
              className="game-icon-box"
              style={{ background: 'var(--sakura-soft)', color: 'var(--sakura-deep)' }}
            >
              <Headphones size={22} />
            </div>
            <div>
              <h3>聽音辨字</h3>
              <p>聽日文發音，憑直覺選出正確假名，訓練耳朵反應力！</p>
            </div>
          </button>

          <button
            type="button"
            id="btn-game-match"
            className="game-card"
            onClick={startMatchGame}
          >
            <div
              className="game-icon-box"
              style={{ background: 'var(--matcha-soft)', color: 'var(--matcha-deep)' }}
            >
              <Shuffle size={22} />
            </div>
            <div>
              <h3>平片配對</h3>
              <p>將同音的平假名與片假名配成一對（如 あ ↔ ア），超紓壓！</p>
            </div>
          </button>

          <button
            type="button"
            id="btn-game-sprint"
            className="game-card"
            onClick={startSprintGame}
          >
            <div
              className="game-icon-box"
              style={{ background: 'var(--gold-soft)', color: 'var(--gold)' }}
            >
              <Timer size={22} />
            </div>
            <div>
              <h3>櫻花限時賽</h3>
              <p>
                60 秒快節奏連擊挑戰！目前最高紀錄：{bestSprintScore} 分
              </p>
            </div>
          </button>

          <button
            type="button"
            id="btn-game-write"
            className="game-card"
            onClick={startWriteMode}
          >
            <div
              className="game-icon-box"
              style={{ background: 'var(--indigo-soft)', color: 'var(--indigo)' }}
            >
              <PenTool size={22} />
            </div>
            <div>
              <h3>寫字教室</h3>
              <p>標準筆順動畫、一步步跟筆描寫與默寫測驗，教你寫出漂亮假名！</p>
            </div>
          </button>
        </div>
      </div>
    );
  }

  // ACTIVE GAME HEADER
  const renderGameHeader = (title: string, rightSlot?: React.ReactNode) => (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 14,
      }}
    >
      <button
        type="button"
        className="btn-secondary"
        style={{ minHeight: 38, padding: '6px 12px' }}
        onClick={() => {
          playTapSfx(soundEffects);
          setMode('hub');
        }}
      >
        <ArrowLeft size={16} /> 返回遊戲
      </button>
      <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{title}</span>
      <div>{rightSlot}</div>
    </div>
  );

  // GAME: LISTEN OR SPRINT
  if (mode === 'listen' || mode === 'sprint') {
    if (finished) {
      return (
        <div>
          {renderGameHeader(mode === 'listen' ? '聽音辨字' : '櫻花限時賽')}
          <div className="study-card" style={{ textAlign: 'center', padding: '28px 20px' }}>
            <div
              style={{
                width: 68,
                height: 68,
                borderRadius: '50%',
                background: 'var(--gold-soft)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12,
              }}
            >
              <Trophy size={34} color="var(--gold)" />
            </div>
            <h2 style={{ margin: '0 0 6px', fontFamily: 'var(--font-serif)', fontSize: '1.55rem' }}>
              {mode === 'listen' ? `答對 ${score} / 10 題！` : `60 秒拿下 ${score} 分！`}
            </h2>
            <p style={{ margin: '0 0 20px', fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
              {mode === 'sprint'
                ? `歷史最高紀錄：${Math.max(bestSprintScore, score)} 分`
                : score >= 8
                  ? '耳朵超靈敏！假名辨識越來越熟練了！'
                  : '多聽幾次就會自然記起來，再來一局吧！'}
            </p>
            <div style={{ display: 'flex', gap: 10, width: '100%' }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ flex: 1 }}
                onClick={() => setMode('hub')}
              >
                換個遊戲
              </button>
              <button
                type="button"
                className="btn-primary"
                style={{ flex: 1 }}
                onClick={mode === 'listen' ? startListenGame : startSprintGame}
              >
                <RotateCcw size={16} /> 再玩一次
              </button>
            </div>
          </div>
        </div>
      );
    }

    const targetChar = getKanaChar(targetItem, script);

    return (
      <div>
        {renderGameHeader(
          mode === 'listen' ? `聽音辨字 ${round}/10` : '櫻花限時賽',
          mode === 'sprint' ? (
            <span
              className="streak-pill"
              style={{
                color: timeLeft <= 10 ? 'var(--hanko)' : 'var(--sakura-deep)',
              }}
            >
              <Timer size={14} /> {timeLeft}s
            </span>
          ) : (
            <span className="streak-pill">得分 {score}</span>
          )
        )}

        <div className="study-card">
          <div
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
              {mode === 'listen' ? '聽聲音選出假名' : '快速選出對應的假名'}
            </span>
            {combo >= 2 && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: 'var(--gold)',
                  background: 'var(--gold-soft)',
                  padding: '3px 9px',
                  borderRadius: 99,
                }}
              >
                <Flame size={14} /> {combo} 連擊
              </span>
            )}
          </div>

          {mode === 'listen' ? (
            <button
              type="button"
              className="study-kana-btn bloom-anim"
              style={{
                width: 118,
                height: 118,
                background: 'var(--sakura-soft)',
                borderColor: 'var(--sakura-border)',
              }}
              onClick={() => speakJapanese(targetChar, slowSpeech)}
              aria-label="再聽一次"
            >
              <Volume2 size={42} color="var(--sakura-deep)" />
            </button>
          ) : (
            <div style={{ textAlign: 'center', padding: '12px 0' }}>
              <div
                style={{
                  fontFamily: 'var(--font-latin)',
                  fontSize: '3.1rem',
                  fontWeight: 800,
                  color: 'var(--sakura-deep)',
                  lineHeight: 1.1,
                }}
              >
                {targetItem.romaji}
              </div>
              <span className="study-zhuyin" style={{ display: 'inline-block', marginTop: 6 }}>
                {targetItem.zhuyinHint}
              </span>
            </div>
          )}

          <div className="quiz-options-grid">
            {options.map((opt) => {
              let cls = 'quiz-option-btn';
              if (pickedId !== null) {
                if (opt.id === targetItem.id) cls += ' correct';
                else if (pickedId === opt.id) cls += ' wrong';
              }
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={cls}
                  disabled={pickedId !== null}
                  onClick={() => handleAnswerQuiz(opt)}
                >
                  <span className="quiz-option-kana">
                    {getKanaChar(opt, script)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // GAME: HIRAGANA <-> KATAKANA MATCH
  if (mode === 'match') {
    return (
      <div>
        {renderGameHeader(
          '平片假名配對',
          <span className="streak-pill" style={{ color: 'var(--matcha-deep)' }}>
            步數 {moves}
          </span>
        )}

        {finished ? (
          <div className="study-card" style={{ textAlign: 'center', padding: '28px 20px' }}>
            <div
              style={{
                width: 68,
                height: 68,
                borderRadius: '50%',
                background: 'var(--matcha-soft)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12,
              }}
            >
              <Trophy size={34} color="var(--matcha-deep)" />
            </div>
            <h2 style={{ margin: '0 0 6px', fontFamily: 'var(--font-serif)', fontSize: '1.55rem' }}>
              全部配對完成！
            </h2>
            <p style={{ margin: '0 0 20px', fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
              總共只用了 {moves} 步就配對完 {matchTiles.length / 2} 組平片假名！
            </p>
            <div style={{ display: 'flex', gap: 10, width: '100%' }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ flex: 1 }}
                onClick={() => setMode('hub')}
              >
                返回遊戲
              </button>
              <button
                type="button"
                className="btn-primary matcha"
                style={{ flex: 1 }}
                onClick={startMatchGame}
              >
                <RotateCcw size={16} /> 再配一局
              </button>
            </div>
          </div>
        ) : (
          <div className="washi-card" style={{ padding: 16 }}>
            <p
              style={{
                margin: 0,
                fontSize: '0.84rem',
                color: 'var(--ink-secondary)',
                textAlign: 'center',
              }}
            >
              依序點選讀音相同的「平假名」與「片假名」消除卡片
            </p>

            <div className="match-grid">
              {matchTiles.map((tile) => {
                const isMatched = matchedIds.includes(tile.kanaId);
                const isSelected = selectedUid === tile.uid;
                const isWrong = wrongUids.includes(tile.uid);
                return (
                  <button
                    key={tile.uid}
                    type="button"
                    className={`match-tile ${isMatched ? 'matched' : ''} ${
                      isSelected ? 'selected' : ''
                    } ${isWrong ? 'wrong' : ''}`}
                    onClick={() => handleTapMatchTile(tile)}
                  >
                    <span className="glyph">{tile.label}</span>
                    <span className="tag">
                      {tile.kind === 'hiragana' ? '平' : '片'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // GAME: WRITING CLASSROOM (筆順教學教室)
  const currentWriteItem = pool[writeIndex % pool.length];
  const currentChar = getKanaChar(currentWriteItem, script);
  const currentStrokes =
    script === 'hiragana'
      ? currentWriteItem.strokeCountHira
      : currentWriteItem.strokeCountKata;

  return (
    <div>
      {renderGameHeader(
        '寫字教室・筆順教學',
        <span className="stage-badge">
          {(writeIndex % pool.length) + 1} / {pool.length}
        </span>
      )}

      {/* Quick character selector strip */}
      <div
        className="chip-scroll"
        style={{
          marginBottom: 12,
          flexWrap: 'nowrap',
          overflowX: 'auto',
          paddingBottom: 4,
          WebkitOverflowScrolling: 'touch',
        }}
      >
        {pool.map((item, idx) => {
          const active = idx === writeIndex % pool.length;
          return (
            <button
              key={item.id}
              type="button"
              className={`filter-chip ${active ? 'active' : ''}`}
              style={{
                flexShrink: 0,
                minWidth: 44,
                fontFamily: 'var(--font-kana)',
                fontSize: '1rem',
                padding: '6px 11px',
              }}
              onClick={() => {
                playTapSfx(soundEffects);
                setWriteIndex(idx);
                speakJapanese(getKanaChar(item, script), slowSpeech);
              }}
            >
              {getKanaChar(item, script)}
            </button>
          );
        })}
      </div>

      <div className="study-card">
        <div
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
          }}
        >
          <button
            type="button"
            className="icon-circle-btn"
            onClick={() => {
              playTapSfx(soundEffects);
              setWriteIndex((i) => (i - 1 + pool.length) % pool.length);
            }}
            aria-label="上一個假名"
          >
            <ChevronLeft size={18} />
          </button>

          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>
              <span style={{ fontFamily: 'var(--font-kana)' }}>{currentChar}</span>{' '}
              <span style={{ color: 'var(--sakura-deep)', fontFamily: 'var(--font-latin)' }}>
                {currentWriteItem.romaji}
              </span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              {currentWriteItem.zhuyinHint} · 漢字由來「
              {script === 'hiragana'
                ? currentWriteItem.kanjiOriginHira
                : currentWriteItem.kanjiOriginKata}
              」
            </div>
          </div>

          <button
            type="button"
            className="icon-circle-btn"
            onClick={() => {
              playTapSfx(soundEffects);
              setWriteIndex((i) => (i + 1) % pool.length);
            }}
            aria-label="下一個假名"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <KanaCanvas
          character={currentChar}
          strokeCount={currentStrokes}
          soundEffects={soundEffects}
        />

        <div className="audio-controls-row" style={{ marginTop: 14, marginBottom: 0 }}>
          <button
            type="button"
            className="audio-pill"
            onClick={() => speakJapanese(currentChar, false)}
          >
            <Volume2 size={16} /> 聽標準發音
          </button>
          <button
            type="button"
            className="audio-pill slow"
            onClick={() => speakJapanese(currentChar, true)}
          >
            慢速聽清楚
          </button>
        </div>
      </div>
    </div>
  );
};
