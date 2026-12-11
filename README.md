# 💰 FinançaPro — Gestão Financeira Pessoal

[![Acessar Online](https://img.shields.io/badge/Demo_Online-financapro--iota.vercel.app-0F766E?style=for-the-badge&logo=vercel&logoColor=white)](https://financapro-iota.vercel.app)

Aplicação web profissional de organização de finanças pessoais com suporte a **múltiplos perfis de usuário**, **gráficos SVG interativos**, controle de contas e cartões, orçamentos mensais, metas financeiras, **Radar de Desperdícios & Economia**, **Meu Cofre** e relatórios de saúde financeira.

🔗 **Acesse em produção:** https://financapro-iota.vercel.app

---

## ✨ Módulos Incluídos

- **Painel Geral:** KPIs com variação mensal, gráfico de Fluxo de Caixa (6M/12M), gráfico Donut interativo de Despesas por Categoria, Evolução Patrimonial, acompanhamento de Orçamentos, Metas e Lançamentos Recentes.
- **Lançamentos:** Receitas, Despesas e Transferências entre contas; suporte a parcelamento/repetição automática em múltiplos meses; filtros avançados; status Pago/Pendente; exportação para CSV (compatível com Excel).
- **Contas e Cartões:** Gestão de Conta Corrente, Poupança, Cartão de Crédito (com barra de uso do limite e vencimento), Investimentos e Carteira Física.
- **Orçamentos Mensais:** Definição de limites por categoria com alertas visuais (Normal, Atenção, Estourado) e gráfico comparativo Orçado vs. Realizado.
- **Metas Financeiras:** Objetivos com prazo, prioridade, cálculo automático de aporte mensal sugerido e botão de aporte/resgate.
- **Desperdícios & Economia:** Radar de Desperdícios (classificação automática em Essenciais, Estilo de Vida e Desperdícios com reclassificação manual), regra 50/30/20 e Simulador de Cortes Mensais com projeção anual.
- **Meu Cofre:** Caixinhas de reserva com depósitos, resgates, taxa de rendimento anual, histórico de movimentações e simulação de projeção com juros compostos.
- **Relatórios e Gráficos:** Índice de Saúde Financeira (0 a 100), diagnósticos e recomendações automáticas, Taxa de Economia Mensal vs. Meta, Gastos por Dia da Semana, Ranking de Categorias e impressão/PDF.
- **Autenticação Local & Perfil:** Tela de acesso (Entrar / Criar Conta com foto de perfil), múltiplos perfis financeiros, criação e exclusão de perfis com modal de confirmação, escolha de moeda (BRL, USD, EUR, GBP), tema Claro/Escuro, modo Privacidade (oculta valores) e Backup/Restauração JSON.

## 🛠️ Tecnologias

- **HTML5**, **CSS3** (Design System com variáveis CSS e suporte a tema claro/escuro)
- **JavaScript (Vanilla)** — arquitetura modular sem dependências externas (`data.js`, `charts.js`, `app.js`, `auth.js`)
- **Gráficos SVG nativos** com tooltips interativos
- **Persistência local** via `localStorage` com privacidade total no navegador
- **Deploy:** Vercel (`vercel.json`)

## 🚀 Como Usar Localmente

1. Clone o repositório ou baixe os arquivos.
2. Abra o arquivo `index.html` diretamente no navegador (Chrome, Edge ou Firefox) — **não requer instalação de dependências**.
3. Crie sua conta local na tela inicial e gerencie seus dados com backup em **JSON** ou exportação **CSV** quando quiser.
