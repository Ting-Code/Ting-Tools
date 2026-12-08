/** 9:16 deck HTML（对齐 tools/screen-pack/src/render_report.py）。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DailyBar } from '../stock-data/types.js';
import type { FundamentalRow, ValuationPoint, Snapshot } from '../stock-screener/analysis.js';
import { percentile } from '../stock-screener/analysis.js';
import { resampleOhlcv } from '../stock-data/resample.js';
import {
  figToDiv,
  axisHide,
  rangeSelectors,
  modeButtons,
  paddedRange,
  yAxis,
  type PlotlyFigure,
} from './plotly-fig.js';

function loadDeckTemplate(): string {
  const base = path.dirname(fileURLToPath(import.meta.url));
  const html = fs.readFileSync(path.join(base, '_deck_template.html'), 'utf-8');
  const js = fs.readFileSync(path.join(base, '_deck_nav.js'), 'utf-8');
  const marker = '</body>';
  if (!html.includes(marker)) throw new Error('deck template missing </body>');
  return html.replace(marker, `<script>\n${js}\n</script>${marker}`);
}

function fmt(v: unknown, nd = 2, suffix = ''): string {
  if (v == null || (typeof v === 'number' && Number.isNaN(v))) return '-';
  const n = Number(v);
  if (!Number.isFinite(n)) return '-';
  return n.toFixed(nd) + suffix;
}

function klineFigure(daily: DailyBar[]): PlotlyFigure {
  const periods: Array<[string, 'D' | 'W' | 'M' | 'Q']> = [
    ['日线', 'D'],
    ['周线', 'W'],
    ['月线', 'M'],
    ['季线', 'Q'],
  ];
  const data: PlotlyFigure['data'] = [];
  const buttons: Array<Record<string, unknown>> = [];
  for (let i = 0; i < periods.length; i++) {
    const [label, p] = periods[i]!;
    const df = resampleOhlcv(daily, p);
    const visible = Array(periods.length * 2).fill(false);
    visible[i * 2] = true;
    visible[i * 2 + 1] = true;
    const colors = df.map((r) => (r.close >= r.open ? '#ef5350' : '#26a69a'));
    data.push({
      type: 'candlestick',
      x: df.map((r) => r.date),
      open: df.map((r) => r.open),
      high: df.map((r) => r.high),
      low: df.map((r) => r.low),
      close: df.map((r) => r.close),
      name: 'K-' + label,
      increasing: { line: { color: '#ef5350' } },
      decreasing: { line: { color: '#26a69a' } },
      visible: i === 0,
      xaxis: 'x',
      yaxis: 'y',
    });
    data.push({
      type: 'bar',
      x: df.map((r) => r.date),
      y: df.map((r) => r.volume),
      name: 'V-' + label,
      marker: { color: colors },
      opacity: 0.8,
      visible: i === 0,
      showlegend: false,
      xaxis: 'x2',
      yaxis: 'y2',
    });
    buttons.push({ label, method: 'update', args: [{ visible }] });
  }
  return {
    data,
    layout: {
      title: null,
      template: 'plotly_dark',
      height: 640,
      margin: { l: 4, r: 4, t: 28, b: 2 },
      hovermode: 'x unified',
      dragmode: 'pan',
      grid: { rows: 2, columns: 1, pattern: 'independent', roworder: 'top to bottom' },
      xaxis: { ...axisHide(), rangeslider: { visible: false }, rangeselector: rangeSelectors(), domain: [0, 1], anchor: 'y' },
      xaxis2: { ...axisHide(), matches: 'x', domain: [0, 1], anchor: 'y2' },
      yaxis: { ...axisHide(), domain: [0.31, 1] },
      yaxis2: { ...axisHide({ showgrid: false }), domain: [0, 0.28] },
      updatemenus: [
        {
          type: 'buttons',
          direction: 'right',
          x: 0,
          y: 1.14,
          xanchor: 'left',
          buttons,
          bgcolor: 'rgba(40,44,52,.9)',
          font: { size: 10, color: '#abb2bf' },
        },
        modeButtons(1.14, 1),
      ],
    },
  };
}

function fundamentalFigure(fundamentals: FundamentalRow[]): PlotlyFigure {
  const df = fundamentals.filter((r) => r.REPORT_DATE);
  const data: PlotlyFigure['data'] = [
    {
      type: 'bar',
      x: df.map((r) => r.REPORT_DATE),
      y: df.map((r) => (r.revenue_q == null ? null : r.revenue_q / 1e8)),
      name: '单季营收(亿)',
      marker: { color: '#42a5f5' },
      opacity: 0.85,
    },
    {
      type: 'scatter',
      x: df.map((r) => r.REPORT_DATE),
      y: df.map((r) => (r.deduct_np_q == null ? null : r.deduct_np_q / 1e8)),
      name: '单季扣非(亿)',
      mode: 'lines+markers',
      yaxis: 'y2',
      line: { color: '#ef6c00', width: 2 },
    },
  ];
  if (df.some((r) => r.parent_np_q != null)) {
    data.push({
      type: 'scatter',
      x: df.map((r) => r.REPORT_DATE),
      y: df.map((r) => (r.parent_np_q == null ? null : r.parent_np_q / 1e8)),
      name: '单季归母净利(亿)',
      mode: 'lines+markers',
      yaxis: 'y2',
      line: { color: '#7e57c2', width: 1.5, dash: 'dot' },
    });
  }
  return {
    data,
    layout: {
      title: null,
      template: 'plotly_dark',
      height: 560,
      margin: { l: 6, r: 6, t: 28, b: 4 },
      yaxis: axisHide(),
      yaxis2: axisHide({ overlaying: 'y', side: 'right', showgrid: false }),
      dragmode: 'pan',
      legend: { orientation: 'h', y: 1.0, x: 0, font: { size: 10 }, bgcolor: 'rgba(0,0,0,0)' },
      hovermode: 'x unified',
      updatemenus: [modeButtons(1.14)],
      xaxis: { rangeselector: rangeSelectors() },
    },
  };
}

function valuationFigure(val: ValuationPoint[], snap: Snapshot): PlotlyFigure {
  const x = val.map((r) => r.anchor_date || r.quarter_end);
  const pe = val.map((r) => r.pe);
  const pb = val.map((r) => r.pb);
  const price = val.map((r) => r.price);
  const data: PlotlyFigure['data'] = [
    {
      type: 'scatter',
      x,
      y: pe,
      mode: 'lines+markers',
      name: 'PE',
      line: { color: '#ef5350', width: 2 },
      marker: { size: 5 },
      connectgaps: false,
      yaxis: 'y',
      hovertemplate: 'PE %{y:.1f}<extra></extra>',
    },
    {
      type: 'scatter',
      x,
      y: pb,
      mode: 'lines+markers',
      name: 'PB',
      line: { color: '#61afef', width: 2 },
      marker: { size: 5 },
      connectgaps: false,
      yaxis: 'y2',
      hovertemplate: 'PB %{y:.2f}<extra></extra>',
    },
    {
      type: 'scatter',
      x,
      y: price,
      mode: 'lines+markers',
      name: '股价',
      line: { color: '#98c379', width: 2 },
      marker: { size: 5 },
      connectgaps: false,
      yaxis: 'y3',
      hovertemplate: '股价 %{y:.2f}<extra></extra>',
    },
  ];
  const layout: Record<string, unknown> = {
    title: null,
    template: 'plotly_dark',
    height: 560,
    margin: { l: 6, r: 6, t: 28, b: 4 },
    legend: { orientation: 'h', y: 1.02, x: 0, font: { size: 10 }, bgcolor: 'rgba(0,0,0,0)' },
    hovermode: 'x unified',
    dragmode: 'pan',
    updatemenus: [modeButtons(1.14)],
    xaxis: { rangeselector: rangeSelectors() },
    yaxis: yAxis(paddedRange(pe)),
    yaxis2: yAxis(paddedRange(pb), { overlaying: 'y', side: 'right', showgrid: false, anchor: 'x' }),
    yaxis3: yAxis(paddedRange(price), {
      overlaying: 'y',
      side: 'right',
      showgrid: false,
      anchor: 'x',
      position: 1.0,
    }),
  };
  const peNow = snap.pe ?? snap.pe_ttm_deduct;
  if (peNow != null && Number.isFinite(peNow)) {
    layout.shapes = [
      {
        type: 'line',
        xref: 'paper',
        x0: 0,
        x1: 1,
        yref: 'y',
        y0: peNow,
        y1: peNow,
        line: { color: '#e06c75', width: 1, dash: 'dash' },
      },
    ];
    layout.annotations = [
      {
        xref: 'paper',
        x: 0,
        yref: 'y',
        y: peNow,
        text: `PE ${peNow.toFixed(1)}`,
        showarrow: false,
        font: { color: '#e06c75', size: 11 },
        xanchor: 'left',
        yanchor: 'bottom',
      },
    ];
  }
  return { data, layout };
}

export function renderHtml(opts: {
  name: string;
  code: string;
  daily: DailyBar[];
  fundamentals: FundamentalRow[];
  valuation: ValuationPoint[];
  snap: Snapshot;
  outPath: string;
}): string {
  const { name, code, daily, fundamentals, valuation, snap, outPath } = opts;
  const pePct = percentile(
    valuation.map((r) => r.pe),
    snap.pe ?? snap.pe_ttm_deduct,
  );
  const pbPct = percentile(
    valuation.map((r) => r.pb),
    snap.pb,
  );
  const divPct = percentile(
    valuation.map((r) => r.div_yield_pct),
    snap.div_yield_pct,
  );
  const kHtml = figToDiv(klineFigure(daily), 640);
  const fHtml = figToDiv(fundamentalFigure(fundamentals), 560);
  const vHtml = figToDiv(valuationFigure(valuation, snap), 560);
  const asof = String(snap.asof).slice(0, 10);
  let html = loadDeckTemplate();
  const reps: Record<string, string> = {
    __NAME__: name,
    __CODE__: code,
    __ASOF__: asof,
    __PRICE__: fmt(snap.price),
    __PE__: fmt(snap.pe_ttm_deduct ?? snap.pe, 1),
    __PE_PCT__: fmt(pePct, 1, '%'),
    __PB__: fmt(snap.pb, 2),
    __PB_PCT__: fmt(pbPct, 1, '%'),
    __DIV__: fmt(snap.div_yield_pct, 2, '%'),
    __DIV_PCT__: fmt(divPct, 1, '%'),
    __K__: kHtml,
    __F__: fHtml,
    __V__: vHtml,
  };
  for (const [k, v] of Object.entries(reps)) html = html.split(k).join(v);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf-8');
  return outPath;
}
