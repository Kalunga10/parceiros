/* ==================== SHELL & CARREGADOR DE FILHOS (DU'SONO) ==================== */
const FILHOS_PAGINAS = [
  "pages/home.html",
  "pages/produtos.html",
  "pages/novo-pedido.html",
  "pages/acompanhar-pedidos.html",
  "pages/vendas.html",
  "pages/inventario.html",
  "pages/perfil.html",
];

async function carregarPartials() {
  const outlet = document.getElementById("pagesOutlet");
  const modalsOutlet = document.getElementById("modalsOutlet");

  if (outlet) {
    const htmls = await Promise.all(
      FILHOS_PAGINAS.map(async (url) => {
        const resp = await fetch(url, { cache: "no-cache" });
        if (!resp.ok) throw new Error(`Falha ao carregar ${url} (HTTP ${resp.status})`);
        return resp.text();
      })
    );
    outlet.innerHTML = htmls.join("\n");
  }

  if (modalsOutlet) {
    const resp = await fetch("pages/modals.html", { cache: "no-cache" });
    if (resp.ok) modalsOutlet.innerHTML = await resp.text();
  }
}

function toggleMoreSheet(abrir) {
  const backdrop = document.getElementById("mobileMoreBackdrop");
  const sheet = document.getElementById("mobileMoreSheet");
  if (!backdrop || !sheet) return;
  backdrop.classList.toggle("open", Boolean(abrir));
  sheet.classList.toggle("open", Boolean(abrir));
}

function atualizarEstadoNav(pagina) {
  document.querySelectorAll(".app-menubar .menu-btn[data-nav]").forEach((btn) => {
    const rotas = (btn.getAttribute("data-nav") || "").split(/\s+/);
    btn.classList.toggle("active", rotas.includes(pagina));
  });

  document.querySelectorAll(".mobile-bottom-nav .bottom-nav-btn[data-bottom-nav]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-bottom-nav") === pagina);
  });
}

function irPara(pagina) {
  toggleMoreSheet(false);
  if (typeof navegar === "function") {
    navegar(pagina);
  } else {
    document.querySelectorAll("section[id^='page-']").forEach((sec) => {
      sec.classList.toggle("hidden", sec.id !== `page-${pagina}`);
    });
  }
  atualizarEstadoNav(pagina);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function obterResponsavel() {
  const elResp = document.getElementById("perfResp");
  const textoResp = elResp ? elResp.textContent.trim() : "";
  if (textoResp && textoResp !== "—") return textoResp;

  const boxTexto = document.getElementById("parceiroBox")?.textContent || "";
  const matchResp = boxTexto.match(/Respons[aá]vel:\s*([^\n]+)/i);
  if (matchResp && matchResp[1].trim() && matchResp[1].trim() !== "—") {
    return matchResp[1].trim();
  }

  const sessao = (window.Dusono && typeof Dusono.getSession === "function") ? Dusono.getSession() : null;
  const lerJson = (chave) => {
    try { return JSON.parse(localStorage.getItem(chave) || "null"); }
    catch (_) { return null; }
  };
  const bruta = lerJson("dusono_session");
  const userObj = lerJson("dusono_user");
  const candidatas = [
    sessao?.responsavel, sessao?.username, sessao?.usuario, sessao?.nome,
    bruta?.responsavel, bruta?.user?.responsavel, bruta?.username, bruta?.nome,
    userObj?.responsavel, userObj?.nome, userObj?.username,
    localStorage.getItem("dusono_username"),
  ];
  const achado = candidatas.find((v) => typeof v === "string" && v.trim().length > 0);
  return achado ? achado.trim() : "Parceiro";
}

function atualizarRodape() {
  const agora = new Date();
  const saudacao = (window.Dusono && typeof Dusono.saudacaoPorHora === "function")
    ? Dusono.saudacaoPorHora(agora.getHours())
    : (agora.getHours() < 12 ? "Bom dia" : agora.getHours() < 18 ? "Boa tarde" : "Boa noite");
  const dataFmt = (window.Dusono && typeof Dusono.formatarDataExtenso === "function")
    ? Dusono.formatarDataExtenso(agora)
    : agora.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const elGreeting = document.getElementById("footerGreeting");
  const elDate = document.getElementById("footerDate");
  if (elGreeting) elGreeting.textContent = `${saudacao}, ${obterResponsavel()}.`;
  if (elDate) elDate.textContent = dataFmt;
}

// ==================== SELEÇÃO DE BASE DE PREÇO NO INVENTÁRIO ====================
let invBasePrecoSelecionada = "pedido";
let invCatalogoPrecos = new Map();
let invPrecosOriginais = new Map();
let invConsultandoPrecos = false;

function _invNormCod(cod) { return String(cod || "").trim().toUpperCase(); }

function _invParseBRL(texto) {
  const limpo = String(texto || "").replace(/R\$/gi, "").replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, "");
  const num = parseFloat(limpo);
  return Number.isFinite(num) && num >= 0 ? num : NaN;
}

function _invFmtBRL(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function _invPeriodoFormatado() {
  const periodoRaw = document.getElementById("invPeriodo")?.value || "";
  const [ano, mes] = periodoRaw.split("-");
  return (ano && mes) ? `${mes}/${ano}` : undefined;
}

function _invGetHeaders() {
  return {
    "Content-Type": "application/json",
    ...((window.Dusono && typeof Dusono.getHeaders === "function") ? Dusono.getHeaders() : {}),
  };
}

function _invApiUrl(path) {
  return (window.Dusono && typeof Dusono.apiUrl === "function") ? Dusono.apiUrl(path) : path;
}

function atualizarUiBasePrecoInventario() {
  const btnPedido = document.getElementById("btnInvPrecoPedido");
  const btnAtual = document.getElementById("btnInvPrecoAtualizado");
  const labelEl = document.getElementById("invPriceModeLabel");
  const hintEl = document.getElementById("invPriceModeHint");

  if (btnPedido) {
    btnPedido.className = invBasePrecoSelecionada === "pedido" ? "btn-primary" : "btn-outline";
    btnPedido.disabled = invConsultandoPrecos;
  }
  if (btnAtual) {
    btnAtual.className = invBasePrecoSelecionada === "atualizado" ? "btn-primary" : "btn-outline";
    btnAtual.disabled = invConsultandoPrecos;
  }

  if (labelEl && hintEl) {
    if (invConsultandoPrecos) {
      labelEl.textContent = "Consultando preços atualizados no catálogo...";
      hintEl.textContent = "Aguarde a resposta da API.";
    } else if (invBasePrecoSelecionada === "atualizado") {
      labelEl.textContent = "Base de preço: Preço atualizado (consultado no fechamento)";
      hintEl.textContent = "Será aplicado no fechamento do acerto.";
    } else {
      labelEl.textContent = "Base de preço: Preço do dia do pedido";
      hintEl.textContent = "Mantém o preço congelado do pedido no fechamento.";
    }
  }
}

function aplicarBasePrecoNaTabelaInventario() {
  const tbody = document.getElementById("invTabelaBody");
  if (!tbody) return;

  let totalGeral = 0;
  const rows = tbody.querySelectorAll("tr");
  rows.forEach((tr) => {
    const tds = tr.querySelectorAll("td");
    if (tds.length < 7) return;
    const cod = _invNormCod(tds[0].textContent);
    if (!cod) return;

    const precoTela = _invParseBRL(tds[5].textContent);
    if (!invPrecosOriginais.has(cod) && Number.isFinite(precoTela)) {
      invPrecosOriginais.set(cod, precoTela);
    }

    const precoPedido = invPrecosOriginais.has(cod) ? invPrecosOriginais.get(cod) : (Number.isFinite(precoTela) ? precoTela : 0);
    const precoAtual = invCatalogoPrecos.has(cod) ? invCatalogoPrecos.get(cod) : precoPedido;
    const precoEfetivo = invBasePrecoSelecionada === "atualizado" ? precoAtual : precoPedido;

    const vendido = parseInt(String(tds[4].textContent || "0").replace(/[^\d-]/g, ""), 10) || 0;
    const valorLinha = Math.round(vendido * precoEfetivo * 100) / 100;
    totalGeral += valorLinha;

    tds[5].textContent = _invFmtBRL(precoEfetivo);
    tds[6].innerHTML = `<strong>${_invFmtBRL(valorLinha)}</strong>`;
  });

  const kpiValor = document.getElementById("invKpiValor");
  if (kpiValor && rows.length > 0 && rows[0].querySelectorAll("td").length >= 7) {
    kpiValor.textContent = _invFmtBRL(totalGeral);
  }
}

async function consultarPrecosCatalogoInventario() {
  invConsultandoPrecos = true;
  atualizarUiBasePrecoInventario();
  const statusEl = document.getElementById("invStatusMsg");
  if (statusEl) statusEl.textContent = "Consultando preços atualizados no catálogo...";

  try {
    const endpoints = ["/api/v1/produtos/", "/api/v1/produtos"];
    let resp = null;
    let ultimoErro = "";

    for (const ep of endpoints) {
      const r = await fetch(_invApiUrl(ep), { headers: _invGetHeaders() });
      if (r.ok) { resp = r; break; }
      ultimoErro = `HTTP ${r.status} (${ep})`;
      if (r.status !== 404) break;
    }

    if (!resp) throw new Error(ultimoErro || "HTTP 404");

    const json = await resp.json();
    const lista = Array.isArray(json)
      ? json
      : (Array.isArray(json.results) ? json.results : (Array.isArray(json.produtos) ? json.produtos : []));

    const mapa = new Map();
    for (const p of lista) {
      if (!p || typeof p !== "object") continue;
      const cod = _invNormCod(p.codigo ?? p.sku ?? p.referencia);
      const precoRaw = p.preco_unitario ?? p.preco ?? p.preco_venda ?? p.valor;
      const preco = Number(String(precoRaw ?? "").replace(",", "."));
      if (cod && Number.isFinite(preco) && preco >= 0) mapa.set(cod, preco);
    }

    invCatalogoPrecos = mapa;
    invBasePrecoSelecionada = "atualizado";
    aplicarBasePrecoNaTabelaInventario();
    if (statusEl) statusEl.textContent = `Preços atualizados carregados do catálogo (${mapa.size} produto(s) consultado(s)).`;
  } catch (err) {
    if (statusEl) statusEl.textContent = `Erro ao consultar preços atualizados: ${err.message}`;
  } finally {
    invConsultandoPrecos = false;
    atualizarUiBasePrecoInventario();
  }
}

async function selecionarBasePrecoInventario(base) {
  if (base === "atualizado") {
    await consultarPrecosCatalogoInventario();
  } else {
    invBasePrecoSelecionada = "pedido";
    atualizarUiBasePrecoInventario();
    aplicarBasePrecoNaTabelaInventario();
    const statusEl = document.getElementById("invStatusMsg");
    if (statusEl) statusEl.textContent = "Exibindo preço congelado do dia do pedido.";
  }
}

async function aplicarPrecosDoDiaInventario() {
  const btn = document.getElementById("btnInvPrecoAtualizado");
  const statusEl = document.getElementById("invStatusMsg");
  const periodo = _invPeriodoFormatado();

  if (btn) btn.disabled = true;
  if (statusEl) statusEl.textContent = "Atualizando preços do dia no servidor...";

  try {
    const url = _invApiUrl("/api/v1/estoques/acerto/precos-do-dia/");
    const resp = await fetch(url, {
      method: "POST",
      headers: _invGetHeaders(),
      body: JSON.stringify(periodo ? { periodo } : {}),
    });

    const rawText = await resp.text();
    let data = {};
    if (rawText) {
      try { data = JSON.parse(rawText); }
      catch (_) { throw new Error(`HTTP ${resp.status} em ${url}: resposta não é JSON.`); }
    }

    if (!resp.ok) throw new Error(data.detail || `HTTP ${resp.status} em ${url}`);

    if (typeof carregarInventarioApi === "function") await carregarInventarioApi(false);

    if (statusEl) {
      statusEl.textContent = `Preços atualizados no acerto (${data.atualizados ?? 0} item(ns)). Total: ${_invFmtBRL(data.total_acerto ?? 0)}`;
    }
  } catch (err) {
    if (statusEl) statusEl.textContent = `Erro: ${err.message}`;
    throw err;
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function fecharAcertoInventarioComBase() {
  if (invBasePrecoSelecionada === "atualizado") {
    try { await aplicarPrecosDoDiaInventario(); }
    catch (_) { return; }
  }
  if (typeof fecharAcertoInventario === "function") await fecharAcertoInventario();
}

// ==================== BOOTSTRAP ====================
document.addEventListener("DOMContentLoaded", async () => {
  try {
    await carregarPartials();
  } catch (err) {
    const outlet = document.getElementById("pagesOutlet");
    if (outlet) {
      outlet.innerHTML = `<div class="card page-section"><strong style="color:#991B1B;">Erro ao carregar módulos da interface: ${err.message}</strong><p>Abra este projeto via servidor HTTP (ex.: Live Server ou <code>python -m http.server</code>) para que o navegador permita carregar os arquivos de <code>pages/</code>.</p></div>`;
    }
  }

  if (typeof initMainApp === "function") initMainApp();
  atualizarRodape();
  atualizarEstadoNav("home");
  atualizarUiBasePrecoInventario();

  const splash = document.getElementById("appSplash");
  if (splash) {
    requestAnimationFrame(() => {
      setTimeout(() => splash.classList.add("hide"), 220);
    });
  }

  ["perfResp", "parceiroBox"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      new MutationObserver(atualizarRodape).observe(el, {
        childList: true, characterData: true, subtree: true,
      });
    }
  });

  const invTbody = document.getElementById("invTabelaBody");
  if (invTbody) {
    let aplicando = false;
    new MutationObserver(() => {
      if (aplicando) return;
      aplicando = true;
      aplicarBasePrecoNaTabelaInventario();
      aplicando = false;
    }).observe(invTbody, { childList: true });
  }

  setInterval(atualizarRodape, 30000);
});
