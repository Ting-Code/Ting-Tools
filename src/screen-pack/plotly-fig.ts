/** 最小 Plotly figure → offline div（include_plotlyjs=false），对齐 plotly.offline.plot。 */
export type PlotlyTrace = Record<string, unknown>;
export type PlotlyLayout = Record<string, unknown>;
export type PlotlyConfig = Record<string, unknown>;

export interface PlotlyFigure {
  data: PlotlyTrace[];
  layout: PlotlyLayout;
  config?: PlotlyConfig;
}

let figSeq = 0;

export const PLOT_CONFIG: PlotlyConfig = {
  displayModeBar: false,
  responsive: true,
  scrollZoom: true,
  doubleClick: 'reset',
};

export function figToDiv(fig: PlotlyFigure, height: number, config: PlotlyConfig = PLOT_CONFIG): string {
  const id = `plotly-ts-${++figSeq}-${Date.now().toString(36)}`;
  const dataJson = JSON.stringify(fig.data);
  const layoutJson = JSON.stringify({ ...fig.layout, height });
  const configJson = JSON.stringify(config);
  return (
    `<div>` +
    `<div id="${id}" class="plotly-graph-div" style="height:${height}px; width:100%;"></div>` +
    `<script type="text/javascript">` +
    `window.PLOTLYENV=window.PLOTLYENV||{};` +
    `if(document.getElementById("${id}")){` +
    `Plotly.newPlot("${id}", ${dataJson}, ${layoutJson}, ${configJson});` +
    `}` +
    `</script>` +
    `</div>`
  );
}

export function axisHide(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    showticklabels: false,
    title: null,
    showgrid: true,
    gridcolor: 'rgba(62,68,81,.35)',
    zeroline: false,
    fixedrange: false,
    ...extra,
  };
}

export function rangeSelectors(): Record<string, unknown> {
  return {
    bgcolor: 'rgba(40,44,52,.9)',
    activecolor: '#3e4451',
    font: { size: 10, color: '#abb2bf' },
    x: 0,
    y: 1.12,
    buttons: [
      { count: 1, label: '1Y', step: 'year', stepmode: 'backward' },
      { count: 3, label: '3Y', step: 'year', stepmode: 'backward' },
      { count: 5, label: '5Y', step: 'year', stepmode: 'backward' },
      { step: 'all', label: '全部' },
    ],
  };
}

export function modeButtons(y = 1.12, x = 1): Record<string, unknown> {
  return {
    type: 'buttons',
    direction: 'right',
    x,
    y,
    xanchor: 'right',
    pad: { r: 0, t: 0 },
    bgcolor: 'rgba(40,44,52,.9)',
    font: { size: 10, color: '#abb2bf' },
    buttons: [
      { label: '平移', method: 'relayout', args: [{ dragmode: 'pan' }] },
      { label: '框选', method: 'relayout', args: [{ dragmode: 'zoom' }] },
    ],
  };
}

export function paddedRange(values: Array<number | null | undefined>, pad = 0.08): [number, number] | null {
  const s = values.filter((v): v is number => v != null && Number.isFinite(v));
  if (!s.length) return null;
  let lo = Math.min(...s);
  let hi = Math.max(...s);
  if (lo === hi) {
    const delta = Math.abs(lo) * 0.1 || 1;
    return [lo - delta, hi + delta];
  }
  const span = hi - lo;
  return [lo - span * pad, hi + span * pad];
}

export function yAxis(seriesRange: [number, number] | null, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const base = axisHide(extra);
  if (seriesRange) {
    base.range = seriesRange;
    base.autorange = false;
  } else {
    base.autorange = true;
  }
  return base;
}
