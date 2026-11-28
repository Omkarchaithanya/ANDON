/**
 * @file hf/Widgets.tsx
 * @description Hyperfab-style composite widgets: the top timeline rail (here: discovery pipeline
 * stages), the "work flow time curve" chart (here: recorded review decisions per day) and the
 * collapsible device list grouped by zone.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, IconName } from './Primitives';
import { Tone } from '../../lib/status';

/* ── Stage rail ─────────────────────────────────────────────── */
export interface Stage { name: string; detail: string; done: boolean; tone?: Tone }
export const StageRail: React.FC<{
  contextLabel: string; contextValue: string; stages: Stage[]; busy?: boolean;
  actionLabel: string; onAction?: () => void; actionDisabled?: boolean; secondary?: React.ReactNode;
}> = ({ contextLabel, contextValue, stages, busy, actionLabel, onAction, actionDisabled, secondary }) => {
  const lastDone = stages.reduce((acc, s, i) => (s.done ? i : acc), -1);
  return (
    <div className="hf-rail" aria-busy={busy}>
      <div className="hf-rail__context"><small>{contextLabel}</small><strong>{contextValue}</strong></div>
      <ol className="hf-rail__track" aria-label="Discovery pipeline stages">
        {lastDone >= 0 && <span className="hf-rail__window" style={{ left: 0, width: `${((lastDone + 1) / stages.length) * 100}%` }} aria-hidden="true" />}
        {stages.map((s, i) => (
          <li key={s.name} className={`${s.done ? 'is-done' : ''} ${busy && i === lastDone + 1 ? 'is-active' : ''}`}>
            <i className={`hf-rail__mark hf-tone-${s.tone || (s.done ? 'ok' : 'unknown')}`} />
            <strong>{String(i + 1).padStart(2, '0')} {s.name}</strong>
            <small>{s.detail}</small>
          </li>
        ))}
      </ol>
      <div className="hf-rail__actions">
        {secondary}
        <button type="button" className="hf-ai-btn" onClick={onAction} disabled={actionDisabled} title={actionLabel}>
          <Icon name="sparkle" size={18} /><span>{busy ? 'Checking…' : actionLabel}</span>
        </button>
      </div>
    </div>
  );
};

/* ── Activity chart ─────────────────────────────────────────── */
export interface ActivityRecord { timestamp?: string; coverageResult?: string }
const RANGES = [7, 14, 30] as const;
export const ActivityChart: React.FC<{ records: ActivityRecord[]; loading?: boolean }> = ({ records, loading }) => {
  const [range, setRange] = useState<(typeof RANGES)[number]>(14);
  const [hover, setHover] = useState<number | null>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const [plotWidth, setPlotWidth] = useState(640);
  useEffect(() => {
    const el = plotRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(entries => {
      const w = Math.round(entries[0]?.contentRect.width || 0);
      if (w > 0) setPlotWidth(Math.max(320, w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const days = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const buckets = Array.from({ length: range }, (_, i) => {
      const d = new Date(today); d.setDate(today.getDate() - (range - 1 - i));
      return { date: d, gap: 0, covered: 0, unknown: 0 };
    });
    for (const r of records) {
      if (!r.timestamp) continue;
      const t = new Date(r.timestamp); t.setHours(0, 0, 0, 0);
      const idx = Math.round((t.getTime() - buckets[0].date.getTime()) / 86400000);
      if (idx < 0 || idx >= range) continue;
      const k = (r.coverageResult || '').toLowerCase();
      if (k === 'gap') buckets[idx].gap++; else if (k === 'covered') buckets[idx].covered++; else buckets[idx].unknown++;
    }
    return buckets;
  }, [records, range]);
  const max = Math.max(4, ...days.map(d => d.gap + d.covered + d.unknown));
  const W = plotWidth, H = 220, L = 30, B = 24, plotW = W - L - 8, plotH = H - B - 10;
  const bw = plotW / days.length;
  const yOf = (v: number) => 10 + plotH - (v / max) * plotH;
  let cumulative = 0;
  const total = days.reduce((s, d) => s + d.gap + d.covered + d.unknown, 0);
  const line = days.map((d, i) => { cumulative += d.gap + d.covered + d.unknown; return { x: L + bw * i + bw / 2, y: yOf((cumulative / Math.max(1, total)) * max) }; });
  const h = hover !== null ? days[hover] : null;
  return (
    <div className="hf-chart">
      <div className="hf-chart__bar">
        <span className="hf-legend"><span><i className="hf-sw hf-sw--ok" />Covered</span><span><i className="hf-sw hf-sw--crit" />Gap</span><span><i className="hf-sw hf-sw--unknown" />Unknown</span><span><i className="hf-sw hf-sw--line" />Cumulative share</span></span>
        <div className="hf-seg" role="group" aria-label="Chart range">{RANGES.map(r => <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{r}d</button>)}</div>
      </div>
      <div className="hf-chart__plot" ref={plotRef}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Recorded review decisions per day for the last ${range} days`} onMouseLeave={() => setHover(null)}>
          <defs><pattern id="hf-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#6ee04a" strokeOpacity=".22" strokeWidth="2" /></pattern></defs>
          {[0, 0.25, 0.5, 0.75, 1].map(f => <g key={f}><line x1={L} x2={W - 8} y1={yOf(max * f)} y2={yOf(max * f)} className="hf-chart__grid" /><text x={L - 6} y={yOf(max * f) + 3} textAnchor="end" className="hf-chart__axis">{Math.round(max * f)}</text></g>)}
          {total > 0 && <path d={`M${line[0].x} ${yOf(0)} ${line.map(p => `L${p.x} ${p.y}`).join(' ')} L${line[line.length - 1].x} ${yOf(0)} Z`} fill="url(#hf-hatch)" />}
          {total > 0 && <path d={line.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ')} className="hf-chart__line" />}
          {days.map((d, i) => {
            const w = Math.min(bw * 0.56, 26), x = L + bw * i + (bw - w) / 2;
            let y = yOf(0);
            const seg = (v: number, cls: string) => { if (!v) return null; const hgt = (v / max) * plotH; y -= hgt; return <rect key={cls} x={x} y={y} width={w} height={hgt} rx="1.5" className={cls} />; };
            return <g key={i} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${d.date.toLocaleDateString()}: ${d.covered} covered, ${d.gap} gap, ${d.unknown} unknown`}>
              <rect x={L + bw * i} y={10} width={bw} height={plotH} fill="transparent" />
              {seg(d.covered, 'hf-bar--ok')}{seg(d.gap, 'hf-bar--crit')}{seg(d.unknown, 'hf-bar--unknown')}
              {(i % Math.ceil(days.length / 8) === 0 || i === days.length - 1) && <text x={L + bw * i + bw / 2} y={H - 6} textAnchor="middle" className="hf-chart__axis">{d.date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</text>}
            </g>;
          })}
          {hover !== null && <line x1={L + bw * hover + bw / 2} x2={L + bw * hover + bw / 2} y1={10} y2={yOf(0)} className="hf-chart__cursor" />}
        </svg>
        {h && hover !== null && <div className="hf-chart__tip" style={{ left: `${Math.min(78, ((L + bw * hover + bw / 2) / W) * 100)}%` }}>
          <strong>{h.gap + h.covered + h.unknown}</strong>{h.gap > 0 && <span className="hf-tip-gap"><Icon name="alert" size={12} /> {h.gap}</span>}
          <small>{h.date.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}</small>
        </div>}
        {!loading && total === 0 && <div className="hf-chart__empty">No review decisions recorded in this period.</div>}
        {loading && <div className="hf-chart__empty">Loading decision ledger…</div>}
      </div>
    </div>
  );
};

/* ── Device accordion ───────────────────────────────────────── */
export interface DeviceRow { key: string; title: string; subtitle?: string; tone: Tone; badge?: string }
export const DeviceAccordion: React.FC<{ groups: Array<{ name: string; icon?: IconName; rows: DeviceRow[] }>; selectedKey?: string; onSelect?: (key: string) => void; empty: string }> = ({ groups, selectedKey, onSelect, empty }) => {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  if (!groups.length) return <p className="hf-empty">{empty}</p>;
  return (
    <div className="hf-accordion">
      {groups.map(g => {
        const open = !closed[g.name];
        return <div key={g.name} className={`hf-accordion__group ${open ? 'is-open' : ''}`}>
          <button type="button" className="hf-accordion__head" aria-expanded={open} onClick={() => setClosed(c => ({ ...c, [g.name]: open }))}>
            <span className="hf-accordion__icon"><Icon name={g.icon || 'layers'} size={14} /></span>
            <span>{g.name}</span><b>{g.rows.length}</b>
            <Icon name="chevron" size={16} className="hf-accordion__chev" />
          </button>
          {open && <ul>{g.rows.map(r => (
            <li key={r.key}>
              <button type="button" className={`hf-device hf-device--${r.tone} ${r.key === selectedKey ? 'is-selected' : ''}`} aria-pressed={r.key === selectedKey} onClick={() => onSelect?.(r.key)}>
                <span className="hf-device__glyph"><Icon name="robot" size={16} /></span>
                <span className="hf-device__text"><strong>{r.title}</strong>{r.subtitle && <small>{r.subtitle}</small>}</span>
                {r.badge && <span className={`hf-badge hf-tone-${r.tone}`}>{r.badge}</span>}
                <Icon name="chevron" size={14} className="hf-device__chev" />
              </button>
            </li>
          ))}</ul>}
        </div>;
      })}
    </div>
  );
};

/* ── Alert toast ────────────────────────────────────────────── */
export const AlertToast: React.FC<{ tone?: 'crit' | 'warn'; title: string; children?: React.ReactNode; action?: React.ReactNode }> = ({ tone = 'crit', title, children, action }) => (
  <div className={`hf-toast hf-toast--${tone}`} role="alert">
    <span className="hf-toast__bar" />
    <div className="hf-toast__body"><strong>{title}</strong><div className="hf-toast__meta">{children}</div></div>
    {action}
  </div>
);
