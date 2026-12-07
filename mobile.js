/**
 * Zia Dining — Mobile Web Edition Controller
 * Strictly preserves desktop extension features:
 * - This Week / Next Week switcher
 * - Breakfast / Lunch / Dinner separation + food & restaurant names
 * - Reserved vs Consumed status + Jalali dates
 * - Light / Dark theme toggle
 * - Refresh / Sync flow via same-origin Mobile Bookmarklet + #d= hash transfer
 * - 2-Column Bento PNG Poster download
 */
(function () {
  "use strict";

  const { ZDJalali, ZDStore, ZDIcons, ZDAnalytics, ZDPosterEngine } = window;
  const DINING_RESERVES_URL = "https://dining2.ut.ac.ir/Reserves";

  const els = {
    brandMark: document.getElementById("brand-mark"),
    todayDate: document.getElementById("today-date"),
    themeBtn: document.getElementById("theme-btn"),
    themeIcon: document.getElementById("theme-icon"),
    refreshBtn: document.getElementById("refresh-btn"),
    refreshIcon: document.getElementById("refresh-icon"),
    weekTabs: Array.from(document.querySelectorAll(".week-tab")),
    statusBanner: document.getElementById("status-banner"),
    main: document.getElementById("schedule-main"),
    downloadBtn: document.getElementById("download-png-btn"),
    downloadIcon: document.getElementById("download-icon"),
    downloadLabel: document.getElementById("download-label")
  };

  let currentSettings = null;
  let currentData = null;
  let selectedWeek = "current";
  let showSyncGuide = false;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function applyTheme(theme) {
    const t = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
    els.themeIcon.innerHTML = t === "dark" ? ZDIcons.ICONS.sun : ZDIcons.ICONS.moon;
  }

  function showBanner(msg, type = "info") {
    els.statusBanner.textContent = msg;
    els.statusBanner.className = `status-banner ${type}`;
  }

  function hideBanner() {
    els.statusBanner.className = "status-banner hidden";
  }

  function getWeekAnchorDate() {
    const d = new Date();
    if (selectedWeek === "next") d.setDate(d.getDate() + 7);
    if (selectedWeek === "prev") d.setDate(d.getDate() - 7);
    return d;
  }

  function encodePayloadBase64(obj) {
    const json = JSON.stringify(obj);
    return btoa(unescape(encodeURIComponent(json)));
  }

  function decodePayloadBase64(b64) {
    const json = decodeURIComponent(escape(atob(b64)));
    return JSON.parse(json);
  }

  /**
   * Ultra-short ASCII Bookmarklet (~145 chars) that loads /sync.js from this hosted origin.
   * Accepted cleanly by Chrome Android and iOS Safari bookmark URL editors.
   */
  function buildBookmarkletCode() {
    const baseDir = `${window.location.origin}${window.location.pathname.replace(/\/[^\/]*$/, "/")}`;
    const syncUrl = `${baseDir}sync.js`;
    return `javascript:(()=>{var s=document.createElement('script');s.src='${syncUrl}?t='+Date.now();s.onerror=()=>alert('خطا در اتصال به سرور اسکریپت (احتمالاً محدودیت اینترنت یا فیلترشکن)');document.body.appendChild(s);})();`;
  }

  function hydrateIncomingHash() {
    const hash = window.location.hash || "";
    const match = hash.match(/#d=([^&]+)/);
    if (!match) return null;

    try {
      const raw = decodePayloadBase64(decodeURIComponent(match[1]));
      const todayKey = ZDAnalytics.getTodayKey();
      const items = (Array.isArray(raw) ? raw : []).map((row) => {
        // Support compact array [dateKey, mealLabel, foodName, selfName, price] or object
        const dateKey = Array.isArray(row) ? row[0] : row.dateKey;
        const mealLabel = Array.isArray(row) ? row[1] : row.mealLabel;
        const foodName = Array.isArray(row) ? row[2] : row.foodName;
        const selfName = Array.isArray(row) ? row[3] : row.selfName;
        const price = Array.isArray(row) ? row[4] : row.price;
        const isConsumed = dateKey < todayKey;
        return {
          dateKey,
          mealType: ZDAnalytics.normalizeMealType(mealLabel),
          mealLabel,
          foodName,
          selfName,
          price: typeof price === "number" ? price : null,
          status: isConsumed ? "خورده شده" : "رزروشده",
          isConsumed
        };
      });

      // Immediately clear #d= from address bar for privacy
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      }
      return items;
    } catch {
      return null;
    }
  }

  function renderSyncGuide(hasExistingData = false) {
    els.downloadBtn.disabled = !hasExistingData;
    const bmCode = buildBookmarkletCode();

    els.main.innerHTML = `
      <div class="setup-card">
        <h2 class="setup-title">اتصال سریع به سامانه تغذیه</h2>
        <p class="setup-desc">
          فقط <strong>یک بار</strong> این ۳ کار ساده را انجام دهید؛ دفعات بعد تنها با یک لمس برنامه کل هفته آماده می‌شود:
        </p>
        <div class="step-list">
          <div class="step-row">
            <span class="step-num">۱</span>
            <div class="step-text">دکمه سبز <strong>«۱. کپی کد بوکمارک»</strong> را بزنید.</div>
          </div>
          <div class="step-row">
            <span class="step-num">۲</span>
            <div class="step-text">همین صفحه را بوکمارک کنید (خودکار با اسم <strong>Self</strong> ذخیره می‌شود)، سپس وارد ویرایش (Edit) بوکمارک شده و آدرسش را پاک کرده و کد کپی‌شده را جایگزین کنید.</div>
          </div>
          <div class="step-row">
            <span class="step-num">۳</span>
            <div class="step-text">
              وارد <strong>سامانه تغذیه</strong> شوید و <strong>Self</strong> را اجرا کنید:<br/>
              • اندروید: تایپ <strong>Self</strong> در نوار آدرس Chrome<br/>
              • آیفون: انتخاب <strong>Self</strong> از بوکمارک‌های Safari
            </div>
          </div>
        </div>
        <div class="setup-actions">
          <button id="copy-bm-btn" class="btn btn-primary" type="button">
            <span id="copy-bm-label">۱. کپی کد بوکمارک</span>
          </button>
          <a class="btn btn-secondary" href="${DINING_RESERVES_URL}" target="_blank" rel="noopener noreferrer">
            <span class="btn-icon">${ZDIcons.ICONS.external}</span>
            <span>ورود به سامانه تغذیه دانشگاه تهران</span>
          </a>
          ${
            hasExistingData
              ? `<button id="back-to-list-btn" class="btn btn-secondary" type="button">بازگشت به برنامه غذایی من</button>`
              : ""
          }
        </div>
      </div>
    `;

    document.getElementById("copy-bm-btn").addEventListener("click", async () => {
      const lbl = document.getElementById("copy-bm-label");
      try {
        await navigator.clipboard.writeText(bmCode);
        if (lbl) lbl.textContent = "✓ کد کپی شد! حالا مرحله ۲ و ۳ را انجام دهید";
        showBanner("کد بوکمارک کپی شد! آن را در بوکمارک Self ذخیره کنید.", "info");
      } catch {
        showBanner("امکان کپی خودکار نبود؛ دسترسی Clipboard را بررسی کنید.", "warn");
      }
    });

    const backBtn = document.getElementById("back-to-list-btn");
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        showSyncGuide = false;
        hideBanner();
        renderData(currentData);
      });
    }
  }

  function renderData(data) {
    currentData = data;
    if (showSyncGuide) {
      renderSyncGuide(Boolean(data && data.items && data.items.length > 0));
      return;
    }

    const allItems = ZDAnalytics.sortMeals((data && data.items) || []);
    if (allItems.length === 0) {
      renderSyncGuide(false);
      return;
    }

    const weekDays = ZDAnalytics.groupWeekDays(allItems, getWeekAnchorDate());
    const weekKeys = new Set(weekDays.map((d) => d.jalaliKey));
    const displayItems = allItems.filter((it) => weekKeys.has(it.dateKey));
    const weekRange = `${weekDays[0].shortDisplay} تا ${weekDays[6].shortDisplay}`;

    if (displayItems.length === 0) {
      els.downloadBtn.disabled = true;
      const weekLabel =
        selectedWeek === "next" ? "هفته بعد" : selectedWeek === "prev" ? "هفته قبل" : "این هفته";
      els.main.innerHTML = `
        <div class="setup-card">
          <h2 class="setup-title">رزروی برای ${weekLabel} ثبت نشده است</h2>
          <p class="setup-desc">
            بازه ${escapeHtml(weekRange)} در حافظه گوشی خالی است. اگر در سامانه برای ${weekLabel} رزرو دارید، روی دکمه زیر یا دکمه <strong>«${weekLabel}»</strong> در سامانه بزنید و بوکمارک <strong>Self</strong> را اجرا کنید.
          </p>
          <button id="empty-sync-btn" class="btn btn-secondary" type="button">به‌روزرسانی از سامانه</button>
        </div>
      `;
      const esBtn = document.getElementById("empty-sync-btn");
      if (esBtn) {
        esBtn.addEventListener("click", () => {
          showSyncGuide = true;
          renderData(currentData);
        });
      }
      return;
    }

    els.downloadBtn.disabled = false;
    const reservedCount = displayItems.filter((i) => !i.isConsumed).length;
    const consumedCount = displayItems.filter((i) => i.isConsumed).length;

    let html = `
      <div class="section-label">
        <span>${escapeHtml(weekRange)} (${ZDJalali.toPersianDigits(displayItems.length)} وعده)</span>
        <span>${ZDJalali.toPersianDigits(reservedCount)} رزروشده${consumedCount > 0 ? ` • ${ZDJalali.toPersianDigits(consumedCount)} خورده‌شده` : ""}</span>
      </div>
      <div class="meals-list">
    `;

    for (const m of displayItems) {
      const consumed = Boolean(m.isConsumed || m.status === "خورده شده");
      html += `
        <article class="meal-card ${consumed ? "is-consumed" : ""}">
          <div class="meal-top">
            <div class="meal-badges">
              <span class="meal-pill ${escapeHtml(m.mealType)}">${escapeHtml(m.mealLabel)}</span>
              <span class="status-badge ${consumed ? "consumed" : "reserved"}">
                ${consumed ? "خورده شده" : "رزروشده"}
              </span>
            </div>
            <span class="meal-date">${escapeHtml(ZDJalali.formatJalaliLong(m.dateKey))}</span>
          </div>
          <div class="meal-food">${escapeHtml(m.foodName)}</div>
          ${
            m.selfName || m.price
              ? `<div class="meal-foot">
                  <span class="meal-self">${m.selfName ? escapeHtml(m.selfName) : ""}</span>
                  ${m.price ? `<span class="meal-price">${escapeHtml(ZDJalali.formatPriceRial(m.price))}</span>` : ""}
                </div>`
              : ""
          }
        </article>
      `;
    }

    html += `
      </div>
      <div class="sync-meta-line">
        آخرین همگام‌سازی: ${escapeHtml(ZDJalali.formatRelativeTimeFa(data.meta && data.meta.syncedAt))}
      </div>
    `;

    els.main.innerHTML = html;
  }

  async function downloadPng() {
    const allItems = (currentData && currentData.items) || [];
    if (allItems.length === 0) return;

    els.downloadBtn.disabled = true;
    els.downloadLabel.textContent = "در حال ساخت تصویر...";

    try {
      const weekDays = ZDAnalytics.groupWeekDays(allItems, getWeekAnchorDate());
      const weekRangeText = `${weekDays[0].shortDisplay} تا ${weekDays[6].shortDisplay}`;
      const canvas = document.createElement("canvas");
      await ZDPosterEngine.renderPoster(canvas, {
        template: "weekly",
        weekDays,
        weekRangeText
      });
      await ZDPosterEngine.downloadCanvasPng(canvas, `zia-dining-${weekDays[0].jalaliKey.replace(/\//g, "-")}.png`);
      showBanner("تصویر برنامه هفته آماده و ذخیره شد.", "info");
    } finally {
      els.downloadLabel.textContent = "دریافت عکس برنامه (PNG)";
      els.downloadBtn.disabled = false;
    }
  }

  async function init() {
    els.brandMark.innerHTML = ZDIcons.Z_MARK_SVG;
    els.refreshIcon.innerHTML = ZDIcons.ICONS.refresh;
    els.downloadIcon.innerHTML = ZDIcons.ICONS.download;

    currentSettings = await ZDStore.getSettings();
    applyTheme(currentSettings.theme);
    if (ZDPosterEngine && ZDPosterEngine.preloadFonts) {
      ZDPosterEngine.preloadFonts();
    }

    const todayKey = ZDAnalytics.getTodayKey();
    els.todayDate.textContent = ZDJalali.formatJalaliLong(todayKey);

    // Check if incoming data arrived via #d= fragment from Mobile Bookmarklet
    const incomingItems = hydrateIncomingHash();
    if (incomingItems && incomingItems.length > 0) {
      currentData = await ZDStore.saveSyncResult({
        sourceUrl: DINING_RESERVES_URL,
        syncedAt: new Date().toISOString(),
        items: incomingItems
      });
      showBanner(`${ZDJalali.toPersianDigits(incomingItems.length)} وعده غذایی با موفقیت دریافت شد.`, "info");
    } else {
      currentData = await ZDStore.getData();
    }

    renderData(currentData);

    els.themeBtn.addEventListener("click", async () => {
      const nextTheme = currentSettings.theme === "dark" ? "light" : "dark";
      currentSettings = await ZDStore.saveSettings({ theme: nextTheme });
      applyTheme(nextTheme);
    });

    els.refreshBtn.addEventListener("click", () => {
      showSyncGuide = !showSyncGuide;
      hideBanner();
      renderData(currentData);
    });

    for (const tab of els.weekTabs) {
      tab.addEventListener("click", () => {
        const mode = tab.dataset.week;
        if (mode === selectedWeek) return;
        selectedWeek = mode;
        for (const t of els.weekTabs) {
          const act = t.dataset.week === selectedWeek;
          t.classList.toggle("active", act);
          t.setAttribute("aria-selected", String(act));
        }
        showSyncGuide = false;
        renderData(currentData);
      });
    }

    els.downloadBtn.addEventListener("click", downloadPng);
  }

  init();
})();
