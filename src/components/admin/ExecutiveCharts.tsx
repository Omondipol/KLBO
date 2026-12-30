import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '../ds/Primitives';
import type { CeoDashboardResponse } from '../../lib/foundationApi';

const PIE_COLORS = ['#3E7D1F', '#D97706', '#7B877A'];
const REV_COLORS = ['#3E7D1F', '#7B1113'];

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

function ChartTooltip({
  active,
  payload,
  label,
  isCurrency,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
  isCurrency?: boolean;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-[var(--line-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[12.5px] shadow-[var(--shadow-md)]">
      {label && <p className="font-semibold text-[var(--text-primary)] mb-1">{label}</p>}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const valNum = Number(entry.value ?? 0);
          const formatted = isCurrency
            ? `KES ${valNum.toLocaleString('en-KE')}`
            : valNum.toLocaleString('en-KE');
          return (
            <div key={`${entry.name}-${idx}`} className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: entry.color || '#3E7D1F' }}
                  aria-hidden="true"
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                {formatted}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function formatCompactKes(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
}

export function ExecutiveCharts({ dash }: { dash: CeoDashboardResponse }) {
  const [trendMetric, setTrendMetric] = useState<'registrations' | 'revenue'>('registrations');

  const totalAnimalsInSplit = dash.verificationSplit.reduce((sum, item) => sum + item.value, 0);
  const totalBilled = dash.cards.revenueCollectedKes + dash.cards.outstandingKes;
  const collectionPct =
    totalBilled > 0 ? Math.round((dash.cards.revenueCollectedKes / totalBilled) * 100) : 100;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 1. Verification Status Donut */}
      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="klba-section-heading">Stud Book Verification Split</h2>
            <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5">
              Distribution of registered animals across verification stages
            </p>
          </div>
          <span className="text-[12.5px] font-semibold tabular-nums text-[var(--status-verified-fg)]">
            {totalAnimalsInSplit > 0
              ? `${Math.round((dash.cards.verifiedAnimals / totalAnimalsInSplit) * 100)}% verified`
              : '0% verified'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] items-center gap-4">
          <div className="relative h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={dash.verificationSplit}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={82}
                  paddingAngle={3}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {dash.verificationSplit.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[22px] font-bold tabular-nums text-[var(--text-primary)] leading-none">
                {totalAnimalsInSplit}
              </span>
              <span className="text-[11.5px] text-[var(--text-muted)] mt-1">Animals</span>
            </div>
          </div>

          <div className="divide-y divide-[var(--line)] border-t sm:border-t-0 border-[var(--line)]">
            {dash.verificationSplit.map((item, idx) => {
              const pct =
                totalAnimalsInSplit > 0 ? Math.round((item.value / totalAnimalsInSplit) * 100) : 0;
              return (
                <div key={item.name} className="py-2.5 flex items-center justify-between gap-3 text-[13.5px]">
                  <span className="inline-flex items-center gap-2.5 text-[var(--text-primary)] font-medium">
                    <span
                      className="w-3 h-3 rounded-sm shrink-0"
                      style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      aria-hidden="true"
                    />
                    {item.name}
                  </span>
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    <strong className="text-[var(--text-primary)]">{item.value}</strong> · {pct}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      {/* 2. Revenue Collected vs Outstanding */}
      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="klba-section-heading">Revenue Collected vs Outstanding</h2>
            <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5">
              Completed payments against open receivable balances (KES)
            </p>
          </div>
          <span className="text-[12.5px] font-semibold tabular-nums text-[var(--text-muted)]">
            Collection rate: <strong className="text-[var(--text-primary)]">{collectionPct}%</strong>
          </span>
        </div>

        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dash.revenueSplit} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--line)" />
              <XAxis
                dataKey="name"
                axisLine={{ stroke: 'var(--line)' }}
                tickLine={false}
                tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `KES ${formatCompactKes(Number(v))}`}
                tick={{ fill: 'var(--text-muted)', fontSize: 11.5 }}
                width={74}
              />
              <Tooltip content={<ChartTooltip isCurrency />} cursor={{ fill: 'var(--bg-hover)' }} />
              <Bar dataKey="value" name="Amount" radius={[8, 8, 0, 0]} maxBarSize={84} isAnimationActive={false}>
                {dash.revenueSplit.map((entry, idx) => (
                  <Cell key={entry.name} fill={REV_COLORS[idx % REV_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* 3. Top Regions */}
      <Card className="space-y-4">
        <div>
          <h2 className="klba-section-heading">Top Regions (Farms &amp; Animals)</h2>
          <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5">
            Active herd concentration across leading counties
          </p>
        </div>
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dash.topRegions} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--line)" />
              <XAxis
                dataKey="region"
                axisLine={{ stroke: 'var(--line)' }}
                tickLine={false}
                interval={0}
                tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                height={34}
              />
              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{ fill: 'var(--text-muted)', fontSize: 11.5 }}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--bg-hover)' }} />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="square"
                wrapperStyle={{ fontSize: 12, paddingBottom: 8 }}
              />
              <Bar dataKey="farms" name="Farms" fill="#3E7D1F" radius={[5, 5, 0, 0]} maxBarSize={40} isAnimationActive={false} />
              <Bar dataKey="animals" name="Animals" fill="#7B1113" radius={[5, 5, 0, 0]} maxBarSize={40} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* 4. Monthly Registrations & Revenue Trend */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="klba-section-heading">Monthly Activity Trend</h2>
            <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5">
              {trendMetric === 'registrations'
                ? 'Farms and animals entered over the last 12 active months'
                : 'Completed payment revenue collected per month (KES)'}
            </p>
          </div>
          <div
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface-muted)] p-1 border border-[var(--line)]"
            role="group"
            aria-label="Chart metric"
          >
            <button
              type="button"
              onClick={() => setTrendMetric('registrations')}
              className={`px-2.5 py-1 text-[12px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                trendMetric === 'registrations'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Registrations
            </button>
            <button
              type="button"
              onClick={() => setTrendMetric('revenue')}
              className={`px-2.5 py-1 text-[12px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                trendMetric === 'revenue'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Revenue (KES)
            </button>
          </div>
        </div>

        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {trendMetric === 'registrations' ? (
              <AreaChart data={dash.monthlyTrend} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <defs>
                  <linearGradient id="klbaAnimalsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7B1113" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#7B1113" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="klbaFarmsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3E7D1F" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#3E7D1F" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--line)" />
                <XAxis
                  dataKey="month"
                  axisLine={{ stroke: 'var(--line)' }}
                  tickLine={false}
                  tick={{ fill: 'var(--text-muted)', fontSize: 11.5 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--text-muted)', fontSize: 11.5 }}
                />
                <Tooltip content={<ChartTooltip />} />
                <Legend
                  verticalAlign="top"
                  align="right"
                  iconType="square"
                  wrapperStyle={{ fontSize: 12, paddingBottom: 8 }}
                />
                <Area
                  type="monotone"
                  dataKey="animals"
                  name="Animals"
                  stroke="#7B1113"
                  strokeWidth={2.25}
                  fill="url(#klbaAnimalsFill)"
                  dot={{ r: 3.5, fill: '#7B1113' }}
                  connectNulls
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="farms"
                  name="Farms"
                  stroke="#3E7D1F"
                  strokeWidth={2.25}
                  fill="url(#klbaFarmsFill)"
                  dot={{ r: 3.5, fill: '#3E7D1F' }}
                  connectNulls
                  isAnimationActive={false}
                />
              </AreaChart>
            ) : (
              <AreaChart data={dash.monthlyTrend} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <defs>
                  <linearGradient id="klbaRevenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3E7D1F" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#3E7D1F" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--line)" />
                <XAxis
                  dataKey="month"
                  axisLine={{ stroke: 'var(--line)' }}
                  tickLine={false}
                  tick={{ fill: 'var(--text-muted)', fontSize: 11.5 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `KES ${formatCompactKes(Number(v))}`}
                  tick={{ fill: 'var(--text-muted)', fontSize: 11.5 }}
                  width={74}
                />
                <Tooltip content={<ChartTooltip isCurrency />} />
                <Area
                  type="monotone"
                  dataKey="revenueKes"
                  name="Revenue"
                  stroke="#3E7D1F"
                  strokeWidth={2.5}
                  fill="url(#klbaRevenueFill)"
                  dot={{ r: 3.5, fill: '#3E7D1F' }}
                  connectNulls
                  isAnimationActive={false}
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
