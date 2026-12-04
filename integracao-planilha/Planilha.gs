/**
 * IS Engenharia — Automação da Planilha Mestre (Rev01.1 · 04/12/2026)
 * Script DENTRO da planilha (Extensões → Apps Script). Não é o mesmo projeto do Catalogo.gs.
 *
 * 1) Toda edição numa linha da aba Imóveis preenche "Atualizado em" (data)
 *    e "Atualizado por" (quem editou; ver EDITOR_PADRAO).
 * 2) Latitude/Longitude: corrige as já digitadas sem vírgula e passa a recusar
 *    valor fora do Brasil (ex.: -16719732 em vez de -16,719732).
 *
 * Instalação: cole este arquivo, rode "configurar" UMA vez e autorize. Pronto.
 */

const PLANILHA_ID = '1jLDDzcxbgQnlNh9Pu89E1eYxi31tR158zdCx22PUn4I'; // Planilha Mestre
const ABA = 'Imoveis';            // comparado sem acento
const LAT = { min: -34, max: 6 };  // faixa do Brasil
const LNG = { min: -74, max: -28 };
// e-mail → nome curto em "Atualizado por" (o que não estiver aqui sai o próprio e-mail)
const NOMES = {
  'iago.egma@gmail.com': 'Iago',
  'is.engenhariago@gmail.com': 'IS Engenharia'
};
// O Google só informa o e-mail de quem editou em alguns casos (contas Gmail diferentes do dono
// costumam vir vazias). Quando vier vazio e não for o dono, grava este nome:
const EDITOR_PADRAO = 'Emilly';

/** Rode uma vez: corrige coordenadas, cria a validação e instala o gatilho de edição. */
function configurar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(PLANILHA_ID);
  const sh = aba_(ss);
  const c = colunas_(sh);
  if (c.lat == null || c.lng == null) throw new Error('Colunas Latitude/Longitude não encontradas');

  // 1. corrige coordenadas sem vírgula
  const ini = c.linha + 1, n = Math.max(sh.getLastRow() - c.linha, 0);
  let corrigidas = 0;
  if (n > 0) {
    [['lat', LAT], ['lng', LNG]].forEach(function (par) {
      const rg = sh.getRange(ini, c[par[0]] + 1, n, 1);
      const v = rg.getValues();
      let mudou = false;
      v.forEach(function (lin) {
        const novo = coord_(lin[0], par[1]);
        if (novo != null && novo !== lin[0]) { lin[0] = novo; mudou = true; corrigidas++; }
      });
      if (mudou) rg.setValues(v);
    });
  }

  // 2. validação: só número dentro da faixa do Brasil
  const linhas = sh.getMaxRows() - c.linha;
  [['lat', LAT, 'Latitude com vírgula, ex.: -16,719732'], ['lng', LNG, 'Longitude com vírgula, ex.: -49,297165']].forEach(function (par) {
    const regra = SpreadsheetApp.newDataValidation()
      .requireNumberBetween(par[1].min, par[1].max)
      .setAllowInvalid(false)
      .setHelpText(par[2])
      .build();
    sh.getRange(ini, c[par[0]] + 1, linhas, 1).setDataValidation(regra);
  });

  // 3. formato de data em "Atualizado em" (mesmo formato que o bot já lê)
  if (c.em != null) sh.getRange(ini, c.em + 1, linhas, 1).setNumberFormat('dd/mm/yyyy');

  // 4. gatilho de edição (instalável, para conseguir o e-mail de quem editou)
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'aoEditar') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('aoEditar').forSpreadsheet(ss).onEdit().create();

  Logger.log('OK: ' + corrigidas + ' coordenada(s) corrigida(s); validação aplicada; gatilho instalado.');
}

/** Gatilho: carimba data/hora e quem editou na linha alterada da aba Imóveis. */
function aoEditar(e) {
  if (!e || !e.range) return;
  const sh = e.range.getSheet();
  if (norm_(sh.getName()) !== norm_(ABA)) return;
  const c = colunas_(sh);
  const r1 = e.range.getRow(), r2 = e.range.getLastRow();
  const c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
  if (r2 <= c.linha) return;
  // ignora quando a própria edição foi só nas colunas de carimbo
  const carimbo = [c.em, c.por].filter(function (x) { return x != null; }).map(function (x) { return x + 1; });
  let soCarimbo = true;
  for (let col = c1; col <= c2; col++) if (carimbo.indexOf(col) < 0) { soCarimbo = false; break; }
  if (soCarimbo) return;

  let email = '';
  try { email = (e.user && e.user.getEmail && e.user.getEmail()) || ''; } catch (err) { email = ''; }
  const quem = email ? (NOMES[email.toLowerCase()] || email) : EDITOR_PADRAO;
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);

  const ini = Math.max(r1, c.linha + 1);
  const dados = sh.getRange(ini, 1, r2 - ini + 1, Math.max(c.id, c.emp) + 1).getValues();
  for (let i = 0; i < dados.length; i++) {
    const linha = ini + i;
    const vazia = !String(dados[i][c.id] || '').trim() && !String(dados[i][c.emp] || '').trim();
    if (vazia) continue;
    if (c.em != null) sh.getRange(linha, c.em + 1).setValue(hoje);
    if (c.por != null && quem) sh.getRange(linha, c.por + 1).setValue(quem);
  }
}

function aba_(ss) {
  const sh = ss.getSheets().find(function (s) { return norm_(s.getName()) === norm_(ABA); });
  if (!sh) throw new Error('Aba Imóveis não encontrada');
  return sh;
}

// acha a linha de cabeçalho (a que tem "ID") e as colunas pelo nome
function colunas_(sh) {
  const cache = CacheService.getScriptCache();
  const k = 'cols_' + sh.getSheetId();
  const salvo = cache.get(k);
  if (salvo) return JSON.parse(salvo);
  const topo = sh.getRange(1, 1, Math.min(15, sh.getLastRow() || 1), sh.getLastColumn() || 1).getValues();
  let linha = -1;
  for (let r = 0; r < topo.length; r++) if (topo[r].some(function (x) { return norm_(x) === 'id'; })) { linha = r; break; }
  if (linha < 0) throw new Error('Cabeçalho "ID" não encontrado');
  const cab = topo[linha].map(norm_);
  const ix = function (ini) { const i = cab.findIndex(function (x) { return x.indexOf(ini) === 0; }); return i < 0 ? null : i; };
  const c = {
    linha: linha + 1, // nº da linha (1-based) do cabeçalho
    id: ix('id'), emp: ix('empreendimento'),
    lat: ix('latitude'), lng: ix('longitude'),
    em: ix('atualizado em'), por: ix('atualizado por')
  };
  cache.put(k, JSON.stringify(c), 600);
  return c;
}

function coord_(v, faixa) {
  if (v === '' || v == null) return null;
  let n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  if (!isFinite(n) || n === 0) return null;
  for (let k = 0; k < 12 && (n < faixa.min || n > faixa.max); k++) n /= 10;
  return n >= faixa.min && n <= faixa.max ? Math.round(n * 1e6) / 1e6 : null;
}

function norm_(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}
