import {
  DEFAULT_SETTINGS,
  MONTHS,
  WEEKDAYS_SHORT,
  formatDateKey,
  isAllDayOffPeak,
  getHolidayName,
  getEffectiveRates,
  getTouStatusNow,
  formatDuration,
  recommendMorningCharge
} from './data.js';
import { fetchSolarWeather, describeWeatherCode, buildOfflineForecast } from './weather.js';
import { renderSolarTouChart } from './charts.js';

const STORAGE_SETTINGS = 'solar_tou_settings_v2';

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch (_) {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

function saveSettings(s) {
  try {
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(s));
  } catch (_) {}
}

const nowInit = new Date();
const state = {
  settings: loadSettings(),
  weather: null,
  // Before 09:00 -> default to Today (index 0); 09:00 or later -> default to Tomorrow (index 1)
  selectedDayIdx: nowInit.getHours() < 9 ? 0 : 1,
  calMonth: nowInit.getFullYear() === 2027 ? nowInit.getMonth() : 0
};

function applyTheme() {
  const pref = state.settings.theme;
  const theme = pref === 'auto'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : pref;
  document.documentElement.setAttribute('data-theme', theme);
}

function updateLiveHeader() {
  const el = document.getElementById('liveTouLine');
  if (!el) return;
  const now = new Date();
  const tou = getTouStatusNow(now, state.settings);
  const label = tou.allDayOff
    ? 'ALL-DAY OFF-PEAK'
    : (tou.isOnPeak ? 'ON-PEAK' : 'OFF-PEAK');
  const nextWord = tou.isOnPeak ? 'Off-Peak in' : 'On-Peak in';
  el.textContent = `${label} · ${tou.currentRate.toFixed(2)} ฿ · ${nextWord} ${formatDuration(tou.msLeft)}`;
}

function renderMain() {
  const main = document.getElementById('mainContent');
  const weather = state.weather || buildOfflineForecast(state.settings);
  const days = weather.daily || [];
  if (!days.length) return;

  const idx = Math.min(state.selectedDayIdx, days.length - 1);
  const selDay = days[idx];
  const selDate = new Date(selDay.dateStr + 'T12:00:00');
  const rec = recommendMorningCharge(selDate, selDay.hourly, state.settings);
  const wDesc = describeWeatherCode(selDay.code);
  const rates = getEffectiveRates(state.settings);

  const dayLabel = idx === 0
    ? 'Today'
    : idx === 1
      ? 'Tomorrow'
      : selDate.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

  // 7-day selector pills with instant morning-charge verdict
  const stripHtml = days.map((d, i) => {
    const dt = new Date(d.dateStr + 'T12:00:00');
    const r = recommendMorningCharge(dt, d.hourly, state.settings);
    const wd = describeWeatherCode(d.code);
    const shortName = i === 0 ? 'Today' : i === 1 ? 'Tmrw' : dt.toLocaleDateString('en-US', { weekday: 'short' });

    let pillLabel = 'Skip';
    let pillCls = 'action-skip-sun';
    if (r.mode === 'offpeak_day') {
      pillLabel = 'Off-Pk';
      pillCls = 'action-skip-off';
    } else if (r.shouldCharge) {
      pillLabel = `⚡ ${r.targetPct}%`;
      pillCls = 'action-charge';
    }

    return `
      <button class="day-pill ${i === idx ? 'active' : ''}" data-day="${i}" type="button">
        <div class="day-pill-name">${shortName}</div>
        <div class="day-pill-icon">${wd.icon}</div>
        <span class="day-pill-action ${pillCls}">${pillLabel}</span>
      </button>
    `;
  }).join('');

  // Battery gauge bar (shown clearly whenever pre-charging is recommended)
  const minRes = Number(state.settings.minReservePct) || 15;
  const gridPortion = rec.shouldCharge ? Math.max(0, rec.targetPct - minRes) : 0;
  const solarRoom = rec.shouldCharge ? Math.max(0, 100 - rec.targetPct) : 100 - minRes;

  const battGaugeHtml = rec.shouldCharge
    ? `
      <div class="batt-bar-wrap">
        <div class="batt-bar-labels">
          <span>Morning Target (by 09:00): ${rec.targetPct}%</span>
          <span>Est. save ~${rec.savingsThb} ฿</span>
        </div>
        <div class="batt-track">
          <div class="batt-seg-reserve" style="width:${minRes}%"></div>
          <div class="batt-seg-grid" style="width:${gridPortion}%"></div>
        </div>
        <div class="batt-bar-foot">
          <span>Grid top-up: ~${rec.chargeKwh} kWh</span>
          <span>${solarRoom}% room left for sun</span>
        </div>
      </div>
    `
    : '';

  const tariffBadge = rec.allDayOff
    ? (rec.holiday ? `All-Day Off-Peak (${rec.holiday})` : 'All-Day Off-Peak (Weekend)')
    : `Weekday On-Peak 09:00–22:00`;

  main.innerHTML = `
    <div class="day-strip">${stripHtml}</div>

    <div class="verdict-card mode-${rec.mode}">
      <div class="verdict-kicker">
        <span>Morning Grid Charge · ${dayLabel}</span>
        <span>${wDesc.icon} ${selDay.kwh} kWh</span>
      </div>
      <div class="verdict-headline">${rec.headline}</div>
      <div class="verdict-reason">${rec.reason}</div>
      ${battGaugeHtml}
    </div>

    <div class="card">
      <div class="metrics-row">
        <div class="metric-box">
          <div class="metric-label">Expected Solar (${dayLabel})</div>
          <div class="metric-val" style="color:var(--solar-text);">${selDay.kwh} kWh</div>
          <div class="metric-sub">${wDesc.icon} ${wDesc.label} · ☁️ ${selDay.cloudAvg}% · 💧 ${selDay.rainProb}%</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">MEA Tariff</div>
          <div class="metric-val" style="font-size:16px; color:${rec.allDayOff ? 'var(--offpeak-text)' : 'var(--onpeak-text)'};">
            ${rec.allDayOff ? `${rates.offPeak.toFixed(2)} ฿ all day` : `${rates.onPeak.toFixed(2)} ฿ On-Peak`}
          </div>
          <div class="metric-sub">${tariffBadge}</div>
        </div>
      </div>

      <div class="chart-wrap">
        <canvas id="solarCanvas"></canvas>
      </div>
      <div class="chart-foot">
        <span>🌅 ${selDay.sunrise} – 🌇 ${selDay.sunset} · ${state.settings.locationName.split(',')[0]}</span>
        <button class="icon-btn" id="refreshBtn" type="button" style="padding:3px 8px; font-size:11px;">
          ↻ ${weather.source === 'live' ? 'Live' : 'Offline'}
        </button>
      </div>
    </div>

    <div class="card">
      <div class="slider-row">
        <div>
          <div class="card-title">Typical On-Peak Usage (09:00–22:00)</div>
          <div class="card-sub">Adjust for hotter AC days or lighter days</div>
        </div>
        <div class="slider-val" id="loadValLabel">${state.settings.onPeakLoadKwh} kWh</div>
      </div>
      <input id="loadSlider" type="range" min="10" max="45" step="1" value="${state.settings.onPeakLoadKwh}" />
      <div class="slider-ticks">
        <span>10 kWh (light)</span>
        <span>22 kWh (typical)</span>
        <span>45 kWh (heavy AC)</span>
      </div>
    </div>
  `;

  // Bind day selector pills
  main.querySelectorAll('[data-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedDayIdx = Number(btn.dataset.day);
      renderMain();
    });
  });

  // Bind load slider
  const slider = document.getElementById('loadSlider');
  slider?.addEventListener('input', (e) => {
    state.settings.onPeakLoadKwh = Number(e.target.value);
    saveSettings(state.settings);
    renderMain();
  });

  // Bind refresh weather
  document.getElementById('refreshBtn')?.addEventListener('click', async () => {
    const btn = document.getElementById('refreshBtn');
    if (btn) btn.textContent = '...';
    state.weather = await fetchSolarWeather(state.settings, true);
    renderMain();
  });

  // Draw chart
  const canvas = document.getElementById('solarCanvas');
  renderSolarTouChart(canvas, {
    hourly: selDay.hourly,
    allDayOff: rec.allDayOff,
    now: idx === 0 ? new Date() : new Date(selDay.dateStr + 'T09:00:00'),
    inverterKw: state.settings.inverterKw,
    selectedHour: null
  });
}

// ---------- 2027 CALENDAR MODAL ----------
function renderCalendarModal() {
  const body = document.getElementById('calBody');
  const year = 2027;
  const month = state.calMonth;
  const todayKey = formatDateKey(new Date());

  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let cells = WEEKDAYS_SHORT.map(d => `<div class="cal-dow">${d}</div>`).join('');
  for (let i = 0; i < startOffset; i++) cells += `<div class="cal-cell empty"></div>`;

  const monthHolidays = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(year, month, day);
    const key = formatDateKey(dt);
    const off = isAllDayOffPeak(dt);
    const hol = getHolidayName(dt);
    if (hol) monthHolidays.push({ day, hol });
    cells += `
      <div class="cal-cell ${off ? 'offpeak' : ''} ${key === todayKey ? 'today' : ''}">
        <span>${day}</span>
        ${hol ? '<span class="cal-dot"></span>' : ''}
      </div>
    `;
  }

  const holNote = monthHolidays.length
    ? `<div style="margin-top:12px; font-size:12px; color:var(--text-muted);">${monthHolidays.map(h => `• ${MONTHS[month].slice(0, 3)} ${h.day}: <strong>${h.hol}</strong>`).join('<br>')}</div>`
    : '';

  body.innerHTML = `
    <div class="cal-nav">
      <button class="icon-btn" id="calPrev" type="button">←</button>
      <div class="cal-month-title">${MONTHS[month]} 2027 (2570)</div>
      <button class="icon-btn" id="calNext" type="button">→</button>
    </div>
    <div class="cal-grid">${cells}</div>
    ${holNote}
  `;

  document.getElementById('calPrev')?.addEventListener('click', () => {
    state.calMonth = (state.calMonth + 11) % 12;
    renderCalendarModal();
  });
  document.getElementById('calNext')?.addEventListener('click', () => {
    state.calMonth = (state.calMonth + 1) % 12;
    renderCalendarModal();
  });
}

// ---------- SETTINGS MODAL ----------
function openSettings() {
  const s = state.settings;
  document.getElementById('setLocation').value = s.locationName;
  document.getElementById('setLatLon').value = `${s.lat}, ${s.lon}`;
  document.getElementById('setPanelKwp').value = s.panelKwp;
  document.getElementById('setInverterKw').value = s.inverterKw;
  document.getElementById('setBatteryKwh').value = s.batteryKwh;
  document.getElementById('setMinReserve').value = s.minReservePct;
  document.getElementById('setOnPeakBase').value = s.onPeakBase;
  document.getElementById('setOffPeakBase').value = s.offPeakBase;
  document.getElementById('setFtRate').value = s.ftRate;
  document.getElementById('setExportRate').value = s.exportRate;
  document.getElementById('settingsModal').classList.add('open');
}

function init() {
  applyTheme();
  updateLiveHeader();

  document.getElementById('themeBtn').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme');
    state.settings.theme = cur === 'dark' ? 'light' : 'dark';
    saveSettings(state.settings);
    applyTheme();
    renderMain();
  });

  document.getElementById('calBtn').addEventListener('click', () => {
    renderCalendarModal();
    document.getElementById('calModal').classList.add('open');
  });
  document.getElementById('closeCalBtn').addEventListener('click', () => {
    document.getElementById('calModal').classList.remove('open');
  });
  document.getElementById('calModal').addEventListener('click', (e) => {
    if (e.target.id === 'calModal') document.getElementById('calModal').classList.remove('open');
  });

  document.getElementById('settingsBtn').addEventListener('click', openSettings);
  document.getElementById('closeSettingsBtn').addEventListener('click', () => {
    document.getElementById('settingsModal').classList.remove('open');
  });
  document.getElementById('settingsModal').addEventListener('click', (e) => {
    if (e.target.id === 'settingsModal') document.getElementById('settingsModal').classList.remove('open');
  });

  document.getElementById('gpsBtn').addEventListener('click', () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      document.getElementById('setLatLon').value = `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`;
      document.getElementById('setLocation').value = 'My Location';
    });
  });

  document.getElementById('resetSettingsBtn').addEventListener('click', async () => {
    state.settings = structuredClone(DEFAULT_SETTINGS);
    saveSettings(state.settings);
    applyTheme();
    document.getElementById('settingsModal').classList.remove('open');
    state.weather = await fetchSolarWeather(state.settings, true);
    updateLiveHeader();
    renderMain();
  });

  document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const parts = document.getElementById('setLatLon').value.split(',').map(v => parseFloat(v.trim()));
    state.settings = {
      ...state.settings,
      locationName: document.getElementById('setLocation').value.trim() || DEFAULT_SETTINGS.locationName,
      lat: Number.isFinite(parts[0]) ? parts[0] : state.settings.lat,
      lon: Number.isFinite(parts[1]) ? parts[1] : state.settings.lon,
      panelKwp: parseFloat(document.getElementById('setPanelKwp').value) || DEFAULT_SETTINGS.panelKwp,
      inverterKw: parseFloat(document.getElementById('setInverterKw').value) || DEFAULT_SETTINGS.inverterKw,
      batteryKwh: parseFloat(document.getElementById('setBatteryKwh').value) || DEFAULT_SETTINGS.batteryKwh,
      minReservePct: parseFloat(document.getElementById('setMinReserve').value) || DEFAULT_SETTINGS.minReservePct,
      onPeakBase: parseFloat(document.getElementById('setOnPeakBase').value) || DEFAULT_SETTINGS.onPeakBase,
      offPeakBase: parseFloat(document.getElementById('setOffPeakBase').value) || DEFAULT_SETTINGS.offPeakBase,
      ftRate: parseFloat(document.getElementById('setFtRate').value) || 0,
      exportRate: parseFloat(document.getElementById('setExportRate').value) || 0
    };
    saveSettings(state.settings);
    document.getElementById('settingsModal').classList.remove('open');
    state.weather = await fetchSolarWeather(state.settings, true);
    updateLiveHeader();
    renderMain();
  });

  state.weather = buildOfflineForecast(state.settings);
  renderMain();

  fetchSolarWeather(state.settings).then((w) => {
    state.weather = w;
    renderMain();
  });

  setInterval(updateLiveHeader, 15000);
  window.addEventListener('resize', () => renderMain());

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
