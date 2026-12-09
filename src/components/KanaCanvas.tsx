import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Eye, EyeOff, RotateCcw, Undo2 } from 'lucide-react';

interface Point {
  x: number;
  y: number;
}

interface KanaCanvasProps {
  character: string;
  strokeCount?: number;
  onStrokeComplete?: (totalStrokes: number) => void;
  compact?: boolean;
}

export const KanaCanvas: React.FC<KanaCanvasProps> = ({
  character,
  strokeCount,
  onStrokeComplete,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<Point[][]>([]);
  const currentStrokeRef = useRef<Point[] | null>(null);
  const [strokeNum, setStrokeNum] = useState(0);
  const [showGhost, setShowGhost] = useState(true);

  const redraw = useCallback(() => {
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
    ctx.strokeStyle = '#2B2523';
    ctx.lineWidth = compact ? 8 : 11;

    const drawPath = (pts: Point[]) => {
      if (pts.length === 0) return;
      ctx.beginPath();
      if (pts.length === 1) {
        ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fillStyle = '#2B2523';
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

    for (const s of strokesRef.current) {
      drawPath(s);
    }
    if (currentStrokeRef.current) {
      drawPath(currentStrokeRef.current);
    }
  }, [compact]);

  const [prevChar, setPrevChar] = useState(character);
  if (prevChar !== character) {
    setPrevChar(character);
    setStrokeNum(0);
  }

  // Clear canvas bitmap automatically when character changes
  useEffect(() => {
    strokesRef.current = [];
    currentStrokeRef.current = null;
    redraw();
  }, [character, redraw]);

  useEffect(() => {
    const handleResize = () => redraw();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [redraw]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    currentStrokeRef.current = [pt];
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!currentStrokeRef.current) return;
    e.preventDefault();
    const pt = getPoint(e);
    const prev = currentStrokeRef.current[currentStrokeRef.current.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 2.2) {
      currentStrokeRef.current.push(pt);
      redraw();
    }
  };

  const finishStroke = () => {
    if (!currentStrokeRef.current) return;
    strokesRef.current = [...strokesRef.current, currentStrokeRef.current];
    currentStrokeRef.current = null;
    const total = strokesRef.current.length;
    setStrokeNum(total);
    onStrokeComplete?.(total);
    redraw();
  };

  const handleUndo = () => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeNum(strokesRef.current.length);
    redraw();
  };

  const handleClear = () => {
    strokesRef.current = [];
    currentStrokeRef.current = null;
    setStrokeNum(0);
    redraw();
  };

  return (
    <div style={{ width: '100%' }}>
      <div
        className="canvas-wrapper"
        style={compact ? { maxWidth: 224 } : undefined}
      >
        <div className="canvas-grid-guides" />
        {showGhost && (
          <div
            className="canvas-ghost-char"
            style={compact ? { fontSize: '9rem' } : undefined}
            aria-hidden="true"
          >
            {character}
          </div>
        )}
        <canvas
          ref={canvasRef}
          className="kana-draw-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          aria-label={`手寫練習畫布：${character}`}
        />
      </div>

      <div className="canvas-actions">
        <button
          type="button"
          className="btn-secondary"
          onClick={() => setShowGhost((v) => !v)}
          aria-label={showGhost ? '隱藏字帖底稿' : '顯示字帖底稿'}
        >
          {showGhost ? <EyeOff size={16} /> : <Eye size={16} />}
          <span>{showGhost ? '隱藏底稿' : '顯示底稿'}</span>
        </button>

        <button
          type="button"
          className="btn-secondary"
          onClick={handleUndo}
          disabled={strokeNum === 0}
          aria-label="復原上一筆"
        >
          <Undo2 size={16} />
          <span>復原</span>
        </button>

        <button
          type="button"
          className="btn-secondary"
          onClick={handleClear}
          disabled={strokeNum === 0}
          aria-label="清除畫布"
        >
          <RotateCcw size={16} />
          <span>重寫</span>
        </button>
      </div>

      {strokeCount && (
        <p
          style={{
            textAlign: 'center',
            margin: '8px 0 0',
            fontSize: '0.78rem',
            color: 'var(--ink-muted)',
          }}
        >
          參考筆畫數：{strokeCount} 畫 · 已寫 {strokeNum} 筆
        </p>
      )}
    </div>
  );
};
