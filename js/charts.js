/* ==========================================================================
   FinançaPro — Motor de Gráficos Interativos (SVG Responsivo Zero-Dependência)
   ========================================================================== */

(function (global) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  function getTooltipEl() {
    return document.getElementById("chartTooltip");
  }

  function showTooltip(evt, html) {
    const el = getTooltipEl();
    if (!el) return;
    el.innerHTML = html;
    el.hidden = false;
    moveTooltip(evt);
  }

  function moveTooltip(evt) {
    const el = getTooltipEl();
    if (!el || el.hidden) return;
    const pad = 14;
    const rect = el.getBoundingClientRect();
    let x = evt.clientX + pad;
    let y = evt.clientY - rect.height / 2;
    if (x + rect.width > window.innerWidth - 10) {
      x = evt.clientX - rect.width - pad;
    }
    if (y < 10) y = 10;
    if (y + rect.height > window.innerHeight - 10) {
      y = window.innerHeight - rect.height - 10;
    }
    el.style.left = x + "px";
    el.style.top = y + "px";
  }

  function hideTooltip() {
    const el = getTooltipEl();
    if (el) el.hidden = true;
  }

  function createSvgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        el.setAttribute(k, String(attrs[k]));
      });
    }
    return el;
  }

  function cssVar(name, fallback) {
    const val = getComputedStyle(document.documentElement).getPropertyValue(name);
    return (val && val.trim()) || fallback;
  }

  function niceMax(value) {
    if (!value || value <= 0) return 1000;
    const exp = Math.floor(Math.log10(value));
    const base = Math.pow(10, exp);
    const frac = value / base;
    let nice = 10;
    if (frac <= 1.2) nice = 1.2;
    else if (frac <= 1.5) nice = 1.5;
    else if (frac <= 2) nice = 2;
    else if (frac <= 2.5) nice = 2.5;
    else if (frac <= 3) nice = 3;
    else if (frac <= 4) nice = 4;
    else if (frac <= 5) nice = 5;
    else if (frac <= 6) nice = 6;
    else if (frac <= 8) nice = 8;
    return nice * base;
  }

  function renderEmptyChart(container, message) {
    container.innerHTML =
      '<div class="empty-state" style="padding:40px 12px;">' +
      '<div class="empty-state-icon">📊</div>' +
      '<strong>Sem dados suficientes</strong>' +
      '<p>' + FinanceData.escapeHtml(message || "Adicione lançamentos para visualizar este gráfico.") + '</p>' +
      '</div>';
  }

  /* ========================================================================
     1. FLUXO DE CAIXA MENSAL (Barras Agrupadas + Linha de Saldo Líquido)
     ======================================================================== */
  function renderCashflowChart(container, series, currency) {
    if (!container) return;
    if (!series || series.length === 0) {
      renderEmptyChart(container, "Registre receitas e despesas para acompanhar seu fluxo de caixa.");
      return;
    }

    const width = 660;
    const height = 258;
    const pad = { top: 20, right: 18, bottom: 34, left: 66 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    let maxVal = 0;
    series.forEach(function (d) {
      maxVal = Math.max(maxVal, d.income, d.expense, Math.max(0, d.net));
    });
    const yMax = niceMax(maxVal * 1.12);
    const gridColor = cssVar("--chart-grid", "#e2e8f0");
    const axisColor = cssVar("--chart-axis", "#64748b");
    const incomeColor = "#10b981";
    const expenseColor = "#f43f5e";
    const netColor = "#0ea5e9";

    const svg = createSvgEl("svg", {
      viewBox: "0 0 " + width + " " + height,
      class: "chart-svg",
      role: "img",
      "aria-label": "Gráfico de fluxo de caixa mensal"
    });

    const yOf = function (v) {
      const clamped = Math.max(0, v);
      return pad.top + plotH - (clamped / yMax) * plotH;
    };

    // Gridlines & Y labels
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const val = (yMax / ticks) * i;
      const y = yOf(val);
      svg.appendChild(createSvgEl("line", {
        x1: pad.left,
        x2: width - pad.right,
        y1: y,
        y2: y,
        stroke: gridColor,
        "stroke-dasharray": i === 0 ? "none" : "4 4",
        "stroke-width": 1
      }));
      const txt = createSvgEl("text", {
        x: pad.left - 10,
        y: y + 4,
        "text-anchor": "end",
        fill: axisColor,
        "font-size": "11",
        "font-variant-numeric": "tabular-nums"
      });
      txt.textContent = FinanceData.formatCompactCurrency(val, currency);
      svg.appendChild(txt);
    }

    const stepW = plotW / series.length;
    const barW = Math.min(22, Math.max(8, stepW * 0.28));
    const gap = Math.min(6, barW * 0.25);

    const netPoints = [];

    series.forEach(function (d, idx) {
      const cx = pad.left + stepW * idx + stepW / 2;

      // Hover band background
      const hoverBand = createSvgEl("rect", {
        x: pad.left + stepW * idx + 2,
        y: pad.top,
        width: Math.max(4, stepW - 4),
        height: plotH,
        rx: 6,
        fill: "transparent",
        style: "cursor:pointer; transition: fill 0.15s ease;"
      });
      svg.appendChild(hoverBand);

      // Income Bar
      const incY = yOf(d.income);
      const incH = Math.max(2, pad.top + plotH - incY);
      const incRect = createSvgEl("rect", {
        x: cx - barW - gap / 2,
        y: d.income > 0 ? incY : pad.top + plotH - 1,
        width: barW,
        height: d.income > 0 ? incH : 1,
        rx: 4,
        fill: incomeColor,
        opacity: "0.92"
      });
      svg.appendChild(incRect);

      // Expense Bar
      const expY = yOf(d.expense);
      const expH = Math.max(2, pad.top + plotH - expY);
      const expRect = createSvgEl("rect", {
        x: cx + gap / 2,
        y: d.expense > 0 ? expY : pad.top + plotH - 1,
        width: barW,
        height: d.expense > 0 ? expH : 1,
        rx: 4,
        fill: expenseColor,
        opacity: "0.9"
      });
      svg.appendChild(expRect);

      // Net line point (clamped >= 0 for visual overlay)
      netPoints.push({ x: cx, y: yOf(Math.max(0, d.net)), data: d });

      // X-axis label
      const xLbl = createSvgEl("text", {
        x: cx,
        y: height - 10,
        "text-anchor": "middle",
        fill: axisColor,
        "font-size": series.length > 8 ? "10" : "11",
        "font-weight": idx === series.length - 1 ? "700" : "500"
      });
      xLbl.textContent = d.label;
      svg.appendChild(xLbl);

      // Interactive tooltip bindings
      const tipHtml =
        '<div class="chart-tooltip-title">' + FinanceData.escapeHtml(d.fullLabel) + '</div>' +
        '<div class="chart-tooltip-row"><span class="chart-tooltip-label"><i class="legend-dot" style="background:' + incomeColor + '"></i>Receitas</span><strong>' + FinanceData.formatCurrency(d.income, currency) + '</strong></div>' +
        '<div class="chart-tooltip-row"><span class="chart-tooltip-label"><i class="legend-dot" style="background:' + expenseColor + '"></i>Despesas</span><strong>' + FinanceData.formatCurrency(d.expense, currency) + '</strong></div>' +
        '<div class="chart-tooltip-row" style="margin-top:4px;padding-top:4px;border-top:1px solid rgba(255,255,255,0.12);"><span class="chart-tooltip-label"><i class="legend-dot" style="background:' + netColor + '"></i>Saldo do Mês</span><strong style="color:' + (d.net >= 0 ? "#34d399" : "#f87171") + '">' + FinanceData.formatCurrency(d.net, currency) + '</strong></div>';

      hoverBand.addEventListener("mouseenter", function (e) {
        hoverBand.setAttribute("fill", "rgba(148, 163, 184, 0.12)");
        showTooltip(e, tipHtml);
      });
      hoverBand.addEventListener("mousemove", moveTooltip);
      hoverBand.addEventListener("mouseleave", function () {
        hoverBand.setAttribute("fill", "transparent");
        hideTooltip();
      });
    });

    // Net Cashflow Line Overlay
    if (netPoints.length > 1) {
      const pathD = netPoints.map(function (pt, idx) {
        return (idx === 0 ? "M " : "L ") + pt.x.toFixed(1) + " " + pt.y.toFixed(1);
      }).join(" ");
      svg.appendChild(createSvgEl("path", {
        d: pathD,
        fill: "none",
        stroke: netColor,
        "stroke-width": 2.4,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "pointer-events": "none"
      }));
      netPoints.forEach(function (pt) {
        svg.appendChild(createSvgEl("circle", {
          cx: pt.x,
          cy: pt.y,
          r: 3.6,
          fill: cssVar("--chart-surface", "#ffffff"),
          stroke: netColor,
          "stroke-width": 2.2,
          "pointer-events": "none"
        }));
      });
    }

    container.innerHTML = "";
    container.appendChild(svg);

    const legend = document.createElement("div");
    legend.className = "chart-legend-row";
    legend.innerHTML =
      '<span class="chart-legend-item"><i class="legend-dot" style="background:' + incomeColor + '"></i>Receitas</span>' +
      '<span class="chart-legend-item"><i class="legend-dot" style="background:' + expenseColor + '"></i>Despesas</span>' +
      '<span class="chart-legend-item"><i class="legend-dot" style="background:' + netColor + ';border-radius:50%"></i>Saldo Líquido</span>';
    container.appendChild(legend);
  }

  /* ========================================================================
     2. DESPESAS POR CATEGORIA (Gráfico Donut Interativo + Legenda)
     ======================================================================== */
  function renderDonutChart(container, legendContainer, items, currency, onSelectCategory) {
    if (!container) return;
    if (!items || items.length === 0) {
      renderEmptyChart(container, "Nenhuma despesa registrada neste mês.");
      if (legendContainer) legendContainer.innerHTML = "";
      return;
    }

    const total = items.reduce(function (acc, it) { return acc + it.value; }, 0);
    const size = 216;
    const cx = size / 2;
    const cy = size / 2;
    const radius = 78;
    const strokeW = 26;
    const circumference = 2 * Math.PI * radius;

    const svg = createSvgEl("svg", {
      viewBox: "0 0 " + size + " " + size,
      style: "width:216px;height:216px;overflow:visible;",
      role: "img",
      "aria-label": "Gráfico de despesas por categoria"
    });

    // Background track
    svg.appendChild(createSvgEl("circle", {
      cx: cx,
      cy: cy,
      r: radius,
      fill: "none",
      stroke: cssVar("--chart-grid", "#e2e8f0"),
      "stroke-width": strokeW
    }));

    // Center texts
    const centerTop = createSvgEl("text", {
      x: cx,
      y: cy - 8,
      "text-anchor": "middle",
      fill: cssVar("--chart-axis", "#64748b"),
      "font-size": "11",
      "font-weight": "600"
    });
    centerTop.textContent = "Total Despesas";

    const centerVal = createSvgEl("text", {
      x: cx,
      y: cy + 14,
      "text-anchor": "middle",
      fill: cssVar("--text-primary", "#0f172a"),
      "font-size": "16",
      "font-weight": "800",
      "font-variant-numeric": "tabular-nums"
    });
    centerVal.textContent = FinanceData.formatCompactCurrency(total, currency);

    const centerSub = createSvgEl("text", {
      x: cx,
      y: cy + 31,
      "text-anchor": "middle",
      fill: cssVar("--chart-axis", "#64748b"),
      "font-size": "10.5"
    });
    centerSub.textContent = items.length + (items.length === 1 ? " categoria" : " categorias");

    const resetCenter = function () {
      centerTop.textContent = "Total Despesas";
      centerVal.textContent = FinanceData.formatCompactCurrency(total, currency);
      centerSub.textContent = items.length + (items.length === 1 ? " categoria" : " categorias");
    };

    let offset = 0;
    const circles = [];

    items.forEach(function (it) {
      const pct = total > 0 ? it.value / total : 0;
      const segLen = Math.max(0, pct * circumference - (items.length > 1 ? 2.5 : 0));

      const seg = createSvgEl("circle", {
        cx: cx,
        cy: cy,
        r: radius,
        fill: "none",
        stroke: it.color,
        "stroke-width": strokeW,
        "stroke-dasharray": segLen.toFixed(2) + " " + circumference.toFixed(2),
        "stroke-dashoffset": (-offset).toFixed(2),
        transform: "rotate(-90 " + cx + " " + cy + ")",
        style: "cursor:pointer; transition: stroke-width 0.18s ease, opacity 0.18s ease;"
      });

      const pctLabel = (pct * 100).toFixed(1).replace(".", ",") + "%";
      const tipHtml =
        '<div class="chart-tooltip-title">' + FinanceData.escapeHtml(it.icon + " " + it.name) + '</div>' +
        '<div class="chart-tooltip-row"><span class="chart-tooltip-label">Total</span><strong>' + FinanceData.formatCurrency(it.value, currency) + '</strong></div>' +
        '<div class="chart-tooltip-row"><span class="chart-tooltip-label">Participação</span><strong>' + pctLabel + '</strong></div>';

      const highlight = function (e) {
        circles.forEach(function (c) { c.setAttribute("opacity", c === seg ? "1" : "0.35"); });
        seg.setAttribute("stroke-width", String(strokeW + 5));
        centerTop.textContent = it.name.length > 15 ? it.name.slice(0, 14) + "…" : it.name;
        centerVal.textContent = FinanceData.formatCompactCurrency(it.value, currency);
        centerSub.textContent = pctLabel;
        if (e) showTooltip(e, tipHtml);
      };

      const unhighlight = function () {
        circles.forEach(function (c) { c.setAttribute("opacity", "1"); });
        seg.setAttribute("stroke-width", String(strokeW));
        resetCenter();
        hideTooltip();
      };

      seg.addEventListener("mouseenter", highlight);
      seg.addEventListener("mousemove", moveTooltip);
      seg.addEventListener("mouseleave", unhighlight);
      seg.addEventListener("click", function () {
        hideTooltip();
        if (onSelectCategory) onSelectCategory(it.categoryId);
      });

      circles.push(seg);
      svg.appendChild(seg);
      offset += pct * circumference;
    });

    svg.appendChild(centerTop);
    svg.appendChild(centerVal);
    svg.appendChild(centerSub);

    container.innerHTML = "";
    container.appendChild(svg);

    if (legendContainer) {
      legendContainer.innerHTML = "";
      items.forEach(function (it, idx) {
        const pct = total > 0 ? (it.value / total) * 100 : 0;
        const row = document.createElement("div");
        row.className = "donut-legend-item";
        row.innerHTML =
          '<div class="donut-legend-left">' +
          '<span class="legend-dot" style="background:' + it.color + ';width:10px;height:10px;border-radius:50%;flex-shrink:0;"></span>' +
          '<span class="donut-legend-name">' + FinanceData.escapeHtml(it.icon + " " + it.name) + '</span>' +
          '</div>' +
          '<div class="donut-legend-right">' +
          '<strong class="sensitive">' + FinanceData.formatCurrency(it.value, currency) + '</strong>' +
          '<span class="donut-legend-pct">' + pct.toFixed(0) + '%</span>' +
          '</div>';

        row.addEventListener("mouseenter", function () {
          circles.forEach(function (c, i) {
            c.setAttribute("opacity", i === idx ? "1" : "0.35");
            c.setAttribute("stroke-width", i === idx ? String(strokeW + 5) : String(strokeW));
          });
          centerTop.textContent = it.name.length > 15 ? it.name.slice(0, 14) + "…" : it.name;
          centerVal.textContent = FinanceData.formatCompactCurrency(it.value, currency);
          centerSub.textContent = pct.toFixed(1).replace(".", ",") + "%";
        });
        row.addEventListener("mouseleave", function () {
          circles.forEach(function (c) {
            c.setAttribute("opacity", "1");
            c.setAttribute("stroke-width", String(strokeW));
          });
          resetCenter();
        });
        row.addEventListener("click", function () {
          if (onSelectCategory) onSelectCategory(it.categoryId);
        });
        legendContainer.appendChild(row);
      });
    }
  }

  /* ========================================================================
     3. EVOLUÇÃO PATRIMONIAL (Gráfico de Área com Gradiente)
     ======================================================================== */
  function renderWealthAreaChart(container, series, currency) {
    if (!container) return;
    if (!series || series.length < 2) {
      renderEmptyChart(container, "Histórico insuficiente para traçar evolução patrimonial.");
      return;
    }

    const width = 560;
    const height = 240;
    const pad = { top: 20, right: 20, bottom: 32, left: 68 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const vals = series.map(function (s) { return s.value; });
    const rawMin = Math.min.apply(null, vals);
    const rawMax = Math.max.apply(null, vals);
    const span = Math.max(rawMax - rawMin, Math.abs(rawMax) * 0.15, 500);
    const yMin = rawMin >= 0 ? Math.max(0, rawMin - span * 0.25) : rawMin - span * 0.2;
    const yMax = rawMax + span * 0.2;

    const gradId = "wealthGrad-" + Math.random().toString(36).slice(2, 7);
    const lineColor = "#0f766e";
    const gridColor = cssVar("--chart-grid", "#e2e8f0");
    const axisColor = cssVar("--chart-axis", "#64748b");

    const svg = createSvgEl("svg", {
      viewBox: "0 0 " + width + " " + height,
      class: "chart-svg",
      role: "img",
      "aria-label": "Gráfico de evolução patrimonial"
    });

    const defs = createSvgEl("defs");
    const grad = createSvgEl("linearGradient", { id: gradId, x1: "0", y1: "0", x2: "0", y2: "1" });
    grad.appendChild(createSvgEl("stop", { offset: "0%", "stop-color": "#14b8a6", "stop-opacity": "0.34" }));
    grad.appendChild(createSvgEl("stop", { offset: "100%", "stop-color": "#14b8a6", "stop-opacity": "0.02" }));
    defs.appendChild(grad);
    svg.appendChild(defs);

    const xOf = function (i) {
      return pad.left + (i / (series.length - 1)) * plotW;
    };
    const yOf = function (v) {
      return pad.top + plotH - ((v - yMin) / Math.max(1, yMax - yMin)) * plotH;
    };

    for (let i = 0; i <= 4; i++) {
      const val = yMin + ((yMax - yMin) / 4) * i;
      const y = yOf(val);
      svg.appendChild(createSvgEl("line", {
        x1: pad.left,
        x2: width - pad.right,
        y1: y,
        y2: y,
        stroke: gridColor,
        "stroke-dasharray": i === 0 ? "none" : "4 4",
        "stroke-width": 1
      }));
      const t = createSvgEl("text", {
        x: pad.left - 10,
        y: y + 4,
        "text-anchor": "end",
        fill: axisColor,
        "font-size": "11"
      });
      t.textContent = FinanceData.formatCompactCurrency(val, currency);
      svg.appendChild(t);
    }

    const pts = series.map(function (s, i) {
      return { x: xOf(i), y: yOf(s.value), item: s, idx: i };
    });

    // Smooth cubic path
    let lineD = "M " + pts[0].x.toFixed(1) + " " + pts[0].y.toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const midX = (p0.x + p1.x) / 2;
      lineD += " C " + midX.toFixed(1) + " " + p0.y.toFixed(1) + ", " + midX.toFixed(1) + " " + p1.y.toFixed(1) + ", " + p1.x.toFixed(1) + " " + p1.y.toFixed(1);
    }
    const areaD = lineD + " L " + pts[pts.length - 1].x.toFixed(1) + " " + (pad.top + plotH) + " L " + pts[0].x.toFixed(1) + " " + (pad.top + plotH) + " Z";

    svg.appendChild(createSvgEl("path", { d: areaD, fill: "url(#" + gradId + ")" }));
    svg.appendChild(createSvgEl("path", {
      d: lineD,
      fill: "none",
      stroke: lineColor,
      "stroke-width": 2.8,
      "stroke-linecap": "round"
    }));

    pts.forEach(function (pt, idx) {
      const lbl = createSvgEl("text", {
        x: pt.x,
        y: height - 9,
        "text-anchor": "middle",
        fill: axisColor,
        "font-size": "11"
      });
      lbl.textContent = pt.item.label;
      svg.appendChild(lbl);

      const dot = createSvgEl("circle", {
        cx: pt.x,
        cy: pt.y,
        r: 4.5,
        fill: cssVar("--chart-surface", "#ffffff"),
        stroke: lineColor,
        "stroke-width": 2.5,
        style: "cursor:pointer; transition: r 0.15s ease;"
      });

      const prev = idx > 0 ? pts[idx - 1].item.value : pt.item.value;
      const diff = pt.item.value - prev;
      const diffSign = diff >= 0 ? "+" : "";

      const tipHtml =
        '<div class="chart-tooltip-title">' + FinanceData.escapeHtml(pt.item.fullLabel) + '</div>' +
        '<div class="chart-tooltip-row"><span class="chart-tooltip-label">Patrimônio</span><strong>' + FinanceData.formatCurrency(pt.item.value, currency) + '</strong></div>' +
        (idx > 0
          ? '<div class="chart-tooltip-row"><span class="chart-tooltip-label">Variação</span><strong style="color:' + (diff >= 0 ? "#34d399" : "#f87171") + '">' + diffSign + FinanceData.formatCurrency(diff, currency) + '</strong></div>'
          : "");

      const hit = createSvgEl("circle", {
        cx: pt.x,
        cy: pt.y,
        r: 14,
        fill: "transparent",
        style: "cursor:pointer;"
      });
      hit.addEventListener("mouseenter", function (e) {
        dot.setAttribute("r", "6.5");
        showTooltip(e, tipHtml);
      });
      hit.addEventListener("mousemove", moveTooltip);
      hit.addEventListener("mouseleave", function () {
        dot.setAttribute("r", "4.5");
        hideTooltip();
      });

      svg.appendChild(dot);
      svg.appendChild(hit);
    });

    container.innerHTML = "";
    container.appendChild(svg);
  }

  /* ========================================================================
     4. ORÇADO VS REALIZADO (Barras Horizontais Comparativas)
     ======================================================================== */
  function renderBudgetCompareChart(container, items, currency) {
    if (!container) return;
    if (!items || items.length === 0) {
      renderEmptyChart(container, "Crie orçamentos por categoria para comparar planejado vs. realizado.");
      return;
    }

    const top = items.slice(0, 7);
    const width = 440;
    const rowH = 44;
    const height = Math.max(200, top.length * rowH + 26);
    const pad = { top: 8, right: 16, bottom: 18, left: 112 };
    const plotW = width - pad.left - pad.right;

    let maxVal = 0;
    top.forEach(function (it) { maxVal = Math.max(maxVal, it.limit, it.spent); });
    maxVal = niceMax(maxVal * 1.08);

    const svg = createSvgEl("svg", {
      viewBox: "0 0 " + width + " " + height,
      class: "chart-svg"
    });

    const textColor = cssVar("--text-primary", "#0f172a");
    const mutedColor = cssVar("--chart-axis", "#64748b");
    const trackColor = cssVar("--chart-grid", "#e2e8f0");

    top.forEach(function (it, idx) {
      const y = pad.top + idx * rowH;
      const pct = it.limit > 0 ? (it.spent / it.limit) * 100 : 0;
      const barColor = pct >= 100 ? "#ef4444" : pct >= 80 ? "#f59e0b" : "#10b981";

      const label = createSvgEl("text", {
        x: pad.left - 10,
        y: y + 19,
        "text-anchor": "end",
        fill: textColor,
        "font-size": "11.5",
        "font-weight": "600"
      });
      label.textContent = it.name.length > 13 ? it.name.slice(0, 12) + "…" : it.name;
      svg.appendChild(label);

      // Budget limit bar (background reference)
      const limitW = Math.max(4, (it.limit / maxVal) * plotW);
      svg.appendChild(createSvgEl("rect", {
        x: pad.left,
        y: y + 7,
        width: limitW,
        height: 16,
        rx: 5,
        fill: trackColor
      }));

      // Spent bar
      const spentW = Math.max(it.spent > 0 ? 4 : 0, Math.min(plotW, (it.spent / maxVal) * plotW));
      const spentBar = createSvgEl("rect", {
        x: pad.left,
        y: y + 10,
        width: spentW,
        height: 10,
        rx: 4,
        fill: barColor,
        style: "cursor:pointer;"
      });
      svg.appendChild(spentBar);

      // Text hint below
      const sub = createSvgEl("text", {
        x: pad.left,
        y: y + 35,
        fill: mutedColor,
        "font-size": "10"
      });
      sub.textContent = FinanceData.formatCompactCurrency(it.spent, currency) + " / " + FinanceData.formatCompactCurrency(it.limit, currency) + " (" + Math.round(pct) + "%)";
      svg.appendChild(sub);

      const hit = createSvgEl("rect", {
        x: pad.left,
        y: y + 2,
        width: plotW,
        height: 36,
        fill: "transparent",
        style: "cursor:pointer;"
      });
      const tipHtml =
        '<div class="chart-tooltip-title">' + FinanceData.escapeHtml(it.icon + " " + it.name) + '</div>' +
        '<div class="chart-tooltip-row"><span class="chart-tooltip-label">Orçado</span><strong>' + FinanceData.formatCurrency(it.limit, currency) + '</strong></div>' +
        '<div class="chart-tooltip-row"><span class="chart-tooltip-label">Realizado</span><strong>' + FinanceData.formatCurrency(it.spent, currency) + '</strong></div>' +
        '<div class="chart-tooltip-row"><span class="chart-tooltip-label">Uso</span><strong>' + pct.toFixed(1).replace(".", ",") + '%</strong></div>';
      hit.addEventListener("mouseenter", function (e) { showTooltip(e, tipHtml); });
      hit.addEventListener("mousemove", moveTooltip);
      hit.addEventListener("mouseleave", hideTooltip);
      svg.appendChild(hit);
    });

    container.innerHTML = "";
    container.appendChild(svg);
  }

  /* ========================================================================
     5. GAUGE DE SAÚDE FINANCEIRA (Semicírculo 0-100)
     ======================================================================== */
  function renderHealthGauge(container, health) {
    if (!container) return;
    const width = 260;
    const height = 165;
    const cx = 130;
    const cy = 132;
    const r = 92;
    const strokeW = 20;
    const arcLen = Math.PI * r;
    const pct = Math.max(0, Math.min(100, health.score)) / 100;

    const colorMap = {
      success: "#10b981",
      primary: "#0f766e",
      warning: "#f59e0b",
      danger: "#ef4444"
    };
    const activeColor = colorMap[health.tone] || "#0f766e";

    const svg = createSvgEl("svg", {
      viewBox: "0 0 " + width + " " + height,
      style: "width:260px;height:165px;",
      role: "img",
      "aria-label": "Score de saúde financeira: " + health.score + " de 100"
    });

    const arcPath = "M " + (cx - r) + " " + cy + " A " + r + " " + r + " 0 0 1 " + (cx + r) + " " + cy;

    svg.appendChild(createSvgEl("path", {
      d: arcPath,
      fill: "none",
      stroke: cssVar("--chart-grid", "#e2e8f0"),
      "stroke-width": strokeW,
      "stroke-linecap": "round"
    }));

    svg.appendChild(createSvgEl("path", {
      d: arcPath,
      fill: "none",
      stroke: activeColor,
      "stroke-width": strokeW,
      "stroke-linecap": "round",
      "stroke-dasharray": (arcLen * pct).toFixed(2) + " " + arcLen.toFixed(2)
    }));

    const scoreTxt = createSvgEl("text", {
      x: cx,
      y: cy - 18,
      "text-anchor": "middle",
      fill: cssVar("--text-primary", "#0f172a"),
      "font-size": "38",
      "font-weight": "800",
      "font-variant-numeric": "tabular-nums"
    });
    scoreTxt.textContent = String(health.score);
    svg.appendChild(scoreTxt);

    const lblTxt = createSvgEl("text", {
      x: cx,
      y: cy + 6,
      "text-anchor": "middle",
      fill: activeColor,
      "font-size": "13",
      "font-weight": "700"
    });
    lblTxt.textContent = health.label;
    svg.appendChild(lblTxt);

    const scaleLeft = createSvgEl("text", { x: cx - r, y: cy + 24, "text-anchor": "middle", fill: cssVar("--chart-axis", "#64748b"), "font-size": "10.5" });
    scaleLeft.textContent = "0";
    const scaleRight = createSvgEl("text", { x: cx + r, y: cy + 24, "text-anchor": "middle", fill: cssVar("--chart-axis", "#64748b"), "font-size": "10.5" });
    scaleRight.textContent = "100";
    svg.appendChild(scaleLeft);
    svg.appendChild(scaleRight);

    container.innerHTML = "";
    container.appendChild(svg);
  }

  /* ========================================================================
     6. TAXA DE ECONOMIA MENSAL (%) VS META
     ======================================================================== */
  function renderSavingsRateChart(container, series, targetRate) {
    if (!container) return;
    if (!series || series.length === 0) {
      renderEmptyChart(container, "Sem histórico para calcular a taxa de economia.");
      return;
    }

    const width = 560;
    const height = 240;
    const pad = { top: 22, right: 20, bottom: 32, left: 48 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const rates = series.map(function (s) { return s.rate; });
    const minRate = Math.min(0, Math.min.apply(null, rates) - 5);
    const maxRate = Math.max(targetRate + 10, Math.max.apply(null, rates) + 8, 30);

    const yOf = function (v) {
      return pad.top + plotH - ((v - minRate) / Math.max(1, maxRate - minRate)) * plotH;
    };

    const svg = createSvgEl("svg", { viewBox: "0 0 " + width + " " + height, class: "chart-svg" });
    const gridColor = cssVar("--chart-grid", "#e2e8f0");
    const axisColor = cssVar("--chart-axis", "#64748b");

    // Zero baseline & ticks
    [minRate, 0, Math.round(maxRate / 2), Math.round(maxRate)].forEach(function (val) {
      const y = yOf(val);
      svg.appendChild(createSvgEl("line", {
        x1: pad.left,
        x2: width - pad.right,
        y1: y,
        y2: y,
        stroke: val === 0 ? axisColor : gridColor,
        "stroke-opacity": val === 0 ? "0.45" : "1",
        "stroke-dasharray": val === 0 ? "none" : "4 4"
      }));
      const t = createSvgEl("text", {
        x: pad.left - 8,
        y: y + 4,
        "text-anchor": "end",
        fill: axisColor,
        "font-size": "10.5"
      });
      t.textContent = Math.round(val) + "%";
      svg.appendChild(t);
    });

    // Target line
    const targetY = yOf(targetRate);
    svg.appendChild(createSvgEl("line", {
      x1: pad.left,
      x2: width - pad.right,
      y1: targetY,
      y2: targetY,
      stroke: "#0f766e",
      "stroke-width": 1.8,
      "stroke-dasharray": "6 4"
    }));
    const targetLbl = createSvgEl("text", {
      x: width - pad.right,
      y: targetY - 6,
      "text-anchor": "end",
      fill: "#0f766e",
      "font-size": "10.5",
      "font-weight": "700"
    });
    targetLbl.textContent = "Meta: " + targetRate + "%";
    svg.appendChild(targetLbl);

    const zeroY = yOf(0);
    const stepW = plotW / series.length;
    const barW = Math.min(34, Math.max(12, stepW * 0.48));

    series.forEach(function (s, idx) {
      const cx = pad.left + stepW * idx + stepW / 2;
      const valY = yOf(s.rate);
      const topY = Math.min(valY, zeroY);
      const barH = Math.max(2, Math.abs(valY - zeroY));
      const color = s.rate < 0 ? "#ef4444" : s.rate >= targetRate ? "#10b981" : "#f59e0b";

      const bar = createSvgEl("rect", {
        x: cx - barW / 2,
        y: topY,
        width: barW,
        height: barH,
        rx: 5,
        fill: color,
        opacity: "0.9",
        style: "cursor:pointer;"
      });
      svg.appendChild(bar);

      const lbl = createSvgEl("text", {
        x: cx,
        y: height - 9,
        "text-anchor": "middle",
        fill: axisColor,
        "font-size": "10.5"
      });
      lbl.textContent = s.label;
      svg.appendChild(lbl);

      const tipHtml =
        '<div class="chart-tooltip-title">' + FinanceData.escapeHtml(s.fullLabel) + '</div>' +
        '<div class="chart-tooltip-row"><span class="chart-tooltip-label">Taxa de Economia</span><strong>' + s.rate.toFixed(1).replace(".", ",") + '%</strong></div>' +
        '<div class="chart-tooltip-row"><span class="chart-tooltip-label">Sua Meta</span><strong>' + targetRate + '%</strong></div>';
      bar.addEventListener("mouseenter", function (e) {
        bar.setAttribute("opacity", "1");
        showTooltip(e, tipHtml);
      });
      bar.addEventListener("mousemove", moveTooltip);
      bar.addEventListener("mouseleave", function () {
        bar.setAttribute("opacity", "0.9");
        hideTooltip();
      });
    });

    container.innerHTML = "";
    container.appendChild(svg);
  }

  /* ========================================================================
     7. GASTOS POR DIA DA SEMANA
     ======================================================================== */
  function renderWeekdayChart(container, items, currency) {
    if (!container) return;
    const total = items.reduce(function (a, b) { return a + b.total; }, 0);
    if (total <= 0) {
      renderEmptyChart(container, "Sem despesas no período para analisar por dia da semana.");
      return;
    }

    const width = 560;
    const height = 240;
    const pad = { top: 20, right: 16, bottom: 32, left: 66 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxItemVal = Math.max.apply(null, items.map(function (i) { return i.total; }));
    const yMax = niceMax(maxItemVal * 1.15);
    const gridColor = cssVar("--chart-grid", "#e2e8f0");
    const axisColor = cssVar("--chart-axis", "#64748b");

    const svg = createSvgEl("svg", { viewBox: "0 0 " + width + " " + height, class: "chart-svg" });
    const yOf = function (v) { return pad.top + plotH - (v / yMax) * plotH; };

    for (let i = 0; i <= 4; i++) {
      const val = (yMax / 4) * i;
      const y = yOf(val);
      svg.appendChild(createSvgEl("line", {
        x1: pad.left,
        x2: width - pad.right,
        y1: y,
        y2: y,
        stroke: gridColor,
        "stroke-dasharray": i === 0 ? "none" : "4 4"
      }));
      const t = createSvgEl("text", { x: pad.left - 10, y: y + 4, "text-anchor": "end", fill: axisColor, "font-size": "11" });
      t.textContent = FinanceData.formatCompactCurrency(val, currency);
      svg.appendChild(t);
    }

    const stepW = plotW / items.length;
    const barW = Math.min(40, stepW * 0.52);

    items.forEach(function (it, idx) {
      const cx = pad.left + stepW * idx + stepW / 2;
      const y = yOf(it.total);
      const h = Math.max(it.total > 0 ? 3 : 0, pad.top + plotH - y);
      const isPeak = it.total === maxItemVal && maxItemVal > 0;

      const rect = createSvgEl("rect", {
        x: cx - barW / 2,
        y: y,
        width: barW,
        height: h,
        rx: 6,
        fill: isPeak ? "#7c3aed" : "#6366f1",
        opacity: isPeak ? "1" : "0.75",
        style: "cursor:pointer;"
      });
      svg.appendChild(rect);

      const lbl = createSvgEl("text", {
        x: cx,
        y: height - 9,
        "text-anchor": "middle",
        fill: isPeak ? cssVar("--text-primary", "#0f172a") : axisColor,
        "font-size": "11",
        "font-weight": isPeak ? "700" : "500"
      });
      lbl.textContent = it.label;
      svg.appendChild(lbl);

      const tipHtml =
        '<div class="chart-tooltip-title">' + FinanceData.escapeHtml(it.fullLabel) + (isPeak ? " (Pico)" : "") + '</div>' +
        '<div class="chart-tooltip-row"><span class="chart-tooltip-label">Total Gasto</span><strong>' + FinanceData.formatCurrency(it.total, currency) + '</strong></div>' +
        '<div class="chart-tooltip-row"><span class="chart-tooltip-label">Lançamentos</span><strong>' + it.count + '</strong></div>';
      rect.addEventListener("mouseenter", function (e) {
        rect.setAttribute("opacity", "1");
        showTooltip(e, tipHtml);
      });
      rect.addEventListener("mousemove", moveTooltip);
      rect.addEventListener("mouseleave", function () {
        rect.setAttribute("opacity", isPeak ? "1" : "0.75");
        hideTooltip();
      });
    });

    container.innerHTML = "";
    container.appendChild(svg);
  }

  global.FinanceCharts = {
    renderCashflowChart: renderCashflowChart,
    renderDonutChart: renderDonutChart,
    renderWealthAreaChart: renderWealthAreaChart,
    renderBudgetCompareChart: renderBudgetCompareChart,
    renderHealthGauge: renderHealthGauge,
    renderSavingsRateChart: renderSavingsRateChart,
    renderWeekdayChart: renderWeekdayChart
  };
})(window);
