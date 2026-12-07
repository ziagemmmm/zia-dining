/**
 * Z Dining — Meal Analytics, Grouping, Filtering & Next-Meal Resolver
 * Never fabricates data; returns null/empty when source data is absent.
 */
(function (root) {
  "use strict";

  const MEAL_ORDER = {
    breakfast: 0,
    lunch: 1,
    dinner: 2,
    other: 3
  };

  const MEAL_LABELS = {
    breakfast: "صبحانه",
    lunch: "ناهار",
    dinner: "شام",
    other: "وعده"
  };

  const DEFAULT_MEAL_CUTOFF_MINUTES = {
    breakfast: 9 * 60 + 30, // 09:30
    lunch: 15 * 60, // 15:00
    dinner: 22 * 60 // 22:00
  };

  function normalizeMealType(raw) {
    const text = String(raw || "").trim();
    if (text.includes("صبحانه")) return "breakfast";
    if (text.includes("ناهار")) return "lunch";
    if (text.includes("شام")) return "dinner";
    return "other";
  }

  function sortMeals(items) {
    return [...items].sort((a, b) => {
      if (a.dateKey !== b.dateKey) {
        return String(a.dateKey).localeCompare(String(b.dateKey));
      }
      const oa = MEAL_ORDER[a.mealType] ?? 3;
      const ob = MEAL_ORDER[b.mealType] ?? 3;
      return oa - ob;
    });
  }

  function getTodayKey(now = new Date()) {
    return root.ZDJalali.dateToJalaliKey(now);
  }

  function getMealsForDate(items, dateKey) {
    return sortMeals(items.filter((it) => it.dateKey === dateKey));
  }

  function getNextUpcomingMeal(items, now = new Date(), mealTimes = null) {
    const todayKey = getTodayKey(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const sorted = sortMeals(items);

    const targetTimeMap = {
      breakfast: (mealTimes && mealTimes.breakfast) || "07:30",
      lunch: (mealTimes && mealTimes.lunch) || "12:00",
      dinner: (mealTimes && mealTimes.dinner) || "19:00"
    };

    for (const item of sorted) {
      if (item.dateKey < todayKey) continue;
      if (item.dateKey === todayKey) {
        const cutoff = DEFAULT_MEAL_CUTOFF_MINUTES[item.mealType] ?? 23 * 60;
        if (nowMinutes <= cutoff) {
          const [hh, mm] = (targetTimeMap[item.mealType] || "12:00").split(":").map(Number);
          const targetMins = hh * 60 + mm;
          const diffMins = targetMins - nowMinutes;
          return { item, isToday: true, minutesUntil: diffMins };
        }
        continue;
      }
      return { item, isToday: false, minutesUntil: null };
    }
    return null;
  }

  function formatCountdownFa(minutesUntil) {
    if (minutesUntil === null || minutesUntil === undefined) return null;
    if (minutesUntil <= 0) return "در بازه سرو وعده";
    const h = Math.floor(minutesUntil / 60);
    const m = minutesUntil % 60;
    if (h === 0) return `${root.ZDJalali.toPersianDigits(m)} دقیقه دیگر`;
    if (m === 0) return `${root.ZDJalali.toPersianDigits(h)} ساعت دیگر`;
    return `${root.ZDJalali.toPersianDigits(h)} ساعت و ${root.ZDJalali.toPersianDigits(m)} دقیقه دیگر`;
  }

  function groupWeekDays(items, weekAnchorDate) {
    const days = root.ZDJalali.getWeekDaysFromAnchor(weekAnchorDate);
    const byKey = new Map();
    for (const d of days) {
      byKey.set(d.jalaliKey, []);
    }
    for (const it of sortMeals(items)) {
      if (byKey.has(it.dateKey)) {
        byKey.get(it.dateKey).push(it);
      }
    }
    const todayKey = getTodayKey();
    return days.map((d) => {
      const meals = byKey.get(d.jalaliKey) || [];
      return {
        ...d,
        isToday: d.jalaliKey === todayKey,
        meals,
        mealCount: meals.length,
        totalPrice: sumValidPrices(meals)
      };
    });
  }

  function sumValidPrices(items) {
    let total = 0;
    let hasAny = false;
    for (const it of items) {
      if (typeof it.price === "number" && !Number.isNaN(it.price) && it.price >= 0) {
        total += it.price;
        hasAny = true;
      }
    }
    return hasAny ? total : null;
  }

  function getMonthlyTotal(items, jalaliYearMonthPrefix) {
    // jalaliYearMonthPrefix e.g. "1405/09"
    const matching = items.filter((it) => String(it.dateKey || "").startsWith(jalaliYearMonthPrefix));
    return {
      count: matching.length,
      totalPrice: sumValidPrices(matching)
    };
  }

  function filterItems(items, { query = "", mealType = "all", weekdayIndex = "all" } = {}) {
    const q = root.ZDJalali.toEnglishDigits(query).trim().toLowerCase();
    return sortMeals(
      items.filter((it) => {
        if (mealType !== "all" && it.mealType !== mealType) return false;
        if (weekdayIndex !== "all") {
          const dt = root.ZDJalali.jalaliKeyToDate(it.dateKey);
          if (!dt || root.ZDJalali.getWeekdayIndexFa(dt) !== Number(weekdayIndex)) return false;
        }
        if (q) {
          const hay = root.ZDJalali
            .toEnglishDigits(`${it.foodName || ""} ${it.selfName || ""} ${it.mealLabel || ""} ${it.dateKey || ""}`)
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
    );
  }

  function inferDefaultWeekAnchor(items) {
    const todayKey = getTodayKey();
    const hasThisWeek = groupWeekDays(items, new Date()).some((d) => d.mealCount > 0);
    if (hasThisWeek || items.length === 0) return new Date();
    // If current week has no meals (e.g., user has next week reserved or viewing past data),
    // anchor to the first available meal date so the weekly view isn't blank.
    const sorted = sortMeals(items);
    const upcoming = sorted.find((it) => it.dateKey >= todayKey) || sorted[0];
    return root.ZDJalali.jalaliKeyToDate(upcoming.dateKey) || new Date();
  }

  root.ZDAnalytics = {
    MEAL_ORDER,
    MEAL_LABELS,
    normalizeMealType,
    sortMeals,
    getTodayKey,
    getMealsForDate,
    getNextUpcomingMeal,
    formatCountdownFa,
    groupWeekDays,
    sumValidPrices,
    getMonthlyTotal,
    filterItems,
    inferDefaultWeekAnchor
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
