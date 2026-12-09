import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import {
  Eye,
  EyeOff,
  RotateCcw,
  Undo2,
  Play,
  Sparkles,
  CheckCircle2,
  PenTool,
  Snail,
  Compass,
} from 'lucide-react';
import { KANA_STROKES } from '../data/kanaStrokes';
import {
  speakJapanese,
  playStrokeOkSfx,
  playCorrectSfx,
  playWrongSfx,
  playTapSfx,
} from '../utils/audio';

interface Point {
  x: number;
  y: number;
}

type WritingMode = 'guided' | 'demo' | 'free';

interface KanaCanvasProps {
  character: string;
  strokeCount?: number;
  soundEffects?: boolean;
  onStrokeComplete?: (totalStrokes: number) => void;
  compact?: boolean;
  initialMode?: WritingMode;
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export const KanaCanvas: React.FC<KanaCanvasProps> = ({
  character,
  strokeCount,
  soundEffects = true,
  onStrokeComplete,
  compact = false,
  initialMode = 'guided',
}) => {
  const strokeData = KANA_STROKES[character];
  const paths = useMemo(() => strokeData?.paths ?? [], [strokeData]);
  const hasGuidedData = paths.length > 0;

  const [mode, setMode] = useState<WritingMode>(
    hasGuidedData ? initialMode : 'free'
  );
  const [prevChar, setPrevChar] = useState(character);

  // Guided mode state
  const [activeStrokeIdx, setActiveStrokeIdx] = useState(0);
  const [guidedDone, setGuidedDone] = useState(false);
  const [hintText, setHintText] = useState<string | null>(null);
  const [shakeCanvas, setShakeCanvas] = useState(false);

  // Demo mode state
  const [demoSlow, setDemoSlow] = useState(false);
  const [demoRunId, setDemoRunId] = useState(0);
  const [demoStrokeIdx, setDemoStrokeIdx] = useState(0);
  const [demoProgress, setDemoProgress] = useState(0); // 0..1 within current stroke
  const [demoPlaying, setDemoPlaying] = useState(false);
  const [tipPos, setTipPos] = useState<Point | null>(null);
  const [inspectSingleIdx, setInspectSingleIdx] = useState<number | null>(null);

  // Freehand state
  const [showGhost, setShowGhost] = useState(true);
  const [freeStrokeNum, setFreeStrokeNum] = useState(0);

  // Refs for SVG measurement + Canvas drawing
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const freeStrokesRef = useRef<Point[][]>([]);
  const currentUserStrokeRef = useRef<Point[] | null>(null);

  // Computed start/direction metadata for each SVG stroke (in 109x109 coords)
  const [strokeMeta, setStrokeMeta] = useState<
    { start: Point; arrow: Point; angleDeg: number; length: number }[]
  >([]);

  // Reset state synchronously during render when character changes
  if (prevChar !== character) {
    setPrevChar(character);
    setActiveStrokeIdx(0);
    setGuidedDone(false);
    setHintText(null);
    setFreeStrokeNum(0);
    setInspectSingleIdx(null);
    setDemoStrokeIdx(0);
    setDemoProgress(0);
    setDemoRunId((n) => n + 1);
    if (!KANA_STROKES[character]) {
      setMode('free');
    }
  }

  // Measure SVG path geometry whenever character mounts/changes
  useEffect(() => {
    const nextMeta = paths.map((_, idx) => {
      const el = pathRefs.current[idx];
      if (!el) {
        return { start: { x: 54, y: 54 }, arrow: { x: 64, y: 54 }, angleDeg: 0, length: 0 };
      }
      const len = el.getTotalLength();
      const startPt = el.getPointAtLength(0);
      const aheadDist = Math.min(len, Math.max(8, len * 0.28));
      const aheadPt = el.getPointAtLength(aheadDist);
      const angleDeg =
        (Math.atan2(aheadPt.y - startPt.y, aheadPt.x - startPt.x) * 180) /
        Math.PI;
      return {
        start: { x: startPt.x, y: startPt.y },
        arrow: { x: aheadPt.x, y: aheadPt.y },
        angleDeg,
        length: len,
      };
    });
    setStrokeMeta(nextMeta);
  }, [character, paths]);

  // Canvas drawing helper
  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = mode === 'guided' ? '#D46372' : '#2B2523';
    ctx.lineWidth = compact ? 8 : 11;

    const drawPath = (pts: Point[]) => {
      if (pts.length === 0) return;
      ctx.beginPath();
      if (pts.length === 1) {
        ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fillStyle = ctx.strokeStyle as string;
        ctx.fill();
        return;
      }
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    };

    if (mode === 'free') {
      for (const s of freeStrokesRef.current) {
        drawPath(s);
      }
    }
    if (currentUserStrokeRef.current) {
      drawPath(currentUserStrokeRef.current);
    }
  }, [compact, mode]);

  useEffect(() => {
    freeStrokesRef.current = [];
    currentUserStrokeRef.current = null;
    redrawCanvas();
  }, [character, mode, redrawCanvas]);

  useEffect(() => {
    const handleResize = () => redrawCanvas();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [redrawCanvas]);

  // Stroke-order animation loop (for Demo mode OR single-stroke peek)
  useEffect(() => {
    if (mode !== 'demo' || paths.length === 0) {
      return;
    }

    let rafId = 0;
    let cancelled = false;

    const startIdx = inspectSingleIdx !== null ? inspectSingleIdx : 0;
    const endIdx =
      inspectSingleIdx !== null ? inspectSingleIdx : paths.length - 1;

    let currIdx = startIdx;
    let strokeStartTs = performance.now();
    const pauseBetweenMs = demoSlow ? 420 : 260;

    const getStrokeDuration = (idx: number) => {
      const len = pathRefs.current[idx]?.getTotalLength() || 50;
      const base = Math.max(460, Math.min(1350, len * 10.5));
      return demoSlow ? base * 1.65 : base;
    };

    let inPause = false;
    let pauseStartTs = 0;

    const tick = (now: number) => {
      if (cancelled) return;

      if (inPause) {
        if (now - pauseStartTs >= pauseBetweenMs) {
          inPause = false;
          if (currIdx < endIdx) {
            currIdx += 1;
            strokeStartTs = now;
          } else {
            setDemoPlaying(false);
            setTipPos(null);
            return;
          }
        }
        rafId = requestAnimationFrame(tick);
        return;
      }

      setDemoPlaying(true);
      const dur = getStrokeDuration(currIdx);
      const rawT = Math.min(1, (now - strokeStartTs) / dur);
      // Ease in-out cubic for natural calligraphy rhythm
      const eased =
        rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

      setDemoStrokeIdx(currIdx);
      setDemoProgress(eased);

      const el = pathRefs.current[currIdx];
      if (el) {
        const pt = el.getPointAtLength(el.getTotalLength() * eased);
        setTipPos({ x: pt.x, y: pt.y });
      }

      if (rawT >= 1) {
        inPause = true;
        pauseStartTs = now;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [mode, paths, demoRunId, demoSlow, inspectSingleIdx]);

  // Evaluate a user's drawn stroke against target SVG stroke path in 109x109 coordinates
  const validateGuidedStroke = (rawPts: Point[], rect: DOMRect): { ok: boolean; reason?: string } => {
    const el = pathRefs.current[activeStrokeIdx];
    if (!el || rawPts.length === 0) return { ok: false };

    const svgPts = rawPts.map((p) => ({
      x: (p.x / rect.width) * 109,
      y: (p.y / rect.height) * 109,
    }));

    const totalLen = el.getTotalLength();
    const targetStart = el.getPointAtLength(0);
    const targetEnd = el.getPointAtLength(totalLen);
    const userStart = svgPts[0];
    const userEnd = svgPts[svgPts.length - 1];

    // Very short dot/tick strokes (like dakuten ゛ or short tick)
    if (totalLen < 16) {
      const targetMid = el.getPointAtLength(totalLen / 2);
      const minD = Math.min(...svgPts.map((p) => dist(p, targetMid)));
      return minD <= 28
        ? { ok: true }
        : { ok: false, reason: `請在粉色圓點 ${activeStrokeIdx + 1} 的位置輕點一筆！` };
    }

    const startErr = dist(userStart, targetStart);
    const endErr = dist(userEnd, targetEnd);
    const reversedStartErr = dist(userStart, targetEnd);
    const reversedEndErr = dist(userEnd, targetStart);

    // Check reversed direction first (for non-closed paths where start & end are apart)
    const startToEndDist = dist(targetStart, targetEnd);
    if (
      startToEndDist > 18 &&
      reversedStartErr < 24 &&
      reversedEndErr < 28 &&
      startErr > 22
    ) {
      return {
        ok: false,
        reason: `方向相反囉！請從閃爍的圓點 ${activeStrokeIdx + 1} 開始往箭頭方向寫`,
      };
    }

    if (startErr > 30) {
      return {
        ok: false,
        reason: `起筆偏了一點，請從閃爍的圓點 ${activeStrokeIdx + 1} 開始喔！`,
      };
    }

    // Measure average distance from sampled target points to nearest user point
    const samples = 14;
    let sumDist = 0;
    let coveredCount = 0;
    for (let i = 0; i <= samples; i++) {
      const tp = el.getPointAtLength((totalLen * i) / samples);
      let best = Infinity;
      for (const up of svgPts) {
        const d = dist(up, tp);
        if (d < best) best = d;
      }
      sumDist += best;
      if (best <= 24) coveredCount += 1;
    }
    const avgDist = sumDist / (samples + 1);
    const coverage = coveredCount / (samples + 1);

    if (avgDist <= 22 && coverage >= 0.65 && endErr <= 34) {
      return { ok: true };
    }

    if (coverage < 0.55) {
      return {
        ok: false,
        reason: '筆畫還差一點點，沿著粉色虛線把整筆畫完吧！',
      };
    }

    return {
      ok: false,
      reason: '再貼近粉色虛線一點點試試看！',
    };
  };

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode === 'demo' || (mode === 'guided' && guidedDone)) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    currentUserStrokeRef.current = [pt];
    setHintText(null);
    redrawCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!currentUserStrokeRef.current) return;
    e.preventDefault();
    const pt = getPoint(e);
    const prev =
      currentUserStrokeRef.current[currentUserStrokeRef.current.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 2.2) {
      currentUserStrokeRef.current.push(pt);
      redrawCanvas();
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!currentUserStrokeRef.current) return;
    const finishedPts = currentUserStrokeRef.current;
    currentUserStrokeRef.current = null;

    if (mode === 'free') {
      freeStrokesRef.current = [...freeStrokesRef.current, finishedPts];
      const total = freeStrokesRef.current.length;
      setFreeStrokeNum(total);
      onStrokeComplete?.(total);
      redrawCanvas();
      return;
    }

    // Guided mode validation
    const rect = e.currentTarget.getBoundingClientRect();
    const verdict = validateGuidedStroke(finishedPts, rect);
    redrawCanvas();

    if (verdict.ok) {
      const nextIdx = activeStrokeIdx + 1;
      if (nextIdx >= paths.length) {
        setActiveStrokeIdx(paths.length);
        setGuidedDone(true);
        setHintText(null);
        playCorrectSfx(soundEffects);
        speakJapanese(character, false);
        onStrokeComplete?.(paths.length);
      } else {
        setActiveStrokeIdx(nextIdx);
        setHintText(null);
        playStrokeOkSfx(soundEffects, activeStrokeIdx);
      }
    } else {
      playWrongSfx(soundEffects);
      setHintText(verdict.reason || '沿著粉色虛線再試一次喔！');
      setShakeCanvas(true);
      window.setTimeout(() => setShakeCanvas(false), 360);
    }
  };

  const handleResetGuided = () => {
    playTapSfx(soundEffects);
    setActiveStrokeIdx(0);
    setGuidedDone(false);
    setHintText(null);
    redrawCanvas();
  };

  const handleUndoFree = () => {
    if (freeStrokesRef.current.length === 0) return;
    freeStrokesRef.current = freeStrokesRef.current.slice(0, -1);
    setFreeStrokeNum(freeStrokesRef.current.length);
    redrawCanvas();
  };

  const handleClearFree = () => {
    freeStrokesRef.current = [];
    currentUserStrokeRef.current = null;
    setFreeStrokeNum(0);
    redrawCanvas();
  };

  const handleReplayDemo = (singleIdx: number | null = null) => {
    playTapSfx(soundEffects);
    setInspectSingleIdx(singleIdx);
    setMode('demo');
    setDemoRunId((n) => n + 1);
  };

  const totalStrokes = paths.length || strokeCount || 0;
  const activeMeta = strokeMeta[activeStrokeIdx];

  return (
    <div style={{ width: '100%' }}>
      {/* 3-Mode Teaching Switcher */}
      {hasGuidedData && (
        <div
          className="segmented-control"
          style={{ marginBottom: 12, maxWidth: compact ? 270 : 320, marginLeft: 'auto', marginRight: 'auto' }}
        >
          <button
            type="button"
            className={`segment-btn ${mode === 'guided' ? 'active sakura' : ''}`}
            style={{ minHeight: 34, fontSize: '0.78rem', padding: '5px 6px' }}
            onClick={() => {
              playTapSfx(soundEffects);
              setMode('guided');
            }}
          >
            <Compass size={13} /> 跟筆教學
          </button>
          <button
            type="button"
            className={`segment-btn ${mode === 'demo' ? 'active matcha' : ''}`}
            style={{ minHeight: 34, fontSize: '0.78rem', padding: '5px 6px' }}
            onClick={() => handleReplayDemo(null)}
          >
            <Play size={13} /> 看筆順動畫
          </button>
          <button
            type="button"
            className={`segment-btn ${mode === 'free' ? 'active indigo' : ''}`}
            style={{ minHeight: 34, fontSize: '0.78rem', padding: '5px 6px' }}
            onClick={() => {
              playTapSfx(soundEffects);
              setMode('free');
            }}
          >
            <PenTool size={13} /> 自由默寫
          </button>
        </div>
      )}

      {/* Guided Step Indicator Pill */}
      {mode === 'guided' && hasGuidedData && (
        <div
          style={{
            textAlign: 'center',
            marginBottom: 8,
            minHeight: 24,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          {guidedDone ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: '0.82rem',
                fontWeight: 700,
                color: 'var(--matcha-deep)',
                background: 'var(--matcha-soft)',
                padding: '3px 12px',
                borderRadius: 99,
              }}
            >
              <CheckCircle2 size={14} /> 太棒了！筆順完全正確！
            </span>
          ) : (
            <span
              style={{
                fontSize: '0.8rem',
                fontWeight: 700,
                color: hintText ? 'var(--hanko)' : 'var(--sakura-deep)',
              }}
            >
              {hintText ||
                `第 ${activeStrokeIdx + 1} 畫 / 共 ${totalStrokes} 畫 — 從粉色圓點 ${activeStrokeIdx + 1} 跟著描寫`}
            </span>
          )}
        </div>
      )}

      {/* Main 田字格 Writing Square */}
      <div
        className={`canvas-wrapper ${shakeCanvas ? 'canvas-shake' : ''}`}
        style={compact ? { maxWidth: 230 } : undefined}
      >
        <div className="canvas-grid-guides" />

        {/* Authentic KanjiVG SVG Stroke Layer */}
        {hasGuidedData ? (
          <svg
            viewBox="0 0 109 109"
            className="kana-stroke-svg"
            aria-hidden="true"
          >
            {/* Hidden/Base guide paths (always mounted so refs measure accurately) */}
            {paths.map((d, idx) => {
              const showBaseGhost =
                mode === 'demo' ||
                mode === 'guided' ||
                (mode === 'free' && showGhost);

              return (
                <path
                  key={`base-${character}-${idx}`}
                  ref={(el) => {
                    pathRefs.current[idx] = el;
                  }}
                  d={d}
                  fill="none"
                  stroke={
                    showBaseGhost
                      ? 'rgba(130, 108, 92, 0.16)'
                      : 'transparent'
                  }
                  strokeWidth="6.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}

            {/* DEMO MODE: animated strokes + moving sakura brush tip + numbers */}
            {mode === 'demo' &&
              paths.map((d, idx) => {
                const isSingleMode = inspectSingleIdx !== null;
                if (isSingleMode && idx !== inspectSingleIdx) return null;

                const isDone = idx < demoStrokeIdx;
                const isCurrent = idx === demoStrokeIdx;
                const progress = isDone ? 1 : isCurrent ? demoProgress : 0;
                if (progress <= 0) return null;

                return (
                  <path
                    key={`demo-${character}-${idx}`}
                    d={d}
                    fill="none"
                    stroke={isCurrent ? '#D46372' : '#2B2523'}
                    strokeWidth="6.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pathLength={1}
                    strokeDasharray="1"
                    strokeDashoffset={1 - progress}
                  />
                );
              })}

            {mode === 'demo' &&
              strokeMeta.map((m, idx) => {
                if (inspectSingleIdx !== null && idx !== inspectSingleIdx) {
                  return null;
                }
                const isCurrent = idx === demoStrokeIdx;
                return (
                  <g
                    key={`num-${idx}`}
                    transform={`translate(${m.start.x}, ${m.start.y})`}
                  >
                    <circle
                      r={isCurrent ? 6.2 : 5}
                      fill={isCurrent ? '#D46372' : '#C24B44'}
                      opacity={isCurrent ? 1 : 0.72}
                    />
                    <text
                      y="2.4"
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="7"
                      fontWeight="800"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      {idx + 1}
                    </text>
                  </g>
                );
              })}

            {mode === 'demo' && demoPlaying && tipPos && (
              <circle
                cx={tipPos.x}
                cy={tipPos.y}
                r="4.8"
                fill="#D46372"
                stroke="#FFFDF9"
                strokeWidth="2"
              />
            )}

            {/* GUIDED MODE: Completed strokes in rich sumi ink */}
            {mode === 'guided' &&
              paths.slice(0, activeStrokeIdx).map((d, idx) => (
                <path
                  key={`done-${character}-${idx}`}
                  d={d}
                  fill="none"
                  stroke="#2B2523"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}

            {/* GUIDED MODE: Current active stroke highlight + pulsing start dot + direction arrow */}
            {mode === 'guided' && !guidedDone && paths[activeStrokeIdx] && (
              <>
                <path
                  d={paths[activeStrokeIdx]}
                  fill="none"
                  stroke="rgba(212, 99, 114, 0.55)"
                  strokeWidth="6.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="4 4"
                />
                {activeMeta && (
                  <>
                    {/* Direction chevron along path */}
                    {activeMeta.length >= 16 && (
                      <g
                        transform={`translate(${activeMeta.arrow.x}, ${activeMeta.arrow.y}) rotate(${activeMeta.angleDeg})`}
                      >
                        <path
                          d="M -3.8 -3.5 L 2.2 0 L -3.8 3.5"
                          fill="none"
                          stroke="#B64757"
                          strokeWidth="2.3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    )}

                    {/* Pulsing start ring */}
                    <circle
                      cx={activeMeta.start.x}
                      cy={activeMeta.start.y}
                      r="9.5"
                      fill="rgba(212, 99, 114, 0.22)"
                      className="start-dot-pulse"
                    />
                    <circle
                      cx={activeMeta.start.x}
                      cy={activeMeta.start.y}
                      r="6.2"
                      fill="#D46372"
                      stroke="#FFFDF9"
                      strokeWidth="1.6"
                    />
                    <text
                      x={activeMeta.start.x}
                      y={activeMeta.start.y + 2.4}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="7.2"
                      fontWeight="800"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      {activeStrokeIdx + 1}
                    </text>
                  </>
                )}
              </>
            )}
          </svg>
        ) : (
          showGhost && (
            <div
              className="canvas-ghost-char"
              style={compact ? { fontSize: '9rem' } : undefined}
              aria-hidden="true"
            >
              {character}
            </div>
          )
        )}

        {/* Interactive Pointer Canvas Overlay */}
        <canvas
          ref={canvasRef}
          className="kana-draw-canvas"
          style={{ pointerEvents: mode === 'demo' ? 'none' : 'auto' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          aria-label={`手寫練習畫布：${character}`}
        />
      </div>

      {/* Controls Per Mode */}
      {mode === 'guided' && hasGuidedData && (
        <div className="canvas-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => handleReplayDemo(guidedDone ? null : activeStrokeIdx)}
          >
            <Sparkles size={15} />
            <span>{guidedDone ? '看完整動畫' : `示範第 ${activeStrokeIdx + 1} 畫`}</span>
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleResetGuided}
          >
            <RotateCcw size={15} />
            <span>{guidedDone ? '再寫一次' : '重新跟筆'}</span>
          </button>
        </div>
      )}

      {mode === 'demo' && hasGuidedData && (
        <>
          <div className="canvas-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => handleReplayDemo(null)}
            >
              <Play size={15} />
              <span>全部重播</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={
                demoSlow
                  ? {
                      background: 'var(--matcha-soft)',
                      color: 'var(--matcha-deep)',
                      borderColor: 'var(--matcha-border)',
                    }
                  : undefined
              }
              onClick={() => {
                playTapSfx(soundEffects);
                setDemoSlow((s) => !s);
                setDemoRunId((n) => n + 1);
              }}
            >
              <Snail size={15} />
              <span>{demoSlow ? '慢速中' : '慢速演示'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{
                background: 'var(--sakura-soft)',
                color: 'var(--sakura-deep)',
                borderColor: 'var(--sakura-border)',
              }}
              onClick={() => {
                playTapSfx(soundEffects);
                setInspectSingleIdx(null);
                setMode('guided');
              }}
            >
              <Compass size={15} />
              <span>換我寫寫看</span>
            </button>
          </div>

          {/* Individual stroke step inspector chips */}
          {paths.length > 1 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                flexWrap: 'wrap',
                gap: 6,
                marginTop: 10,
              }}
            >
              {paths.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`filter-chip ${inspectSingleIdx === idx ? 'active' : ''}`}
                  style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                  onClick={() => handleReplayDemo(idx)}
                >
                  第 {idx + 1} 畫
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {mode === 'free' && (
        <>
          <div className="canvas-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowGhost((v) => !v)}
            >
              {showGhost ? <EyeOff size={15} /> : <Eye size={15} />}
              <span>{showGhost ? '隱藏底稿' : '顯示底稿'}</span>
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={handleUndoFree}
              disabled={freeStrokeNum === 0}
            >
              <Undo2 size={15} />
              <span>復原</span>
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={handleClearFree}
              disabled={freeStrokeNum === 0}
            >
              <RotateCcw size={15} />
              <span>重寫</span>
            </button>
          </div>
          {totalStrokes > 0 && (
            <p
              style={{
                textAlign: 'center',
                margin: '8px 0 0',
                fontSize: '0.76rem',
                color: 'var(--ink-muted)',
              }}
            >
              標準筆順共 {totalStrokes} 畫 · 已寫 {freeStrokeNum} 筆（隱藏底稿可測驗默寫！）
            </p>
          )}
        </>
      )}
    </div>
  );
};
