
const charts = __CHARTS__;
function paintOne(spec) {
  const range = spec.state.range;
  const rows = spec.points.slice(range.start, range.end + 1);
  if (!rows.length || !spec.plot.clientWidth) return;
  if (spec.kind === "val") {
    const hover = spec.hoverIndex == null ? null : {index: spec.hoverIndex};
    drawVal(spec.plot, rows, spec.peNow, hover);
    drawValBrush(spec.brush, spec.points, range);
  } else if (spec.kind === "flow") {
    drawAnomaly(spec.plot, rows, spec.index);
    drawAnomalyBrush(spec.brush, spec.points, range);
  } else {
    draw(spec.plot, rows, spec.index, spec.rightName, spec.rightKey, spec.rightKind);
    drawLineBrush(spec.brush, spec.points, range, spec.rightKey);
  }
}
// 长序列主图默认最近约 5 年；区间条仍是全部历史。短于 5 年的保持全长。
function defaultVisibleRange(points) {
  const end = Math.max(0, points.length - 1);
  if (!points.length) return {start: 0, end: 0};
  const last = Date.parse(points[end].date);
  const cutoff = last - 5 * 365.25 * 24 * 3600 * 1000;
  let start = 0;
  for (let i = 0; i <= end; i++) {
    if (Date.parse(points[i].date) >= cutoff) { start = i; break; }
  }
  return {start, end};
}
function mountCharts() {
  document.querySelectorAll(".with-range").forEach((box) => {
    const spec = charts[Number(box.dataset.i)];
    spec.plot = box.querySelector(".plot");
    spec.brush = box.querySelector(".range");
    spec.state = {range: defaultVisibleRange(spec.points)};
    const paint = () => paintOne(spec);
    spec.paint = paint;
    paint();
    bindFlowBrush(spec.brush, spec.points, spec.state, paint);
    if (spec.kind === "val") bindValHover(spec.plot, spec, paint);
  });
}
window.addEventListener("resize", () => charts.forEach((spec) => spec.paint && spec.paint()));
function bootCharts() {
  mountCharts();
  requestAnimationFrame(() => charts.forEach((spec) => spec.paint && spec.paint()));
}
if (document.readyState === "complete") bootCharts();
else window.addEventListener("load", bootCharts);
