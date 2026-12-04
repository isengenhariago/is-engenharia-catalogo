/* IS Engenharia — dados do catálogo (Rev02 · 04/12/2026)
 * Fonte: Planilha Mestre de Disponibilidade (aba Imóveis), a mesma do atendente virtual.
 * O app da web (integracao-planilha/Catalogo.gs) devolve só as colunas públicas.
 * Aqui ficam apenas os dados de EMPREENDIMENTO que a planilha não tem
 * (descrição, projeto em PDF, situação da obra, entrada/financiamento do AT Home).
 */
(function (global) {
  "use strict";

  // URL do app da web (Implantar → Gerenciar implantações → URL terminada em /exec)
  const API_URL = "https://script.google.com/macros/s/AKfycbyQOGjth8LFtceflwEpNlMgA4TMz4z04KsF9_ffahjZ_AY6vbRxEYkhwDFkUltrDoJ8/exec";
  const SNAPSHOT_URL = "./imoveis.json";
  const LS_KEY = "is_catalogo_v1";

  const WHATSAPP_IS = "5562984900083";
  const WHATSAPP_CELIO = "5562999969620";

  // Empreendimentos conhecidos. "re" casa com o nome digitado na planilha.
  // Empreendimento novo sem entrada aqui aparece com card padrão (quartos/áreas da planilha).
  const EMPREENDIMENTOS = [
    { re: /at\s*home/i, chave: "athome",
      bairro: "Lançamento · Bairro Anhanguera (Goiânia)", situacao: "EM CONSTRUÇÃO",
      whatsapp: WHATSAPP_CELIO, contatoNome: "Célio",
      entradaPct: 0.20, // tabela da incorporação: 20% entrada + 80% financiamento Caixa
      quartosAuto: false, comissao: false, cols: 4,
      descricao: ["Sobrados não geminados", "3 suítes plenas, sendo 1 master com sacada",
        "Garagem coberta para 2 carros", "Sala de estar e jantar integradas",
        "Condomínio com guarita, churrasqueira, piscina e playground"],
      areaPrivativa: { "*": 186.84, "8": 189.84 },
      plantas: { "*": "./planta-situacao-at-home.pdf" },
      rendersUrl: "https://drive.google.com/drive/folders/11vUwlbAcZ-gd66KViOy7ziBG51LySVRK?usp=sharing",
      lat: -16.7196569, lng: -49.2973828 },
    { re: /nossa\s*senhora|auxiliadora/i, chave: "nsa",
      descricao: ["Casa térrea, piso em porcelanato", "Cozinha, área de serviço"],
      plantas: { "01": "./planta-situacao-ns09-lt01.pdf", "03": "./planta-situacao-ns09.pdf" },
      lat: -16.7005863, lng: -49.4065399 },
    { re: /acr[oó]pole/i, chave: "acropole2",
      descricao: ["Casa térrea, piso em porcelanato", "Cozinha, área de serviço",
        "Área gourmet com churrasqueira", "Garagem, quintal"],
      plantas: { "*": "./planta-situacao-acropole2.pdf" },
      lat: -16.7466202, lng: -49.3569145 },
    { re: /jardim\s*primavera/i, chave: "abadia", bairro: "Abadia de Goiás",
      descricao: ["Casa térrea, piso em porcelanato", "Sala, cozinha, churrasqueira",
        "Quintal, área de serviço"],
      plantas: { "32A": "./planta-situacao-abadia-32a.pdf", "33A": "./planta-situacao-abadia-33a.pdf" } }
  ];

  const norm = s => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g,
    c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtBRL = v => v == null || v === "" || isNaN(v) ? null
    : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const fmtM2 = v => v == null || v === "" ? null
    : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const semZero = s => String(s).replace(/^0+(?=\d)/, "");

  // Coordenada digitada sem vírgula (ex.: -16719732) → -16.719732. Faixa do Brasil.
  function coord(v, min, max) {
    if (v == null || v === "") return null;
    let n = Number(String(v).replace(",", "."));
    if (!isFinite(n) || n === 0) return null;
    for (let k = 0; k < 12 && (n < min || n > max); k++) n /= 10;
    return n >= min && n <= max ? n : null;
  }

  function cfgDe(nome) {
    return EMPREENDIMENTOS.find(e => e.re.test(nome || "")) || null;
  }
  function loteDe(endereco) {
    const re = /(?:^|[\s,.;-])(?:lt|lote|l)\.?\s*(\d+[a-z]?(?:\s*[-–\/e]\s*\d+[a-z]?)*)\b/ig;
    let m, ultimo = null;
    while ((m = re.exec(endereco || ""))) ultimo = m[1];
    return ultimo ? ultimo.toUpperCase().replace(/\s+/g, "") : null;
  }
  function porChave(mapa, k) {
    if (!mapa) return null;
    if (k != null) {
      const alvo = semZero(k);
      for (const key of Object.keys(mapa)) if (key !== "*" && semZero(key) === alvo) return mapa[key];
    }
    return mapa["*"] != null ? mapa["*"] : null;
  }
  function natCmp(a, b) {
    return String(a || "").localeCompare(String(b || ""), "pt-BR", { numeric: true });
  }

  function normalizar(bruto) {
    const cidades = {};
    (bruto.empreendimentos || []).forEach(e => { cidades[norm(e.nome)] = e.cidade; });
    let maxData = null;

    const lista = (bruto.imoveis || []).map(r => {
      const cfg = cfgDe(r.empreendimento) || {};
      const status = norm(r.status) === "disponivel" ? "disponível" : norm(r.status);
      const cidade = cidades[norm(r.empreendimento)] || "Goiânia";
      const lote = loteDe(r.endereco);
      const casa = r.casa != null && String(r.casa).trim() !== "" ? String(r.casa).trim() : null;
      let lat = coord(r.lat, -34, 6), lng = coord(r.lng, -74, -28);
      if (lat == null || lng == null) { lat = cfg.lat != null ? cfg.lat : null; lng = cfg.lng != null ? cfg.lng : null; }

      const descricao = [];
      if (cfg.quartosAuto !== false && r.quartos) {
        const s = norm(r.suite) === "sim";
        descricao.push(`${r.quartos} quarto${r.quartos > 1 ? "s" : ""}${s ? (r.quartos > 1 ? ", sendo 1 suíte" : " (suíte)") : ""}`);
      }
      (cfg.descricao || []).forEach(d => descricao.push(d));

      const venda = r.valorVenda != null ? Number(r.valorVenda) : null;
      const entrada = cfg.entradaPct && venda ? Math.round(venda * cfg.entradaPct) : null;

      if (r.atualizadoEm) {
        const p = String(r.atualizadoEm).split("/");
        if (p.length === 3) {
          const iso = `${p[2]}-${p[1]}-${p[0]}`;
          if (!maxData || iso > maxData) maxData = iso;
        }
      }

      return {
        id: r.id || `${norm(r.empreendimento)}-${lote || ""}-${casa || ""}`.replace(/\s+/g, "-"),
        empreendimento: r.empreendimento,
        empKey: norm(r.empreendimento),
        cfg, cidade,
        bairro: cfg.bairro || `${r.empreendimento} (${cidade})`,
        endereco: r.endereco, lote, casa,
        status, // "disponível" | "reservada" | "vendida"
        situacao: cfg.situacao || "CONCLUÍDA",
        quartos: r.quartos || null, suite: r.suite || null,
        areaConstruida: r.areaConstruida != null ? Number(r.areaConstruida) : null,
        areaLote: r.areaTerreno != null ? Number(r.areaTerreno) : null,
        areaPrivativa: porChave(cfg.areaPrivativa, casa),
        valorVenda: venda,
        valorAvaliacao: r.valorAvaliacao != null ? Number(r.valorAvaliacao) : null,
        entrada, financiamento: entrada != null ? venda - entrada : null,
        condicao: r.condicao || null,
        descricao,
        fotosUrl: r.fotosUrl || null,
        plantaUrl: porChave(cfg.plantas, lote),
        lat, lng,
        mapsUrl: lat != null && lng != null ? `https://www.google.com/maps?q=${lat},${lng}` : null,
        whatsapp: cfg.whatsapp || WHATSAPP_IS,
        comissao: cfg.comissao !== false
      };
    });

    // rótulo curto da unidade dentro do empreendimento
    const grupos = agrupar(lista);
    grupos.forEach(g => {
      const lotes = new Set(g.itens.map(i => i.lote || i.endereco));
      g.itens.forEach(i => {
        if (lotes.size > 1) i.rotulo = i.lote ? `Lt.${i.lote}${i.casa ? " · Casa " + i.casa : ""}` : i.endereco;
        else i.rotulo = i.casa ? `Casa ${i.casa}` : (i.lote ? `Lt.${i.lote}` : i.endereco);
      });
    });

    return { imoveis: lista, grupos, atualizadoEm: maxData, geradoEm: bruto.geradoEm || null };
  }

  function agrupar(lista) {
    const map = new Map();
    lista.forEach(i => {
      if (!map.has(i.empKey)) map.set(i.empKey, { key: i.empKey, nome: i.empreendimento, cfg: i.cfg, cidade: i.cidade, bairro: i.bairro, itens: [] });
      map.get(i.empKey).itens.push(i);
    });
    const grupos = [...map.values()];
    grupos.forEach(g => {
      g.itens.sort((a, b) => natCmp(a.lote, b.lote) || natCmp(a.casa, b.casa) || natCmp(a.endereco, b.endereco));
      g.disponiveis = g.itens.filter(i => i.status === "disponível").length;
      g.reservadas = g.itens.filter(i => i.status === "reservada").length;
      const porLote = {};
      g.itens.forEach(i => { const k = i.lote || i.endereco; porLote[k] = (porLote[k] || 0) + 1; });
      const nLotes = Object.keys(porLote).length;
      const maxCasas = Math.max(...Object.values(porLote));
      g.cols = g.cfg.cols || (nLotes > 1 && maxCasas > 1 ? Math.min(maxCasas, 4) : Math.min(g.itens.length, 4));
      const comPin = g.itens.find(i => i.lat != null && i.lng != null);
      g.lat = g.cfg.lat != null ? g.cfg.lat : (comPin ? comPin.lat : null);
      g.lng = g.cfg.lng != null ? g.cfg.lng : (comPin ? comPin.lng : null);
    });
    // Prontas primeiro (Goiânia, depois outras cidades, ordem alfabética); lançamentos em construção por último
    grupos.forEach(g => { g.lancamento = (g.cfg.situacao || "CONCLUÍDA") !== "CONCLUÍDA"; });
    grupos.sort((a, b) => (a.lancamento - b.lancamento)
      || (norm(a.cidade) === "goiania" ? 0 : 1) - (norm(b.cidade) === "goiania" ? 0 : 1)
      || a.cidade.localeCompare(b.cidade, "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR"));
    return grupos;
  }

  function waLink(i, msg) {
    const casaTxt = i.casa ? ` (casa ${i.casa})` : "";
    const texto = msg || `Olá! Tenho interesse no imóvel em ${i.endereco}${casaTxt} — ${i.empreendimento}. Pode me passar mais informações?`;
    return `https://wa.me/${i.whatsapp}?text=${encodeURIComponent(texto)}`;
  }

  function lerCache() {
    try { const s = localStorage.getItem(LS_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  function gravarCache(d) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(d)); } catch (e) { /* sem storage */ }
  }
  async function buscar(url, ms) {
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), ms) : null;
    try {
      const r = await fetch(url, { cache: "no-store", signal: ctl ? ctl.signal : undefined });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      if (!j || !Array.isArray(j.imoveis)) throw new Error("JSON inválido");
      return j;
    } finally { if (t) clearTimeout(t); }
  }

  /** Carrega: planilha (app da web) → último dado salvo no navegador → retrato no repositório. */
  async function carregar() {
    const params = new URLSearchParams(location.search);
    const fonte = params.get("fonte"); // ?fonte=arquivo.json para teste local
    if (fonte) return Object.assign(normalizar(await buscar(fonte, 15000)), { origem: "teste" });
    if (API_URL) {
      try {
        const j = await buscar(API_URL + (params.has("atualizar") ? "?atualizar=1" : ""), 15000);
        gravarCache(j);
        return Object.assign(normalizar(j), { origem: "planilha" });
      } catch (e) { console.warn("Planilha indisponível:", e); }
    }
    const c = lerCache();
    if (c) return Object.assign(normalizar(c), { origem: "cache" });
    const s = await buscar(SNAPSHOT_URL, 15000);
    return Object.assign(normalizar(s), { origem: "retrato" });
  }

  function dataBR(iso) {
    if (!iso) return null;
    const p = iso.slice(0, 10).split("-");
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
  }

  // Link direto para uma casa (?id=ATH-05) na página atual
  function linkCasa(id) {
    return location.origin + location.pathname + "?id=" + encodeURIComponent(id);
  }
  function aviso(msg) {
    let t = document.getElementById("is-toast");
    if (!t) {
      t = document.createElement("div"); t.id = "is-toast";
      t.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#FFFFFF;color:#001C37;font:600 0.9rem Barlow,Arial,sans-serif;padding:10px 16px;border-radius:4px;box-shadow:0 4px 16px rgba(0,0,0,.4);z-index:9999;transition:opacity .3s";
      document.body.appendChild(t);
    }
    t.textContent = msg; t.style.opacity = "1";
    clearTimeout(t._h); t._h = setTimeout(() => { t.style.opacity = "0"; }, 2200);
  }
  async function compartilhar(id, titulo) {
    const url = linkCasa(id);
    if (navigator.share) {
      try { await navigator.share({ title: titulo, text: titulo, url }); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); aviso("Link da casa copiado"); }
    catch (e) { window.prompt("Copie o link da casa:", url); }
  }
  function idDaUrl() {
    return new URLSearchParams(location.search).get("id");
  }

  global.IS_CAT = { carregar, waLink, esc, fmtBRL, fmtM2, dataBR, linkCasa, compartilhar, idDaUrl, WHATSAPP_IS, WHATSAPP_CELIO };
})(window);
