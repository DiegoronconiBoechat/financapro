/* ==========================================================================
   FinançaPro — Camada de Dados, Perfis e Persistência Local
   ========================================================================== */

(function (global) {
  "use strict";

  const STORAGE_KEY = "financapro_store_v1";

  const AVATAR_GRADIENTS = [
    "linear-gradient(135deg, #0f766e, #14b8a6)",
    "linear-gradient(135deg, #2563eb, #38bdf8)",
    "linear-gradient(135deg, #7c3aed, #c084fc)",
    "linear-gradient(135deg, #db2777, #fb7185)",
    "linear-gradient(135deg, #d97706, #fbbf24)",
    "linear-gradient(135deg, #059669, #34d399)",
    "linear-gradient(135deg, #334155, #64748b)"
  ];

  const DEFAULT_CATEGORIES = [
    // Despesas
    { id: "cat-moradia", name: "Moradia", type: "expense", color: "#2563eb", icon: "🏠" },
    { id: "cat-alimentacao", name: "Alimentação", type: "expense", color: "#ea580c", icon: "🍽️" },
    { id: "cat-mercado", name: "Supermercado", type: "expense", color: "#16a34a", icon: "🛒" },
    { id: "cat-transporte", name: "Transporte", type: "expense", color: "#0284c7", icon: "🚗" },
    { id: "cat-saude", name: "Saúde", type: "expense", color: "#dc2626", icon: "🏥" },
    { id: "cat-educacao", name: "Educação", type: "expense", color: "#7c3aed", icon: "📚" },
    { id: "cat-lazer", name: "Lazer e Viagens", type: "expense", color: "#db2777", icon: "🎬" },
    { id: "cat-assinaturas", name: "Assinaturas e Contas", type: "expense", color: "#0d9488", icon: "📱" },
    { id: "cat-compras", name: "Compras Pessoais", type: "expense", color: "#d97706", icon: "🛍️" },
    { id: "cat-outros-desp", name: "Outras Despesas", type: "expense", color: "#64748b", icon: "📌" },
    // Receitas
    { id: "cat-salario", name: "Salário", type: "income", color: "#059669", icon: "💼" },
    { id: "cat-freela", name: "Freelance / Extra", type: "income", color: "#0891b2", icon: "💻" },
    { id: "cat-rendimentos", name: "Rendimentos", type: "income", color: "#4f46e5", icon: "📈" },
    { id: "cat-outros-rec", name: "Outras Receitas", type: "income", color: "#10b981", icon: "💰" }
  ];

  const ACCOUNT_TYPES = {
    checking: { label: "Conta Corrente", icon: "🏦" },
    savings: { label: "Poupança", icon: "🐷" },
    credit: { label: "Cartão de Crédito", icon: "💳" },
    investment: { label: "Investimentos", icon: "📈" },
    cash: { label: "Dinheiro / Carteira", icon: "💵" }
  };

  const MONTH_NAMES_PT = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
  ];

  const MONTH_SHORT_PT = [
    "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
    "Jul", "Ago", "Set", "Out", "Nov", "Dez"
  ];

  function uid(prefix) {
    return (prefix || "id") + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function toMonthKey(year, monthIndex) {
    return year + "-" + pad2(monthIndex + 1);
  }

  function parseMonthKey(key) {
    const parts = String(key).split("-");
    return { year: Number(parts[0]), monthIndex: Number(parts[1]) - 1 };
  }

  function shiftMonthKey(key, deltaMonths) {
    const p = parseMonthKey(key);
    const d = new Date(p.year, p.monthIndex + deltaMonths, 1);
    return toMonthKey(d.getFullYear(), d.getMonth());
  }

  function formatMonthTitle(key) {
    const p = parseMonthKey(key);
    return MONTH_NAMES_PT[p.monthIndex] + " " + p.year;
  }

  function formatMonthShort(key) {
    const p = parseMonthKey(key);
    return MONTH_SHORT_PT[p.monthIndex] + "/" + String(p.year).slice(-2);
  }

  function formatDateBR(isoDate) {
    if (!isoDate) return "-";
    const parts = String(isoDate).split("-");
    if (parts.length !== 3) return isoDate;
    return parts[2] + "/" + parts[1] + "/" + parts[0];
  }

  function getTodayISO() {
    const now = new Date();
    return now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate());
  }

  function getCurrentMonthKey() {
    const now = new Date();
    return toMonthKey(now.getFullYear(), now.getMonth());
  }

  function formatCurrency(value, currencyCode) {
    const code = currencyCode || "BRL";
    const localeMap = { BRL: "pt-BR", USD: "en-US", EUR: "pt-PT", GBP: "en-GB" };
    try {
      return new Intl.NumberFormat(localeMap[code] || "pt-BR", {
        style: "currency",
        currency: code,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(Number(value) || 0);
    } catch (e) {
      return "R$ " + (Number(value) || 0).toFixed(2);
    }
  }

  function formatCompactCurrency(value, currencyCode) {
    const num = Number(value) || 0;
    const abs = Math.abs(num);
    const sign = num < 0 ? "-" : "";
    const sym = { BRL: "R$ ", USD: "$", EUR: "€", GBP: "£" }[currencyCode || "BRL"] || "R$ ";
    if (abs >= 1000000) return sign + sym + (abs / 1000000).toFixed(1).replace(".", ",") + "M";
    if (abs >= 1000) return sign + sym + (abs / 1000).toFixed(1).replace(".", ",") + "k";
    return sign + sym + Math.round(abs);
  }

  function getInitials(name) {
    const clean = (name || "U").trim().split(/\s+/).filter(Boolean);
    if (clean.length === 0) return "U";
    if (clean.length === 1) return clean[0].slice(0, 2).toUpperCase();
    return (clean[0][0] + clean[clean.length - 1][0]).toUpperCase();
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ================= DEMO DATA GENERATOR ================= */
  function createDemoProfileData(profileMeta) {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    const accounts = [
      {
        id: "acc-principal",
        name: "Conta Principal",
        type: "checking",
        initialBalance: 4850.0,
        color: "#0f766e",
        limit: 0,
        institution: "Banco Digital"
      },
      {
        id: "acc-cartao",
        name: "Cartão Platinum",
        type: "credit",
        initialBalance: 0,
        color: "#7c3aed",
        limit: 8500.0,
        dueDay: 10,
        institution: "Cartão de Crédito"
      },
      {
        id: "acc-invest",
        name: "Reserva e Investimentos",
        type: "investment",
        initialBalance: 18400.0,
        color: "#2563eb",
        limit: 0,
        institution: "Corretora"
      },
      {
        id: "acc-carteira",
        name: "Carteira Física",
        type: "cash",
        initialBalance: 420.0,
        color: "#d97706",
        limit: 0,
        institution: "Dinheiro"
      }
    ];

    const budgets = [
      { id: "bud-1", categoryId: "cat-moradia", limit: 2400 },
      { id: "bud-2", categoryId: "cat-mercado", limit: 1200 },
      { id: "bud-3", categoryId: "cat-alimentacao", limit: 750 },
      { id: "bud-4", categoryId: "cat-transporte", limit: 550 },
      { id: "bud-5", categoryId: "cat-lazer", limit: 600 },
      { id: "bud-6", categoryId: "cat-assinaturas", limit: 350 },
      { id: "bud-7", categoryId: "cat-saude", limit: 450 },
      { id: "bud-8", categoryId: "cat-compras", limit: 500 }
    ];

    const futureDate = function (monthsAhead) {
      const d = new Date(curYear, curMonth + monthsAhead, 15);
      return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
    };

    const goals = [
      {
        id: "goal-1",
        name: "Reserva de Emergência",
        targetAmount: 30000,
        currentAmount: 21800,
        deadline: futureDate(8),
        icon: "🛡️",
        color: "#059669",
        priority: "Alta"
      },
      {
        id: "goal-2",
        name: "Viagem Internacional",
        targetAmount: 14000,
        currentAmount: 6450,
        deadline: futureDate(11),
        icon: "✈️",
        color: "#2563eb",
        priority: "Média"
      },
      {
        id: "goal-3",
        name: "Troca de Notebook / Setup",
        targetAmount: 7500,
        currentAmount: 4900,
        deadline: futureDate(4),
        icon: "💻",
        color: "#7c3aed",
        priority: "Média"
      }
    ];

    const transactions = [];
    const makeDate = function (monthsOffset, day) {
      const d = new Date(curYear, curMonth + monthsOffset, 1);
      const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      const clampedDay = Math.min(day, maxDay);
      return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(clampedDay);
    };

    // Build 6 months of realistic history (5 previous months + current month)
    const monthlyVariance = [
      { extraIncome: 850, food: 610, market: 1080, leisure: 420, shop: 340, health: 220, trans: 480 },
      { extraIncome: 1200, food: 720, market: 1140, leisure: 590, shop: 490, health: 380, trans: 510 },
      { extraIncome: 600, food: 640, market: 1030, leisure: 380, shop: 210, health: 190, trans: 460 },
      { extraIncome: 1450, food: 690, market: 1190, leisure: 520, shop: 540, health: 280, trans: 530 },
      { extraIncome: 950, food: 760, market: 1120, leisure: 640, shop: 410, health: 310, trans: 495 },
      { extraIncome: 1350, food: 625, market: 985, leisure: 470, shop: 430, health: 290, trans: 445 }
    ];

    monthlyVariance.forEach(function (v, idx) {
      const offset = idx - 5; // -5, -4, -3, -2, -1, 0
      const isCurrent = offset === 0;
      const base = "tx-m" + idx + "-";

      transactions.push(
        {
          id: base + "1",
          type: "income",
          description: "Salário Mensal",
          amount: 7800,
          date: makeDate(offset, 5),
          categoryId: "cat-salario",
          accountId: "acc-principal",
          status: "paid",
          notes: "Crédito em conta"
        },
        {
          id: base + "2",
          type: "income",
          description: "Projeto Consultoria / Extra",
          amount: v.extraIncome,
          date: makeDate(offset, 14),
          categoryId: "cat-freela",
          accountId: "acc-principal",
          status: "paid",
          notes: "Serviço prestado"
        },
        {
          id: base + "3",
          type: "income",
          description: "Rendimento CDB e Tesouro",
          amount: 215 + idx * 18,
          date: makeDate(offset, 18),
          categoryId: "cat-rendimentos",
          accountId: "acc-invest",
          status: "paid",
          notes: "Juros mensais"
        },
        {
          id: base + "4",
          type: "expense",
          description: "Aluguel e Condomínio",
          amount: 2150,
          date: makeDate(offset, 7),
          categoryId: "cat-moradia",
          accountId: "acc-principal",
          status: "paid",
          notes: "Despesa fixa mensal"
        },
        {
          id: base + "5",
          type: "expense",
          description: "Energia e Internet Fibra",
          amount: 265 + (idx % 2) * 28,
          date: makeDate(offset, 10),
          categoryId: "cat-assinaturas",
          accountId: "acc-principal",
          status: "paid",
          notes: "Débito automático"
        },
        {
          id: base + "6",
          type: "expense",
          description: "Supermercado do Mês",
          amount: Math.round(v.market * 0.62),
          date: makeDate(offset, 8),
          categoryId: "cat-mercado",
          accountId: "acc-cartao",
          status: "paid",
          notes: "Compra quinzenal"
        },
        {
          id: base + "7",
          type: "expense",
          description: "Feira e Hortifruti",
          amount: Math.round(v.market * 0.38),
          date: makeDate(offset, 19),
          categoryId: "cat-mercado",
          accountId: "acc-principal",
          status: "paid",
          notes: "Reposição semanal"
        },
        {
          id: base + "8",
          type: "expense",
          description: "Restaurantes e Delivery",
          amount: v.food,
          date: makeDate(offset, 12),
          categoryId: "cat-alimentacao",
          accountId: "acc-cartao",
          status: "paid",
          notes: "Almoços e finais de semana"
        },
        {
          id: base + "9",
          type: "expense",
          description: "Combustível e Aplicativos",
          amount: v.trans,
          date: makeDate(offset, 15),
          categoryId: "cat-transporte",
          accountId: "acc-cartao",
          status: "paid",
          notes: "Deslocamento diário"
        },
        {
          id: base + "10",
          type: "expense",
          description: "Plano de Saúde e Farmácia",
          amount: v.health,
          date: makeDate(offset, 11),
          categoryId: "cat-saude",
          accountId: "acc-principal",
          status: "paid",
          notes: "Cuidados mensais"
        },
        {
          id: base + "11",
          type: "expense",
          description: "Cinema, Eventos e Passeios",
          amount: v.leisure,
          date: makeDate(offset, 21),
          categoryId: "cat-lazer",
          accountId: "acc-cartao",
          status: "paid",
          notes: "Lazer de fim de semana"
        },
        {
          id: base + "12",
          type: "expense",
          description: "Curso Online e Livros",
          amount: 189.9,
          date: makeDate(offset, 16),
          categoryId: "cat-educacao",
          accountId: "acc-cartao",
          status: "paid",
          notes: "Desenvolvimento profissional"
        },
        {
          id: base + "13",
          type: "expense",
          description: "Compras e Vestuário",
          amount: v.shop,
          date: makeDate(offset, 23),
          categoryId: "cat-compras",
          accountId: "acc-cartao",
          status: isCurrent ? "pending" : "paid",
          notes: isCurrent ? "Previsto na fatura" : "Parcela quitada"
        },
        {
          id: base + "14",
          type: "expense",
          description: "Streaming e Nuvem",
          amount: 89.9,
          date: makeDate(offset, 24),
          categoryId: "cat-assinaturas",
          accountId: "acc-cartao",
          status: isCurrent ? "pending" : "paid",
          notes: "Assinaturas digitais"
        },
        {
          id: base + "15",
          type: "transfer",
          description: "Aporte Mensal na Reserva",
          amount: 1200,
          date: makeDate(offset, 6),
          categoryId: null,
          accountId: "acc-principal",
          toAccountId: "acc-invest",
          status: "paid",
          notes: "Transferência automática para investimentos"
        }
      );
    });

    const vaults = [
      {
        id: "vault-1",
        name: "Reserva de Emergência",
        icon: "🛡️",
        balance: 14200,
        target: 25000,
        annualRate: 10.65,
        color: "#059669"
      },
      {
        id: "vault-2",
        name: "Férias e Viagens",
        icon: "✈️",
        balance: 3850,
        target: 8000,
        annualRate: 10.5,
        color: "#2563eb"
      },
      {
        id: "vault-3",
        name: "IPVA / Impostos Anuais",
        icon: "🔐",
        balance: 1950,
        target: 3200,
        annualRate: 10.2,
        color: "#0f766e"
      }
    ];

    const vaultHistory = [
      { id: "vh-1", vaultId: "vault-1", type: "deposit", amount: 1200, date: makeDate(0, 6), note: "Aporte mensal automático" },
      { id: "vh-2", vaultId: "vault-2", type: "deposit", amount: 450, date: makeDate(0, 10), note: "Economia de lazer" },
      { id: "vh-3", vaultId: "vault-3", type: "deposit", amount: 300, date: makeDate(-1, 15), note: "Provisão anual" }
    ];

    return {
      id: (profileMeta && profileMeta.id) || uid("prof"),
      name: (profileMeta && profileMeta.name) || "Lucas Mendes",
      email: (profileMeta && profileMeta.email) || "lucas.mendes@email.com",
      role: (profileMeta && profileMeta.role) || "Perfil Pessoal",
      bio: (profileMeta && profileMeta.bio) || "Construir reserva de emergência sólida e investir 25% da renda mensal.",
      currency: (profileMeta && profileMeta.currency) || "BRL",
      monthlyIncome: (profileMeta && profileMeta.monthlyIncome) || 9000,
      savingsTarget: (profileMeta && profileMeta.savingsTarget) || 25,
      avatarColor: (profileMeta && profileMeta.avatarColor) || AVATAR_GRADIENTS[0],
      avatarDataUrl: (profileMeta && profileMeta.avatarDataUrl) || "",
      createdAt: new Date().toISOString(),
      categories: DEFAULT_CATEGORIES.map(function (c) { return Object.assign({}, c); }),
      accounts: accounts,
      transactions: transactions,
      budgets: budgets,
      goals: goals,
      vaults: vaults,
      vaultHistory: vaultHistory,
      wasteOverrides: {}
    };
  }

  function createEmptyProfileData(meta) {
    return {
      id: uid("prof"),
      name: meta.name || "Novo Perfil",
      email: meta.email || "",
      role: meta.role || "Perfil Pessoal",
      bio: meta.bio || "Organizar finanças mensais e acompanhar metas.",
      currency: meta.currency || "BRL",
      monthlyIncome: Number(meta.monthlyIncome) || 5000,
      savingsTarget: Number(meta.savingsTarget) || 20,
      avatarColor: meta.avatarColor || AVATAR_GRADIENTS[1],
      avatarDataUrl: "",
      createdAt: new Date().toISOString(),
      categories: DEFAULT_CATEGORIES.map(function (c) { return Object.assign({}, c); }),
      accounts: [
        {
          id: uid("acc"),
          name: "Conta Corrente",
          type: "checking",
          initialBalance: 0,
          color: "#0f766e",
          limit: 0,
          institution: "Banco"
        },
        {
          id: uid("acc"),
          name: "Carteira",
          type: "cash",
          initialBalance: 0,
          color: "#d97706",
          limit: 0,
          institution: "Dinheiro"
        }
      ],
      transactions: [],
      budgets: [],
      goals: [],
      vaults: [],
      vaultHistory: [],
      wasteOverrides: {}
    };
  }

  function createInitialStore() {
    const defaultProfile = createDemoProfileData();
    return {
      version: 1,
      activeProfileId: defaultProfile.id,
      preferences: {
        theme: "light",
        privacyMode: false
      },
      profiles: [defaultProfile]
    };
  }

  function loadStore() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = createInitialStore();
        saveStore(fresh);
        return fresh;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
        const fresh = createInitialStore();
        saveStore(fresh);
        return fresh;
      }
      if (!parsed.profiles.some(function (p) { return p.id === parsed.activeProfileId; })) {
        parsed.activeProfileId = parsed.profiles[0].id;
      }
      parsed.profiles.forEach(function (p) {
        if (!Array.isArray(p.vaults)) {
          p.vaults = [
            { id: uid("vault"), name: "Reserva de Emergência", icon: "🛡️", balance: 5000, target: 20000, annualRate: 10.65, color: "#059669" },
            { id: uid("vault"), name: "Objetivos e Férias", icon: "✈️", balance: 1500, target: 6000, annualRate: 10.5, color: "#2563eb" }
          ];
        }
        if (!Array.isArray(p.vaultHistory)) p.vaultHistory = [];
        if (!p.wasteOverrides || typeof p.wasteOverrides !== "object") p.wasteOverrides = {};
      });
      parsed.preferences = Object.assign({ theme: "light", privacyMode: false }, parsed.preferences || {});
      return parsed;
    } catch (e) {
      const fresh = createInitialStore();
      return fresh;
    }
  }

  function saveStore(store) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      return true;
    } catch (e) {
      console.error("Erro ao salvar dados no localStorage:", e);
      return false;
    }
  }

  /* ================= FINANCIAL COMPUTATIONS ================= */
  function computeAccountBalance(profile, accountId, upToMonthKey) {
    const account = profile.accounts.find(function (a) { return a.id === accountId; });
    if (!account) return 0;
    let balance = Number(account.initialBalance) || 0;
    for (let i = 0; i < profile.transactions.length; i++) {
      const tx = profile.transactions[i];
      if (tx.status !== "paid") continue;
      if (upToMonthKey && tx.date.slice(0, 7) > upToMonthKey) continue;
      const amt = Number(tx.amount) || 0;
      if (tx.type === "income" && tx.accountId === accountId) {
        balance += amt;
      } else if (tx.type === "expense" && tx.accountId === accountId) {
        balance -= amt;
      } else if (tx.type === "transfer") {
        if (tx.accountId === accountId) balance -= amt;
        if (tx.toAccountId === accountId) balance += amt;
      }
    }
    return balance;
  }

  function computeTotalNetWorth(profile, upToMonthKey) {
    let total = 0;
    for (let i = 0; i < profile.accounts.length; i++) {
      total += computeAccountBalance(profile, profile.accounts[i].id, upToMonthKey);
    }
    return total;
  }

  function computeMonthSummary(profile, monthKey) {
    let income = 0;
    let expense = 0;
    let pendingCount = 0;
    let pendingExpense = 0;
    const byCategory = Object.create(null);

    for (let i = 0; i < profile.transactions.length; i++) {
      const tx = profile.transactions[i];
      if (!tx.date || tx.date.slice(0, 7) !== monthKey) continue;
      const amt = Number(tx.amount) || 0;
      if (tx.status === "pending") {
        pendingCount++;
        if (tx.type === "expense") pendingExpense += amt;
      }
      if (tx.type === "income") {
        income += amt;
      } else if (tx.type === "expense") {
        expense += amt;
        const cid = tx.categoryId || "cat-outros-desp";
        byCategory[cid] = (byCategory[cid] || 0) + amt;
      }
    }

    const net = income - expense;
    const savingsRate = income > 0 ? (net / income) * 100 : 0;

    return {
      income: income,
      expense: expense,
      net: net,
      savingsRate: savingsRate,
      pendingCount: pendingCount,
      pendingExpense: pendingExpense,
      byCategory: byCategory
    };
  }

  function computeFinancialHealth(profile, monthKey) {
    const summary = computeMonthSummary(profile, monthKey);
    const targetRate = Number(profile.savingsTarget) || 20;

    // 1. Savings Rate Score (0 - 35)
    let savingsScore = 0;
    if (summary.income > 0) {
      const ratio = Math.max(0, summary.savingsRate / targetRate);
      savingsScore = Math.min(35, Math.round(ratio * 35));
    }

    // 2. Budget Adherence Score (0 - 30)
    let budgetScore = 24;
    if (profile.budgets.length > 0) {
      let within = 0;
      let overPenalty = 0;
      profile.budgets.forEach(function (b) {
        const spent = summary.byCategory[b.categoryId] || 0;
        if (spent <= b.limit) {
          within++;
        } else {
          overPenalty += Math.min(1, (spent - b.limit) / Math.max(1, b.limit));
        }
      });
      budgetScore = Math.max(0, Math.round((within / profile.budgets.length) * 30 - overPenalty * 4));
    }

    // 3. Emergency Reserve / Liquidity Score (0 - 20)
    const netWorth = computeTotalNetWorth(profile);
    const monthlyBaseline = Math.max(summary.expense, (Number(profile.monthlyIncome) || 3000) * 0.6, 1000);
    const monthsCovered = netWorth > 0 ? netWorth / monthlyBaseline : 0;
    const reserveScore = Math.min(20, Math.round((monthsCovered / 6) * 20));

    // 4. Goals & Discipline Score (0 - 15)
    let goalScore = 8;
    if (profile.goals.length > 0) {
      let totalProgress = 0;
      profile.goals.forEach(function (g) {
        totalProgress += Math.min(1, (Number(g.currentAmount) || 0) / Math.max(1, Number(g.targetAmount) || 1));
      });
      goalScore = Math.min(15, Math.round(5 + (totalProgress / profile.goals.length) * 10));
    }

    const total = Math.max(0, Math.min(100, savingsScore + budgetScore + reserveScore + goalScore));
    let label = "Excelente";
    let tone = "success";
    if (total < 45) {
      label = "Atenção Urgente";
      tone = "danger";
    } else if (total < 70) {
      label = "Em Evolução";
      tone = "warning";
    } else if (total < 85) {
      label = "Saudável";
      tone = "primary";
    }

    return {
      score: total,
      label: label,
      tone: tone,
      savingsRate: summary.savingsRate,
      monthsCovered: monthsCovered,
      parts: {
        savings: savingsScore,
        budget: budgetScore,
        reserve: reserveScore,
        goals: goalScore
      }
    };
  }

  function classifyExpense(profile, tx) {
    if (profile.wasteOverrides && profile.wasteOverrides[tx.id]) {
      return profile.wasteOverrides[tx.id];
    }
    const cid = tx.categoryId || "";
    const desc = (tx.description || "").toLowerCase();
    const essentialCats = ["cat-moradia", "cat-mercado", "cat-saude", "cat-educacao"];
    if (essentialCats.indexOf(cid) !== -1) return "essential";
    if (cid === "cat-assinaturas" && (desc.indexOf("energia") !== -1 || desc.indexOf("água") !== -1 || desc.indexOf("agua") !== -1 || desc.indexOf("internet") !== -1)) {
      return "essential";
    }
    const wasteCats = ["cat-compras", "cat-outros-desp"];
    if (wasteCats.indexOf(cid) !== -1) return "waste";
    if (desc.indexOf("delivery") !== -1 || desc.indexOf("streaming") !== -1 || desc.indexOf("impulso") !== -1 || desc.indexOf("multa") !== -1 || desc.indexOf("juros") !== -1) {
      return "waste";
    }
    return "lifestyle";
  }

  function exportTransactionsToCSV(profile, transactions) {
    const catMap = Object.create(null);
    profile.categories.forEach(function (c) { catMap[c.id] = c.name; });
    const accMap = Object.create(null);
    profile.accounts.forEach(function (a) { accMap[a.id] = a.name; });

    const typeMap = { income: "Receita", expense: "Despesa", transfer: "Transferência" };
    const statusMap = { paid: "Pago", pending: "Pendente" };

    const header = ["Data", "Descrição", "Tipo", "Categoria", "Conta", "Status", "Valor", "Observações"];
    const rows = [header];

    transactions.forEach(function (tx) {
      const signedAmt = tx.type === "expense" ? -Math.abs(Number(tx.amount)) : Math.abs(Number(tx.amount));
      const formattedNum = signedAmt.toFixed(2).replace(".", ",");
      rows.push([
        formatDateBR(tx.date),
        tx.description || "",
        typeMap[tx.type] || tx.type,
        tx.type === "transfer" ? "Transferência" : (catMap[tx.categoryId] || "Sem categoria"),
        accMap[tx.accountId] || "-",
        statusMap[tx.status] || tx.status,
        formattedNum,
        tx.notes || ""
      ]);
    });

    const csv = "\uFEFF" + rows.map(function (r) {
      return r.map(function (cell) {
        const s = String(cell == null ? "" : cell).replace(/"/g, '""');
        return '"' + s + '"';
      }).join(";");
    }).join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "financapro-lancamentos-" + getTodayISO() + ".csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  global.FinanceData = {
    STORAGE_KEY: STORAGE_KEY,
    AVATAR_GRADIENTS: AVATAR_GRADIENTS,
    DEFAULT_CATEGORIES: DEFAULT_CATEGORIES,
    ACCOUNT_TYPES: ACCOUNT_TYPES,
    MONTH_NAMES_PT: MONTH_NAMES_PT,
    MONTH_SHORT_PT: MONTH_SHORT_PT,
    uid: uid,
    pad2: pad2,
    toMonthKey: toMonthKey,
    parseMonthKey: parseMonthKey,
    shiftMonthKey: shiftMonthKey,
    formatMonthTitle: formatMonthTitle,
    formatMonthShort: formatMonthShort,
    formatDateBR: formatDateBR,
    getTodayISO: getTodayISO,
    getCurrentMonthKey: getCurrentMonthKey,
    formatCurrency: formatCurrency,
    formatCompactCurrency: formatCompactCurrency,
    getInitials: getInitials,
    escapeHtml: escapeHtml,
    createDemoProfileData: createDemoProfileData,
    createEmptyProfileData: createEmptyProfileData,
    loadStore: loadStore,
    saveStore: saveStore,
    computeAccountBalance: computeAccountBalance,
    computeTotalNetWorth: computeTotalNetWorth,
    computeMonthSummary: computeMonthSummary,
    computeFinancialHealth: computeFinancialHealth,
    classifyExpense: classifyExpense,
    exportTransactionsToCSV: exportTransactionsToCSV
  };
})(window);
