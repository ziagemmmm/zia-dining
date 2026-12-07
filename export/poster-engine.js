/**
 * Zia Dining — High-Resolution PNG Image Export Engine
 * Renders Weekly, Daily, and Editorial Personal Posters onto Canvas 2D
 * using local Vazirmatn font, independent of viewport/window size.
 */
(function (root) {
  "use strict";

  const PALETTE = {
    canvasBg: "#F7F5F0",
    paper: "#FFFDF9",
    paperAlt: "#EFECE4",
    border: "#E2DDD1",
    ink: "#1A1D1B",
    inkSecondary: "#5C635E",
    inkMuted: "#7C827D",
    brand: "#0F5C46",
    brandDark: "#0A4433",
    brandSoft: "#E7F2EE",
    gold: "#E3B35C",
    meals: {
      breakfast: { bg: "#FBF3DC", fg: "#845500", label: "صبحانه" },
      lunch: { bg: "#E7F2EE", fg: "#0C4A38", label: "ناهار" },
      dinner: { bg: "#E8EEF6", fg: "#1E467A", label: "شام" },
      other: { bg: "#F2EFE9", fg: "#5C635E", label: "وعده" }
    }
  };

  let fontsLoaded = false;

  async function ensureVazirmatnLoaded() {
    if (fontsLoaded) return;
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
      const weights = ["400", "500", "600", "700", "800"];
      await Promise.all(
        weights.map((w) => document.fonts.load(`${w} 24px "Vazirmatn"`).catch(() => {}))
      );
    }
    fontsLoaded = true;
  }

  let cachedDotPattern = null;
  function getDotPattern(ctx) {
    if (cachedDotPattern) return cachedDotPattern;
    const tile = document.createElement("canvas");
    tile.width = 32;
    tile.height = 32;
    const tctx = tile.getContext("2d");
    tctx.fillStyle = "rgba(15, 92, 70, 0.045)";
    tctx.beginPath();
    tctx.arc(16, 16, 1.3, 0, Math.PI * 2);
    tctx.fill();
    cachedDotPattern = ctx.createPattern(tile, "repeat");
    return cachedDotPattern;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawZMark(ctx, x, y, size, inverted = false) {
    ctx.save();
    roundRect(ctx, x, y, size, size, size * 0.24);
    ctx.fillStyle = inverted ? "#FFFDF9" : PALETTE.brand;
    ctx.fill();

    const pad = size * 0.28;
    const x0 = x + pad;
    const x1 = x + size - pad;
    const y0 = y + size * 0.30;
    const y1 = y + size * 0.70;

    ctx.strokeStyle = inverted ? PALETTE.brand : "#FFFDF9";
    ctx.lineWidth = Math.max(2, size * 0.105);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y0);
    ctx.lineTo(x0, y1);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(x1, y0, size * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function wrapLines(ctx, text, maxWidth) {
    const clean = String(text || "").trim();
    if (!clean) return [];
    const words = clean.split(/\s+/);
    const lines = [];
    let current = "";

    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        // Handle single very long token (e.g. parentheticals without spaces)
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = "";
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawPill(ctx, text, rightX, topY, bg, fg, fontSize = 18) {
    ctx.save();
    ctx.font = `700 ${fontSize}px Vazirmatn, sans-serif`;
    const metrics = ctx.measureText(text);
    const padX = 16;
    const h = fontSize + 14;
    const w = metrics.width + padX * 2;
    const leftX = rightX - w;

    roundRect(ctx, leftX, topY, w, h, h / 2);
    ctx.fillStyle = bg;
    ctx.fill();

    ctx.fillStyle = fg;
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, leftX + w / 2, topY + h / 2 + 1);
    ctx.restore();
    return { width: w, height: h };
  }

  /**
   * Template 1: Designer 2-Column Bento Weekly Poster (1280px wide)
   * Clean editorial layout with deep botanical masthead, 2-column day cards,
   * restaurant badges, and crisp Vazirmatn typography.
   */
  async function renderWeeklyPoster(canvas, { weekDays, weekRangeText }) {
    await ensureVazirmatnLoaded();

    const W = 1280;
    const padX = 56;
    const colGap = 24;
    const colW = (W - padX * 2 - colGap) / 2;
    const ctx = canvas.getContext("2d");

    // Only show days that have reservations (or Sat-Thu if all empty)
    const reservedDays = weekDays.filter((d) => d.meals.length > 0);
    const activeDays = reservedDays.length > 0 ? reservedDays : weekDays.slice(0, 6);

    const measureDay = (day) => {
      let mealsH = 0;
      const mealLayouts = day.meals.map((m) => {
        ctx.font = `700 22px Vazirmatn, sans-serif`;
        const foodLines = wrapLines(ctx, m.foodName, colW - 60);
        ctx.font = `500 17px Vazirmatn, sans-serif`;
        const selfLines = m.selfName ? wrapLines(ctx, m.selfName, colW - 84) : [];
        const h = 48 + foodLines.length * 32 + (selfLines.length > 0 ? selfLines.length * 24 + 8 : 0) + 18;
        mealsH += h + 14;
        return { meal: m, foodLines, selfLines, height: h };
      });
      const boxH = day.meals.length === 0 ? 110 : 88 + mealsH + 8;
      return { day, mealLayouts, boxH };
    };

    const measured = activeDays.map(measureDay);

    // Distribute into 2 balanced columns (RTL: right column first, then left column)
    const rightCol = [];
    const leftCol = [];
    let rightH = 0;
    let leftH = 0;
    for (const m of measured) {
      if (rightH <= leftH) {
        rightCol.push(m);
        rightH += m.boxH + 22;
      } else {
        leftCol.push(m);
        leftH += m.boxH + 22;
      }
    }

    const headerH = 260;
    const footerH = 96;
    const bodyH = Math.max(rightH, leftH, 320);
    const H = headerH + 36 + bodyH + footerH;

    canvas.width = W;
    canvas.height = H;

    // Warm Editorial Paper Background
    ctx.fillStyle = "#F4F1EA";
    ctx.fillRect(0, 0, W, H);

    // Fast tiled dot grid texture (1 draw call instead of 1,400+)
    const pat = getDotPattern(ctx);
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, headerH, W, H - headerH);
    }

    // Botanical Deep Gradient Masthead
    const hdrGrad = ctx.createLinearGradient(0, 0, W, headerH);
    hdrGrad.addColorStop(0, "#0A3D2E");
    hdrGrad.addColorStop(0.55, "#0F5C46");
    hdrGrad.addColorStop(1, "#136D54");
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(0, 0, W, headerH);

    // Architectural decorative rings
    ctx.save();
    ctx.strokeStyle = "rgba(227, 179, 92, 0.16)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(130, 120, 190, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 253, 249, 0.08)";
    ctx.beginPath();
    ctx.arc(130, 120, 130, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Brand Mark & Name (Top-left LTR)
    drawZMark(ctx, padX, 54, 60, true);
    ctx.save();
    ctx.direction = "ltr";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFFDF9";
    ctx.font = `800 28px Vazirmatn, sans-serif`;
    ctx.fillText("Zia Dining", padX + 76, 78);
    ctx.fillStyle = "rgba(255, 253, 249, 0.72)";
    ctx.font = `500 15px Vazirmatn, sans-serif`;
    ctx.fillText("UT DINING COMPANION", padX + 76, 104);
    ctx.restore();

    // Title & Stats (RTL Right)
    ctx.save();
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 19px Vazirmatn, sans-serif`;
    ctx.fillText("برنامه غذایی هفتگی دانشگاه تهران", W - padX, 74);

    ctx.fillStyle = "#FFFDF9";
    ctx.font = `800 48px Vazirmatn, sans-serif`;
    ctx.fillText(weekRangeText ? `هفته ${weekRangeText}` : "برنامه غذایی هفته", W - padX, 134);

    const totalMeals = activeDays.reduce((s, d) => s + d.meals.length, 0);
    const uniqueSelfs = new Set(
      activeDays.flatMap((d) => d.meals.map((m) => m.selfName).filter(Boolean))
    ).size;
    const statsText = `${root.ZDJalali.toPersianDigits(totalMeals)} وعده غذایی  •  ${root.ZDJalali.toPersianDigits(uniqueSelfs || 1)} سلف و رستوران`;
    ctx.fillStyle = "rgba(255, 253, 249, 0.88)";
    ctx.font = `500 20px Vazirmatn, sans-serif`;
    ctx.fillText(statsText, W - padX, 198);
    ctx.restore();

    // Gold accent hairline under header
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(0, headerH - 4, W, 4);

    const drawColumn = (colItems, startX) => {
      let cy = headerH + 34;
      for (const dl of colItems) {
        const { day, mealLayouts, boxH } = dl;

        // Fast crisp card elevation (no slow CPU shadowBlur on mobile)
        roundRect(ctx, startX, cy + 4, colW, boxH, 22);
        ctx.fillStyle = "rgba(15, 45, 34, 0.05)";
        ctx.fill();

        roundRect(ctx, startX, cy, colW, boxH, 22);
        ctx.fillStyle = "#FFFDF9";
        ctx.fill();

        // Crisp border
        roundRect(ctx, startX, cy, colW, boxH, 22);
        ctx.strokeStyle = "#E4DFD3";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Day Header Strip
        ctx.save();
        roundRect(ctx, startX + 14, cy + 14, colW - 28, 52, 14);
        ctx.fillStyle = day.isToday ? "#0F5C46" : "#EFECE4";
        ctx.fill();

        ctx.direction = "rtl";
        ctx.textAlign = "right";
        ctx.fillStyle = day.isToday ? "#FFFDF9" : PALETTE.ink;
        ctx.font = `800 22px Vazirmatn, sans-serif`;
        ctx.fillText(day.weekday, startX + colW - 30, cy + 48);

        ctx.textAlign = "left";
        ctx.fillStyle = day.isToday ? "rgba(255,253,249,0.85)" : PALETTE.inkSecondary;
        ctx.font = `600 18px Vazirmatn, sans-serif`;
        ctx.fillText(day.jalaliDisplay, startX + 30, cy + 48);
        ctx.restore();

        let my = cy + 82;
        for (const ml of mealLayouts) {
          // Inner meal card
          roundRect(ctx, startX + 16, my, colW - 32, ml.height, 14);
          ctx.fillStyle = ml.meal.isConsumed ? "#F6F4EE" : "#FAF8F3";
          ctx.fill();
          ctx.strokeStyle = "#EAE5DA";
          ctx.lineWidth = 1;
          ctx.stroke();

          const style = PALETTE.meals[ml.meal.mealType] || PALETTE.meals.other;
          drawPill(ctx, ml.meal.mealLabel, startX + colW - 30, my + 12, style.bg, style.fg, 16);

          if (ml.meal.isConsumed) {
            drawPill(ctx, "خورده شده", startX + 122, my + 12, "#EAE6DC", "#68706B", 14);
          }

          ctx.save();
          ctx.direction = "rtl";
          ctx.textAlign = "right";
          ctx.fillStyle = ml.meal.isConsumed ? PALETTE.inkSecondary : PALETTE.ink;
          ctx.font = `700 21px Vazirmatn, sans-serif`;
          let ly = my + 68;
          for (const line of ml.foodLines) {
            ctx.fillText(line, startX + colW - 30, ly);
            if (ml.meal.isConsumed) {
              const lineW = ctx.measureText(line).width;
              ctx.save();
              ctx.strokeStyle = "#7C847F";
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(startX + colW - 30 - lineW, ly - 5);
              ctx.lineTo(startX + colW - 30, ly - 5);
              ctx.stroke();
              ctx.restore();
            }
            ly += 31;
          }

          if (ml.selfLines.length > 0) {
            ctx.fillStyle = "#0F5C46";
            ctx.font = `600 16px Vazirmatn, sans-serif`;
            for (const sline of ml.selfLines) {
              ctx.fillText(`• ${sline}`, startX + colW - 30, ly + 4);
              ly += 24;
            }
          }
          ctx.restore();

          my += ml.height + 14;
        }

        cy += boxH + 22;
      }
    };

    // RTL: Right column sits at W - padX - colW, Left column sits at padX
    drawColumn(rightCol, W - padX - colW);
    drawColumn(leftCol, padX);

    // Clean Editorial Footer
    ctx.save();
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.fillStyle = PALETTE.inkMuted;
    ctx.font = `600 18px Vazirmatn, sans-serif`;
    ctx.fillText("ساخته‌شده با Zia Dining  •  همراه هوشمند تغذیه دانشگاه تهران", W / 2, H - 42);
    ctx.restore();
  }

  /**
   * Template 2: Daily Program Card (1080 × 1260)
   */
  async function renderDailyPoster(canvas, { day }) {
    await ensureVazirmatnLoaded();

    const W = 1080;
    const padX = 72;
    const contentW = W - padX * 2;
    const ctx = canvas.getContext("2d");

    const mealLayouts = (day.meals || []).map((m) => {
      ctx.font = `700 28px Vazirmatn, sans-serif`;
      const foodLines = wrapLines(ctx, m.foodName, contentW - 80);
      ctx.font = `400 21px Vazirmatn, sans-serif`;
      const selfLines = m.selfName ? wrapLines(ctx, m.selfName, contentW - 80) : [];
      const h = 110 + foodLines.length * 40 + selfLines.length * 30;
      return { meal: m, foodLines, selfLines, height: h };
    });

    const mealsSumH = mealLayouts.reduce((a, b) => a + b.height + 24, 0);
    const H = Math.max(1080, 360 + (mealLayouts.length > 0 ? mealsSumH : 220) + 120);

    canvas.width = W;
    canvas.height = H;

    ctx.fillStyle = PALETTE.canvasBg;
    ctx.fillRect(0, 0, W, H);

    // Outer frame card
    roundRect(ctx, 36, 36, W - 72, H - 72, 32);
    ctx.fillStyle = PALETTE.paper;
    ctx.fill();
    ctx.strokeStyle = PALETTE.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Brand Mark & Name
    drawZMark(ctx, padX + 12, 82, 52, false);
    ctx.save();
    ctx.direction = "ltr";
    ctx.textAlign = "left";
    ctx.fillStyle = PALETTE.inkSecondary;
    ctx.font = `700 22px Vazirmatn, sans-serif`;
    ctx.fillText("Zia Dining", padX + 78, 115);
    ctx.restore();

    // Day Hero Header
    ctx.save();
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.fillStyle = PALETTE.brand;
    ctx.font = `700 22px Vazirmatn, sans-serif`;
    ctx.fillText("برنامه غذایی روزانه", W - padX - 12, 114);

    ctx.fillStyle = PALETTE.ink;
    ctx.font = `800 54px Vazirmatn, sans-serif`;
    ctx.fillText(day.weekday, W - padX - 12, 205);

    ctx.fillStyle = PALETTE.inkSecondary;
    ctx.font = `500 26px Vazirmatn, sans-serif`;
    ctx.fillText(root.ZDJalali.formatJalaliLong(day.jalaliKey), W - padX - 12, 260);
    ctx.restore();

    // Hairline Divider
    ctx.strokeStyle = PALETTE.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX + 12, 304);
    ctx.lineTo(W - padX - 12, 304);
    ctx.stroke();

    let cy = 342;
    if (mealLayouts.length === 0) {
      roundRect(ctx, padX + 12, cy, contentW - 24, 180, 22);
      ctx.fillStyle = PALETTE.paperAlt;
      ctx.fill();
      ctx.save();
      ctx.direction = "rtl";
      ctx.textAlign = "center";
      ctx.fillStyle = PALETTE.inkSecondary;
      ctx.font = `600 26px Vazirmatn, sans-serif`;
      ctx.fillText("برای این روز وعده‌ای رزرو نشده است", W / 2, cy + 96);
      ctx.restore();
    } else {
      for (const ml of mealLayouts) {
        roundRect(ctx, padX + 12, cy, contentW - 24, ml.height, 22);
        ctx.fillStyle = PALETTE.canvasBg;
        ctx.fill();
        ctx.strokeStyle = PALETTE.border;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        const style = PALETTE.meals[ml.meal.mealType] || PALETTE.meals.other;
        drawPill(ctx, ml.meal.mealLabel, W - padX - 42, cy + 28, style.bg, style.fg, 20);

        if (ml.meal.price) {
          ctx.save();
          ctx.direction = "rtl";
          ctx.textAlign = "left";
          ctx.fillStyle = PALETTE.inkSecondary;
          ctx.font = `600 20px Vazirmatn, sans-serif`;
          ctx.fillText(root.ZDJalali.formatPriceRial(ml.meal.price), padX + 42, cy + 48);
          ctx.restore();
        }

        ctx.save();
        ctx.direction = "rtl";
        ctx.textAlign = "right";
        ctx.fillStyle = PALETTE.ink;
        ctx.font = `700 28px Vazirmatn, sans-serif`;
        let ly = cy + 102;
        for (const line of ml.foodLines) {
          ctx.fillText(line, W - padX - 42, ly);
          ly += 40;
        }
        if (ml.selfLines.length > 0) {
          ctx.fillStyle = PALETTE.inkSecondary;
          ctx.font = `400 21px Vazirmatn, sans-serif`;
          for (const sline of ml.selfLines) {
            ctx.fillText(sline, W - padX - 42, ly + 4);
            ly += 30;
          }
        }
        ctx.restore();

        cy += ml.height + 24;
      }
    }

    // Footer
    ctx.save();
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.fillStyle = PALETTE.inkMuted;
    ctx.font = `500 18px Vazirmatn, sans-serif`;
    ctx.fillText("Zia Dining  •  دانشگاه تهران", W / 2, H - 72);
    ctx.restore();
  }

  /**
   * Template 3: Personal Editorial Poster (1080 × 1920 — Mobile Story / Premium Edition)
   */
  async function renderEditorialPoster(canvas, { weekDays, weekRangeText }) {
    await ensureVazirmatnLoaded();

    const W = 1080;
    const padX = 76;
    const contentW = W - padX * 2;
    const ctx = canvas.getContext("2d");

    const reservedDays = weekDays.filter((d) => d.meals.length > 0);
    const activeList = reservedDays.length > 0 ? reservedDays : weekDays.slice(0, 5);

    const blocks = activeList.map((day) => {
      const mealItems = day.meals.map((m) => {
        ctx.font = `700 24px Vazirmatn, sans-serif`;
        const foodLines = wrapLines(ctx, m.foodName, contentW - 190);
        return { meal: m, foodLines, h: Math.max(46, foodLines.length * 34 + 14) };
      });
      const mealsH = mealItems.reduce((a, b) => a + b.h + 10, 0);
      return {
        day,
        mealItems,
        blockH: mealItems.length > 0 ? 64 + mealsH + 16 : 80
      };
    });

    const totalBlocksH = blocks.reduce((a, b) => a + b.blockH + 18, 0);
    const H = Math.max(1920, 420 + totalBlocksH + 160);

    canvas.width = W;
    canvas.height = H;

    // Deep Botanical Editorial Canvas with Warm Paper Inset
    ctx.fillStyle = PALETTE.brandDark;
    ctx.fillRect(0, 0, W, H);

    // Subtle Editorial Geometry
    ctx.save();
    ctx.strokeStyle = "rgba(227, 179, 92, 0.16)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(W - 80, 140, 260, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Top Editorial Masthead (on deep green)
    drawZMark(ctx, padX, 74, 58, true);
    ctx.save();
    ctx.direction = "ltr";
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(255, 253, 249, 0.9)";
    ctx.font = `700 24px Vazirmatn, sans-serif`;
    ctx.fillText("Zia Dining", padX + 74, 110);
    ctx.restore();

    ctx.save();
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `600 21px Vazirmatn, sans-serif`;
    ctx.fillText("پوستر برنامه غذایی", W - padX, 110);

    ctx.fillStyle = "#FFFDF9";
    ctx.font = `800 54px Vazirmatn, sans-serif`;
    ctx.fillText("هفته پیش‌رو", W - padX, 198);

    ctx.fillStyle = "rgba(255, 253, 249, 0.78)";
    ctx.font = `500 24px Vazirmatn, sans-serif`;
    ctx.fillText(weekRangeText || "", W - padX, 252);
    ctx.restore();

    // Warm Ivory Editorial Sheet
    const sheetTop = 310;
    const sheetH = H - sheetTop - 110;
    roundRect(ctx, 44, sheetTop, W - 88, sheetH, 36);
    ctx.fillStyle = PALETTE.paper;
    ctx.fill();

    let cy = sheetTop + 56;
    for (const blk of blocks) {
      const { day, mealItems } = blk;

      // Day Title Row
      ctx.save();
      ctx.direction = "rtl";
      ctx.textAlign = "right";
      ctx.fillStyle = PALETTE.brand;
      ctx.font = `800 26px Vazirmatn, sans-serif`;
      ctx.fillText(day.weekday, W - padX, cy);

      ctx.textAlign = "left";
      ctx.fillStyle = PALETTE.inkMuted;
      ctx.font = `500 20px Vazirmatn, sans-serif`;
      ctx.fillText(day.shortDisplay, padX, cy);
      ctx.restore();

      cy += 24;

      if (mealItems.length === 0) {
        ctx.save();
        ctx.direction = "rtl";
        ctx.textAlign = "right";
        ctx.fillStyle = PALETTE.inkMuted;
        ctx.font = `400 20px Vazirmatn, sans-serif`;
        ctx.fillText("بدون رزرو", W - padX, cy + 22);
        ctx.restore();
        cy += 42;
      } else {
        for (const mi of mealItems) {
          const style = PALETTE.meals[mi.meal.mealType] || PALETTE.meals.other;
          drawPill(ctx, mi.meal.mealLabel, W - padX, cy + 4, style.bg, style.fg, 17);

          ctx.save();
          ctx.direction = "rtl";
          ctx.textAlign = "right";
          ctx.fillStyle = PALETTE.ink;
          ctx.font = `700 23px Vazirmatn, sans-serif`;
          let ly = cy + 25;
          for (const line of mi.foodLines) {
            ctx.fillText(line, W - padX - 118, ly);
            ly += 33;
          }
          ctx.restore();
          cy += mi.h + 10;
        }
      }

      // Editorial hairline rule
      ctx.strokeStyle = PALETTE.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, cy + 6);
      ctx.lineTo(W - padX, cy + 6);
      ctx.stroke();

      cy += 44;
    }

    // Bottom Signature on Deep Green
    ctx.save();
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255, 253, 249, 0.72)";
    ctx.font = `500 20px Vazirmatn, sans-serif`;
    ctx.fillText("Zia Dining  •  همراه تغذیه دانشگاه تهران", W / 2, H - 52);
    ctx.restore();
  }

  /**
   * Template 4: Glass Story Poster (1080 × 1920 — Frosted Glass Mobile Story)
   */
  async function renderGlassStoryPoster(canvas, { weekDays, weekRangeText }) {
    await ensureVazirmatnLoaded();

    const W = 1080;
    const padX = 64;
    const contentW = W - padX * 2;
    const ctx = canvas.getContext("2d");

    const reservedDays = weekDays.filter((d) => d.meals.length > 0);
    const activeList = reservedDays.length > 0 ? reservedDays : weekDays.slice(0, 5);

    const blocks = activeList.map((day) => {
      const mealItems = day.meals.map((m) => {
        ctx.font = `700 23px Vazirmatn, sans-serif`;
        const foodLines = wrapLines(ctx, m.foodName, contentW - 210);
        return { meal: m, foodLines, h: Math.max(46, foodLines.length * 32 + 12) };
      });
      const mealsH = mealItems.reduce((a, b) => a + b.h + 12, 0);
      return {
        day,
        mealItems,
        blockH: mealItems.length > 0 ? 74 + mealsH + 18 : 94
      };
    });

    const totalBlocksH = blocks.reduce((a, b) => a + b.blockH + 18, 0);
    const H = Math.max(1920, 340 + totalBlocksH + 120);

    canvas.width = W;
    canvas.height = H;

    // Deep Emerald Ambient Mesh Canvas
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, "#0A1813");
    bgGrad.addColorStop(0.5, "#0F2B21");
    bgGrad.addColorStop(1, "#091410");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Soft Glowing Mesh Orbs
    const drawOrb = (cx, cy, r, color) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    };
    drawOrb(900, 220, 480, "rgba(24, 139, 106, 0.36)");
    drawOrb(160, 780, 440, "rgba(227, 179, 92, 0.18)");
    drawOrb(820, H - 340, 460, "rgba(20, 150, 128, 0.28)");

    // Top Header
    drawZMark(ctx, padX, 74, 58, true);
    ctx.save();
    ctx.direction = "ltr";
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(255, 253, 249, 0.92)";
    ctx.font = `700 24px Vazirmatn, sans-serif`;
    ctx.fillText("Zia Dining", padX + 74, 110);
    ctx.restore();

    ctx.save();
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.fillStyle = "#E3B35C";
    ctx.font = `600 20px Vazirmatn, sans-serif`;
    ctx.fillText("برنامه غذایی شیشه‌ای", W - padX, 110);

    ctx.fillStyle = "#FFFDF9";
    ctx.font = `800 50px Vazirmatn, sans-serif`;
    ctx.fillText("برنامه هفته من", W - padX, 188);

    ctx.fillStyle = "rgba(242, 246, 244, 0.78)";
    ctx.font = `500 23px Vazirmatn, sans-serif`;
    ctx.fillText(weekRangeText || "", W - padX, 240);
    ctx.restore();

    // Frosted Glass Day Cards
    let cy = 300;
    for (const blk of blocks) {
      const { day, mealItems, blockH } = blk;
      roundRect(ctx, padX, cy, contentW, blockH, 26);
      ctx.fillStyle = "rgba(255, 253, 249, 0.08)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Top inner highlight
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX + 26, cy + 1.5);
      ctx.lineTo(W - padX - 26, cy + 1.5);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.direction = "rtl";
      ctx.textAlign = "right";
      ctx.fillStyle = "#7BE0BF";
      ctx.font = `800 25px Vazirmatn, sans-serif`;
      ctx.fillText(day.weekday, W - padX - 28, cy + 44);

      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(242, 246, 244, 0.65)";
      ctx.font = `500 20px Vazirmatn, sans-serif`;
      ctx.fillText(day.shortDisplay, padX + 28, cy + 44);
      ctx.restore();

      let my = cy + 72;
      for (const mi of mealItems) {
        const glassPills = {
          breakfast: { bg: "rgba(227, 179, 92, 0.22)", fg: "#F5CD7E" },
          lunch: { bg: "rgba(24, 139, 106, 0.30)", fg: "#7BE0BF" },
          dinner: { bg: "rgba(96, 152, 232, 0.24)", fg: "#9CC5FF" },
          other: { bg: "rgba(255, 255, 255, 0.12)", fg: "#E2E8E5" }
        };
        const st = glassPills[mi.meal.mealType] || glassPills.other;
        drawPill(ctx, mi.meal.mealLabel, W - padX - 28, my + 2, st.bg, st.fg, 17);

        ctx.save();
        ctx.direction = "rtl";
        ctx.textAlign = "right";
        ctx.fillStyle = "#F2F6F4";
        ctx.font = `700 23px Vazirmatn, sans-serif`;
        let ly = my + 24;
        for (const line of mi.foodLines) {
          ctx.fillText(line, W - padX - 146, ly);
          ly += 32;
        }
        ctx.restore();
        my += mi.h + 12;
      }

      cy += blockH + 18;
    }

    ctx.save();
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(242, 246, 244, 0.65)";
    ctx.font = `500 19px Vazirmatn, sans-serif`;
    ctx.fillText("Zia Dining  •  دانشگاه تهران", W / 2, H - 52);
    ctx.restore();
  }

  async function renderPoster(canvas, options) {
    const template = options.template || "weekly";
    if (template === "daily") {
      return renderDailyPoster(canvas, options);
    }
    if (template === "editorial") {
      return renderEditorialPoster(canvas, options);
    }
    if (template === "glass-story") {
      return renderGlassStoryPoster(canvas, options);
    }
    return renderWeeklyPoster(canvas, options);
  }

  function downloadCanvasPng(canvas, filename) {
    return new Promise((resolve) => {
      canvas.toBlob(async (blob) => {
        if (!blob) {
          resolve(false);
          return;
        }
        // On iOS Safari only, try native Share Sheet (Android Chrome & Desktop download directly in <30ms)
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent || "");
        try {
          if (isIOS && typeof File !== "undefined" && navigator.canShare) {
            const file = new File([blob], filename, { type: "image/png" });
            if (navigator.canShare({ files: [file] })) {
              await navigator.share({ files: [file], title: "Zia Dining" });
              resolve(true);
              return;
            }
          }
        } catch {
          // User cancelled share or share unavailable; fall back to direct download
        }

        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2500);
        resolve(true);
      }, "image/png");
    });
  }

  root.ZDPosterEngine = {
    preloadFonts: ensureVazirmatnLoaded,
    renderPoster,
    downloadCanvasPng
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
