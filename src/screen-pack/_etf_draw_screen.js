function draw(canvas, points, indexName, rightName, rightKey, rightKind) {
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pad = {l: 32, r: 38, t: 18, b: 32};
  const plotW = width - pad.l - pad.r;
  const plotH = height - pad.t - pad.b;
  const n = points.length;
  const pmin = Math.min(...points.map((p) => p.low));
  const pmax = Math.max(...points.map((p) => p.high));
  const smax = Math.max(...points.map((p) => p[rightKey])) * 1.12;
  const x = (i) => pad.l + (n < 2 ? plotW / 2 : (i / (n - 1)) * plotW);
  const yPrice = (v) => pad.t + (pmax - v) / (pmax - pmin || 1) * plotH;
  const yShare = (v) => pad.t + (smax - v) / (smax || 1) * plotH;
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(62,68,81,.85)";
  ctx.lineWidth = 1;
  ctx.font = "11px Microsoft YaHei, sans-serif";
  ctx.fillStyle = "#9da5b4";
  for (let k = 0; k < 4; k++) {
    const y = pad.t + (plotH * k) / 3;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(width - pad.r, y);
    ctx.stroke();
    const price = pmax - (pmax - pmin) * k / 3;
    const share = smax - smax * k / 3;
    ctx.textAlign = "right";
    ctx.fillText(price.toFixed(0), pad.l - 4, y + 4);
    ctx.textAlign = "left";
    ctx.fillStyle = "#61afef";
    const rightText = rightKind === "pct" ? share.toFixed(2) + "%" : share.toFixed(0);
    ctx.fillText(rightText, width - pad.r + 4, y + 4);
    ctx.fillStyle = "#9da5b4";
  }
  const body = Math.max(2, plotW / n * 0.62);
  points.forEach((p, i) => {
    const up = p.close >= p.open;
    const color = up ? "#ef5350" : "#26a69a";
    const cx = x(i);
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, yPrice(p.high));
    ctx.lineTo(cx, yPrice(p.low));
    ctx.stroke();
    const top = yPrice(Math.max(p.open, p.close));
    const bot = yPrice(Math.min(p.open, p.close));
    ctx.fillStyle = color;
    ctx.fillRect(cx - body / 2, top, body, Math.max(1, bot - top));
  });
  ctx.beginPath();
  ctx.strokeStyle = "#61afef";
  ctx.lineWidth = 1.7;
  points.forEach((p, i) => {
    const cx = x(i);
    const cy = yShare(p[rightKey]);
    if (i === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.stroke();
  ctx.fillStyle = "#5c6370";
  ctx.textAlign = "center";
  const step = Math.max(1, Math.round(n / 6));
  for (let i = 0; i < n; i += step) {
    ctx.fillText(points[i].date.slice(0, 7), x(i), height - 10);
  }
  ctx.textAlign = "left";
  ctx.fillStyle = "#9da5b4";
  ctx.fillText("左轴 " + indexName + "（点）", pad.l, 12);
  ctx.fillStyle = "#61afef";
  ctx.textAlign = "right";
  ctx.fillText("右轴 " + rightName, width - pad.r, 12);
  canvas._geom = {pad, plotW, n, x};
}

function drawAnomaly(canvas, points, indexName) {
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pad = {l: 32, r: 38, t: 18, b: 32};
  const plotW = width - pad.l - pad.r;
  const plotH = height - pad.t - pad.b;
  const n = points.length;
  const pmin = Math.min(...points.map((p) => p.close));
  const pmax = Math.max(...points.map((p) => p.close));
  const totals = points.map((p) => p.total);
  const bmin = Math.min(0, ...totals);
  const bmax = Math.max(0, ...totals);
  const bpad = (bmax - bmin) * 0.12 || 1;
  const x = (i) => pad.l + (n < 2 ? plotW / 2 : (i / (n - 1)) * plotW);
  const yPrice = (v) => pad.t + (pmax - v) / (pmax - pmin || 1) * plotH;
  const yBar = (v) => pad.t + (bmax + bpad - v) / (bmax - bmin + 2 * bpad) * plotH;
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(62,68,81,.85)";
  ctx.beginPath();
  ctx.moveTo(pad.l, yBar(0));
  ctx.lineTo(width - pad.r, yBar(0));
  ctx.stroke();
  const body = Math.max(2, plotW / n * 0.72);
  const colorOf = {counter: "#9d1c3d", syncup: "#d06a1f", sell: "#26a69a", chase: "#7ea0c8", other: "#5c6370"};
  points.forEach((p, i) => {
    const cx = x(i);
    const y0 = yBar(0);
    const y1 = yBar(p.total);
    ctx.fillStyle = colorOf[p.kind] || "#5c6370";
    ctx.fillRect(cx - body / 2, Math.min(y0, y1), body, Math.max(1, Math.abs(y1 - y0)));
  });
  ctx.beginPath();
  ctx.strokeStyle = "#e6e6e6";
  ctx.lineWidth = 1.4;
  points.forEach((p, i) => {
    const cx = x(i);
    const cy = yPrice(p.close);
    if (i === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.stroke();
  ctx.font = "11px Microsoft YaHei, sans-serif";
  ctx.fillStyle = "#9da5b4";
  ctx.textAlign = "right";
  ctx.fillText(pmax.toFixed(0), pad.l - 4, pad.t + 4);
  ctx.fillText(pmin.toFixed(0), pad.l - 4, pad.t + plotH);
  ctx.textAlign = "left";
  ctx.fillStyle = "#9d1c3d";
  ctx.fillText(bmax.toFixed(0), width - pad.r + 4, yBar(bmax) + 4);
  ctx.fillText(bmin.toFixed(0), width - pad.r + 4, yBar(bmin));
  ctx.fillStyle = "#5c6370";
  ctx.textAlign = "center";
  const step = Math.max(1, Math.round(n / 6));
  for (let i = 0; i < n; i += step) ctx.fillText(points[i].date.slice(0, 7), x(i), height - 10);
  ctx.textAlign = "left";
  ctx.fillStyle = "#e6e6e6";
  ctx.fillText("左轴 " + (indexName || "沪深300") + "（点）", pad.l, 12);
  ctx.fillStyle = "#9d1c3d";
  ctx.textAlign = "right";
  ctx.fillText("右轴 周净申购（亿份）", width - pad.r, 12);
  canvas._geom = {n, x};
}
function drawAnomalyBrush(canvas, points, range) {
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pad = {l: 32, r: 38, t: 6, b: 18};
  const plotW = width - pad.l - pad.r;
  const plotH = height - pad.t - pad.b;
  const n = points.length;
  const totals = points.map((p) => p.total);
  const bmin = Math.min(0, ...totals);
  const bmax = Math.max(0, ...totals);
  const x = (i) => pad.l + (n < 2 ? plotW / 2 : (i / (n - 1)) * plotW);
  const yBar = (v) => pad.t + (bmax - v) / (bmax - bmin || 1) * plotH;
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(62,68,81,.85)";
  ctx.beginPath();
  ctx.moveTo(pad.l, yBar(0));
  ctx.lineTo(width - pad.r, yBar(0));
  ctx.stroke();
  const body = Math.max(1, plotW / n);
  const colorOf = {counter: "#9d1c3d", syncup: "#d06a1f", sell: "#26a69a", chase: "#7ea0c8", other: "#d0d0d0"};
  points.forEach((p, i) => {
    const cx = x(i);
    const y0 = yBar(0);
    const y1 = yBar(p.total);
    ctx.fillStyle = colorOf[p.kind] || "#d0d0d0";
    ctx.fillRect(cx - body / 2, Math.min(y0, y1), Math.max(1, body), Math.max(1, Math.abs(y1 - y0)));
  });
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
  ctx.textAlign = "left";
  ctx.fillText(points[0].date.slice(0, 7), pad.l, height - 4);
  ctx.textAlign = "right";
  ctx.fillText(points[n - 1].date.slice(0, 7), width - pad.r, height - 4);
  canvas._geom = {n, x, pad};
}
function bindFlowBrush(canvas, all, state, paint) {
  let drag = null;
  const indexAt = (event) => {
    const geom = canvas._geom;
    const px = event.clientX - canvas.getBoundingClientRect().left;
    let nearest = 0;
    let best = Infinity;
    for (let i = 0; i < geom.n; i++) {
      const dist = Math.abs(geom.x(i) - px);
      if (dist < best) { best = dist; nearest = i; }
    }
    return nearest;
  };
  const clampRange = (start, end) => {
    const span = Math.max(8, end - start);
    let left = start;
    let right = start + span;
    if (right > all.length - 1) {
      right = all.length - 1;
      left = Math.max(0, right - span);
    }
    if (left < 0) {
      right -= left;
      left = 0;
    }
    state.range = {start: left, end: right};
  };
  canvas.addEventListener("pointerdown", (event) => {
    if (!canvas._geom) return;
    const px = event.clientX - canvas.getBoundingClientRect().left;
    const x0 = canvas._geom.x(state.range.start);
    const x1 = canvas._geom.x(state.range.end);
    const i = indexAt(event);
    let mode = "move";
    if (Math.abs(px - x0) <= 8) mode = "start";
    else if (Math.abs(px - x1) <= 8) mode = "end";
    else if (px < x0 || px > x1) mode = "new";
    drag = {mode, anchor: i, start: state.range.start, end: state.range.end};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const i = indexAt(event);
    if (drag.mode === "start") {
      state.range.start = Math.max(0, Math.min(i, state.range.end - 8));
    } else if (drag.mode === "end") {
      state.range.end = Math.min(all.length - 1, Math.max(i, state.range.start + 8));
    } else if (drag.mode === "move") {
      const span = drag.end - drag.start;
      clampRange(drag.start + (i - drag.anchor), drag.start + (i - drag.anchor) + span);
    } else {
      clampRange(Math.min(drag.anchor, i), Math.max(drag.anchor, i));
    }
    paint();
  });
  const stop = () => { drag = null; };
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
}


function drawLineBrush(canvas, points, range, key) {
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pad = {l: 32, r: 38, t: 6, b: 18};
  const plotW = width - pad.l - pad.r;
  const plotH = height - pad.t - pad.b;
  const n = points.length;
  const values = points.map((p) => p[key]);
  const vmin = Math.min(...values);
  const vmax = Math.max(...values);
  const x = (i) => pad.l + (n < 2 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v) => pad.t + (vmax - v) / (vmax - vmin || 1) * plotH;
  ctx.clearRect(0, 0, width, height);
  ctx.beginPath();
  ctx.strokeStyle = "#61afef";
  ctx.lineWidth = 1.2;
  points.forEach((p, i) => {
    const cx = x(i);
    const cy = y(p[key]);
    if (i === 0) ctx.moveTo(cx, cy);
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
  ctx.textAlign = "left";
  ctx.fillText(points[0].date.slice(0, 7), pad.l, height - 4);
  ctx.textAlign = "right";
  ctx.fillText(points[n - 1].date.slice(0, 7), width - pad.r, height - 4);
  canvas._geom = {n, x, pad};
}