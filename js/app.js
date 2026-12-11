/* ==========================================================================
   FinançaPro — Controlador Principal da Aplicação
   ========================================================================== */

(function () {
  "use strict";

  const FD = window.FinanceData;
  const FC = window.FinanceCharts;

  const VIEW_META = {
    dashboard: { title: "Painel Geral", subtitle: "Visão consolidada do seu patrimônio, fluxo de caixa e metas" },
    transactions: { title: "Lançamentos", subtitle: "Controle completo de receitas, despesas, parcelas e transferências" },
    accounts: { title: "Contas e Cartões", subtitle: "Saldos em tempo real de bancos, carteiras, cartões e investimentos" },
    budgets: { title: "Orçamentos Mensais", subtitle: "Defina limites por categoria e acompanhe o consumo em tempo real" },
    goals: { title: "Metas Financeiras", subtitle: "Planeje seus objetivos com cálculo automático de aporte mensal" },
    "waste-savings": { title: "Desperdícios & Economia", subtitle: "Identifique gastos supérfluos, simule cortes mensais e potencialize sua poupança" },
    vault: { title: "Meu Cofre", subtitle: "Caixinhas de reserva com projeção de rendimento e histórico de aportes" },
    reports: { title: "Relatórios e Gráficos", subtitle: "Diagnóstico financeiro completo, tendências e análise por período" },
    profile: { title: "Perfil e Ajustes", subtitle: "Gerencie perfis de usuário, categorias, preferências e backups" }
  };

  const state = {
    store: FD.loadStore(),
    activeView: "dashboard",
    selectedMonth: FD.getCurrentMonthKey(),
    cashflowMonths: 6,
    reportsRange: 6,
    wasteFilterClass: "all",
    simCuts: {},
    txFilters: {
      search: "",
      type: "all",
      category: "all",
      account: "all",
      status: "all",
      scope: "month"
    }
  };

  /* ================= HELPERS ================= */
  function getActiveProfile() {
    const found = state.store.profiles.find(function (p) {
      return p.id === state.store.activeProfileId;
    });
    return found || state.store.profiles[0];
  }

  function persist() {
    FD.saveStore(state.store);
  }

  function fmtMoney(val) {
    return FD.formatCurrency(val, getActiveProfile().currency);
  }

  function getCategoryMap(profile) {
    const map = Object.create(null);
    profile.categories.forEach(function (c) { map[c.id] = c; });
    return map;
  }

  function getAccountMap(profile) {
    const map = Object.create(null);
    profile.accounts.forEach(function (a) { map[a.id] = a; });
    return map;
  }

  function toast(message, type) {
    const container = document.getElementById("toastContainer");
    if (!container) return;
    const el = document.createElement("div");
    el.className = "toast" + (type ? " " + type : "");
    el.textContent = message;
    container.appendChild(el);
    setTimeout(function () {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      el.style.transition = "all 0.2s ease";
      setTimeout(function () { el.remove(); }, 220);
    }, 3200);
  }

  function renderAvatarInto(el, profile) {
    if (!el || !profile) return;
    if (profile.avatarDataUrl) {
      el.style.background = "transparent";
      el.innerHTML = '<img src="' + profile.avatarDataUrl + '" alt="Avatar de ' + FD.escapeHtml(profile.name) + '" />';
    } else {
      el.style.background = profile.avatarColor || FD.AVATAR_GRADIENTS[0];
      el.textContent = FD.getInitials(profile.name);
    }
  }

  /* ================= MODAL SYSTEM ================= */
  function openModal(title, htmlContent, onMount) {
    const backdrop = document.getElementById("modalBackdrop");
    const titleEl = document.getElementById("modalTitle");
    const bodyEl = document.getElementById("modalBody");
    titleEl.textContent = title;
    bodyEl.innerHTML = htmlContent;
    backdrop.hidden = false;
    if (typeof onMount === "function") {
      onMount(bodyEl);
    }
    const firstInput = bodyEl.querySelector("input:not([type=hidden]), select, textarea");
    if (firstInput) setTimeout(function () { firstInput.focus(); }, 30);
  }

  function closeModal() {
    const backdrop = document.getElementById("modalBackdrop");
    const bodyEl = document.getElementById("modalBody");
    backdrop.hidden = true;
    bodyEl.innerHTML = "";
  }

  function openConfirmModal(title, message, confirmLabel, onConfirm) {
    const html =
      '<div style="display:flex;flex-direction:column;gap:16px;">' +
      '<p style="color:var(--text-secondary);line-height:1.55;">' + message + '</p>' +
      '<div class="form-actions">' +
      '<button type="button" class="btn btn-outline" id="confirmCancelBtn">Cancelar</button>' +
      '<button type="button" class="btn btn-danger" id="confirmProceedBtn">' + FD.escapeHtml(confirmLabel || "Confirmar") + '</button>' +
      '</div>' +
      '</div>';
    openModal(title, html, function (body) {
      body.querySelector("#confirmCancelBtn").addEventListener("click", closeModal);
      body.querySelector("#confirmProceedBtn").addEventListener("click", function () {
        closeModal();
        if (typeof onConfirm === "function") onConfirm();
      });
    });
  }

  function requestDeleteProfile(profileId) {
    const target = state.store.profiles.find(function (p) { return p.id === profileId; });
    if (!target) return;
    const isOnly = state.store.profiles.length <= 1;
    const msg = isOnly
      ? 'O perfil <strong>' + FD.escapeHtml(target.name) + '</strong> é o único perfil cadastrado. Ao excluí-lo, todos os lançamentos, contas, orçamentos, metas e cofres dele serão apagados e um novo perfil limpo será criado.'
      : 'Tem certeza que deseja excluir permanentemente o perfil <strong>' + FD.escapeHtml(target.name) + '</strong> e todos os dados vinculados a ele? Esta ação não pode ser desfeita.';

    openConfirmModal(
      "Excluir Perfil",
      msg,
      isOnly ? "Excluir e Criar Novo Perfil" : "Excluir Perfil",
      function () {
        if (isOnly) {
          const fresh = FD.createEmptyProfileData({
            name: "Meu Perfil",
            email: "",
            role: "Perfil Pessoal",
            currency: target.currency || "BRL",
            savingsTarget: 20
          });
          state.store.profiles = [fresh];
          state.store.activeProfileId = fresh.id;
          persist();
          toast('Perfil "' + target.name + '" excluído. Novo perfil limpo criado!');
          renderAll();
        } else {
          state.store.profiles = state.store.profiles.filter(function (p) { return p.id !== profileId; });
          if (state.store.activeProfileId === profileId) {
            state.store.activeProfileId = state.store.profiles[0].id;
          }
          persist();
          toast('Perfil "' + target.name + '" excluído com sucesso!');
          renderAll();
        }
      }
    );
  }

  /* ================= THEME & PRIVACY ================= */
  function applyPreferences() {
    const prefs = state.store.preferences;
    document.documentElement.setAttribute("data-theme", prefs.theme === "dark" ? "dark" : "light");
    document.getElementById("moonIcon").hidden = prefs.theme === "dark";
    document.getElementById("sunIcon").hidden = prefs.theme !== "dark";

    document.body.classList.toggle("privacy-mode", !!prefs.privacyMode);
    document.getElementById("eyeOpenIcon").hidden = !!prefs.privacyMode;
    document.getElementById("eyeClosedIcon").hidden = !prefs.privacyMode;
    document.getElementById("privacyToggleBtn").classList.toggle("active", !!prefs.privacyMode);
  }

  /* ================= SHELL & NAVIGATION ================= */
  function navigateTo(view) {
    if (!VIEW_META[view]) view = "dashboard";
    state.activeView = view;

    document.querySelectorAll(".view").forEach(function (sec) {
      sec.classList.toggle("active", sec.id === "view-" + view);
    });
    document.querySelectorAll(".nav-item").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-view") === view);
    });

    const profile = getActiveProfile();
    const meta = VIEW_META[view];
    document.getElementById("pageTitle").textContent =
      view === "dashboard" ? "Olá, " + profile.name.split(" ")[0] + "!" : meta.title;
    document.getElementById("pageSubtitle").textContent = meta.subtitle;

    closeSidebarMobile();
    renderCurrentView();
  }

  function openSidebarMobile() {
    document.getElementById("sidebar").classList.add("open");
    document.getElementById("sidebarBackdrop").classList.add("open");
  }

  function closeSidebarMobile() {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebarBackdrop").classList.remove("open");
  }

  function renderShellMeta() {
    const profile = getActiveProfile();
    renderAvatarInto(document.getElementById("sidebarAvatar"), profile);
    document.getElementById("sidebarProfileName").textContent = profile.name;
    document.getElementById("sidebarProfileRole").textContent = profile.role || "Perfil Pessoal";
    document.getElementById("topbarProfileLabel").textContent = profile.name.split(" ")[0];
    document.getElementById("currentMonthBtn").textContent = FD.formatMonthTitle(state.selectedMonth);

    // Pending badge
    const summary = FD.computeMonthSummary(profile, state.selectedMonth);
    const badge = document.getElementById("pendingBadge");
    if (summary.pendingCount > 0) {
      badge.textContent = String(summary.pendingCount);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }

    // Sidebar health score mini-widget
    const health = FD.computeFinancialHealth(profile, state.selectedMonth);
    document.getElementById("sidebarHealthScore").textContent = health.score + "/100";
    const bar = document.getElementById("sidebarHealthBar");
    bar.style.width = health.score + "%";
    bar.className = "progress-fill " + (health.tone === "danger" ? "over" : health.tone === "warning" ? "warn" : "ok");
    document.getElementById("sidebarHealthLabel").textContent = health.label + " • Economia: " + health.savingsRate.toFixed(0) + "%";

    if (state.activeView === "dashboard") {
      document.getElementById("pageTitle").textContent = "Olá, " + profile.name.split(" ")[0] + "!";
    }

    renderProfileDropdown();
  }

  function renderProfileDropdown() {
    const dd = document.getElementById("profileDropdown");
    const active = getActiveProfile();
    let html = "";
    state.store.profiles.forEach(function (p) {
      const isAct = p.id === active.id;
      html +=
        '<button class="dropdown-item ' + (isAct ? "active" : "") + '" data-switch-profile="' + p.id + '">' +
        '<span class="avatar avatar-sm" style="background:' + (p.avatarDataUrl ? "transparent" : (p.avatarColor || FD.AVATAR_GRADIENTS[0])) + '">' +
        (p.avatarDataUrl ? '<img src="' + p.avatarDataUrl + '" alt="" />' : FD.getInitials(p.name)) +
        '</span>' +
        '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;">' + FD.escapeHtml(p.name) + '</span>' +
        (isAct ? '<span>✓</span>' : '') +
        '</button>';
    });
    html += '<div class="dropdown-divider"></div>';
    html += '<button class="dropdown-item" data-dropdown-action="new-profile">+ Criar Novo Perfil</button>';
    html += '<button class="dropdown-item" data-dropdown-action="manage-profile">⚙️ Gerenciar Perfis</button>';
    dd.innerHTML = html;
  }

  function renderAll() {
    applyPreferences();
    renderShellMeta();
    renderCurrentView();
  }

  function renderCurrentView() {
    switch (state.activeView) {
      case "dashboard": renderDashboard(); break;
      case "transactions": renderTransactionsView(); break;
      case "accounts": renderAccountsView(); break;
      case "budgets": renderBudgetsView(); break;
      case "goals": renderGoalsView(); break;
      case "waste-savings": renderWasteSavingsView(); break;
      case "vault": renderVaultView(); break;
      case "reports": renderReportsView(); break;
      case "profile": renderProfileView(); break;
    }
  }

  /* ========================================================================
     VIEW 1: DASHBOARD
     ======================================================================== */
  function renderDashboard() {
    const profile = getActiveProfile();
    const curSummary = FD.computeMonthSummary(profile, state.selectedMonth);
    const prevMonth = FD.shiftMonthKey(state.selectedMonth, -1);
    const prevSummary = FD.computeMonthSummary(profile, prevMonth);
    const netWorth = FD.computeTotalNetWorth(profile, state.selectedMonth);
    const prevNetWorth = FD.computeTotalNetWorth(profile, prevMonth);

    const pctDiff = function (cur, prev) {
      if (!prev) return cur > 0 ? "+100%" : "0%";
      const d = ((cur - prev) / Math.abs(prev)) * 100;
      return (d >= 0 ? "+" : "") + d.toFixed(1).replace(".", ",") + "%";
    };

    const kpiHtml = [
      {
        label: "Patrimônio Consolidado",
        value: fmtMoney(netWorth),
        accent: "#0f766e",
        soft: "rgba(15, 118, 110, 0.12)",
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>',
        pillClass: netWorth >= prevNetWorth ? "pill-success" : "pill-danger",
        pillText: pctDiff(netWorth, prevNetWorth),
        foot: profile.accounts.length + " contas ativas"
      },
      {
        label: "Receitas do Mês",
        value: fmtMoney(curSummary.income),
        accent: "#059669",
        soft: "rgba(5, 150, 105, 0.12)",
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5m0 0l-6 6m6-6l6 6"/></svg>',
        pillClass: curSummary.income >= prevSummary.income ? "pill-success" : "pill-warning",
        pillText: pctDiff(curSummary.income, prevSummary.income),
        foot: "vs. mês anterior"
      },
      {
        label: "Despesas do Mês",
        value: fmtMoney(curSummary.expense),
        accent: "#dc2626",
        soft: "rgba(220, 38, 38, 0.11)",
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14m0 0l6-6m-6 6l-6-6"/></svg>',
        pillClass: curSummary.expense <= prevSummary.expense ? "pill-success" : "pill-danger",
        pillText: pctDiff(curSummary.expense, prevSummary.expense),
        foot: curSummary.pendingCount > 0 ? curSummary.pendingCount + " pendente(s)" : "Tudo quitado"
      },
      {
        label: "Saldo do Mês",
        value: fmtMoney(curSummary.net),
        accent: curSummary.net >= 0 ? "#2563eb" : "#dc2626",
        soft: curSummary.net >= 0 ? "rgba(37, 99, 235, 0.11)" : "rgba(220, 38, 38, 0.11)",
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg>',
        pillClass: curSummary.savingsRate >= (profile.savingsTarget || 20) ? "pill-success" : curSummary.savingsRate >= 0 ? "pill-warning" : "pill-danger",
        pillText: "Economia " + curSummary.savingsRate.toFixed(1).replace(".", ",") + "%",
        foot: "Meta: " + (profile.savingsTarget || 20) + "%"
      }
    ].map(function (k) {
      return (
        '<div class="kpi-card" style="--kpi-accent:' + k.accent + ';--kpi-soft:' + k.soft + ';">' +
        '<div class="kpi-top"><span class="kpi-label">' + k.label + '</span><div class="kpi-icon">' + k.icon + '</div></div>' +
        '<div class="kpi-value sensitive">' + k.value + '</div>' +
        '<div class="kpi-foot"><span class="pill ' + k.pillClass + '">' + k.pillText + '</span><span>' + k.foot + '</span></div>' +
        '</div>'
      );
    }).join("");

    document.getElementById("dashboardKpis").innerHTML = kpiHtml;

    // Cashflow Chart (6M or 12M ending at selectedMonth)
    const cashflowSeries = [];
    for (let i = state.cashflowMonths - 1; i >= 0; i--) {
      const mk = FD.shiftMonthKey(state.selectedMonth, -i);
      const sum = FD.computeMonthSummary(profile, mk);
      cashflowSeries.push({
        monthKey: mk,
        label: FD.formatMonthShort(mk),
        fullLabel: FD.formatMonthTitle(mk),
        income: sum.income,
        expense: sum.expense,
        net: sum.net
      });
    }
    FC.renderCashflowChart(document.getElementById("chartCashflow"), cashflowSeries, profile.currency);

    // Category Donut Chart
    document.getElementById("donutSubtitle").textContent = "Distribuição em " + FD.formatMonthTitle(state.selectedMonth);
    const catMap = getCategoryMap(profile);
    const donutItems = Object.keys(curSummary.byCategory)
      .map(function (cid) {
        const cat = catMap[cid] || { name: "Outros", color: "#64748b", icon: "📌" };
        return {
          categoryId: cid,
          name: cat.name,
          color: cat.color,
          icon: cat.icon,
          value: curSummary.byCategory[cid]
        };
      })
      .filter(function (it) { return it.value > 0; })
      .sort(function (a, b) { return b.value - a.value; });

    FC.renderDonutChart(
      document.getElementById("chartCategoryDonut"),
      document.getElementById("donutLegend"),
      donutItems,
      profile.currency,
      function (categoryId) {
        state.txFilters.category = categoryId;
        state.txFilters.type = "expense";
        state.txFilters.scope = "month";
        navigateTo("transactions");
      }
    );

    // Wealth Area Chart (6 months)
    const wealthSeries = [];
    for (let i = 5; i >= 0; i--) {
      const mk = FD.shiftMonthKey(state.selectedMonth, -i);
      wealthSeries.push({
        label: FD.formatMonthShort(mk),
        fullLabel: FD.formatMonthTitle(mk),
        value: FD.computeTotalNetWorth(profile, mk)
      });
    }
    const firstW = wealthSeries[0].value;
    const lastW = wealthSeries[wealthSeries.length - 1].value;
    const wPill = document.getElementById("wealthTrendPill");
    const wDiff = lastW - firstW;
    wPill.className = "pill " + (wDiff >= 0 ? "pill-success" : "pill-danger");
    wPill.textContent = (wDiff >= 0 ? "+" : "") + fmtMoney(wDiff) + " (6M)";
    FC.renderWealthAreaChart(document.getElementById("chartWealthArea"), wealthSeries, profile.currency);

    // Dashboard Budgets Preview (Top 4 most used)
    const budgetsContainer = document.getElementById("dashboardBudgetsList");
    if (profile.budgets.length === 0) {
      budgetsContainer.innerHTML =
        '<div class="empty-state" style="padding:26px 10px;"><strong>Nenhum orçamento definido</strong><p>Defina tetos de gasto mensais para manter o controle.</p><button class="btn btn-outline btn-sm" id="dashAddBudgetBtn">Criar Orçamento</button></div>';
      const btn = document.getElementById("dashAddBudgetBtn");
      if (btn) btn.addEventListener("click", function () { openBudgetModal(); });
    } else {
      const sortedBudgets = profile.budgets.map(function (b) {
        const spent = curSummary.byCategory[b.categoryId] || 0;
        const pct = b.limit > 0 ? (spent / b.limit) * 100 : 0;
        return { budget: b, spent: spent, pct: pct, cat: catMap[b.categoryId] };
      }).sort(function (a, b) { return b.pct - a.pct; }).slice(0, 4);

      budgetsContainer.innerHTML = sortedBudgets.map(function (item) {
        const c = item.cat || { name: "Categoria", icon: "📌", color: "#64748b" };
        const statusCls = item.pct >= 100 ? "over" : item.pct >= 80 ? "warn" : "ok";
        const pillCls = item.pct >= 100 ? "pill-danger" : item.pct >= 80 ? "pill-warning" : "pill-success";
        return (
          '<div class="budget-item">' +
          '<div class="budget-item-top">' +
          '<span class="cat-badge"><span class="cat-icon-box" style="background:' + c.color + '20;">' + c.icon + '</span>' + FD.escapeHtml(c.name) + '</span>' +
          '<span class="pill ' + pillCls + '">' + Math.round(item.pct) + '%</span>' +
          '</div>' +
          '<div class="progress-track"><div class="progress-fill ' + statusCls + '" style="width:' + Math.min(100, item.pct).toFixed(1) + '%"></div></div>' +
          '<div class="budget-meta"><span class="sensitive">Gasto: ' + fmtMoney(item.spent) + '</span><span class="sensitive">Limite: ' + fmtMoney(item.budget.limit) + '</span></div>' +
          '</div>'
        );
      }).join("");
    }

    // Dashboard Recent Transactions (Latest 6 in selected month)
    const accMap = getAccountMap(profile);
    const monthTx = profile.transactions
      .filter(function (t) { return t.date && t.date.slice(0, 7) === state.selectedMonth; })
      .sort(function (a, b) { return b.date.localeCompare(a.date); })
      .slice(0, 6);

    const recentWrap = document.getElementById("dashboardRecentTx");
    if (monthTx.length === 0) {
      recentWrap.innerHTML =
        '<div class="empty-state" style="padding:26px 10px;"><strong>Sem movimentações neste mês</strong><p>Adicione sua primeira receita ou despesa.</p></div>';
    } else {
      recentWrap.innerHTML =
        '<table class="data-table"><thead><tr><th>Descrição</th><th>Categoria</th><th>Data</th><th class="text-right">Valor</th></tr></thead><tbody>' +
        monthTx.map(function (tx) {
          const cat = tx.type === "transfer" ? { name: "Transferência", icon: "🔁", color: "#2563eb" } : (catMap[tx.categoryId] || { name: "Outros", icon: "📌", color: "#64748b" });
          const acc = accMap[tx.accountId];
          const cls = tx.type === "income" ? "text-success" : tx.type === "expense" ? "text-danger" : "text-info";
          const sign = tx.type === "income" ? "+" : tx.type === "expense" ? "-" : "";
          return (
            '<tr>' +
            '<td><div class="tx-desc-cell"><span class="cat-icon-box" style="background:' + cat.color + '1f">' + cat.icon + '</span><div><span class="tx-title">' + FD.escapeHtml(tx.description) + '</span><span class="tx-sub">' + FD.escapeHtml(acc ? acc.name : "-") + (tx.status === "pending" ? " • Pendente" : "") + '</span></div></div></td>' +
            '<td>' + FD.escapeHtml(cat.name) + '</td>' +
            '<td class="tabular text-muted">' + FD.formatDateBR(tx.date) + '</td>' +
            '<td class="text-right font-bold tabular sensitive ' + cls + '">' + sign + fmtMoney(tx.amount) + '</td>' +
            '</tr>'
          );
        }).join("") +
        '</tbody></table>';
    }

    // Dashboard Goals Preview
    const goalsList = document.getElementById("dashboardGoalsList");
    if (profile.goals.length === 0) {
      goalsList.innerHTML =
        '<div class="empty-state" style="padding:26px 10px;"><strong>Nenhuma meta cadastrada</strong><p>Crie objetivos para acompanhar sua evolução.</p></div>';
    } else {
      goalsList.innerHTML = profile.goals.slice(0, 3).map(function (g) {
        const pct = g.targetAmount > 0 ? Math.min(100, (g.currentAmount / g.targetAmount) * 100) : 0;
        return (
          '<div class="budget-item">' +
          '<div class="budget-item-top">' +
          '<span class="cat-badge"><span class="cat-icon-box" style="background:' + (g.color || "#0f766e") + '22;">' + (g.icon || "🎯") + '</span>' + FD.escapeHtml(g.name) + '</span>' +
          '<strong class="tabular">' + pct.toFixed(0) + '%</strong>' +
          '</div>' +
          '<div class="progress-track"><div class="progress-fill" style="width:' + pct.toFixed(1) + '%;background:' + (g.color || "#0f766e") + '"></div></div>' +
          '<div class="budget-meta"><span class="sensitive">' + fmtMoney(g.currentAmount) + '</span><span class="sensitive">Meta: ' + fmtMoney(g.targetAmount) + '</span></div>' +
          '</div>'
        );
      }).join("");
    }
  }

  /* ========================================================================
     VIEW 2: TRANSACTIONS
     ======================================================================== */
  function populateTxFilterOptions() {
    const profile = getActiveProfile();
    const catSel = document.getElementById("txFilterCategory");
    const accSel = document.getElementById("txFilterAccount");

    catSel.innerHTML = '<option value="all">Todas as categorias</option>' +
      profile.categories.map(function (c) {
        return '<option value="' + c.id + '">' + c.icon + " " + FD.escapeHtml(c.name) + '</option>';
      }).join("");
    catSel.value = state.txFilters.category;

    accSel.innerHTML = '<option value="all">Todas as contas</option>' +
      profile.accounts.map(function (a) {
        return '<option value="' + a.id + '">' + FD.escapeHtml(a.name) + '</option>';
      }).join("");
    accSel.value = state.txFilters.account;

    document.getElementById("txSearchInput").value = state.txFilters.search;
    document.getElementById("txFilterType").value = state.txFilters.type;
    document.getElementById("txFilterStatus").value = state.txFilters.status;
    document.getElementById("txFilterScope").value = state.txFilters.scope;
  }

  function getFilteredTransactions() {
    const profile = getActiveProfile();
    const catMap = getCategoryMap(profile);
    const f = state.txFilters;
    const q = f.search.trim().toLowerCase();

    return profile.transactions.filter(function (tx) {
      if (f.scope === "month" && (!tx.date || tx.date.slice(0, 7) !== state.selectedMonth)) return false;
      if (f.type !== "all" && tx.type !== f.type) return false;
      if (f.category !== "all" && tx.categoryId !== f.category) return false;
      if (f.account !== "all" && tx.accountId !== f.account && tx.toAccountId !== f.account) return false;
      if (f.status !== "all" && tx.status !== f.status) return false;
      if (q) {
        const catName = catMap[tx.categoryId] ? catMap[tx.categoryId].name.toLowerCase() : "";
        const haystack = ((tx.description || "") + " " + (tx.notes || "") + " " + catName).toLowerCase();
        if (haystack.indexOf(q) === -1) return false;
      }
      return true;
    }).sort(function (a, b) {
      return b.date.localeCompare(a.date);
    });
  }

  function renderTransactionsView() {
    populateTxFilterOptions();
    const profile = getActiveProfile();
    const catMap = getCategoryMap(profile);
    const accMap = getAccountMap(profile);
    const list = getFilteredTransactions();

    let inc = 0;
    let exp = 0;
    list.forEach(function (tx) {
      if (tx.type === "income") inc += Number(tx.amount) || 0;
      else if (tx.type === "expense") exp += Number(tx.amount) || 0;
    });
    const res = inc - exp;

    document.getElementById("txSummaryChips").innerHTML =
      '<span class="summary-chip"><strong>' + list.length + '</strong> lançamentos</span>' +
      '<span class="summary-chip text-success sensitive">Receitas: <strong>' + fmtMoney(inc) + '</strong></span>' +
      '<span class="summary-chip text-danger sensitive">Despesas: <strong>' + fmtMoney(exp) + '</strong></span>' +
      '<span class="summary-chip sensitive">Saldo: <strong class="' + (res >= 0 ? "text-success" : "text-danger") + '">' + fmtMoney(res) + '</strong></span>';

    const wrap = document.getElementById("transactionsTableWrap");
    if (list.length === 0) {
      wrap.innerHTML =
        '<div class="empty-state"><div class="empty-state-icon">🧾</div><strong>Nenhum lançamento encontrado</strong><p>Tente ajustar os filtros ou adicione um novo registro financeiro.</p><button class="btn btn-primary btn-sm" id="emptyNewTxBtn">+ Adicionar Lançamento</button></div>';
      const btn = document.getElementById("emptyNewTxBtn");
      if (btn) btn.addEventListener("click", function () { openTransactionModal(); });
      return;
    }

    wrap.innerHTML =
      '<table class="data-table"><thead><tr><th>Descrição</th><th>Categoria</th><th>Conta</th><th>Data</th><th>Status</th><th class="text-right">Valor</th><th class="text-right">Ações</th></tr></thead><tbody>' +
      list.map(function (tx) {
        const isTransfer = tx.type === "transfer";
        const cat = isTransfer
          ? { name: "Transferência", icon: "🔁", color: "#2563eb" }
          : (catMap[tx.categoryId] || { name: "Sem categoria", icon: "📌", color: "#64748b" });
        const acc = accMap[tx.accountId];
        const toAcc = isTransfer ? accMap[tx.toAccountId] : null;
        const accLabel = isTransfer
          ? (acc ? acc.name : "?") + " → " + (toAcc ? toAcc.name : "?")
          : (acc ? acc.name : "-");
        const valCls = tx.type === "income" ? "text-success" : tx.type === "expense" ? "text-danger" : "text-info";
        const sign = tx.type === "income" ? "+" : tx.type === "expense" ? "-" : "";
        const statusPill = tx.status === "paid"
          ? '<button class="pill pill-success" style="border:none;cursor:pointer;" data-toggle-status="' + tx.id + '" title="Clique para alternar status">✓ Pago</button>'
          : '<button class="pill pill-warning" style="border:none;cursor:pointer;" data-toggle-status="' + tx.id + '" title="Clique para marcar como pago">⏳ Pendente</button>';

        return (
          '<tr>' +
          '<td><div class="tx-desc-cell"><span class="cat-icon-box" style="background:' + cat.color + '1f">' + cat.icon + '</span><div><span class="tx-title">' + FD.escapeHtml(tx.description) + '</span>' + (tx.notes ? '<span class="tx-sub">' + FD.escapeHtml(tx.notes) + '</span>' : '') + '</div></div></td>' +
          '<td>' + FD.escapeHtml(cat.name) + '</td>' +
          '<td>' + FD.escapeHtml(accLabel) + '</td>' +
          '<td class="tabular text-muted">' + FD.formatDateBR(tx.date) + '</td>' +
          '<td>' + statusPill + '</td>' +
          '<td class="text-right font-bold tabular sensitive ' + valCls + '">' + sign + fmtMoney(tx.amount) + '</td>' +
          '<td class="text-right"><div class="row-actions">' +
          '<button class="action-icon" data-edit-tx="' + tx.id + '" title="Editar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>' +
          '<button class="action-icon danger" data-delete-tx="' + tx.id + '" title="Excluir"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>' +
          '</div></td>' +
          '</tr>'
        );
      }).join("") +
      '</tbody></table>';
  }

  function openTransactionModal(existingTx, defaultType) {
    const profile = getActiveProfile();
    const isEdit = !!existingTx;
    const initType = (existingTx && existingTx.type) || defaultType || "expense";
    const defaultDate = (existingTx && existingTx.date) ||
      (state.selectedMonth === FD.getCurrentMonthKey() ? FD.getTodayISO() : state.selectedMonth + "-10");

    const html =
      '<form id="txForm" class="form-grid-2">' +
      '<div class="form-group form-span-2">' +
      '<label>Tipo de movimentação</label>' +
      '<div class="type-toggle-group" id="txTypeToggle">' +
      '<button type="button" class="type-toggle-btn ' + (initType === "expense" ? "active" : "") + '" data-type="expense">Despesa</button>' +
      '<button type="button" class="type-toggle-btn ' + (initType === "income" ? "active" : "") + '" data-type="income">Receita</button>' +
      '<button type="button" class="type-toggle-btn ' + (initType === "transfer" ? "active" : "") + '" data-type="transfer">Transferência</button>' +
      '</div>' +
      '<input type="hidden" id="txTypeInput" value="' + initType + '" />' +
      '</div>' +
      '<div class="form-group form-span-2"><label for="txDesc">Descrição</label><input type="text" id="txDesc" class="input" required placeholder="Ex.: Supermercado, Salário, Aluguel..." value="' + FD.escapeHtml(existingTx ? existingTx.description : "") + '" /></div>' +
      '<div class="form-group"><label for="txAmount">Valor</label><input type="number" id="txAmount" class="input" required step="0.01" min="0.01" placeholder="0,00" value="' + (existingTx ? existingTx.amount : "") + '" /></div>' +
      '<div class="form-group"><label for="txDate">Data</label><input type="date" id="txDate" class="input" required value="' + defaultDate + '" /></div>' +
      '<div class="form-group" id="txCategoryGroup"><label for="txCategory">Categoria</label><select id="txCategory" class="select"></select></div>' +
      '<div class="form-group"><label for="txAccount" id="txAccountLabel">Conta / Cartão</label><select id="txAccount" class="select"></select></div>' +
      '<div class="form-group" id="txToAccountGroup" hidden><label for="txToAccount">Conta de Destino</label><select id="txToAccount" class="select"></select></div>' +
      '<div class="form-group"><label for="txStatus">Status</label><select id="txStatus" class="select"><option value="paid">Pago / Confirmado</option><option value="pending">Pendente / Agendado</option></select></div>' +
      (!isEdit ? '<div class="form-group" id="txInstallmentsGroup"><label for="txInstallments">Parcelas / Repetir (meses)</label><input type="number" id="txInstallments" class="input" min="1" max="48" value="1" /><span class="form-hint">Ex.: 3 cria 3 lançamentos mensais consecutivos</span></div>' : '') +
      '<div class="form-group form-span-2"><label for="txNotes">Observações (opcional)</label><input type="text" id="txNotes" class="input" placeholder="Detalhes adicionais..." value="' + FD.escapeHtml(existingTx ? existingTx.notes : "") + '" /></div>' +
      '<div class="form-actions form-span-2"><button type="button" class="btn btn-outline" id="cancelModalBtn">Cancelar</button><button type="submit" class="btn btn-primary">' + (isEdit ? "Salvar Alterações" : "Registrar Lançamento") + '</button></div>' +
      '</form>';

    openModal(isEdit ? "Editar Lançamento" : "Novo Lançamento", html, function (body) {
      const typeInput = body.querySelector("#txTypeInput");
      const catGroup = body.querySelector("#txCategoryGroup");
      const catSel = body.querySelector("#txCategory");
      const accSel = body.querySelector("#txAccount");
      const accLabel = body.querySelector("#txAccountLabel");
      const toAccGroup = body.querySelector("#txToAccountGroup");
      const toAccSel = body.querySelector("#txToAccount");
      const statusSel = body.querySelector("#txStatus");

      const accOpts = profile.accounts.map(function (a) {
        return '<option value="' + a.id + '">' + FD.escapeHtml(a.name) + '</option>';
      }).join("");
      accSel.innerHTML = accOpts;
      toAccSel.innerHTML = accOpts;
      if (existingTx) {
        accSel.value = existingTx.accountId;
        if (existingTx.toAccountId) toAccSel.value = existingTx.toAccountId;
        statusSel.value = existingTx.status || "paid";
      } else if (profile.accounts.length > 1) {
        toAccSel.value = profile.accounts[1].id;
      }

      function syncTypeFields(t) {
        typeInput.value = t;
        body.querySelectorAll(".type-toggle-btn").forEach(function (b) {
          b.classList.toggle("active", b.getAttribute("data-type") === t);
        });
        if (t === "transfer") {
          catGroup.hidden = true;
          toAccGroup.hidden = false;
          accLabel.textContent = "Conta de Origem";
        } else {
          catGroup.hidden = false;
          toAccGroup.hidden = true;
          accLabel.textContent = "Conta / Cartão";
          const filteredCats = profile.categories.filter(function (c) { return c.type === t; });
          catSel.innerHTML = filteredCats.map(function (c) {
            return '<option value="' + c.id + '">' + c.icon + " " + FD.escapeHtml(c.name) + '</option>';
          }).join("");
          if (existingTx && existingTx.categoryId && filteredCats.some(function (c) { return c.id === existingTx.categoryId; })) {
            catSel.value = existingTx.categoryId;
          }
        }
      }

      syncTypeFields(initType);

      body.querySelectorAll(".type-toggle-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
          syncTypeFields(btn.getAttribute("data-type"));
        });
      });

      body.querySelector("#cancelModalBtn").addEventListener("click", closeModal);

      body.querySelector("#txForm").addEventListener("submit", function (e) {
        e.preventDefault();
        const type = typeInput.value;
        const description = body.querySelector("#txDesc").value.trim();
        const amount = parseFloat(body.querySelector("#txAmount").value);
        const date = body.querySelector("#txDate").value;
        const accountId = accSel.value;
        const toAccountId = type === "transfer" ? toAccSel.value : null;
        const categoryId = type === "transfer" ? null : catSel.value;
        const status = statusSel.value;
        const notes = body.querySelector("#txNotes").value.trim();

        if (!description || isNaN(amount) || amount <= 0 || !date) {
          toast("Preencha descrição, valor válido e data.", "error");
          return;
        }
        if (type === "transfer" && accountId === toAccountId) {
          toast("Escolha contas diferentes para transferência.", "warn");
          return;
        }

        if (isEdit) {
          Object.assign(existingTx, {
            type: type,
            description: description,
            amount: amount,
            date: date,
            accountId: accountId,
            toAccountId: toAccountId,
            categoryId: categoryId,
            status: status,
            notes: notes
          });
          toast("Lançamento atualizado com sucesso!");
        } else {
          const instEl = body.querySelector("#txInstallments");
          const count = Math.max(1, Math.min(48, parseInt(instEl ? instEl.value : "1", 10) || 1));
          const parts = date.split("-");
          const baseY = Number(parts[0]);
          const baseM = Number(parts[1]) - 1;
          const baseD = Number(parts[2]);

          for (let i = 0; i < count; i++) {
            const d = new Date(baseY, baseM + i, 1);
            const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
            const iso = d.getFullYear() + "-" + FD.pad2(d.getMonth() + 1) + "-" + FD.pad2(Math.min(baseD, maxDay));
            profile.transactions.push({
              id: FD.uid("tx"),
              type: type,
              description: count > 1 ? description + " (" + (i + 1) + "/" + count + ")" : description,
              amount: amount,
              date: iso,
              accountId: accountId,
              toAccountId: toAccountId,
              categoryId: categoryId,
              status: i === 0 ? status : "pending",
              notes: notes
            });
          }
          toast(count > 1 ? count + " lançamentos mensais registrados!" : "Lançamento registrado com sucesso!");
        }

        persist();
        closeModal();
        renderAll();
      });
    });
  }

  /* ========================================================================
     VIEW 3: ACCOUNTS & CARDS
     ======================================================================== */
  function renderAccountsView() {
    const profile = getActiveProfile();
    let totalAssets = 0;
    let totalCreditUsed = 0;

    const balances = profile.accounts.map(function (acc) {
      const bal = FD.computeAccountBalance(profile, acc.id);
      if (acc.type === "credit") {
        if (bal < 0) totalCreditUsed += Math.abs(bal);
      } else {
        totalAssets += bal;
      }
      return { acc: acc, bal: bal };
    });

    const netTotal = totalAssets - totalCreditUsed;

    document.getElementById("accountsKpiStrip").innerHTML =
      '<div class="inline-stat"><span>Ativos em Contas</span><strong class="text-success sensitive">' + fmtMoney(totalAssets) + '</strong></div>' +
      '<div class="inline-stat"><span>Faturas de Cartão</span><strong class="text-danger sensitive">' + fmtMoney(totalCreditUsed) + '</strong></div>' +
      '<div class="inline-stat"><span>Patrimônio Líquido</span><strong class="sensitive">' + fmtMoney(netTotal) + '</strong></div>';

    const grid = document.getElementById("accountsGrid");
    if (balances.length === 0) {
      grid.innerHTML = '<div class="card empty-state" style="grid-column:1/-1;"><strong>Nenhuma conta cadastrada</strong><p>Adicione sua conta bancária, cartão ou carteira.</p></div>';
      return;
    }

    grid.innerHTML = balances.map(function (item) {
      const a = item.acc;
      const meta = FD.ACCOUNT_TYPES[a.type] || { label: "Conta", icon: "🏦" };
      const isCredit = a.type === "credit";
      const used = isCredit ? Math.max(0, -item.bal) : 0;
      const limitPct = isCredit && a.limit > 0 ? Math.min(100, (used / a.limit) * 100) : 0;

      return (
        '<article class="account-card">' +
        '<div class="account-card-stripe" style="background:' + (a.color || "#0f766e") + '"></div>' +
        '<div class="account-card-top">' +
        '<div><div class="account-name">' + meta.icon + " " + FD.escapeHtml(a.name) + '</div><div class="account-type-label">' + meta.label + (a.institution ? " • " + FD.escapeHtml(a.institution) : "") + '</div></div>' +
        '<div class="row-actions">' +
        '<button class="action-icon" data-edit-account="' + a.id + '" title="Editar conta"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>' +
        (profile.accounts.length > 1 ? '<button class="action-icon danger" data-delete-account="' + a.id + '" title="Excluir conta"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg></button>' : '') +
        '</div>' +
        '</div>' +
        '<div>' +
        '<div class="text-muted" style="font-size:11.5px;">' + (isCredit ? "Fatura Atual / Saldo" : "Saldo Atual") + '</div>' +
        '<div class="account-balance sensitive ' + (item.bal < 0 ? "text-danger" : "") + '">' + fmtMoney(item.bal) + '</div>' +
        '</div>' +
        (isCredit && a.limit > 0
          ? '<div><div class="budget-meta" style="margin-bottom:5px;"><span>Uso do limite: ' + limitPct.toFixed(0) + '%</span><span class="sensitive">Limite: ' + fmtMoney(a.limit) + '</span></div>' +
            '<div class="progress-track"><div class="progress-fill ' + (limitPct >= 85 ? "over" : limitPct >= 60 ? "warn" : "ok") + '" style="width:' + limitPct.toFixed(1) + '%"></div></div>' +
            (a.dueDay ? '<small class="text-muted" style="display:block;margin-top:6px;">Vencimento todo dia ' + a.dueDay + '</small>' : '') +
            '</div>'
          : '<div class="budget-meta"><span>Saldo inicial</span><span class="sensitive">' + fmtMoney(a.initialBalance) + '</span></div>') +
        '</article>'
      );
    }).join("");
  }

  function openAccountModal(existingAcc) {
    const profile = getActiveProfile();
    const isEdit = !!existingAcc;
    const html =
      '<form id="accForm" class="form-grid-2">' +
      '<div class="form-group form-span-2"><label for="accName">Nome da Conta / Cartão</label><input type="text" id="accName" class="input" required placeholder="Ex.: Nubank, Itaú, Corretora XP..." value="' + FD.escapeHtml(existingAcc ? existingAcc.name : "") + '" /></div>' +
      '<div class="form-group"><label for="accType">Tipo</label><select id="accType" class="select">' +
      Object.keys(FD.ACCOUNT_TYPES).map(function (k) {
        return '<option value="' + k + '"' + (existingAcc && existingAcc.type === k ? " selected" : "") + '>' + FD.ACCOUNT_TYPES[k].icon + " " + FD.ACCOUNT_TYPES[k].label + '</option>';
      }).join("") +
      '</select></div>' +
      '<div class="form-group"><label for="accInst">Instituição (opcional)</label><input type="text" id="accInst" class="input" placeholder="Ex.: Banco Digital" value="' + FD.escapeHtml(existingAcc ? existingAcc.institution || "" : "") + '" /></div>' +
      '<div class="form-group"><label for="accInit">Saldo Inicial</label><input type="number" id="accInit" class="input" step="0.01" value="' + (existingAcc ? existingAcc.initialBalance : 0) + '" /></div>' +
      '<div class="form-group"><label for="accColor">Cor de destaque</label><input type="color" id="accColor" class="input" style="height:40px;padding:4px;" value="' + (existingAcc ? existingAcc.color : "#0f766e") + '" /></div>' +
      '<div class="form-group" id="accLimitGroup"><label for="accLimit">Limite do Cartão</label><input type="number" id="accLimit" class="input" step="0.01" min="0" value="' + (existingAcc ? existingAcc.limit || 0 : 5000) + '" /></div>' +
      '<div class="form-group" id="accDueGroup"><label for="accDue">Dia de vencimento</label><input type="number" id="accDue" class="input" min="1" max="31" value="' + (existingAcc ? existingAcc.dueDay || 10 : 10) + '" /></div>' +
      '<div class="form-actions form-span-2"><button type="button" class="btn btn-outline" id="cancelModalBtn">Cancelar</button><button type="submit" class="btn btn-primary">' + (isEdit ? "Salvar Conta" : "Criar Conta") + '</button></div>' +
      '</form>';

    openModal(isEdit ? "Editar Conta" : "Nova Conta / Cartão", html, function (body) {
      const typeSel = body.querySelector("#accType");
      const limitGrp = body.querySelector("#accLimitGroup");
      const dueGrp = body.querySelector("#accDueGroup");
      function toggleCreditFields() {
        const isCredit = typeSel.value === "credit";
        limitGrp.hidden = !isCredit;
        dueGrp.hidden = !isCredit;
      }
      toggleCreditFields();
      typeSel.addEventListener("change", toggleCreditFields);
      body.querySelector("#cancelModalBtn").addEventListener("click", closeModal);

      body.querySelector("#accForm").addEventListener("submit", function (e) {
        e.preventDefault();
        const data = {
          name: body.querySelector("#accName").value.trim(),
          type: typeSel.value,
          institution: body.querySelector("#accInst").value.trim(),
          initialBalance: parseFloat(body.querySelector("#accInit").value) || 0,
          color: body.querySelector("#accColor").value || "#0f766e",
          limit: typeSel.value === "credit" ? (parseFloat(body.querySelector("#accLimit").value) || 0) : 0,
          dueDay: typeSel.value === "credit" ? (parseInt(body.querySelector("#accDue").value, 10) || 10) : null
        };
        if (!data.name) return;
        if (isEdit) {
          Object.assign(existingAcc, data);
          toast("Conta atualizada!");
        } else {
          profile.accounts.push(Object.assign({ id: FD.uid("acc") }, data));
          toast("Nova conta adicionada!");
        }
        persist();
        closeModal();
        renderAll();
      });
    });
  }

  /* ========================================================================
     VIEW 4: BUDGETS
     ======================================================================== */
  function renderBudgetsView() {
    const profile = getActiveProfile();
    const summary = FD.computeMonthSummary(profile, state.selectedMonth);
    const catMap = getCategoryMap(profile);

    let totalBudgeted = 0;
    let totalSpentBudgeted = 0;
    const rows = profile.budgets.map(function (b) {
      const spent = summary.byCategory[b.categoryId] || 0;
      totalBudgeted += Number(b.limit) || 0;
      totalSpentBudgeted += spent;
      const cat = catMap[b.categoryId] || { name: "Categoria", icon: "📌", color: "#64748b" };
      const pct = b.limit > 0 ? (spent / b.limit) * 100 : 0;
      return {
        id: b.id,
        categoryId: b.categoryId,
        name: cat.name,
        icon: cat.icon,
        color: cat.color,
        limit: Number(b.limit) || 0,
        spent: spent,
        remaining: (Number(b.limit) || 0) - spent,
        pct: pct
      };
    }).sort(function (a, b) { return b.pct - a.pct; });

    const remainingTotal = totalBudgeted - totalSpentBudgeted;
    document.getElementById("budgetsKpiStrip").innerHTML =
      '<div class="inline-stat"><span>Total Orçado</span><strong class="sensitive">' + fmtMoney(totalBudgeted) + '</strong></div>' +
      '<div class="inline-stat"><span>Total Realizado</span><strong class="text-danger sensitive">' + fmtMoney(totalSpentBudgeted) + '</strong></div>' +
      '<div class="inline-stat"><span>Disponível</span><strong class="' + (remainingTotal >= 0 ? "text-success" : "text-danger") + ' sensitive">' + fmtMoney(remainingTotal) + '</strong></div>';

    const listEl = document.getElementById("budgetsList");
    if (rows.length === 0) {
      listEl.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📊</div><strong>Sem orçamentos definidos</strong><p>Defina limites por categoria para evitar surpresas no fim do mês.</p></div>';
    } else {
      listEl.innerHTML = rows.map(function (r) {
        const cls = r.pct >= 100 ? "over" : r.pct >= 80 ? "warn" : "ok";
        const pillCls = r.pct >= 100 ? "pill-danger" : r.pct >= 80 ? "pill-warning" : "pill-success";
        const statusTxt = r.pct >= 100 ? "Estourado (" + Math.round(r.pct) + "%)" : r.pct >= 80 ? "Atenção (" + Math.round(r.pct) + "%)" : Math.round(r.pct) + "% usado";
        return (
          '<div class="budget-item">' +
          '<div class="budget-item-top">' +
          '<span class="cat-badge"><span class="cat-icon-box" style="background:' + r.color + '20;">' + r.icon + '</span>' + FD.escapeHtml(r.name) + '</span>' +
          '<div style="display:flex;align-items:center;gap:8px;">' +
          '<span class="pill ' + pillCls + '">' + statusTxt + '</span>' +
          '<button class="action-icon" data-edit-budget="' + r.id + '" title="Editar limite"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>' +
          '<button class="action-icon danger" data-delete-budget="' + r.id + '" title="Remover orçamento"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg></button>' +
          '</div>' +
          '</div>' +
          '<div class="progress-track"><div class="progress-fill ' + cls + '" style="width:' + Math.min(100, r.pct).toFixed(1) + '%"></div></div>' +
          '<div class="budget-meta"><span class="sensitive">Gasto: <strong>' + fmtMoney(r.spent) + '</strong> de ' + fmtMoney(r.limit) + '</span><span class="sensitive ' + (r.remaining < 0 ? "text-danger font-bold" : "") + '">' + (r.remaining >= 0 ? "Resta: " + fmtMoney(r.remaining) : "Excedido em " + fmtMoney(Math.abs(r.remaining))) + '</span></div>' +
          '</div>'
        );
      }).join("");
    }

    FC.renderBudgetCompareChart(document.getElementById("chartBudgetCompare"), rows, profile.currency);
  }

  function openBudgetModal(existingBudget) {
    const profile = getActiveProfile();
    const isEdit = !!existingBudget;
    const expenseCats = profile.categories.filter(function (c) { return c.type === "expense"; });

    const html =
      '<form id="budgetForm" class="form-grid-2">' +
      '<div class="form-group form-span-2"><label for="budCat">Categoria de Despesa</label><select id="budCat" class="select">' +
      expenseCats.map(function (c) {
        return '<option value="' + c.id + '"' + (existingBudget && existingBudget.categoryId === c.id ? " selected" : "") + '>' + c.icon + " " + FD.escapeHtml(c.name) + '</option>';
      }).join("") +
      '</select></div>' +
      '<div class="form-group form-span-2"><label for="budLimit">Limite Mensal</label><input type="number" id="budLimit" class="input" required step="0.01" min="1" placeholder="Ex.: 1200,00" value="' + (existingBudget ? existingBudget.limit : "") + '" /></div>' +
      '<div class="form-actions form-span-2"><button type="button" class="btn btn-outline" id="cancelModalBtn">Cancelar</button><button type="submit" class="btn btn-primary">Salvar Orçamento</button></div>' +
      '</form>';

    openModal(isEdit ? "Editar Orçamento" : "Definir Orçamento Mensal", html, function (body) {
      body.querySelector("#cancelModalBtn").addEventListener("click", closeModal);
      body.querySelector("#budgetForm").addEventListener("submit", function (e) {
        e.preventDefault();
        const categoryId = body.querySelector("#budCat").value;
        const limit = parseFloat(body.querySelector("#budLimit").value);
        if (!categoryId || isNaN(limit) || limit <= 0) return;

        const existingForCat = profile.budgets.find(function (b) { return b.categoryId === categoryId; });
        if (isEdit) {
          existingBudget.categoryId = categoryId;
          existingBudget.limit = limit;
          toast("Orçamento atualizado!");
        } else if (existingForCat) {
          existingForCat.limit = limit;
          toast("Limite da categoria atualizado!");
        } else {
          profile.budgets.push({ id: FD.uid("bud"), categoryId: categoryId, limit: limit });
          toast("Orçamento criado!");
        }
        persist();
        closeModal();
        renderAll();
      });
    });
  }

  /* ========================================================================
     VIEW 5: GOALS
     ======================================================================== */
  function renderGoalsView() {
    const profile = getActiveProfile();
    let totalSaved = 0;
    let totalTarget = 0;
    profile.goals.forEach(function (g) {
      totalSaved += Number(g.currentAmount) || 0;
      totalTarget += Number(g.targetAmount) || 0;
    });
    const overallPct = totalTarget > 0 ? (totalSaved / totalTarget) * 100 : 0;

    document.getElementById("goalsKpiStrip").innerHTML =
      '<div class="inline-stat"><span>Acumulado em Metas</span><strong class="text-success sensitive">' + fmtMoney(totalSaved) + '</strong></div>' +
      '<div class="inline-stat"><span>Objetivo Total</span><strong class="sensitive">' + fmtMoney(totalTarget) + '</strong></div>' +
      '<div class="inline-stat"><span>Progresso Geral</span><strong>' + overallPct.toFixed(1).replace(".", ",") + '%</strong></div>';

    const grid = document.getElementById("goalsGrid");
    if (profile.goals.length === 0) {
      grid.innerHTML = '<div class="card empty-state" style="grid-column:1/-1;"><div class="empty-state-icon">🎯</div><strong>Nenhuma meta financeira ainda</strong><p>Comece criando sua reserva de emergência, viagem ou compra planejada.</p></div>';
      return;
    }

    const today = new Date();
    grid.innerHTML = profile.goals.map(function (g) {
      const pct = g.targetAmount > 0 ? Math.min(100, (g.currentAmount / g.targetAmount) * 100) : 0;
      const missing = Math.max(0, g.targetAmount - g.currentAmount);
      let monthlyNeedText = "Meta concluída! 🎉";
      if (missing > 0 && g.deadline) {
        const dl = new Date(g.deadline + "T00:00:00");
        const monthsLeft = Math.max(1, (dl.getFullYear() - today.getFullYear()) * 12 + (dl.getMonth() - today.getMonth()));
        monthlyNeedText = "Sugestão: " + fmtMoney(missing / monthsLeft) + "/mês (" + monthsLeft + "m)";
      }

      return (
        '<article class="goal-card">' +
        '<div class="goal-header">' +
        '<div style="display:flex;gap:12px;align-items:center;">' +
        '<div class="goal-icon" style="background:' + (g.color || "#0f766e") + '20;">' + (g.icon || "🎯") + '</div>' +
        '<div><div class="account-name">' + FD.escapeHtml(g.name) + '</div><div class="account-type-label">Prazo: ' + FD.formatDateBR(g.deadline) + ' • Prioridade ' + FD.escapeHtml(g.priority || "Média") + '</div></div>' +
        '</div>' +
        '<div class="row-actions">' +
        '<button class="action-icon" data-edit-goal="' + g.id + '" title="Editar meta"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>' +
        '<button class="action-icon danger" data-delete-goal="' + g.id + '" title="Excluir meta"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg></button>' +
        '</div>' +
        '</div>' +
        '<div class="goal-amounts">' +
        '<span class="goal-current sensitive">' + fmtMoney(g.currentAmount) + '</span>' +
        '<span class="goal-target sensitive">de ' + fmtMoney(g.targetAmount) + '</span>' +
        '</div>' +
        '<div><div class="progress-track"><div class="progress-fill" style="width:' + pct.toFixed(1) + '%;background:' + (g.color || "#0f766e") + '"></div></div>' +
        '<div class="budget-meta" style="margin-top:6px;"><span><strong>' + pct.toFixed(1).replace(".", ",") + '%</strong> atingido</span><span class="sensitive">' + monthlyNeedText + '</span></div></div>' +
        '<div class="goal-footer">' +
        '<span class="pill ' + (pct >= 100 ? "pill-success" : "pill-neutral") + '">' + (pct >= 100 ? "Concluída" : "Falta " + fmtMoney(missing)) + '</span>' +
        '<button class="btn btn-outline btn-sm" data-deposit-goal="' + g.id + '">+ Aportar / Ajustar</button>' +
        '</div>' +
        '</article>'
      );
    }).join("");
  }

  function openGoalModal(existingGoal) {
    const profile = getActiveProfile();
    const isEdit = !!existingGoal;
    const icons = ["🛡️", "✈️", "🏠", "🚗", "💻", "🎓", "💍", "📈", "🏖️", "🎯"];

    const html =
      '<form id="goalForm" class="form-grid-2">' +
      '<div class="form-group form-span-2"><label for="goalName">Nome da Meta</label><input type="text" id="goalName" class="input" required placeholder="Ex.: Reserva de Emergência, Carro Novo..." value="' + FD.escapeHtml(existingGoal ? existingGoal.name : "") + '" /></div>' +
      '<div class="form-group"><label for="goalTarget">Valor Objetivo</label><input type="number" id="goalTarget" class="input" required step="0.01" min="1" value="' + (existingGoal ? existingGoal.targetAmount : "") + '" /></div>' +
      '<div class="form-group"><label for="goalCurrent">Valor Já Guardado</label><input type="number" id="goalCurrent" class="input" step="0.01" min="0" value="' + (existingGoal ? existingGoal.currentAmount : 0) + '" /></div>' +
      '<div class="form-group"><label for="goalDeadline">Data Alvo</label><input type="date" id="goalDeadline" class="input" required value="' + (existingGoal ? existingGoal.deadline : FD.shiftMonthKey(FD.getCurrentMonthKey(), 12) + "-15") + '" /></div>' +
      '<div class="form-group"><label for="goalPriority">Prioridade</label><select id="goalPriority" class="select"><option value="Alta">Alta</option><option value="Média">Média</option><option value="Baixa">Baixa</option></select></div>' +
      '<div class="form-group"><label for="goalIcon">Ícone</label><select id="goalIcon" class="select">' +
      icons.map(function (ic) { return '<option value="' + ic + '"' + (existingGoal && existingGoal.icon === ic ? " selected" : "") + '>' + ic + '</option>'; }).join("") +
      '</select></div>' +
      '<div class="form-group"><label for="goalColor">Cor</label><input type="color" id="goalColor" class="input" style="height:40px;padding:4px;" value="' + (existingGoal ? existingGoal.color : "#0f766e") + '" /></div>' +
      '<div class="form-actions form-span-2"><button type="button" class="btn btn-outline" id="cancelModalBtn">Cancelar</button><button type="submit" class="btn btn-primary">' + (isEdit ? "Salvar Meta" : "Criar Meta") + '</button></div>' +
      '</form>';

    openModal(isEdit ? "Editar Meta" : "Nova Meta Financeira", html, function (body) {
      if (existingGoal && existingGoal.priority) body.querySelector("#goalPriority").value = existingGoal.priority;
      body.querySelector("#cancelModalBtn").addEventListener("click", closeModal);
      body.querySelector("#goalForm").addEventListener("submit", function (e) {
        e.preventDefault();
        const data = {
          name: body.querySelector("#goalName").value.trim(),
          targetAmount: parseFloat(body.querySelector("#goalTarget").value) || 0,
          currentAmount: parseFloat(body.querySelector("#goalCurrent").value) || 0,
          deadline: body.querySelector("#goalDeadline").value,
          priority: body.querySelector("#goalPriority").value,
          icon: body.querySelector("#goalIcon").value,
          color: body.querySelector("#goalColor").value
        };
        if (!data.name || data.targetAmount <= 0) return;
        if (isEdit) {
          Object.assign(existingGoal, data);
          toast("Meta atualizada!");
        } else {
          profile.goals.push(Object.assign({ id: FD.uid("goal") }, data));
          toast("Nova meta criada!");
        }
        persist();
        closeModal();
        renderAll();
      });
    });
  }

  function openGoalDepositModal(goal) {
    const html =
      '<form id="depositForm" class="form-grid-2">' +
      '<div class="form-group form-span-2"><p class="text-muted">Meta: <strong>' + FD.escapeHtml(goal.icon + " " + goal.name) + '</strong> • Atual: <strong>' + fmtMoney(goal.currentAmount) + '</strong> / ' + fmtMoney(goal.targetAmount) + '</p></div>' +
      '<div class="form-group"><label for="depAction">Operação</label><select id="depAction" class="select"><option value="add">Adicionar Aporte (+)</option><option value="sub">Resgatar Valor (-)</option></select></div>' +
      '<div class="form-group"><label for="depAmount">Valor</label><input type="number" id="depAmount" class="input" required step="0.01" min="0.01" placeholder="0,00" /></div>' +
      '<div class="form-actions form-span-2"><button type="button" class="btn btn-outline" id="cancelModalBtn">Cancelar</button><button type="submit" class="btn btn-primary">Confirmar</button></div>' +
      '</form>';

    openModal("Aportar / Resgatar na Meta", html, function (body) {
      body.querySelector("#cancelModalBtn").addEventListener("click", closeModal);
      body.querySelector("#depositForm").addEventListener("submit", function (e) {
        e.preventDefault();
        const op = body.querySelector("#depAction").value;
        const val = parseFloat(body.querySelector("#depAmount").value);
        if (isNaN(val) || val <= 0) return;
        if (op === "add") {
          goal.currentAmount = (Number(goal.currentAmount) || 0) + val;
          toast("Aporte de " + fmtMoney(val) + " registrado na meta!");
        } else {
          goal.currentAmount = Math.max(0, (Number(goal.currentAmount) || 0) - val);
          toast("Resgate de " + fmtMoney(val) + " aplicado.");
        }
        persist();
        closeModal();
        renderAll();
      });
    });
  }

  /* ========================================================================
     VIEW 5B: DESPERDÍCIOS & ECONOMIA (RADAR + SIMULADOR)
     ======================================================================== */
  function getWasteAnalysis(profile, monthKey) {
    const expenses = profile.transactions.filter(function (tx) {
      return tx.type === "expense" && tx.date && tx.date.slice(0, 7) === monthKey;
    });
    const totals = { essential: 0, lifestyle: 0, waste: 0, total: 0 };
    const counts = { essential: 0, lifestyle: 0, waste: 0 };
    const reducibleByCat = Object.create(null);

    const classified = expenses.map(function (tx) {
      const cls = FD.classifyExpense(profile, tx);
      const amt = Number(tx.amount) || 0;
      totals[cls] += amt;
      totals.total += amt;
      counts[cls] += 1;
      if (cls === "waste" || cls === "lifestyle") {
        const cid = tx.categoryId || "cat-outros-desp";
        reducibleByCat[cid] = (reducibleByCat[cid] || 0) + amt;
      }
      return { tx: tx, cls: cls };
    }).sort(function (a, b) {
      return (Number(b.tx.amount) || 0) - (Number(a.tx.amount) || 0);
    });

    return { totals: totals, counts: counts, classified: classified, reducibleByCat: reducibleByCat };
  }

  function updateWasteSimulation() {
    const profile = getActiveProfile();
    const analysis = getWasteAnalysis(profile, state.selectedMonth);
    const catMap = getCategoryMap(profile);

    let monthlySaved = 0;
    Object.keys(analysis.reducibleByCat).forEach(function (cid) {
      const spent = analysis.reducibleByCat[cid];
      const cutPct = Number(state.simCuts[cid]) || 0;
      const saved = (spent * cutPct) / 100;
      monthlySaved += saved;

      const labelEl = document.getElementById("sim-lbl-" + cid);
      if (labelEl) {
        labelEl.textContent = "-" + cutPct + "% (" + fmtMoney(saved) + "/mês)";
      }
    });

    const yearlySaved = monthlySaved * 12;
    const monthlyRate = Math.pow(1 + 0.105, 1 / 12) - 1;
    let compounded12m = 0;
    for (let m = 0; m < 12; m++) {
      compounded12m = (compounded12m + monthlySaved) * (1 + monthlyRate);
    }

    const resEl = document.getElementById("wasteSimResult");
    if (resEl) {
      resEl.innerHTML =
        '<div><small>Economia Mensal Simulada</small><strong class="sensitive">' + fmtMoney(monthlySaved) + '</strong></div>' +
        '<div><small>Acumulado em 12 Meses</small><strong class="sensitive">' + fmtMoney(yearlySaved) + '</strong></div>' +
        '<div><small>Rendendo no Cofre (10,5% a.a.)</small><strong class="sensitive">' + fmtMoney(compounded12m) + '</strong></div>' +
        '<button type="button" class="btn btn-sm" style="background:#ffffff;color:#0f766e;" data-view-jump="vault">Guardar no Cofre →</button>';
    }
  }

  function renderWasteSavingsView() {
    const profile = getActiveProfile();
    const summary = FD.computeMonthSummary(profile, state.selectedMonth);
    const analysis = getWasteAnalysis(profile, state.selectedMonth);
    const catMap = getCategoryMap(profile);
    const tot = analysis.totals;
    const incomeBase = summary.income > 0 ? summary.income : Math.max(tot.total, 1);

    const wastePctInc = (tot.waste / incomeBase) * 100;
    const lifePctInc = (tot.lifestyle / incomeBase) * 100;
    const essPctInc = (tot.essential / incomeBase) * 100;
    const annualPotential = (tot.waste * 0.5 + tot.lifestyle * 0.15) * 12;

    // 1. KPI Grid
    document.getElementById("wasteKpiGrid").innerHTML =
      '<div class="rc-kpi-card"><span class="rc-kpi-label">Desperdícios / Supérfluos</span><span class="rc-kpi-value rc-danger sensitive">' + fmtMoney(tot.waste) + '</span><span class="rc-kpi-sub">' + analysis.counts.waste + ' lançamentos • ' + wastePctInc.toFixed(1).replace(".", ",") + '% da renda</span></div>' +
      '<div class="rc-kpi-card"><span class="rc-kpi-label">Estilo de Vida</span><span class="rc-kpi-value rc-warning sensitive">' + fmtMoney(tot.lifestyle) + '</span><span class="rc-kpi-sub">' + analysis.counts.lifestyle + ' lançamentos • ' + lifePctInc.toFixed(1).replace(".", ",") + '% da renda</span></div>' +
      '<div class="rc-kpi-card"><span class="rc-kpi-label">Gastos Essenciais</span><span class="rc-kpi-value rc-primary sensitive">' + fmtMoney(tot.essential) + '</span><span class="rc-kpi-sub">' + analysis.counts.essential + ' lançamentos • ' + essPctInc.toFixed(1).replace(".", ",") + '% da renda</span></div>' +
      '<div class="rc-kpi-card"><span class="rc-kpi-label">Potencial de Economia / Ano</span><span class="rc-kpi-value rc-success sensitive">' + fmtMoney(annualPotential) + '</span><span class="rc-kpi-sub">Cortando 50% dos desperdícios + 15% estilo de vida</span></div>';

    // 2. 50/30/20 Comparison Bars
    const barsEl = document.getElementById("wasteBarsContainer");
    const barRows = [
      { label: "Essenciais (Ideal: até 50% da renda)", val: tot.essential, pct: essPctInc, color: "#0f766e", target: 50 },
      { label: "Estilo de Vida (Ideal: até 30% da renda)", val: tot.lifestyle, pct: lifePctInc, color: "#d97706", target: 30 },
      { label: "Desperdícios / Supérfluos (Ideal: < 5%)", val: tot.waste, pct: wastePctInc, color: "#dc2626", target: 5 },
      { label: "Economia / Investimentos (Ideal: ≥ 20%)", val: Math.max(0, summary.net), pct: Math.max(0, summary.savingsRate), color: "#059669", target: 20 }
    ];
    barsEl.innerHTML = barRows.map(function (r) {
      return (
        '<div class="rc-bar-row">' +
        '<div class="rc-bar-header"><span>' + r.label + '</span><strong class="tabular sensitive">' + fmtMoney(r.val) + ' (' + r.pct.toFixed(1).replace(".", ",") + '%)</strong></div>' +
        '<div class="rc-bar-track"><div class="rc-bar-fill" style="width:' + Math.min(100, r.pct).toFixed(1) + '%;background:' + r.color + '"></div></div>' +
        '</div>'
      );
    }).join("");

    // 3. Insights
    const insights = [];
    if (tot.waste > 0) {
      insights.push({
        cls: "warn",
        text: "⚠️ <strong>Atenção aos supérfluos:</strong> Você acumulou " + fmtMoney(tot.waste) + " em gastos classificados como desperdício neste mês. Reduzir metade desse valor gera " + fmtMoney(tot.waste * 6) + " extras por ano."
      });
    } else {
      insights.push({
        cls: "success",
        text: "✅ <strong>Excelente disciplina!</strong> Nenhum gasto foi sinalizado como desperdício neste mês."
      });
    }
    if (essPctInc > 55) {
      insights.push({
        cls: "warn",
        text: "🏠 <strong>Custo fixo elevado:</strong> Seus gastos essenciais consomem " + essPctInc.toFixed(0) + "% da renda. Avalie renegociar contratos ou buscar fontes extras de receita."
      });
    } else {
      insights.push({
        cls: "",
        text: "💡 <strong>Dica prática:</strong> Use o simulador ao lado para testar pequenos cortes em categorias variáveis e direcionar a diferença para o <strong>Meu Cofre</strong>."
      });
    }
    document.getElementById("wasteInsightsList").innerHTML = insights.map(function (ins) {
      return '<div class="rc-insight-card ' + ins.cls + '">' + ins.text + '</div>';
    }).join("");

    // 4. Simulator Sliders
    const slidersEl = document.getElementById("wasteSlidersContainer");
    const catKeys = Object.keys(analysis.reducibleByCat).sort(function (a, b) {
      return analysis.reducibleByCat[b] - analysis.reducibleByCat[a];
    });

    if (catKeys.length === 0) {
      slidersEl.innerHTML = '<div class="empty-state" style="padding:24px 10px;"><strong>Sem despesas variáveis no mês</strong><p>Adicione despesas de lazer, compras ou alimentação para simular cortes.</p></div>';
    } else {
      slidersEl.innerHTML = catKeys.map(function (cid) {
        const cat = catMap[cid] || { name: "Outras Despesas", icon: "📌" };
        const spent = analysis.reducibleByCat[cid];
        if (state.simCuts[cid] == null) state.simCuts[cid] = 20;
        const cut = state.simCuts[cid];
        return (
          '<div class="rc-slider-item">' +
          '<div class="rc-bar-header">' +
          '<strong>' + cat.icon + ' ' + FD.escapeHtml(cat.name) + ' <span class="text-muted sensitive" style="font-weight:500;">(' + fmtMoney(spent) + ')</span></strong>' +
          '<span id="sim-lbl-' + cid + '" class="rc-success font-bold tabular sensitive">-' + cut + '% (' + fmtMoney((spent * cut) / 100) + '/mês)</span>' +
          '</div>' +
          '<input type="range" min="0" max="80" step="5" value="' + cut + '" data-sim-cat="' + cid + '" aria-label="Reduzir ' + FD.escapeHtml(cat.name) + '" />' +
          '</div>'
        );
      }).join("");
    }
    updateWasteSimulation();

    // 5. Classified Expense Table
    document.getElementById("wasteFilterClass").value = state.wasteFilterClass;
    const filtered = analysis.classified.filter(function (item) {
      return state.wasteFilterClass === "all" || item.cls === state.wasteFilterClass;
    });

    const wrap = document.getElementById("wasteTableWrap");
    if (filtered.length === 0) {
      wrap.innerHTML = '<div class="empty-state" style="padding:28px 12px;"><strong>Nenhuma despesa nessa classificação neste mês</strong></div>';
      return;
    }

    const badgeInfo = {
      waste: { cls: "rc-badge-waste", label: "🔥 Desperdício" },
      lifestyle: { cls: "rc-badge-lifestyle", label: "✨ Estilo de Vida" },
      essential: { cls: "rc-badge-essential", label: "🛡️ Essencial" }
    };

    wrap.innerHTML =
      '<table class="data-table"><thead><tr><th>Descrição</th><th>Categoria</th><th>Data</th><th>Classificação (clique p/ alterar)</th><th class="text-right">Valor</th></tr></thead><tbody>' +
      filtered.map(function (item) {
        const tx = item.tx;
        const cat = catMap[tx.categoryId] || { name: "Outros", icon: "📌", color: "#64748b" };
        const bi = badgeInfo[item.cls] || badgeInfo.lifestyle;
        return (
          '<tr>' +
          '<td><div class="tx-desc-cell"><span class="cat-icon-box" style="background:' + cat.color + '1f">' + cat.icon + '</span><div><span class="tx-title">' + FD.escapeHtml(tx.description) + '</span>' + (tx.notes ? '<span class="tx-sub">' + FD.escapeHtml(tx.notes) + '</span>' : '') + '</div></div></td>' +
          '<td>' + FD.escapeHtml(cat.name) + '</td>' +
          '<td class="tabular text-muted">' + FD.formatDateBR(tx.date) + '</td>' +
          '<td><button type="button" class="rc-badge ' + bi.cls + '" data-cycle-waste="' + tx.id + '" title="Clique para alternar classificação">' + bi.label + '</button></td>' +
          '<td class="text-right font-bold tabular sensitive text-danger">-' + fmtMoney(tx.amount) + '</td>' +
          '</tr>'
        );
      }).join("") +
      '</tbody></table>';
  }

  /* ========================================================================
     VIEW 5C: MEU COFRE (CAIXINHAS COM RENDIMENTO E HISTÓRICO)
     ======================================================================== */
  function renderVaultView() {
    const profile = getActiveProfile();
    if (!Array.isArray(profile.vaults)) profile.vaults = [];
    if (!Array.isArray(profile.vaultHistory)) profile.vaultHistory = [];

    let totalSaved = 0;
    let totalMonthlyYield = 0;
    let total12m = 0;

    profile.vaults.forEach(function (v) {
      const bal = Number(v.balance) || 0;
      const annual = (Number(v.annualRate) || 0) / 100;
      const mRate = Math.pow(1 + annual, 1 / 12) - 1;
      totalSaved += bal;
      totalMonthlyYield += bal * mRate;
      total12m += bal * (1 + annual);
    });

    // 1. KPIs
    document.getElementById("vaultKpiGrid").innerHTML =
      '<div class="rc-kpi-card"><span class="rc-kpi-label">Total Guardado no Cofre</span><span class="rc-kpi-value rc-success sensitive">' + fmtMoney(totalSaved) + '</span><span class="rc-kpi-sub">' + profile.vaults.length + ' caixinha(s) ativa(s)</span></div>' +
      '<div class="rc-kpi-card"><span class="rc-kpi-label">Rendimento Estimado / Mês</span><span class="rc-kpi-value rc-primary sensitive">+' + fmtMoney(totalMonthlyYield) + '</span><span class="rc-kpi-sub">Juros mensais equivalentes</span></div>' +
      '<div class="rc-kpi-card"><span class="rc-kpi-label">Projeção em 12 Meses</span><span class="rc-kpi-value sensitive">' + fmtMoney(total12m) + '</span><span class="rc-kpi-sub">Sem novos aportes (+' + fmtMoney(total12m - totalSaved) + ')</span></div>' +
      '<div class="rc-kpi-card"><span class="rc-kpi-label">Movimentações Registradas</span><span class="rc-kpi-value">' + profile.vaultHistory.length + '</span><span class="rc-kpi-sub">Depósitos e resgates no cofre</span></div>';

    // 2. Vault Cards Grid
    const grid = document.getElementById("vaultsGrid");
    if (profile.vaults.length === 0) {
      grid.innerHTML = '<div class="card empty-state" style="grid-column:1/-1;"><div class="empty-state-icon">🔐</div><strong>Seu cofre ainda está vazio</strong><p>Use o formulário acima para criar sua primeira caixinha com rendimento.</p></div>';
    } else {
      grid.innerHTML = profile.vaults.map(function (v) {
        const bal = Number(v.balance) || 0;
        const target = Number(v.target) || 0;
        const annual = Number(v.annualRate) || 0;
        const mRate = Math.pow(1 + annual / 100, 1 / 12) - 1;
        const monthlyGain = bal * mRate;
        const pct = target > 0 ? Math.min(100, (bal / target) * 100) : 100;

        return (
          '<article class="rc-vault-card">' +
          '<div class="account-card-stripe" style="background:' + (v.color || "#059669") + '"></div>' +
          '<div class="rc-vault-top">' +
          '<div><div class="account-name">' + (v.icon || "🔐") + ' ' + FD.escapeHtml(v.name) + '</div><div class="account-type-label">Rendimento: ' + annual.toFixed(2).replace(".", ",") + '% a.a.</div></div>' +
          '<div class="row-actions">' +
          '<button class="action-icon" data-vault-edit="' + v.id + '" title="Editar cofre"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>' +
          '<button class="action-icon danger" data-vault-delete="' + v.id + '" title="Excluir cofre"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg></button>' +
          '</div>' +
          '</div>' +
          '<div>' +
          '<div class="text-muted" style="font-size:11.5px;">Saldo Guardado</div>' +
          '<div class="rc-vault-amount sensitive">' + fmtMoney(bal) + '</div>' +
          '<div class="text-muted sensitive" style="font-size:12px;">Rende aprox. <strong>+' + fmtMoney(monthlyGain) + '/mês</strong></div>' +
          '</div>' +
          (target > 0
            ? '<div><div class="budget-meta" style="margin-bottom:5px;"><span>' + pct.toFixed(1).replace(".", ",") + '% do objetivo</span><span class="sensitive">Alvo: ' + fmtMoney(target) + '</span></div>' +
              '<div class="progress-track"><div class="progress-fill ok" style="width:' + pct.toFixed(1) + '%"></div></div></div>'
            : '<div class="text-muted" style="font-size:12px;">Sem limite máximo definido (acumulação livre)</div>') +
          '<div class="rc-vault-actions">' +
          '<button class="btn btn-primary btn-sm" style="flex:1;" data-vault-deposit="' + v.id + '">+ Guardar</button>' +
          '<button class="btn btn-outline btn-sm" style="flex:1;" data-vault-withdraw="' + v.id + '">- Resgatar</button>' +
          '</div>' +
          '</article>'
        );
      }).join("");
    }

    // 3. 12-month Compound Interest Projection Chart
    const projSeries = [];
    for (let m = 0; m <= 12; m += 2) {
      let valAtM = 0;
      profile.vaults.forEach(function (v) {
        const bal = Number(v.balance) || 0;
        const annual = (Number(v.annualRate) || 0) / 100;
        valAtM += bal * Math.pow(1 + annual, m / 12);
      });
      const mk = FD.shiftMonthKey(state.selectedMonth, m);
      projSeries.push({
        label: m === 0 ? "Hoje" : "+" + m + "m",
        fullLabel: m === 0 ? "Saldo Atual (" + FD.formatMonthTitle(mk) + ")" : "Projeção em " + FD.formatMonthTitle(mk),
        value: valAtM
      });
    }
    FC.renderWealthAreaChart(document.getElementById("chartVaultProjection"), projSeries, profile.currency);

    // 4. Vault History Table
    const histWrap = document.getElementById("vaultHistoryWrap");
    const vaultMap = Object.create(null);
    profile.vaults.forEach(function (v) { vaultMap[v.id] = v; });

    if (profile.vaultHistory.length === 0) {
      histWrap.innerHTML = '<div class="empty-state" style="padding:28px 12px;"><strong>Sem movimentações no cofre</strong><p>Faça um depósito ou resgate em qualquer caixinha para registrar aqui.</p></div>';
    } else {
      histWrap.innerHTML =
        '<table class="data-table"><thead><tr><th>Cofre</th><th>Observação</th><th>Data</th><th class="text-right">Valor</th></tr></thead><tbody>' +
        profile.vaultHistory.slice(0, 10).map(function (h) {
          const v = vaultMap[h.vaultId] || { icon: "🔐", name: "Cofre removido" };
          const isDep = h.type === "deposit";
          return (
            '<tr>' +
            '<td><strong>' + (v.icon || "🔐") + ' ' + FD.escapeHtml(v.name) + '</strong></td>' +
            '<td class="text-muted">' + FD.escapeHtml(h.note || (isDep ? "Depósito" : "Resgate")) + '</td>' +
            '<td class="tabular text-muted">' + FD.formatDateBR(h.date) + '</td>' +
            '<td class="text-right font-bold tabular sensitive ' + (isDep ? "text-success" : "text-danger") + '">' + (isDep ? "+" : "-") + fmtMoney(h.amount) + '</td>' +
            '</tr>'
          );
        }).join("") +
        '</tbody></table>';
    }
  }

  function openVaultOpModal(vault, mode) {
    const isDep = mode === "deposit";
    const html =
      '<form id="vaultOpForm" class="form-grid-2">' +
      '<div class="form-group form-span-2"><p class="text-muted">Cofre: <strong>' + (vault.icon || "🔐") + ' ' + FD.escapeHtml(vault.name) + '</strong> • Saldo atual: <strong>' + fmtMoney(vault.balance) + '</strong></p></div>' +
      '<div class="form-group"><label for="vOpAmt">Valor</label><input type="number" id="vOpAmt" class="input" required step="0.01" min="0.01" placeholder="0,00" /></div>' +
      '<div class="form-group"><label for="vOpDate">Data</label><input type="date" id="vOpDate" class="input" required value="' + FD.getTodayISO() + '" /></div>' +
      '<div class="form-group form-span-2"><label for="vOpNote">Descrição / Motivo</label><input type="text" id="vOpNote" class="input" placeholder="' + (isDep ? "Ex.: Economia do mês, 13º salário..." : "Ex.: Uso planejado, emergência...") + '" /></div>' +
      '<div class="form-actions form-span-2"><button type="button" class="btn btn-outline" id="cancelModalBtn">Cancelar</button><button type="submit" class="btn btn-primary">' + (isDep ? "Confirmar Depósito" : "Confirmar Resgate") + '</button></div>' +
      '</form>';

    openModal(isDep ? "Guardar no Cofre" : "Resgatar do Cofre", html, function (body) {
      body.querySelector("#cancelModalBtn").addEventListener("click", closeModal);
      body.querySelector("#vaultOpForm").addEventListener("submit", function (e) {
        e.preventDefault();
        const amt = parseFloat(body.querySelector("#vOpAmt").value);
        const date = body.querySelector("#vOpDate").value || FD.getTodayISO();
        const note = body.querySelector("#vOpNote").value.trim();
        if (isNaN(amt) || amt <= 0) return;
        if (!isDep && amt > (Number(vault.balance) || 0)) {
          toast("Valor maior que o saldo disponível neste cofre.", "warn");
          return;
        }
        vault.balance = isDep ? (Number(vault.balance) || 0) + amt : Math.max(0, (Number(vault.balance) || 0) - amt);
        const profile = getActiveProfile();
        if (!Array.isArray(profile.vaultHistory)) profile.vaultHistory = [];
        profile.vaultHistory.unshift({
          id: FD.uid("vh"),
          vaultId: vault.id,
          type: isDep ? "deposit" : "withdraw",
          amount: amt,
          date: date,
          note: note || (isDep ? "Depósito no cofre" : "Resgate do cofre")
        });
        persist();
        closeModal();
        toast((isDep ? "Guardado " : "Resgatado ") + fmtMoney(amt) + " em \"" + vault.name + "\"!");
        renderVaultView();
      });
    });
  }

  function openVaultEditModal(vault) {
    const html =
      '<form id="vaultEditForm" class="form-grid-2">' +
      '<div class="form-group form-span-2"><label for="veName">Nome do Cofre</label><input type="text" id="veName" class="input" required value="' + FD.escapeHtml(vault.name) + '" /></div>' +
      '<div class="form-group"><label for="veTarget">Objetivo (0 = livre)</label><input type="number" id="veTarget" class="input" step="0.01" min="0" value="' + (vault.target || 0) + '" /></div>' +
      '<div class="form-group"><label for="veRate">Rendimento (% a.a.)</label><input type="number" id="veRate" class="input" step="0.1" min="0" max="50" value="' + (vault.annualRate || 10.5) + '" /></div>' +
      '<div class="form-actions form-span-2"><button type="button" class="btn btn-outline" id="cancelModalBtn">Cancelar</button><button type="submit" class="btn btn-primary">Salvar Cofre</button></div>' +
      '</form>';

    openModal("Editar Caixinha do Cofre", html, function (body) {
      body.querySelector("#cancelModalBtn").addEventListener("click", closeModal);
      body.querySelector("#vaultEditForm").addEventListener("submit", function (e) {
        e.preventDefault();
        vault.name = body.querySelector("#veName").value.trim() || vault.name;
        vault.target = Math.max(0, parseFloat(body.querySelector("#veTarget").value) || 0);
        vault.annualRate = Math.max(0, Math.min(50, parseFloat(body.querySelector("#veRate").value) || 0));
        persist();
        closeModal();
        toast("Cofre atualizado!");
        renderVaultView();
      });
    });
  }

  /* ========================================================================
     VIEW 6: REPORTS & ANALYTICS
     ======================================================================== */
  function renderReportsView() {
    const profile = getActiveProfile();
    const health = FD.computeFinancialHealth(profile, state.selectedMonth);
    const curSum = FD.computeMonthSummary(profile, state.selectedMonth);
    const range = state.reportsRange;

    // 1. Health Gauge & Breakdown
    FC.renderHealthGauge(document.getElementById("chartHealthGauge"), health);
    document.getElementById("healthMetricsList").innerHTML =
      '<div class="health-metric-box"><span>Taxa de Poupança</span><strong>' + health.parts.savings + '/35 pts</strong></div>' +
      '<div class="health-metric-box"><span>Controle de Orçamento</span><strong>' + health.parts.budget + '/30 pts</strong></div>' +
      '<div class="health-metric-box"><span>Reserva de Liquidez</span><strong>' + health.parts.reserve + '/20 pts</strong></div>' +
      '<div class="health-metric-box"><span>Avanço nas Metas</span><strong>' + health.parts.goals + '/15 pts</strong></div>';

    // 2. Smart Insights
    const insights = [];
    const targetRate = Number(profile.savingsTarget) || 20;
    if (curSum.income > 0) {
      if (curSum.savingsRate >= targetRate) {
        insights.push({
          tone: "success",
          icon: "✅",
          title: "Meta de economia superada neste mês!",
          body: "Você economizou " + curSum.savingsRate.toFixed(1).replace(".", ",") + "% da sua renda, acima da sua meta pessoal de " + targetRate + "%."
        });
      } else if (curSum.savingsRate > 0) {
        insights.push({
          tone: "warn",
          icon: "💡",
          title: "Taxa de poupança abaixo da meta",
          body: "Sua economia atual está em " + curSum.savingsRate.toFixed(1).replace(".", ",") + "% contra a meta de " + targetRate + "%. Revise gastos variáveis para aproximar-se do alvo."
        });
      } else {
        insights.push({
          tone: "danger",
          icon: "⚠️",
          title: "Despesas superaram as receitas no mês",
          body: "Neste mês o saldo está negativo em " + fmtMoney(curSum.net) + ". Priorize despesas essenciais e verifique lançamentos pendentes."
        });
      }
    }

    // Over-budget categories insight
    const catMap = getCategoryMap(profile);
    const overBudgets = profile.budgets.filter(function (b) {
      return (curSum.byCategory[b.categoryId] || 0) > b.limit;
    });
    if (overBudgets.length > 0) {
      const names = overBudgets.map(function (b) { return (catMap[b.categoryId] || { name: "Categoria" }).name; }).join(", ");
      insights.push({
        tone: "danger",
        icon: "🚨",
        title: overBudgets.length + " categoria(s) acima do orçamento",
        body: "Os limites foram ultrapassados em: " + names + ". Considere redistribuir o orçamento ou conter novos gastos nessas áreas."
      });
    } else if (profile.budgets.length > 0) {
      insights.push({
        tone: "success",
        icon: "🛡️",
        title: "Todos os orçamentos sob controle",
        body: "Nenhuma das suas " + profile.budgets.length + " categorias orçadas ultrapassou o teto mensal definido."
      });
    }

    insights.push({
      tone: health.monthsCovered >= 6 ? "success" : "warn",
      icon: "🏦",
      title: "Cobertura patrimonial de " + health.monthsCovered.toFixed(1).replace(".", ",") + " meses",
      body: health.monthsCovered >= 6
        ? "Seu patrimônio atual cobre mais de 6 meses do seu padrão médio de despesas — excelente colchão de segurança."
        : "Especialistas recomendam manter ao menos 6 meses de custo de vida em reserva líquida para imprevistos."
    });

    document.getElementById("financialInsightsList").innerHTML = insights.map(function (ins) {
      return (
        '<div class="insight-item ' + ins.tone + '">' +
        '<div class="insight-icon">' + ins.icon + '</div>' +
        '<div class="insight-body"><strong>' + FD.escapeHtml(ins.title) + '</strong><p>' + FD.escapeHtml(ins.body) + '</p></div>' +
        '</div>'
      );
    }).join("");

    // 3. Savings Rate Chart across selected range
    const validMonths = [];
    const savingsSeries = [];
    for (let i = range - 1; i >= 0; i--) {
      const mk = FD.shiftMonthKey(state.selectedMonth, -i);
      validMonths.push(mk);
      const s = FD.computeMonthSummary(profile, mk);
      savingsSeries.push({
        label: FD.formatMonthShort(mk),
        fullLabel: FD.formatMonthTitle(mk),
        rate: s.savingsRate
      });
    }
    FC.renderSavingsRateChart(document.getElementById("chartSavingsRate"), savingsSeries, targetRate);

    // 4. Weekday Spend & Category Ranking across range
    const monthSet = new Set(validMonths);
    const weekdayNames = [
      { label: "Dom", fullLabel: "Domingo", total: 0, count: 0 },
      { label: "Seg", fullLabel: "Segunda-feira", total: 0, count: 0 },
      { label: "Ter", fullLabel: "Terça-feira", total: 0, count: 0 },
      { label: "Qua", fullLabel: "Quarta-feira", total: 0, count: 0 },
      { label: "Qui", fullLabel: "Quinta-feira", total: 0, count: 0 },
      { label: "Sex", fullLabel: "Sexta-feira", total: 0, count: 0 },
      { label: "Sáb", fullLabel: "Sábado", total: 0, count: 0 }
    ];
    const catTotals = Object.create(null);
    let totalRangeExpense = 0;

    profile.transactions.forEach(function (tx) {
      if (tx.type !== "expense" || !tx.date) return;
      if (!monthSet.has(tx.date.slice(0, 7))) return;
      const amt = Number(tx.amount) || 0;
      totalRangeExpense += amt;

      const d = new Date(tx.date + "T12:00:00");
      if (!isNaN(d.getTime())) {
        weekdayNames[d.getDay()].total += amt;
        weekdayNames[d.getDay()].count += 1;
      }

      const cid = tx.categoryId || "cat-outros-desp";
      if (!catTotals[cid]) catTotals[cid] = { total: 0, count: 0 };
      catTotals[cid].total += amt;
      catTotals[cid].count += 1;
    });

    FC.renderWeekdayChart(document.getElementById("chartWeekdaySpend"), weekdayNames, profile.currency);

    const ranking = Object.keys(catTotals).map(function (cid) {
      const cat = catMap[cid] || { name: "Outras Despesas", icon: "📌", color: "#64748b" };
      const tot = catTotals[cid].total;
      const cnt = catTotals[cid].count;
      return {
        name: cat.name,
        icon: cat.icon,
        color: cat.color,
        total: tot,
        count: cnt,
        avg: tot / Math.max(1, range),
        pct: totalRangeExpense > 0 ? (tot / totalRangeExpense) * 100 : 0
      };
    }).sort(function (a, b) { return b.total - a.total; });

    const rankWrap = document.getElementById("reportCategoryRanking");
    if (ranking.length === 0) {
      rankWrap.innerHTML = '<div class="empty-state"><strong>Sem despesas registradas no período selecionado</strong></div>';
    } else {
      rankWrap.innerHTML =
        '<table class="data-table"><thead><tr><th>Categoria</th><th class="text-right">Lançamentos</th><th class="text-right">Média Mensal</th><th class="text-right">Total no Período</th><th style="width:180px;">Participação</th></tr></thead><tbody>' +
        ranking.map(function (r) {
          return (
            '<tr>' +
            '<td><span class="cat-badge"><span class="cat-icon-box" style="background:' + r.color + '20;">' + r.icon + '</span>' + FD.escapeHtml(r.name) + '</span></td>' +
            '<td class="text-right tabular">' + r.count + '</td>' +
            '<td class="text-right tabular sensitive">' + fmtMoney(r.avg) + '</td>' +
            '<td class="text-right font-bold tabular sensitive">' + fmtMoney(r.total) + '</td>' +
            '<td><div style="display:flex;align-items:center;gap:8px;"><div class="progress-track"><div class="progress-fill" style="width:' + r.pct.toFixed(1) + '%;background:' + r.color + '"></div></div><span class="tabular" style="min-width:40px;text-align:right;font-size:12px;">' + r.pct.toFixed(1).replace(".", ",") + '%</span></div></td>' +
            '</tr>'
          );
        }).join("") +
        '</tbody></table>';
    }
  }

  /* ========================================================================
     VIEW 7: PROFILE & SETTINGS
     ======================================================================== */
  function renderProfileView() {
    const profile = getActiveProfile();
    renderAvatarInto(document.getElementById("profileHeroAvatar"), profile);

    // Color swatches
    const swatchEl = document.getElementById("avatarColorSwatches");
    swatchEl.innerHTML = FD.AVATAR_GRADIENTS.map(function (grad, idx) {
      const isAct = !profile.avatarDataUrl && profile.avatarColor === grad;
      return '<button type="button" class="color-swatch ' + (isAct ? "active" : "") + '" data-avatar-grad="' + idx + '" style="background:' + grad + '" title="Escolher cor do avatar"></button>';
    }).join("");

    document.getElementById("profileHeroName").textContent = profile.name;
    document.getElementById("profileHeroEmail").textContent = profile.email || "E-mail não informado";
    document.getElementById("profileHeroBadges").innerHTML =
      '<span class="pill pill-info">' + FD.escapeHtml(profile.role || "Pessoal") + '</span>' +
      '<span class="pill pill-success">Meta: ' + (profile.savingsTarget || 20) + '%/mês</span>' +
      '<span class="pill pill-neutral">' + FD.escapeHtml(profile.currency || "BRL") + '</span>';

    document.getElementById("profileQuickStats").innerHTML =
      '<div class="profile-stat-cell"><strong>' + profile.transactions.length + '</strong><span>Lançamentos</span></div>' +
      '<div class="profile-stat-cell"><strong>' + profile.accounts.length + '</strong><span>Contas</span></div>' +
      '<div class="profile-stat-cell"><strong>' + profile.goals.length + '</strong><span>Metas</span></div>';

    // Fill Edit Form
    document.getElementById("profName").value = profile.name || "";
    document.getElementById("profEmail").value = profile.email || "";
    document.getElementById("profRole").value = profile.role || "";
    document.getElementById("profCurrency").value = profile.currency || "BRL";
    document.getElementById("profMonthlyIncome").value = profile.monthlyIncome || 0;
    document.getElementById("profSavingsTarget").value = profile.savingsTarget || 20;
    document.getElementById("profBio").value = profile.bio || "";

    // Profiles Manager List
    const profList = document.getElementById("profilesManagerList");
    profList.innerHTML = state.store.profiles.map(function (p) {
      const isAct = p.id === profile.id;
      const nw = FD.computeTotalNetWorth(p);
      return (
        '<div class="profile-list-item ' + (isAct ? "active" : "") + '">' +
        '<div class="avatar avatar-md" style="background:' + (p.avatarDataUrl ? "transparent" : (p.avatarColor || FD.AVATAR_GRADIENTS[0])) + '">' +
        (p.avatarDataUrl ? '<img src="' + p.avatarDataUrl + '" alt="" />' : FD.getInitials(p.name)) +
        '</div>' +
        '<div class="profile-list-meta">' +
        '<strong>' + FD.escapeHtml(p.name) + (isAct ? ' <span class="pill pill-success" style="margin-left:4px;">Ativo</span>' : '') + '</strong>' +
        '<small class="sensitive">' + FD.escapeHtml(p.role || "Pessoal") + ' • Patrimônio: ' + FD.formatCurrency(nw, p.currency) + '</small>' +
        '</div>' +
        '<div class="row-actions">' +
        (!isAct ? '<button class="btn btn-outline btn-sm" data-activate-profile="' + p.id + '">Ativar</button>' : '') +
        '<button type="button" class="btn btn-danger-outline btn-sm" data-delete-profile="' + p.id + '" title="Excluir perfil">Excluir</button>' +
        '</div>' +
        '</div>'
      );
    }).join("");

    // Categories Manager Grid
    const catGrid = document.getElementById("categoriesManagerGrid");
    catGrid.innerHTML = profile.categories.map(function (c) {
      const badge = c.type === "income" ? '<span style="color:var(--success);font-size:10px;font-weight:700;">REC</span>' : '<span style="color:var(--danger);font-size:10px;font-weight:700;">DESP</span>';
      return (
        '<div class="cat-chip">' +
        '<span class="legend-dot" style="background:' + c.color + ';border-radius:50%;"></span>' +
        '<span>' + c.icon + ' ' + FD.escapeHtml(c.name) + '</span>' +
        badge +
        '<button type="button" class="cat-chip-del" data-delete-cat="' + c.id + '" title="Remover categoria">&times;</button>' +
        '</div>'
      );
    }).join("");
  }

  function openNewProfileModal() {
    const html =
      '<form id="newProfileForm" class="form-grid-2">' +
      '<div class="form-group form-span-2"><label for="npName">Nome do Perfil</label><input type="text" id="npName" class="input" required placeholder="Ex.: Finanças da Família, Empresa MEI..." /></div>' +
      '<div class="form-group"><label for="npEmail">E-mail (opcional)</label><input type="email" id="npEmail" class="input" placeholder="email@exemplo.com" /></div>' +
      '<div class="form-group"><label for="npRole">Tipo / Ocupação</label><input type="text" id="npRole" class="input" placeholder="Ex.: Família, Pessoal, MEI" value="Perfil Pessoal" /></div>' +
      '<div class="form-group"><label for="npCurrency">Moeda</label><select id="npCurrency" class="select"><option value="BRL">Real (R$)</option><option value="USD">Dólar (US$)</option><option value="EUR">Euro (€)</option><option value="GBP">Libra (£)</option></select></div>' +
      '<div class="form-group"><label for="npSavings">Meta de Poupança (%)</label><input type="number" id="npSavings" class="input" min="1" max="90" value="20" /></div>' +
      '<div class="form-group form-span-2"><label style="display:flex;align-items:center;gap:8px;cursor:pointer;"><input type="checkbox" id="npWithDemo" /> Iniciar preenchido com dados de exemplo</label></div>' +
      '<div class="form-actions form-span-2"><button type="button" class="btn btn-outline" id="cancelModalBtn">Cancelar</button><button type="submit" class="btn btn-primary">Criar e Ativar Perfil</button></div>' +
      '</form>';

    openModal("Criar Novo Perfil de Usuário", html, function (body) {
      body.querySelector("#cancelModalBtn").addEventListener("click", closeModal);
      body.querySelector("#newProfileForm").addEventListener("submit", function (e) {
        e.preventDefault();
        const meta = {
          name: body.querySelector("#npName").value.trim(),
          email: body.querySelector("#npEmail").value.trim(),
          role: body.querySelector("#npRole").value.trim(),
          currency: body.querySelector("#npCurrency").value,
          savingsTarget: parseInt(body.querySelector("#npSavings").value, 10) || 20,
          avatarColor: FD.AVATAR_GRADIENTS[state.store.profiles.length % FD.AVATAR_GRADIENTS.length]
        };
        if (!meta.name) return;
        const withDemo = body.querySelector("#npWithDemo").checked;
        const created = withDemo ? FD.createDemoProfileData(meta) : FD.createEmptyProfileData(meta);
        state.store.profiles.push(created);
        state.store.activeProfileId = created.id;
        persist();
        closeModal();
        toast("Perfil \"" + created.name + "\" criado e ativado!");
        renderAll();
      });
    });
  }

  function openNewCategoryModal() {
    const profile = getActiveProfile();
    const icons = ["🛒", "🍽️", "🏠", "🚗", "🏥", "📚", "🎬", "🛍️", "📱", "🐾", "🎁", "💼", "💻", "📈", "💰", "⚡", "🏋️"];
    const html =
      '<form id="newCatForm" class="form-grid-2">' +
      '<div class="form-group form-span-2"><label for="ncName">Nome da Categoria</label><input type="text" id="ncName" class="input" required placeholder="Ex.: Pets, Academia, Dividendos..." /></div>' +
      '<div class="form-group"><label for="ncType">Tipo</label><select id="ncType" class="select"><option value="expense">Despesa</option><option value="income">Receita</option></select></div>' +
      '<div class="form-group"><label for="ncIcon">Ícone</label><select id="ncIcon" class="select">' + icons.map(function (i) { return '<option value="' + i + '">' + i + '</option>'; }).join("") + '</select></div>' +
      '<div class="form-group form-span-2"><label for="ncColor">Cor</label><input type="color" id="ncColor" class="input" style="height:40px;padding:4px;" value="#0f766e" /></div>' +
      '<div class="form-actions form-span-2"><button type="button" class="btn btn-outline" id="cancelModalBtn">Cancelar</button><button type="submit" class="btn btn-primary">Adicionar Categoria</button></div>' +
      '</form>';

    openModal("Nova Categoria", html, function (body) {
      body.querySelector("#cancelModalBtn").addEventListener("click", closeModal);
      body.querySelector("#newCatForm").addEventListener("submit", function (e) {
        e.preventDefault();
        const name = body.querySelector("#ncName").value.trim();
        if (!name) return;
        profile.categories.push({
          id: FD.uid("cat"),
          name: name,
          type: body.querySelector("#ncType").value,
          icon: body.querySelector("#ncIcon").value,
          color: body.querySelector("#ncColor").value
        });
        persist();
        closeModal();
        toast("Categoria \"" + name + "\" adicionada!");
        renderAll();
      });
    });
  }

  function handleAvatarUpload(file) {
    if (!file || !file.type.startsWith("image/")) {
      toast("Selecione um arquivo de imagem válido.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = function (ev) {
      const img = new Image();
      img.onload = function () {
        const size = 180;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        getActiveProfile().avatarDataUrl = dataUrl;
        if (window.FinanceAuth) window.FinanceAuth.updateSessionProfile({ photo: dataUrl });
        persist();
        toast("Foto de perfil atualizada!");
        renderAll();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  /* ========================================================================
     EVENT BINDINGS
     ======================================================================== */
  function bindEvents() {
    // Sidebar navigation
    document.querySelectorAll(".nav-item").forEach(function (btn) {
      btn.addEventListener("click", function () {
        navigateTo(btn.getAttribute("data-view"));
      });
    });

    // Mobile sidebar open/close
    document.getElementById("openSidebarBtn").addEventListener("click", openSidebarMobile);
    document.getElementById("closeSidebarBtn").addEventListener("click", closeSidebarMobile);
    document.getElementById("sidebarBackdrop").addEventListener("click", closeSidebarMobile);

    // Sidebar profile card jump
    document.getElementById("sidebarProfileCard").addEventListener("click", function () {
      navigateTo("profile");
    });

    // Global [data-view-jump] links
    document.addEventListener("click", function (e) {
      const jumper = e.target.closest("[data-view-jump]");
      if (jumper) {
        navigateTo(jumper.getAttribute("data-view-jump"));
      }
    });

    // Month switcher
    document.getElementById("prevMonthBtn").addEventListener("click", function () {
      state.selectedMonth = FD.shiftMonthKey(state.selectedMonth, -1);
      renderAll();
    });
    document.getElementById("nextMonthBtn").addEventListener("click", function () {
      state.selectedMonth = FD.shiftMonthKey(state.selectedMonth, 1);
      renderAll();
    });
    document.getElementById("currentMonthBtn").addEventListener("click", function () {
      state.selectedMonth = FD.getCurrentMonthKey();
      renderAll();
    });

    // Profile Switcher Dropdown
    const profBtn = document.getElementById("profileSwitcherBtn");
    const profDd = document.getElementById("profileDropdown");
    profBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      profDd.hidden = !profDd.hidden;
    });
    document.addEventListener("click", function (e) {
      if (!profDd.hidden && !profDd.contains(e.target) && e.target !== profBtn) {
        profDd.hidden = true;
      }
    });
    profDd.addEventListener("click", function (e) {
      const sw = e.target.closest("[data-switch-profile]");
      if (sw) {
        state.store.activeProfileId = sw.getAttribute("data-switch-profile");
        persist();
        profDd.hidden = true;
        toast("Perfil alternado para " + getActiveProfile().name);
        renderAll();
        return;
      }
      const act = e.target.closest("[data-dropdown-action]");
      if (act) {
        profDd.hidden = true;
        if (act.getAttribute("data-dropdown-action") === "new-profile") openNewProfileModal();
        else navigateTo("profile");
      }
    });

    // Theme & Privacy
    document.getElementById("themeToggleBtn").addEventListener("click", function () {
      state.store.preferences.theme = state.store.preferences.theme === "dark" ? "light" : "dark";
      persist();
      renderAll();
    });
    document.getElementById("privacyToggleBtn").addEventListener("click", function () {
      state.store.preferences.privacyMode = !state.store.preferences.privacyMode;
      persist();
      applyPreferences();
      toast(state.store.preferences.privacyMode ? "Modo privacidade ativado (valores ocultos)" : "Modo privacidade desativado");
    });

    // Quick Add Transaction
    document.getElementById("quickAddTxBtn").addEventListener("click", function () { openTransactionModal(); });
    document.getElementById("addTxBtnInline").addEventListener("click", function () { openTransactionModal(); });

    // Dashboard Cashflow Range Toggle
    document.getElementById("cashflowRangeControl").addEventListener("click", function (e) {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.cashflowMonths = Number(btn.getAttribute("data-months")) || 6;
      this.querySelectorAll(".seg-btn").forEach(function (b) { b.classList.toggle("active", b === btn); });
      renderDashboard();
    });

    // Transactions Filters
    document.getElementById("txSearchInput").addEventListener("input", function (e) {
      state.txFilters.search = e.target.value;
      renderTransactionsView();
    });
    document.getElementById("txFilterType").addEventListener("change", function (e) {
      state.txFilters.type = e.target.value;
      renderTransactionsView();
    });
    document.getElementById("txFilterCategory").addEventListener("change", function (e) {
      state.txFilters.category = e.target.value;
      renderTransactionsView();
    });
    document.getElementById("txFilterAccount").addEventListener("change", function (e) {
      state.txFilters.account = e.target.value;
      renderTransactionsView();
    });
    document.getElementById("txFilterStatus").addEventListener("change", function (e) {
      state.txFilters.status = e.target.value;
      renderTransactionsView();
    });
    document.getElementById("txFilterScope").addEventListener("change", function (e) {
      state.txFilters.scope = e.target.value;
      renderTransactionsView();
    });
    document.getElementById("exportCsvBtn").addEventListener("click", function () {
      const list = getFilteredTransactions();
      if (list.length === 0) {
        toast("Não há lançamentos filtrados para exportar.", "warn");
        return;
      }
      FD.exportTransactionsToCSV(getActiveProfile(), list);
      toast("Arquivo CSV exportado com sucesso!");
    });

    // Delegated Actions in Transactions Table
    document.getElementById("transactionsTableWrap").addEventListener("click", function (e) {
      const profile = getActiveProfile();
      const tog = e.target.closest("[data-toggle-status]");
      if (tog) {
        const tx = profile.transactions.find(function (t) { return t.id === tog.getAttribute("data-toggle-status"); });
        if (tx) {
          tx.status = tx.status === "paid" ? "pending" : "paid";
          persist();
          toast(tx.status === "paid" ? "Marcado como pago!" : "Marcado como pendente.");
          renderAll();
        }
        return;
      }
      const ed = e.target.closest("[data-edit-tx]");
      if (ed) {
        const tx = profile.transactions.find(function (t) { return t.id === ed.getAttribute("data-edit-tx"); });
        if (tx) openTransactionModal(tx);
        return;
      }
      const del = e.target.closest("[data-delete-tx]");
      if (del) {
        const id = del.getAttribute("data-delete-tx");
        if (window.confirm("Deseja realmente excluir este lançamento?")) {
          profile.transactions = profile.transactions.filter(function (t) { return t.id !== id; });
          persist();
          toast("Lançamento excluído.");
          renderAll();
        }
      }
    });

    // Accounts actions
    document.getElementById("addAccountBtn").addEventListener("click", function () { openAccountModal(); });
    document.getElementById("quickTransferBtn").addEventListener("click", function () { openTransactionModal(null, "transfer"); });
    document.getElementById("accountsGrid").addEventListener("click", function (e) {
      const profile = getActiveProfile();
      const ed = e.target.closest("[data-edit-account]");
      if (ed) {
        const acc = profile.accounts.find(function (a) { return a.id === ed.getAttribute("data-edit-account"); });
        if (acc) openAccountModal(acc);
        return;
      }
      const del = e.target.closest("[data-delete-account]");
      if (del) {
        const id = del.getAttribute("data-delete-account");
        if (window.confirm("Excluir esta conta? Os lançamentos vinculados permanecerão no histórico.")) {
          profile.accounts = profile.accounts.filter(function (a) { return a.id !== id; });
          persist();
          toast("Conta removida.");
          renderAll();
        }
      }
    });

    // Budgets actions
    document.getElementById("addBudgetBtn").addEventListener("click", function () { openBudgetModal(); });
    document.getElementById("budgetsList").addEventListener("click", function (e) {
      const profile = getActiveProfile();
      const ed = e.target.closest("[data-edit-budget]");
      if (ed) {
        const b = profile.budgets.find(function (x) { return x.id === ed.getAttribute("data-edit-budget"); });
        if (b) openBudgetModal(b);
        return;
      }
      const del = e.target.closest("[data-delete-budget]");
      if (del) {
        const id = del.getAttribute("data-delete-budget");
        profile.budgets = profile.budgets.filter(function (x) { return x.id !== id; });
        persist();
        toast("Orçamento removido.");
        renderAll();
      }
    });

    // Goals actions
    document.getElementById("addGoalBtn").addEventListener("click", function () { openGoalModal(); });
    document.getElementById("goalsGrid").addEventListener("click", function (e) {
      const profile = getActiveProfile();
      const dep = e.target.closest("[data-deposit-goal]");
      if (dep) {
        const g = profile.goals.find(function (x) { return x.id === dep.getAttribute("data-deposit-goal"); });
        if (g) openGoalDepositModal(g);
        return;
      }
      const ed = e.target.closest("[data-edit-goal]");
      if (ed) {
        const g = profile.goals.find(function (x) { return x.id === ed.getAttribute("data-edit-goal"); });
        if (g) openGoalModal(g);
        return;
      }
      const del = e.target.closest("[data-delete-goal]");
      if (del) {
        const id = del.getAttribute("data-delete-goal");
        if (window.confirm("Deseja excluir esta meta financeira?")) {
          profile.goals = profile.goals.filter(function (x) { return x.id !== id; });
          persist();
          toast("Meta excluída.");
          renderAll();
        }
      }
    });

    // Reports actions
    document.getElementById("reportsRangeControl").addEventListener("click", function (e) {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.reportsRange = Number(btn.getAttribute("data-range")) || 6;
      this.querySelectorAll(".seg-btn").forEach(function (b) { b.classList.toggle("active", b === btn); });
      renderReportsView();
    });
    document.getElementById("printReportBtn").addEventListener("click", function () {
      window.print();
    });

    // Profile actions
    document.getElementById("avatarUploadInput").addEventListener("change", function (e) {
      if (e.target.files && e.target.files[0]) {
        handleAvatarUpload(e.target.files[0]);
        e.target.value = "";
      }
    });
    document.getElementById("removeAvatarBtn").addEventListener("click", function () {
      getActiveProfile().avatarDataUrl = "";
      if (window.FinanceAuth) window.FinanceAuth.updateSessionProfile({ photo: "" });
      persist();
      toast("Avatar redefinido para iniciais.");
      renderAll();
    });
    document.getElementById("avatarColorSwatches").addEventListener("click", function (e) {
      const sw = e.target.closest("[data-avatar-grad]");
      if (!sw) return;
      const idx = Number(sw.getAttribute("data-avatar-grad"));
      const profile = getActiveProfile();
      profile.avatarDataUrl = "";
      profile.avatarColor = FD.AVATAR_GRADIENTS[idx] || FD.AVATAR_GRADIENTS[0];
      persist();
      renderAll();
    });
    document.getElementById("profileEditForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const profile = getActiveProfile();
      profile.name = document.getElementById("profName").value.trim() || profile.name;
      profile.email = document.getElementById("profEmail").value.trim();
      profile.role = document.getElementById("profRole").value.trim();
      profile.currency = document.getElementById("profCurrency").value;
      profile.monthlyIncome = parseFloat(document.getElementById("profMonthlyIncome").value) || 0;
      profile.savingsTarget = Math.max(1, Math.min(90, parseInt(document.getElementById("profSavingsTarget").value, 10) || 20));
      profile.bio = document.getElementById("profBio").value.trim();
      if (window.FinanceAuth) {
        window.FinanceAuth.updateSessionProfile({ name: profile.name, email: profile.email, photo: profile.avatarDataUrl || "" });
      }
      persist();
      toast("Perfil salvo com sucesso!");
      renderAll();
    });

    document.getElementById("newProfileBtn").addEventListener("click", openNewProfileModal);
    document.getElementById("deleteActiveProfileBtn").addEventListener("click", function () {
      requestDeleteProfile(getActiveProfile().id);
    });
    document.getElementById("deleteLoginAccountBtn").addEventListener("click", function () {
      openConfirmModal(
        "Excluir Conta de Acesso",
        "Deseja excluir sua conta de login cadastrada neste navegador e sair do painel? Você poderá criar uma nova conta em seguida.",
        "Excluir Conta e Sair",
        function () {
          if (window.FinanceAuth && typeof window.FinanceAuth.deleteCurrentAccount === "function") {
            window.FinanceAuth.deleteCurrentAccount();
            toast("Conta de acesso excluída.");
          }
        }
      );
    });
    document.getElementById("profilesManagerList").addEventListener("click", function (e) {
      const act = e.target.closest("[data-activate-profile]");
      if (act) {
        state.store.activeProfileId = act.getAttribute("data-activate-profile");
        persist();
        toast("Perfil ativado: " + getActiveProfile().name);
        renderAll();
        return;
      }
      const del = e.target.closest("[data-delete-profile]");
      if (del) {
        requestDeleteProfile(del.getAttribute("data-delete-profile"));
      }
    });

    document.getElementById("addCategoryBtn").addEventListener("click", openNewCategoryModal);
    document.getElementById("categoriesManagerGrid").addEventListener("click", function (e) {
      const del = e.target.closest("[data-delete-cat]");
      if (!del) return;
      const id = del.getAttribute("data-delete-cat");
      const profile = getActiveProfile();
      if (profile.categories.length <= 2) {
        toast("Mantenha ao menos duas categorias cadastradas.", "warn");
        return;
      }
      profile.categories = profile.categories.filter(function (c) { return c.id !== id; });
      profile.budgets = profile.budgets.filter(function (b) { return b.categoryId !== id; });
      persist();
      toast("Categoria removida.");
      renderAll();
    });

    // Backup & Restore
    document.getElementById("exportJsonBtn").addEventListener("click", function () {
      const json = JSON.stringify(state.store, null, 2);
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "financapro-backup-" + FD.getTodayISO() + ".json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast("Backup JSON baixado com sucesso!");
    });

    document.getElementById("importJsonInput").addEventListener("change", function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function (ev) {
        try {
          const parsed = JSON.parse(ev.target.result);
          if (!parsed || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
            throw new Error("Formato inválido");
          }
          state.store = parsed;
          if (!state.store.profiles.some(function (p) { return p.id === state.store.activeProfileId; })) {
            state.store.activeProfileId = state.store.profiles[0].id;
          }
          persist();
          toast("Backup importado com sucesso!");
          renderAll();
        } catch (err) {
          toast("Arquivo de backup inválido.", "error");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    document.getElementById("loadDemoDataBtn").addEventListener("click", function () {
      if (!window.confirm("Substituir os dados do perfil atual pelos dados de demonstração?")) return;
      const cur = getActiveProfile();
      const demo = FD.createDemoProfileData({
        id: cur.id,
        name: cur.name,
        email: cur.email,
        role: cur.role,
        currency: cur.currency,
        avatarColor: cur.avatarColor,
        avatarDataUrl: cur.avatarDataUrl
      });
      const idx = state.store.profiles.findIndex(function (p) { return p.id === cur.id; });
      state.store.profiles[idx] = demo;
      persist();
      toast("Dados de demonstração carregados!");
      renderAll();
    });

    document.getElementById("clearProfileDataBtn").addEventListener("click", function () {
      if (!window.confirm("Apagar todos os lançamentos, orçamentos, metas e cofres deste perfil para começar do zero?")) return;
      const cur = getActiveProfile();
      cur.transactions = [];
      cur.budgets = [];
      cur.goals = [];
      cur.vaults = [];
      cur.vaultHistory = [];
      cur.wasteOverrides = {};
      cur.accounts.forEach(function (a) { a.initialBalance = 0; });
      persist();
      toast("Dados do perfil limpos! Pronto para começar do zero.");
      renderAll();
    });

    // Waste & Savings events
    document.getElementById("wasteFilterClass").addEventListener("change", function (e) {
      state.wasteFilterClass = e.target.value;
      renderWasteSavingsView();
    });
    document.getElementById("resetSimBtn").addEventListener("click", function () {
      state.simCuts = {};
      renderWasteSavingsView();
      toast("Simulador zerado.");
    });
    document.getElementById("wasteSlidersContainer").addEventListener("input", function (e) {
      if (e.target && e.target.matches("[data-sim-cat]")) {
        const cid = e.target.getAttribute("data-sim-cat");
        state.simCuts[cid] = Number(e.target.value) || 0;
        updateWasteSimulation();
      }
    });
    document.getElementById("wasteTableWrap").addEventListener("click", function (e) {
      const btn = e.target.closest("[data-cycle-waste]");
      if (!btn) return;
      const txId = btn.getAttribute("data-cycle-waste");
      const profile = getActiveProfile();
      const tx = profile.transactions.find(function (t) { return t.id === txId; });
      if (!tx) return;
      const curClass = FD.classifyExpense(profile, tx);
      const order = ["waste", "lifestyle", "essential"];
      const nextClass = order[(order.indexOf(curClass) + 1) % order.length];
      if (!profile.wasteOverrides) profile.wasteOverrides = {};
      profile.wasteOverrides[txId] = nextClass;
      persist();
      const names = { waste: "Desperdício", lifestyle: "Estilo de Vida", essential: "Essencial" };
      toast("Gasto reclassificado como " + names[nextClass] + ".");
      renderWasteSavingsView();
    });

    // Vault events
    document.getElementById("quickVaultForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const profile = getActiveProfile();
      const name = document.getElementById("qvName").value.trim();
      const icon = document.getElementById("qvIcon").value;
      const balance = Math.max(0, parseFloat(document.getElementById("qvInitial").value) || 0);
      const target = Math.max(0, parseFloat(document.getElementById("qvTarget").value) || 0);
      const annualRate = Math.max(0, Math.min(50, parseFloat(document.getElementById("qvRate").value) || 0));
      if (!name) return;
      if (!Array.isArray(profile.vaults)) profile.vaults = [];
      if (!Array.isArray(profile.vaultHistory)) profile.vaultHistory = [];
      const newVault = {
        id: FD.uid("vault"),
        name: name,
        icon: icon,
        balance: balance,
        target: target,
        annualRate: annualRate,
        color: "#059669"
      };
      profile.vaults.push(newVault);
      if (balance > 0) {
        profile.vaultHistory.unshift({
          id: FD.uid("vh"),
          vaultId: newVault.id,
          type: "deposit",
          amount: balance,
          date: FD.getTodayISO(),
          note: "Saldo inicial do cofre"
        });
      }
      persist();
      document.getElementById("qvName").value = "";
      document.getElementById("qvInitial").value = "0";
      document.getElementById("qvTarget").value = "";
      toast("Cofre \"" + name + "\" criado com sucesso!");
      renderVaultView();
    });

    document.getElementById("vaultsGrid").addEventListener("click", function (e) {
      const profile = getActiveProfile();
      const depBtn = e.target.closest("[data-vault-deposit]");
      if (depBtn) {
        const v = profile.vaults.find(function (x) { return x.id === depBtn.getAttribute("data-vault-deposit"); });
        if (v) openVaultOpModal(v, "deposit");
        return;
      }
      const wdBtn = e.target.closest("[data-vault-withdraw]");
      if (wdBtn) {
        const v = profile.vaults.find(function (x) { return x.id === wdBtn.getAttribute("data-vault-withdraw"); });
        if (v) openVaultOpModal(v, "withdraw");
        return;
      }
      const edBtn = e.target.closest("[data-vault-edit]");
      if (edBtn) {
        const v = profile.vaults.find(function (x) { return x.id === edBtn.getAttribute("data-vault-edit"); });
        if (v) openVaultEditModal(v);
        return;
      }
      const delBtn = e.target.closest("[data-vault-delete]");
      if (delBtn) {
        const id = delBtn.getAttribute("data-vault-delete");
        if (window.confirm("Deseja excluir esta caixinha do cofre?")) {
          profile.vaults = profile.vaults.filter(function (x) { return x.id !== id; });
          persist();
          toast("Cofre removido.");
          renderVaultView();
        }
      }
    });

    // Sync with auth.js session & theme events
    window.addEventListener("financapro:themechange", function (e) {
      const nextTheme = e.detail && e.detail.theme === "dark" ? "dark" : "light";
      state.store.preferences.theme = nextTheme;
      persist();
      renderCurrentView();
    });

    window.addEventListener("financapro:authchange", function (e) {
      const user = e.detail && e.detail.user;
      if (!user) return;
      const profile = getActiveProfile();
      if (user.name) profile.name = user.name;
      if (user.email) profile.email = user.email;
      if (user.photo) profile.avatarDataUrl = user.photo;
      persist();
      renderAll();
    });

    // Modal close events
    document.getElementById("closeModalBtn").addEventListener("click", closeModal);
    document.getElementById("modalBackdrop").addEventListener("click", function (e) {
      if (e.target.id === "modalBackdrop") closeModal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeModal();
    });
  }

  /* ================= INIT ================= */
  document.addEventListener("DOMContentLoaded", function () {
    bindEvents();
    renderAll();
  });
})();
