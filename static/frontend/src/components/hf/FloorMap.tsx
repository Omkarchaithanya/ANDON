/**
 * @file hf/FloorMap.tsx
 * @description Isometric "factory floor" view in the Hyperfab style, generated from the
 * Confluence site registry. Zones become floor plates and each registered deployment becomes a
 * pad with a robot glyph, a status chip and an evidence ring.
 *
 * Layout is derived from registry ORDER, not measured coordinates: it is a schematic, never a
 * claim about where equipment physically stands. No telemetry is read or implied.
 */
import React, { useMemo } from 'react';
import { Tone, TONE_LABEL } from '../../lib/status';

export interface FloorItem {
  key: string;
  deployment: string;
  zone: string;
  tone: Tone;
  /** Evidence ring percentage (e.g. share of quoted baseline conditions); null = unknown. */
  ring: number | null;
}

interface FloorMapProps {
  items: FloorItem[];
  selectedKey?: string;
  onSelect?: (key: string) => void;
  emptyMessage: string;
  /** Rich detail card for the selected item (rendered next to its pad). */
  renderDetail?: (item: FloorItem) => React.ReactNode;
  /** Overlay content such as an alert toast. */
  overlay?: React.ReactNode;
  caption?: React.ReactNode;
}

const U = 24; // grid unit in px
const PAD = 3; // pad size in grid units
const GAP = 1.2;
const COLS = 2;
const iso = (x: number, y: number) => ({ x: (x - y) * U * 0.866, y: (x + y) * U * 0.5 });
const poly = (pts: Array<{ x: number; y: number }>) => pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
const rectPts = (x: number, y: number, w: number, d: number) => [iso(x, y), iso(x + w, y), iso(x + w, y + d), iso(x, y + d)];

const TONE_FILL: Record<Tone, string> = { ok: '#6ee04a', warn: '#f5b83d', crit: '#f2683c', unknown: '#8b9a95', idle: '#7fd6c2' };

export const FloorMap: React.FC<FloorMapProps> = ({ items, selectedKey, onSelect, emptyMessage, renderDetail, overlay, caption }) => {
  const layout = useMemo(() => {
    const zones: Array<{ name: string; items: FloorItem[] }> = [];
    for (const item of items) {
      let zone = zones.find(z => z.name === item.zone);
      if (!zone) zones.push(zone = { name: item.zone, items: [] });
      zone.items.push(item);
    }
    const plates: Array<{ name: string; x: number; y: number; w: number; d: number }> = [];
    const pads: Array<{ item: FloorItem; x: number; y: number }> = [];
    let cursorX = 0, cursorY = 0, rowDepth = 0;
    const maxRow = 22;
    for (const zone of zones) {
      const cols = Math.min(COLS, zone.items.length) || 1;
      const rows = Math.ceil(zone.items.length / COLS) || 1;
      const w = cols * (PAD + GAP) + GAP, d = rows * (PAD + GAP) + GAP;
      if (cursorX > 0 && cursorX + w > maxRow) { cursorX = 0; cursorY += rowDepth + 2; rowDepth = 0; }
      plates.push({ name: zone.name, x: cursorX, y: cursorY, w, d });
      zone.items.forEach((item, i) => pads.push({ item, x: cursorX + GAP + (i % COLS) * (PAD + GAP), y: cursorY + GAP + Math.floor(i / COLS) * (PAD + GAP) }));
      cursorX += w + 2;
      rowDepth = Math.max(rowDepth, d);
    }
    const corners = plates.flatMap(p => rectPts(p.x, p.y, p.w, p.d));
    if (!corners.length) corners.push(iso(0, 0), iso(14, 8));
    const minX = Math.min(...corners.map(c => c.x)) - 70, maxX = Math.max(...corners.map(c => c.x)) + 70;
    const minY = Math.min(...corners.map(c => c.y)) - 120, maxY = Math.max(...corners.map(c => c.y)) + 30;
    pads.sort((a, b) => (a.x + a.y) - (b.x + b.y));
    return { plates, pads, box: { x: minX, y: minY, w: maxX - minX, h: maxY - minY } };
  }, [items]);

  const selected = layout.pads.find(p => p.item.key === selectedKey);
  const selCenter = selected ? iso(selected.x + PAD / 2, selected.y + PAD / 2) : null;
  const { box } = layout;

  return (
    <div className="hf-floor">
      <div className="hf-floor__stage">
        <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role="group" aria-label="Registry floor schematic. Layout follows registry order, not physical positions.">
          <defs>
            <pattern id="hf-iso-grid" width={U * 0.866 * 2} height={U} patternUnits="userSpaceOnUse">
              <path d={`M0 ${U / 2} L${U * 0.866} 0 L${U * 1.732} ${U / 2} L${U * 0.866} ${U} Z`} fill="none" stroke="#1d332b" strokeWidth="0.6" />
            </pattern>
            <linearGradient id="hf-arm-ok" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#cdf3e8" /><stop offset="1" stopColor="#6fb9a6" /></linearGradient>
            <linearGradient id="hf-arm-hot" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffc07a" /><stop offset="1" stopColor="#e2701f" /></linearGradient>
            <linearGradient id="hf-arm-dim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a9b5b1" /><stop offset="1" stopColor="#5d6a66" /></linearGradient>
            <radialGradient id="hf-pad-glow"><stop offset="0" stopColor="#6ee04a" stopOpacity=".28" /><stop offset="1" stopColor="#6ee04a" stopOpacity="0" /></radialGradient>
          </defs>
          <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="url(#hf-iso-grid)" />
          {layout.plates.map(p => {
            const front = iso(p.x, p.y + p.d);
            return <g key={p.name} className="hf-plate">
              <polygon points={poly(rectPts(p.x, p.y, p.w, p.d))} />
              <text x={front.x + 6} y={front.y + 16} transform={`rotate(-30 ${front.x + 6} ${front.y + 16})`}>{p.name.toUpperCase()}</text>
            </g>;
          })}
          {layout.pads.map(({ item, x, y }) => {
            const c = iso(x + PAD / 2, y + PAD / 2);
            const isSel = item.key === selectedKey;
            const hot = item.tone === 'crit' || item.tone === 'warn';
            const grad = hot ? 'url(#hf-arm-hot)' : item.tone === 'unknown' ? 'url(#hf-arm-dim)' : 'url(#hf-arm-ok)';
            const label = item.deployment.length > 16 ? item.deployment.slice(0, 15) + '…' : item.deployment;
            const chipW = label.length * 6.6 + 54;
            const ringR = 8, circ = 2 * Math.PI * ringR, pct = item.ring ?? 0;
            const activate = () => onSelect?.(item.key);
            return <g key={item.key} className={`hf-pad hf-pad--${item.tone} ${isSel ? 'is-selected' : ''}`} role="button" tabIndex={0}
              aria-pressed={isSel} aria-label={`${item.deployment} in ${item.zone}: ${TONE_LABEL[item.tone]}`}
              onClick={activate} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); } }}>
              {isSel && <ellipse cx={c.x} cy={c.y} rx={U * 2.4} ry={U * 1.3} fill="url(#hf-pad-glow)" />}
              <polygon className="hf-pad__base" points={poly(rectPts(x, y, PAD, PAD))} />
              <ellipse className="hf-pad__orbit" cx={c.x} cy={c.y} rx={U * 1.05} ry={U * 0.6} stroke={TONE_FILL[item.tone]} />
              {/* stylised arm glyph */}
              <ellipse cx={c.x} cy={c.y} rx="13" ry="6.5" fill="#22302b" stroke="#4f6a60" />
              <path d={`M${c.x - 8} ${c.y} v-14 a8 4 0 0 0 16 0 v14 a8 4 0 0 1 -16 0z`} fill={grad} opacity=".95" />
              <line x1={c.x} y1={c.y - 16} x2={c.x - 11} y2={c.y - 38} stroke={grad} strokeWidth="7" strokeLinecap="round" />
              <circle cx={c.x - 11} cy={c.y - 38} r="5" fill="#1b2723" stroke={grad} strokeWidth="2.5" />
              <line x1={c.x - 11} y1={c.y - 38} x2={c.x + 13} y2={c.y - 47} stroke={grad} strokeWidth="5.5" strokeLinecap="round" />
              <path d={`M${c.x + 14} ${c.y - 47} l6 7 m-6 -7 l8 -2`} stroke={grad} strokeWidth="3" strokeLinecap="round" fill="none" />
              {/* status chip */}
              <g transform={`translate(${c.x - chipW / 2} ${c.y - 90})`} className="hf-chip">
                <rect width={chipW} height="26" rx="13" />
                <rect x="10" y="8" width="3" height="10" rx="1" fill={TONE_FILL[item.tone]} />
                <text x="19" y="17.5">{label}</text>
                <circle cx={chipW - 15} cy="13" r={ringR} className="hf-chip__track" strokeDasharray={item.ring === null ? '1.5 3' : undefined} />
                {item.ring !== null && <circle cx={chipW - 15} cy="13" r={ringR} className="hf-chip__ring" stroke={TONE_FILL[item.ring >= 100 ? 'ok' : item.ring >= 50 ? 'warn' : 'crit']}
                  strokeDasharray={`${(pct / 100) * circ} ${circ}`} transform={`rotate(-90 ${chipW - 15} 13)`} />}
                <text x={chipW - 15} y="15.5" textAnchor="middle" className="hf-chip__pct">{item.ring === null ? '–' : item.ring}</text>
              </g>
            </g>;
          })}
        </svg>
        {!items.length && <div className="hf-floor__empty"><strong>No registered deployments</strong><span>{emptyMessage}</span></div>}
        {selected && selCenter && renderDetail && (
          <div className="hf-floor__detail" style={
            ((selCenter.x - box.x) / box.w) > 0.5 ? { left: 12, top: 12 } : { right: 12, top: 12 }
          }>{renderDetail(selected.item)}</div>
        )}
        {overlay && <div className="hf-floor__overlay">{overlay}</div>}
      </div>
      <div className="hf-floor__caption">
        <span className="hf-legend">{(['crit', 'warn', 'ok', 'unknown', 'idle'] as Tone[]).map(t => <span key={t}><i style={{ background: TONE_FILL[t] }} />{TONE_LABEL[t]}</span>)}</span>
        <span>{caption || 'Registry schematic · ring = quoted baseline conditions · not physical positions or telemetry'}</span>
      </div>
    </div>
  );
};
