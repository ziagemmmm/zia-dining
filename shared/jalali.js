/**
 * Z Dining — Jalali Calendar & Persian Formatting Utilities
 * Zero external dependencies; works in Service Worker, Content Script, and UI pages.
 */
(function (root) {
  "use strict";

  const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  const JALALI_MONTHS = [
    "فروردین",
    "اردیبهشت",
    "خرداد",
    "تیر",
    "مرداد",
    "شهریور",
    "مهر",
    "آبان",
    "آذر",
    "دی",
    "بهمن",
    "اسفند"
  ];

  // JS Date.getDay(): 0=Sun..6=Sat -> Persian week index: 0=Sat..6=Fri
  const WEEKDAYS_FA = [
    "شنبه",
    "یکشنبه",
    "دوشنبه",
    "سه‌شنبه",
    "چهارشنبه",
    "پنج‌شنبه",
    "جمعه"
  ];

  function toPersianDigits(input) {
    if (input === null || input === undefined) return "";
    return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
  }

  function toEnglishDigits(input) {
    if (input === null || input === undefined) return "";
    return String(input)
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  }

  function formatNumberFa(num) {
    if (typeof num !== "number" || Number.isNaN(num)) return "۰";
    return toPersianDigits(Math.round(num).toLocaleString("en-US"));
  }

  function formatPriceRial(rial) {
    if (rial === null || rial === undefined || Number.isNaN(Number(rial))) return null;
    return `${formatNumberFa(Number(rial))} ریال`;
  }

  // Standard Kazimierzierz/Borkowski Gregorian -> Jalali conversion
  function gregorianToJalali(gy, gm, gd) {
    const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    let gy2 = gm > 2 ? gy + 1 : gy;
    let days =
      355666 +
      365 * gy +
      Math.floor((gy2 + 3) / 4) -
      Math.floor((gy2 + 99) / 100) +
      Math.floor((gy2 + 399) / 400) +
      gd +
      g_d_m[gm - 1];
    let jy = -1595 + 33 * Math.floor(days / 12053);
    days %= 12053;
    jy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) {
      jy += Math.floor((days - 1) / 365);
      days = (days - 1) % 365;
    }
    const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
    const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
    return { jy, jm, jd };
  }

  function jalaliToGregorian(jy, jm, jd) {
    jy += 1595;
    let days =
      -355668 +
      365 * jy +
      Math.floor(jy / 33) * 8 +
      Math.floor(((jy % 33) + 3) / 4) +
      jd +
      (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
    let gy = 400 * Math.floor(days / 146097);
    days %= 146097;
    if (days > 36524) {
      gy += 100 * Math.floor(--days / 36524);
      days %= 36524;
      if (days >= 365) days++;
    }
    gy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) {
      gy += Math.floor((days - 1) / 365);
      days = (days - 1) % 365;
    }
    let gd = days + 1;
    const sal_a = [
      0,
      31,
      (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28,
      31,
      30,
      31,
      30,
      31,
      31,
      30,
      31,
      30,
      31
    ];
    let gm = 0;
    for (gm = 1; gm <= 12 && gd > sal_a[gm]; gm++) {
      gd -= sal_a[gm];
    }
    return { gy, gm, gd };
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function dateToJalaliKey(date) {
    const { jy, jm, jd } = gregorianToJalali(
      date.getFullYear(),
      date.getMonth() + 1,
      date.getDate()
    );
    return `${jy}/${pad2(jm)}/${pad2(jd)}`;
  }

  function jalaliKeyToDate(key) {
    const clean = toEnglishDigits(key).trim();
    const m = clean.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    if (!m) return null;
    const { gy, gm, gd } = jalaliToGregorian(Number(m[1]), Number(m[2]), Number(m[3]));
    return new Date(gy, gm - 1, gd);
  }

  function normalizeJalaliKey(key) {
    const clean = toEnglishDigits(key).trim();
    const m = clean.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (!m) return null;
    return `${m[1]}/${pad2(Number(m[2]))}/${pad2(Number(m[3]))}`;
  }

  function getWeekdayIndexFa(date) {
    // JS getDay(): 0=Sun..6=Sat -> 0=Sat..6=Fri
    return (date.getDay() + 1) % 7;
  }

  function getWeekdayNameFa(date) {
    return WEEKDAYS_FA[getWeekdayIndexFa(date)];
  }

  function formatJalaliLong(key) {
    const clean = normalizeJalaliKey(key);
    if (!clean) return toPersianDigits(key);
    const [y, m, d] = clean.split("/").map(Number);
    const dt = jalaliKeyToDate(clean);
    const weekday = dt ? getWeekdayNameFa(dt) : "";
    const monthName = JALALI_MONTHS[m - 1] || "";
    return `${weekday} ${toPersianDigits(d)} ${monthName} ${toPersianDigits(y)}`.trim();
  }

  function formatJalaliShort(key) {
    const clean = normalizeJalaliKey(key);
    if (!clean) return toPersianDigits(key);
    const [, m, d] = clean.split("/").map(Number);
    const monthName = JALALI_MONTHS[m - 1] || "";
    return `${toPersianDigits(d)} ${monthName}`;
  }

  function getWeekDaysFromAnchor(anchorDate) {
    const base = anchorDate ? new Date(anchorDate) : new Date();
    base.setHours(0, 0, 0, 0);
    const idx = getWeekdayIndexFa(base);
    const saturday = new Date(base);
    saturday.setDate(base.getDate() - idx);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(saturday);
      d.setDate(saturday.getDate() + i);
      days.push({
        index: i,
        weekday: WEEKDAYS_FA[i],
        jalaliKey: dateToJalaliKey(d),
        jalaliDisplay: toPersianDigits(dateToJalaliKey(d)),
        shortDisplay: formatJalaliShort(dateToJalaliKey(d)),
        date: d
      });
    }
    return days;
  }

  function formatRelativeTimeFa(isoString) {
    if (!isoString) return "همگام‌سازی نشده";
    const diffMs = Date.now() - new Date(isoString).getTime();
    if (Number.isNaN(diffMs) || diffMs < 0) return "لحظاتی پیش";
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "هم‌اکنون";
    if (mins < 60) return `${toPersianDigits(mins)} دقیقه پیش`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${toPersianDigits(hours)} ساعت پیش`;
    const days = Math.floor(hours / 24);
    return `${toPersianDigits(days)} روز پیش`;
  }

  root.ZDJalali = {
    WEEKDAYS_FA,
    JALALI_MONTHS,
    toPersianDigits,
    toEnglishDigits,
    formatNumberFa,
    formatPriceRial,
    gregorianToJalali,
    jalaliToGregorian,
    dateToJalaliKey,
    jalaliKeyToDate,
    normalizeJalaliKey,
    getWeekdayIndexFa,
    getWeekdayNameFa,
    formatJalaliLong,
    formatJalaliShort,
    getWeekDaysFromAnchor,
    formatRelativeTimeFa
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
