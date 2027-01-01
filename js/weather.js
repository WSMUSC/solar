// Open-Meteo live weather & hourly solar irradiance forecast (all 7 days) + offline fallback

const WEATHER_CACHE_KEY = 'solar_tou_weather_cache_v2';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

const WMO_CODES = {
  0: { icon: '☀️', label: 'Clear sky' },
  1: { icon: '🌤️', label: 'Mainly clear' },
  2: { icon: '⛅', label: 'Partly cloudy' },
  3: { icon: '☁️', label: 'Overcast' },
  45: { icon: '🌫️', label: 'Foggy' },
  48: { icon: '🌫️', label: 'Foggy' },
  51: { icon: '🌦️', label: 'Light drizzle' },
  53: { icon: '🌦️', label: 'Drizzle' },
  55: { icon: '🌧️', label: 'Heavy drizzle' },
  61: { icon: '🌦️', label: 'Light rain' },
  63: { icon: '🌧️', label: 'Moderate rain' },
  65: { icon: '🌧️', label: 'Heavy rain' },
  80: { icon: '🌦️', label: 'Rain showers' },
  81: { icon: '🌧️', label: 'Heavy showers' },
  82: { icon: '⛈️', label: 'Heavy rain' },
  95: { icon: '⛈️', label: 'Thunderstorm' },
  96: { icon: '⛈️', label: 'Thunderstorm' },
  99: { icon: '⛈️', label: 'Severe storm' }
};

export function describeWeatherCode(code) {
  return WMO_CODES[code] || { icon: '⛅', label: 'Partly cloudy' };
}

export function irradianceToKw(wm2, tempC, settings) {
  if (!wm2 || wm2 <= 5) return 0;
  const kwp = Number(settings.panelKwp) || 9.24;
  const acCap = Number(settings.inverterKw) || 7.5;
  const pr = Number(settings.performanceRatio) || 0.84;

  const cellTemp = (tempC ?? 32) + (wm2 / 1000) * 24;
  const tempFactor = Math.max(0.75, 1 - 0.0026 * Math.max(0, cellTemp - 25));
  const dcKw = kwp * (wm2 / 1000) * pr * tempFactor;
  return Math.min(acCap, Math.max(0, Number(dcKw.toFixed(2))));
}

export function buildOfflineForecast(settings) {
  const now = new Date();
  const factors = [0.95, 0.88, 0.62, 0.92, 0.45, 0.85, 0.94];
  const daily = [];

  for (let dIdx = 0; dIdx < 7; dIdx++) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dIdx);
    const dateStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const factor = factors[dIdx];
    const hourly = [];
    let kwh = 0;

    for (let h = 0; h < 24; h++) {
      let wm2 = 0;
      if (h >= 6 && h <= 18) {
        const x = ((h - 6) / 12) * Math.PI;
        wm2 = Math.round(Math.sin(x) ** 1.25 * 860 * factor);
      }
      const temp = Math.round(26 + Math.sin(((h - 8) / 24) * 2 * Math.PI) * 5 + 3);
      const kw = irradianceToKw(wm2, temp, settings);
      kwh += kw;
      hourly.push({
        hour: h,
        wm2,
        kw,
        temp,
        cloud: Math.round((1 - factor) * 95),
        rainProb: factor < 0.55 ? 70 : factor < 0.75 ? 35 : 10,
        code: factor < 0.55 ? 63 : factor < 0.75 ? 2 : 1
      });
    }

    daily.push({
      dateStr,
      kwh: Number(kwh.toFixed(1)),
      tempMax: 34,
      tempMin: 26,
      rainProb: factor < 0.55 ? 70 : factor < 0.75 ? 35 : 10,
      cloudAvg: Math.round((1 - factor) * 95),
      code: factor < 0.55 ? 63 : factor < 0.75 ? 2 : 1,
      sunrise: '06:36',
      sunset: '18:04',
      hourly
    });
  }

  return { source: 'offline', fetchedAt: Date.now(), daily };
}

export async function fetchSolarWeather(settings, forceRefresh = false) {
  const lat = Number(settings.lat) || 13.7850;
  const lon = Number(settings.lon) || 100.4870;

  if (!forceRefresh) {
    try {
      const raw = localStorage.getItem(WEATHER_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw);
        if (
          Date.now() - cached.fetchedAt < CACHE_TTL_MS &&
          Math.abs(cached.lat - lat) < 0.05 &&
          Math.abs(cached.lon - lon) < 0.05
        ) {
          return processApiData(cached.raw, settings, cached.fetchedAt);
        }
      }
    } catch (_) {}
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&hourly=shortwave_radiation,cloud_cover,temperature_2m,precipitation_probability,weather_code` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset` +
    `&timezone=Asia%2FBangkok&forecast_days=7`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    try {
      localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify({ lat, lon, fetchedAt: Date.now(), raw: data }));
    } catch (_) {}

    return processApiData(data, settings, Date.now());
  } catch (err) {
    console.warn('Weather fetch failed, using offline model:', err);
    return buildOfflineForecast(settings);
  }
}

function processApiData(data, settings, fetchedAt) {
  const hourlyTimes = data.hourly?.time || [];
  const rad = data.hourly?.shortwave_radiation || [];
  const clouds = data.hourly?.cloud_cover || [];
  const temps = data.hourly?.temperature_2m || [];
  const rain = data.hourly?.precipitation_probability || [];
  const codes = data.hourly?.weather_code || [];

  const hourlyByDay = {};
  for (let i = 0; i < hourlyTimes.length; i++) {
    const timeStr = hourlyTimes[i];
    const datePart = timeStr.slice(0, 10);
    const hour = Number(timeStr.slice(11, 13));
    const wm2 = rad[i] ?? 0;
    const temp = temps[i] ?? 32;
    const kw = irradianceToKw(wm2, temp, settings);

    if (!hourlyByDay[datePart]) hourlyByDay[datePart] = [];
    hourlyByDay[datePart].push({
      hour,
      wm2: Math.round(wm2),
      kw,
      temp: Math.round(temp),
      cloud: Math.round(clouds[i] ?? 0),
      rainProb: Math.round(rain[i] ?? 0),
      code: codes[i] ?? 1
    });
  }

  const dailyTimes = data.daily?.time || [];
  const daily = dailyTimes.map((dateStr, idx) => {
    const hourly = hourlyByDay[dateStr] || [];
    const kwh = hourly.reduce((s, h) => s + h.kw, 0);
    const daytime = hourly.filter(h => h.hour >= 9 && h.hour <= 16);
    const cloudAvg = daytime.length
      ? Math.round(daytime.reduce((s, h) => s + h.cloud, 0) / daytime.length)
      : 0;
    return {
      dateStr,
      kwh: Number(kwh.toFixed(1)),
      tempMax: Math.round(data.daily.temperature_2m_max?.[idx] ?? 34),
      tempMin: Math.round(data.daily.temperature_2m_min?.[idx] ?? 26),
      rainProb: Math.round(data.daily.precipitation_probability_max?.[idx] ?? 0),
      cloudAvg,
      code: data.daily.weather_code?.[idx] ?? 1,
      sunrise: (data.daily.sunrise?.[idx] || '').slice(11, 16) || '06:30',
      sunset: (data.daily.sunset?.[idx] || '').slice(11, 16) || '18:10',
      hourly
    };
  });

  return { source: 'live', fetchedAt, daily };
}
