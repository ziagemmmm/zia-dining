/**
 * Z Dining — Local Storage, Sync Diffing & Settings Store
 * Strictly local; never stores passwords or sends data externally.
 */
(function (root) {
  "use strict";

  const KEYS = {
    DATA: "z_dining_data_v1",
    SETTINGS: "z_dining_settings_v1"
  };

  const DEFAULT_SETTINGS = {
    theme: "light",
    remindersEnabled: false,
    reminderMinutesBefore: 30,
    mealTimes: {
      breakfast: "07:30",
      lunch: "12:00",
      dinner: "19:00"
    }
  };

  const DEFAULT_DATA = {
    items: [],
    meta: {
      sourceUrl: "https://dining2.ut.ac.ir/Reserves",
      syncedAt: null,
      groupsChecked: null,
      mealsFound: 0
    },
    lastDiff: {
      added: 0,
      removed: 0,
      changed: 0,
      details: []
    },
    history: []
  };

  function hasChromeStorage() {
    return typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;
  }

  async function storageGet(key) {
    if (hasChromeStorage()) {
      return new Promise((resolve) => {
        chrome.storage.local.get([key], (res) => resolve(res ? res[key] : undefined));
      });
    }
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : undefined;
    } catch {
      return undefined;
    }
  }

  async function storageSet(key, val) {
    if (hasChromeStorage()) {
      return new Promise((resolve) => {
        chrome.storage.local.set({ [key]: val }, () => resolve());
      });
    }
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore quota errors in non-extension fallback
    }
  }

  function itemSignature(item) {
    return `${item.dateKey || ""}::${item.mealType || ""}::${item.foodName || ""}::${item.selfName || ""}`;
  }

  function computeDiff(prevItems, nextItems) {
    const prevMap = new Map(prevItems.map((it) => [itemSignature(it), it]));
    const nextMap = new Map(nextItems.map((it) => [itemSignature(it), it]));

    const details = [];
    let added = 0;
    let removed = 0;
    let changed = 0;

    for (const [sig, item] of nextMap.entries()) {
      if (!prevMap.has(sig)) {
        added++;
        details.push({
          kind: "added",
          dateKey: item.dateKey,
          mealLabel: item.mealLabel,
          foodName: item.foodName
        });
      } else {
        const old = prevMap.get(sig);
        if (old.price !== item.price || old.status !== item.status) {
          changed++;
          details.push({
            kind: "changed",
            dateKey: item.dateKey,
            mealLabel: item.mealLabel,
            foodName: item.foodName
          });
        }
      }
    }

    for (const [sig, item] of prevMap.entries()) {
      if (!nextMap.has(sig)) {
        removed++;
        details.push({
          kind: "removed",
          dateKey: item.dateKey,
          mealLabel: item.mealLabel,
          foodName: item.foodName
        });
      }
    }

    return { added, removed, changed, details: details.slice(0, 12) };
  }

  async function getData() {
    const data = await storageGet(KEYS.DATA);
    return data && Array.isArray(data.items) ? data : { ...DEFAULT_DATA };
  }

  async function saveSyncResult(payload) {
    const current = await getData();
    const incoming = Array.isArray(payload.items) ? payload.items : [];

    // Merge by dateKey + mealLabel so scanning "Next Week" preserves "This Week" and vice versa
    const mergedMap = new Map();
    for (const oldItem of current.items || []) {
      mergedMap.set(`${oldItem.dateKey}|${oldItem.mealLabel}`, oldItem);
    }
    for (const newItem of incoming) {
      mergedMap.set(`${newItem.dateKey}|${newItem.mealLabel}`, newItem);
    }
    const nextItems = Array.from(mergedMap.values());

    const diff = current.meta.syncedAt
      ? computeDiff(current.items, nextItems)
      : { added: nextItems.length, removed: 0, changed: 0, details: [] };

    const syncedAt = payload.syncedAt || new Date().toISOString();
    const historyEntry = {
      syncedAt,
      count: nextItems.length,
      added: diff.added,
      removed: diff.removed
    };

    const nextData = {
      items: nextItems,
      meta: {
        sourceUrl: payload.sourceUrl || "https://dining2.ut.ac.ir/Reserves",
        syncedAt,
        groupsChecked: payload.groupsChecked ?? null,
        mealsFound: nextItems.length
      },
      lastDiff: diff,
      history: [historyEntry, ...(current.history || [])].slice(0, 20)
    };

    await storageSet(KEYS.DATA, nextData);
    return nextData;
  }

  async function clearData() {
    await storageSet(KEYS.DATA, { ...DEFAULT_DATA });
  }

  async function getSettings() {
    const saved = await storageGet(KEYS.SETTINGS);
    return {
      ...DEFAULT_SETTINGS,
      ...(saved || {}),
      mealTimes: {
        ...DEFAULT_SETTINGS.mealTimes,
        ...((saved && saved.mealTimes) || {})
      }
    };
  }

  async function saveSettings(partial) {
    const current = await getSettings();
    const next = {
      ...current,
      ...partial,
      mealTimes: {
        ...current.mealTimes,
        ...(partial.mealTimes || {})
      }
    };
    await storageSet(KEYS.SETTINGS, next);
    return next;
  }

  root.ZDStore = {
    getData,
    saveSyncResult,
    clearData,
    getSettings,
    saveSettings
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
