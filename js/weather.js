// Open-Meteo live weather & solar irradiance forecast engine + clear-sky offline fallback

const WEATHER_CACHE_KEY = 'solar_tou_weather_cache_v1';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

const WMO_CODES = {
  0: { icon: '☀️', en: 'Clear sky', th: 'ท้องฟ้าแจ่มใส' },
  1: { icon: '🌤️', en: 'Mainly clear', th: 'แดดดี มีเมฆเล็กน้อย' },
  2: { icon: '⛅', en: 'Partly cloudy', th: 'มีเมฆบางส่วน' },
  3: { icon: '☁️', en: 'Overcast', th: 'เมฆมาก' },
  45: { icon: '🌫️', en: 'Foggy', th: 'มีหมอก' },
  48: { icon: '🌫️', en: 'Rime fog', th: 'หมอกหนา' },
  51: { icon: '🌦️', en: 'Light drizzle', th: 'ฝนปรอยเล็กน้อย' },
  53: { icon: '🌦️', en: 'Drizzle', th: 'ฝนปรอย' },
  55: { icon: '🌧️', en: 'Heavy drizzle', th: 'ฝนปรอยหนัก' },
  61: { icon: '🌦️', en: 'Light rain', th: 'ฝนตกเล็กน้อย' },
  63: { icon: '🌧️', en: 'Moderate rain', th: 'ฝนตกปานกลาง' },
  65: { icon: '🌧️', en: 'Heavy rain', th: 'ฝนตกหนัก' },
  80: { icon: '🌦️', en: 'Rain showers', th: 'ฝนฟ้าคะนองเป็นแห่งๆ' },
  81: { icon: '🌧️', en: 'Heavy showers', th: 'ฝนตกหนักเป็นช่วงๆ' },
  82: { icon: '⛈️', en: 'Violent showers', th: 'ฝนตกหนักมาก' },
  95: { icon: '⛈️', en: 'Thunderstorm', th: 'พายุฝนฟ้าคะนอง' },
  96: { icon: '⛈️', en: 'Thunderstorm + hail', th: 'พายุฝนฟ้าคะนอง' },
  99: { icon: '⛈️', en: 'Severe thunderstorm', th: 'พายุฝนฟ้าคะนองรุนแรง' }
};

export function describeWeatherCode(code, lang = 'en') {
  const entry = WMO_CODES[code] || { icon: '🌤️', en: 'Partly cloudy', th: 'มีเมฆบางส่วน' };
  return { icon: entry.icon, label: entry[lang] || entry.en };
}

/**
 * Convert solar irradiance (W/m²) and ambient temp (°C) to AC power output (kW)
 * calibrated for Aiko 9.24 kWp DC + 6x ATMOCE MI-1250 (7.50 kW AC clipping).
 */
export function irradianceToKw(wm2, tempC, settings) {
  if (!wm2 || wm2 <= 5) return 0;
  const kwp = Number(settings.panelKwp) || 9.24;
  const acCap = Number(settings.inverterKw) || 7.5;
  const pr = Number(settings.performanceRatio) || 0.84;

  // Estimate cell temp (NOCT approx +25°C at 1000 W/m²); Aiko ABC has low temp coeff (~ -0.26%/°C)
  const cellTemp = (tempC ?? 32) + (wm2 / 1000) * 24;
  const tempFactor = Math.max(0.75, 1 - 0.0026 * Math.max(0, cellTemp - 25));

  const dcKw = kwp * (wm2 / 1000) * pr * tempFactor;
  return Math.min(acCap, Math.max(0, Number(dcKw.toFixed(2))));
}

/**
 * Generate a realistic clear-sky Bangkok fallback forecast when offline
 */
export function buildOfflineForecast(settings) {
  const now = new Date();
  const todayHourly = [];
  let todayKwh = 0;

  for (let h = 0; h < 24; h++) {
    let wm2 = 0;
    if (h >= 6 && h <= 18) {
      const x = ((h - 6) / 12) * Math.PI;
      wm2 = Math.round(Math.sin(x) ** 1.25 * 860);
    }
    const temp = Math.round(26 + Math.sin(((h - 8) / 24) * 2 * Math.PI) * 5 + 3);
    const kw = irradianceToKw(wm2, temp, settings);
    todayKwh += kw;
    todayHourly.push({
      hour: h,
      wm2,
      kw,
      temp,
      cloud: 18,
      rainProb: 10,
      code: wm2 > 0 ? 1 : 0
    });
  }

  const daily = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const factor = [1, 0.94, 0.86, 0.97, 0.80, 0.92, 0.95][i];
    daily.push({
      dateStr: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      kwh: Number((todayKwh * factor).toFixed(1)),
      tempMax: 34,
      tempMin: 26,
      rainProb: factor < 0.85 ? 45 : 15,
      code: factor < 0.85 ? 2 : 1,
      sunrise: '06:36',
      sunset: '18:04'
    });
  }

  return {
    source: 'offline',
    fetchedAt: Date.now(),
    todayHourly,
    todayKwh: Number(todayKwh.toFixed(1)),
    sunrise: '06:36',
    sunset: '18:04',
    daily
  };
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
    } catch (_) {
      // Ignore corrupt cache
    }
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
      localStorage.setItem(
        WEATHER_CACHE_KEY,
        JSON.stringify({ lat, lon, fetchedAt: Date.now(), raw: data })
      );
    } catch (_) {
      // Ignore storage quota issues
    }

    return processApiData(data, settings, Date.now());
  } catch (err) {
    console.warn('Weather fetch failed, using offline clear-sky model:', err);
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

  const todayHourly = [];
  let todayKwh = 0;

  // Group hourly kWh per day for 7-day summary
  const kwhByDay = {};

  for (let i = 0; i < hourlyTimes.length; i++) {
    const timeStr = hourlyTimes[i]; // YYYY-MM-DDTHH:00
    const datePart = timeStr.slice(0, 10);
    const hour = Number(timeStr.slice(11, 13));
    const wm2 = rad[i] ?? 0;
    const temp = temps[i] ?? 32;
    const kw = irradianceToKw(wm2, temp, settings);

    kwhByDay[datePart] = (kwhByDay[datePart] || 0) + kw;

    if (i < 24) {
      todayKwh += kw;
      todayHourly.push({
        hour,
        wm2: Math.round(wm2),
        kw,
        temp: Math.round(temp),
        cloud: Math.round(clouds[i] ?? 0),
        rainProb: Math.round(rain[i] ?? 0),
        code: codes[i] ?? 1
      });
    }
  }

  const dailyTimes = data.daily?.time || [];
  const daily = dailyTimes.map((dateStr, idx) => ({
    dateStr,
    kwh: Number((kwhByDay[dateStr] || 0).toFixed(1)),
    tempMax: Math.round(data.daily.temperature_2m_max?.[idx] ?? 34),
    tempMin: Math.round(data.daily.temperature_2m_min?.[idx] ?? 26),
    rainProb: Math.round(data.daily.precipitation_probability_max?.[idx] ?? 0),
    code: data.daily.weather_code?.[idx] ?? 1,
    sunrise: (data.daily.sunrise?.[idx] || '').slice(11, 16) || '06:30',
    sunset: (data.daily.sunset?.[idx] || '').slice(11, 16) || '18:10'
  }));

  return {
    source: 'live',
    fetchedAt,
    todayHourly,
    todayKwh: Number(todayKwh.toFixed(1)),
    sunrise: daily[0]?.sunrise || '06:30',
    sunset: daily[0]?.sunset || '18:10',
    daily
  };
}
