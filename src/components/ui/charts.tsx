import { useId } from "react";
import { cn } from "@/lib/utils";

export function BarChart({
  data,
  height = 200,
  valueLabel = "donations",
  className,
  ariaLabel = "Bar chart",
  summary,
}: {
  data: { label: string; value: number; secondary?: number }[];
  height?: number;
  valueLabel?: string;
  className?: string;
  ariaLabel?: string;
  summary?: string;
}) {
  const max = Math.max(...data.flatMap((item) => [item.value, item.secondary ?? 0]), 1);
  const summaryText =
    summary ??
    data
      .map((item) =>
        item.secondary !== undefined
          ? `${item.label}: ${item.value}, ${item.secondary} ${valueLabel}`
          : `${item.label}: ${item.value}`
      )
      .join(". ");

  return (
    <div className={cn("w-full", className)}>
      <p className="sr-only">{ariaLabel}. {summaryText}</p>
      <div className="flex items-end gap-2 sm:gap-3" style={{ height }}>
        {data.map((item) => {
          const itemLabel =
            item.secondary !== undefined
              ? `${item.label}: ${item.value}, secondary ${item.secondary} ${valueLabel}`
              : `${item.label}: ${item.value}`;
          return (
            <div key={item.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
              <div
                className="group relative flex h-full w-full items-end justify-center gap-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                tabIndex={0}
                role="img"
                aria-label={itemLabel}
              >
                {item.secondary !== undefined ? (
                  <div
                    className="w-1/2 max-w-[18px] rounded-t-md border border-[#AFC8BA] bg-[#C9E0D2]"
                    style={{ height: `${(item.secondary / max) * 100}%` }}
                    aria-hidden="true"
                  />
                ) : null}
                <div
                  className="w-1/2 max-w-[26px] rounded-t-md bg-primary transition-all group-hover:bg-secondary group-focus-visible:bg-secondary"
                  style={{ height: `${(item.value / max) * 100}%` }}
                  aria-hidden="true"
                />
                <span className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-1.5 py-0.5 text-caption text-white group-hover:block group-focus-visible:block">
                  {item.secondary !== undefined ? `${item.value} / ${item.secondary} ${valueLabel}` : item.value}
                </span>
              </div>
              <span className="text-caption text-muted" aria-hidden="true">{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AreaChart({
  data,
  height = 180,
  ariaLabel = "Trend chart",
  summary,
}: {
  data: { label: string; value: number }[];
  height?: number;
  ariaLabel?: string;
  summary?: string;
}) {
  const uid = useId();
  const gradientId = `area-fill-${uid.replace(/:/g, "")}`;
  const titleId = `area-title-${uid.replace(/:/g, "")}`;
  const descId = `area-desc-${uid.replace(/:/g, "")}`;
  const width = 560;
  const max = Math.max(...data.map((item) => item.value), 1);
  const min = Math.min(...data.map((item) => item.value), 0);
  const points = data.map((item, index) => {
    const x = (index / Math.max(1, data.length - 1)) * width;
    const y = height - ((item.value - min) / Math.max(1, max - min)) * (height - 24) - 12;
    return { x, y, ...item };
  });
  const line = points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`).join(" ");
  const area = `${line} L${width},${height} L0,${height} Z`;
  const summaryText = summary ?? data.map((item) => `${item.label}: ${item.value}`).join(". ");

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        role="img"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <title id={titleId}>{ariaLabel}</title>
        <desc id={descId}>{summaryText}</desc>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B8062" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#3B8062" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((ratio) => (
          <line
            key={ratio}
            x1="0"
            x2={width}
            y1={height * ratio}
            y2={height * ratio}
            stroke="#E4EBE6"
            strokeDasharray="4 4"
          />
        ))}
        <path d={area} fill={`url(#${gradientId})`} />
        <path d={line} fill="none" stroke="#245C45" strokeWidth="2.5" strokeLinecap="round" />
        {points.map((point) => (
          <circle key={point.label} cx={point.x} cy={point.y} r="3.5" fill="#245C45" stroke="white" strokeWidth="2" />
        ))}
      </svg>
      <div className="mt-2 flex justify-between" aria-hidden="true">
        {data.map((item) => (
          <span key={item.label} className="text-caption text-muted">
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function DonutChart({
  data,
  size = 176,
  centerLabel,
  centerValue,
  ariaLabel = "Distribution chart",
  summary,
}: {
  data: { name: string; value: number; color: string }[];
  size?: number;
  centerLabel?: string;
  centerValue?: string;
  ariaLabel?: string;
  summary?: string;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0) || 1;
  let cumulative = 0;
  const stops = data
    .map((item) => {
      const start = (cumulative / total) * 100;
      cumulative += item.value;
      const end = (cumulative / total) * 100;
      return `${item.color} ${start}% ${end}%`;
    })
    .join(", ");
  const centerText = [centerValue, centerLabel].filter(Boolean).join(" ");
  const summaryText =
    summary ?? [centerText, ...data.map((item) => `${item.name}: ${item.value}%`)].filter(Boolean).join(". ");

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="relative grid shrink-0 place-items-center rounded-full" style={{ width: size, height: size, background: `conic-gradient(${stops})` }} aria-hidden="true">
        <div className="grid h-[68%] w-[68%] place-items-center rounded-full bg-white text-center">
          <div>
            <p className="text-[22px] font-bold leading-none text-ink">{centerValue}</p>
            <p className="mt-1 text-caption text-muted">{centerLabel}</p>
          </div>
        </div>
      </div>
      <div className="w-full">
        <p className="sr-only">
          {ariaLabel}
          {summaryText ? `. ${summaryText}` : ""}
        </p>
        <ul className="grid w-full grid-cols-1 gap-2 sm:grid-cols-1" aria-hidden="true">
          {data.map((item) => (
            <li key={item.name} className="flex items-center justify-between gap-2 text-small">
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: item.color }} aria-hidden="true" />
                <span className="truncate text-muted">{item.name}</span>
              </span>
              <span className="font-semibold text-ink">{item.value}%</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function ProgressBar({
  value,
  max = 100,
  color = "#245C45",
  label,
  showValue = true,
  ariaLabel,
}: {
  value: number;
  max?: number;
  color?: string;
  label?: string;
  showValue?: boolean;
  ariaLabel?: string;
}) {
  const safeMax = max > 0 ? max : 1;
  const clampedValue = Math.min(Math.max(value, 0), safeMax);
  const percentage = Math.round((clampedValue / safeMax) * 100);
  const name = ariaLabel ?? label ?? "Progress";

  return (
    <div>
      {(label || showValue) && (
        <div className="mb-1.5 flex items-center justify-between gap-3 text-caption">
          <span className="text-muted">{label}</span>
          {showValue ? <span className="font-semibold text-ink">{percentage}%</span> : null}
        </div>
      )}
      <div
        className="h-2 overflow-hidden rounded-full bg-[#E8EEEA]"
        role="progressbar"
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={clampedValue}
      >
        <div className="h-full rounded-full transition-all" style={{ width: `${percentage}%`, background: color }} />
      </div>
    </div>
  );
}