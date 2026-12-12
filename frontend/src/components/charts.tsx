import { useState } from 'react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/shared';
import { Button } from '@/components/ui/primitives';

// Series colours validated with the dataviz palette checker (light mode, white surface):
// primary #4263EB and teal #0D9488 pass lightness, chroma, CVD and 3:1 contrast checks.
// Tritan separation is in the floor band, so the trend chart always has a legend, hover values and a table view.
const SERIES_1 = '#4263EB';
const SERIES_2 = '#0D9488';

/** Horizontal bars for one measure across categories. Values are always printed. */
export function BarList({ rows, emptyText = 'No data in this period.' }: { rows: { label: string; value: number; href?: string }[]; emptyText?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((n, r) => n + r.value, 0);
  if (total === 0) return <EmptyState title={emptyText} icon="chart" />;
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const content = (
          <>
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="min-w-0 truncate text-ink">{r.label}</span>
              <span className="tabular shrink-0 font-semibold text-ink">
                {r.value}
                <span className="ml-1.5 font-normal text-muted">{Math.round((r.value / total) * 100)}%</span>
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="bar-grow-x h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, backgroundColor: SERIES_1, minWidth: r.value ? 6 : 0 }} />
            </div>
          </>
        );
        return (
          <li key={r.label} title={`${r.label}: ${r.value}`}>
            {r.href ? (
              <Link to={r.href} className="block rounded-lg outline-offset-4 hover:opacity-90">
                {content}
              </Link>
            ) : (
              content
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Registered vs closed per day: paired rounded columns, hover tooltip, legend and a table view. */
export function TrendChart({ data }: { data: { day: string; created: number; closed: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  if (data.length === 0) return <EmptyState title="No data in this period." icon="chart" />;
  const peak = Math.max(1, ...data.map((d) => Math.max(d.created, d.closed)));
  const step = peak <= 4 ? 1 : Math.ceil(peak / 4);
  const max = step * Math.ceil(peak / step);
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const W = 720;
  const H = 200;
  const pad = { l: 32, r: 8, b: 26, t: 10 };
  const slot = (W - pad.l - pad.r) / data.length;
  const bw = Math.max(3, Math.min(14, slot / 2 - 3));
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const labelEvery = Math.ceil(data.length / 8);
  const h = hover === null ? null : data[hover];
  const totals = data.reduce((a, d) => ({ created: a.created + d.created, closed: a.closed + d.closed }), { created: 0, closed: 0 });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-4 text-[13px] text-ink">
          <span className="flex items-center gap-2">
            <span className="size-2.5 rounded-[3px]" style={{ background: SERIES_1 }} aria-hidden />
            Registered <span className="tabular font-semibold">{totals.created}</span>
          </span>
          <span className="flex items-center gap-2">
            <span className="size-2.5 rounded-[3px]" style={{ background: SERIES_2 }} aria-hidden />
            Closed <span className="tabular font-semibold">{totals.closed}</span>
          </span>
        </div>
        <Button size="sm" variant="ghost" onClick={() => setTable((t) => !t)} aria-pressed={table}>
          {table ? 'Show chart' : 'Show table'}
        </Button>
      </div>
      {table ? (
        <div className="max-h-64 overflow-y-auto rounded-xl border border-line">
          <table className="tabular w-full text-left text-[13px]">
            <thead className="sticky top-0 bg-surface-muted text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-3 py-2 font-semibold">Day</th>
                <th className="px-3 py-2 font-semibold">Registered</th>
                <th className="px-3 py-2 font-semibold">Closed</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.day} className="border-t border-line/70">
                  <td className="px-3 py-1.5">{d.day}</td>
                  <td className="px-3 py-1.5">{d.created}</td>
                  <td className="px-3 py-1.5">{d.closed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`Complaints per day: ${totals.created} registered, ${totals.closed} closed`}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#c9d3e1' : '#e6ebf2'} strokeDasharray={t === 0 ? undefined : '3 4'} />
                <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#56657c" className="tabular">
                  {t}
                </text>
              </g>
            ))}
            {data.map((d, i) => {
              const cx = pad.l + slot * i + slot / 2;
              const bar = (v: number, x: number, color: string) =>
                v > 0 ? <rect className="bar-grow" x={x} y={y(v)} width={bw} height={H - pad.b - y(v)} rx={Math.min(4, bw / 2)} fill={color} style={{ transformOrigin: `${x}px ${H - pad.b}px` }} /> : null;
              return (
                <g key={d.day} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                  <rect x={pad.l + slot * i} y={pad.t} width={slot} height={H - pad.t - pad.b} rx={6} fill={hover === i ? 'rgba(66,99,235,0.06)' : 'transparent'} />
                  {bar(d.created, cx - bw - 1.5, SERIES_1)}
                  {bar(d.closed, cx + 1.5, SERIES_2)}
                  {i % labelEvery === 0 && (
                    <text x={cx} y={H - 8} textAnchor="middle" fontSize={11} fill="#56657c">
                      {d.day.slice(8)}/{d.day.slice(5, 7)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {h && (
            <div className="glass-strong pointer-events-none absolute right-2 top-0 rounded-xl px-3 py-2 text-xs" role="status">
              <p className="font-semibold text-ink">{h.day}</p>
              <p className="tabular mt-1 flex items-center gap-1.5 text-ink">
                <span className="size-2 rounded-[2px]" style={{ background: SERIES_1 }} aria-hidden />
                Registered {h.created}
              </p>
              <p className="tabular flex items-center gap-1.5 text-ink">
                <span className="size-2 rounded-[2px]" style={{ background: SERIES_2 }} aria-hidden />
                Closed {h.closed}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
