import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Volume2,
  Snail,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  BookOpen,
  PenTool,
  Award,
  Flame,
} from 'lucide-react';
import {
  type KanaRow,
  type KanaItem,
  type ScriptMode,
  ALL_SEION_KANA,
  ALL_DAKUON_KANA,
  getKanaChar,
  getKanaKey,
  getKanjiOrigin,
  getMnemonic,
} from '../data/kanaData';
import {
  speakJapanese,
  preloadJapaneseAudio,
  playTapSfx,
  playCorrectSfx,
  playWrongSfx,
  playCelebrateSfx,
} from '../utils/audio';
import { KanaCanvas } from './KanaCanvas';

interface LessonModalProps {
  row: KanaRow;
  script: ScriptMode;
  soundEffects: boolean;
  slowSpeech: boolean;
  onRecordCorrect: (kanaKey: string, boost?: number) => void;
  onRecordMistake: (kanaKey: string) => void;
  onCompleteLesson: (kanaKeys: string[]) => void;
  onClose: () => void;
}

type LessonStage = 'learn' | 'write' | 'quiz' | 'summary';
type QuizType = 'listen_to_kana' | 'kana_to_romaji' | 'romaji_to_kana';

interface QuizQuestion {
  target: KanaItem;
  type: QuizType;
  options: KanaItem[];
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const LessonModal: React.FC<LessonModalProps> = ({
  row,
  script,
  soundEffects,
  slowSpeech,
  onRecordCorrect,
  onRecordMistake,
  onCompleteLesson,
  onClose,
}) => {
  const [stage, setStage] = useState<LessonStage>('learn');
  const [index, setIndex] = useState(0);
  const [wroteOnce, setWroteOnce] = useState(false);

  // Quiz state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);

  const items = row.items;

  // Build 5–6 varied quiz questions covering every character in the row
  const questions: QuizQuestion[] = useMemo(() => {
    const pool = row.isDakuon ? ALL_DAKUON_KANA : ALL_SEION_KANA;
    const types: QuizType[] = ['listen_to_kana', 'kana_to_romaji', 'romaji_to_kana'];
    const baseTargets = shuffle(items);
    // For short rows (3 items like や行/わ行), add 2 extra review questions
    const fullTargets =
      baseTargets.length < 5
        ? [...baseTargets, ...shuffle(items).slice(0, 5 - baseTargets.length)]
        : baseTargets;

    return fullTargets.map((target, idx) => {
      // Distractors: prefer other items in the same row first so learners truly distinguish them!
      const sameRowOthers = shuffle(items.filter((x) => x.id !== target.id));
      const outsideOthers = shuffle(
        pool.filter((x) => x.id !== target.id && x.rowId !== row.id && x.romaji !== target.romaji)
      );
      const distractors = [...sameRowOthers, ...outsideOthers]
        .filter((x, i, arr) => arr.findIndex((y) => y.romaji === x.romaji) === i)
        .slice(0, 3);

      return {
        target,
        type: types[idx % types.length],
        options: shuffle([target, ...distractors]),
      };
    });
  }, [items, row.id, row.isDakuon]);

  const totalSteps = items.length + items.length + questions.length;
  const currentStep =
    stage === 'learn'
      ? index + 1
      : stage === 'write'
        ? items.length + index + 1
        : stage === 'quiz'
          ? items.length * 2 + index + 1
          : totalSteps;

  const progressPct = Math.round((currentStep / totalSteps) * 100);

  // Preload all audio for this row for zero-latency iOS playback
  useEffect(() => {
    const chars = items.map((it) => getKanaChar(it, script));
    const words = items.flatMap((it) => it.words.map((w) => w.kana));
    preloadJapaneseAudio([...chars, ...words], slowSpeech);
  }, [items, script, slowSpeech]);

  // Auto-speak audio on quiz listen step
  useEffect(() => {
    if (stage === 'learn' && items[index]) {
      speakJapanese(getKanaChar(items[index], script), slowSpeech);
    } else if (stage === 'quiz' && questions[index]?.type === 'listen_to_kana') {
      speakJapanese(getKanaChar(questions[index].target, script), slowSpeech);
    }
  }, [stage, index, items, questions, script, slowSpeech]);

  const handleNextLearn = () => {
    playTapSfx(soundEffects);
    if (index < items.length - 1) {
      setIndex(index + 1);
    } else {
      setStage('write');
      setIndex(0);
      setWroteOnce(false);
    }
  };

  const handleNextWrite = () => {
    playTapSfx(soundEffects);
    if (index < items.length - 1) {
      setIndex(index + 1);
      setWroteOnce(false);
    } else {
      setStage('quiz');
      setIndex(0);
      setSelectedId(null);
      setIsCorrect(null);
    }
  };

  const handleSelectOption = (option: KanaItem) => {
    if (selectedId !== null) return;
    const q = questions[index];
    const right = option.id === q.target.id;
    setSelectedId(option.id);
    setIsCorrect(right);

    const key = getKanaKey(q.target, script);
    if (right) {
      playCorrectSfx(soundEffects);
      setCorrectCount((c) => c + 1);
      setCombo((c) => c + 1);
      onRecordCorrect(key, 1);
      if (q.type !== 'listen_to_kana') {
        speakJapanese(getKanaChar(q.target, script), slowSpeech);
      }
    } else {
      playWrongSfx(soundEffects);
      setCombo(0);
      onRecordMistake(key);
      speakJapanese(getKanaChar(q.target, script), slowSpeech);
    }
  };

  const handleNextQuiz = () => {
    playTapSfx(soundEffects);
    if (index < questions.length - 1) {
      setIndex(index + 1);
      setSelectedId(null);
      setIsCorrect(null);
    } else {
      const keys = items.map((it) => getKanaKey(it, script));
      onCompleteLesson(keys);
      playCelebrateSfx(soundEffects);
      setStage('summary');
    }
  };

  const stageLabel =
    stage === 'learn'
      ? `1/3 認識假名 (${index + 1}/${items.length})`
      : stage === 'write'
        ? `2/3 動手描寫 (${index + 1}/${items.length})`
        : stage === 'quiz'
          ? `3/3 隨堂小測驗 (${index + 1}/${questions.length})`
          : '完成課程！';

  return (
    <div className="lesson-overlay" role="dialog" aria-modal="true">
      <div className="lesson-inner">
        <div className="lesson-topbar">
          <button
            type="button"
            className="icon-circle-btn"
            onClick={onClose}
            aria-label="結束課程"
          >
            <X size={18} />
          </button>

          <div className="lesson-progress-track">
            <div
              className={`lesson-progress-fill ${script === 'katakana' ? 'matcha' : ''}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <span className="stage-badge">{stageLabel}</span>
        </div>

        {/* STAGE 1: LEARN */}
        {stage === 'learn' && items[index] && (() => {
          const item = items[index];
          const char = getKanaChar(item, script);
          const origin = getKanjiOrigin(item, script);
          const mnemonic = getMnemonic(item, script);

          return (
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
              <div className="study-card" key={item.id}>
                <button
                  type="button"
                  className="study-kana-btn"
                  onClick={() => speakJapanese(char, false)}
                  aria-label={`點擊發音 ${char}`}
                >
                  <span className="study-kana-glyph">{char}</span>
                </button>

                <div className="study-romaji-row">
                  <span className="study-romaji">{item.romaji}</span>
                  <span className="study-zhuyin">{item.zhuyinHint}</span>
                </div>

                <div className="audio-controls-row">
                  <button
                    type="button"
                    className="audio-pill"
                    onClick={() => speakJapanese(char, false)}
                  >
                    <Volume2 size={16} /> 聽發音
                  </button>
                  <button
                    type="button"
                    className="audio-pill slow"
                    onClick={() => speakJapanese(char, true)}
                  >
                    <Snail size={16} /> 慢速
                  </button>
                </div>

                <div className="origin-row">
                  <div className="hanko-seal">{origin}</div>
                  <div>
                    <div
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        color: 'var(--hanko)',
                        marginBottom: 3,
                      }}
                    >
                      漢字由來・記憶法
                    </div>
                    <p className="info-box-text" style={{ fontSize: '0.88rem' }}>
                      {mnemonic}
                    </p>
                  </div>
                </div>

                <div className="info-box">
                  <div className="info-box-title">
                    <Sparkles size={13} /> 發音小撇步
                  </div>
                  <p className="info-box-text">{item.pronunciationTip}</p>
                </div>

                <div className="info-box" style={{ marginBottom: 0 }}>
                  <div className="info-box-title">
                    <BookOpen size={13} /> 單字例句（點一下聽發音）
                  </div>
                  <div className="word-list">
                    {item.words.map((w, i) => (
                      <button
                        key={i}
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

              <div style={{ marginTop: 'auto', paddingTop: 16 }}>
                <button
                  type="button"
                  className={`btn-primary ${script === 'katakana' ? 'matcha' : ''}`}
                  onClick={handleNextLearn}
                >
                  <span>
                    {index < items.length - 1
                      ? `下一個假名 (${getKanaChar(items[index + 1], script)})`
                      : '進入手寫練習'}
                  </span>
                  <ArrowRight size={18} />
                </button>
              </div>
            </div>
          );
        })()}

        {/* STAGE 2: WRITE */}
        {stage === 'write' && items[index] && (() => {
          const item = items[index];
          const char = getKanaChar(item, script);
          const strokeCount =
            script === 'hiragana' ? item.strokeCountHira : item.strokeCountKata;

          return (
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
              <div className="study-card" key={`write-${item.id}`}>
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 14,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        color: 'var(--sakura-deep)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <PenTool size={14} /> 筆順教學・看動畫或跟著圓點寫
                    </div>
                    <div
                      style={{
                        fontSize: '1.15rem',
                        fontWeight: 700,
                        marginTop: 3,
                      }}
                    >
                      {char} · <span style={{ color: 'var(--sakura-deep)' }}>{item.romaji}</span>{' '}
                      <span style={{ fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
                        ({item.zhuyinHint})
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-circle-btn"
                    onClick={() => speakJapanese(char, slowSpeech)}
                    aria-label="播放發音"
                  >
                    <Volume2 size={18} />
                  </button>
                </div>

                <KanaCanvas
                  character={char}
                  strokeCount={strokeCount}
                  soundEffects={soundEffects}
                  onStrokeComplete={() => setWroteOnce(true)}
                />

                <p
                  style={{
                    margin: '12px 0 0',
                    fontSize: '0.82rem',
                    color: 'var(--ink-secondary)',
                    textAlign: 'center',
                    lineHeight: 1.5,
                  }}
                >
                  小提醒：{getMnemonic(item, script)}
                </p>
              </div>

              <div style={{ marginTop: 'auto', paddingTop: 16 }}>
                <button
                  type="button"
                  className={`btn-primary ${script === 'katakana' ? 'matcha' : ''}`}
                  onClick={handleNextWrite}
                >
                  <span>
                    {wroteOnce
                      ? index < items.length - 1
                        ? '寫得很好！下一個'
                        : '開始隨堂小測驗！'
                      : index < items.length - 1
                        ? '略過，寫下一個'
                        : '直接開始小測驗'}
                  </span>
                  <ArrowRight size={18} />
                </button>
              </div>
            </div>
          );
        })()}

        {/* STAGE 3: QUIZ */}
        {stage === 'quiz' && questions[index] && (() => {
          const q = questions[index];
          const targetChar = getKanaChar(q.target, script);

          return (
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
              <div className="study-card" key={`quiz-${index}`}>
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 12,
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    {q.type === 'listen_to_kana'
                      ? '聽聲音，選出正確的假名'
                      : q.type === 'kana_to_romaji'
                        ? '看假名，選出正確的讀音'
                        : '看讀音，選出正確的假名'}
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
                        padding: '4px 10px',
                        borderRadius: 99,
                      }}
                    >
                      <Flame size={14} /> {combo} 連擊！
                    </span>
                  )}
                </div>

                {q.type === 'listen_to_kana' && (
                  <div style={{ textAlign: 'center', padding: '14px 0' }}>
                    <button
                      type="button"
                      className="study-kana-btn bloom-anim"
                      style={{
                        width: 120,
                        height: 120,
                        margin: '0 auto 10px',
                        background: 'var(--sakura-soft)',
                        borderColor: 'var(--sakura-border)',
                      }}
                      onClick={() => speakJapanese(targetChar, slowSpeech)}
                      aria-label="再聽一次發音"
                    >
                      <Volume2 size={44} color="var(--sakura-deep)" />
                    </button>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                      點擊按鈕可重聽發音
                    </div>
                  </div>
                )}

                {q.type === 'kana_to_romaji' && (
                  <button
                    type="button"
                    className="study-kana-btn"
                    style={{ width: 132, height: 132, marginBottom: 4 }}
                    onClick={() => speakJapanese(targetChar, slowSpeech)}
                  >
                    <span className="study-kana-glyph" style={{ fontSize: '4.6rem' }}>
                      {targetChar}
                    </span>
                  </button>
                )}

                {q.type === 'romaji_to_kana' && (
                  <div style={{ textAlign: 'center', padding: '18px 0 8px' }}>
                    <div
                      style={{
                        fontFamily: 'var(--font-latin)',
                        fontSize: '3.2rem',
                        fontWeight: 800,
                        color: 'var(--sakura-deep)',
                        lineHeight: 1.1,
                      }}
                    >
                      {q.target.romaji}
                    </div>
                    <div style={{ marginTop: 8 }}>
                      <span className="study-zhuyin">{q.target.zhuyinHint}</span>
                    </div>
                  </div>
                )}

                <div className="quiz-options-grid">
                  {q.options.map((opt) => {
                    const isPicked = selectedId === opt.id;
                    const isRightOpt = opt.id === q.target.id;
                    let cls = 'quiz-option-btn';
                    if (selectedId !== null) {
                      if (isRightOpt) cls += ' correct';
                      else if (isPicked && !isRightOpt) cls += ' wrong';
                    }

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={cls}
                        disabled={selectedId !== null}
                        onClick={() => handleSelectOption(opt)}
                      >
                        {q.type === 'kana_to_romaji' ? (
                          <>
                            <span className="quiz-option-romaji">{opt.romaji}</span>
                            <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                              {opt.zhuyinHint}
                            </span>
                          </>
                        ) : (
                          <span className="quiz-option-kana">
                            {getKanaChar(opt, script)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedId !== null && (
                  <div
                    style={{
                      width: '100%',
                      marginTop: 14,
                      padding: '11px 14px',
                      borderRadius: 14,
                      background: isCorrect ? 'var(--matcha-soft)' : 'var(--hanko-soft)',
                      color: isCorrect ? 'var(--matcha-deep)' : 'var(--hanko)',
                      fontSize: '0.88rem',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <span>
                      {isCorrect
                        ? `太棒了！「${targetChar}」就是 ${q.target.romaji}！`
                        : `正解是「${targetChar}」(${q.target.romaji}) — ${getMnemonic(q.target, script)}`}
                    </span>
                  </div>
                )}
              </div>

              <div style={{ marginTop: 'auto', paddingTop: 16 }}>
                <button
                  type="button"
                  className={`btn-primary ${script === 'katakana' ? 'matcha' : ''}`}
                  disabled={selectedId === null}
                  onClick={handleNextQuiz}
                >
                  <span>
                    {index < questions.length - 1 ? '下一題' : '查看學習成果'}
                  </span>
                  <ArrowRight size={18} />
                </button>
              </div>
            </div>
          );
        })()}

        {/* STAGE 4: SUMMARY */}
        {stage === 'summary' && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              justifyContent: 'center',
            }}
          >
            <div className="study-card" style={{ textAlign: 'center', padding: '30px 22px' }}>
              <div
                style={{
                  width: 74,
                  height: 74,
                  borderRadius: '50%',
                  background: 'var(--sakura-soft)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 14,
                }}
              >
                <Award size={38} color="var(--sakura-deep)" />
              </div>

              <h2
                style={{
                  margin: '0 0 6px',
                  fontFamily: 'var(--font-serif)',
                  fontSize: '1.65rem',
                }}
              >
                {script === 'hiragana' ? row.labelHira : row.labelKata} 綻放完成！
              </h2>
              <p
                style={{
                  margin: '0 0 20px',
                  fontSize: '0.92rem',
                  color: 'var(--ink-secondary)',
                }}
              >
                隨堂測驗答對 {correctCount} / {questions.length} 題，這 {items.length} 個假名已開出春櫻花瓣！
              </p>

              <div className="row-kana-preview" style={{ width: '100%', justifyContent: 'center', marginBottom: 22 }}>
                {items.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    className="mini-kana-pill mastered"
                    onClick={() => speakJapanese(getKanaChar(it, script), false)}
                  >
                    <span className="k">{getKanaChar(it, script)}</span>
                    <span className="r">{it.romaji}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="btn-primary matcha"
                onClick={onClose}
              >
                <CheckCircle2 size={18} />
                <span>回到學習旅程</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
