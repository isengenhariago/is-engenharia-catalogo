/**
 * IS Engenharia — Catálogo público a partir da Planilha Mestre
 * Rev01 · 04/12/2026
 *
 * Publica um JSON (app da web) com as colunas PÚBLICAS da aba "Imóveis".
 * O site (index.html e catalogo-completo.html) lê esse JSON ao abrir.
 *
 * Fica de fora: Chaveiro, Telefone do chaveiro, Observação, Obra, Atualizado por,
 * Link Maps e Avaliação − venda. Linhas "Em obra" e "Validar" não saem.
 * "Vendida" sai só com a identificação (sem preço), para o quadro de lotes.
 *
 * Instalação: veja LEIA-ME.md (conta iago.egma@gmail.com, dona da planilha).
 */

const PLANILHA_ID = '1jLDDzcxbgQnlNh9Pu89E1eYxi31tR158zdCx22PUn4I';
const ABA_IMOVEIS = 'Imóveis';
const ABA_EMPREEND = 'Empreendimentos';
const CACHE_SEG = 300; // 5 min, igual ao bot

// cabeçalho normalizado (início do texto) → campo do JSON
const COLUNAS = [
  ['id', 'id'],
  ['empreendimento', 'empreendimento'],
  ['endereco', 'endereco'],
  ['casa', 'casa'],
  ['quartos', 'quartos'],
  ['suite', 'suite'],
  ['area constr', 'areaConstruida'],
  ['area terreno', 'areaTerreno'],
  ['valor de venda', 'valorVenda'],
  ['valor de avaliacao', 'valorAvaliacao'],
  ['condicao especial', 'condicao'],
  ['status', 'status'],
  ['link fotos', 'fotosUrl'],
  ['latitude', 'lat'],
  ['longitude', 'lng'],
  ['atualizado em', 'atualizadoEm']
];
const NUMERICOS = ['quartos', 'areaConstruida', 'areaTerreno', 'valorVenda', 'valorAvaliacao', 'lat', 'lng'];
const SO_VENDIDA = ['id', 'empreendimento', 'endereco', 'casa', 'status', 'lat', 'lng', 'atualizadoEm'];
const STATUS_OK = { 'disponivel': 'Disponível', 'reservada': 'Reservada', 'vendida': 'Vendida' };

/** Endpoint público. ?atualizar=1 ignora o cache. */
function doGet(e) {
  const forcar = e && e.parameter && e.parameter.atualizar;
  const cache = CacheService.getScriptCache();
  let json = forcar ? null : cache.get('catalogo');
  if (!json) {
    json = JSON.stringify(montar_());
    try { cache.put('catalogo', json, CACHE_SEG); } catch (err) { /* > 100 KB: segue sem cache */ }
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

/** Rode no editor para conferir o que vai para o site. */
function testar() {
  const out = montar_();
  Logger.log('Imóveis publicados: ' + out.imoveis.length + ' · gerado em ' + out.geradoEm);
  const cont = {};
  out.imoveis.forEach(function (i) { cont[i.status] = (cont[i.status] || 0) + 1; });
  Logger.log('Por status: ' + JSON.stringify(cont));
  out.imoveis.forEach(function (i) {
    Logger.log([i.status, i.id, i.empreendimento, i.endereco, i.casa || '', i.valorVenda || ''].join(' | '));
  });
  Logger.log('Empreendimentos: ' + JSON.stringify(out.empreendimentos));
}

function montar_() {
  const ss = SpreadsheetApp.openById(PLANILHA_ID);
  const tz = ss.getSpreadsheetTimeZone() || 'America/Sao_Paulo';
  const imoveis = [];

  const sh = ss.getSheetByName(ABA_IMOVEIS);
  if (!sh) throw new Error('Aba "' + ABA_IMOVEIS + '" não encontrada');
  const dados = sh.getDataRange().getValues();
  const h = acharCabecalho_(dados, 'id');
  if (h < 0) throw new Error('Cabeçalho "ID" não encontrado na aba ' + ABA_IMOVEIS);
  const mapa = mapearColunas_(dados[h]);

  for (let r = h + 1; r < dados.length; r++) {
    const linha = dados[r];
    const item = {};
    COLUNAS.forEach(function (c) {
      const ix = mapa[c[1]];
      if (ix == null) return;
      item[c[1]] = valor_(linha[ix], c[1], tz);
    });
    if (!item.empreendimento || !item.endereco) continue;
    const st = STATUS_OK[norm_(item.status)];
    if (!st) continue; // Em obra, Validar, vazio
    item.status = st;
    let pub = item;
    if (st === 'Vendida') {
      pub = {};
      SO_VENDIDA.forEach(function (k) { if (item[k] != null) pub[k] = item[k]; });
    }
    Object.keys(pub).forEach(function (k) { if (pub[k] === '' || pub[k] == null) delete pub[k]; });
    imoveis.push(pub);
  }

  const empreendimentos = [];
  const she = ss.getSheetByName(ABA_EMPREEND);
  if (she) {
    const de = she.getDataRange().getValues();
    const he = acharCabecalho_(de, 'empreendimento');
    if (he >= 0) {
      const iN = de[he].findIndex(function (x) { return norm_(x) === 'empreendimento'; });
      const iC = de[he].findIndex(function (x) { return norm_(x) === 'cidade'; });
      for (let r = he + 1; r < de.length; r++) {
        const nome = String(de[r][iN] || '').trim();
        if (nome) empreendimentos.push({ nome: nome, cidade: iC >= 0 ? String(de[r][iC] || '').trim() : '' });
      }
    }
  }

  return {
    geradoEm: Utilities.formatDate(new Date(), tz, "yyyy-MM-dd'T'HH:mm:ss"),
    imoveis: imoveis,
    empreendimentos: empreendimentos
  };
}

function acharCabecalho_(dados, primeiro) {
  for (let r = 0; r < Math.min(dados.length, 15); r++) {
    if (dados[r].some(function (x) { return norm_(x) === primeiro; })) return r;
  }
  return -1;
}

function mapearColunas_(cab) {
  const m = {};
  cab.forEach(function (x, ix) {
    const n = norm_(x);
    if (!n) return;
    for (let i = 0; i < COLUNAS.length; i++) {
      const chave = COLUNAS[i][0], campo = COLUNAS[i][1];
      if (m[campo] == null && (n === chave || n.indexOf(chave) === 0)) { m[campo] = ix; break; }
    }
  });
  return m;
}

function valor_(v, campo, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'dd/MM/yyyy');
  if (NUMERICOS.indexOf(campo) >= 0) {
    if (typeof v === 'number') return v;
    const s = String(v || '').replace(/[R$\s]/g, '');
    if (!s) return null;
    const n = Number(s.indexOf(',') >= 0 ? s.replace(/\./g, '').replace(',', '.') : s);
    return isNaN(n) ? null : n;
  }
  if (campo === 'casa' && typeof v === 'number') return String(v);
  return String(v == null ? '' : v).trim();
}

function norm_(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}
