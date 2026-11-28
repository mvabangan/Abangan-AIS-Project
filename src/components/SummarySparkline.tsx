import { useId } from 'react';

interface SummarySparklineProps {
  values: number[];
  tone: 'emerald' | 'slate' | 'amber' | 'rose';
  label: string;
}

const TONE_COLORS: Record<
  SummarySparklineProps['tone'],
  { strokeClass: string; fillHex: string; dotClass: string }
> = {
  emerald: {
    strokeClass: 'stroke-emerald-600 dark:stroke-emerald-400',
    fillHex: '#10b981',
    dotClass: 'fill-emerald-600 dark:fill-emerald-400',
  },
  slate: {
    strokeClass: 'stroke-slate-500 dark:stroke-slate-400',
    fillHex: '#64748b',
    dotClass: 'fill-slate-600 dark:fill-slate-300',
  },
  amber: {
    strokeClass: 'stroke-amber-500 dark:stroke-amber-400',
    fillHex: '#f59e0b',
    dotClass: 'fill-amber-600 dark:fill-amber-400',
  },
  rose: {
    strokeClass: 'stroke-rose-600 dark:stroke-rose-400',
    fillHex: '#e11d48',
    dotClass: 'fill-rose-600 dark:fill-rose-400',
  },
};

export function SummarySparkline({
  values,
  tone,
  label,
}: SummarySparklineProps) {
  const gradientId = useId().replace(/:/g, '');
  const safeValues = values.length >= 2 ? values : [0, 0];
  const width = 92;
  const height = 28;
  const padX = 3;
  const padY = 4;

  const minVal = Math.min(...safeValues);
  const maxVal = Math.max(...safeValues);
  const span = maxVal - minVal;
  const hasVariance = span > 0.001;

  const points = safeValues.map((val, idx) => {
    const x =
      padX + (idx / Math.max(1, safeValues.length - 1)) * (width - padX * 2);
    const normalizedY = hasVariance ? (val - minVal) / span : 0.2;
    const y = height - padY - normalizedY * (height - padY * 2);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
    .join(' ');

  const areaPath = `${linePath} L ${points[points.length - 1].x} ${height} L ${points[0].x} ${height} Z`;
  const lastPt = points[points.length - 1];
  const palette = TONE_COLORS[tone];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-7 w-[92px] shrink-0 overflow-visible"
      role="img"
      aria-label={label}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={palette.fillHex} stopOpacity="0.24" />
          <stop offset="100%" stopColor={palette.fillHex} stopOpacity="0" />
        </linearGradient>
      </defs>

      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={palette.strokeClass}
      />
      <circle
        cx={lastPt.x}
        cy={lastPt.y}
        r="2.4"
        className={palette.dotClass}
      />
    </svg>
  );
}
