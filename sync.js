/**
 * Zia Dining — Mobile Bookmarklet Loader (runs on dining2.ut.ac.ir)
 * Reads current/next week reservations using the student's active session
 * and returns to mobile-web/#d=... in the same tab.
 */
(async () => {
  const scriptEl = document.currentScript;
  const targetBase =
    scriptEl && scriptEl.src
      ? scriptEl.src.replace(/\/sync\.js(\?.*)?$/, "/")
      : "https://zia-dining.ziagemmm.workers.dev/";

  if (!location.hostname.includes("dining2.ut.ac.ir")) {
    alert("ابتدا وارد dining2.ut.ac.ir شوید و سپس بوکمارک را اجرا کنید.");
    return;
  }

  const badge = document.createElement("div");
  badge.style.cssText =
    "position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:999999;background:#0F5C46;color:#FFFDF9;padding:10px 18px;border-radius:999px;font-family:Tahoma,sans-serif;font-size:13px;font-weight:bold;box-shadow:0 8px 24px rgba(0,0,0,0.22);direction:rtl;";
  badge.textContent = "در حال دریافت سریع رزروها...";
  document.body.appendChild(badge);

  const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const latinDigits = (s) =>
    String(s || "").replace(/[۰-۹٠-٩]/g, (d) => {
      const fa = "۰۱۲۳۴۵۶۷۸۹";
      const ar = "٠١٢٣٤٥٦٧٨٩";
      const i = fa.indexOf(d);
      return String(i >= 0 ? i : ar.indexOf(d));
    });

  async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function postForm(path, data, retries = 2) {
    const body = new URLSearchParams();
    Object.entries(data).forEach(([k, v]) => body.set(k, String(v)));
    const url = new URL(path, location.origin).toString();
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const resp = await fetchWithTimeout(url, {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "X-Requested-With": "XMLHttpRequest"
          },
          body
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return await resp.text();
      } catch (err) {
        if (attempt === retries) throw err;
      }
    }
  }

  try {
    let pg = document.getElementById("PersonGroup");
    if (!pg) {
      const res = await fetch(new URL("/Reserves", location.origin).toString(), {
        credentials: "same-origin"
      });
      const html = await res.text();
      pg = new DOMParser().parseFromString(html, "text/html").getElementById("PersonGroup");
    }

    const groups = pg
      ? Array.from(pg.querySelectorAll("option"))
          .filter((o) => o.value && !o.disabled)
          .map((o) => ({ id: String(o.value), name: clean(o.textContent) }))
      : [];

    if (!groups.length) {
      badge.remove();
      alert("لطفاً ابتدا وارد حساب کاربری خود در سامانه تغذیه شوید.");
      return;
    }

    const pairs = [];
    let gIdx = 0;
    await Promise.all(
      Array.from({ length: Math.min(4, groups.length) }, async () => {
        while (gIdx < groups.length) {
          const g = groups[gIdx++];
          try {
            const rs = JSON.parse(await postForm("/Reserves/GetRestaurantByPersonGroup", { personGroupId: g.id }));
            if (Array.isArray(rs)) {
              rs.filter((x) => x && x.id != null).forEach((r) => {
                pairs.push({ g, r: { id: String(r.id), name: clean(r.value || r.value2 || "") } });
              });
            }
          } catch {}
        }
      })
    );

    const results = new Map();

    async function collectCurrentWeek(labelPrefix) {
      let next = 0;
      let done = 0;
      await Promise.all(
        Array.from({ length: Math.min(4, pairs.length) }, async () => {
          while (next < pairs.length) {
            const { g, r } = pairs[next++];
            try {
              const html = await postForm("/Reserves/GetReservePage", {
                personGroupId: g.id,
                restId: r.id,
                isKiosk: false
              });
              const doc = new DOMParser().parseFromString(html, "text/html");
              const root = doc.querySelector(".PhoneView") || doc;

              root.querySelectorAll(".dayContainer").forEach((dayBox) => {
                const dt = latinDigits(clean(dayBox.querySelector(".date")?.textContent));
                const m = dt.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
                if (!m) return;
                const dk = `${m[1]}/${m[2].padStart(2, "0")}/${m[3].padStart(2, "0")}`;

                let row = dayBox.nextElementSibling;
                while (row && !row.matches(".dayContainer")) {
                  const meals = Array.from(row.querySelectorAll(".reserveFoodMeal"));
                  const foods = Array.from(row.querySelectorAll(".WeekMeal"));
                  meals.forEach((mb, idx) => {
                    const ml = clean(mb.querySelector(".TimeMeal")?.textContent);
                    const fb = foods[idx];
                    if (!fb || !ml) return;

                    fb.querySelectorAll(".reserveFoodFoodDiv").forEach((fd) => {
                      const inp = fd.querySelector("input[type=checkbox]");
                      if (!inp) return;
                      const cnt = Number(latinDigits(inp.getAttribute("data-count") || 0)) || 0;
                      const pre = String(inp.getAttribute("data-prechecked") || "").toLowerCase() === "true";
                      if (!(inp.checked || pre || cnt > 0)) return;

                      const lbl = fd.querySelector("label.reserveFoodCheckBox") || fd.querySelector("label");
                      let fn = "غذای نامشخص";
                      if (lbl) {
                        const cp = lbl.cloneNode(true);
                        cp.querySelectorAll(".reserveFoodType,.countLabel").forEach((x) => x.remove());
                        fn = clean(cp.textContent) || clean(lbl.textContent) || fn;
                      }

                      const pt = latinDigits(clean(fd.querySelector(".reserveFoodType")?.textContent));
                      const pm = pt.match(/([0-9,،]{4,})/);
                      const pr = pm ? Number(pm[1].replace(/[,،\s]/g, "")) : null;

                      const slot = `${dk}|${ml}|${fn}`;
                      if (!results.has(slot)) {
                        results.set(slot, [dk, ml, fn, `${g.name} — ${r.name}`, pr]);
                      }
                    });
                  });
                  row = row.nextElementSibling;
                }
              });
            } catch {}
            done++;
            badge.textContent = `${labelPrefix} (${done}/${pairs.length})`;
          }
        })
      );
    }

    await collectCurrentWeek("در حال بررسی سلف‌ها");

    // Also try switching to "هفته بعد" if button exists on /Reserves so Next Week is collected too
    const nextBtn = Array.from(document.querySelectorAll("button, a, input[type='button'], input[type='submit']")).find(
      (b) => clean(b.textContent || b.value || "") === "هفته بعد"
    );
    if (nextBtn) {
      badge.textContent = "در حال دریافت هفته بعد...";
      nextBtn.click();
      await new Promise((r) => setTimeout(r, 700));
      await collectCurrentWeek("در حال دریافت هفته بعد");
    }

    const b64 = btoa(unescape(encodeURIComponent(JSON.stringify([...results.values()]))));
    location.href = `${targetBase}#d=${b64}`;
  } catch (err) {
    badge.remove();
    alert("خطا در دریافت اطلاعات: " + (err && err.message ? err.message : err));
  }
})();
