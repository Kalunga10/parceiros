/* Du'sono - Aplicação Web do Parceiro (SPA) */

const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000";
const ITENS_POR_PAGINA = 20;

function lerTokenLimpo() {
  try {
    const raw = (localStorage.getItem("dusono_token") || "").trim();
    if (!raw || raw === "null" || raw === "undefined") return "";
    return raw;
  } catch {
    return "";
  }
}

function isPaginaLogin() {
  const atual = (window.location.pathname.split("/").pop() || "").toLowerCase();
  return atual === "" || atual === "index.html";
}

function estaLogado() {
  return Boolean(lerTokenLimpo());
}

function limparSessaoAutenticacao() {
  try {
    localStorage.removeItem("dusono_token");
    localStorage.removeItem("dusono_parceiro");
  } catch {}
  if (typeof state !== "undefined") {
    state.token = "";
  }
}

function exigirLoginOuRedirecionar() {
  if (isPaginaLogin()) return true;
  if (estaLogado()) return true;
  limparSessaoAutenticacao();
  window.location.replace("index.html");
  return false;
}

const state = {
  apiUrl: localStorage.getItem("dusono_api_url") || DEFAULT_API_BASE_URL,
  apiKey: localStorage.getItem("dusono_api_key") || "",
  token: lerTokenLimpo(),
  username: localStorage.getItem("dusono_username") || "Parceiro",
  parceiro: {
    id: null,
    nome: "Du'sono Colchões e Estofados",
    razao_social: "Du'sono Colchões e Estofados",
    cnpj: "00.000.000/0001-00",
    endereco: "Av. Principal, 123 — Centro",
    telefone: "(62) 0000-0000",
    cidade: "Palmeiras de Goiás",
    estado: "GO",
    responsavel: "Responsável não informado",
    email: "",
    limite_credito: 0,
    credito_usado: 0,
    acerto_pendente_pagamento: false,
    acerto_pendente_valor: 0,
  },
  produtos: [],
  produtosFiltrados: [],
  paginaAtual: 1,
  pedidoLinhas: [],
  seqPedido: 1,
  pedidos: [],
  pedidosFiltrados: [],
  inventario: [],
  inventarioStatus: "Aberto",
  vendas: [],
};

// Bloqueia o acesso direto ao principal_2.html sem sessão ativa
exigirLoginOuRedirecionar();

// ==================== UTILITÁRIOS ====================
function formatarMoeda(valor) {
  const num = Number(valor) || 0;
  return num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function escaparHtml(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizarBaseUrl(url) {
  let clean = (url || "").trim().replace(/\/+$/, "");
  if (!clean) return DEFAULT_API_BASE_URL;
  clean = clean.replace(/\/api\/v1\/login$/, "").replace(/\/api\/v1$/, "");
  return clean || DEFAULT_API_BASE_URL;
}

function normalizarChaveNfe(chave) {
  return String(chave || "").replace(/\D/g, "");
}

function formatarChaveNfe(chave) {
  const d = normalizarChaveNfe(chave);
  if (!d) return "";
  return d.replace(/(.{4})/g, "$1 ").trim();
}

function statusClass(status) {
  const map = {
    "Criado": "st-criado",
    "Em análise": "st-em-analise",
    "Aprovado": "st-aprovado",
    "Em produção": "st-em-producao",
    "Faturado": "st-faturado",
    "Em rota": "st-em-rota",
    "Entregue": "st-entregue",
    "Enviado": "st-enviado",
    "Cancelado": "st-cancelado",
  };
  return map[status] || "st-criado";
}

function saudacaoPorHora(h) {
  if (h >= 0 && h < 6) return "Boa madrugada";
  if (h >= 6 && h < 12) return "Bom dia";
  if (h >= 12 && h < 18) return "Boa tarde";
  return "Boa noite";
}

function apiHeaders(includeJson = true) {
  const h = {};
  if (includeJson) h["Content-Type"] = "application/json";
  if (state.apiKey) h["X-API-KEY"] = state.apiKey;
  const token = lerTokenLimpo() || state.token;
  if (token) h["Authorization"] = `Bearer ${token}`;
  return h;
}

async function apiFetch(path, options = {}) {
  const base = normalizarBaseUrl(state.apiUrl);
  const url = `${base}${path.startsWith("/") ? path : "/" + path}`;
  const resp = await fetch(url, {
    ...options,
    headers: { ...apiHeaders(options.body !== undefined), ...(options.headers || {}) },
  });
  let data = null;
  const text = await resp.text();
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!resp.ok) {
    if ((resp.status === 401 || resp.status === 403) && !path.includes("/login")) {
      limparSessaoAutenticacao();
      exigirLoginOuRedirecionar();
    }
    const msg = (data && (data.message || data.detail)) || text || `HTTP ${resp.status}`;
    throw new Error(msg);
  }
  return data;
}

function setLoading(ativo, texto = "Carregando...") {
  const el = document.getElementById("footerLoading");
  if (!el) return;
  if (ativo) {
    el.textContent = `💤 ${texto}`;
    el.classList.remove("hidden");
  } else {
    el.classList.add("hidden");
  }
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add("open");
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove("open");
}

async function copiarTextoSeguro(texto) {
  const val = String(texto || "");
  if (!val) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(val);
      return;
    }
  } catch {}
  const ta = document.createElement("textarea");
  ta.value = val;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
}

// ==================== DADOS DE EXEMPLO (FALLBACK OFFLINE) ====================
const MOCK_PRODUTOS = [
  { id: 1, codigo: "1010", nome: "Colchão Du'sono Ouro Pocket Queen", tipo: "Colchão", categoria: "OURO", preco: 2490.00, estoque: 12, ativo: true, detalhes: "Molas ensacadas individualmente, pillow top viscoelástico, 158x198x32cm." },
  { id: 2, codigo: "1020", nome: "Colchão Du'sono Prata D33 Casal", tipo: "Colchão", categoria: "PRATA", preco: 1380.00, estoque: 8, ativo: true, detalhes: "Espuma certificada D33, tecido malha fria, 138x188x24cm." },
  { id: 3, codigo: "1030", nome: "Colchão Du'sono Bronze Espuma D28 Solteiro", tipo: "Colchão", categoria: "BRONZE", preco: 690.00, estoque: 25, ativo: true, detalhes: "Conforto firme, tratamento antiácaro, 88x188x18cm." },
  { id: 4, codigo: "2010", nome: "Base Box Baú Blindada Queen", tipo: "Base Box", categoria: "OURO", preco: 1150.00, estoque: 5, ativo: true, detalhes: "Pistões a gás, revestimento em suede bege, 158x198cm." },
  { id: 5, codigo: "3010", nome: "Cabeceira Estofada Vienna Casal", tipo: "Cabeceira", categoria: "PRATA", preco: 540.00, estoque: 0, ativo: true, detalhes: "Acabamento capitonê em linho cinza." },
];

// ==================== LOGIN ====================
function initLoginPage() {
  const btnKey = document.getElementById("btnOpenKeyModal");
  const form = document.getElementById("loginForm");
  const btnEyePass = document.getElementById("btnEyePass");
  const inputPass = document.getElementById("loginPassword");
  const linkReset = document.getElementById("linkResetPass");
  const radios = document.querySelectorAll('input[name="perfil"]');

  atualizarStatusKeyLogin();

  radios.forEach((r) => {
    r.addEventListener("change", () => {
      const perfil = getPerfilLogin();
      const lblUser = document.getElementById("lblLoginUser");
      const inpUser = document.getElementById("loginUser");
      if (perfil === "fabrica") {
        lblUser.textContent = "Usuário da Fábrica (conferente / gerente)";
        inpUser.placeholder = "Digite seu usuário interno da fábrica";
      } else {
        lblUser.textContent = "Usuário / E-mail";
        inpUser.placeholder = "Digite seu usuário ou e-mail";
      }
      atualizarStatusKeyLogin();
    });
  });

  if (btnEyePass && inputPass) {
    btnEyePass.addEventListener("click", () => {
      const show = inputPass.type === "password";
      inputPass.type = show ? "text" : "password";
      btnEyePass.classList.toggle("active", show);
    });
  }

  const btnEyeKey = document.getElementById("btnEyeKey");
  const inputApiKey = document.getElementById("modalApiKey");
  if (btnEyeKey && inputApiKey) {
    btnEyeKey.addEventListener("click", () => {
      const show = inputApiKey.type === "password";
      inputApiKey.type = show ? "text" : "password";
      btnEyeKey.classList.toggle("active", show);
    });
  }

  if (btnKey) {
    btnKey.addEventListener("click", () => {
      document.getElementById("modalApiUrl").value = state.apiUrl;
      document.getElementById("modalApiKey").value = state.apiKey;
      openModal("apiKeyModal");
    });
  }

  const btnSaveKey = document.getElementById("btnSaveApiKey");
  if (btnSaveKey) {
    btnSaveKey.addEventListener("click", () => {
      const url = document.getElementById("modalApiUrl").value.trim();
      const key = document.getElementById("modalApiKey").value.trim();
      if (!url || !key) {
        alert("Informe a URL da API e a API Key.");
        return;
      }
      state.apiUrl = normalizarBaseUrl(url.startsWith("http") ? url : `https://${url}`);
      state.apiKey = key;
      localStorage.setItem("dusono_api_url", state.apiUrl);
      localStorage.setItem("dusono_api_key", state.apiKey);
      atualizarStatusKeyLogin();
      closeModal("apiKeyModal");
    });
  }

  if (linkReset) {
    linkReset.addEventListener("click", (e) => {
      e.preventDefault();
      if (confirm("Deseja abrir a página de recuperação de senha no navegador?")) {
        window.open("https://seu-sistema.com.br/resetar-senha", "_blank");
      }
    });
  }

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const feedback = document.getElementById("loginFeedback");
      const btn = document.getElementById("btnLoginSubmit");
      const usuario = document.getElementById("loginUser").value.trim();
      const senha = document.getElementById("loginPassword").value.trim();
      const perfil = getPerfilLogin();

      if (!state.apiKey) {
        document.getElementById("modalApiUrl").value = state.apiUrl;
        document.getElementById("modalApiKey").value = state.apiKey;
        openModal("apiKeyModal");
        return;
      }

      if (!usuario || !senha) {
        feedback.textContent = "Por favor, preencha usuário e senha.";
        return;
      }

      feedback.textContent = "";
      btn.disabled = true;
      btn.textContent = "AUTENTICANDO...";

      try {
        const data = await apiFetch("/api/v1/login", {
          method: "POST",
          body: JSON.stringify({ usuario, senha, api_key: state.apiKey, perfil }),
        });
        state.token = (data.token || "").trim();
        state.username = usuario;
        localStorage.setItem("dusono_token", state.token);
        localStorage.setItem("dusono_username", usuario);
        if (data.parceiro) {
          localStorage.setItem("dusono_parceiro", JSON.stringify(data.parceiro));
        }
        window.location.href = "principal_2.html";
      } catch (err) {
        feedback.textContent = `Erro: ${err.message}`;
      } finally {
        btn.disabled = false;
        btn.textContent = "ENTRAR";
      }
    });
  }
}

function getPerfilLogin() {
  const checked = document.querySelector('input[name="perfil"]:checked');
  return checked ? checked.value : "logista";
}

function atualizarStatusKeyLogin() {
  const lbl = document.getElementById("lblKeyStatus");
  const btn = document.getElementById("btnOpenKeyModal");
  if (!lbl || !btn) return;
  const host = state.apiUrl.replace(/^https?:\/\//, "").split("/")[0];
  const perfilTxt = getPerfilLogin() === "fabrica" ? "Fábrica" : "Logista";
  if (state.apiKey) {
    lbl.textContent = `● ${perfilTxt} OK · ${host}`;
    lbl.className = "status-label status-ok";
    btn.textContent = "Alterar Key / URL";
  } else {
    lbl.textContent = `● Key pendente · ${host}`;
    lbl.className = "status-label status-err";
    btn.textContent = "🔑 Informar Key / URL";
  }
}

// ==================== PAINEL PRINCIPAL (SPA) ====================
function initMainApp() {
  if (!exigirLoginOuRedirecionar()) return;

  const savedParceiro = localStorage.getItem("dusono_parceiro");
  if (savedParceiro) {
    try { state.parceiro = { ...state.parceiro, ...JSON.parse(savedParceiro) }; } catch {}
  }

  atualizarHeaderParceiro();
  atualizarRodape();
  setInterval(atualizarRodape, 30000);

  // Partículas zzz na Home
  criarParticulasZzz();

  // Inicializa data de período do inventário
  const dtPer = document.getElementById("invPeriodo");
  if (dtPer) {
    const now = new Date();
    dtPer.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }

  // Inicializa filtros de mês/ano em Vendas
  initVendasFiltros();

  // Inicializa primeira linha em Novo Pedido
  adicionarLinhaPedido(false);

  // Carrega dados iniciais
  carregarParceiroApi();
  navegar("home");

  // Atalho F5 para Refresh customizado
  document.addEventListener("keydown", (e) => {
    if (e.key === "F5") {
      e.preventDefault();
      sincronizarTudo();
    }
  });
}

function criarParticulasZzz() {
  const layer = document.getElementById("zzzLayer");
  if (!layer) return;
  const glyphs = ["z", "Z", "ZZ", "z", "zzz"];
  for (let i = 0; i < 10; i++) {
    const span = document.createElement("span");
    span.className = "zzz-particle";
    span.textContent = glyphs[i % glyphs.length];
    span.style.left = `${40 + Math.random() * 25}%`;
    span.style.top = `${55 + Math.random() * 20}%`;
    span.style.fontSize = `${16 + Math.random() * 14}px`;
    span.style.animationDuration = `${3 + Math.random() * 2}s`;
    span.style.animationDelay = `${Math.random() * 3}s`;
    layer.appendChild(span);
  }
}

function isAcertoPendentePagamento(parceiro) {
  const p = parceiro || {};
  const flag = Boolean(
    p.acerto_pendente_pagamento ??
      p.tem_acerto_fechado_pendente ??
      p.pendente_pagamento ??
      false
  );
  const valorPendente = Number(p.acerto_pendente_valor) || 0;
  return flag || valorPendente > 0;
}

function atualizarHeaderParceiro() {
  const p = state.parceiro || {};
  const limite = Number(p.limite_credito) || 0;
  const usado = Number(p.credito_usado) || 0;
  const disp = Math.max(0, limite - usado);
  const pct = limite > 0 ? Math.min(100, (usado / limite) * 100) : 0;
  const pctTexto = limite > 0 ? `${Math.round(pct)}%` : "—";
  const pendentePagamento = isAcertoPendentePagamento(p);
  const valorPendenteRaw = Math.max(0, Number(p.acerto_pendente_valor) || 0);
  const valorPendenteUsado = limite > 0 ? Math.min(usado, valorPendenteRaw) : 0;
  const usadoSemPendencia = Math.max(0, usado - valorPendenteUsado);
  const pctUsadoSemPendencia = limite > 0 ? Math.min(100, (usadoSemPendencia / limite) * 100) : 0;
  const pctPendente = limite > 0
    ? Math.min(Math.max(0, 100 - pctUsadoSemPendencia), (valorPendenteUsado / limite) * 100)
    : 0;

  let estadoCredito = "ok";
  if (limite > 0 && usado >= limite) estadoCredito = "critico";
  else if (pendentePagamento) estadoCredito = "pendente";
  else if (pct >= 75) estadoCredito = "alerta";

  const loja = escaparHtml(p.nome_fantasia || p.nome || "—");
  const cnpj = escaparHtml(p.cnpj || "—");
  const telefone = escaparHtml(p.telefone || "—");
  const endereco = escaparHtml(p.endereco || "—");
  const cidadeUf = escaparHtml([p.cidade, p.estado].filter(Boolean).join(" - ") || "—");
  const responsavel = escaparHtml(p.responsavel || "—");
  const tituloBarra = pendentePagamento
    ? escaparHtml(
        valorPendenteRaw > 0
          ? `Usado: ${formatarMoeda(usadoSemPendencia)} • Pendente de pagamento: ${formatarMoeda(valorPendenteRaw)}`
          : "Pendente de pagamento — aguardando confirmação do financeiro"
      )
    : escaparHtml(`Uso do limite: ${pctTexto}`);

  const box = document.getElementById("parceiroBox");
  if (!box) return;

  box.innerHTML = `
    <div class="parceiro-logo-wrap" onclick="navegar('home')" title="Início">
      <img
        src="imgs/logo_dusono.png"
        alt="Du'sono Colchões e Estofados"
        class="parceiro-logo-img"
        onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';"
      />
      <div class="header-logo" style="display:none;">
        <span class="header-logo-title">Du'sono</span>
        <span class="header-logo-sub">COLCHÕES E ESTOFADOS</span>
      </div>
    </div>

    <div class="parceiro-identidade">
      <div class="parceiro-topo">
        <strong class="parceiro-loja">${loja}</strong>
        <span class="parceiro-cnpj">CNPJ: ${cnpj}</span>
      </div>
      <div class="parceiro-meta-grid">
        <div class="parceiro-field"><span>Responsável:</span> <b>${responsavel}</b></div>
        <div class="parceiro-field"><span>Telefone:</span> <b>${telefone}</b></div>
        <div class="parceiro-field"><span>Endereço:</span> <b>${endereco}</b></div>
        <div class="parceiro-field"><span>Cidade/UF:</span> <b>${cidadeUf}</b></div>
      </div>
    </div>

    <div class="parceiro-credito credito-${estadoCredito}">
      <div class="credito-linha">
        <span>Limite: <b>${formatarMoeda(limite)}</b></span>
        <span>${pendentePagamento ? '<b>Pendente de pagamento</b>' : `Uso: <b>${pctTexto}</b>`}</span>
      </div>
      <div class="credito-bar credito-bar-split" aria-hidden="true" title="${tituloBarra}">
        <div class="credito-bar-usado" style="width:${pctUsadoSemPendencia.toFixed(1)}%"></div>
        <div class="credito-bar-pendente" style="width:${pctPendente.toFixed(1)}%"></div>
      </div>
      <div class="credito-linha credito-valores">
        <span>Usado: <b>${formatarMoeda(usado)}</b></span>
        <span>Disponível: <b>${formatarMoeda(disp)}</b></span>
      </div>
    </div>
  `;
}

function atualizarRodape() {
  const agora = new Date();
  const saudacao = saudacaoPorHora(agora.getHours());
  const resp = state.parceiro.responsavel && state.parceiro.responsavel !== "Responsável não informado"
    ? state.parceiro.responsavel
    : state.username;
  const elSaud = document.getElementById("footerGreeting");
  const elData = document.getElementById("footerDate");
  if (elSaud) elSaud.textContent = `${saudacao}, ${resp}.`;
  if (elData) {
    elData.textContent = agora.toLocaleDateString("pt-BR", {
      weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
  }
}

function navegar(pagina) {
  if (!exigirLoginOuRedirecionar()) return;

  document.querySelectorAll(".page-section").forEach((sec) => sec.classList.add("hidden"));
  const target = document.getElementById(`page-${pagina}`);
  if (target) target.classList.remove("hidden");

  if (pagina === "produtos" && state.produtos.length === 0) carregarProdutosApi(true);
  if (pagina === "novo-pedido" && state.produtos.length === 0) carregarProdutosApi(true);
  if (pagina === "acompanhar-pedidos") carregarPedidosApi(true);
  if (pagina === "vendas") {
    atualizarVendasKpis();
    carregarVendasApi(true);
  }
  if (pagina === "inventario") carregarInventarioApi(true);
  if (pagina === "perfil") atualizarTelaPerfil();
}

async function sincronizarTudo() {
  if (!exigirLoginOuRedirecionar()) return;

  setLoading(true, "Sincronizando...");
  try {
    await Promise.allSettled([
      carregarParceiroApi(),
      carregarProdutosApi(true),
      carregarPedidosApi(true),
      carregarInventarioApi(true),
    ]);
    atualizarVendasKpis();
    atualizarRodape();
  } finally {
    setLoading(false);
  }
}

function confirmarSaida() {
  if (confirm("Deseja realmente fechar e deslogar do sistema?")) {
    limparSessaoAutenticacao();
    window.location.href = "index.html";
  }
}

async function aplicarAtualizacaoParceiroResposta(resp) {
  if (!resp || typeof resp !== "object") return false;
  let mudou = false;

  if (resp.parceiro && typeof resp.parceiro === "object") {
    state.parceiro = { ...state.parceiro, ...resp.parceiro };
    mudou = true;
  } else {
    const patch = {};
    if (resp.limite_credito !== undefined && resp.limite_credito !== null) {
      patch.limite_credito = Number(resp.limite_credito) || 0;
    }
    if (resp.credito_usado !== undefined && resp.credito_usado !== null) {
      patch.credito_usado = Number(resp.credito_usado) || 0;
    }
    if (resp.acerto_pendente_pagamento !== undefined) {
      patch.acerto_pendente_pagamento = Boolean(resp.acerto_pendente_pagamento);
    }
    if (resp.acerto_pendente_valor !== undefined && resp.acerto_pendente_valor !== null) {
      patch.acerto_pendente_valor = Number(resp.acerto_pendente_valor) || 0;
    }
    if (Object.keys(patch).length > 0) {
      state.parceiro = { ...state.parceiro, ...patch };
      mudou = true;
    }
  }

  if (mudou) {
    localStorage.setItem("dusono_parceiro", JSON.stringify(state.parceiro));
    atualizarHeaderParceiro();
    if (document.getElementById("vendasKpiLimite")) {
      atualizarVendasKpis();
    }
  }
  return mudou;
}

async function carregarParceiroApi() {
  if (!state.apiKey || !estaLogado()) return;
  try {
    const q = state.parceiro.id ? `?parceiro_id=${encodeURIComponent(state.parceiro.id)}` : "";
    const payload = await apiFetch(`/api/v1/parceiro${q}`);
    const dados = payload.parceiro || payload;
    if (dados && typeof dados === "object") {
      state.parceiro = { ...state.parceiro, ...dados };
      localStorage.setItem("dusono_parceiro", JSON.stringify(state.parceiro));
      atualizarHeaderParceiro();
      if (document.getElementById("vendasKpiLimite")) {
        atualizarVendasKpis();
      }
    }
  } catch (err) {
    console.warn("Falha ao sincronizar dados do parceiro:", err);
  }
}

// ==================== PRODUTOS (produtos.pyw) ====================
async function carregarProdutosApi(silencioso = false) {
  setLoading(true, "Carregando produtos...");
  try {
    const data = await apiFetch("/api/v1/produtos");
    const lista = Array.isArray(data) ? data : (data.produtos || []);
    state.produtos = lista.map(normalizarProduto);
  } catch (err) {
    if (state.produtos.length === 0) state.produtos = MOCK_PRODUTOS.map(normalizarProduto);
    if (!silencioso) alert(`API de Produtos indisponível (${err.message}). Exibindo catálogo de demonstração.`);
  } finally {
    setLoading(false);
    popularFiltrosProdutos();
    popularDatalistProdutos();
    aplicarFiltrosProdutos();
  }
}

function normalizarProduto(p) {
  return {
    id: p.id,
    codigo: String(p.codigo || p.sku || "").toUpperCase(),
    nome: String(p.nome || p.descricao || "Produto sem descrição"),
    tipo: String(p.tipo || p.tipo_nome || "Geral"),
    categoria: String(p.categoria || "PRATA").toUpperCase(),
    preco: Number(p.preco ?? p.preco_unitario ?? 0) || 0,
    estoque: Math.max(0, parseInt(p.estoque ?? p.estoque_qtd ?? 0, 10) || 0),
    ativo: p.ativo !== false,
    imagem_url: p.imagem_url || p.imagem || "",
    detalhes: p.detalhes || p.descricao || "Sem detalhes adicionais.",
  };
}

function popularFiltrosProdutos() {
  const selTipo = document.getElementById("prodFiltroTipo");
  const selCat = document.getElementById("prodFiltroCat");
  if (!selTipo || !selCat) return;

  const tipos = [...new Set(state.produtos.map((p) => p.tipo).filter(Boolean))].sort();
  selTipo.innerHTML = `<option value="">Todos os tipos</option>` + tipos.map((t) => `<option value="${escaparHtml(t)}">${escaparHtml(t)}</option>`).join("");

  const cats = [...new Set(state.produtos.map((p) => p.categoria).filter(Boolean))].sort();
  selCat.innerHTML = `<option value="">Todas</option>` + cats.map((c) => `<option value="${escaparHtml(c)}">${escaparHtml(c)}</option>`).join("");
}

function popularDatalistProdutos() {
  const dl = document.getElementById("datalistProdutos");
  if (!dl) return;
  dl.innerHTML = state.produtos.map((p) => `<option value="${escaparHtml(p.codigo)} - ${escaparHtml(p.nome)}">`).join("");
}

function extrairCodigoBuscaProduto(valor) {
  const limpo = String(valor || "").trim().toLowerCase();
  if (!limpo) return "";
  if (limpo.includes(" - ")) {
    return limpo.split(" - ")[0].trim();
  }
  return limpo;
}

function aplicarFiltrosProdutos() {
  const buscaBruta = (document.getElementById("prodBusca")?.value || "").trim().toLowerCase();
  const codigoAlvo = extrairCodigoBuscaProduto(buscaBruta);
  const veioDoDatalist = buscaBruta.includes(" - ");

  const tipo = document.getElementById("prodFiltroTipo")?.value || "";
  const cat = document.getElementById("prodFiltroCat")?.value || "";
  const ordem = document.getElementById("prodFiltroOrdem")?.value || "relevancia";

  let lista = state.produtos.filter((p) => {
    if (tipo && p.tipo !== tipo) return false;
    if (cat && p.categoria !== cat) return false;
    if (buscaBruta) {
      const codProd = String(p.codigo || "").toLowerCase();
      if (veioDoDatalist) {
        if (codProd !== codigoAlvo && !codProd.includes(codigoAlvo)) return false;
      } else {
        const alvo = `${p.codigo} ${p.nome} ${p.tipo} ${p.categoria}`.toLowerCase();
        if (!buscaBruta.split(/\s+/).every((tok) => alvo.includes(tok))) return false;
      }
    }
    return true;
  });

  if (ordem === "menor") lista.sort((a, b) => a.preco - b.preco);
  else if (ordem === "maior") lista.sort((a, b) => b.preco - a.preco);
  else if (ordem === "az") lista.sort((a, b) => a.nome.localeCompare(b.nome));

  state.produtosFiltrados = lista;
  state.paginaAtual = 1;
  renderizarProdutosGrid();
}

function limparFiltrosProdutos() {
  document.getElementById("prodBusca").value = "";
  document.getElementById("prodFiltroTipo").value = "";
  document.getElementById("prodFiltroCat").value = "";
  document.getElementById("prodFiltroOrdem").value = "relevancia";
  aplicarFiltrosProdutos();
}

function renderizarProdutosGrid() {
  const grid = document.getElementById("produtosGrid");
  const lblRes = document.getElementById("prodResultados");
  const lblPag = document.getElementById("prodPagLabel");
  const btnAnt = document.getElementById("prodBtnAnt");
  const btnProx = document.getElementById("prodBtnProx");
  if (!grid) return;

  const total = state.produtosFiltrados.length;
  const totalPag = Math.max(1, Math.ceil(total / ITENS_POR_PAGINA));
  state.paginaAtual = Math.min(Math.max(1, state.paginaAtual), totalPag);

  const ini = (state.paginaAtual - 1) * ITENS_POR_PAGINA;
  const pagItens = state.produtosFiltrados.slice(ini, ini + ITENS_POR_PAGINA);

  if (lblRes) lblRes.textContent = total ? `${total} produto(s) — ${ini + 1}–${Math.min(ini + ITENS_POR_PAGINA, total)}` : "0 produto(s)";
  if (lblPag) lblPag.textContent = `Página ${state.paginaAtual} de ${totalPag}`;
  if (btnAnt) btnAnt.disabled = state.paginaAtual <= 1;
  if (btnProx) btnProx.disabled = state.paginaAtual >= totalPag;

  if (pagItens.length === 0) {
    grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:40px; color:var(--text-muted);">Nenhum produto encontrado para o filtro informado.</div>`;
    return;
  }

  grid.innerHTML = pagItens.map((p) => `
    <div class="produto-card" onclick="abrirDetalheProduto(${Number(p.id)})">
      <div class="produto-img-box">
        ${p.imagem_url ? `<img src="${escaparHtml(p.imagem_url)}" alt="${escaparHtml(p.nome)}" />` : `<span>${escaparHtml(p.codigo)}</span>`}
      </div>
      <div class="produto-meta">
        <span class="produto-sku">${escaparHtml(p.codigo)}</span>
        <span class="${p.ativo ? "badge-ativo" : "badge-inativo"}">${p.ativo ? "ATIVO" : "INATIVO"}</span>
      </div>
      <div class="produto-preco">${formatarMoeda(p.preco)}</div>
      <div class="produto-nome">${escaparHtml(p.nome)}</div>
      <div class="produto-foot">
        <span class="${p.estoque > 0 ? "estoque-ok" : "estoque-zero"}">${p.estoque > 0 ? `Estoque: ${p.estoque}` : "Sem estoque"}</span>
        <span class="text-muted">${escaparHtml(p.tipo)} • ${escaparHtml(p.categoria)}</span>
      </div>
    </div>
  `).join("");
}

function mudarPaginaProdutos(delta) {
  state.paginaAtual += delta;
  renderizarProdutosGrid();
}

function abrirDetalheProduto(id) {
  const p = state.produtos.find((x) => x.id === id);
  if (!p) return;
  document.getElementById("detProdTitle").textContent = `${p.codigo} — ${p.nome}`;
  document.getElementById("detProdBody").innerHTML = `
    <div class="produto-img-box" style="height:160px;">
      ${p.imagem_url ? `<img src="${escaparHtml(p.imagem_url)}" alt="${escaparHtml(p.nome)}" />` : `<span>${escaparHtml(p.codigo)}</span>`}
    </div>
    <div class="text-muted" style="font-size:12px; font-weight:700;">${escaparHtml(p.categoria)} • ${escaparHtml(p.tipo)} • ${p.estoque > 0 ? `Estoque: ${p.estoque} un.` : "Sem estoque"}</div>
    <h2 style="font-size:18px; color:var(--text);">${escaparHtml(p.nome)}</h2>
    <div class="info-banner" style="font-size:20px; font-weight:800;">${formatarMoeda(p.preco)}</div>
    <p style="font-size:13px; color:var(--text);">${escaparHtml(p.detalhes)}</p>
  `;
  openModal("detalheProdutoModal");
}

function imprimirTabelaProdutos() {
  window.print();
}

// ==================== NOVO PEDIDO (novo_pedido.pyw) ====================
function buscarProdutoExatoPorCodigo(valor) {
  const limpo = String(valor || "").trim().toUpperCase();
  if (!limpo) return null;
  const codigo = limpo.includes(" - ") ? limpo.split(" - ")[0].trim() : limpo;
  return (
    state.produtos.find(
      (p) => String(p.codigo || "").trim().toUpperCase() === codigo && p.ativo !== false
    ) || null
  );
}

function encontrarProdutoPorTermo(termo) {
  return buscarProdutoExatoPorCodigo(termo);
}

function obterLinhasPedidoValidas() {
  return state.pedidoLinhas.filter((l) => Boolean(l.codigo));
}

function validarLinhasPedidoParaEnvio() {
  const validas = obterLinhasPedidoValidas();
  if (validas.length === 0) {
    return { ok: false, motivo: "Informe pelo menos um produto cadastrado do catálogo." };
  }
  const invalidas = validas.filter(
    (l) => !l.id || !buscarProdutoExatoPorCodigo(l.codigo)
  );
  if (invalidas.length > 0) {
    return {
      ok: false,
      motivo: `Existem itens não cadastrados ou inativos no pedido: ${invalidas.map((l) => l.codigo).join(", ")}.`,
    };
  }
  return { ok: true, validas };
}

function inserirBuscaNoCarrinho() {
  const inp = document.getElementById("pedBuscaRapida");
  const qtdInp = document.getElementById("pedBuscaQtd");
  const termo = (inp?.value || "").trim();
  const qtd = Math.max(1, parseInt(qtdInp?.value, 10) || 1);
  if (!termo) return inp?.focus();

  const prod = buscarProdutoExatoPorCodigo(termo);
  if (!prod) {
    alert("Código não encontrado no catálogo. Selecione um produto válido.");
    if (inp) {
      inp.value = "";
      inp.focus();
    }
    return;
  }

  const existente = state.pedidoLinhas.find((l) => l.codigo === prod.codigo);
  if (existente) {
    existente.id = prod.id;
    existente.descricao = prod.nome;
    existente.preco = prod.preco;
    existente.quantidade += qtd;
  } else if (state.pedidoLinhas.length > 0 && !state.pedidoLinhas[state.pedidoLinhas.length - 1].codigo) {
    const last = state.pedidoLinhas[state.pedidoLinhas.length - 1];
    last.id = prod.id;
    last.codigo = prod.codigo;
    last.descricao = prod.nome;
    last.preco = prod.preco;
    last.quantidade = qtd;
  } else {
    state.pedidoLinhas.push({
      id: prod.id,
      codigo: prod.codigo,
      descricao: prod.nome,
      preco: prod.preco,
      quantidade: qtd,
    });
  }

  inp.value = "";
  qtdInp.value = 1;
  renderizarLinhasPedido();
  inp.focus();
}

function adicionarLinhaPedido(focar = true) {
  state.pedidoLinhas.push({ id: null, codigo: "", descricao: "—", preco: 0, quantidade: 1 });
  renderizarLinhasPedido();
  if (focar) {
    const inputs = document.querySelectorAll(".ped-row-codigo");
    if (inputs.length) inputs[inputs.length - 1].focus();
  }
}

function removerLinhaPedido(idx) {
  if (state.pedidoLinhas.length <= 1) {
    state.pedidoLinhas[0] = { id: null, codigo: "", descricao: "—", preco: 0, quantidade: 1 };
  } else {
    state.pedidoLinhas.splice(idx, 1);
  }
  renderizarLinhasPedido();
}

function atualizarLinhaPedido(idx, campo, valor, inputEl = null) {
  const linha = state.pedidoLinhas[idx];
  if (!linha) return;

  if (campo === "codigo") {
    const texto = String(valor || "").trim();
    if (!texto) {
      linha.id = null;
      linha.codigo = "";
      linha.descricao = "—";
      linha.preco = 0;
      renderizarLinhasPedido();
      return;
    }

    const prod = buscarProdutoExatoPorCodigo(texto);
    if (!prod) {
      alert(`O código "${texto}" não existe no catálogo e não será adicionado ao pedido.`);
      if (inputEl) inputEl.value = linha.codigo || "";
      renderizarLinhasPedido();
      return;
    }

    linha.id = prod.id;
    linha.codigo = prod.codigo;
    linha.descricao = prod.nome;
    linha.preco = prod.preco;
  } else if (campo === "quantidade") {
    linha.quantidade = Math.max(1, parseInt(valor, 10) || 1);
  }

  renderizarLinhasPedido();
}

function renderizarLinhasPedido() {
  const tbody = document.getElementById("pedidoLinhasBody");
  if (!tbody) return;
  tbody.innerHTML = state.pedidoLinhas.map((l, idx) => {
    const subtotal = l.preco * l.quantidade;
    const codEsc = escaparHtml(l.codigo || "");
    return `
      <tr>
        <td class="text-center fw-bold text-muted">#${idx + 1}</td>
        <td>
          <input type="text" class="ped-row-codigo" list="datalistProdutos" value="${codEsc}"
            data-codigo-atual="${codEsc}"
            placeholder="Código ou modelo..." style="width:100%;"
            onchange="atualizarLinhaPedido(${idx}, 'codigo', this.value, this)"
            onblur="const atual=(this.dataset.codigoAtual||'').toUpperCase(); const dig=this.value.trim().toUpperCase(); if(dig && dig!==atual) atualizarLinhaPedido(${idx}, 'codigo', this.value, this);" />
        </td>
        <td class="${l.preco > 0 ? "text-primary fw-bold" : "text-muted"}">${escaparHtml(l.descricao)}</td>
        <td><input type="text" class="frozen-input" value="${formatarMoeda(l.preco)}" readonly style="width:120px;" /></td>
        <td>
          <input type="number" min="1" max="9999" value="${l.quantidade}" style="width:76px; text-align:center;"
            onchange="atualizarLinhaPedido(${idx}, 'quantidade', this.value, this)" />
        </td>
        <td><input type="text" class="subtotal-input" value="${formatarMoeda(subtotal)}" readonly style="width:125px;" /></td>
        <td class="text-center"><button class="btn-danger-soft" onclick="removerLinhaPedido(${idx})" title="Remover">✕</button></td>
      </tr>
    `;
  }).join("");

  const validos = state.pedidoLinhas.filter((l) => l.codigo && l.id);
  const totalUn = validos.reduce((s, l) => s + l.quantidade, 0);
  const totalVal = validos.reduce((s, l) => s + l.preco * l.quantidade, 0);

  document.getElementById("pedResumoTexto").textContent = `Resumo: ${validos.length} item(ns) • ${totalUn} un.`;
  document.getElementById("pedTotalValor").textContent = formatarMoeda(totalVal);
}

function abrirResumoPedido() {
  const validacao = validarLinhasPedidoParaEnvio();
  if (!validacao.ok) {
    alert(validacao.motivo);
    return;
  }
  const validos = validacao.validas;
  const obs = document.getElementById("pedObs").value.trim();
  const totalUn = validos.reduce((s, l) => s + l.quantidade, 0);
  const totalVal = validos.reduce((s, l) => s + l.preco * l.quantidade, 0);

  document.getElementById("resumoPedidoBody").innerHTML = `
    <div class="table-wrap">
      <table>
        <thead><tr><th>Código</th><th>Descrição</th><th class="text-center">Qtd</th><th class="text-right">Preço Congelado</th><th class="text-right">Subtotal</th></tr></thead>
        <tbody>
          ${validos.map((l) => `
            <tr>
              <td>${escaparHtml(l.codigo)}</td><td>${escaparHtml(l.descricao)}</td>
              <td class="text-center">${l.quantidade}</td>
              <td class="text-right">${formatarMoeda(l.preco)}</td>
              <td class="text-right">${formatarMoeda(l.preco * l.quantidade)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
    ${obs ? `<p style="font-size:12px;"><b>Observações:</b> ${escaparHtml(obs)}</p>` : ""}
    <div class="info-banner fw-bold">Total: ${validos.length} código(s) • ${totalUn} unidade(s) • ${formatarMoeda(totalVal)}</div>
  `;
  openModal("resumoPedidoModal");
}

async function confirmarEnvioPedido() {
  const validacao = validarLinhasPedidoParaEnvio();
  if (!validacao.ok) {
    alert(validacao.motivo);
    return;
  }
  const validos = validacao.validas;
  const obs = document.getElementById("pedObs").value.trim();
  const hoje = new Date();
  const prefixo = `${hoje.getFullYear()}${String(hoje.getMonth() + 1).padStart(2, "0")}${String(hoje.getDate()).padStart(2, "0")}`;
  const numero = `PED-${prefixo}-${String(state.seqPedido++).padStart(3, "0")}`;
  const totalVal = validos.reduce((s, l) => s + l.preco * l.quantidade, 0);

  const payload = {
    numero,
    obs,
    itens: validos.map((l) => ({
      id: l.id,
      codigo: l.codigo,
      descricao: l.descricao,
      quantidade: l.quantidade,
      preco_congelado: l.preco.toFixed(2),
    })),
  };

  setLoading(true, "Enviando pedido...");
  try {
    const resp = await apiFetch("/api/v1/pedidos/", { method: "POST", body: JSON.stringify(payload) });
    state.pedidos.unshift({
      ...payload,
      ...resp,
      numero: resp.numero || numero,
      status: resp.status || "Criado",
      total_congelado: resp.total_congelado ?? totalVal,
      criado_em: resp.criado_em || new Date().toLocaleString("pt-BR"),
    });
    closeModal("resumoPedidoModal");
    state.pedidoLinhas = [];
    document.getElementById("pedObs").value = "";
    adicionarLinhaPedido(false);

    await aplicarAtualizacaoParceiroResposta(resp);
    await carregarParceiroApi();

    alert(`Pedido ${resp.numero || numero} registado com sucesso!`);
    navegar("acompanhar-pedidos");
  } catch (err) {
    alert(`Não foi possível enviar o pedido para a API: ${err.message}`);
  } finally {
    setLoading(false);
  }
}

// ==================== ACOMPANHAR PEDIDOS (acompanhar_pedidos.pyw) ====================
async function carregarPedidosApi(silencioso = false) {
  setLoading(true, "Buscando pedidos...");
  try {
    const data = await apiFetch("/api/v1/pedidos/");
    state.pedidos = Array.isArray(data) ? data : (data.results || []);
  } catch (err) {
    if (!silencioso) alert(`Não foi possível carregar pedidos da API: ${err.message}`);
  } finally {
    setLoading(false);
    aplicarFiltrosPedidos();
  }
}

function aplicarFiltrosPedidos() {
  const termo = (document.getElementById("acompBusca")?.value || "").trim().toLowerCase();
  const statusAlvo = document.getElementById("acompStatus")?.value || "Todos";

  state.pedidosFiltrados = state.pedidos.filter((p) => {
    const st = p.status || "Criado";
    if (statusAlvo !== "Todos" && st !== statusAlvo) return false;
    if (termo) {
      const cods = (p.itens || []).map((i) => i.codigo).join(" ").toLowerCase();
      const alvo = `${p.numero || ""} ${p.obs || ""} ${p.loja_nome || ""} ${normalizarChaveNfe(p.chave_nf)} ${cods}`.toLowerCase();
      if (!alvo.includes(termo)) return false;
    }
    return true;
  });

  renderizarTabelaPedidos();
}

function limparFiltrosPedidos() {
  document.getElementById("acompBusca").value = "";
  document.getElementById("acompStatus").value = "Todos";
  aplicarFiltrosPedidos();
}

function renderizarTabelaPedidos() {
  const lista = state.pedidosFiltrados;
  const emAnalise = lista.filter((p) => p.status === "Em análise").length;
  const unidades = lista.reduce((s, p) => s + (p.itens || []).reduce((a, i) => a + (parseInt(i.quantidade, 10) || 0), 0), 0);
  const valor = lista.reduce((s, p) => s + (Number(p.total_congelado) || 0), 0);

  document.getElementById("kpiPedTotal").textContent = lista.length;
  document.getElementById("kpiPedAnalise").textContent = emAnalise;
  document.getElementById("kpiPedUnidades").textContent = unidades;
  document.getElementById("kpiPedValor").textContent = formatarMoeda(valor);
  document.getElementById("acompContador").textContent = `Exibindo ${lista.length} de ${state.pedidos.length} pedido(s)`;

  const tbody = document.getElementById("acompTabelaBody");
  if (!tbody) return;
  if (lista.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted" style="padding:24px;">Nenhum pedido encontrado.</td></tr>`;
    return;
  }

  tbody.innerHTML = lista.map((p, idx) => {
    const itens = p.itens || [];
    const un = itens.reduce((s, i) => s + (parseInt(i.quantidade, 10) || 0), 0);
    const st = p.status || "Criado";
    return `
      <tr>
        <td class="fw-bold">${escaparHtml(p.numero || "—")}</td>
        <td>${escaparHtml(p.criado_em || p.dia_criacao || "—")}</td>
        <td class="text-center">${itens.length}</td>
        <td class="text-center">${un}</td>
        <td class="text-right fw-bold">${formatarMoeda(p.total_congelado)}</td>
        <td class="text-center"><span class="status-badge ${statusClass(st)}">${escaparHtml(st)}</span></td>
        <td class="text-center"><button class="btn-secondary" onclick="abrirDetalhesPedido(${idx})">Detalhes</button></td>
      </tr>
    `;
  }).join("");
}

function abrirDetalhesPedido(idx) {
  const p = state.pedidosFiltrados[idx];
  if (!p) return;
  const chave = normalizarChaveNfe(p.chave_nf);
  const mostrarNf = ["Faturado", "Em rota", "Entregue"].includes(p.status) && Boolean(chave);
  const podeConfirmar = p.status === "Em rota" && p.id;

  document.getElementById("detPedidoTitle").textContent = `Detalhes do Pedido — ${p.numero || "—"}`;
  document.getElementById("detPedidoBody").innerHTML = `
    <div class="info-banner">
      <b>Pedido:</b> ${escaparHtml(p.numero || "—")} • <b>Status:</b> ${escaparHtml(p.status || "Criado")} • <b>Data:</b> ${escaparHtml(p.criado_em || "—")}<br>
      <b>Loja:</b> ${escaparHtml(p.loja_nome || state.parceiro.nome)} • <b>CNPJ:</b> ${escaparHtml(p.parceiro_cnpj || state.parceiro.cnpj)}
    </div>
    ${mostrarNf ? `
      <div class="nf-box">
        <div><b>NF-e:</b> <code style="font-family:Consolas,monospace;">${escaparHtml(formatarChaveNfe(chave))}</code></div>
        <button class="btn-secondary" onclick="copiarTextoSeguro('${escaparHtml(chave)}').then(() => alert('Chave copiada!'));">Copiar chave</button>
      </div>
    ` : ""}
    <div class="table-wrap">
      <table>
        <thead><tr><th>Código</th><th>Descrição</th><th class="text-center">Qtd</th><th class="text-right">Preço Congelado</th><th class="text-right">Subtotal</th></tr></thead>
        <tbody>
          ${(p.itens || []).map((i) => {
            const sub = i.subtotal ?? (Number(i.preco_congelado) * Number(i.quantidade));
            return `<tr><td>${escaparHtml(i.codigo)}</td><td>${escaparHtml(i.descricao)}</td><td class="text-center">${i.quantidade}</td><td class="text-right">${formatarMoeda(i.preco_congelado)}</td><td class="text-right">${formatarMoeda(sub)}</td></tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>
    ${p.obs ? `<p style="font-size:12px;"><b>Observações:</b> ${escaparHtml(p.obs)}</p>` : ""}
    <div class="fw-bold text-primary">Total Congelado: ${formatarMoeda(p.total_congelado)}</div>
  `;

  const btnConf = document.getElementById("btnConfirmarEntregaModal");
  if (podeConfirmar) {
    btnConf.classList.remove("hidden");
    btnConf.onclick = () => confirmarEntregaPedido(p.id);
  } else {
    btnConf.classList.add("hidden");
  }
  openModal("detalhesPedidoModal");
}

async function confirmarEntregaPedido(pedidoId) {
  if (!confirm("Confirma o recebimento deste pedido?")) return;
  try {
    const resp = await apiFetch(`/api/v1/pedidos/${pedidoId}/confirmar-entrega/`, { method: "POST" });
    await aplicarAtualizacaoParceiroResposta(resp);
    await carregarParceiroApi();
    alert("Entrega confirmada com sucesso.");
    closeModal("detalhesPedidoModal");
    await carregarPedidosApi(true);
  } catch (err) {
    alert(`Falha ao confirmar entrega: ${err.message}`);
  }
}

// ==================== VENDAS INFORMATIVO (principal.pyw) ====================
function initVendasFiltros() {
  const meses = ["Todos os meses", "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const selMes = document.getElementById("vendasMes");
  const selAno = document.getElementById("vendasAno");
  if (!selMes || !selAno) return;
  const now = new Date();
  selMes.innerHTML = meses.map((m, i) => `<option value="${i}" ${i === now.getMonth() + 1 ? "selected" : ""}>${m}</option>`).join("");
  let anosHtml = "";
  for (let a = now.getFullYear() + 1; a >= now.getFullYear() - 5; a--) {
    anosHtml += `<option value="${a}" ${a === now.getFullYear() ? "selected" : ""}>${a}</option>`;
  }
  selAno.innerHTML = anosHtml;
}

function atualizarVendasKpis() {
  const limite = Number(state.parceiro.limite_credito) || 0;
  const usado = Number(state.parceiro.credito_usado) || 0;
  const disp = limite > 0 ? Math.max(0, limite - usado) : 0;
  const pct = limite > 0 ? ((usado / limite) * 100).toFixed(1) + "%" : "—";

  const elLimite = document.getElementById("vendasKpiLimite");
  const elUsado = document.getElementById("vendasKpiUsado");
  const elDisp = document.getElementById("vendasKpiDisp");
  const elPct = document.getElementById("vendasKpiPct");
  const elLoja = document.getElementById("vendasInfoLoja");
  const elCnpj = document.getElementById("vendasInfoCnpj");

  if (elLimite) elLimite.textContent = formatarMoeda(limite);
  if (elUsado) elUsado.textContent = formatarMoeda(usado);
  if (elDisp) elDisp.textContent = formatarMoeda(disp);
  if (elPct) elPct.textContent = pct;
  if (elLoja) elLoja.textContent = `Loja: ${state.parceiro.nome} (${state.parceiro.cidade} - ${state.parceiro.estado})`;
  if (elCnpj) elCnpj.textContent = `CNPJ: ${state.parceiro.cnpj}`;
}

async function carregarVendasApi(silencioso = false) {
  const mes = document.getElementById("vendasMes")?.value || "";
  const ano = document.getElementById("vendasAno")?.value || "";
  const params = new URLSearchParams();
  if (state.parceiro.id) params.set("parceiro_id", state.parceiro.id);
  if (mes && mes !== "0") params.set("mes", mes);
  if (ano) params.set("ano", ano);

  try {
    const data = await apiFetch(`/api/v1/vendas-diarias?${params.toString()}`);
    state.vendas = Array.isArray(data) ? data : (data.resultados || data.results || []);
  } catch (err) {
    state.vendas = [];
    if (!silencioso) alert(`API de vendas indisponível: ${err.message}`);
  }
  renderizarVendasTabela();
}

function renderizarVendasTabela() {
  const tbody = document.getElementById("vendasTabelaBody");
  if (!tbody) return;
  const total = state.vendas.reduce((s, r) => s + (Number(r.valor) || 0), 0);
  document.getElementById("vendasTotalPeriodo").textContent = `Total no filtro: ${formatarMoeda(total)} (${state.vendas.length} lançamentos)`;

  if (state.vendas.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted" style="padding:20px;">Nenhum lançamento encontrado para o período.</td></tr>`;
    return;
  }
  tbody.innerHTML = state.vendas.map((v) => `
    <tr>
      <td>${escaparHtml(v.data_formatada || v.data)}</td>
      <td class="text-center">${v.quantidade || 0}</td>
      <td class="text-right fw-bold">${formatarMoeda(v.valor)}</td>
      <td>${escaparHtml(v.observacao || "—")}</td>
    </tr>
  `).join("");
}

function abrirModalInformarVenda() {
  document.getElementById("vendaData").value = new Date().toISOString().split("T")[0];
  document.getElementById("vendaValor").value = "0.00";
  document.getElementById("vendaQtd").value = "1";
  document.getElementById("vendaObs").value = "";
  openModal("informarVendaModal");
}

async function salvarVendaDiaria() {
  const dataVal = document.getElementById("vendaData").value;
  const valor = Number(document.getElementById("vendaValor").value) || 0;
  let qtd = parseInt(document.getElementById("vendaQtd").value, 10) || 0;
  const obs = document.getElementById("vendaObs").value.trim();

  if (valor <= 0) {
    if (!confirm(`Poxa hoje não vendeu nada, deseja gravar valor 0 (zero) para ${dataVal}?`)) return;
    qtd = 0;
  }

  const [ano, mes] = dataVal.split("-").map(Number);
  const payload = {
    parceiro_id: state.parceiro.id,
    loja: state.parceiro.nome,
    data: dataVal,
    mes,
    ano,
    valor,
    quantidade: qtd,
    observacao: obs,
  };

  try {
    await apiFetch("/api/v1/vendas-diarias", { method: "POST", body: JSON.stringify(payload) });
    alert(`Venda de ${formatarMoeda(valor)} registrada com sucesso!`);
    closeModal("informarVendaModal");
    carregarVendasApi(true);
  } catch (err) {
    alert(`Falha ao cadastrar venda na API: ${err.message}`);
  }
}

// ==================== INVENTÁRIO (inventario.pyw) ====================
function getPeriodoInvFormatado() {
  const val = document.getElementById("invPeriodo")?.value || "";
  if (!val) {
    const n = new Date();
    return `${String(n.getMonth() + 1).padStart(2, "0")}/${n.getFullYear()}`;
  }
  const [y, m] = val.split("-");
  return `${m}/${y}`;
}

async function carregarInventarioApi(silencioso = false) {
  const periodo = getPeriodoInvFormatado();
  const statusEl = document.getElementById("invStatusMsg");
  try {
    const data = await apiFetch(`/api/v1/estoques/acerto/?periodo=${encodeURIComponent(periodo)}`);
    const lista = Array.isArray(data) ? data : (data.itens || data.items || []);
    state.inventario = lista.map((i) => ({
      codigo: String(i.codigo || "").toUpperCase(),
      descricao: i.descricao || i.nome || "Item",
      qtd_pedida: parseInt(i.qtd_pedida ?? i.pedido ?? 0, 10) || 0,
      qtd_contada: parseInt(i.qtd_contada ?? i.contado ?? 0, 10) || 0,
      preco_acerto: Number(i.preco_acerto ?? i.preco ?? 0) || 0,
    }));
    state.inventarioStatus = data.status || "Aberto";
    if (statusEl) statusEl.textContent = state.inventario.length ? "Inventário sincronizado com a API." : "Nenhum item com entrega confirmada neste período.";
  } catch (err) {
    if (statusEl) statusEl.textContent = "API de estoques indisponível.";
    if (!silencioso) alert(`Falha ao buscar inventário na API: ${err.message}`);
  }
  renderizarInventario();
}

function atualizarCorCardAcerto(valorTotal, fechado) {
  const kpiValorEl = document.getElementById("invKpiValor");
  const card = kpiValorEl ? kpiValorEl.closest(".kpi-card") : null;
  if (!card) return;
  card.classList.remove("acerto-pendente", "acerto-zerado", "acerto-fechado");
  if (fechado) {
    card.classList.add("acerto-fechado");
  } else if (valorTotal > 0) {
    card.classList.add("acerto-pendente");
  } else {
    card.classList.add("acerto-zerado");
  }
}

function renderizarInventario() {
  const filtro = (document.getElementById("invFiltro")?.value || "").trim().toLowerCase();
  const fechado = state.inventarioStatus.toLowerCase() === "fechado";
  const btnFechar = document.getElementById("btnFecharAcerto");
  if (btnFechar) {
    btnFechar.disabled = fechado;
    btnFechar.textContent = fechado ? "Acerto Fechado" : "Fechar Acerto com a Indústria";
  }

  let totPed = 0, totCont = 0, totVend = 0, totVal = 0;
  state.inventario.forEach((i) => {
    const vend = Math.max(0, i.qtd_pedida - i.qtd_contada);
    totPed += i.qtd_pedida;
    totCont += i.qtd_contada;
    totVend += vend;
    totVal += vend * i.preco_acerto;
  });

  document.getElementById("invKpiPedido").textContent = totPed;
  document.getElementById("invKpiContado").textContent = totCont;
  document.getElementById("invKpiVendido").textContent = totVend;
  document.getElementById("invKpiValor").textContent = formatarMoeda(totVal);
  atualizarCorCardAcerto(totVal, fechado);

  const visiveis = state.inventario.filter((i) => !filtro || `${i.codigo} ${i.descricao}`.toLowerCase().includes(filtro));
  const tbody = document.getElementById("invTabelaBody");
  if (!tbody) return;
  if (visiveis.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted" style="padding:20px;">Nenhum item no inventário.</td></tr>`;
    return;
  }

  tbody.innerHTML = visiveis.map((i) => {
    const vend = Math.max(0, i.qtd_pedida - i.qtd_contada);
    const val = vend * i.preco_acerto;
    const codEsc = escaparHtml(i.codigo);
    return `
      <tr>
        <td class="fw-bold">${codEsc}</td>
        <td>${escaparHtml(i.descricao)}</td>
        <td class="text-center">${i.qtd_pedida}</td>
        <td class="text-center">
          <input type="number" min="0" value="${i.qtd_contada}" ${fechado ? "disabled" : ""}
            style="width:76px; text-align:center;"
            onchange="atualizarContagemItem('${codEsc}', this.value)" />
        </td>
        <td class="text-center fw-bold">${vend}</td>
        <td class="text-right">${formatarMoeda(i.preco_acerto)}</td>
        <td class="text-right fw-bold">${formatarMoeda(val)}</td>
      </tr>
    `;
  }).join("");
}

function atualizarContagemItem(codigo, valor) {
  const item = state.inventario.find((i) => i.codigo === codigo);
  if (!item) return;
  item.qtd_contada = Math.max(0, parseInt(valor, 10) || 0);
  renderizarInventario();
  apiFetch("/api/v1/estoques/acerto/contagem/", {
    method: "POST",
    body: JSON.stringify({ periodo: getPeriodoInvFormatado(), codigo, contado: item.qtd_contada }),
  }).catch(() => {});
}

function registrarBipInventario() {
  const inp = document.getElementById("invBarcode");
  const codigo = inp.value.trim().toUpperCase();
  if (!codigo) return;
  const item = state.inventario.find((i) => i.codigo === codigo);
  const statusEl = document.getElementById("invStatusMsg");
  if (item) {
    atualizarContagemItem(codigo, item.qtd_contada + 1);
    if (statusEl) statusEl.textContent = `Bipado ${codigo}: contagem atual = ${item.qtd_contada}.`;
  } else {
    if (statusEl) statusEl.textContent = `Código '${codigo}' não encontrado no inventário.`;
  }
  inp.value = "";
  inp.focus();
}

function zerarContagemInventario() {
  state.inventario.forEach((i) => { i.qtd_contada = 0; });
  renderizarInventario();
  document.getElementById("invStatusMsg").textContent = "Contagem zerada para nova conferência.";
}

async function fecharAcertoInventario() {
  if (state.inventario.length === 0) {
    alert("Não há itens para fechar acerto.");
    return;
  }
  const periodo = getPeriodoInvFormatado();
  if (!confirm(`Confirma o fechamento do acerto do período ${periodo}?`)) return;
  const itens = state.inventario.map((i) => {
    const vendido = Math.max(0, i.qtd_pedida - i.qtd_contada);
    return { ...i, qtd_vendida: vendido, valor_acerto: vendido * i.preco_acerto };
  });
  const total_acerto = itens.reduce((s, i) => s + i.valor_acerto, 0);
  try {
    const resp = await apiFetch("/api/v1/estoques/acerto/fechar/", {
      method: "POST",
      body: JSON.stringify({ periodo, itens, total_acerto }),
    });
    state.inventarioStatus = resp?.status || "Fechado";

    await aplicarAtualizacaoParceiroResposta(resp);
    await carregarParceiroApi();
    renderizarInventario();
    alert(`Inventário fechado (${periodo}). Total a acertar: ${formatarMoeda(total_acerto)}.`);
  } catch (err) {
    alert(`Não foi possível fechar o acerto: ${err.message}`);
  }
}

// ==================== PERFIL (perfil.pyw) ====================
function atualizarTelaPerfil() {
  const p = state.parceiro;
  document.getElementById("perfEmail").textContent = p.email || state.username || "Não informado";
  document.getElementById("perfLoja").textContent = p.nome_fantasia || p.razao_social || "—";
  document.getElementById("perfCnpj").textContent = p.cnpj || "—";
  document.getElementById("perfResp").textContent = p.responsavel || "—";
  document.getElementById("perfApiKey").value = state.apiKey;
}

function toggleSenhaInput(inputId, btn) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const show = inp.type === "password";
  inp.type = show ? "text" : "password";
  if (btn) btn.classList.toggle("active", show);
}

function salvarApiKeyPerfil() {
  const key = document.getElementById("perfApiKey").value.trim();
  const statusEl = document.getElementById("perfStatusKey");
  if (!key) {
    alert("A API Key não pode ficar vazia.");
    return;
  }
  state.apiKey = key;
  localStorage.setItem("dusono_api_key", key);
  statusEl.textContent = "API Key atualizada com sucesso.";
  statusEl.style.color = "var(--success)";
}

async function rotacionarApiKeyPerfil() {
  if (!confirm("Deseja gerar uma nova API Key? A chave atual deixará de funcionar imediatamente.")) return;
  const statusEl = document.getElementById("perfStatusKey");
  statusEl.textContent = "Rotacionando API Key...";
  try {
    const data = await apiFetch("/api/v1/perfil/rotacionar-api-key", {
      method: "POST",
      body: JSON.stringify({ usuario: state.parceiro.email || state.username }),
    });
    const nova = data.api_key || data.nova_api_key || "";
    if (!nova) throw new Error("API não retornou a nova chave.");
    state.apiKey = nova;
    localStorage.setItem("dusono_api_key", nova);
    document.getElementById("perfApiKey").value = nova;
    statusEl.textContent = "API Key rotacionada com sucesso.";
    statusEl.style.color = "var(--success)";
  } catch (err) {
    statusEl.textContent = err.message;
    statusEl.style.color = "var(--error)";
  }
}

async function trocarSenhaPerfil() {
  const atual = document.getElementById("perfSenhaAtual").value;
  const nova = document.getElementById("perfSenhaNova").value;
  const conf = document.getElementById("perfSenhaConf").value;
  const statusEl = document.getElementById("perfStatusSenha");

  if (!atual || !nova || !conf) return alert("Preencha todos os campos de senha.");
  if (nova.length < 6) return alert("A nova senha deve ter pelo menos 6 caracteres.");
  if (nova !== conf) return alert("A nova senha e a confirmação não conferem.");

  statusEl.textContent = "Salvando nova senha...";
  try {
    const data = await apiFetch("/api/v1/perfil/trocar-senha", {
      method: "POST",
      body: JSON.stringify({ usuario: state.parceiro.email || state.username, senha_atual: atual, nova_senha: nova }),
    });
    document.getElementById("perfSenhaAtual").value = "";
    document.getElementById("perfSenhaNova").value = "";
    document.getElementById("perfSenhaConf").value = "";
    statusEl.textContent = data.message || "Senha alterada com sucesso!";
    statusEl.style.color = "var(--success)";
  } catch (err) {
    statusEl.textContent = err.message;
    statusEl.style.color = "var(--error)";
  }
}

// ==================== PONTE DE COMPATIBILIDADE & PREÇOS ====================
window.Dusono = window.Dusono || {
  apiUrl: (path) => {
    const base = normalizarBaseUrl(state.apiUrl);
    return `${base}${path.startsWith("/") ? path : "/" + path}`;
  },
  getHeaders: () => apiHeaders(true),
  getSession: () => ({
    username: state.username,
    responsavel: state.parceiro?.responsavel,
    apiUrl: normalizarBaseUrl(state.apiUrl),
  }),
  saudacaoPorHora,
};

function construirMapaPrecos(lista) {
  const mapa = new Map();
  for (const p of lista) {
    const cod = String(p.codigo || p.sku || "").trim().toUpperCase();
    const preco = Number(p.preco ?? p.preco_unitario ?? 0);
    if (cod && Number.isFinite(preco) && preco >= 0) {
      mapa.set(cod, preco);
    }
  }
  return mapa;
}

async function obterMapaPrecosProdutosApi(forcarRecarga = false) {
  if (!forcarRecarga && Array.isArray(state.produtos) && state.produtos.length > 0) {
    return construirMapaPrecos(state.produtos);
  }

  let data = null;
  try {
    data = await apiFetch("/api/v1/produtos/");
  } catch (_) {
    data = await apiFetch("/api/v1/produtos");
  }

  const lista = Array.isArray(data)
    ? data
    : (data.produtos || data.results || []);
  state.produtos = lista.map(normalizarProduto);
  return construirMapaPrecos(state.produtos);
}