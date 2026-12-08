
function finiteVals(values) {
  return values.filter((v) => v != null && Number.isFinite(v));
}
function paddedRange(values, pad) {
  const nums = finiteVals(values);
  if (!nums.length) return null;
  let lo = Math.min(...nums);
  let hi = Math.max(...nums);
  if (lo === hi) {
    const delta = Math.abs(lo) * 0.1 || 1;
    return {lo: lo - delta, hi: hi + delta};
  }
  const span = hi - lo;
  return {lo: lo - span * pad, hi: hi + span * pad};
}
function drawVal(canvas, points, peNow, hover) {
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pad = {l: 16, r: 16, t: 28, b: 28};
  const plotW = width - pad.l - pad.r;
  const plotH = height - pad.t - pad.b;
  const n = points.length;
  const peRange = paddedRange(points.map((p) => p.pe), 0.08);
  const pbRange = paddedRange(points.map((p) => p.pb), 0.08);
  const priceRange = paddedRange(points.map((p) => p.price), 0.08);
  if (peNow != null && peRange) {
    peRange.lo = Math.min(peRange.lo, peNow);
    peRange.hi = Math.max(peRange.hi, peNow);
  }
  const x = (i) => pad.l + (n < 2 ? plotW / 2 : (i / (n - 1)) * plotW);
  const yOf = (range, v) => pad.t + (range.hi - v) / (range.hi - range.lo || 1) * plotH;
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(62,68,81,.85)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + (plotH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(width - pad.r, y);
    ctx.stroke();
  }
  if (peNow != null && peRange) {
    const y = yOf(peRange, peNow);
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = "#ef5350";
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(width - pad.r, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const series = [
    {key: "pe", color: "#ef5350", range: peRange, name: "PE"},
    {key: "pb", color: "#61afef", range: pbRange, name: "PB"},
    {key: "price", color: "#98c379", range: priceRange, name: "点位"},
  ];
  series.forEach((item) => {
    if (!item.range) return;
    ctx.strokeStyle = item.color;
    ctx.fillStyle = item.color;
    ctx.lineWidth = 2;
    let started = false;
    ctx.beginPath();
    points.forEach((p, i) => {
      const v = p[item.key];
      if (v == null || !Number.isFinite(v)) { started = false; return; }
      const cx = x(i);
      const cy = yOf(item.range, v);
      if (!started) { ctx.moveTo(cx, cy); started = true; }
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    points.forEach((p, i) => {
      const v = p[item.key];
      if (v == null || !Number.isFinite(v)) return;
      ctx.beginPath();
      ctx.arc(x(i), yOf(item.range, v), 2.6, 0, Math.PI * 2);
      ctx.fill();
    });
  });
  ctx.font = "11px Microsoft YaHei, sans-serif";
  ctx.textBaseline = "top";
  if (hover && points[hover.index]) {
    const p = points[hover.index];
    const cx = x(hover.index);
    ctx.strokeStyle = "rgba(171,178,191,.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, pad.t);
    ctx.lineTo(cx, pad.t + plotH);
    ctx.stroke();
    const pe = p.pe == null ? "—" : p.pe.toFixed(2);
    const pb = p.pb == null ? "—" : p.pb.toFixed(2);
    const price = p.price == null ? "—" : p.price.toFixed(2);
    const flag = p.incomplete ? "  当季未结束" : "";
    ctx.fillStyle = "#e6e6e6";
    ctx.textAlign = "left";
    ctx.fillText(p.date + "  PE " + pe + "  PB " + pb + "  点位 " + price + flag, pad.l, 6);
  } else {
    let lx = pad.l;
    series.forEach((item) => {
      ctx.fillStyle = item.color;
      ctx.fillRect(lx, 9, 8, 8);
      ctx.fillStyle = "#abb2bf";
      ctx.textAlign = "left";
      ctx.fillText(item.name, lx + 11, 6);
      lx += 11 + ctx.measureText(item.name).width + 12;
    });
    if (peNow != null) {
      ctx.fillStyle = "#ef5350";
      ctx.textAlign = "right";
      ctx.fillText("当前 PE " + peNow.toFixed(1), width - pad.r, 6);
    }
  }
  ctx.fillStyle = "#9da5b4";
  ctx.textBaseline = "alphabetic";
  if (points.length) {
    ctx.textAlign = "left";
    ctx.fillText(points[0].date.slice(0, 7), pad.l, height - 8);
    ctx.textAlign = "right";
    ctx.fillText(points[points.length - 1].date.slice(0, 7), width - pad.r, height - 8);
  }
  canvas._geom = {n, x, pad, plotW, plotH};
}
function drawValBrush(canvas, points, range) {
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pad = {l: 16, r: 16, t: 6, b: 18};
  const plotW = width - pad.l - pad.r;
  const plotH = height - pad.t - pad.b;
  const n = points.length;
  const peRange = paddedRange(points.map((p) => p.pe), 0.08) || {lo: 0, hi: 1};
  const x = (i) => pad.l + (n < 2 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v) => pad.t + (peRange.hi - v) / (peRange.hi - peRange.lo || 1) * plotH;
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "#ef5350";
  ctx.lineWidth = 1.2;
  let started = false;
  ctx.beginPath();
  points.forEach((p, i) => {
    if (p.pe == null || !Number.isFinite(p.pe)) { started = false; return; }
    const cx = x(i);
    const cy = y(p.pe);
    if (!started) { ctx.moveTo(cx, cy); started = true; }
    else ctx.lineTo(cx, cy);
  });
  ctx.stroke();
  const x0 = x(range.start);
  const x1 = x(range.end);
  ctx.fillStyle = "rgba(97, 175, 239, 0.22)";
  ctx.fillRect(x0, pad.t, Math.max(2, x1 - x0), plotH);
  ctx.strokeStyle = "#61afef";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x0, pad.t, Math.max(2, x1 - x0), plotH);
  ctx.fillStyle = "#61afef";
  ctx.fillRect(x0 - 2, pad.t, 4, plotH);
  ctx.fillRect(x1 - 2, pad.t, 4, plotH);
  ctx.font = "11px Microsoft YaHei, sans-serif";
  ctx.fillStyle = "#9da5b4";
  if (points.length) {
    ctx.textAlign = "left";
    ctx.fillText(points[0].date.slice(0, 7), pad.l, height - 4);
    ctx.textAlign = "right";
    ctx.fillText(points[points.length - 1].date.slice(0, 7), width - pad.r, height - 4);
  }
  canvas._geom = {n, x, pad};
}
function bindValHover(plot, spec, paint) {
  plot.addEventListener("mousemove", (event) => {
    const geom = plot._geom;
    const range = spec.state.range;
    const rows = spec.points.slice(range.start, range.end + 1);
    if (!geom || !rows.length) return;
    const px = event.clientX - plot.getBoundingClientRect().left;
    let nearest = 0, best = Infinity;
    rows.forEach((_, i) => {
      const dist = Math.abs(geom.x(i) - px);
      if (dist < best) { best = dist; nearest = i; }
    });
    if (spec.hoverIndex !== nearest) {
      spec.hoverIndex = nearest;
      paint();
    }
  });
  plot.addEventListener("mouseleave", () => {
    if (spec.hoverIndex == null) return;
    spec.hoverIndex = null;
    paint();
  });
}
