import {
  DEFAULT_SETTINGS,
  DEFAULT_APPLIANCES,
  TOU_HOLIDAYS_2027,
  SYSTEM_CARD,
  I18N,
  formatDateKey,
  isAllDayOffPeak,
  getHolidayInfo,
  countAllDayOffPeakInYear,
  getEffectiveRates,
  getTouStatus,
  formatDuration
} from './data.js';
import { fetchSolarWeather, describeWeatherCode, buildOfflineForecast } from './weather.js';
import { renderSolarTouChart, bindChartInteraction } from './charts.js';

const STORAGE_SETTINGS = 'solar_tou_settings_v1';
const STORAGE_LOGS = 'solar_tou_logs_v1';
const STORAGE_CLEANINGS = 'solar_tou_cleanings_v1';

const state = {
  settings: loadJson(STORAGE_SETTINGS, DEFAULT_SETTINGS),
  logs: loadJson(STORAGE_LOGS, []),
  cleanings: loadJson(STORAGE_CLEANINGS, [null, null, null]),
  activeTab: 'now',
  weather: null,
  selectedHour: null,
  selectedAppliances: new Set(['washer', 'ac1']),
  plannerBatteryCovers: true,
  calMonth: new Date().getFullYear() === 2027 ? new Date().getMonth() : 0,
  calSelectedDate: formatDateKey(new Date().getFullYear() === 2027 ? new Date() : new Date(2027, 0, 1))
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return structuredClone(fallback);
    const parsed = JSON.parse(raw);
    if (Array.isArray(fallback)) return Array.isArray(parsed) ? parsed : structuredClone(fallback);
    return { ...fallback, ...parsed };
  } catch (_) {
    return structuredClone(fallback);
  }
}

function saveJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (_) {}
}

function t(key) {
  const dict = I18N[state.settings.lang] || I18N.en;
  return dict[key] ?? I18N.en[key] ?? key;
}

function applyTheme() {
  const pref = state.settings.theme;
  let theme = pref;
  if (pref === 'auto') {
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', theme);
}

function formatBaht(n) {
  return `${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ฿`;
}

function formatBahtInt(n) {
  return `${Math.round(Number(n || 0)).toLocaleString('en-US')} ฿`;
}

function updateNavLabels() {
  document.getElementById('brandTitle').textContent = t('appTitle');
  document.getElementById('brandSub').textContent =
    `${state.settings.panelKwp} kWp · ${state.settings.batteryKwh} kWh · MEA TOU 2027`;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.getElementById('langBtn').textContent = state.settings.lang === 'en' ? 'EN · ไทย' : 'ไทย · EN';
}

// ---------- TAB 1: NOW ----------
function renderNowTab() {
  const el = document.getElementById('tab-now');
  const now = new Date();
  const tou = getTouStatus(now, state.settings);
  const weather = state.weather || buildOfflineForecast(state.settings);
  const curHour = now.getHours();
  const curWeather = weather.todayHourly[curHour] || weather.todayHourly[12];
  const wDesc = describeWeatherCode(curWeather.code, state.settings.lang);

  // Determine combined Solar × TOU Hero Zone
  let heroClass = 'zone-offpeak-night';
  let pillText = t('offPeak');
  let headline = t('offPeakNight');
  let adviceType = 'offpeak';
  let adviceIcon = '🌙';
  let adviceHead = state.settings.lang === 'th'
    ? 'ช่วง Off-Peak ค่าไฟถูก เปิดเครื่องใช้ไฟฟ้าหนักได้เลย'
    : 'Cheap Off-Peak rate — great time for heavy loads';
  let adviceBody = state.settings.lang === 'th'
    ? `ค่าไฟตอนนี้ ${tou.currentRate.toFixed(2)} ฿/หน่วย เหมาะสำหรับชาร์จ EV ซักผ้า อบผ้า หรือเปิดแอร์ได้สบาย`
    : `Grid power is only ${tou.currentRate.toFixed(2)} ฿/unit right now. Ideal for EV charging, dryer, washer, or dishwasher.`;

  if (tou.allDayOff) {
    heroClass = 'zone-offpeak-allday';
    pillText = t('allDayOffPeak');
    headline = tou.holiday
      ? `${t('allDayOffPeak')} · ${tou.holiday[state.settings.lang]}`
      : t('allDayOffPeak');
    adviceType = 'offpeak';
    adviceIcon = '🎉';
    adviceHead = state.settings.lang === 'th'
      ? 'วันนี้ Off-Peak ตลอด 24 ชม.!'
      : 'All-Day Off-Peak today!';
    adviceBody = state.settings.lang === 'th'
      ? `ไม่ว่าจะแดดแรงหรือเมฆมาก ค่าไฟก็ถูกตลอดวัน (${tou.currentRate.toFixed(2)} ฿/หน่วย) และแดดกลางวันยังช่วยชาร์จแบต 16 kWh + ขายไฟส่วนเกินได้ด้วย`
      : `Low rate (${tou.currentRate.toFixed(2)} ฿/unit) all day regardless of clouds. Daytime solar will still fill your 16 kWh battery and export surplus.`;
  } else if (tou.isOnPeak) {
    if (curWeather.kw >= 2.2) {
      heroClass = 'zone-onpeak-solar';
      pillText = t('onPeak');
      headline = t('freeSolarPeak');
      adviceType = 'good';
      adviceIcon = '☀️';
      adviceHead = state.settings.lang === 'th'
        ? `แดดดี! คาดว่าแผงผลิตได้ ~${curWeather.kw.toFixed(1)} kW`
        : `Strong sunshine! Est. ~${curWeather.kw.toFixed(1)} kW solar output`;
      adviceBody = state.settings.lang === 'th'
        ? `การใช้ไฟ Solar ตอนนี้ช่วยประหยัดค่าไฟ On-Peak (${tou.rates.onPeak.toFixed(2)} ฿) แทนที่จะขายคืน (${tou.rates.exportRate.toFixed(2)} ฿) เหมาะเปิดซักผ้า/แอร์ตอนนี้`
        : `Running appliances on solar right now saves ${tou.rates.onPeak.toFixed(2)} ฿/unit On-Peak grid power (worth ~3× more than exporting at ${tou.rates.exportRate.toFixed(2)} ฿).`;
    } else {
      heroClass = 'zone-onpeak-danger';
      pillText = t('onPeak');
      headline = t('onPeakDanger');
      adviceType = 'danger';
      adviceIcon = '⚠️';
      adviceHead = state.settings.lang === 'th'
        ? 'ช่วง On-Peak แดดน้อย — ให้แบตเตอรี่ 16 kWh ช่วยจ่ายไฟ'
        : 'Expensive On-Peak with low solar — lean on your 16 kWh battery';
      adviceBody = state.settings.lang === 'th'
        ? `หากแบตเหลือน้อย ควรเลื่อนการชาร์จ EV หรืออบผ้าไปหลัง 22:00 น. เพื่อประหยัดเกือบครึ่ง (${tou.rates.onPeak.toFixed(2)} → ${tou.rates.offPeak.toFixed(2)} ฿/หน่วย)`
        : `Avoid heavy loads like EV charging or dryer until 22:00 Off-Peak unless your battery SOC is high. Saves ${(tou.rates.onPeak - tou.rates.offPeak).toFixed(2)} ฿/unit.`;
    }
  }

  const countdownPrefix = tou.isOnPeak ? t('untilOffPeak') : t('untilOnPeak');
  const nextTimeStr = tou.nextChange.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const clockStr = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  // Battery fill assessment
  const battKwh = Number(state.settings.batteryKwh) || 16.08;
  const estSurplusRatio = weather.todayKwh / (battKwh + 12); // ~12 kWh typical daytime base load
  let battStatus = state.settings.lang === 'th' ? 'ชาร์จเต็มง่าย + มีขายไฟ' : 'Easy 100% + Export';
  let battBadge = 'badge-good';
  if (estSurplusRatio < 0.7) {
    battStatus = state.settings.lang === 'th' ? 'แดดน้อย อาจชาร์จไม่เต็ม' : 'Cloudy · Partial charge';
    battBadge = 'badge-onpeak';
  } else if (estSurplusRatio < 1.05) {
    battStatus = state.settings.lang === 'th' ? 'น่าจะเกือบเต็ม' : 'Likely ~80–100%';
    battBadge = 'badge-solar';
  }

  const inspectHour = state.selectedHour !== null ? state.selectedHour : curHour;
  const hData = weather.todayHourly[inspectHour] || curWeather;
  const hIsOnPeak = !tou.allDayOff && inspectHour >= 9 && inspectHour < 22;
  const hRate = hIsOnPeak ? tou.rates.onPeak : tou.rates.offPeak;

  const forecastHtml = weather.daily.map((d, idx) => {
    const dt = new Date(d.dateStr + 'T12:00:00');
    const dayName = idx === 0
      ? (state.settings.lang === 'th' ? 'วันนี้' : 'Today')
      : dt.toLocaleDateString(state.settings.lang === 'th' ? 'th-TH' : 'en-US', { weekday: 'short' });
    const desc = describeWeatherCode(d.code, state.settings.lang);
    const offDay = isAllDayOffPeak(dt);
    return `
      <div class="forecast-day ${offDay ? 'is-offpeak-day' : ''}">
        <div class="forecast-day-name">${dayName}${offDay ? ' 💜' : ''}</div>
        <div class="forecast-day-icon">${desc.icon}</div>
        <div class="forecast-day-kwh">${d.kwh} kWh</div>
        <div class="forecast-day-meta">${d.tempMax}° · 💧${d.rainProb}%</div>
      </div>
    `;
  }).join('');

  el.innerHTML = `
    <div class="hero-card ${heroClass}">
      <div class="hero-top">
        <span class="hero-pill">● ${pillText}</span>
        <span class="hero-clock" id="liveClock">${clockStr}</span>
      </div>
      <div class="hero-headline">${headline}</div>
      <div class="hero-countdown">
        <span>⏱️ ${countdownPrefix} <strong id="liveCountdown">${formatDuration(tou.msLeft, state.settings.lang)}</strong> (${nextTimeStr})</span>
      </div>
      <div class="hero-metrics">
        <div>
          <div class="hero-metric-label">${t('gridRateNow')}</div>
          <div class="hero-metric-val">${tou.currentRate.toFixed(2)} ฿</div>
        </div>
        <div>
          <div class="hero-metric-label">${t('solarNow')}</div>
          <div class="hero-metric-val">${curWeather.kw.toFixed(1)} kW</div>
        </div>
        <div>
          <div class="hero-metric-label">${t('sellRate')}</div>
          <div class="hero-metric-val">${tou.rates.exportRate.toFixed(2)} ฿</div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="advice-box ${adviceType}">
        <div class="advice-icon">${adviceIcon}</div>
        <div class="advice-text">
          <strong>${adviceHead}</strong>
          ${adviceBody}
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="stat-card">
        <div class="stat-label">${t('todaySolar')}</div>
        <div class="stat-value" style="color: var(--solar-text);">${weather.todayKwh} kWh</div>
        <div class="stat-sub">🌅 ${weather.sunrise} · 🌇 ${weather.sunset}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${t('weatherNow')} · ${state.settings.locationName.split(',')[0]}</div>
        <div class="stat-value">${wDesc.icon} ${curWeather.temp}°C</div>
        <div class="stat-sub">${wDesc.label} · ☁️ ${curWeather.cloud}%</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">${t('timelineTitle')}</div>
          <div class="card-sub">${t('timelineSub')}</div>
        </div>
        <button class="icon-btn" id="refreshWeatherBtn" type="button">↻ ${t('refreshWeather')}</button>
      </div>
      <div class="chart-wrap">
        <canvas id="solarTouCanvas"></canvas>
      </div>
      <div class="chart-inspect" id="chartInspect">
        <div>
          <strong>${String(inspectHour).padStart(2, '0')}:00</strong> ·
          <span style="color:var(--solar-text);font-weight:700;">☀️ ${hData.kw.toFixed(2)} kW</span> ·
          ${hData.temp}°C · ☁️ ${hData.cloud}% · 💧 ${hData.rainProb}%
        </div>
        <span class="badge ${hIsOnPeak ? 'badge-onpeak' : 'badge-offpeak'}">
          ${hIsOnPeak ? 'ON-PEAK' : 'OFF-PEAK'} · ${hRate.toFixed(2)} ฿
        </span>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:10px; font-size:11.5px; color:var(--text-muted);">
        <span>${t('batteryOutlook')}: <span class="badge ${battBadge}">${battStatus}</span></span>
        <span>${weather.source === 'live' ? `🟢 ${t('liveWeather')}` : `🟡 ${t('offlineMode')}`}</span>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">${t('sevenDayTitle')}</div>
          <div class="card-sub">💜 = All-Day MEA Off-Peak</div>
        </div>
      </div>
      <div class="forecast-strip">${forecastHtml}</div>
    </div>
  `;

  const canvas = document.getElementById('solarTouCanvas');
  bindChartInteraction(canvas);
  renderSolarTouChart(canvas, {
    hourly: weather.todayHourly,
    allDayOff: tou.allDayOff,
    now,
    inverterKw: state.settings.inverterKw,
    selectedHour: state.selectedHour,
    onSelectHour: (h) => {
      if (state.selectedHour !== h) {
        state.selectedHour = h;
        renderNowTab();
      }
    }
  });

  document.getElementById('refreshWeatherBtn')?.addEventListener('click', async () => {
    const btn = document.getElementById('refreshWeatherBtn');
    if (btn) btn.textContent = '...';
    state.weather = await fetchSolarWeather(state.settings, true);
    renderNowTab();
  });
}

// ---------- TAB 2: PLANNER ----------
function renderPlannerTab() {
  const el = document.getElementById('tab-planner');
  const now = new Date();
  const tou = getTouStatus(now, state.settings);
  const weather = state.weather || buildOfflineForecast(state.settings);
  const curKw = weather.todayHourly[now.getHours()]?.kw || 0;

  let totalKw = 0;
  let totalKwh = 0;
  DEFAULT_APPLIANCES.forEach((a) => {
    if (state.selectedAppliances.has(a.id)) {
      totalKw += a.kw;
      totalKwh += a.kw * a.hours;
    }
  });

  const costOnPeak = totalKwh * tou.rates.onPeak;
  const costOffPeak = totalKwh * tou.rates.offPeak;
  const costExportOpp = totalKwh * tou.rates.exportRate; // opportunity cost of using solar instead of selling

  // Effective cost if run right now
  let costNow = costOffPeak;
  let nowLabel = 'Off-Peak Grid';
  if (tou.isOnPeak) {
    if (state.plannerBatteryCovers || curKw >= totalKw) {
      costNow = costExportOpp;
      nowLabel = 'Solar / Battery';
    } else {
      const solarShare = Math.min(1, curKw / Math.max(0.1, totalKw));
      costNow = totalKwh * (solarShare * tou.rates.exportRate + (1 - solarShare) * tou.rates.onPeak);
      nowLabel = solarShare > 0.1 ? 'Solar + On-Peak' : 'On-Peak Grid';
    }
  }

  let verdictIcon = '✅';
  let verdictClass = 'good';
  let verdictTitle = 'Good to run now!';
  let verdictBody = `Estimated cost: ${formatBaht(costNow)} (${nowLabel}).`;

  if (totalKwh === 0) {
    verdictIcon = '👆';
    verdictClass = 'offpeak';
    verdictTitle = 'Tap appliances above to calculate';
    verdictBody = 'Compare running on solar/battery vs. MEA Off-Peak vs. On-Peak.';
  } else if (tou.isOnPeak && !state.plannerBatteryCovers && curKw < totalKw * 0.7) {
    verdictIcon = '⏳';
    verdictClass = 'danger';
    verdictTitle = `Wait for 22:00 Off-Peak (save ${formatBaht(costNow - costOffPeak)})`;
    verdictBody = `Running ${totalKw.toFixed(1)} kW right now pulls expensive On-Peak grid (${tou.rates.onPeak.toFixed(2)} ฿/unit). Wait ${formatDuration(tou.msLeft, state.settings.lang)} or wait for midday solar.`;
  } else if (!tou.isOnPeak) {
    verdictIcon = '💜';
    verdictClass = 'offpeak';
    verdictTitle = 'Run now on cheap Off-Peak!';
    verdictBody = `You are in ${tou.allDayOff ? 'All-Day Off-Peak' : 'Night Off-Peak'} (${tou.rates.offPeak.toFixed(2)} ฿/unit). Saving ${formatBaht(costOnPeak - costOffPeak)} vs. On-Peak.`;
  } else {
    verdictTitle = 'Run now on Solar / Battery!';
    verdictBody = `Self-consuming solar saves ${formatBaht(costOnPeak - costExportOpp)} vs. buying On-Peak grid power. (Opportunity cost vs. exporting: ${formatBaht(costExportOpp)})`;
  }

  const chipsHtml = DEFAULT_APPLIANCES.map((a) => {
    const sel = state.selectedAppliances.has(a.id);
    return `
      <button class="appliance-chip ${sel ? 'selected' : ''}" data-app="${a.id}" type="button">
        <span class="appliance-emoji">${a.icon}</span>
        <div>
          <div class="appliance-name">${a.name[state.settings.lang]}</div>
          <div class="appliance-meta">${a.kw} kW · ${a.hours}h (${(a.kw * a.hours).toFixed(1)} kWh)</div>
        </div>
      </button>
    `;
  }).join('');

  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">${t('plannerTitle')}</div>
          <div class="card-sub">${t('plannerSub')}</div>
        </div>
      </div>
      <div class="appliance-grid">${chipsHtml}</div>
      <div class="toggle-row">
        <span>🔋 ${t('batteryAssumed')}</span>
        <button class="switch ${state.plannerBatteryCovers ? 'on' : ''}" id="plannerBattToggle" type="button" aria-label="Toggle battery coverage"></button>
      </div>
    </div>

    <div class="card">
      <div class="grid-2" style="margin-bottom: 12px;">
        <div class="stat-card" style="box-shadow:none; background:var(--surface-soft);">
          <div class="stat-label">${t('selectedLoad')}</div>
          <div class="stat-value">${totalKw.toFixed(1)} kW</div>
          <div class="stat-sub">Inverter max: ${state.settings.inverterKw} kW · Batt: ${state.settings.batteryMaxKw} kW</div>
        </div>
        <div class="stat-card" style="box-shadow:none; background:var(--surface-soft);">
          <div class="stat-label">${t('totalEnergy')}</div>
          <div class="stat-value">${totalKwh.toFixed(1)} kWh</div>
          <div class="stat-sub">${Math.round((totalKwh / state.settings.batteryKwh) * 100)}% of 16 kWh battery</div>
        </div>
      </div>

      <div class="advice-box ${verdictClass}">
        <div class="advice-icon">${verdictIcon}</div>
        <div class="advice-text">
          <strong>${verdictTitle}</strong>
          ${verdictBody}
        </div>
      </div>

      <div class="compare-grid">
        <div class="compare-box best">
          <div class="compare-label">${t('costSolar')}</div>
          <div class="compare-price" style="color:var(--good-text);">${formatBaht(costExportOpp)}</div>
          <div class="compare-note">vs. selling @ ${tou.rates.exportRate.toFixed(2)} ฿</div>
        </div>
        <div class="compare-box">
          <div class="compare-label">${t('costOffPeak')}</div>
          <div class="compare-price" style="color:var(--offpeak-text);">${formatBaht(costOffPeak)}</div>
          <div class="compare-note">22:00–09:00 / 118 days</div>
        </div>
        <div class="compare-box">
          <div class="compare-label">${t('costOnPeak')}</div>
          <div class="compare-price" style="color:var(--onpeak-text);">${formatBaht(costOnPeak)}</div>
          <div class="compare-note">Mon–Fri 09:00–22:00</div>
        </div>
      </div>
    </div>
  `;

  el.querySelectorAll('[data-app]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.app;
      if (state.selectedAppliances.has(id)) state.selectedAppliances.delete(id);
      else state.selectedAppliances.add(id);
      renderPlannerTab();
    });
  });

  document.getElementById('plannerBattToggle')?.addEventListener('click', () => {
    state.plannerBatteryCovers = !state.plannerBatteryCovers;
    renderPlannerTab();
  });
}

// ---------- TAB 3: TOU 2027 CALENDAR ----------
function renderCalendarTab() {
  const el = document.getElementById('tab-calendar');
  const year = 2027;
  const month = state.calMonth;
  const months = t('months');
  const dows = t('weekdaysShort');
  const todayKey = formatDateKey(new Date());
  const rates = getEffectiveRates(state.settings);

  const firstDay = new Date(year, month, 1);
  // Monday-first grid (matching the official Thai TOU calendar!)
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let cellsHtml = dows.map(d => `<div class="cal-dow">${d}</div>`).join('');
  for (let i = 0; i < startOffset; i++) {
    cellsHtml += `<div class="cal-cell empty"></div>`;
  }

  let monthOffCount = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(year, month, day);
    const key = formatDateKey(dt);
    const off = isAllDayOffPeak(dt);
    const hol = getHolidayInfo(dt);
    if (off) monthOffCount++;
    const cls = [
      'cal-cell',
      off ? 'offpeak' : '',
      key === todayKey ? 'today' : '',
      key === state.calSelectedDate ? 'selected' : ''
    ].join(' ');
    cellsHtml += `
      <button class="${cls}" data-date="${key}" type="button">
        <span>${day}</span>
        ${hol ? '<span class="cal-dot"></span>' : ''}
      </button>
    `;
  }

  // Selected date detail
  const selDt = new Date(state.calSelectedDate + 'T12:00:00');
  const selOff = isAllDayOffPeak(selDt);
  const selHol = getHolidayInfo(selDt);
  const selNice = selDt.toLocaleDateString(state.settings.lang === 'th' ? 'th-TH' : 'en-US', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });

  // Upcoming weekday/official holidays in 2027
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const upcoming = Object.entries(TOU_HOLIDAYS_2027)
    .map(([k, info]) => ({ key: k, date: new Date(k + 'T12:00:00'), info }))
    .filter(item => item.date >= todayStart)
    .slice(0, 6);

  const holListHtml = (upcoming.length ? upcoming : Object.entries(TOU_HOLIDAYS_2027).slice(0, 6).map(([k, info]) => ({
    key: k, date: new Date(k + 'T12:00:00'), info
  }))).map(item => `
    <div class="holiday-row">
      <span>${item.info[state.settings.lang]}</span>
      <span class="holiday-date">${item.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', weekday: 'short' })}</span>
    </div>
  `).join('');

  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">${t('calTitle')}</div>
          <div class="card-sub">${countAllDayOffPeakInYear(2027)} All-Day Off-Peak days · ${monthOffCount} days in ${months[month]}</div>
        </div>
      </div>

      <div class="cal-nav">
        <button class="icon-btn" id="calPrev" type="button">←</button>
        <div class="cal-month-title">${months[month]} 2027 (2570)</div>
        <button class="icon-btn" id="calNext" type="button">→</button>
      </div>

      <div class="cal-grid">${cellsHtml}</div>

      <div class="chart-inspect" style="margin-top: 14px;">
        <div>
          <strong>${selNice}</strong>
          <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">
            ${selHol ? `🎉 ${selHol[state.settings.lang]} · ` : ''}${selOff ? '00:00–24:00 Off-Peak' : 'On-Peak 09:00–22:00 · Off-Peak 22:00–09:00'}
          </div>
        </div>
        <span class="badge ${selOff ? 'badge-offpeak' : 'badge-onpeak'}">
          ${selOff ? 'ALL-DAY OFF-PEAK' : 'WEEKDAY TOU'}
        </span>
      </div>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom: 10px;">${t('upcomingHolidays')}</div>
      <div class="holiday-list">${holListHtml}</div>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom: 10px;">${t('meaRatesTitle')}</div>
      <div class="spec-row">
        <span class="spec-key">On-Peak (Mon–Fri 09:00–22:00)</span>
        <span class="spec-val" style="color:var(--onpeak-text);">${rates.onPeak.toFixed(2)} ฿/unit <small>(base ${state.settings.onPeakBase})</small></span>
      </div>
      <div class="spec-row">
        <span class="spec-key">Off-Peak (22:00–09:00 &amp; 118 days)</span>
        <span class="spec-val" style="color:var(--offpeak-text);">${rates.offPeak.toFixed(2)} ฿/unit <small>(base ${state.settings.offPeakBase})</small></span>
      </div>
      <div class="spec-row">
        <span class="spec-key">Ft + VAT</span>
        <span class="spec-val">+${state.settings.ftRate} ฿ + ${state.settings.vatPercent}% VAT</span>
      </div>
      <div class="spec-row">
        <span class="spec-key">Grid Export Sell Rate</span>
        <span class="spec-val" style="color:var(--good-text);">${rates.exportRate.toFixed(2)} ฿/unit</span>
      </div>
      <div class="spec-row">
        <span class="spec-key">MEA Monthly Service Charge</span>
        <span class="spec-val">${state.settings.serviceCharge} ฿/month</span>
      </div>
    </div>
  `;

  document.getElementById('calPrev')?.addEventListener('click', () => {
    state.calMonth = (state.calMonth + 11) % 12;
    renderCalendarTab();
  });
  document.getElementById('calNext')?.addEventListener('click', () => {
    state.calMonth = (state.calMonth + 1) % 12;
    renderCalendarTab();
  });
  el.querySelectorAll('[data-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.calSelectedDate = btn.dataset.date;
      renderCalendarTab();
    });
  });
}

// ---------- TAB 4: LOG & ROI ----------
function renderLogTab() {
  const el = document.getElementById('tab-log');
  const rates = getEffectiveRates(state.settings);
  const weather = state.weather || buildOfflineForecast(state.settings);
  const todayStr = formatDateKey(new Date());

  // Compute totals from logs
  let totalProduced = 0;
  let totalExported = 0;
  let totalSavedThb = 0;
  let totalEarnedThb = 0;

  state.logs.forEach((l) => {
    totalProduced += l.produced;
    totalExported += l.exported;
    totalSavedThb += l.savedThb;
    totalEarnedThb += l.earnedThb;
  });

  const totalBenefit = totalSavedThb + totalEarnedThb;
  const sysCost = Number(state.settings.systemCostThb) || 450000;
  const pct = Math.min(100, (totalBenefit / sysCost) * 100);
  const avgDaily = state.logs.length > 0 ? totalBenefit / state.logs.length : 0;
  const estYearsLeft = avgDaily > 10 ? ((sysCost - totalBenefit) / (avgDaily * 365)).toFixed(1) : '—';

  const cleaningsHtml = state.cleanings.map((dt, idx) => `
    <button class="cleaning-btn ${dt ? 'done' : ''}" data-clean="${idx}" type="button">
      <div>${dt ? '✅' : '🧽'} Clean #${idx + 1}</div>
      <div style="font-size:10.5px; opacity:0.8; margin-top:2px;">${dt || 'Tap to mark'}</div>
    </button>
  `).join('');

  const logsHtml = state.logs.length === 0
    ? `<div style="text-align:center; padding:18px; color:var(--text-muted); font-size:13px;">No daily logs yet. Open ATMOZEN → enter today's kWh above!</div>`
    : state.logs.slice().reverse().slice(0, 15).map((l, revIdx) => {
        const origIdx = state.logs.length - 1 - revIdx;
        const healthAlert = l.forecastKwh && l.produced < l.forecastKwh * 0.65
          ? `<span class="badge badge-onpeak" style="margin-left:6px;">⚠️ Low vs ${l.forecastKwh} kWh</span>`
          : '';
        return `
          <div class="log-item">
            <div>
              <strong>${l.date}</strong>${healthAlert}
              <div style="color:var(--text-muted); margin-top:2px;">
                ☀️ ${l.produced} kWh · 📤 Export ${l.exported} kWh · 📥 Import ${l.imported} kWh
              </div>
            </div>
            <div style="text-align:right;">
              <strong style="color:var(--good-text);">+${formatBahtInt(l.savedThb + l.earnedThb)}</strong>
              <div><button class="icon-btn" data-del-log="${origIdx}" type="button" style="padding:2px 6px; font-size:10px; margin-top:4px;">✕</button></div>
            </div>
          </div>
        `;
      }).join('');

  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">${t('logTitle')}</div>
          <div class="card-sub">${t('logSub')}</div>
        </div>
      </div>
      <form id="dailyLogForm">
        <div class="form-grid" style="margin-bottom: 12px;">
          <div class="field">
            <label for="logDate">Date</label>
            <input id="logDate" type="date" value="${todayStr}" required />
          </div>
          <div class="field">
            <label for="logProduced">Solar Produced (kWh)</label>
            <input id="logProduced" type="number" step="0.1" min="0" placeholder="e.g. ${weather.todayKwh}" required />
          </div>
          <div class="field">
            <label for="logExported">Grid Exported (kWh)</label>
            <input id="logExported" type="number" step="0.1" min="0" placeholder="e.g. 12.0" value="0" />
          </div>
          <div class="field">
            <label for="logImported">Grid Imported (kWh)</label>
            <input id="logImported" type="number" step="0.1" min="0" placeholder="e.g. 4.5" value="0" />
          </div>
        </div>
        <button class="btn btn-primary" type="submit">＋ ${t('addLog')}</button>
      </form>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">${t('paybackTitle')}</div>
          <div class="card-sub">Logged ${state.logs.length} days · Est. payback at current pace: <strong>${estYearsLeft} yrs</strong></div>
        </div>
        <button class="icon-btn" id="exportCsvBtn" type="button">⬇ CSV</button>
      </div>
      <div style="display:flex; justify-content:space-between; font-size:13px; font-weight:700;">
        <span style="color:var(--good-text);">${formatBahtInt(totalBenefit)} recovered</span>
        <span>${pct.toFixed(1)}%</span>
      </div>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      <div class="grid-2" style="margin-top:12px; margin-bottom:0;">
        <div class="stat-card" style="box-shadow:none; background:var(--surface-soft);">
          <div class="stat-label">Self-Use Savings</div>
          <div class="stat-value" style="font-size:18px; color:var(--good-text);">${formatBahtInt(totalSavedThb)}</div>
          <div class="stat-sub">${(totalProduced - totalExported).toFixed(1)} kWh self-used</div>
        </div>
        <div class="stat-card" style="box-shadow:none; background:var(--surface-soft);">
          <div class="stat-label">Grid Export Earned</div>
          <div class="stat-value" style="font-size:18px; color:var(--solar-text);">${formatBahtInt(totalEarnedThb)}</div>
          <div class="stat-sub">${totalExported.toFixed(1)} kWh @ ${rates.exportRate.toFixed(2)} ฿</div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom: 10px;">${t('cleaningTitle')}</div>
      <div class="cleaning-grid">${cleaningsHtml}</div>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom: 10px;">Recent ATMOZEN Logs</div>
      ${logsHtml}
    </div>
  `;

  document.getElementById('dailyLogForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const date = document.getElementById('logDate').value;
    const produced = parseFloat(document.getElementById('logProduced').value) || 0;
    const exported = parseFloat(document.getElementById('logExported').value) || 0;
    const imported = parseFloat(document.getElementById('logImported').value) || 0;

    const dt = new Date(date + 'T12:00:00');
    const allDayOff = isAllDayOffPeak(dt);
    // Self-consumed solar avoids On-Peak on weekdays (~85% of solar+battery offsets On-Peak) or Off-Peak on purple days
    const avoidedRate = allDayOff ? rates.offPeak : (rates.onPeak * 0.85 + rates.offPeak * 0.15);
    const selfUsed = Math.max(0, produced - exported);
    const savedThb = selfUsed * avoidedRate;
    const earnedThb = exported * rates.exportRate;
    const forecastKwh = date === todayStr ? weather.todayKwh : null;

    // Replace existing entry for same date or push new
    const existingIdx = state.logs.findIndex(l => l.date === date);
    const entry = { date, produced, exported, imported, savedThb, earnedThb, forecastKwh };
    if (existingIdx >= 0) state.logs[existingIdx] = entry;
    else state.logs.push(entry);

    state.logs.sort((a, b) => a.date.localeCompare(b.date));
    saveJson(STORAGE_LOGS, state.logs);
    renderLogTab();
  });

  el.querySelectorAll('[data-clean]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.clean);
      state.cleanings[idx] = state.cleanings[idx] ? null : formatDateKey(new Date());
      saveJson(STORAGE_CLEANINGS, state.cleanings);
      renderLogTab();
    });
  });

  el.querySelectorAll('[data-del-log]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delLog);
      state.logs.splice(idx, 1);
      saveJson(STORAGE_LOGS, state.logs);
      renderLogTab();
    });
  });

  document.getElementById('exportCsvBtn')?.addEventListener('click', () => {
    if (!state.logs.length) return;
    const rows = [
      ['Date', 'Produced_kWh', 'Exported_kWh', 'Imported_kWh', 'Saved_THB', 'Export_Earned_THB'],
      ...state.logs.map(l => [l.date, l.produced, l.exported, l.imported, l.savedThb.toFixed(2), l.earnedThb.toFixed(2)])
    ];
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `solar-tou-logs-${formatDateKey(new Date())}.csv`;
    a.click();
  });
}

// ---------- TAB 5: GUIDE & SYSTEM CARD ----------
function renderGuideTab() {
  const el = document.getElementById('tab-guide');
  const warrantyRows = SYSTEM_CARD.warranties.map(w => `
    <div class="spec-row">
      <span class="spec-key">${w.item[state.settings.lang]}</span>
      <span class="spec-val">${w.years} <small style="color:var(--text-muted);">(until ${w.until})</small></span>
    </div>
  `).join('');

  el.innerHTML = `
    <div class="card">
      <div class="card-title">${t('guideTitle')}</div>
      <div class="card-sub">${t('guideSub')}</div>

      <div class="flow-diagram">
        <div class="flow-node solar">
          <div class="flow-node-title">☀️ SOLAR = MAKE</div>
          <div class="flow-node-desc">12 panels making power (up to 7.5 kW AC).</div>
        </div>
        <div class="flow-node house">
          <div class="flow-node-title">🏠 HOUSE = USE</div>
          <div class="flow-node-desc">What your home is using right now.</div>
        </div>
        <div class="flow-node battery">
          <div class="flow-node-title">🔋 BATTERY = STORE</div>
          <div class="flow-node-desc">16 kWh tank · Charging (in) or Supplying (out).</div>
        </div>
        <div class="flow-node grid">
          <div class="flow-node-title">⚡ GRID = BUY / SELL</div>
          <div class="flow-node-desc">Grid → House = <strong>BUY</strong><br>Solar → Grid = <strong>SELL</strong></div>
        </div>
      </div>

      <div class="advice-box good" style="margin-top:10px;">
        <div class="advice-icon">💡</div>
        <div class="advice-text">
          <strong>kW vs. kWh (The #1 Rule)</strong>
          <strong>kW</strong> = how fast electricity is flowing right now.<br>
          <strong>kWh</strong> = how much total energy was made or used today.
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:10px;">30-Second Daily Check in ATMOZEN</div>
      <ul class="guide-list">
        <li><strong>1. Solar:</strong> Does output match today's weather &amp; sun?</li>
        <li><strong>2. House:</strong> How much power is the house using right now?</li>
        <li><strong>3. Battery:</strong> Is it Charging (filling up) or Discharging (helping the house)?</li>
        <li><strong>4. Grid:</strong> Look at the arrow — toward House = <strong>BUY</strong>, toward Grid = <strong>SELL (Export)</strong>.</li>
        <li><strong>5. Alerts:</strong> Any repeated warning or offline device?</li>
      </ul>
    </div>

    <div class="grid-2">
      <div class="card" style="margin-bottom:0;">
        <div class="card-title" style="color:var(--good-text); margin-bottom:8px;">✅ Usually Normal</div>
        <ul class="guide-list" style="font-size:12px;">
          <li>Bumpy solar graph on cloudy days</li>
          <li>Selling in the afternoon &amp; buying at night</li>
          <li>Battery stopping slightly before 0% or 100%</li>
          <li>Small grid import while solar is running</li>
        </ul>
      </div>
      <div class="card" style="margin-bottom:0;">
        <div class="card-title" style="color:var(--onpeak-text); margin-bottom:8px;">🔎 Worth Checking</div>
        <ul class="guide-list" style="font-size:12px;">
          <li>Very low output <strong>repeatedly</strong> on sunny days</li>
          <li>One panel/microinverter lagging behind others</li>
          <li>Battery refuses to charge/discharge repeatedly</li>
          <li>Same Alert returning or device stays offline</li>
        </ul>
      </div>
    </div>

    <div class="card" style="margin-top:14px;">
      <div class="card-title" style="margin-bottom:10px;">${t('systemCardTitle')}</div>
      <div class="spec-row"><span class="spec-key">System</span><span class="spec-val">${SYSTEM_CARD.brand}</span></div>
      <div class="spec-row"><span class="spec-key">Panels</span><span class="spec-val">${SYSTEM_CARD.panels}</span></div>
      <div class="spec-row"><span class="spec-key">Microinverters</span><span class="spec-val">${SYSTEM_CARD.inverters}</span></div>
      <div class="spec-row"><span class="spec-key">Battery</span><span class="spec-val">${SYSTEM_CARD.battery}</span></div>
      <div class="spec-row"><span class="spec-key">Grid &amp; Meter</span><span class="spec-val">${SYSTEM_CARD.grid}</span></div>
      <div class="spec-row"><span class="spec-key">Installer</span><span class="spec-val">${SYSTEM_CARD.installer}</span></div>
      <div class="spec-row"><span class="spec-key">Support Phone</span><span class="spec-val"><a href="tel:020266920" style="color:var(--blue); text-decoration:none;">${SYSTEM_CARD.installerTel}</a></span></div>
      <div class="spec-row"><span class="spec-key">Quotation Ref</span><span class="spec-val">${SYSTEM_CARD.quoteRef}</span></div>
      <div style="margin-top:10px; padding-top:8px; border-top:1px solid var(--border);">
        <div style="font-size:12px; font-weight:700; color:var(--text-muted); margin-bottom:4px;">Warranties</div>
        ${warrantyRows}
      </div>
    </div>
  `;
}

// ---------- SETTINGS MODAL ----------
function openSettings() {
  const s = state.settings;
  document.getElementById('setLocation').value = s.locationName;
  document.getElementById('setLatLon').value = `${s.lat}, ${s.lon}`;
  document.getElementById('setPanelKwp').value = s.panelKwp;
  document.getElementById('setInverterKw').value = s.inverterKw;
  document.getElementById('setBatteryKwh').value = s.batteryKwh;
  document.getElementById('setSystemCost').value = s.systemCostThb;
  document.getElementById('setOnPeakBase').value = s.onPeakBase;
  document.getElementById('setOffPeakBase').value = s.offPeakBase;
  document.getElementById('setFtRate').value = s.ftRate;
  document.getElementById('setExportRate').value = s.exportRate;
  document.getElementById('settingsModal').classList.add('open');
}

function closeSettings() {
  document.getElementById('settingsModal').classList.remove('open');
}

function renderActiveTab() {
  updateNavLabels();
  if (state.activeTab === 'now') renderNowTab();
  else if (state.activeTab === 'planner') renderPlannerTab();
  else if (state.activeTab === 'calendar') renderCalendarTab();
  else if (state.activeTab === 'log') renderLogTab();
  else if (state.activeTab === 'guide') renderGuideTab();
}

// ---------- INIT & EVENTS ----------
function init() {
  applyTheme();
  updateNavLabels();

  // Tab navigation
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${state.activeTab}`));
      renderActiveTab();
    });
  });

  // Language toggle
  document.getElementById('langBtn').addEventListener('click', () => {
    state.settings.lang = state.settings.lang === 'en' ? 'th' : 'en';
    saveJson(STORAGE_SETTINGS, state.settings);
    renderActiveTab();
  });

  // Theme toggle
  document.getElementById('themeBtn').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme');
    state.settings.theme = cur === 'dark' ? 'light' : 'dark';
    saveJson(STORAGE_SETTINGS, state.settings);
    applyTheme();
    renderActiveTab();
  });

  // Settings modal
  document.getElementById('settingsBtn').addEventListener('click', openSettings);
  document.getElementById('closeSettingsBtn').addEventListener('click', closeSettings);
  document.getElementById('settingsModal').addEventListener('click', (e) => {
    if (e.target.id === 'settingsModal') closeSettings();
  });

  document.getElementById('gpsBtn').addEventListener('click', () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      const lat = pos.coords.latitude.toFixed(4);
      const lon = pos.coords.longitude.toFixed(4);
      document.getElementById('setLatLon').value = `${lat}, ${lon}`;
      document.getElementById('setLocation').value = 'My Location (GPS)';
    });
  });

  document.getElementById('resetSettingsBtn').addEventListener('click', async () => {
    state.settings = structuredClone(DEFAULT_SETTINGS);
    saveJson(STORAGE_SETTINGS, state.settings);
    applyTheme();
    closeSettings();
    state.weather = await fetchSolarWeather(state.settings, true);
    renderActiveTab();
  });

  document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const parts = document.getElementById('setLatLon').value.split(',').map(s => parseFloat(s.trim()));
    state.settings = {
      ...state.settings,
      locationName: document.getElementById('setLocation').value.trim() || DEFAULT_SETTINGS.locationName,
      lat: Number.isFinite(parts[0]) ? parts[0] : state.settings.lat,
      lon: Number.isFinite(parts[1]) ? parts[1] : state.settings.lon,
      panelKwp: parseFloat(document.getElementById('setPanelKwp').value) || DEFAULT_SETTINGS.panelKwp,
      inverterKw: parseFloat(document.getElementById('setInverterKw').value) || DEFAULT_SETTINGS.inverterKw,
      batteryKwh: parseFloat(document.getElementById('setBatteryKwh').value) || DEFAULT_SETTINGS.batteryKwh,
      systemCostThb: parseFloat(document.getElementById('setSystemCost').value) || DEFAULT_SETTINGS.systemCostThb,
      onPeakBase: parseFloat(document.getElementById('setOnPeakBase').value) || DEFAULT_SETTINGS.onPeakBase,
      offPeakBase: parseFloat(document.getElementById('setOffPeakBase').value) || DEFAULT_SETTINGS.offPeakBase,
      ftRate: parseFloat(document.getElementById('setFtRate').value) || 0,
      exportRate: parseFloat(document.getElementById('setExportRate').value) || 0
    };
    saveJson(STORAGE_SETTINGS, state.settings);
    closeSettings();
    state.weather = await fetchSolarWeather(state.settings, true);
    renderActiveTab();
  });

  // Initial render with offline model, then hydrate with live Open-Meteo weather
  state.weather = buildOfflineForecast(state.settings);
  renderActiveTab();

  fetchSolarWeather(state.settings).then((w) => {
    state.weather = w;
    if (state.activeTab === 'now' || state.activeTab === 'planner') {
      renderActiveTab();
    }
  });

  // Live clock & countdown every second
  setInterval(() => {
    const clockEl = document.getElementById('liveClock');
    const cdEl = document.getElementById('liveCountdown');
    if (clockEl && cdEl) {
      const now = new Date();
      const tou = getTouStatus(now, state.settings);
      clockEl.textContent = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      cdEl.textContent = formatDuration(tou.msLeft, state.settings.lang);
    }
  }, 1000);

  // Re-render chart on resize
  window.addEventListener('resize', () => {
    if (state.activeTab === 'now') renderNowTab();
  });

  // Register Service Worker for offline PWA support
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
