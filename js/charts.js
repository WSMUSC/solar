// High-DPI interactive 24-hour Solar × MEA TOU Timeline Chart

export function renderSolarTouChart(canvas, { hourly, allDayOff, now, inverterKw, onSelectHour, selectedHour }) {
  if (!canvas || !hourly || hourly.length === 0) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(300, rect.width || 360);
  const height = Math.max(190, rect.height || 210);

  canvas.width = width * dpr;
  canvas.height = height * dpr;

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  const pad = { top: 24, right: 16, bottom: 32, left: 36 };
  const chartW = width - pad.left - pad.right;
  const chartH = height - pad.top - pad.bottom;

  const maxKw = Math.max(Number(inverterKw) || 7.5, ...hourly.map(h => h.kw), 6) * 1.12;
  const xForHour = (h) => pad.left + (h / 23) * chartW;
  const yForKw = (kw) => pad.top + chartH - (kw / maxKw) * chartH;

  ctx.clearRect(0, 0, width, height);

  // 1. Background MEA TOU tariff bands
  const offPeakBg = isDark ? 'rgba(139, 92, 246, 0.14)' : 'rgba(124, 58, 237, 0.08)';
  const onPeakBg = isDark ? 'rgba(244, 63, 94, 0.14)' : 'rgba(244, 63, 94, 0.08)';

  if (allDayOff) {
    ctx.fillStyle = offPeakBg;
    ctx.fillRect(pad.left, pad.top, chartW, chartH);
  } else {
    const x9 = xForHour(9);
    const x22 = xForHour(22);
    // 00:00 - 09:00 Off-Peak
    ctx.fillStyle = offPeakBg;
    ctx.fillRect(pad.left, pad.top, x9 - pad.left, chartH);
    // 09:00 - 22:00 On-Peak
    ctx.fillStyle = onPeakBg;
    ctx.fillRect(x9, pad.top, x22 - x9, chartH);
    // 22:00 - 24:00 Off-Peak
    ctx.fillStyle = offPeakBg;
    ctx.fillRect(x22, pad.top, pad.left + chartW - x22, chartH);

    // Subtle zone labels at top
    ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isDark ? '#c4b5fd' : '#6d28d9';
    ctx.fillText('OFF-PEAK', (pad.left + x9) / 2, pad.top + 13);
    ctx.fillStyle = isDark ? '#fda4af' : '#be123c';
    ctx.fillText('ON-PEAK (09–22)', (x9 + x22) / 2, pad.top + 13);
  }

  // 2. Horizontal grid lines & Y-axis labels
  const gridSteps = [0, 2, 4, 6, Math.round(inverterKw || 7.5)];
  const uniqueSteps = [...new Set(gridSteps)].filter(v => v <= maxKw);
  ctx.font = '500 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'right';

  uniqueSteps.forEach((kw) => {
    const y = yForKw(kw);
    ctx.beginPath();
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)';
    ctx.lineWidth = 1;
    ctx.setLineDash(kw === 0 ? [] : [3, 3]);
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + chartW, y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
    ctx.fillText(`${kw}kW`, pad.left - 6, y + 3);
  });

  // 3. Smooth Solar Power Area + Curve
  const pts = hourly.map(h => ({ x: xForHour(h.hour), y: yForKw(h.kw), data: h }));

  const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + chartH);
  grad.addColorStop(0, isDark ? 'rgba(251, 191, 36, 0.55)' : 'rgba(245, 158, 11, 0.45)');
  grad.addColorStop(1, isDark ? 'rgba(251, 191, 36, 0.02)' : 'rgba(245, 158, 11, 0.03)');

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pad.top + chartH);
  ctx.lineTo(pts[0].x, pts[0].y);
  for (let i = 0; i < pts.length - 1; i++) {
    const xc = (pts[i].x + pts[i + 1].x) / 2;
    const yc = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
  }
  ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  ctx.lineTo(pts[pts.length - 1].x, pad.top + chartH);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Curve stroke
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < pts.length - 1; i++) {
    const xc = (pts[i].x + pts[i + 1].x) / 2;
    const yc = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
  }
  ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  ctx.strokeStyle = isDark ? '#fbbf24' : '#d97706';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // 4. Live "Now" vertical indicator
  const nowHourFloat = now.getHours() + now.getMinutes() / 60;
  const xNow = xForHour(Math.min(23, Math.max(0, nowHourFloat)));
  ctx.beginPath();
  ctx.strokeStyle = isDark ? '#38bdf8' : '#0284c7';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([4, 3]);
  ctx.moveTo(xNow, pad.top);
  ctx.lineTo(xNow, pad.top + chartH);
  ctx.stroke();
  ctx.setLineDash([]);

  // "NOW" pill
  ctx.fillStyle = isDark ? '#38bdf8' : '#0284c7';
  ctx.font = '700 9px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NOW', Math.min(pad.left + chartW - 14, Math.max(pad.left + 14, xNow)), pad.top - 7);

  // 5. Selected hour highlight dot
  const activeHour = selectedHour !== null && selectedHour !== undefined ? selectedHour : now.getHours();
  const pt = pts[Math.min(23, Math.max(0, activeHour))];
  if (pt) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? '#fef08a' : '#f59e0b';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = isDark ? '#0f172a' : '#ffffff';
    ctx.stroke();
  }

  // 6. X-axis ticks (00, 06, 09, 12, 15, 18, 22)
  const xTicks = [0, 6, 9, 12, 15, 18, 22];
  ctx.font = '500 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
  xTicks.forEach((h) => {
    const x = xForHour(h);
    ctx.fillText(`${String(h).padStart(2, '0')}:00`, x, height - 10);
  });

  // Store hit-test geometry on canvas for pointer events
  canvas._chartMeta = { pad, chartW, onSelectHour };
}

export function bindChartInteraction(canvas) {
  if (!canvas || canvas._bound) return;
  canvas._bound = true;

  const handlePointer = (clientX) => {
    const meta = canvas._chartMeta;
    if (!meta || !meta.onSelectHour) return;
    const rect = canvas.getBoundingClientRect();
    const relX = clientX - rect.left - meta.pad.left;
    const ratio = Math.max(0, Math.min(1, relX / meta.chartW));
    const hour = Math.round(ratio * 23);
    meta.onSelectHour(hour);
  };

  canvas.addEventListener('pointerdown', (e) => handlePointer(e.clientX));
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons === 1 || e.pointerType === 'mouse') {
      handlePointer(e.clientX);
    }
  });
}
