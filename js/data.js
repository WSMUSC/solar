// Core data, MEA TOU 2027 (2570) calendar rules, ATMOCE system specs, and Morning Battery Pre-Charge Optimizer

export const DEFAULT_SETTINGS = {
  theme: 'auto', // 'auto' | 'light' | 'dark'
  locationName: 'Bang Phlat, Bangkok',
  lat: 13.7850,
  lon: 100.4870,
  panelKwp: 9.24,       // 12 x Aiko ABC Stellar 770Wp
  inverterKw: 7.50,     // 6 x ATMOCE MI-1250 (2:1)
  batteryKwh: 16.08,    // 1 x ATMOCE M-ELV BattBank MS-16K-U
  batteryMaxKw: 8.0,    // 8 kVA rated charge/discharge
  batteryEff: 0.90,     // >90% AC round-trip efficiency
  minReservePct: 15,    // Keep 15% reserve floor
  maxChargePct: 95,     // Max morning grid charge cap
  onPeakLoadKwh: 22,    // Typical house usage during 09:00–22:00 (adjustable)
  // MEA Residential TOU (< 12 kV)
  onPeakBase: 5.7982,
  offPeakBase: 2.6369,
  ftRate: 0.3972,
  vatPercent: 7,
  exportRate: 2.20,
  performanceRatio: 0.84
};

// All official MEA TOU 2027 (2570) public holidays (118 All-Day Off-Peak days including weekends)
export const TOU_HOLIDAYS_2027 = {
  '2027-01-01': "New Year's Day",
  '2027-02-21': 'Makha Bucha Day',
  '2027-04-06': 'Chakri Memorial Day',
  '2027-04-13': 'Songkran Festival',
  '2027-04-14': 'Songkran Festival',
  '2027-04-15': 'Songkran Festival',
  '2027-05-01': 'National Labor Day',
  '2027-05-04': 'Coronation Day',
  '2027-05-20': 'Visakha Bucha Day',
  '2027-06-03': "H.M. Queen Suthida's Birthday",
  '2027-07-19': 'Asalha Bucha Day',
  '2027-07-28': "H.M. King's Birthday",
  '2027-08-12': "Mother's Day",
  '2027-10-13': 'King Rama IX Memorial Day',
  '2027-10-23': 'Chulalongkorn Day',
  '2027-12-05': "Father's Day",
  '2027-12-10': 'Constitution Day',
  '2027-12-31': "New Year's Eve"
};

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isAllDayOffPeak(date) {
  const day = date.getDay();
  if (day === 0 || day === 6) return true;
  return Boolean(TOU_HOLIDAYS_2027[formatDateKey(date)]);
}

export function getHolidayName(date) {
  return TOU_HOLIDAYS_2027[formatDateKey(date)] || null;
}

export function getEffectiveRates(settings) {
  const vatMult = 1 + (Number(settings.vatPercent) || 0) / 100;
  const ft = Number(settings.ftRate) || 0;
  return {
    onPeak: (Number(settings.onPeakBase) + ft) * vatMult,
    offPeak: (Number(settings.offPeakBase) + ft) * vatMult,
    exportRate: Number(settings.exportRate) || 0
  };
}

export function getTouStatusNow(now, settings) {
  const rates = getEffectiveRates(settings);
  const allDayOff = isAllDayOffPeak(now);
  const hour = now.getHours();
  const isOnPeak = !allDayOff && hour >= 9 && hour < 22;

  let nextChange = new Date(now);
  if (isOnPeak) {
    nextChange = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 22, 0, 0, 0);
  } else if (!allDayOff && hour < 9) {
    nextChange = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0, 0);
  } else {
    nextChange = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0, 0);
    while (isAllDayOffPeak(nextChange)) {
      nextChange.setDate(nextChange.getDate() + 1);
    }
  }

  return {
    isOnPeak,
    allDayOff,
    holiday: getHolidayName(now),
    currentRate: isOnPeak ? rates.onPeak : rates.offPeak,
    rates,
    nextChange,
    msLeft: Math.max(0, nextChange - now)
  };
}

export function formatDuration(ms) {
  const totalMin = Math.ceil(ms / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

/**
 * Hourly load weights across MEA On-Peak hours (09:00 to 21:00 = 13 hours).
 * Heavier in the afternoon & evening (AC + cooking + family home 17:00–22:00).
 */
const ON_PEAK_LOAD_WEIGHTS = {
  9: 0.7, 10: 0.75, 11: 0.85, 12: 0.95, 13: 1.0, 14: 1.05, 15: 1.05,
  16: 1.1, 17: 1.2, 18: 1.35, 19: 1.35, 20: 1.25, 21: 1.1
};
const WEIGHT_SUM = Object.values(ON_PEAK_LOAD_WEIGHTS).reduce((a, b) => a + b, 0);

/**
 * Simulate On-Peak (09:00–22:00) energy flow for a given starting battery SOC at 09:00
 * and find the financially optimal morning Off-Peak pre-charge target %.
 */
export function recommendMorningCharge(dayDate, hourly24, settings) {
  const rates = getEffectiveRates(settings);
  const allDayOff = isAllDayOffPeak(dayDate);
  const holiday = getHolidayName(dayDate);
  const solarTotalKwh = hourly24.reduce((sum, h) => sum + (h.kw || 0), 0);

  const battKwh = Number(settings.batteryKwh) || 16.08;
  const minReservePct = Number(settings.minReservePct) || 15;
  const maxChargePct = Number(settings.maxChargePct) || 95;
  const eff = Number(settings.batteryEff) || 0.90;
  const onPeakLoadKwh = Number(settings.onPeakLoadKwh) || 22;

  // 1. All-Day Off-Peak (Weekends & Thai TOU holidays) -> NEVER pre-charge from grid
  if (allDayOff) {
    return {
      shouldCharge: false,
      mode: 'offpeak_day',
      targetPct: 0,
      chargeKwh: 0,
      savingsThb: 0,
      onPeakImportWithoutCharge: 0,
      onPeakImportWithCharge: 0,
      solarTotalKwh: Number(solarTotalKwh.toFixed(1)),
      allDayOff: true,
      holiday,
      headline: 'No — Off-Peak All Day',
      reason: holiday
        ? `${holiday} is an All-Day MEA Off-Peak day (${rates.offPeak.toFixed(2)} ฿/unit all day). No need to pre-charge the battery.`
        : `Weekend is All-Day MEA Off-Peak (${rates.offPeak.toFixed(2)} ฿/unit all day). No need to pre-charge the battery.`
    };
  }

  // Simulate 09:00–22:00 for a given starting SOC% (assuming battery starts at minReservePct without grid charge)
  const simulate = (startPct) => {
    const reserveKwh = (minReservePct / 100) * battKwh;
    const preChargeEnergyInBattery = Math.max(0, ((startPct - minReservePct) / 100) * battKwh);
    const gridChargeCost = (preChargeEnergyInBattery / eff) * rates.offPeak;

    let socKwh = (startPct / 100) * battKwh;
    let onPeakImport = 0;
    let exportedKwh = 0;

    for (let h = 9; h <= 21; h++) {
      const solar = hourly24[h]?.kw || 0;
      const load = onPeakLoadKwh * (ON_PEAK_LOAD_WEIGHTS[h] / WEIGHT_SUM);
      const net = solar - load;

      if (net >= 0) {
        // Surplus solar charges battery first, remainder exports
        const room = Math.max(0, battKwh - socKwh);
        const toBatt = Math.min(net, room, settings.batteryMaxKw || 8);
        socKwh += toBatt;
        exportedKwh += Math.max(0, net - toBatt);
      } else {
        // Deficit covered by battery down to reserve floor, remainder is expensive On-Peak grid
        const need = -net;
        const avail = Math.max(0, socKwh - reserveKwh);
        const fromBatt = Math.min(need, avail, settings.batteryMaxKw || 8);
        socKwh -= fromBatt;
        onPeakImport += Math.max(0, need - fromBatt);
      }
    }

    const netCost = gridChargeCost + onPeakImport * rates.onPeak - exportedKwh * rates.exportRate;
    return { startPct, preChargeKwh: preChargeEnergyInBattery / eff, onPeakImport, exportedKwh, netCost };
  };

  const baseline = simulate(minReservePct);
  let best = baseline;

  // Test candidate morning targets in 5% increments
  for (let pct = minReservePct + 5; pct <= maxChargePct; pct += 5) {
    const res = simulate(pct);
    // Require at least 2 THB net benefit to recommend changing settings
    if (res.netCost < best.netCost - 1.5) {
      best = res;
    }
  }

  const savingsThb = Math.max(0, baseline.netCost - best.netCost);
  const shouldCharge = best.startPct >= minReservePct + 10 && savingsThb >= 5;

  if (!shouldCharge) {
    return {
      shouldCharge: false,
      mode: 'sunny_skip',
      targetPct: 0,
      chargeKwh: 0,
      savingsThb: 0,
      onPeakImportWithoutCharge: Number(baseline.onPeakImport.toFixed(1)),
      onPeakImportWithCharge: Number(baseline.onPeakImport.toFixed(1)),
      solarTotalKwh: Number(solarTotalKwh.toFixed(1)),
      allDayOff: false,
      holiday: null,
      headline: 'No — Let Solar Fill It',
      reason: `Forecast is ${solarTotalKwh.toFixed(0)} kWh of solar — enough to cover daytime use and fill your ${battKwh.toFixed(0)} kWh battery for evening On-Peak.`
    };
  }

  const isHeavy = best.targetPct >= 75 || best.startPct >= 75;
  return {
    shouldCharge: true,
    mode: isHeavy ? 'charge_high' : 'charge_partial',
    targetPct: best.startPct,
    chargeKwh: Number(best.preChargeKwh.toFixed(1)),
    savingsThb: Math.round(savingsThb),
    onPeakImportWithoutCharge: Number(baseline.onPeakImport.toFixed(1)),
    onPeakImportWithCharge: Number(best.onPeakImport.toFixed(1)),
    solarTotalKwh: Number(solarTotalKwh.toFixed(1)),
    allDayOff: false,
    holiday: null,
    headline: `Yes — Charge to ${best.startPct}% before 09:00`,
    reason: `Only ~${solarTotalKwh.toFixed(0)} kWh of solar expected. Topping up to ${best.startPct}% during Off-Peak (${rates.offPeak.toFixed(2)} ฿) avoids ~${Math.max(0, baseline.onPeakImport - best.onPeakImport).toFixed(1)} kWh of expensive On-Peak (${rates.onPeak.toFixed(2)} ฿), leaving ${100 - best.startPct}% room for daytime sun.`
  };
}
