// Core data, MEA TOU 2027 (2570) calendar rules, ATMOCE system specs, and bilingual strings

export const DEFAULT_SETTINGS = {
  lang: 'en', // 'en' | 'th'
  theme: 'auto', // 'auto' | 'light' | 'dark'
  locationName: 'Bang Phlat, Bangkok',
  lat: 13.7850,
  lon: 100.4870,
  panelKwp: 9.24,      // 12 x Aiko ABC Stellar 770Wp
  inverterKw: 7.50,    // 6 x ATMOCE MI-1250 (2:1)
  batteryKwh: 16.08,   // 1 x ATMOCE M-ELV BattBank MS-16K-U
  batteryMaxKw: 8.0,   // 8 kVA rated (10 kVA max)
  systemCostThb: 450000,
  installDate: '2026-08-03',
  // MEA Residential TOU (< 12 kV) base rates
  onPeakBase: 5.7982,
  offPeakBase: 2.6369,
  ftRate: 0.3972,      // Editable Ft (THB/kWh)
  vatPercent: 7,
  exportRate: 2.20,    // Thailand residential solar buyback (editable)
  serviceCharge: 24.62,
  performanceRatio: 0.84
};

// All official MEA TOU 2027 (2570) public holidays (excluding substitute & special Cabinet holidays).
// Combined with all Saturdays & Sundays in 2027, this yields the exact 118 All-Day Off-Peak days.
export const TOU_HOLIDAYS_2027 = {
  '2027-01-01': { en: "New Year's Day", th: 'วันขึ้นปีใหม่' },
  '2027-02-21': { en: 'Makha Bucha Day', th: 'วันมาฆบูชา' },
  '2027-04-06': { en: 'Chakri Memorial Day', th: 'วันจักรี' },
  '2027-04-13': { en: 'Songkran Festival', th: 'วันสงกรานต์' },
  '2027-04-14': { en: 'Songkran Festival', th: 'วันสงกรานต์' },
  '2027-04-15': { en: 'Songkran Festival', th: 'วันสงกรานต์' },
  '2027-05-01': { en: 'National Labor Day', th: 'วันแรงงานแห่งชาติ' },
  '2027-05-04': { en: 'Coronation Day', th: 'วันฉัตรมงคล' },
  '2027-05-20': { en: 'Visakha Bucha Day', th: 'วันวิสาขบูชา' },
  '2027-06-03': { en: "H.M. Queen Suthida's Birthday", th: 'วันเฉลิมพระชนมพรรษาสมเด็จพระนางเจ้าฯ' },
  '2027-07-19': { en: 'Asalha Bucha Day', th: 'วันอาสาฬหบูชา' },
  '2027-07-28': { en: "H.M. King's Birthday", th: 'วันเฉลิมพระชนมพรรษา ร.10' },
  '2027-08-12': { en: "Mother's Day", th: 'วันแม่แห่งชาติ' },
  '2027-10-13': { en: 'King Rama IX Memorial Day', th: 'วันนวมินทรมหาราช' },
  '2027-10-23': { en: 'Chulalongkorn Day', th: 'วันปิยมหาราช' },
  '2027-12-05': { en: "Father's Day", th: 'วันพ่อแห่งชาติ' },
  '2027-12-10': { en: 'Constitution Day', th: 'วันรัฐธรรมนูญ' },
  '2027-12-31': { en: "New Year's Eve", th: 'วันสิ้นปี' }
};

export const DEFAULT_APPLIANCES = [
  { id: 'ac1', name: { en: 'Air Conditioner (1 unit)', th: 'แอร์ 1 เครื่อง' }, kw: 1.5, hours: 3, icon: '❄️' },
  { id: 'washer', name: { en: 'Washing Machine', th: 'เครื่องซักผ้า' }, kw: 1.8, hours: 1.5, icon: '🫧' },
  { id: 'dryer', name: { en: 'Clothes Dryer', th: 'เครื่องอบผ้า' }, kw: 2.5, hours: 1.5, icon: '💨' },
  { id: 'ev', name: { en: 'EV Charger (7 kW)', th: 'ชาร์จรถ EV (7 kW)' }, kw: 7.0, hours: 4, icon: '🚗' },
  { id: 'dishwasher', name: { en: 'Dishwasher', th: 'เครื่องล้างจาน' }, kw: 1.8, hours: 1.5, icon: '🍽️' },
  { id: 'oven', name: { en: 'Electric Oven / Air Fryer', th: 'เตาอบ / หม้อทอดไร้น้ำมัน' }, kw: 2.0, hours: 1, icon: '🍳' },
  { id: 'water', name: { en: 'Water Heater (Shower)', th: 'เครื่องทำน้ำอุ่น' }, kw: 3.5, hours: 0.5, icon: '🚿' },
  { id: 'pool', name: { en: 'Water Pump / Iron', th: 'เตารีด / ปั๊มน้ำ' }, kw: 1.2, hours: 1, icon: '⚡' }
];

export const SYSTEM_CARD = {
  brand: 'ATMOCE 2:1 Hybrid On-Grid (3-Phase)',
  panels: '12 × Aiko ABC Stellar 770Wp (9.24 kWp DC)',
  inverters: '6 × ATMOCE MI-1250 (7.50 kW AC max)',
  battery: '1 × ATMOCE M-ELV MS-16K-U (16.08 kWh LFP · 8 kW rated / 10 kW max)',
  grid: 'MEA TOU (3-Phase) · Grid Export / Selling Enabled',
  app: 'ATMOZEN App & atmocecloud.com',
  installer: 'Suriyan Jantra Co., Ltd. (บจก. สุริยันต์จันทรา)',
  installerTel: '02-026-6920',
  quoteRef: 'QT202608030003 (03 Aug 2026)',
  warranties: [
    { item: { en: 'Installation Work', th: 'งานติดตั้ง' }, years: '5 yrs', until: '2031' },
    { item: { en: 'MS-16K-U Battery', th: 'แบตเตอรี่ 16 kWh' }, years: '10 yrs', until: '2036' },
    { item: { en: 'MI-1250 Microinverters', th: 'ไมโครอินเวอร์เตอร์ MI-1250' }, years: '15 yrs', until: '2041' },
    { item: { en: 'Aiko 770W Panels', th: 'แผง Aiko 770W' }, years: '12 / 30 yrs', until: '2038 / 2056' }
  ]
};

export function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isAllDayOffPeak(date) {
  const day = date.getDay(); // 0 Sun, 6 Sat
  if (day === 0 || day === 6) return true;
  const key = formatDateKey(date);
  return Boolean(TOU_HOLIDAYS_2027[key]);
}

export function getHolidayInfo(date) {
  const key = formatDateKey(date);
  return TOU_HOLIDAYS_2027[key] || null;
}

export function countAllDayOffPeakInYear(year = 2027) {
  let count = 0;
  const d = new Date(year, 0, 1);
  while (d.getFullYear() === year) {
    if (isAllDayOffPeak(d)) count++;
    d.setDate(d.getDate() + 1);
  }
  return count;
}

export function getEffectiveRates(settings) {
  const vatMult = 1 + (Number(settings.vatPercent) || 0) / 100;
  const ft = Number(settings.ftRate) || 0;
  const onPeak = (Number(settings.onPeakBase) + ft) * vatMult;
  const offPeak = (Number(settings.offPeakBase) + ft) * vatMult;
  const exportRate = Number(settings.exportRate) || 0;
  return { onPeak, offPeak, exportRate };
}

export function getTouStatus(now, settings) {
  const rates = getEffectiveRates(settings);
  const allDayOff = isAllDayOffPeak(now);
  const holiday = getHolidayInfo(now);
  const hour = now.getHours();

  let isOnPeak = false;
  let zone = 'offpeak_night';
  let nextChange = new Date(now);

  if (allDayOff) {
    isOnPeak = false;
    zone = 'offpeak_allday';
    // Find next On-Peak start (09:00 on next non-all-day-off-peak day)
    nextChange = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0, 0);
    while (isAllDayOffPeak(nextChange)) {
      nextChange.setDate(nextChange.getDate() + 1);
    }
  } else if (hour >= 9 && hour < 22) {
    isOnPeak = true;
    zone = 'onpeak';
    nextChange = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 22, 0, 0, 0);
  } else {
    isOnPeak = false;
    zone = 'offpeak_night';
    if (hour < 9) {
      nextChange = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0, 0);
    } else {
      // After 22:00 on a weekday: find next On-Peak start
      nextChange = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0, 0);
      while (isAllDayOffPeak(nextChange)) {
        nextChange.setDate(nextChange.getDate() + 1);
      }
    }
  }

  const msLeft = Math.max(0, nextChange - now);
  return {
    isOnPeak,
    allDayOff,
    zone,
    holiday,
    currentRate: isOnPeak ? rates.onPeak : rates.offPeak,
    rates,
    nextChange,
    msLeft
  };
}

export function formatDuration(ms, lang = 'en') {
  const totalMin = Math.ceil(ms / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (lang === 'th') {
    if (days > 0) return `${days} วัน ${hours} ชม.`;
    if (hours > 0) return `${hours} ชม. ${mins} นาที`;
    return `${mins} นาที`;
  }
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export const I18N = {
  en: {
    appTitle: 'Solar TOU',
    appSubtitle: 'ATMOCE 9.24 kWp · MEA TOU 2027',
    navNow: 'Now',
    navPlanner: 'Planner',
    navCalendar: 'TOU 2027',
    navLog: 'Log & ROI',
    navGuide: 'Guide',
    onPeak: 'ON-PEAK',
    offPeak: 'OFF-PEAK',
    allDayOffPeak: 'ALL-DAY OFF-PEAK',
    freeSolarPeak: 'ON-PEAK · STRONG SOLAR',
    onPeakDanger: 'ON-PEAK · EXPENSIVE GRID',
    offPeakNight: 'OFF-PEAK · NIGHT RATE',
    untilOffPeak: 'Off-Peak starts in',
    untilOnPeak: 'On-Peak starts in',
    gridRateNow: 'Grid Rate Now',
    sellRate: 'Export Sell',
    todaySolar: "Today's Solar Forecast",
    batteryOutlook: '16 kWh Battery Outlook',
    solarNow: 'Est. Solar Now',
    weatherNow: 'Weather Now',
    timelineTitle: '24-Hour Solar × MEA TOU',
    timelineSub: 'Predicted kW output overlaid on MEA tariff hours',
    sevenDayTitle: '7-Day Solar Outlook',
    adviceTitle: 'Right Now Advice',
    plannerTitle: 'Run Now vs. Wait',
    plannerSub: 'Select appliances to compare running them now vs. Off-Peak or midday solar.',
    selectedLoad: 'Selected Load',
    totalEnergy: 'Total Energy',
    costNow: 'If Run Now',
    costSolar: 'On Free Solar',
    costOffPeak: 'On Off-Peak',
    costOnPeak: 'On On-Peak Grid',
    batteryAssumed: 'Assume 16 kWh battery / solar covers load?',
    calTitle: 'MEA TOU Calendar 2027 (2570)',
    calSub: '118 All-Day Off-Peak days · Weekdays Off-Peak 22:00–09:00',
    upcomingHolidays: 'Upcoming All-Day Off-Peak Holidays',
    meaRatesTitle: 'MEA Residential TOU Rates (< 12 kV)',
    logTitle: '30-Second Daily Log & ROI',
    logSub: 'Enter numbers from ATMOZEN to track savings, payback, and panel health.',
    addLog: 'Save Daily Log',
    paybackTitle: 'Payback Progress (450,000 ฿)',
    cleaningTitle: '3 Free Annual Panel Cleanings',
    guideTitle: 'ATMOZEN Family Quick Guide',
    guideSub: 'The essentials from your friendly guide—no engineering degree needed.',
    systemCardTitle: 'Your Solar System',
    settingsTitle: 'System & Tariff Settings',
    saveSettings: 'Save Settings',
    resetSettings: 'Reset Defaults',
    refreshWeather: 'Refresh',
    offlineMode: 'Clear-sky estimate (offline)',
    liveWeather: 'Live Open-Meteo',
    bahtPerUnit: '฿/unit',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    weekdaysShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  },
  th: {
    appTitle: 'Solar TOU',
    appSubtitle: 'ATMOCE 9.24 kWp · MEA TOU 2570',
    navNow: 'ตอนนี้',
    navPlanner: 'วางแผนใช้ไฟ',
    navCalendar: 'ปฏิทิน TOU',
    navLog: 'บันทึก & คืนทุน',
    navGuide: 'คู่มือบ้าน',
    onPeak: 'ON-PEAK (แพง)',
    offPeak: 'OFF-PEAK (ถูก)',
    allDayOffPeak: 'OFF-PEAK ทั้งวัน',
    freeSolarPeak: 'ON-PEAK · แดดแรง ใช้ฟรี!',
    onPeakDanger: 'ON-PEAK · ค่าไฟแพง',
    offPeakNight: 'OFF-PEAK · กลางคืนค่าไฟถูก',
    untilOffPeak: 'อีกสักครู่เข้า Off-Peak ใน',
    untilOnPeak: 'จะเริ่ม On-Peak ใน',
    gridRateNow: 'ค่าไฟตอนนี้',
    sellRate: 'ขายไฟคืน',
    todaySolar: 'คาดการณ์ Solar วันนี้',
    batteryOutlook: 'โอกาสชาร์จแบต 16 kWh',
    solarNow: 'กำลังผลิตตอนนี้ (คาด)',
    weatherNow: 'สภาพอากาศตอนนี้',
    timelineTitle: 'กราฟ Solar × MEA TOU 24 ชม.',
    timelineSub: 'คาดการณ์กำลังผลิต kW เทียบช่วงเวลาค่าไฟ MEA',
    sevenDayTitle: 'พยากรณ์แดด 7 วันข้างหน้า',
    adviceTitle: 'คำแนะนำตอนนี้',
    plannerTitle: 'เปิดตอนนี้ หรือ รอดี?',
    plannerSub: 'เลือกเครื่องใช้ไฟฟ้าเพื่อเทียบค่าไฟตอนเปิดทันที vs ช่วงแดดจัด vs Off-Peak',
    selectedLoad: 'กำลังไฟรวม',
    totalEnergy: 'พลังงานที่ใช้',
    costNow: 'เปิดตอนนี้',
    costSolar: 'ใช้ไฟ Solar/ส่วนเกิน',
    costOffPeak: 'รอเปิด Off-Peak',
    costOnPeak: 'ใช้ไฟ On-Peak',
    batteryAssumed: 'มีไฟ Solar / แบต 16 kWh รองรับอยู่?',
    calTitle: 'ปฏิทิน MEA TOU ปี 2570 (2027)',
    calSub: 'Off-Peak ทั้งวัน 118 วัน · วันอื่น ๆ Off-Peak 22:00–09:00 น.',
    upcomingHolidays: 'วันหยุด Off-Peak ทั้งวันถัดไป',
    meaRatesTitle: 'อัตราค่าไฟ MEA TOU บ้านอยู่อาศัย (< 12 kV)',
    logTitle: 'บันทึกประจำวัน 30 วินาที & คืนทุน',
    logSub: 'กรอกตัวเลขจากแอป ATMOZEN เพื่อดูเงินประหยัด คืนทุน และเช็กสุขภาพแผง',
    addLog: 'บันทึกข้อมูลวันนี้',
    paybackTitle: 'ความคืบหน้าคืนทุน (450,000 ฿)',
    cleaningTitle: 'สิทธิ์ล้างแผงฟรี 3 ครั้ง (ปีละ 1 ครั้ง)',
    guideTitle: 'คู่มือ ATMOZEN ฉบับเข้าใจง่าย',
    guideSub: 'สรุปแนวคิดสำคัญสำหรับทุกคนในบ้าน ไม่ต้องเป็นวิศวกรก็เข้าใจได้',
    systemCardTitle: 'ข้อมูลระบบโซลาร์ของบ้าน',
    settingsTitle: 'ตั้งค่าระบบและค่าไฟ',
    saveSettings: 'บันทึกการตั้งค่า',
    resetSettings: 'คืนค่าเริ่มต้น',
    refreshWeather: 'อัปเดต',
    offlineMode: 'โหมดประมาณการฟ้าเปิด (ออฟไลน์)',
    liveWeather: 'พยากรณ์สด Open-Meteo',
    bahtPerUnit: '฿/หน่วย',
    months: ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'],
    weekdaysShort: ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา']
  }
};
