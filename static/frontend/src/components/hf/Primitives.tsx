/**
 * @file hf/Primitives.tsx
 * @description Hyperfab-inspired building blocks: green icon tiles, gauge rings, semicircle
 * progress gauges, KPI tiles and machine-indicator style tiles. Purely presentational —
 * every value shown is passed in from real resolver data by the caller.
 */
import React from 'react';
import { Tone } from '../../lib/status';

/* ── Icons (24px stroke set) ─────────────────────────────────── */
const paths: Record<string, React.ReactNode> = {
  overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  evidence: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>,
  review: <><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /><path d="M3.3 7 12 12l8.7-5M12 22V12" /></>,
  history: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  registry: <><rect x="3" y="3" width="18" height="7" rx="2" /><rect x="3" y="14" width="18" height="7" rx="2" /><path d="M7 6.5h.01M7 17.5h.01" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  robot: <><path d="M5 20h10M8 20v-3l3-4" /><circle cx="11" cy="12" r="2" /><path d="m12.5 10.5 4-4" /><circle cx="17.5" cy="5.5" r="1.5" /><path d="m18.5 7 2 3" /></>,
  map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15M15 6v15" /></>,
  ticket: <><path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" /><path d="M10 9h4M10 13h4" /></>,
  graph: <><circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="8" r="2.5" /><circle cx="9" cy="18" r="2.5" /><path d="m8.3 7 7.4.8M7 8.4l1.4 7.2M16.4 10l-5.6 6.3" /></>,
  queue: <><path d="M4 6h16M4 12h10M4 18h7" /><circle cx="18" cy="16" r="3" /></>,
  chart: <><path d="M3 3v18h18" /><path d="m7 15 4-5 3 3 5-7" /></>,
  bolt: <><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></>,
  sparkle: <><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /><path d="m12 8 1.5 2.5L16 12l-2.5 1.5L12 16l-1.5-2.5L8 12l2.5-1.5z" /></>,
  refresh: <><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8" /><path d="M21 3v5h-5" /></>,
  arrowUpRight: <><path d="M7 17 17 7M8 7h9v9" /></>,
  chevron: <><path d="m6 9 6 6 6-6" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
  alert: <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>,
  quote: <><path d="M7 7h4v4c0 3-1.5 5-4 6M14 7h4v4c0 3-1.5 5-4 6" /></>,
  layers: <><path d="m12 2 10 5-10 5L2 7z" /><path d="m2 17 10 5 10-5M2 12l10 5 10-5" /></>,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
  swap: <><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></>,
  cpu: <><rect x="6" y="6" width="12" height="12" rx="2" /><rect x="9.5" y="9.5" width="5" height="5" /><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  wifiOff: <><path d="m2 2 20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.8M19 12.9a10 10 0 0 0-2.2-1.6M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 11 5" /><path d="M12 20h.01" /></>,
};
export type IconName = keyof typeof paths;
export const Icon: React.FC<{ name: IconName; size?: number; className?: string }> = ({ name, size = 18, className }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
);

/** Bright green square icon tile used in every panel title. */
export const IconTile: React.FC<{ name: IconName; tone?: 'green' | 'blue' | 'orange' }> = ({ name, tone = 'green' }) => (
  <span className={`hf-icon-tile hf-icon-tile--${tone}`}><Icon name={name} size={16} /></span>
);

/** Panel with Hyperfab title row: icon tile + title + optional right-hand meta. */
export const Panel: React.FC<{ icon?: IconName; title: React.ReactNode; meta?: React.ReactNode; className?: string; children: React.ReactNode; id?: string }> = ({ icon, title, meta, className = '', children, id }) => (
  <section className={`hf-panel ${className}`} aria-labelledby={id}>
    <header className="hf-panel__head">
      <h2 id={id}>{icon && <IconTile name={icon} />}<span>{title}</span></h2>
      {meta && <div className="hf-panel__meta">{meta}</div>}
    </header>
    {children}
  </section>
);

/** Circular progress ring. `value` null renders a dashed "unknown" ring. */
export const GaugeRing: React.FC<{ value: number | null; size?: number; tone?: Tone; label?: string; stroke?: number }> = ({ value, size = 36, tone = 'ok', label, stroke = 3 }) => {
  const r = (size - stroke) / 2 - 1;
  const c = 2 * Math.PI * r;
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <span className={`hf-ring hf-tone-${tone}`} style={{ width: size, height: size }} role="img" aria-label={label || (value === null ? 'Not available' : `${pct}%`)}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} className="hf-ring__track" strokeWidth={stroke} strokeDasharray={value === null ? '2 4' : undefined} />
        {value !== null && <circle cx={size / 2} cy={size / 2} r={r} className="hf-ring__bar" strokeWidth={stroke} strokeDasharray={`${(pct / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      </svg>
      <b>{value === null ? '—' : pct}{value !== null && <small>%</small>}</b>
    </span>
  );
};

/** Semicircle gauge, "completed vs planned" style (LP-2 in the reference). */
export const ArcGauge: React.FC<{ done: number | null; total: number | null; doneLabel: string; totalLabel: string }> = ({ done, total, doneLabel, totalLabel }) => {
  const ok = done !== null && total !== null && total > 0;
  const ratio = ok ? Math.min(1, (done as number) / (total as number)) : 0;
  const R = 70, cx = 90, cy = 86;
  const arc = (from: number, to: number) => {
    const a0 = Math.PI * (1 - from), a1 = Math.PI * (1 - to);
    const x0 = cx + R * Math.cos(a0), y0 = cy - R * Math.sin(a0), x1 = cx + R * Math.cos(a1), y1 = cy - R * Math.sin(a1);
    return `M ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y1}`;
  };
  return (
    <div className="hf-arc" role="img" aria-label={ok ? `${done} of ${total} ${doneLabel.toLowerCase()}` : 'Not available'}>
      <svg viewBox="0 0 180 100">
        <path d={arc(0, 1)} className="hf-arc__plan" />
        {ok && ratio > 0 && <path d={arc(0, Math.max(ratio, 0.001))} className="hf-arc__done" />}
        {ok && <circle cx={cx + R * Math.cos(Math.PI * (1 - ratio))} cy={cy - R * Math.sin(Math.PI * (1 - ratio))} r="5" className="hf-arc__knob" />}
      </svg>
      <div className="hf-arc__value"><strong>{ok ? done : '—'}</strong><span>/ {total ?? '—'}</span></div>
      <div className="hf-arc__legend"><span><i className="hf-dot hf-tone-ok" />{doneLabel}</span><span><i className="hf-dot hf-tone-warn" />{totalLabel}</span></div>
    </div>
  );
};

/** KPI tile with corner arrow and trailing icon (Total number of devices style). */
export const KpiTile: React.FC<{ label: string; value: React.ReactNode; unit?: string; icon?: IconName; tone?: Tone; onClick?: () => void; wide?: boolean }> = ({ label, value, unit, icon, tone = 'ok', onClick, wide }) => {
  const body = <>
    <span className="hf-kpi__label">{label}</span>
    <Icon name="arrowUpRight" size={14} className="hf-kpi__arrow" />
    <span className="hf-kpi__value"><strong>{value}</strong>{unit && <small>{unit}</small>}</span>
    {icon && <span className={`hf-kpi__icon hf-tone-${tone}`}><Icon name={icon} size={wide ? 22 : 18} /></span>}
  </>;
  return onClick
    ? <button type="button" className={`hf-kpi ${wide ? 'hf-kpi--wide' : ''}`} onClick={onClick}>{body}</button>
    : <div className={`hf-kpi ${wide ? 'hf-kpi--wide' : ''}`}>{body}</div>;
};

/** Machine-indicator tile: arc ring + coloured icon + label + value. */
export const IndicatorTile: React.FC<{ icon: IconName; label: string; value: React.ReactNode; unit?: string; tone?: Tone; accent?: 'green' | 'orange' | 'blue' | 'yellow' | 'cyan' }> = ({ icon, label, value, unit, tone, accent = 'green' }) => (
  <div className={`hf-indicator ${tone ? `hf-indicator--${tone}` : ''}`}>
    <span className={`hf-indicator__ring hf-accent-${accent}`}><Icon name={icon} size={18} /></span>
    <span className="hf-indicator__text"><small>{label}</small><strong>{value}{unit && <em> {unit}</em>}</strong></span>
  </div>
);

export const StatusPill: React.FC<{ tone: Tone; children: React.ReactNode }> = ({ tone, children }) => (
  <span className={`hf-pill hf-tone-${tone}`}><i className="hf-dot" />{children}</span>
);
