{
// ===== Configuração padrão =====
const ETAPAS = ['Novo', 'Tentando contato', 'Em atendimento', 'Proposta enviada', 'Negociação', 'Fechado'];
const CFG0 = {
  equipe: [{ n: 'Bruno', full: 'Bruno Albino', uid: '' }, { n: 'Rafael', full: 'Rafael Arantes', uid: '' }],
  bolsaoMin: 60, meta: 6,
  motivos: ['Empréstimo', 'Sem interesse', 'Número errado', 'Retorno futuro', 'Já comprou', 'Outro consultor', 'Outro'],
  origens: ['Anúncio', 'Assina Aí', 'Outra plataforma', 'Indicação', 'WhatsApp', 'Outro'],
  interesses: ['Imóvel', 'Carro', 'Pesados', 'Empréstimo', 'Outro'],
  etiquetas: ['Quente', 'Morno', 'Frio']
};
const MODELOS0 = [
  { id: 'm1', ordem: 1, quando: 'sem_contato', titulo: 'Não atendeu · mensagem 1', texto: 'Oi, {nome}! Tudo bem? Aqui é o {consultor}, consultor da Porto Seguro. Tentei te ligar agora há pouco.' },
  { id: 'm2', ordem: 2, quando: 'sem_contato', titulo: 'Não atendeu · mensagem 2', texto: 'Estou entrando em contato porque você buscou informações sobre crédito pra carro ou casa. O que você está buscando conquistar hoje?' },
  { id: 'm3', ordem: 3, quando: 'segundo', titulo: '2º contato', texto: '{saudacao}\n\n{nome}, uma dúvida rápida. Esse plano de conquistar {conquista} é pra agora ou pra mais pra frente?' },
  { id: 'm4', ordem: 4, quando: 'atendeu', titulo: 'Depois da ligação · apresentação', texto: 'Oi, {nome}! Tudo bem? Aqui é o {consultor}, consultor da Porto Seguro.' },
  { id: 'm8', ordem: 0, quando: 'trafego', titulo: 'Tráfego pago · primeiro contato', texto: '{cumprimento}, {nome}! Tudo bem? Aqui é o {consultor}, consultor da Porto Seguro. Tentei te ligar agora há pouco.\n\nVi que você se interessou pela carta de crédito da Porto {bem} e estou entrando em contato pra entender o seu momento. Como posso te ajudar a fazer acontecer?' },
  { id: 'm7', ordem: 6, quando: 'reativacao', titulo: 'Reativação · Assina Aí', texto: 'Oi, {nome}! Tudo bem? Aqui é o {consultor}, consultor da Porto Seguro. A partir de agora sou eu quem cuida do seu atendimento. Ainda está buscando conquistar sua casa ou seu carro? Me conta como posso te ajudar.' },
  { id: 'm6', ordem: 4, quando: 'terceiro', titulo: '3º contato · responda com um número', texto: '{nome}, pra eu saber como posso te ajudar, me responde só com um número\n1 - Quero conquistar agora\n2 - Quero mais pra frente\n3 - Não tenho interesse' },
];
let cfg = JSON.parse(JSON.stringify(CFG0)), L = {}, M = {}, db = null, user = null, uid = '', me = '', view = 'dia', openId = null, loaded = false;
let DISC = {}, RELS = [], discPer = 7, discTipo = 'discador', discF = '';
let leadTab = 'ativos', simState = null, relDia = '', relPer = 30, iniPer = 30, relTab = 'geral', impRows = [];

// ===== Utilidades =====
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const hoje = () => ymd(new Date());
const evDay = t => ymd(new Date(t));
const chegouDate = x => x.chegou ? new Date(x.chegou.length <= 10 ? x.chegou + 'T00:00' : x.chegou) : null;
const chegouDay = x => (x.chegou || '').slice(0, 10);
const brl = v => v ? 'R$ ' + Number(v).toLocaleString('pt-BR') : '—';
const brl2 = v => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const kv = v => v ? (v >= 1e6 ? (v / 1e6).toLocaleString('pt-BR') + ' mi' : Math.round(v / 1000) + ' mil') : '—';
const first = x => { const nm = (x.nome || '').trim(); if (/^(sem nome|cliente)\b/i.test(nm)) return ''; const p = nm.split(/\s+/)[0] || ''; return p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : '' };
const sauda = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia!' : h < 18 ? 'Boa tarde!' : 'Boa noite!' };
const evs = x => Array.isArray(x.eventos) ? x.eventos : [];
// Ligação do discador que deu linha bloqueada não tocou: não conta como ligação nem como contato.
const ligOk = e => e.tipo === 'ligacao' && !e.bloq && !e.repetida; // repetida: mesma ligação gravada de novo no mesmo minuto (CRM antigo)
const nLig = x => evs(x).filter(ligOk).length;
const ligHoje = x => evs(x).some(e => ligOk(e) && evDay(e.t) === hoje());
const INTER = ['ligacao', 'atendeu', 'whats'];
const firstInt = x => evs(x).filter(e => INTER.includes(e.tipo) && !e.bloq).map(e => new Date(e.t)).sort((a, b) => a - b)[0] || null;
const lastEv = x => evs(x).map(e => new Date(e.t)).sort((a, b) => b - a)[0] || chegouDate(x);
const fullOf = r => (cfg.equipe.find(e => e.n === r) || cfg.equipe.find(e => e.n === me) || cfg.equipe[0] || { full: 'Bruno Albino' }).full;
const fmtT = t => { const d = new Date(t); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) };
const brDate = s => { const [Y, M_, D] = s.split('-'); return `${D}/${M_}/${Y}` };
const ver = () => $('ver').value;
const ativo = x => x.etapa !== 'Arquivado' && x.etapa !== 'Fechado';
const vis = () => Object.values(L).filter(x => !ver() || x.responsavel === ver());
const minsAgo = d => d ? (Date.now() - d.getTime()) / 60000 : 0;
const noBolsao = x => x.etapa === 'Novo' && !firstInt(x) && minsAgo(chegouDate(x)) > (cfg.bolsaoMin || 60);
const median = a => { if (!a.length) return null; const s = a.slice().sort((p, q) => p - q), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
const fmtMin = m => m == null ? '—' : m < 60 ? Math.round(m) + ' min' : m < 1440 ? (m / 60).toFixed(1).replace('.', ',') + ' h' : (m / 1440).toFixed(1).replace('.', ',') + ' dias';
const inPer = (d, dias) => { if (!d) return false; const s = new Date(); s.setHours(0, 0, 0, 0); s.setDate(s.getDate() - dias + 1); return d >= s };
const banner = t => { $('banner').textContent = t; $('banner').style.display = t ? 'block' : 'none' };
function addEv(x, tipo, v, extra) { return [...evs(x), { t: new Date().toISOString(), tipo, ...(v != null ? { v } : {}), ...(me ? { por: me } : {}), ...(extra || {}) }] }
function dots(x) { const n = nLig(x), m = cfg.meta || 6; return `<div class="dots" title="${n} de ${m} ligações">${Array.from({ length: m }, (_, i) => `<i class="${i < n ? 'f' : ''}"></i>`).join('')}</div>` }
function fill(t, x) {
  if (!first(x)) t = t.replace(/,\s*\{nome\}(?=[!?.,])/g, '').replace(/^\{nome\},\s*(.)/gm, (_, c) => c.toUpperCase()).replace(/\{nome\},?\s*/g, ''); // sem nome: "Oi! Tudo bem?"
  return t.replace(/\{nome\}/g, first(x)).replace(/\{consultor\}/g, fullOf(x.responsavel)).replace(/\{saudacao\}/g, sauda()).replace(/\{cumprimento\}/g, sauda().replace('!', '')).replace(/\{bem\}/g, bemDe(x)).replace(/\{conquista\}/g, conquistaDe(x)) }
// {bem}: o que o lead quer conquistar, pelo interesse da ficha
// {conquista}: no tráfego pago, o bem que o lead pediu; nos outros, a casa ou o carro
const conquistaDe = x => { const b = bemDe(x); return x.origem === ownO() && b !== 'pra sua conquista' ? b.replace('para ', '') : 'a casa ou o carro' };
const bemDe = x => { const i = (x.interesse || '').toLowerCase(); return i.includes('imóv') || i.includes('imov') || i.includes('casa') ? 'para o seu imóvel' : ['carro', 'veículo', 'veiculo', 'automóvel', 'automovel'].some(k => i.includes(k)) ? 'para o seu carro' : 'pra sua conquista' };
const textoMsg = (mm, x) => fill(mm.texto, x);
const modelos = () => Object.values(M).sort((a, b) => (a.ordem || 99) - (b.ordem || 99));
// Mensagens favoritas de cada pessoa da equipe (config/geral → msgFav: { Bruno: ['m1', ...] }).
const favKey = () => me || 'equipe';
const msgFavDe = () => { const f = cfg.msgFav && typeof cfg.msgFav === 'object' ? cfg.msgFav[favKey()] : null; return Array.isArray(f) ? f : [] };
async function toggleMsgFav(id) {
  const cur = msgFavDe(), nova = cur.includes(id) ? cur.filter(k => k !== id) : [...cur, id];
  const msgFav = { ...(cfg.msgFav && typeof cfg.msgFav === 'object' ? cfg.msgFav : {}), [favKey()]: nova };
  cfg = { ...cfg, msgFav }; if (openId) drawer();
  if (!db) { banner('Sem conexão com o banco: a estrela não foi salva.'); return }
  try { await db.doc('config/geral').update({ msgFav }) } catch (e) { banner('Não salvou a estrela: ' + (e.message || e)) }
}

async function save(id, patch) {
  if (!db) { banner('Sem conexão com o banco: a alteração não foi salva.'); return }
  const { __se, ...vis } = patch; L[id] = { ...L[id], ...vis }; render();
  try { await db.doc('leads/' + id).update(patch) } catch (e) { banner('Não salvou: ' + (e.message || e)) }
}
async function saveCfg() { try { await db.doc('config/geral').set(cfg) } catch (e) { banner('Não salvou a configuração: ' + (e.message || e)) } }

// ===== Menu, quem sou eu =====
function fillMe() {
  const v = ver();
  $('ver').innerHTML = '<option value="">Toda a equipe</option>' + cfg.equipe.map(e => `<option>${esc(e.n)}</option>`).join('');
  $('ver').value = v === undefined ? me : v;
  if (!loaded) $('ver').value = me || '';
  $('quem').innerHTML = me ? `Você: <b>${esc(me)}</b> · <a href="#" id="trocaMe" style="color:#cbdcf0">trocar</a>` : '<a href="#" id="trocaMe" style="color:#ffd34d">Dizer quem eu sou</a>';
}
function askMe() {
  modal(`<h2>Quem é você?</h2><p class="note">Assim o sistema mostra os seus leads e registra as suas ligações no seu nome.</p>
  <div class="row" style="margin:14px 0">${cfg.equipe.map(e => `<button class="l" data-me="${esc(e.n)}">${esc(e.full || e.n)}</button>`).join('')}</div>
  <p class="note">Não está na lista? Peça para o administrador incluir você em Administração.</p><button data-close>Agora não</button>`);
}

// ===== Telas =====
function render() {
  // Números do menu escondidos a pedido do Bruno (21/12), até ele explicar a regra de lead novo.
  ['nDia', 'nBol'].forEach(i => $(i).textContent = '');
  // Bolinha sem número em Assina Aí e Tráfego pago: há lead que chegou nos últimos 3 dias e ainda não foi chamado (mesma regra do destaque).
  const recente = x => ativo(x) && contatoDe(x) === 'formulario' && chegouDate(x) && minsAgo(chegouDate(x)) <= 4320;
  [['nAss', x => x.origem === 'Assina Aí'], ['nNos', x => x.origem === ownO()]].forEach(([i, f]) => { const n = Object.values(L).filter(x => f(x) && recente(x)).length; $(i).textContent = ''; $(i).classList.toggle('dot', n > 0); $(i).title = n ? 'Tem lead novo sem contato' : ''; $(i).setAttribute('aria-label', n ? 'Tem lead novo' : '') });
  ({ dia: diaADia, nossos, assina, leadzao, leads, funil, bolsao, discador, relatorios, simulador, tabelas, mensagens, materiais, admin })[view]?.();
  if (openId && !document.activeElement?.closest?.('#dr')) drawer();
}
function route() {
  view = (location.hash || '#dia').slice(1);
  if (view === 'inicio') { view = 'relatorios'; relTab = 'geral' } // endereço antigo do Início
  if (!$('v-' + view)) view = 'dia';
  document.querySelectorAll('.side a[data-v]').forEach(a => a.classList.toggle('on', a.dataset.v === view));
  document.querySelectorAll('main>section').forEach(s => s.hidden = s.id !== 'v-' + view);
  $('side').classList.remove('open'); render(); scrollTo(0, 0);
}
const head = (t, p, extra = '') => `<div class="ph"><div><h2>${t}</h2>${p ? `<p>${p}</p>` : ''}</div><div class="row">${extra}</div></div>`;
const novoBtn = '<button class="p" data-novo>Novo lead</button>';
const hbars = (rows, cls = '') => { const mx = Math.max(1, ...rows.map(r => r[1])); return rows.map(r => `<div class="hb"><span>${esc(r[0])}</span><div class="t"><i class="${cls}" style="width:${(r[1] / mx * 100).toFixed(1)}%"></i></div><b>${r[1]}</b></div>`).join('') || '<p class="note">Sem dados no período.</p>' };

function relGeral() {
  const a = vis(), P = iniPer;
  const rec = a.filter(x => inPer(chegouDate(x), P));
  const fr = rec.map(x => { const f = firstInt(x), c = chegouDate(x); return f && c ? Math.max(0, (f - c) / 60000) : null }).filter(v => v != null);
  const mesmo = rec.filter(x => { const f = firstInt(x); return f && ymd(f) === chegouDay(x) }).length;
  const fech = a.filter(x => evs(x).some(e => e.tipo === 'etapa' && e.v === 'Fechado' && inPer(new Date(e.t), P))).length;
  const days = []; for (let i = Math.min(P, 30) - 1; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(ymd(d)) }
  const per = days.map(d => [d, a.filter(x => chegouDay(x) === d).length, a.filter(x => evs(x).some(e => INTER.includes(e.tipo) && evDay(e.t) === d)).length]);
  const mx = Math.max(1, ...per.map(p => Math.max(p[1], p[2])));
  const semResp = a.filter(x => ativo(x) && !firstInt(x) && minsAgo(chegouDate(x)) > 1440);
  const retornos = a.filter(x => ativo(x) && x.retorno && x.retorno <= hoje());
  const parados = a.filter(x => ['Em atendimento', 'Proposta enviada', 'Negociação'].includes(x.etapa) && minsAgo(lastEv(x)) > 2880);
  const alerts = [[semResp, 'leads sem nenhum contato há mais de 24h', '#dia'], [retornos, 'retornos marcados para hoje ou atrasados', '#dia'], [parados, 'em atendimento ou negociação sem novidade há mais de 2 dias', '#dia']].filter(r => r[0].length);
  const reach = st => { const i = ETAPAS.indexOf(st); return rec.filter(x => { const cur = ETAPAS.indexOf(x.etapa); const evMax = Math.max(-1, ...evs(x).filter(e => e.tipo === 'etapa').map(e => ETAPAS.indexOf(e.v))); return Math.max(cur, evMax, x.etapa === 'Arquivado' && firstInt(x) ? 1 : 0) >= i }).length };
  const arq = {}; a.filter(x => x.etapa === 'Arquivado').forEach(x => arq[x.motivo || 'Sem motivo'] = (arq[x.motivo || 'Sem motivo'] || 0) + 1);
  const fon = {}; rec.forEach(x => fon[x.origem || 'Sem origem'] = (fon[x.origem || 'Sem origem'] || 0) + 1);
  const time = cfg.equipe.map(e => { const r = Object.values(L).filter(x => x.responsavel === e.n && inPer(chegouDate(x), P)); const fm = r.map(x => { const f = firstInt(x), c = chegouDate(x); return f && c ? (f - c) / 60000 : null }).filter(v => v != null); const bol = Object.values(L).flatMap(x => evs(x).filter(v => v.tipo === 'bolsao' && inPer(new Date(v.t), P))); const lig = Object.values(L).reduce((s, x) => s + evs(x).filter(v => v.tipo === 'ligacao' && v.por === e.n && inPer(new Date(v.t), P)).length, 0); return [e.n, r.length, r.filter(x => ativo(x) && !firstInt(x)).length, fmtMin(median(fm)), lig, bol.filter(v => v.de === e.n).length, bol.filter(v => v.para === e.n).length] });
  return `<div class="bar" style="align-items:center"><select id="iniPer" style="width:auto">${[[1, 'Hoje'], [7, 'Últimos 7 dias'], [30, 'Últimos 30 dias'], [90, 'Últimos 90 dias']].map(p => `<option value="${p[0]}" ${p[0] === P ? 'selected' : ''}>${p[1]}</option>`).join('')}</select><span class="note">Como está a operação · clique nos números para ver os leads</span></div>` +
    `<div class="kpis"><a class="kpi" href="#leads" style="color:inherit;text-decoration:none"><b>${rec.length}</b><span>leads recebidos</span></a><div class="kpi"><b>${fmtMin(median(fr))}</b><span>tempo até o 1º contato (mediana)</span></div><div class="kpi"><b>${rec.length ? Math.round(mesmo / rec.length * 100) : 0}%</b><span>contatados no mesmo dia</span></div><div class="kpi"><b>${a.filter(x => x.etapa === 'Negociação').length}</b><span>em negociação agora</span></div><div class="kpi ${fech ? '' : ''}"><b>${fech}</b><span>negócios fechados</span></div></div>
    <div class="cards">
     <div class="box"><h3>Precisa de você</h3>${alerts.map(r => `<div class="alert"><b>${r[0].length}</b> ${r[1]} · <a href="${r[2]}">ver</a></div>`).join('') || '<p class="note">Nada pendente. Bom trabalho.</p>'}</div>
     <div class="box"><h3>Recebidos × contatados por dia</h3><div class="chart">${per.map(p => `<div title="${brDate(p[0])}: ${p[1]} recebidos, ${p[2]} contatados"><i class="r" style="height:${p[1] / mx * 100}%"></i><i style="height:${p[2] / mx * 100}%"></i></div>`).join('')}</div><div class="lg"><span><i class="r"></i>Recebidos</span><span><i></i>Contatados</span><span>${days.length > 1 ? brDate(days[0]).slice(0, 5) + ' a ' + brDate(days[days.length - 1]).slice(0, 5) : ''}</span></div></div>
     <div class="box"><h3>Onde o funil perde leads</h3>${hbars(ETAPAS.map(s => [s, reach(s)]))}<p class="note">Leads recebidos no período e até que etapa chegaram.</p></div>
     <div class="box"><h3>Motivos de arquivamento</h3>${hbars(Object.entries(arq).sort((p, q) => q[1] - p[1]), 'c')}</div>
     <div class="box"><h3>De onde vêm os leads</h3>${hbars(Object.entries(fon).sort((p, q) => q[1] - p[1]))}</div>
     <div class="box"><h3>Como o time está atendendo</h3><div class="scroll"><table class="stack"><thead><tr><th>Pessoa</th><th>Recebidos</th><th>Sem contato</th><th>1º contato</th><th>Ligações</th><th>Perdeu p/ bolsão</th><th>Pegou do bolsão</th></tr></thead><tbody>${time.map(t => `<tr>${t.map((c, i) => `<td>${i ? esc(c) : '<b>' + esc(c) + '</b>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
     ${custoBox(P)}
    </div>`;
}

// ===== Nosso anúncio: gasto e custo por lead =====
const ownO = () => cfg.origemPropria || 'Nosso anúncio';
const gastos = () => Array.isArray(cfg.anuncioGastos) ? cfg.anuncioGastos : [];
// Situação do contato no tráfego pago. Sem marcação, vale o que o histórico mostra.
const CONTATOS = [['conversando', 'Conversando'], ['sem_resposta', 'Chamei, sem resposta'], ['formulario', 'Só no formulário']];
// "Formulário" gravado na ficha não vale se já houve ligação, mensagem ou atendimento.
const contatoHist = x => (x.contato === 'me_chamou' ? 'conversando' : x.contato === 'formulario' && evs(x).some(e => ligOk(e) || e.tipo === 'whats' || e.tipo === 'atendeu') ? '' : x.contato) || (evs(x).some(e => e.tipo === 'atendeu') ? 'conversando' : evs(x).some(e => ligOk(e) || e.tipo === 'whats') ? 'sem_resposta' : 'formulario');
// Uma regra só de Contato (30/12): a lista, os filtros e a ficha usam contatoGrupo. contatoDe só traduz o grupo.
const contatoDe = x => ({ com: 'conversando', sem: 'sem_resposta', disc: 'sem_resposta', bloq: 'formulario', nunca: 'formulario' })[contatoGrupo(x)];
const contatoLbl = k => (CONTATOS.find(c => c[0] === k) || ['', ''])[1];
let nosF = '', nosA = '';
// Botões de Contato da ficha: os mesmos nomes dos filtros da lista.
const MARCAS = [['formulario', 'nunca', 'Nunca chamei'], ['sem_resposta', 'sem', 'Chamei, sem contato'], ['conversando', 'com', 'Já tive contato']];
const comSituacao = x => x.origem === ownO() || x.origem === 'Assina Aí';
const sitLbl = (k, o) => k === 'formulario' && o === 'Assina Aí' ? 'Ainda não chamei' : contatoLbl(k);
function custoInfo(P) { // P = dias do período; null = desde o começo. Conta a equipe toda, porque o gasto é da campanha.
  const ls = Object.values(L).filter(x => x.origem === ownO() && (P == null || inPer(chegouDate(x), P)));
  const g = gastos().filter(e => P == null || inPer(new Date(e.d + 'T00:00'), P)).reduce((s, e) => s + (Number(e.v) || 0), 0);
  const at = ls.filter(x => evs(x).some(e => e.tipo === 'atendeu')).length, fe = ls.filter(x => x.etapa === 'Fechado').length;
  return { n: ls.length, g, at, fe, cpl: ls.length && g ? g / ls.length : null, cpa: at && g ? g / at : null };
}
function custoBox(P) {
  const c = custoInfo(P), v = z => z == null ? '—' : brl2(z);
  return `<div class="box"><h3>Tráfego pago: custo por lead</h3><div class="rl"><span>Gasto anotado no período</span><b>${brl2(c.g)}</b></div><div class="rl"><span>Leads do anúncio no período</span><b>${c.n}</b></div><div class="rl"><span>Custo por lead</span><b>${v(c.cpl)}</b></div><div class="rl"><span>Atenderam</span><b>${c.at}</b></div><div class="rl"><span>Custo por atendimento</span><b>${v(c.cpa)}</b></div><div class="rl"><span>Fechados</span><b>${c.fe}</b></div><p class="note">${gastos().length ? 'Conta a equipe toda, com o gasto anotado em <a href="#nossos">Tráfego pago</a>.' : 'Anote o gasto da campanha em <a href="#nossos">Tráfego pago</a> para ver o custo por lead.'}</p></div>`;
}
const numBR = s => { s = String(s || '').replace(/[^\d.,]/g, ''); if (s.includes(',')) return Number(s.replace(/\./g, '').replace(',', '.')) || 0; if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, '')) || 0; return Number(s) || 0 };
function gastoBox() {
  const pv = $('gD') ? { d: $('gD').value, v: $('gV').value } : { d: hoje(), v: '' };
  const gs = gastos().slice().sort((p, q) => String(q.d).localeCompare(String(p.d)));
  return `<div class="box f1"><h3>Gasto da campanha</h3><p class="note">Anote o valor gasto que aparece no Gerenciador de Anúncios do Meta, por dia, semana ou campanha. O custo por lead sai daqui e aparece também em Relatórios.</p>
   <div class="f2"><label>Data<input type="date" id="gD" value="${esc(pv.d)}"></label><label>Valor gasto (R$)<input id="gV" inputmode="decimal" placeholder="150,00" value="${esc(pv.v)}"></label></div>
   <div class="row"><button class="l" data-addgasto>Anotar gasto</button><span id="gErr" class="note"></span></div>
   ${gs.map(e => `<div class="rl"><span>${brDate(String(e.d))}${e.por ? ` <span class="note">· ${esc(e.por)}</span>` : ''}</span><span class="row"><b>${brl2(e.v)}</b><button data-delgasto="${esc(e.id)}">Apagar</button></span></div>`).join('') || '<p class="note">Nenhum gasto anotado ainda.</p>'}</div>`;
}

// ===== Nosso anúncio: importar os cadastros do formulário do Meta (arquivo CSV) =====
function decodeFile(buf) { const b = new Uint8Array(buf); let enc = 'utf-8'; if (b[0] === 0xFF && b[1] === 0xFE) enc = 'utf-16le'; else if (b[0] === 0xFE && b[1] === 0xFF) enc = 'utf-16be'; else if (b.length > 3 && b[1] === 0 && b[3] === 0) enc = 'utf-16le'; return new TextDecoder(enc).decode(b).replace(/^\uFEFF/, '') }
function parseCSV(s) {
  s = String(s || '').replace(/^\uFEFF/, '');
  const h = s.split(/\r?\n/)[0] || '', cnt = c => h.split(c).length, sep = ['\t', ';', ','].sort((p, q) => cnt(q) - cnt(p))[0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c }
    else if (c === '"' && cell === '') q = true;
    else if (c === sep) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows.filter(r => r.some(v => String(v).trim()));
}
const normH = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[_\-?:¿]+/g, ' ').replace(/\s+/g, ' ').trim();
function impCols(h) {
  const H = h.map(normH), used = new Set(), c = {};
  const find = (...ts) => { for (const ts1 of ts) { const i = H.findIndex((x, j) => !used.has(j) && ts1(x)); if (i >= 0) { used.add(i); return i } } return -1 };
  c.id = find(x => x === 'id' || x === 'lead id');
  c.criado = find(x => x === 'created time' || x.startsWith('data de criacao') || x === 'data' || x === 'criado em');
  c.nome = find(x => x === 'full name' || x === 'nome completo' || x === 'nome');
  c.pnome = find(x => x === 'first name' || x === 'primeiro nome'); c.snome = find(x => x === 'last name' || x === 'sobrenome');
  c.tel = find(x => x === 'phone number' || x.includes('phone') || x.includes('telefone') || x.includes('whatsapp') || x.includes('celular'));
  c.email = find(x => x === 'email' || x === 'e mail' || x.includes('email') || x.includes('e mail'));
  c.cidade = find(x => x === 'city' || x.includes('cidade'));
  c.parcela = find(x => x.includes('parcela') || x.includes('por mes') || x.includes('mensal'));
  c.objetivo = find(x => x.includes('objetivo'));
  c.valor = find(x => x.includes('valor') || x.includes('imovel') || x.includes('credito') || x.includes('carta'));
  return c;
}
const ans = v => String(v || '').trim().replace(/_/g, ' ').replace(/\s+/g, ' ');
const waOf = v => { let d = String(v || '').replace(/\D/g, ''); if (d.length === 10 || d.length === 11) d = '55' + d; return d.length >= 12 && d.length <= 13 ? d : '' };
function parseValor(t) {
  t = String(t || '').toLowerCase();
  const m = t.match(/(\d[\d.,]*)\s*(mil\b|milh(?:ao|ão|oes|ões)|mi\b|k\b)?/); if (!m) return 0;
  let n = numBR(m[1]); const u = m[2] || '';
  if (/^milh|^mi$/.test(u)) n *= 1e6; else if (u) n *= 1e3; else if (n < 1000 && /\bmil\b/.test(t)) n *= 1e3; else if (n < 1000 && /milh|\bmi\b/.test(t)) n *= 1e6;
  return n >= 1000 ? Math.round(n) : 0;
}
function toDate(s) {
  s = String(s || '').trim(); if (!s) return null;
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\D+(\d{1,2}):(\d{2}))?/);
  const d = br ? new Date(+br[3], +br[2] - 1, +br[1], +(br[4] || 0), +(br[5] || 0)) : new Date(s.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
  return isNaN(d) ? null : d;
}
const achaWa = wa => L[wa] || Object.values(L).find(y => y.wa === wa);
function importar() {
  impRows = [];
  modal(`<h2>Importar cadastros do Meta</h2><p class="note">No Meta, baixe os cadastros do formulário em arquivo CSV e escolha o arquivo aqui, ou cole o conteúdo dele. Os cadastros entram com a origem <b>${esc(ownO())}</b>. Telefone que já está no CRM fica de fora, para nada ser sobrescrito.</p>
  <div class="f1"><label>Arquivo CSV<input type="file" id="impF" accept=".csv,.tsv,.txt,text/csv"></label><label>Ou cole aqui<textarea id="impT" rows="4" placeholder="full_name,phone_number,email,city,..."></textarea></label>
  <div class="f2"><label>Consultor<select id="impR">${cfg.equipe.map(e => `<option ${e.n === (ver() || me) ? 'selected' : ''}>${esc(e.n)}</option>`).join('')}</select></label><label>Interesse<select id="impI">${cfg.interesses.map(o => `<option ${o === 'Imóvel' ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label></div></div>
  <div id="impP" style="margin-top:12px"></div>
  <div class="row" style="margin-top:12px"><button class="p" id="impGo" disabled>Importar</button><button data-close>Fechar</button></div>`);
  $('impF').addEventListener('change', async () => { const f = $('impF').files[0]; if (!f) return; try { $('impT').value = decodeFile(await f.arrayBuffer()) } catch (_) { $('impP').innerHTML = '<p class="note">Não consegui ler esse arquivo.</p>'; return } impPrev() });
  $('impT').addEventListener('input', impPrev);
  $('impGo').addEventListener('click', impRun);
}
function impPrev() {
  const rows = parseCSV($('impT').value); impRows = [];
  const stop = t => { $('impP').innerHTML = t ? `<p class="note">${t}</p>` : ''; $('impGo').disabled = true; $('impGo').textContent = 'Importar' };
  if (rows.length < 2) return stop(rows.length ? 'Só achei o cabeçalho. Confira o arquivo.' : '');
  const c = impCols(rows[0]), g = (r, k) => c[k] >= 0 ? String(r[c[k]] ?? '').trim() : '';
  if (c.tel < 0) return stop('Não achei a coluna de telefone (phone_number) no arquivo.');
  const seen = new Set();
  impRows = rows.slice(1).map(r => {
    const tel = g(r, 'tel').replace(/^p:/i, ''), wa = waOf(tel), vt = ans(g(r, 'valor')), all = r.join(' ').toLowerCase();
    let st = 'novo';
    if (all.includes('test lead') || all.includes('dummy data')) st = 'teste';
    else if (!wa) st = 'tel';
    else if (achaWa(wa)) st = 'existe';
    else if (seen.has(wa)) st = 'repetido';
    if (wa) seen.add(wa);
    return { st, nome: g(r, 'nome') || [g(r, 'pnome'), g(r, 'snome')].filter(Boolean).join(' '), tel, wa, email: g(r, 'email'), cidade: ans(g(r, 'cidade')), valorTxt: vt, valor: parseValor(vt), parcela: ans(g(r, 'parcela')), objetivo: ans(g(r, 'objetivo')), criado: g(r, 'criado'), metaId: g(r, 'id').replace(/^[a-z]:/i, '') };
  });
  const lab = { novo: 'Novo', existe: 'Já está no CRM', repetido: 'Repetido no arquivo', tel: 'Telefone a conferir', teste: 'Cadastro de teste' };
  const cnt = {}; impRows.forEach(x => cnt[x.st] = (cnt[x.st] || 0) + 1);
  const falta = [['valor', 'valor do imóvel'], ['parcela', 'parcela que cabe'], ['objetivo', 'objetivo'], ['cidade', 'cidade'], ['email', 'e-mail']].filter(([k]) => c[k] < 0).map(p => p[1]);
  const n = cnt.novo || 0;
  $('impP').innerHTML = `<p><b>${n}</b> ${n === 1 ? 'cadastro novo' : 'cadastros novos'} para importar${Object.entries(cnt).filter(([k]) => k !== 'novo').map(([k, v]) => ` · ${v} ${{ existe: 'já no CRM', repetido: 'repetidos no arquivo', tel: 'com telefone a conferir', teste: 'de teste' }[k]}`).join('')}.</p>${falta.length ? `<p class="note">Não achei no arquivo a coluna de: ${falta.join(', ')}. O resto entra normalmente.</p>` : ''}
  <div class="scroll"><table class="stack"><thead><tr><th>Nome</th><th>Telefone</th><th>Valor</th><th>Parcela</th><th>Objetivo</th><th>Cidade</th><th>Situação</th></tr></thead><tbody>${impRows.slice(0, 200).map(x => `<tr${x.st === 'novo' ? '' : ' style="opacity:.6"'}><td>${esc(x.nome || 'Sem nome')}</td><td>${esc(x.tel)}</td><td>${esc(x.valorTxt)}</td><td>${esc(x.parcela)}</td><td>${esc(x.objetivo)}</td><td>${esc(x.cidade)}</td><td>${lab[x.st]}${x.st === 'existe' ? ': ' + esc(achaWa(x.wa)?.nome || '') : ''}</td></tr>`).join('')}</tbody></table></div>${impRows.length > 200 ? '<p class="note">Mostrando os 200 primeiros.</p>' : ''}`;
  $('impGo').disabled = !n; $('impGo').textContent = n ? `Importar ${n}` : 'Importar';
}
async function impRun() {
  if (!db) { $('impP').innerHTML = '<p class="note">Sem conexão com o banco: nada foi importado.</p>'; return }
  const resp = $('impR').value, inter = $('impI').value, o = ownO(), todo = impRows.filter(x => x.st === 'novo');
  $('impGo').disabled = true; $('impT').disabled = true; $('impF').disabled = true; let ok = 0, err = 0;
  for (const r of todo) {
    if (achaWa(r.wa)) continue;
    const d = toDate(r.criado) || new Date(), now = new Date();
    const lead = { nome: r.nome || 'Sem nome', telefone: r.tel, wa: r.wa, origem: o, interesse: inter, valor: r.valor, entrada: '', horario: '', responsavel: resp, etapa: 'Novo', motivo: '', obs: r.valorTxt && !/^[\d.,\s]+$/.test(r.valorTxt) ? 'Valor no formulário: ' + r.valorTxt : '', chegou: ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()), wa_enviado: false, favorito: false, etiquetas: [], cidade: r.cidade, email: r.email, parcela_ok: r.parcela, objetivo: r.objetivo, valor_form: r.valorTxt, contato: 'formulario', ...(r.metaId ? { meta_id: r.metaId } : {}), eventos: [{ t: now.toISOString(), tipo: 'criado', v: 'importado do formulário do Meta', ...(me ? { por: me } : {}) }] };
    try { await db.doc('leads/' + r.wa).set(lead); L[r.wa] = { id: r.wa, ...lead }; ok++ } catch (_) { err++ }
    $('impGo').textContent = `Importando ${ok + err} de ${todo.length}`;
  }
  impRows = []; $('impT').disabled = false; $('impF').disabled = false; $('impT').value = '';
  $('impP').innerHTML = `<p><b>${ok}</b> ${ok === 1 ? 'cadastro importado' : 'cadastros importados'} para ${esc(resp)}.${err ? ` ${err} não salvaram: escolha o arquivo de novo para tentar só esses.` : ''}</p>`;
  $('impGo').textContent = 'Importar'; render();
}

function rowLead(x, extra = '') {
  return `<tr class="rw" data-id="${esc(x.id)}"><td><button class="star ${x.favorito ? 'on' : ''}" data-fav="${esc(x.id)}" aria-label="Favorito">★</button></td><td><b>${esc(x.nome || 'Sem nome')}</b>${fromC2S(x) ? '<span class="tag c">C2S</span>' : ''}${(x.etiquetas || []).map(t => `<span class="tag ${t === 'Quente' ? 'c' : ''}">${esc(t)}</span>`).join('')}<div class="note">${esc(x.obs || '').slice(0, 80)}</div></td><td>${esc(x.telefone)}</td><td>${brl(x.valor)}<div class="note">${esc(x.interesse || '')}</div></td><td>${esc(x.origem || '')}</td><td>${esc(x.etapa)}${x.etapa === 'Arquivado' ? ' · ' + esc(x.motivo || '') : ''}${x.retorno ? `<div class="note">retorno ${brDate(x.retorno).slice(0, 5)}</div>` : ''}</td><td>${nLig(x)}/${cfg.meta || 6}${ligHoje(x) ? '<div class="note">ligou hoje</div>' : ''}</td><td>${esc(x.horario || '')}</td><td>${esc(x.responsavel || '—')}</td>${extra}</tr>`
}
const thLead = (extra = '') => `<thead><tr><th></th><th>Nome</th><th>Telefone</th><th>Valor</th><th>Origem</th><th>Etapa</th><th>Ligações</th><th>Horário</th><th>Consultor</th>${extra}</tr></thead>`;
// ===== Tabela padrão de leads (modelo: Tráfego pago). Clique na linha abre a ficha. =====
const TH_LEADS = (extra = '') => `<thead><tr><th></th><th>Nome</th><th>Contato</th><th>Telefone</th><th>Valor</th><th>Parcela</th><th>Objetivo</th><th>Cidade</th><th>Chegou</th><th>Etapa</th><th>Ligações</th><th>Mensagem</th>${extra}</tr></thead>`;
const ultWhats = x => evs(x).filter(e => e.tipo === 'whats').sort((p, q) => String(q.t).localeCompare(String(p.t)))[0];
function linhaLead(x, o = {}) {
  const w = ultWhats(x), sub = o.sub ? o.sub(x) : '';
  return `<tr class="rw${contatoHoje(x) ? ' hj' : ''}" data-id="${esc(x.id)}"${o.feito ? ' style="opacity:.55"' : ''}><td><button class="star ${x.favorito ? 'on' : ''}" data-fav="${esc(x.id)}" aria-label="Favorito">★</button></td><td><b>${esc(x.nome || 'Sem nome')}</b>${fromC2S(x) ? '<span class="tag c">C2S</span>' : ''}${(x.etiquetas || []).map(t => `<span class="tag ${t === 'Quente' ? 'c' : ''}">${esc(t)}</span>`).join('')}${(() => { const v = paraReativar(x); return v ? `<span class="tag c" title="${esc(v.v || '')}">Visualizou ${fmtT(v.t).slice(0, 5)}</span>` : '' })()}${sub ? `<div class="note">${sub}</div>` : ''}</td><td><span class="tag ${['nunca', 'bloq'].includes(contatoGrupo(x)) ? 'c' : ''}">${(CT_GRUPOS.find(g => g[0] === contatoGrupo(x)) || ['', ''])[1]}</span></td><td>${esc(x.telefone || '')}${x.email ? `<div class="note">${esc(x.email)}</div>` : ''}</td><td>${brl(x.valor)}</td><td>${esc(x.parcela_ok || x.entrada || '')}</td><td>${esc(x.objetivo || x.interesse || '')}</td><td>${esc(x.cidade || x.uf || '')}</td><td>${x.chegou ? fmtT(chegouDate(x)) : ''}${x.lote ? `<div class="note">lote ${esc(x.lote)}</div>` : ''}</td><td>${esc(x.etapa)}${x.etapa === 'Arquivado' && x.motivo ? ' · ' + esc(x.motivo) : ''}${x.retorno ? `<div class="note">retorno ${x.retorno < hoje() ? brDate(x.retorno).slice(0, 5) + ' atrasado' : x.retorno === hoje() ? 'hoje' : brDate(x.retorno).slice(0, 5)}</div>` : ''}</td><td>${nLig(x)}/${cfg.meta || 6}${ligHoje(x) ? '<div class="note">ligou hoje</div>' : ''}</td><td>${w ? `Sim<div class="note">${quando(w.t)}</div>` : x.wa_enviado ? 'Sim' : '<span class="note">Não</span>'}</td>${o.extra ? o.extra(x) : ''}</tr>`;
}
const tabLeads = (l, vazio, o = {}) => `<div class="tbl scroll"><table class="stack">${TH_LEADS(o.extraTh || '')}<tbody>${l.map(x => linhaLead(x, o)).join('') || `<tr><td colspan="${12 + (o.extraTh ? 1 : 0)}">${vazio}</td></tr>`}</tbody></table></div>`;
// Linha bloqueada no discador: texto pronto da primeira mensagem (aparece na ficha como sugerida).
const bloqDe = x => { const B = DISC.bloqueados || {}, lista = Array.isArray(B.lista) ? B.lista : []; return lista.find(o => o.id === x.id || o.id === x.wa) };
// Resultado mais recente do discador: a última ligação dele, ou Atendeu se a pessoa atendeu depois (pelo discador ou anotado à mão).
const porT = (p, q) => String(q.t).localeCompare(String(p.t));
const ultDisc = x => evs(x).filter(e => e.tipo === 'ligacao' && e.via === 'discador').sort(porT)[0];
const ultAt = x => evs(x).filter(e => e.tipo === 'atendeu').sort(porT)[0];
function resDisc(x) {
  const l = ultDisc(x), a = ultAt(x);
  if (a && (!l || String(a.t) >= String(l.t))) return 'atendeu';
  if (l ? l.bloq : bloqDe(x)) return 'bloq';
  return 'nao';
}
// Contato de hoje: atendeu, WhatsApp enviado ou situação do contato mudada hoje. Linha fica verde e sai da lista do que falta.
const CT_HOJE = { atendeu: 'falei com ele', whats: 'mandei WhatsApp', contato: 'mudei o contato' };
const contatoHoje = x => evs(x).filter(e => CT_HOJE[e.tipo] && evDay(e.t) === hoje() && !(e.tipo === 'contato' && /n[aã]o chamei|nunca chamei|formul[aá]rio/i.test(e.v || ''))).sort(porT)[0];
// Filtro de contato: nunca chamei, chamei sem contato, já tive contato (atendeu, conversando ou me chamou).
// Ligação do discador que ninguém atendeu fica em "Só o discador ligou": não conta como contato seu.
// Contato: a marca escolhida na ficha (Ainda não chamei / Chamei, sem contato / Já tive contato) vale sobre o histórico de antes dela.
// O que acontece depois da marca soma: atendeu depois → Já tive contato; ligação ou WhatsApp depois de "Ainda não chamei" → conta de novo.
// Sem marca, vale o histórico (ligações, WhatsApp, atendeu).
const MARCA_GRP = { conversando: 'com', me_chamou: 'com', sem_resposta: 'sem', formulario: 'nunca' };
const ultMarca = x => evs(x).filter(e => e.tipo === 'contato').sort(porT)[0];
const grupoHist = x => contatoHist(x) === 'conversando' || evs(x).some(e => e.tipo === 'atendeu') ? 'com' : evs(x).some(e => (ligOk(e) && e.via !== 'discador') || e.tipo === 'whats') || x.wa_enviado || x.contato === 'sem_resposta' ? 'sem' : evs(x).some(e => ligOk(e)) ? 'disc' : evs(x).some(e => e.tipo === 'ligacao' && e.bloq) ? 'bloq' : 'nunca';
const contatoGrupo = x => {
  const m = ultMarca(x), g = MARCA_GRP[x.contato]; if (!m || !g) return grupoHist(x);
  const dep = evs(x).filter(e => String(e.t) > String(m.t));
  if (dep.some(e => e.tipo === 'atendeu')) return 'com';
  if (g !== 'nunca') return g;
  if (dep.some(e => (ligOk(e) && e.via !== 'discador') || e.tipo === 'whats')) return 'sem';
  if (dep.some(ligOk)) return 'disc';
  if (dep.some(e => e.tipo === 'ligacao' && e.bloq)) return 'bloq';
  return 'nunca';
};
const CT_GRUPOS = [['nunca', 'Nunca chamei'], ['bloq', 'Só linha bloqueada'], ['disc', 'Só o discador ligou'], ['sem', 'Chamei, sem contato'], ['com', 'Já tive contato'], ['hoje', 'Contato hoje'], ['reat', 'Para reativar']];
// Para reativar: a pessoa visualizou a última mensagem e não respondeu. Marca na ficha: evento "visualizou" (ou anotação que diga que visualizou).
const viuEv = x => evs(x).filter(e => e.tipo === 'visualizou' || (e.tipo === 'nota' && /visualizou/i.test(e.v || '') && !/n[aã]o visualizou/i.test(e.v || ''))).sort(porT)[0];
const paraReativar = x => { if (!ativo(x)) return null; const v = viuEv(x); if (!v) return null; return evs(x).some(e => String(e.t) > String(v.t) && (e.tipo === 'atendeu' || (e.tipo === 'contato' && /convers/i.test(e.v || '')))) ? null : v };
// Filtro de contato: o mesmo em todas as abas, com a mesma escolha valendo ao trocar de aba.
let ctF = ''; try { ctF = localStorage.getItem('crm_ctF') || '' } catch (_) { }
const noCt = (x, k) => !k || (k === 'hoje' ? !!contatoHoje(x) : k === 'reat' ? !!paraReativar(x) : contatoGrupo(x) === k);
// Período: data em que o lead chegou no CRM. Vale em todas as abas, junto com o filtro de contato.
let perF = { de: '', ate: '' }; try { perF = { ...perF, ...JSON.parse(localStorage.getItem('crm_perF') || '{}') } } catch (_) { }
const savePer = () => { try { localStorage.setItem('crm_perF', JSON.stringify(perF)) } catch (_) { } };
const noPer = x => { if (!perF.de && !perF.ate) return true; const c = chegouDay(x); return !!c && (!perF.de || c >= perF.de) && (!perF.ate || c <= perF.ate) };
const passaCt = x => noCt(x, ctF) && noPer(x);
const perRow = () => { const d = n => { const t = new Date(); t.setDate(t.getDate() - n); return ymd(t) }; const at = (de, ate) => perF.de === de && perF.ate === ate ? ' on' : '';
  return `<div class="fper"><span class="cfl">Chegou</span><label class="pin">de<input type="date" data-perin="de" aria-label="Chegou a partir de" value="${esc(perF.de)}"></label><label class="pin">até<input type="date" data-perin="ate" aria-label="Chegou até" value="${esc(perF.ate)}"></label><span class="pq"><button class="lnk${at(hoje(), hoje())}" data-per="0">Hoje</button><button class="lnk${at(d(1), d(1))}" data-per="1">Ontem</button><button class="lnk${at(d(6), hoje())}" data-per="7">7 dias</button><button class="lnk${at(d(29), hoje())}" data-per="30">30 dias</button>${perF.de || perF.ate ? '<button class="lnk" data-perclr>Todo o período</button>' : ''}</span></div>` };
const ctBtn = (k, lab, n) => `<button data-ctf="${k}" class="ctb ${ctF === k ? 'on' : ''}" aria-pressed="${ctF === k}">${lab}<i>${n}</i></button>`;
const ctRow = l0 => { const l = l0.filter(noPer); return `<div class="ctf"><span class="cfl">Contato</span><div class="ctl" role="group" aria-label="Situação do contato">${ctBtn('', 'Todos', l.length)}${CT_GRUPOS.filter(([k]) => !['hoje', 'reat'].includes(k)).map(([k, lab]) => ctBtn(k, lab, l.filter(x => noCt(x, k)).length)).join('')}</div><div class="ctl" role="group" aria-label="Atalhos">${CT_GRUPOS.filter(([k]) => ['hoje', 'reat'].includes(k)).map(([k, lab]) => ctBtn(k, lab, l.filter(x => noCt(x, k)).length)).join('')}</div></div>` };
// Quadro de filtros padrão: controles da aba (se houver), período e contato.
const filtroContato = (l, extra = '') => `<div class="fpanel">${extra ? `<div class="fext">${extra}</div>` : ''}${perRow()}${ctRow(l)}</div>`;
const atendeuDepoisBloq = x => { const b = evs(x).filter(e => e.tipo === 'ligacao' && e.bloq).map(e => String(e.t)).sort()[0], a = ultAt(x); return !!(a && (!b || String(a.t) >= b)) };
function msgBloq(x) {
  const B = DISC.bloqueados || {}, tx = B.textos || {}, o = bloqDe(x); if (!o || atendeuDepoisBloq(x) || evs(x).some(e => e.tipo === 'whats' && e.v === 'bloq')) return ''; const t = tx[o.grupo]; if (!t) return '';
  return t.replace(/\{cumprimento\}/g, sauda().replace('!', '')).replace(/\{nome\}/g, o.chamar || first(x) || '').replace(/,\s*!/g, '!').replace(/\{consultor\}/g, fullOf(me || x.responsavel));
}
const fromC2S = x => !!x.c2s || ['Anúncio Facebook', 'Anúncio Instagram', 'Instagram', 'WhatsApp'].includes(x.origem);
const byVal = (p, q) => (q.valor || 0) - (p.valor || 0);

let diaF = { de: '', ate: '', orig: [], et: [], open: false };
try { const sv = JSON.parse(localStorage.getItem('crm_diaF') || 'null'); if (sv) diaF = { ...diaF, ...sv, open: false } } catch (_) { }
const saveDiaF = () => { try { localStorage.setItem('crm_diaF', JSON.stringify({ ...diaF, open: false })) } catch (_) { } };
const ETF = ['Novo', 'Tentando contato', 'Em atendimento', 'Proposta enviada', 'Negociação'];
function passaDiaF(x) {
  const c = chegouDay(x);
  if (diaF.orig.length && !diaF.orig.includes(x.origem || 'Sem origem')) return false;
  if (diaF.et.length && !diaF.et.includes(x.etapa)) return false;
  return true;
}
function filtroDia() {
  const n = (diaF.orig.length ? 1 : 0) + (diaF.et.length ? 1 : 0); // a data agora fica no quadro de filtros (Chegou de/até)
  const origs = [...new Set([...cfg.origens, ...Object.values(L).map(x => x.origem || 'Sem origem')])];
  const chip = (k, v) => `<button data-df="${k}" data-v="${esc(v)}" class="${diaF[k].includes(v) ? 'on' : ''}">${esc(v)}</button>`;
  return `<div class="row" style="margin-bottom:12px"><button class="${n ? 'gr' : 'l'}" data-dfopen>Filtrar${n ? ' · ' + n + ' ativo' + (n > 1 ? 's' : '') : ''}</button>${n ? '<button data-dfclear>Limpar filtros</button>' : ''}</div>
  ${diaF.open ? `<div class="box f1" style="margin-bottom:14px">
   <div><b>Plataforma</b><div class="chipf" style="margin-top:6px">${origs.map(o => chip('orig', o)).join('')}</div></div>
   <div><b>Situação</b><div class="chipf" style="margin-top:6px">${ETF.map(e => chip('et', e)).join('')}</div></div>
   <div class="row"><button class="p" data-dfopen>Ver resultado</button><button data-dfclear>Limpar filtros</button></div></div>` : ''}`;
}
let diaMais = new Set();
const temWhats = x => !!x.wa_enviado || evs(x).some(e => e.tipo === 'whats');
const conversando = x => contatoDe(x) === 'conversando'; // mesma regra do filtro Já tive contato
const semContato = x => nLig(x) === 0 && !temWhats(x) && !conversando(x) && contatoDe(x) === 'formulario';
const FRENTE = ['Novo', 'Tentando contato'];
const fezHoje = x => evs(x).some(e => INTER.includes(e.tipo) && !e.bloq && evDay(e.t) === hoje());
function diaADia() {
  const a0 = vis().filter(ativo).filter(passaDiaF), a = a0.filter(passaCt), d = hoje(), m = cfg.meta || 6;
  const ret = x => x.retorno && x.retorno <= d, futuro = x => x.retorno && x.retorno > d;
  const livre = x => !ret(x) && !futuro(x) && !fezHoje(x);
  const novo = x => chegouDate(x) && minsAgo(chegouDate(x)) <= 2880;
  const feitos = a.filter(x => fezHoje(x) && !ret(x)).sort((p, q) => lastEv(q) - lastEv(p));
  const g = [
    ['Retornos de hoje e atrasados', 'Você marcou para ligar até hoje.', a.filter(ret).sort((p, q) => p.retorno.localeCompare(q.retorno))],
    ['Novos sem contato', 'Chegaram nos últimos 2 dias e ninguém falou ainda.', a.filter(x => livre(x) && FRENTE.includes(x.etapa) && semContato(x) && novo(x)).sort((p, q) => chegouDate(q) - chegouDate(p))],
    ['Ligar de novo', `Já tentou, ainda não atendeu. Menos de ${m} ligações.`, a.filter(x => livre(x) && FRENTE.includes(x.etapa) && !semContato(x) && !conversando(x) && nLig(x) < m).sort((p, q) => nLig(p) - nLig(q) || byVal(p, q))],
    ['Conversas paradas', 'Em conversa, sem novidade há 2 dias ou mais.', a.filter(x => livre(x) && (!FRENTE.includes(x.etapa) || conversando(x)) && minsAgo(lastEv(x)) > 2880).sort(byVal)],
    ['Ainda sem contato, mais antigos', 'Chegaram há mais de 2 dias e ninguém falou ainda.', a.filter(x => livre(x) && FRENTE.includes(x.etapa) && semContato(x) && !novo(x)).sort(byVal)],
    [`Chegaram a ${m} ligações`, 'Decida: arquivar ou marcar um retorno.', a.filter(x => livre(x) && FRENTE.includes(x.etapa) && !conversando(x) && nLig(x) >= m).sort(byVal)]
  ];
  const LIM = 20;
  const fila = g.flatMap(([, , it]) => it.map(x => x.id));
  window.__fila = fila;
  const ligs = vis().reduce((s, x) => s + evs(x).filter(e => e.tipo === 'ligacao' && evDay(e.t) === d).length, 0);
  const paraLigar = g.slice(1).reduce((s, [, , it]) => s + it.length, 0);
  const sec = (t, sub, it, gi, feito) => it.length ? `<div class="dsec"><div class="dsh"><h3>${t} <span class="note">· ${it.length}</span></h3><p class="note">${sub}</p></div>${tabLeads(diaMais.has(gi) ? it : it.slice(0, LIM), '', { feito })}${it.length > LIM ? `<button class="l" style="margin-top:10px" data-diamais="${gi}">${diaMais.has(gi) ? 'Mostrar menos' : 'Ver mais ' + (it.length - LIM)}</button>` : ''}</div>` : '';
  $('v-dia').innerHTML = head('Discador', `${ver() ? 'Fila de ' + esc(ver()) : 'Fila da equipe'} · meta de ${m} ligações por lead`, novoBtn) +
    `<div class="kpis dkpi"><div class="kpi"><span>Para ligar hoje</span><b>${paraLigar}</b></div><div class="kpi ${g[0][2].length ? 'hot' : ''}"><span>Retornos de hoje</span><b>${g[0][2].length}</b></div><div class="kpi"><span>Feitos hoje</span><b>${feitos.length}</b><span>${ligs} ${ligs === 1 ? 'ligação' : 'ligações'}</span></div>
     <div class="kpi dstart">${fila.length ? `<button class="p" data-comecar>Começar a ligar</button><span>Abre o primeiro da fila. Na ficha, use Próximo.</span>` : '<span>Nada na fila agora.</span>'}</div></div>` +
    filtroDia() + filtroContato(a0) + (g.map(([t, sub, it], gi) => sec(t, sub, it, gi, false)).join('') + sec('Feitos hoje', 'Já teve ligação, WhatsApp ou atendimento hoje.', feitos, 99, true) || (diaF.orig.length || diaF.et.length || ctF || perF.de || perF.ate ? '<p class="note">Nenhum lead com esses filtros.</p>' : '<p class="note">Fila vazia por hoje.</p>'));
}

let filaLote = '', filaArq = false, filaC2S = false;
const realVal = x => (x.valor || 0);
function filaCards(it, opt = {}) {
  return `<div class="fila">${it.map(x => {
    const n = nLig(x), m = cfg.meta || 6, wa = x.wa, nm1 = fill(M.m1 ? M.m1.texto : 'Oi, {nome}! Tudo bem? Aqui é o {consultor}, consultor da Porto Seguro. Tentei te ligar agora há pouco.', x), nm2 = M.m2 ? textoMsg(M.m2, x) : 'Estou entrando em contato porque você buscou informações sobre crédito pra carro ou casa. O que você está buscando conquistar hoje?', nr = M.m7 && x.origem === 'Assina Aí' ? fill(M.m7.texto, x) : '', nm4 = fill(M.m6 ? M.m6.texto : '{nome}, pra eu saber como posso te ajudar, me responde só com um número\n1 - Quero conquistar agora\n2 - Quero mais pra frente\n3 - Não tenho interesse', x), nm3 = fill(M.m3 ? M.m3.texto : '{saudacao}\n\n{nome}, uma dúvida rápida. Esse plano de conquistar {conquista} é pra agora ou pra mais pra frente?', x);
    const sent = evs(x).filter(e => e.tipo === 'whats').map(e => e.v);
    const btn = (k, lab, t) => `<a class="wa" href="https://wa.me/${esc(wa)}?text=${encodeURIComponent(t)}" target="_blank" rel="noopener" data-wasend="${esc(x.id)}" data-k="${k}">${lab}${sent.includes(k) ? ' ✓' : ''}</a>`;
    const first = !evs(x).some(e => e.tipo === 'atendeu') && (!sent.includes('m1') || !sent.includes('m2'));
    return `<div class="fc ${!ativo(x) || opt.feito ? 'done' : ''}"><div class="top"><div><div class="nm" data-id="${esc(x.id)}">${esc(x.nome || 'Sem nome')}</div>${fromC2S(x) ? '<span class="tag c">Também no C2S</span>' : ''}<div class="note">${esc(x.telefone)} · ${esc(x.interesse || '')}${x.lote ? ' · lote ' + esc(x.lote) : ''}</div></div><div class="val">${kv(x.valor)}</div></div>
    ${dots(x)}<div class="note">${n}/${m} ligações${ligHoje(x) ? ' · ligou hoje' : ''} · ${esc(x.etapa)}${x.etapa === 'Arquivado' ? ' · ' + esc(x.motivo || '') : ''}</div>
    ${x.obs ? `<div class="note">${esc(x.obs).slice(0, 140)}</div>` : ''}
    ${ativo(x) ? `<div class="act"><button class="p" data-lig="${esc(x.id)}">Já liguei</button>${wa ? (nr && first && !sent.includes('m7') && !sent.includes('m1') ? btn('m7', 'WhatsApp reativação', nr) : '') + (first ? btn('m1', 'WhatsApp 1', nm1) + btn('m2', 'WhatsApp 2', nm2) : !sent.includes('m3') ? btn('m3', 'WhatsApp 2º contato', nm3) : btn('m6', 'WhatsApp 3º contato', nm4)) : ''}<button data-id="${esc(x.id)}">Ficha</button><button class="btnarq" data-arqcard="${esc(x.id)}">Arquivar</button></div>` : `<div class="act"><button data-id="${esc(x.id)}">Ficha</button></div>`}</div>`
  }).join('') || '<p class="note">Nenhum lead aqui.</p>'}</div>`;
}
function assina() {
  const all = vis().filter(x => x.origem === 'Assina Aí'), lk = l => { const [d, m] = String(l).split('/').map(Number); return (m || 0) * 100 + (d || 0) };
  const lotes = [...new Set(all.map(x => x.lote).filter(Boolean))].sort((p, q) => lk(q) - lk(p));
  const it = all.filter(x => (!filaLote || x.lote === filaLote) && (filaArq || ativo(x)) && (!filaC2S || fromC2S(x))).sort((p, q) => realVal(q) - realVal(p));
  const semC = all.filter(x => ativo(x) && contatoGrupo(x) === 'nunca').length; // mesma regra do filtro Nunca chamei
  const neg = all.filter(x => ['Negociação', 'Fechado'].includes(x.etapa)).length;
  // Recentes sem contato: chegaram nos últimos 3 dias e ninguém chamou ainda. Ficam em destaque no topo.
  const itF = it.filter(passaCt);
  const rec = itF.filter(x => ativo(x) && contatoGrupo(x) === 'nunca' && chegouDate(x) && minsAgo(chegouDate(x)) <= 4320), resto = itF.filter(x => !rec.includes(x));
  const tabela = (l, vazio) => tabLeads(l, vazio);
  $('v-assina').innerHTML = head('Assina Aí', 'Leads antigos para reativar, em ordem de crédito, do maior para o menor. Clique na linha para abrir a ficha.', novoBtn) +
    `<div class="kpis"><div class="kpi"><b>${all.length}</b><span>leads do Assina Aí</span></div><div class="kpi ${semC ? 'hot' : ''}"><b>${semC}</b><span>ainda sem contato</span></div><div class="kpi"><b>${all.filter(x => ligHoje(x)).length}</b><span>ligados hoje</span></div><div class="kpi"><b>${all.filter(x => evs(x).some(e => e.tipo === 'atendeu')).length}</b><span>atenderam</span></div><div class="kpi"><b>${neg}</b><span>negociação ou fechado</span></div></div>
    ${filtroContato(it, `<select id="aLote" style="width:auto"><option value="">Todos os lotes</option>${lotes.map(l => `<option value="${esc(l)}" ${filaLote === l ? 'selected' : ''}>Lote ${esc(l)}</option>`).join('')}</select><label class="note row" style="gap:6px"><input type="checkbox" id="aArq" style="width:auto" ${filaArq ? 'checked' : ''}>Mostrar arquivados</label><label class="note row" style="gap:6px"><input type="checkbox" id="aC2S" style="width:auto" ${filaC2S ? 'checked' : ''}>Só os que também estão no C2S</label>`)}` +
    (rec.length ? `<div class="box" style="border:2px solid var(--hl);margin-bottom:18px"><h3>Recentes sem contato · ${rec.length}</h3><p class="note" style="margin:-4px 0 12px">Chegaram nos últimos 3 dias e ninguém chamou ainda.</p>${tabela(rec, '')}</div><h3 style="margin:0 0 10px">Os outros · ${resto.length}</h3>` : '') +
    tabela(resto, ctF || filaLote || filaC2S ? 'Nenhum lead com esses filtros.' : 'Nenhum lead do Assina Aí ainda.');
}
// ===== Leadzão: leads comprados no Leadzão, mesmo padrão do Assina Aí =====
let lzLote = '', lzArq = false;
function leadzao() {
  const all = vis().filter(x => x.origem === 'Leadzão'), lk = l => { const [d, m] = String(l).split('/').map(Number); return (m || 0) * 100 + (d || 0) };
  const lotes = [...new Set(all.map(x => x.lote).filter(Boolean))].sort((p, q) => lk(q) - lk(p));
  const it = all.filter(x => (!lzLote || x.lote === lzLote) && (lzArq || ativo(x))).sort((p, q) => realVal(q) - realVal(p));
  const semC = all.filter(x => ativo(x) && contatoGrupo(x) === 'nunca').length;
  const neg = all.filter(x => ['Negociação', 'Fechado'].includes(x.etapa)).length;
  $('v-leadzao').innerHTML = head('Leadzão', 'Leads do Leadzão, em ordem de crédito, do maior para o menor. Clique na linha para abrir a ficha.', novoBtn) +
    `<div class="kpis"><div class="kpi"><b>${all.length}</b><span>leads do Leadzão</span></div><div class="kpi ${semC ? 'hot' : ''}"><b>${semC}</b><span>ainda sem contato</span></div><div class="kpi"><b>${all.filter(x => ligHoje(x)).length}</b><span>ligados hoje</span></div><div class="kpi"><b>${all.filter(x => evs(x).some(e => e.tipo === 'atendeu')).length}</b><span>atenderam</span></div><div class="kpi"><b>${neg}</b><span>negociação ou fechado</span></div></div>
    ${filtroContato(it, `<select id="lzLote" style="width:auto"><option value="">Todos os lotes</option>${lotes.map(l => `<option value="${esc(l)}" ${lzLote === l ? 'selected' : ''}>Lote ${esc(l)}</option>`).join('')}</select><label class="note row" style="gap:6px"><input type="checkbox" id="lzArq" style="width:auto" ${lzArq ? 'checked' : ''}>Mostrar arquivados</label>`)}` +
    tabLeads(it.filter(passaCt), ctF || lzLote ? 'Nenhum lead com esses filtros.' : 'Nenhum lead do Leadzão ainda.');
}
let nosArq = false, discArq = false;
function nossos() {
  const o = cfg.origemPropria || 'Nosso anúncio', all = vis().filter(x => x.origem === o).sort((p, q) => (chegouDate(q) || 0) - (chegouDate(p) || 0));
  const semC = all.filter(x => ativo(x) && contatoGrupo(x) === 'nunca'), at = all.filter(x => evs(x).some(e => e.tipo === 'atendeu')), neg = all.filter(x => ['Negociação', 'Fechado'].includes(x.etapa));
  const fr = all.map(x => { const f = firstInt(x), c = chegouDate(x); return f && c ? (f - c) / 60000 : null }).filter(v => v != null);
  const obj = {}; all.forEach(x => { if (x.objetivo) obj[x.objetivo] = (obj[x.objetivo] || 0) + 1 });
  const cid = {}; all.forEach(x => { if (x.cidade) cid[x.cidade] = (cid[x.cidade] || 0) + 1 });
  const ci = custoInfo(null), base = all.filter(x => nosArq || ativo(x)), lista = base.filter(passaCt); // arquivados só com a caixa marcada
  $('v-nossos').innerHTML = head('Tráfego pago', `Os cadastros da nossa campanha no Meta, separados dos outros. Baixe os cadastros do formulário no Meta em CSV e importe aqui: o CRM não puxa sozinho do Meta. Origem: ${esc(o)} (muda em Administração).`, '<button class="l" data-import>Importar cadastros do Meta</button><button class="p" data-novo="own">Novo lead</button>') +
    `<div class="kpis"><div class="kpi"><b>${all.length}</b><span>leads recebidos</span></div><div class="kpi ${semC.length ? 'hot' : ''}"><b>${semC.length}</b><span>ainda sem contato</span></div><div class="kpi"><b>${at.length}</b><span>atenderam</span></div><div class="kpi"><b>${neg.length}</b><span>negociação ou fechado</span></div><div class="kpi"><b>${brl2(ci.g)}</b><span>gasto anotado na campanha</span></div><div class="kpi"><b>${ci.cpl == null ? '—' : brl2(ci.cpl)}</b><span>custo por lead</span></div></div>
    ${filtroContato(base, `<label class="note row" style="gap:6px"><input type="checkbox" id="nosArq" style="width:auto" ${nosArq ? 'checked' : ''}>Mostrar arquivados</label>`)}
    ${tabLeads(lista, ctF || perF.de || perF.ate ? 'Nenhum lead com esses filtros.' : 'Nenhum lead do tráfego pago ainda.')}
    <div class="cards" style="margin-top:16px"><div class="box"><h3>Objetivos</h3>${hbars(Object.entries(obj).sort((p, q) => q[1] - p[1]))}</div><div class="box"><h3>Cidades</h3>${hbars(Object.entries(cid).sort((p, q) => q[1] - p[1]))}</div>${gastoBox()}</div>`;
}

let leadPag = 100, leadSig = '';
const ultAcao = x => evs(x).filter(e => e.tipo !== 'criado').slice().sort((p, q) => String(q.t).localeCompare(String(p.t)))[0] || null;
function quando(t) {
  const dt = new Date(t), d0 = new Date(); d0.setHours(0, 0, 0, 0); const dias = Math.floor((d0 - new Date(dt.getFullYear(), dt.getMonth(), dt.getDate())) / 864e5);
  const h = pad(dt.getHours()) + ':' + pad(dt.getMinutes());
  return dias <= 0 ? 'hoje ' + h : dias === 1 ? 'ontem ' + h : pad(dt.getDate()) + '/' + pad(dt.getMonth() + 1);
}
const acaoTxt = e => ({ ligacao: 'Ligou', atendeu: 'Atendeu', whats: 'WhatsApp', nota: 'Anotação', etapa: 'Etapa: ' + (e.v || ''), arquivo: 'Arquivou', contato: e.v || 'Contato', consultor: 'Consultor: ' + (e.v || '') }[e.tipo] || lbl(e));
function leads() {
  if (!['ativos', 'arq', 'fech'].includes(leadTab)) leadTab = 'ativos';
  const prev = $('lq') ? { q: $('lq').value, c: $('lc').value, o: $('lo').value, r: $('lr').value, l: $('ll').value } : { q: '', c: '', o: '', r: ver() || '', l: '' };
  const tabs = [['ativos', 'Ativos', ativo], ['arq', 'Arquivados', x => x.etapa === 'Arquivado'], ['fech', 'Fechados', x => x.etapa === 'Fechado']];
  const todos = Object.values(L), f = tabs.find(t => t[0] === leadTab)[2];
  const q = prev.q.trim().toLowerCase(), qd = q.replace(/\D/g, '');
  const passa = x => (!prev.c || x.etapa === prev.c) && (!prev.o || x.origem === prev.o) && (!prev.r || (prev.r === '-' ? !x.responsavel : x.responsavel === prev.r)) && (!prev.l || x.lote === prev.l) && passaCt(x) && (!q || (x.nome || '').toLowerCase().includes(q) || (qd && ((x.wa || '') + (x.telefone || '').replace(/\D/g, '')).includes(qd)));
  const passaSemCt = x => (!prev.c || x.etapa === prev.c) && (!prev.o || x.origem === prev.o) && (!prev.r || (prev.r === '-' ? !x.responsavel : x.responsavel === prev.r)) && (!prev.l || x.lote === prev.l) && (!q || (x.nome || '').toLowerCase().includes(q) || (qd && ((x.wa || '') + (x.telefone || '').replace(/\D/g, '')).includes(qd)));
  const tLast = x => { const d = lastEv(x); return d ? d.getTime() || 0 : 0 }; const it = todos.filter(f).filter(passa).sort((p, q2) => tLast(q2) - tLast(p));
  const sig = JSON.stringify([leadTab, prev, ctF, perF]); if (sig !== leadSig) { leadSig = sig; leadPag = 100 }
  const lotes = [...new Set(todos.map(x => x.lote).filter(Boolean))].sort((p, q2) => { const k = l => { const [dd, mm] = String(l).split('/').map(Number); return (mm || 0) * 100 + (dd || 0) }; return k(q2) - k(p) });
  const origs = [...new Set([...cfg.origens, ...todos.map(x => x.origem).filter(Boolean)])];
  const opt = (v, cur, lab) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(lab ?? v)}</option>`;
  const etapas = leadTab === 'ativos' ? ETAPAS.filter(e => e !== 'Fechado') : [];
  const subU = x => { const u = ultAcao(x); return u ? 'Última ação: ' + esc(acaoTxt(u)) + ' · ' + quando(u.t) + (u.por ? ' · ' + esc(u.por) : '') : 'Nenhuma ação ainda' };
  $('v-leads').innerHTML = head('Leads', 'A base inteira. Busque, filtre e abra a ficha.', `<button data-copylist>Copiar lista</button>${novoBtn}`) +
    `<div class="tabs">${tabs.map(([k, lab, fn]) => `<button data-ltab="${k}" class="${k === leadTab ? 'on' : ''}">${lab} <span class="note">${todos.filter(fn).length}</span></button>`).join('')}</div>
    <div class="fpanel"><div class="frow"><input id="lq" type="search" placeholder="Buscar nome ou telefone" value="${esc(prev.q)}">${etapas.length ? `<select id="lc"><option value="">Todas as etapas</option>${etapas.map(e => opt(e, prev.c)).join('')}</select>` : '<input type="hidden" id="lc" value="">'}<select id="lo"><option value="">Todas as origens</option>${origs.map(o => opt(o, prev.o)).join('')}</select><select id="lr"><option value="">Todos os consultores</option>${cfg.equipe.map(e => opt(e.n, prev.r)).join('')}${opt('-', prev.r, 'Sem consultor')}</select><select id="ll"><option value="">Todos os lotes</option>${lotes.map(l => opt(l, prev.l, 'Lote ' + l)).join('')}</select></div>
    ${perRow()}${ctRow(todos.filter(f).filter(x => passaSemCt(x)))}
    <div class="fres"><span><b>${it.length}</b> ${it.length === 1 ? 'lead' : 'leads'} · os com atividade mais recente primeiro</span>${prev.q || prev.c || prev.o || prev.l || ctF || perF.de || perF.ate || prev.r !== (ver() || '') ? '<button class="lnk" data-lclear>Limpar filtros</button>' : ''}</div></div>
    ${tabLeads(it.slice(0, leadPag), 'Nenhum lead com esses filtros.', { sub: subU })}
    ${it.length > leadPag ? `<button class="l" style="margin-top:10px" data-lpag>Ver mais ${Math.min(100, it.length - leadPag)} de ${it.length - leadPag}</button>` : ''}`;
  window.__lista = it;
}

function funil() {
  const a0 = vis(), a = a0.filter(passaCt);
  $('v-funil').innerHTML = head('Funil', 'Arraste o card para mudar de etapa, ou clique para abrir a ficha.', novoBtn) + filtroContato(a0.filter(x => ETAPAS.includes(x.etapa))) +
    `<div class="board">${ETAPAS.map(st => { const it = a.filter(x => x.etapa === st).sort((p, q) => nLig(p) - nLig(q) || byVal(p, q)); return `<div class="col" data-col="${esc(st)}"><h3>${st}<small>${it.length} · ${kv(it.reduce((s, x) => s + (x.valor || 0), 0))}</small></h3>${it.map(x => `<button class="cd" draggable="true" data-id="${esc(x.id)}"><div class="n">${x.favorito ? '★ ' : ''}${esc(x.nome || 'Sem nome')}</div><div class="m">${esc(x.telefone)} · ${kv(x.valor)}</div><div style="margin-top:4px"><span class="tag">${esc(x.origem || '')}</span>${(x.etiquetas || []).map(t => `<span class="tag ${t === 'Quente' ? 'c' : ''}">${esc(t)}</span>`).join('')}${!ver() && x.responsavel ? `<span class="tag">${esc(x.responsavel)}</span>` : ''}</div>${dots(x)}</button>`).join('') || '<p class="note">Nada aqui.</p>'}</div>` }).join('')}</div>
    <p class="note">Arquivados: ${a.filter(x => x.etapa === 'Arquivado').length} · veja em <a href="#leads" data-tab="arq">Leads › Arquivados</a>.</p>`;
}

// ===== Discador 3C Plus =====
function discador() {
  const P = discPer, d0 = new Date(); d0.setHours(0, 0, 0, 0); d0.setDate(d0.getDate() - P + 1);
  const viaOk = e => discTipo === 'todas' || (discTipo === 'discador' ? e.via === 'discador' : e.via !== 'discador');
  const noPer = e => new Date(e.t) >= d0;
  const a = vis();
  const dias = {}; const chamados = new Set(), atend = new Set(); let nLigs = 0;
  a.forEach(x => evs(x).forEach(e => { if (!noPer(e) || !viaOk(e)) return; const k = evDay(e.t); dias[k] = dias[k] || { lig: 0, ch: new Set(), at: new Set() };
    if (e.tipo === 'ligacao') { dias[k].lig++; dias[k].ch.add(x.id); chamados.add(x.id); nLigs++ } if (e.tipo === 'atendeu') { dias[k].at.add(x.id); atend.add(x.id) } }));
  const pct = (n, t) => t ? Math.round(n / t * 100) : 0;
  const leadsCh = a.filter(x => chamados.has(x.id));
  const conv = x => conversando(x) || ['Em atendimento', 'Proposta enviada', 'Negociação', 'Fechado'].includes(x.etapa);
  const res = [['Viraram conversa', leadsCh.filter(x => ativo(x) && conv(x)).length], ['Retorno marcado', leadsCh.filter(x => ativo(x) && !conv(x) && x.retorno).length], ['Arquivados', leadsCh.filter(x => x.etapa === 'Arquivado').length], ['Ainda tentando', leadsCh.filter(x => ativo(x) && !conv(x) && !x.retorno).length]];
  const grupoDe = x => evs(x).some(e => e.via === 'discador') ? 'Reativação (discador)' : x.origem === ownO() ? 'Tráfego pago' : (x.origem || 'Sem origem');
  const og = {}; leadsCh.forEach(x => { const g = grupoDe(x); og[g] = og[g] || { ch: 0, at: 0, cv: 0 }; og[g].ch++; if (atend.has(x.id)) og[g].at++; if (conv(x)) og[g].cv++ });
  const barra = (n, t) => `<span class="taxa">${pct(n, t)}%<i style="width:${Math.max(2, pct(n, t))}px"></i></span>`;
  const linhasDia = Object.entries(dias).sort((p, q) => q[0].localeCompare(p[0])).map(([k, v]) => `<tr><td>${brDate(k).slice(0, 5)}</td><td class="num">${v.ch.size}</td><td class="num">${v.lig}</td><td class="num">${v.at.size}</td><td class="num">${barra(v.at.size, v.ch.size)}</td></tr>`).join('');
  // Leads chamados: mesma tabela do Tráfego pago. Clique abre a ficha, com a mensagem sugerida.
  const B = DISC.bloqueados || {}, lista = Array.isArray(B.lista) ? B.lista : [];
  const qualDe = x => { const n = evs(x).filter(e => e.tipo === 'nota' && /^Discador: /.test(e.v || '')).sort((p, q) => String(q.t).localeCompare(String(p.t)))[0]; return n ? n.v.replace('Discador: ', '') : '' };
  const resDe = resDisc;
  const RES = { atendeu: 'Atendeu', bloq: 'Linha bloqueada', nao: 'Não atendeu' };
  const ultLig = x => evs(x).filter(e => e.tipo === 'ligacao').sort((p, q) => String(q.t).localeCompare(String(p.t)))[0];
  const base = leadsCh.filter(x => discArq || ativo(x)).sort((p, q) => String((ultLig(q) || {}).t || '').localeCompare(String((ultLig(p) || {}).t || '')));
  const chips = [['', 'Todos', () => true], ['atendeu', 'Atendeu', x => resDe(x) === 'atendeu'], ['bloq', 'Linha bloqueada', x => resDe(x) === 'bloq'], ['nao', 'Não atendeu', x => resDe(x) === 'nao'], ['semmsg', 'Sem mensagem', x => !temWhats(x) && ativo(x)]];
  const baseR = base.filter((chips.find(c => c[0] === discF) || chips[0])[2]), tab = baseR.filter(passaCt);
  const falta = tab.filter(x => !contatoHoje(x)), feitosH = tab.filter(x => contatoHoje(x)).sort((p, q) => porT(contatoHoje(p), contatoHoje(q)));
  const nHoje = base.filter(x => contatoHoje(x)).length;
  const subD = x => { const r = resDe(x), q = r === 'atendeu' ? qualDe(x) : '', l = ultDisc(x), det = r === 'nao' && l && l.resultado && l.resultado !== 'Não atendeu' ? ' (' + esc(l.resultado.toLowerCase()) + ')' : ''; const h = contatoHoje(x); if (h) return '<b>Hoje: ' + CT_HOJE[h.tipo] + ' às ' + fmtT(h.t).slice(6) + '</b> · ' + esc(x.etapa); return 'Discador: ' + RES[r] + det + (l ? ' · ' + fmtT(l.t) : '') + (q ? ' · ' + esc(q) : '') };
  const semFicha = lista.filter(o => !L[o.id] && !Object.values(L).some(y => y.wa === o.id));
  $('v-discador').innerHTML = head('Discador 3C Plus', ver() ? 'Leads de ' + esc(ver()) : 'Toda a equipe', '') +
    `<div class="ptab">${[[1, 'Hoje'], [2, 'Ontem e hoje'], [7, '7 dias'], [30, '30 dias']].map(([n, l]) => `<button data-discper="${n}" class="${n === P ? 'on' : ''}">${l}</button>`).join('')}<span style="width:12px"></span>${[['discador', 'Só discador'], ['manual', 'Só manuais'], ['todas', 'Todas']].map(([k, l]) => `<button data-disctipo="${k}" class="${k === discTipo ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="kpis"><div class="kpi"><span>Leads chamados</span><b>${chamados.size}</b></div><div class="kpi"><span>Ligações</span><b>${nLigs}</b></div><div class="kpi"><span>Atenderam</span><b>${atend.size}</b></div><div class="kpi"><span>Tive contato hoje</span><b>${nHoje}</b></div><div class="kpi ${atend.size ? '' : 'hot'}"><span>Taxa de atendimento</span><b>${pct(atend.size, chamados.size)}%</b></div></div>
    <div class="cards"><div class="box"><h3>Por dia</h3><div class="tbl scroll"><table class="dtab"><thead><tr><th>Dia</th><th class="num">Chamados</th><th class="num">Ligações</th><th class="num">Atenderam</th><th class="num">Taxa</th></tr></thead><tbody>${linhasDia || '<tr><td colspan="5">Nenhuma ligação no período.</td></tr>'}</tbody></table></div></div>
     <div class="box"><h3>O que aconteceu com quem foi chamado</h3>${hbars(res)}<h3 style="margin-top:18px">Por origem</h3><div class="tbl scroll"><table class="dtab"><thead><tr><th>Origem</th><th class="num">Chamados</th><th class="num">Atenderam</th><th class="num">Taxa</th><th class="num">Conversa</th></tr></thead><tbody>${Object.entries(og).sort((p, q) => q[1].ch - p[1].ch).map(([g, v]) => `<tr><td>${esc(g)}</td><td class="num">${v.ch}</td><td class="num">${v.at}</td><td class="num">${barra(v.at, v.ch)}</td><td class="num">${v.cv}</td></tr>`).join('') || '<tr><td colspan="5">Sem dados.</td></tr>'}</tbody></table></div></div></div>
    <div class="box" style="margin-top:16px"><h3>Leads chamados <span class="note">· ${base.length}</span></h3><p class="note" style="margin:0 0 8px">Clique na linha para abrir a ficha, com a mensagem sugerida e o botão do WhatsApp.${lista.length ? ' Para a linha bloqueada, mande uma a cada 2 minutos e pare se alguém reclamar ou o WhatsApp avisar.' : ''}</p>
    ${filtroContato(baseR, `<div class="ctf"><span class="cfl">Discador</span><div class="ctl">${chips.map(([k2, l, fn]) => `<button data-discf="${k2}" class="ctb ${discF === k2 ? 'on' : ''}">${l}<i>${base.filter(fn).length}</i></button>`).join('')}</div></div><label class="note row" style="gap:6px"><input type="checkbox" id="discArq" style="width:auto" ${discArq ? 'checked' : ''}>Mostrar arquivados</label>`)}
    <h3 style="margin:10px 0 6px">Falta contato hoje <span class="note">· ${falta.length}</span></h3>
    ${tabLeads(falta, 'Você já teve contato hoje com todos desta lista.', { sub: subD })}
    ${feitosH.length ? `<h3 style="margin:18px 0 6px">Já tive contato hoje <span class="note">· ${feitosH.length} · atendeu, WhatsApp ou contato marcado hoje</span></h3>${tabLeads(feitosH, '', { sub: subD })}` : ''}
    ${semFicha.length && (!discF || discF === 'bloq') ? `<p class="note" style="margin-top:8px">Sem ficha no CRM: ${semFicha.map(o => esc(o.chamar || o.id) + ' (' + esc(o.id) + ')').join(', ')}.</p>` : ''}</div>`;
}

function bolsao() {
  const it0 = Object.values(L).filter(noBolsao).sort(byVal), it = it0.filter(passaCt);
  const hist = Object.values(L).flatMap(x => evs(x).filter(e => e.tipo === 'bolsao').map(e => ({ ...e, nome: x.nome, id: x.id }))).sort((p, q) => q.t.localeCompare(p.t)).slice(0, 20);
  $('v-bolsao').innerHTML = head('Bolsão', `Lead novo que ficou mais de ${cfg.bolsaoMin} min sem nenhum contato fica disponível para qualquer consultor pegar. O tempo muda em Administração.`) + filtroContato(it0) +
    `${tabLeads(it, 'Nenhum lead parado no bolsão.', { extraTh: '<th></th>', extra: x => `<td><button class="l" data-pegar="${esc(x.id)}">Pegar para mim</button></td>`, sub: x => esc(x.responsavel || 'sem consultor') })}
    <div class="box" style="margin-top:16px"><h3>Últimos leads pegos do bolsão</h3>${hist.map(e => `<div class="rl"><span>${fmtT(e.t)} · <b>${esc(e.nome)}</b>: ${esc(e.de || 'sem dono')} → ${esc(e.para)}</span></div>`).join('') || '<p class="note">Ninguém pegou lead do bolsão ainda.</p>'}</div>`;
}

function relDiaHtml() {
  const d = relDia || hoje(), a = vis();
  const has = (x, f) => evs(x).some(e => evDay(e.t) === d && f(e));
  const rec = a.filter(x => chegouDay(x) === d).length;
  const at = a.filter(x => has(x, e => e.tipo === 'atendeu')).length;
  const neg = a.filter(x => has(x, e => e.tipo === 'etapa' && e.v === 'Negociação')).length;
  const ind = a.filter(x => x.origem === 'Indicação' && chegouDay(x) === d).length;
  const fec = a.filter(x => has(x, e => e.tipo === 'etapa' && e.v === 'Fechado')).length;
  const arqd = {}; a.forEach(x => evs(x).forEach(e => { if (e.tipo === 'arquivo' && evDay(e.t) === d) arqd[e.v] = (arqd[e.v] || 0) + 1 }));
  const br = brDate(d);
  const txt = `Data: ${br}\n* Clientes recebidos: ${rec}\n* Atendimentos: ${at}\n* Negociação: ${neg}\n* Indicação: ${ind}\n* Clientes fechados: ${fec}\n\nAtendimentos · ${br}\n\nEmpréstimo: ${arqd['Empréstimo'] || 0}\nSem interesse: ${arqd['Sem interesse'] || 0}`;
  const P = relPer, all = Object.values(L);
  const pc = cfg.equipe.map(e => { const r = all.filter(x => x.responsavel === e.n); return [e.n, r.filter(x => inPer(chegouDate(x), P)).length, all.reduce((s, x) => s + evs(x).filter(v => v.tipo === 'ligacao' && v.por === e.n && inPer(new Date(v.t), P)).length, 0), r.filter(x => evs(x).some(v => v.tipo === 'atendeu' && inPer(new Date(v.t), P))).length, r.filter(x => evs(x).some(v => v.tipo === 'etapa' && v.v === 'Negociação' && inPer(new Date(v.t), P))).length, r.filter(x => evs(x).some(v => v.tipo === 'etapa' && v.v === 'Fechado' && inPer(new Date(v.t), P))).length] });
  const orig = {}; a.filter(x => inPer(chegouDate(x), P)).forEach(x => orig[x.origem || 'Sem origem'] = (orig[x.origem || 'Sem origem'] || 0) + 1);
  const mot = {}; a.forEach(x => evs(x).forEach(e => { if (e.tipo === 'arquivo' && inPer(new Date(e.t), P)) mot[e.v] = (mot[e.v] || 0) + 1 }));
  return `<div class="rep"><div class="box"><h3>Relatório do dia</h3><div class="bar"><input type="date" id="relDia" value="${d}"><button class="l" data-copyrel>Copiar relatório</button></div><pre class="out" id="relTxt">${esc(txt)}</pre>${Object.keys(arqd).length ? `<p class="note">Arquivados no dia: ${Object.entries(arqd).map(([k, v]) => esc(k) + ' ' + v).join(' · ')}</p>` : ''}<p class="note">Recebidos: chegaram no dia. Atendimentos: quem atendeu no dia (botão Atendeu). Negociação e fechados: entraram nessas etapas no dia. Empréstimo e sem interesse: arquivados no dia com esse motivo.</p></div>
    <div class="box"><h3>Por consultor</h3><div class="bar"><select id="relPer" style="width:auto">${[[1, 'Hoje'], [7, 'Últimos 7 dias'], [30, 'Últimos 30 dias'], [90, 'Últimos 90 dias']].map(p => `<option value="${p[0]}" ${p[0] === P ? 'selected' : ''}>${p[1]}</option>`).join('')}</select></div><div class="scroll"><table class="stack"><thead><tr><th>Consultor</th><th>Recebidos</th><th>Ligações</th><th>Atendeu</th><th>Negociação</th><th>Fechados</th></tr></thead><tbody>${pc.map(r => `<tr>${r.map((c, i) => `<td>${i ? c : '<b>' + esc(c) + '</b>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <h3 style="margin-top:18px">Recebidos por origem</h3>${hbars(Object.entries(orig).sort((p, q) => q[1] - p[1]))}<h3 style="margin-top:18px">Arquivados por motivo</h3>${hbars(Object.entries(mot).sort((p, q) => q[1] - p[1]), 'c')}</div></div>`;
}

function relatorios() {
  const tabs = [['geral', 'Visão geral'], ['dia', 'Relatório do dia e equipe'], ['diarios', 'Relatórios do dia']];
  $('v-relatorios').innerHTML = head('Relatórios', ver() ? 'Leads de ' + esc(ver()) : 'Toda a equipe', novoBtn) +
    `<div class="tabs">${tabs.map(t => `<button data-rtab="${t[0]}" class="${t[0] === relTab ? 'on' : ''}">${t[1]}</button>`).join('')}</div>` + (relTab === 'dia' ? relDiaHtml() : relTab === 'diarios' ? relDiarios() : relGeral());
}
function relDiarios() {
  const r = RELS.slice().sort((p, q) => String(q.data || '').localeCompare(String(p.data || '')) || String(q.criado || '').localeCompare(String(p.criado || '')));
  return r.map(x => `<div class="relcard"><div class="row" style="justify-content:space-between"><b>${esc(x.titulo || 'Relatório')}</b><span class="note">${x.data ? brDate(String(x.data)) : ''}${x.fonte ? ' · ' + esc(x.fonte) : ''}</span></div><pre>${esc(x.texto || '')}</pre></div>`).join('') || '<p class="note">Nenhum relatório guardado ainda. Os resumos do dia (anúncio do Meta, discador) aparecem aqui.</p>';
}

// ===== Simulador =====
function simulador() {
  if (!$('sTipo')) {
    $('v-simulador').innerHTML = head('Simulador', 'Taxas das anotações de treino. Confira sempre no sistema da Porto antes de passar ao cliente.') +
      `<div class="sim"><div class="box f1">
       <div class="f2"><label>Tipo<select id="sTipo">${Object.keys(DADOS.faixas).map(t => `<option>${t}</option>`).join('')}</select></label><label>Crédito (R$)<input id="sCarta" inputmode="numeric" value="300000"></label></div>
       <label>Faixa<select id="sFaixa"></select></label>
       <div class="f2"><label>Taxa de adm. (%)<input id="sTa" inputmode="decimal"></label><label>Fundo de reserva (%)<input id="sFr" inputmode="decimal"></label><label>Prazo (meses)<input id="sPrazo" inputmode="numeric"></label><label>Prestamista (% por parcela)<input id="sPrest" inputmode="decimal" value="0,038"></label></div>
       <label>Plano<select id="sPlano"><option value="0">Tradicional (parcela cheia)</option><option value="50">Reduzida 50% (Black 50%)</option><option value="25">Reduzida 25%</option></select></label>
       <div class="f2"><label>Lance embutido (%)<input id="sEmb" inputmode="decimal" value="30"></label><label>Lance fixo (%)<input id="sFixo" inputmode="decimal" value="40"></label></div>
      </div><div class="box"><div class="res" id="sRes"></div><div class="calc" id="sCalc"></div></div></div>`;
    $('sTipo').addEventListener('change', () => { faixaOpts(); pickFaixa(); simCalc() });
    $('sCarta').addEventListener('input', () => { pickFaixa(true); simCalc() });
    $('sFaixa').addEventListener('change', () => { applyFaixa(); simCalc() });
    ['sTa', 'sFr', 'sPrazo', 'sPrest', 'sPlano', 'sEmb', 'sFixo'].forEach(i => $(i).addEventListener('input', simCalc));
    faixaOpts(); pickFaixa(); simCalc();
  }
}
const num = v => Number(String(v).replace(/\./g, '').replace(',', '.')) || 0;
const numP = v => Number(String(v).replace(',', '.')) || 0;
function faixaOpts() { const f = DADOS.faixas[$('sTipo').value]; $('sFaixa').innerHTML = f.map((r, i) => `<option value="${i}">${kv(r.de)} a ${kv(r.ate)} · taxa ${String(r.ta).replace('.', ',')}% · ${r.prazo} meses</option>`).join('') }
function pickFaixa(keep) { const c = num($('sCarta').value), f = DADOS.faixas[$('sTipo').value]; const i = f.findIndex(r => c >= r.de && c <= r.ate); if (i >= 0 && String(i) !== $('sFaixa').value) { $('sFaixa').value = i; applyFaixa() } else if (!keep) applyFaixa() }
function applyFaixa() { const r = DADOS.faixas[$('sTipo').value][$('sFaixa').value || 0]; $('sTa').value = String(r.ta).replace('.', ','); $('sFr').value = String(r.fr).replace('.', ','); $('sPrazo').value = r.prazo }
function simCalc() {
  const c = num($('sCarta').value), ta = numP($('sTa').value), fr = numP($('sFr').value), n = num($('sPrazo').value) || 1, pr = numP($('sPrest').value), red = Number($('sPlano').value), emb = numP($('sEmb').value), fx = numP($('sFixo').value), tipo = $('sTipo').value;
  const total = c * (1 + (ta + fr) / 100), prest = total * pr / 100, cheia = total / n + prest, parc = total * (1 - red / 100) / n + prest;
  const ent = tipo === 'Imóvel' && red === 0 ? c * DADOS.entradaImovel / 100 : 0;
  const f = DADOS.faixas[tipo], fora = !f.some(r => c >= r.de && c <= r.ate);
  $('sRes').innerHTML = `<div class="big"><span>Parcela ${red ? 'reduzida até a contemplação' : 'mensal'}</span><b>${brl2(parc)}</b></div>${ent ? `<div><span>1ª parcela (com entrada de ${DADOS.entradaImovel}%)</span><b>${brl2(parc + ent)}</b></div>` : ''}${red ? `<div><span>Parcela cheia, sem redução</span><b>${brl2(cheia)}</b></div>` : ''}<div><span>Lance embutido de ${String(emb).replace('.', ',')}%</span><b>${brl2(c * emb / 100)}</b><span class="note">sobram ${brl2(c * (1 - emb / 100))} na mão</span></div><div><span>Lance fixo de ${String(fx).replace('.', ',')}%</span><b>${brl2(c * fx / 100)}</b></div><div><span>Total do plano (carta + taxas)</span><b>${brl2(total)}</b></div>`;
  $('sCalc').innerHTML = `<b>Conta:</b> ${brl2(c)} × (1 + ${String(ta).replace('.', ',')}% + ${String(fr).replace('.', ',')}%) = ${brl2(total)}<br>${red ? `${brl2(total)} × ${100 - red}% ÷ ${n}` : `${brl2(total)} ÷ ${n}`} = ${brl2(parc - prest)}<br>Prestamista: ${brl2(total)} × ${String(pr).replace('.', ',')}% = ${brl2(prest)}<br>Parcela = ${brl2(parc - prest)} + ${brl2(prest)} = <b>${brl2(parc)}</b>${red ? '<br>A parcela reduzida vale até a contemplação. Depois a diferença é compensada nas parcelas seguintes.' : ''}${fora ? '<br><b style="color:var(--cor)">Esse crédito está fora das faixas anotadas para ' + esc(tipo) + '. Confira a taxa e o prazo.</b>' : ''}`;
}

function tabelas() {
  const ks = Object.keys(DADOS.promo); const sel = $('tPlano')?.value || ks[0]; const q = num($('tVal')?.value || '');
  const t = DADOS.promo[sel];
  $('v-tabelas').innerHTML = head('Tabelas Porto Week', 'Imóvel, pessoa física, entrada diluída no prazo do grupo. Valores das tabelas oficiais, válidas até 31/12/2026.') +
    `<div class="bar"><select id="tPlano">${ks.map(k => `<option ${k === sel ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select><input id="tVal" inputmode="numeric" placeholder="Achar um crédito, ex.: 300000" value="${q || ''}"></div><p class="note">${esc(t.nota)}</p>
    <div class="tbl scroll"><table><thead><tr><th>Crédito</th><th>Parcela sem oferta</th><th>Parcela com a oferta</th><th>Economia por mês</th></tr></thead><tbody>${t.linhas.map(r => `<tr style="${q && r[0] === q ? 'background:var(--tagbg);font-weight:700' : ''}"><td>${brl(r[0])}</td><td><s>${brl(r[1])}</s></td><td><b>${brl(r[2])}</b></td><td>${brl(r[1] - r[2])}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">Créditos que não aparecem aqui não estavam nas tabelas que eu li. Confira no álbum oficial da Porto.</p>`;
  $('tPlano').addEventListener('change', tabelas); $('tVal').addEventListener('change', tabelas);
}

function mensagens() {
  $('v-mensagens').innerHTML = head('Mensagens prontas', 'Use {nome}, {consultor}, {saudacao} (Bom dia!), {cumprimento} (Bom dia), {bem} (para o seu imóvel, para o seu carro ou pra sua conquista) e {conquista} (o seu imóvel, o seu carro ou a casa ou o carro): o sistema troca pelos dados do lead. Elas aparecem na ficha de cada lead com o botão do WhatsApp.', '<button class="p" data-novomod>Nova mensagem</button>') +
    modelos().map(m => `<div class="msg"><div class="row" style="justify-content:space-between"><b>${esc(m.titulo)}</b><span class="note">${esc({ trafego: 'primeiro contato do tráfego pago', sem_contato: 'quando não atende', reativacao: 'reativação de lead antigo', segundo: '2º contato', terceiro: '3º contato', atendeu: 'depois que atendeu', sempre: 'sempre' }[m.quando] || '')}</span></div><pre>${esc(m.texto)}</pre><div class="row"><button data-editmod="${esc(m.id)}">Editar</button><button data-copymod="${esc(m.id)}">Copiar</button></div></div>`).join('') +
    `<p class="note">As mensagens do anúncio com as 10 opções e a de empréstimo abaixo de 25 mil estão no C2S. Cole o texto delas aqui em Nova mensagem para usar no sistema.</p>`;
}

function materiais() {
  const G = window.GUIA || [], O = window.GUIA_OBJ || [];
  const ph = t => String(t || '').replace(/\{nome\}/g, '[nome]').replace(/\{consultor\}/g, 'Bruno Albino').replace(/\{saudacao\}/g, sauda()).replace(/\{cumprimento\}/g, sauda().replace('!', '')).replace(/\{bem\}/g, 'para o seu imóvel').replace(/\{conquista\}/g, 'a casa ou o carro');
  const sig = JSON.stringify(modelos().map(m => [m.id, m.texto]));
  if ($('gIdx') && materiais.sig === sig) return; materiais.sig = sig;
  const q0 = $('gQ')?.value || '';
  const C = window.__gcopy = []; const cp = t => { C.push(t); return C.length - 1 };
  const msgB = (titulo, texto, nota, crm) => `<div class="gm"><div class="gmh"><b>${esc(titulo || 'Mensagem')}</b>${crm ? '<span class="tag">Do CRM</span>' : ''}<button class="gcp" data-gcopy="${cp(texto)}">Copiar</button></div><pre>${esc(texto)}</pre>${nota ? `<p class="note">${esc(nota)}</p>` : ''}</div>`;
  const li = x => Array.isArray(x) ? `<li><b>${esc(x[0])}</b>, ${esc(x[1])}</li>` : `<li>${esc(x)}</li>`;
  const tab = t => `<div class="tbl scroll gt"><table class="stack"><thead><tr>${t.h.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.r.map(r => `<tr>${r.map((c, i) => `<td>${i === 0 && t.h[0] === '' ? `<b>${esc(c)}</b>` : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const pct = v => String(v).replace('.', ',') + '%';
  const faixas = () => tab({ h: ['Segmento', 'Crédito', 'Taxa adm', 'Fundo', 'Prazo', 'Entrada'], r: Object.entries(DADOS.faixas).flatMap(([s, fs]) => fs.map(f => [s, kv(f.de) + ' a ' + kv(f.ate), pct(f.ta), pct(f.fr), f.prazo + ' meses', s === 'Imóvel' ? pct(DADOS.entradaImovel) : 'não tem'])) });
  const objs = () => { const cats = [...new Set(O.map(o => o[0]))]; return cats.map(c => `<div class="gcat"><h4>${esc(c)}</h4>${O.filter(o => o[0] === c).map(o => `<details class="go"><summary>“${esc(o[1])}”</summary>${msgB('Resposta', o[2], o[3] ? 'Dica. ' + o[3] : '')}</details>`).join('')}</div>`).join('') };
  const item = b => b.p ? `<p>${esc(b.p)}</p>` : b.passos ? `<ol class="gp">${b.passos.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : b.lista ? `<ul class="gl">${b.lista.map(li).join('')}</ul>`
    : b.msg ? msgB(b.titulo, b.msg, b.nota) : b.modelo ? (M[b.modelo] ? msgB(b.titulo || M[b.modelo].titulo, ph(M[b.modelo].texto), b.nota || 'Texto atual da tela Mensagens prontas. Na ficha do lead, o CRM preenche os dados.', true) : '')
    : b.tabela ? tab(b.tabela) : b.faixas ? faixas() : b.objecoes ? objs() : b.conf ? `<div class="gc"><span class="tag c">A confirmar</span> ${esc(b.conf)}</div>` : b.alerta ? `<div class="ga">${esc(b.alerta)}</div>`
    : b.link ? `<p><a class="glk" href="${esc(b.link[1])}">${esc(b.link[0])}</a></p>` : '';
  $('v-materiais').innerHTML = head('Guia de vendas', 'O atendimento na ordem, do primeiro contato ao fechamento. Abra um tópico, copie a mensagem e siga.') +
    `<div class="gtop"><input id="gQ" type="search" placeholder="Buscar no guia, ex.: lance, golpe, CPF, 25 mil, entrada" value="${esc(q0)}" aria-label="Buscar no guia"><div class="row"><button data-gall="1">Abrir tudo</button><button data-gall="0">Fechar tudo</button></div></div>
    <nav class="gidx" id="gIdx" aria-label="Partes do guia">${G.map(p => `<button data-gjump="g-${esc(p.id)}"><i>${p.n}</i><span><b>${esc(p.titulo)}</b><small>${esc(p.resumo)}</small></span></button>`).join('')}</nav>
    <p class="note" id="gNada" hidden>Nada encontrado. Tente outra palavra.</p>
    ${G.map(p => `<section class="gs" id="g-${esc(p.id)}"><div class="gsh"><i>${p.n}</i><div><h3>${esc(p.titulo)}</h3><p class="note">${esc(p.resumo)}</p></div></div>
      ${p.blocos.map(b => `<details class="gb"><summary>${esc(b.t)}</summary><div class="gbd">${b.body.map(item).join('')}</div></details>`).join('')}</section>`).join('')}
    <section class="gs"><div class="gsh"><i>+</i><div><h3>Materiais de apoio</h3><p class="note">Os documentos completos, para estudar com calma.</p></div></div>
    <div class="mat">${DADOS.materiais.map(m => `<a href="${esc(m.u)}" target="_blank" rel="noopener"><b>${esc(m.t)}</b><span class="note">${esc(m.d)}</span></a>`).join('')}</div></section>
    <p class="note" style="margin-top:18px">Montado com o Manual do Bruno, o Roteiro de ligação, o Painel de objeções e as anotações de 03/12 a 21/12. O que está marcado como a confirmar ainda precisa de resposta da gestão.</p>`;
  if (!materiais.on) {
    materiais.on = true; const v = $('v-materiais');
    v.addEventListener('click', async e => {
      const b = e.target.closest('[data-gcopy],[data-gjump],[data-gall]'); if (!b) return;
      if (b.dataset.gjump) { const s = $(b.dataset.gjump); s?.querySelector('details')?.setAttribute('open', ''); s?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return }
      if (b.dataset.gall) { v.querySelectorAll('details.gb').forEach(d => d.open = b.dataset.gall === '1'); return }
      const t = (window.__gcopy || [])[b.dataset.gcopy] || '';
      try { await navigator.clipboard.writeText(t) } catch (_) { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); try { document.execCommand('copy') } catch (_) { } a.remove() }
      b.textContent = 'Copiado'; b.classList.add('ok'); setTimeout(() => { b.textContent = 'Copiar'; b.classList.remove('ok') }, 1500);
    });
    v.addEventListener('input', e => { if (e.target.id === 'gQ') gFiltra() });
  }
  if (q0) gFiltra();
}
function gFiltra() {
  const v = $('v-materiais'), nz = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const q = nz($('gQ').value.trim()); let any = false;
  v.querySelectorAll('section.gs').forEach(s => {
    if (!s.id) { s.hidden = !!q; return }
    let n = 0;
    s.querySelectorAll('details.gb').forEach(d => {
      const ok = !q || nz(d.textContent).includes(q); d.hidden = !ok; if (ok) n++;
      d.querySelectorAll('details.go').forEach(o => { const k = !q || nz(o.textContent).includes(q) || nz(d.querySelector('summary').textContent).includes(q); o.hidden = !k; if (q && k) o.open = true });
      if (q) d.open = ok;
    });
    s.hidden = !n; if (n) any = true;
  });
  $('gIdx').hidden = !!q; $('gNada').hidden = any || !q;
}

function admin() {
  if ($('aEq') && !admin.force) return; admin.force = false;
  const ta = (id, arr) => `<textarea id="${id}" rows="${Math.max(3, arr.length + 1)}">${esc(arr.join('\n'))}</textarea>`;
  $('v-admin').innerHTML = head('Administração', 'Equipe, bolsão, meta e listas do sistema.') +
    `<div class="cards"><div class="box f1"><h3>Equipe</h3><p class="note">Um por linha: nome curto: nome na apresentação.</p><textarea id="aEq" rows="5">${esc(cfg.equipe.map(e => e.n + ': ' + (e.full || e.n)).join('\n'))}</textarea>
     <p class="note">Contas ligadas: ${cfg.equipe.map(e => esc(e.n) + (e.uid ? ' ✓' : ' (ainda não entrou)')).join(' · ')}</p>
     <p class="note">Para alguém da equipe usar, compartilhe esta página com a pessoa como quem pode editar. No primeiro acesso ela diz quem é.</p></div>
    <div class="box f1"><h3>Regras</h3><div class="f2"><label>Bolsão: minutos sem contato<input id="aBol" inputmode="numeric" value="${cfg.bolsaoMin}"></label><label>Meta de ligações por lead<input id="aMeta" inputmode="numeric" value="${cfg.meta}"></label></div>
     <label>Motivos de arquivamento${ta('aMot', cfg.motivos)}</label></div>
    <div class="box f1"><h3>Listas</h3><label>Origem do tráfego pago<input id="aPro" value="${esc(cfg.origemPropria || 'Nosso anúncio')}"></label><label>Origens${ta('aOri', cfg.origens)}</label><label>Interesses${ta('aInt', cfg.interesses)}</label><label>Etiquetas${ta('aEti', cfg.etiquetas)}</label></div></div>
    <p><button class="p" data-saveadm>Salvar administração</button> <span id="aOk" class="note"></span></p>`;
}

// ===== Ficha do lead =====
const wantDe = x => { const n = nLig(x), sentK = evs(x).filter(e => e.tipo === 'whats').map(e => e.v); return x.origem === ownO() && !sentK.length && !x.wa_enviado && contatoDe(x) !== 'conversando' ? ['trafego', 'sem_contato'] : n === 0 ? (x.origem === 'Assina Aí' && !evs(x).some(e => e.tipo === 'atendeu') && !sentK.length ? ['reativacao', 'sem_contato'] : ['sem_contato']) : !evs(x).some(e => e.tipo === 'atendeu') ? (sentK.includes('m3') ? ['terceiro', 'segundo'] : ['segundo', 'terceiro', 'sem_contato']) : ['atendeu'] };
// A mensagem que a ficha marca como "Sugerida agora" (a primeira da lista).
const sugMsg = x => { const want = wantDe(x), ms = modelos(); const i = ms.map((mm, j) => want.includes(mm.quando) ? j : -1).filter(j => j >= 0).sort((a, b) => want.indexOf(ms[a].quando) - want.indexOf(ms[b].quando) || a - b)[0]; const mm = ms[i ?? 0]; return mm ? { id: mm.id, titulo: mm.titulo, texto: textoMsg(mm, x) } : null };
let arqAberto = null;
function etapaBar(x) {
  const cur = ETAPAS.indexOf(x.etapa), arq = x.etapa === 'Arquivado';
  return `<ol class="steps${arq ? ' arq' : ''}">${ETAPAS.map((e, i) => `<li class="${!arq && i < cur ? 'done' : !arq && i === cur ? 'on' : ''}"><button data-etapa="${esc(e)}" title="${esc(e)}"><i>${!arq && i < cur ? '✓' : i + 1}</i><span>${esc(e)}</span></button></li>`).join('')}</ol>`;
}
function drawer() {
  const x = L[openId]; if (!x) { closeDr(); return }
  const n = nLig(x), m = cfg.meta || 6;
  const f = (k, lab, ph = '') => `<label>${lab}<input data-f="${k}" value="${esc(x[k] ?? '')}" placeholder="${esc(ph)}"></label>`;
  const s = (k, lab, opts) => `<label>${lab}<select data-f="${k}">${opts.map(o => `<option ${o === (x[k] || '') ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  const want = wantDe(x);
  // Mensagens sempre na ordem (1, 2, 3...). As sugeridas para este momento ficam marcadas e abertas.
  const ms = modelos();
  const sugIdx = ms.map((mm, i) => want.includes(mm.quando) ? i : -1).filter(i => i >= 0);
  const topo = sugIdx.slice().sort((a, b) => want.indexOf(ms[a].quando) - want.indexOf(ms[b].quando) || a - b)[0] ?? 0;
  const outrasIdx = ms.map((_, i) => i).filter(i => !sugIdx.includes(i));
  window.__msgs = ms.map(mm => textoMsg(mm, x)); const mb = msgBloq(x);
  // Favoritas (estrela): ficam sempre no começo, em todas as fichas. Salvas na configuração, no nome de quem favoritou.
  const favIds = msgFavDe(), favIdx = ms.map((mm, i) => favIds.includes(mm.id) ? i : -1).filter(i => i >= 0);
  const msgBox = (i, sug) => { const fv = favIdx.includes(i); return `<div class="msg" style="${sug || fv ? 'border-color:var(--hl)' : ''}"><div class="mtop"><div><b>${esc(ms[i].titulo)}</b>${fv ? ' <span class="tag">Favorita</span>' : ''}${sug ? ' <span class="tag">Sugerida agora</span>' : ''}</div><button class="star mstar ${fv ? 'on' : ''}" data-msgfav="${esc(ms[i].id)}" aria-pressed="${fv}" aria-label="${fv ? 'Tirar dos favoritos' : 'Favoritar mensagem'}" title="${fv ? 'Tirar dos favoritos' : 'Favoritar: fica sempre em cima'}">★</button></div><pre>${esc(window.__msgs[i])}</pre><div class="row">${x.wa ? `<a class="wa" href="https://wa.me/${esc(x.wa)}?text=${encodeURIComponent(window.__msgs[i])}" target="_blank" rel="noopener" data-wazap="${esc(ms[i].id)}">Abrir no WhatsApp</a>` : ''}<button data-copy="${i}">Copiar</button></div></div>` };
  const fs = window.__filaSnap || [], pos = fs.indexOf(x.id), prx = pos >= 0 ? fs.slice(pos + 1).find(k => L[k] && ativo(L[k])) : null;
  const prox = pos >= 0 ? `<button class="gr" data-prox="${esc(prx || '')}" ${prx ? '' : 'disabled'}>${prx ? `Próximo da fila (${pos + 1} de ${fs.length})` : 'Fim da fila'}</button>` : '';
  $('dr').innerHTML = `<div class="dh"><button class="star ${x.favorito ? 'on' : ''}" data-fav="${esc(x.id)}" aria-label="Favorito">★</button><button class="x" data-closedr>Fechar</button><h2>${esc(x.nome || 'Sem nome')}</h2><div>${esc(x.telefone)} · ${brl(x.valor)} · ${esc(x.origem || '')} · ${esc(x.responsavel || 'sem consultor')}</div></div>
  <div class="db">
   <div class="sec"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Contato · ${n}/${m} ligações</h3>${prox}</div>
    <div class="qa" style="margin-top:10px">${x.wa ? `<a class="p" href="tel:+${esc(x.wa)}" data-ligar>Ligar</a>${mb ? `<a class="wa" href="https://wa.me/${esc(x.wa)}?text=${encodeURIComponent(mb)}" target="_blank" rel="noopener" data-wasend="${esc(x.id)}" data-k="bloq">WhatsApp</a>` : `<a class="wa" href="https://wa.me/${esc(x.wa)}?text=${encodeURIComponent(window.__msgs[topo] || '')}" target="_blank" rel="noopener" data-wazap="${esc(ms[topo]?.id || '')}">WhatsApp</a>`}` : ''}<button class="l" data-act="at">Atendeu</button></div>
    <p class="note" style="margin:8px 0 0">Ligar e WhatsApp já registram o contato. Quem estava em Nunca chamei passa para Chamei, sem contato.</p>
    <div class="row" style="margin-top:8px"><button data-act="lig">Registrar ligação feita por fora</button><button data-act="undo" ${n ? '' : 'disabled'}>Desfazer ligação</button></div>
    <label class="row" style="margin-top:10px"><input type="checkbox" id="cWa" style="width:auto" ${x.wa_enviado ? 'checked' : ''}> Mensagem de WhatsApp enviada</label></div>
   <div class="sec"><h3>Etapa</h3>${etapaBar(x)}
    ${x.etapa === 'Arquivado' ? `<div class="arqbox"><div><b>Arquivado</b>${x.motivo ? ' · ' + esc(x.motivo) : ' · sem motivo'}<div class="note">Para trocar o motivo, escolha outro abaixo. Para voltar ao funil, toque numa etapa acima.</div></div></div><div class="chips row" style="margin-top:8px">${cfg.motivos.map(m => `<button data-arqmot="${esc(m)}" class="${x.motivo === m ? 'on' : ''}">${esc(m)}</button>`).join('')}</div>` : `<div style="margin-top:14px"><b style="font-size:14px">Retornar em</b><div class="chips row" style="margin-top:6px">${[[1, 'Amanhã'], [2, '2 dias'], [7, '1 semana']].map(([d, l]) => `<button data-ret="${d}" class="${x.retorno === emDias(d) ? 'on' : ''}">${l}</button>`).join('')}<input type="date" data-f="retorno" value="${esc(x.retorno || '')}" style="width:auto">${x.retorno ? '<button data-ret="0">Sem retorno</button>' : ''}</div></div>
    ${arqAberto === x.id ? `<div class="arqbox"><div><b>Arquivar por qual motivo?</b><div class="note">Toque no motivo e o lead já sai da fila.</div></div><button data-arqcancel>Cancelar</button></div><div class="chips row" style="margin-top:8px">${cfg.motivos.map(m => `<button data-arqmot="${esc(m)}">${esc(m)}</button>`).join('')}</div>` : `<div class="row" style="margin-top:12px"><button class="btnarq" data-arqopen>Arquivar lead</button></div>`}`}
    <div class="f2" style="margin-top:10px">${s('responsavel', 'Consultor', ['', ...cfg.equipe.map(e => e.n)])}${s('origem', 'Origem', ['', ...cfg.origens])}</div>
    <div class="chips row" style="margin-top:10px">${cfg.etiquetas.map(t => `<button data-eti="${esc(t)}" class="${(x.etiquetas || []).includes(t) ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>${(() => { const gr = contatoGrupo(x); return `<div class="chips row" style="margin-top:10px"><span class="note">Contato:</span>${MARCAS.map(([k, g, lab]) => `<button data-contato="${k}" class="${gr === g ? 'on' : ''}">${lab}</button>`).join('')}${['disc', 'bloq'].includes(gr) ? `<span class="tag c">${(CT_GRUPOS.find(c => c[0] === gr) || ['', ''])[1]}</span>` : ''}</div>` })()}</div>
   <div class="sec"><h3>${favIdx.length ? 'Mensagens' : sugIdx.length > 1 || mb ? 'Mensagens sugeridas' : 'Mensagem sugerida'}</h3>${favIdx.map(i => msgBox(i, sugIdx.includes(i))).join('')}${mb ? `<div class="msg" style="border-color:var(--hl)"><b>Linha bloqueada no discador · primeira mensagem</b> <span class="tag">Sugerida agora</span><pre>${esc(mb)}</pre><div class="row">${x.wa ? `<a class="wa" href="https://wa.me/${esc(x.wa)}?text=${encodeURIComponent(mb)}" target="_blank" rel="noopener" data-wasend="${esc(x.id)}" data-k="bloq">Abrir no WhatsApp</a>` : ''}</div></div>` : ''}${(() => { if (!ms.length) return '<p class="note">Nenhuma mensagem pronta.</p>'; const abertas = [...favIdx, ...(sugIdx.length ? sugIdx : [0]).filter(i => !favIdx.includes(i))], resto = ms.map((_, i) => i).filter(i => !abertas.includes(i)); return abertas.filter(i => !favIdx.includes(i)).map(i => msgBox(i, sugIdx.includes(i))).join('') + (resto.length ? `<details style="margin-top:6px"><summary>Ver as outras mensagens (${resto.length})</summary><p class="note" style="margin:4px 0 0">Toque na estrela para deixar uma mensagem sempre em cima.</p><div style="margin-top:8px">${resto.map(i => msgBox(i, false)).join('')}</div></details>` : '') })()}</div>
   <div class="sec"><h3>Dados do lead</h3><div class="f2">${f('nome', 'Nome')}${f('telefone', 'Telefone')}${s('interesse', 'Interesse', ['', ...cfg.interesses])}${f('valor', 'Valor do crédito', '200000')}${f('entrada', 'Entrada / parcela')}${f('horario', 'Melhor horário')}${f('conhece', 'Conhece consórcio?')}<label>Chegou em<input type="datetime-local" data-f="chegou" value="${esc((x.chegou || '').slice(0, 16))}"></label></div></div>
   <div class="sec"><h3>Ficha do cliente</h3><p class="note">Nunca coloque CPF aqui.</p><div class="f2">${f('cidade', 'Cidade')}${f('email', 'E-mail')}${f('profissao', 'Profissão')}${f('renda', 'Renda')}${f('parcela_ok', 'Parcela que cabe', 'R$ 200 a 300')}${f('familia', 'Família')}</div>
    <div class="f1" style="margin-top:10px"><label>Objetivo<textarea data-f="objetivo" rows="2">${esc(x.objetivo || '')}</textarea></label><label>Observações<textarea data-f="obs" rows="3">${esc(x.obs || '')}</textarea></label></div>
    <p><a href="#simulador" data-simlead="${esc(x.id)}">Simular para este cliente</a></p></div>
   <div class="sec"><h3>Histórico</h3><div class="row"><input id="nota" placeholder="Anotar o que aconteceu"><button class="l" data-act="nota">Anotar</button></div>
    <div style="margin-top:8px">${evs(x).slice().reverse().map(e => `<div class="ev"><time>${fmtT(e.t)}</time><div>${esc(lbl(e))}${e.por ? ` <span class="note">· ${esc(e.por)}</span>` : ''}</div></div>`).join('') || '<p class="note">Sem registros ainda.</p>'}</div></div>
  </div>`;
}
function lbl(e) { return { ligacao: e.bloq ? 'Discador: linha bloqueada (não tocou)' : e.repetida ? 'Ligação repetida (não conta)' : 'Ligação' + (e.via === 'discador' ? ' pelo discador' : '') + (e.resultado && e.resultado !== 'Atendeu' ? ': ' + e.resultado.toLowerCase() : ''), atendeu: 'Atendeu a ligação', whats: 'WhatsApp enviado', criado: 'Lead cadastrado' + (e.v ? ' · ' + e.v : ''), contato: 'Situação do contato: ' + (e.v || '') }[e.tipo] || (e.tipo === 'etapa' ? 'Etapa: ' + e.v : e.tipo === 'arquivo' ? 'Arquivado: ' + e.v : e.tipo === 'bolsao' ? `Pego do bolsão: ${e.de || 'sem dono'} → ${e.para}` : e.tipo === 'consultor' ? 'Consultor: ' + e.v : e.tipo === 'nota' ? e.v : (e.v || e.tipo)) }
const emDias = d => { const t = new Date(); t.setDate(t.getDate() + d); return ymd(t) };
function openDr(id) { if (view === 'dia' && (window.__fila || []).includes(id) && !(window.__filaSnap || []).includes(id)) window.__filaSnap = [...window.__fila]; if (view !== 'dia') window.__filaSnap = []; openId = id; drawer(); $('dr').scrollTop = 0; $('dr').classList.add('on'); $('ov').classList.add('on') }
function closeDr() { openId = null; $('dr').classList.remove('on'); $('ov').classList.remove('on') }
function modal(h) { $('mdb').innerHTML = h; $('md').classList.add('on') }
function closeMd() { $('md').classList.remove('on') }

function novoLead(pre = '') {
  modal(`<h2>Novo lead</h2><form id="fNovo"><div class="f2">
   <label>Nome<input id="n_nome" required></label><label>Telefone / WhatsApp<input id="n_tel" required inputmode="tel" placeholder="12 99165-1258"></label>
   <label>Origem<select id="n_orig">${cfg.origens.map(o => `<option ${o === pre ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label><label>Interesse<select id="n_int">${cfg.interesses.map(o => `<option>${esc(o)}</option>`).join('')}</select></label>
   <label>Valor do crédito<input id="n_val" inputmode="numeric" placeholder="200000"></label><label>Entrada / parcela<input id="n_ent" placeholder="Entrada de 20%"></label>
   <label>Melhor horário<input id="n_hor" placeholder="Manhã, tarde"></label><label>Consultor<select id="n_resp">${cfg.equipe.map(e => `<option ${e.n === (ver() || me) ? 'selected' : ''}>${esc(e.n)}</option>`).join('')}</select></label></div>
   <div class="f1" style="margin-top:10px"><label>Observação<textarea id="n_obs" rows="2"></textarea></label></div>
   <p id="n_err" style="color:var(--cor);font-weight:600"></p><div class="row"><button class="p" type="submit">Cadastrar</button><button type="button" data-close>Cancelar</button></div></form>`);
  $('n_nome').focus();
  $('fNovo').addEventListener('submit', async e => {
    e.preventDefault();
    let d = $('n_tel').value.replace(/\D/g, ''); if (d.length === 10 || d.length === 11) d = '55' + d;
    if (d.length < 12) { $('n_err').textContent = 'Confira o telefone: coloque o DDD.'; return }
    if (L[d]) { $('n_err').textContent = `Esse número já está cadastrado: ${L[d].nome} (${L[d].etapa}, ${L[d].responsavel || 'sem consultor'}).`; return }
    const now = new Date();
    const lead = { nome: $('n_nome').value.trim(), telefone: $('n_tel').value.trim(), wa: d, origem: $('n_orig').value, interesse: $('n_int').value, valor: num($('n_val').value), entrada: $('n_ent').value.trim(), horario: $('n_hor').value.trim(), responsavel: $('n_resp').value, etapa: 'Novo', motivo: '', obs: $('n_obs').value.trim(), chegou: ymd(now) + 'T' + pad(now.getHours()) + ':' + pad(now.getMinutes()), wa_enviado: false, favorito: false, etiquetas: [], eventos: [{ t: now.toISOString(), tipo: 'criado', ...(me ? { por: me } : {}) }] };
    if (!db) { $('n_err').textContent = 'Sem conexão com o banco.'; return }
    try { await db.doc('leads/' + d).set(lead); L[d] = { id: d, ...lead }; closeMd(); render(); openDr(d) } catch (err) { $('n_err').textContent = 'Não salvou: ' + (err.message || err) }
  });
}
function editMod(id) {
  const m = M[id] || { id: 'm' + Date.now(), titulo: '', texto: '', quando: 'sempre', ordem: 50 };
  modal(`<h2>${M[id] ? 'Editar mensagem' : 'Nova mensagem'}</h2><div class="f1"><label>Título<input id="mt" value="${esc(m.titulo)}"></label><label>Quando usar<select id="mq">${[['sem_contato', 'Quando não atende'], ['segundo', '2º contato'], ['terceiro', '3º contato'], ['atendeu', 'Depois que atendeu'], ['trafego', 'Primeiro contato do tráfego pago'], ['reativacao', 'Reativação de lead antigo'], ['sempre', 'Sempre']].map(o => `<option value="${o[0]}" ${o[0] === m.quando ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label><label>Texto<textarea id="mx" rows="8">${esc(m.texto)}</textarea></label><p class="note">{nome}, {consultor}, {saudacao} e {cumprimento} viram o nome do cliente, o nome do consultor e Bom dia/Boa tarde/Boa noite ({saudacao} com ponto de exclamação, {cumprimento} sem).</p></div>
  <div class="row"><button class="p" id="mSave">Salvar</button>${M[id] ? '<button id="mDel">Apagar</button>' : ''}<button data-close>Cancelar</button></div>`);
  $('mSave').onclick = async () => { const d = { titulo: $('mt').value.trim() || 'Mensagem', texto: $('mx').value, quando: $('mq').value, ordem: m.ordem }; M[m.id] = { id: m.id, ...d }; closeMd(); render(); try { await db.doc('modelos/' + m.id).set(d) } catch (e) { banner('Não salvou a mensagem.') } };
  if ($('mDel')) $('mDel').onclick = async () => { $('mDel').textContent = 'Clique de novo para apagar'; $('mDel').onclick = async () => { delete M[m.id]; closeMd(); render(); try { await db.doc('modelos/' + m.id).delete() } catch (e) { } } };
}

// ===== Eventos =====
addEventListener('hashchange', route);
$('bMenu').addEventListener('click', () => $('side').classList.toggle('open'));
$('ver').addEventListener('change', render);
$('md').addEventListener('click', e => { if (e.target.id === 'md') closeMd() });
document.addEventListener('input', e => { if (['lq'].includes(e.target.id)) { const p = e.target.selectionStart; leads(); $('lq').focus(); try { $('lq').setSelectionRange(p, p) } catch (_) { } } });
document.addEventListener('change', e => {
  const t = e.target;
  if (['lo', 'lc', 'lr', 'll'].includes(t.id)) leads();
  if (t.id === 'dfDe' || t.id === 'dfAte') { diaF[t.id === 'dfDe' ? 'de' : 'ate'] = t.value; saveDiaF(); diaADia(); return }
  if (t.dataset && t.dataset.perin) { perF[t.dataset.perin] = t.value; savePer(); render(); return }
  if (t.id === 'lzLote') { lzLote = t.value; leadzao(); return }
  if (t.id === 'lzArq') { lzArq = t.checked; leadzao(); return }
  if (t.id === 'nosArq') { nosArq = t.checked; nossos(); return }
  if (t.id === 'discArq') { discArq = t.checked; discador(); return }
  if (t.id === 'aLote') { filaLote = t.value; assina(); return }
  if (t.id === 'aArq') { filaArq = t.checked; assina(); return }
  if (t.id === 'aC2S') { filaC2S = t.checked; assina(); return }
  if (t.id === 'iniPer') { iniPer = Number(t.value); relatorios() }
  if (t.id === 'relDia') { relDia = t.value; relatorios() }
  if (t.id === 'relPer') { relPer = Number(t.value); relatorios() }
});
document.addEventListener('click', async e => {
  const t = e.target, x = L[openId];
  if (t.closest('[data-discper]')) { discPer = Number(t.closest('[data-discper]').dataset.discper); discador(); return }
  if (t.closest('[data-disctipo]')) { discTipo = t.closest('[data-disctipo]').dataset.disctipo; discador(); return }
  if (t.closest('[data-discf]')) { discF = t.closest('[data-discf]').dataset.discf; discador(); return }
  if (t.closest('[data-comecar]')) { const f = window.__fila || []; if (f.length) { window.__filaSnap = [...f]; openDr(f[0]) } return }
  if (t.closest('[data-arqcard]')) { const id = t.closest('[data-arqcard]').dataset.arqcard; arqAberto = id; openDr(id); return }
  if (t.closest('[data-lpag]')) { leadPag += 100; leads(); return }
  if (t.closest('[data-diamais]')) { const gi = Number(t.closest('[data-diamais]').dataset.diamais); diaMais.has(gi) ? diaMais.delete(gi) : diaMais.add(gi); diaADia(); return }
  if (t.closest('[data-dfopen]')) { diaF.open = !diaF.open; diaADia(); return }
  if (t.closest('[data-dfclear]')) { diaF = { de: '', ate: '', orig: [], et: [], open: diaF.open }; saveDiaF(); diaADia(); return }
  if (t.closest('[data-df]')) { const b = t.closest('[data-df]'), k = b.dataset.df, v = b.dataset.v; diaF[k] = diaF[k].includes(v) ? diaF[k].filter(z => z !== v) : [...diaF[k], v]; saveDiaF(); diaADia(); return }
  if (t.closest('[data-dfper]')) { const n = Number(t.closest('[data-dfper]').dataset.dfper), dd = new Date(); if (n === 1) { dd.setDate(dd.getDate() - 1); diaF.de = diaF.ate = ymd(dd) } else { diaF.ate = hoje(); dd.setDate(dd.getDate() - Math.max(0, n - 1)); diaF.de = ymd(dd) } saveDiaF(); diaADia(); return }
  if (t.closest('[data-rtab]')) { relTab = t.closest('[data-rtab]').dataset.rtab; relatorios(); return }
  if (t.closest('[data-per]')) { const n = +t.closest('[data-per]').dataset.per, d = k => { const x = new Date(); x.setDate(x.getDate() - k); return ymd(x) }; perF = n === 0 ? { de: hoje(), ate: hoje() } : n === 1 ? { de: d(1), ate: d(1) } : { de: d(n - 1), ate: hoje() }; savePer(); render(); return }
  if (t.closest('[data-perclr]')) { perF = { de: '', ate: '' }; savePer(); render(); return }
  if (t.closest('[data-lclear]')) { ['lq', 'lc', 'lo', 'll'].forEach(i => $(i) && ($(i).value = '')); $('lr').value = ver() || ''; ctF = ''; perF = { de: '', ate: '' }; savePer(); try { localStorage.setItem('crm_ctF', '') } catch (_) { } leads(); return }
  if (t.closest('[data-ctf]')) { ctF = t.closest('[data-ctf]').dataset.ctf; try { localStorage.setItem('crm_ctF', ctF) } catch (_) { } render(); return }
  if (t.closest('[data-nosa]')) { nosA = t.closest('[data-nosa]').dataset.nosa; assina(); return }
  if (t.closest('[data-nosf]')) { nosF = t.closest('[data-nosf]').dataset.nosf; nossos(); return }
  if (t.closest('[data-import]')) return importar();
  if (t.closest('[data-addgasto]')) {
    const d = $('gD').value, v = numBR($('gV').value);
    if (!d || !(v > 0)) { $('gErr').textContent = 'Informe a data e o valor gasto.'; return }
    if (!db) { banner('Sem conexão com o banco: o gasto não foi salvo.'); return }
    cfg = { ...cfg, anuncioGastos: [...gastos(), { id: 'g' + Date.now(), d, v, ...(me ? { por: me } : {}) }] }; $('gV').value = '';
    await saveCfg(); render(); return
  }
  if (t.closest('[data-delgasto]')) {
    const b = t.closest('[data-delgasto]');
    if (!b.dataset.ok) { b.dataset.ok = '1'; b.textContent = 'Confirmar'; return }
    cfg = { ...cfg, anuncioGastos: gastos().filter(e => e.id !== b.dataset.delgasto) }; await saveCfg(); render(); return
  }
  if (t.closest('[data-lote]')) { filaLote = t.closest('[data-lote]').dataset.lote; assina(); return }
  if (t.closest('[data-arqt]')) { filaArq = !filaArq; assina(); return }
  if (t.closest('[data-c2st]')) { filaC2S = !filaC2S; assina(); return }
  if (t.closest('[data-lig]')) { const id = t.closest('[data-lig]').dataset.lig, y = L[id]; const p = { eventos: addEv(y, 'ligacao') }; if (y.etapa === 'Novo') { p.etapa = 'Tentando contato'; p.__se = { etapa: 'Novo' }; p.eventos = [...p.eventos, { t: new Date().toISOString(), tipo: 'etapa', v: 'Tentando contato', ...(me ? { por: me } : {}) }] } save(id, p); return }
  if (t.closest('[data-wasend]')) { const a = t.closest('[data-wasend]'), id = a.dataset.wasend, y = L[id]; setTimeout(() => save(id, { wa_enviado: true, eventos: addEv(y, 'whats', a.dataset.k) }), 300); return }
  if (t.closest('[data-msgfav]')) { e.stopPropagation(); toggleMsgFav(t.closest('[data-msgfav]').dataset.msgfav); return }
  if (t.closest('[data-fav]')) { e.stopPropagation(); const id = t.closest('[data-fav]').dataset.fav; save(id, { favorito: !L[id].favorito }); if (openId) drawer(); return }
  if (t.closest('[data-pegar]')) { const id = t.closest('[data-pegar]').dataset.pegar; if (!me) { askMe(); return } const y = L[id]; save(id, { responsavel: me, eventos: addEv(y, 'bolsao', null, { de: y.responsavel || '', para: me }) }); return }
  if (t.closest('.fc button[data-id], .bq button[data-id]')) { openDr(t.closest('[data-id]').dataset.id); return }
  const row = t.closest('[data-id]'); if (row && !t.closest('#dr') && !t.closest('a,button:not(.cd)')) { openDr(row.dataset.id); return }
  if (t.closest('.cd')) { openDr(t.closest('.cd').dataset.id); return }
  if (t.id === 'ov' || t.closest('[data-closedr]')) return closeDr();
  if (t.closest('[data-close]')) return closeMd();
  if (t.closest('[data-novo]')) return novoLead(t.closest('[data-novo]').dataset.novo === 'own' ? ownO() : '');
  if (t.id === 'trocaMe') { e.preventDefault(); return askMe() }
  if (t.dataset.me) { me = t.dataset.me; cfg.equipe = cfg.equipe.map(q => q.uid === uid && q.n !== me ? { ...q, uid: '' } : q.n === me ? { ...q, uid } : q); if (uid) saveCfg(); closeMd(); fillMe(); $('ver').value = me; render(); return }
  if (t.dataset.ltab) { leadTab = t.dataset.ltab; leads(); return }
  if (t.dataset.tab) { leadTab = t.dataset.tab }
  if (t.dataset.simlead) { const y = L[t.dataset.simlead]; setTimeout(() => { if ($('sCarta') && y) { if (y.valor) $('sCarta').value = y.valor; if (y.interesse === 'Carro') $('sTipo').value = 'Automóvel'; faixaOpts(); pickFaixa(); simCalc() } closeDr() }, 50) }
  if (t.dataset.copylist != null) { const txt = (window.__lista || []).map(y => [y.nome, y.telefone, brl(y.valor), y.origem, y.etapa, nLig(y) + '/' + (cfg.meta || 6), y.responsavel].join(' | ')).join('\n'); try { await navigator.clipboard.writeText(txt); t.textContent = 'Copiado' } catch (_) { t.textContent = 'Não copiou' } return }
  if (t.dataset.copyrel != null) { try { await navigator.clipboard.writeText($('relTxt').textContent); t.textContent = 'Copiado' } catch (_) { t.textContent = 'Selecione e copie' } setTimeout(() => t.textContent = 'Copiar relatório', 1500); return }
  if (t.dataset.novomod != null) return editMod(null);
  if (t.dataset.editmod) return editMod(t.dataset.editmod);
  if (t.dataset.copymod) { try { await navigator.clipboard.writeText(M[t.dataset.copymod].texto); t.textContent = 'Copiado' } catch (_) { t.textContent = 'Não copiou' } return }
  if (t.dataset.saveadm != null) {
    const lines = id => $(id).value.split('\n').map(s => s.trim()).filter(Boolean);
    const eq = lines('aEq').map(l => { const [n, ...r] = l.split(':'); const old = cfg.equipe.find(q => q.n === n.trim()); return { n: n.trim(), full: (r.join(':') || n).trim(), uid: old?.uid || '' } });
    if (!eq.length) return;
    cfg = { ...cfg, equipe: eq, bolsaoMin: num($('aBol').value) || 60, meta: num($('aMeta').value) || 6, motivos: lines('aMot'), origens: lines('aOri'), interesses: lines('aInt'), etiquetas: lines('aEti'), origemPropria: $('aPro').value.trim() || 'Nosso anúncio' };
    await saveCfg(); admin.force = true; admin(); $('aOk').textContent = 'Salvo.'; fillMe(); return
  }
  if (!x) return;
  const act = t.dataset.act;
  if (act === 'lig') { const p = { eventos: addEv(x, 'ligacao') }; if (x.etapa === 'Novo') { p.etapa = 'Tentando contato'; p.__se = { etapa: 'Novo' }; p.eventos = [...p.eventos, { t: new Date().toISOString(), tipo: 'etapa', v: 'Tentando contato', ...(me ? { por: me } : {}) }] } save(openId, p); drawer() }
  if (act === 'undo') { const a = evs(x).slice(); for (let i = a.length - 1; i >= 0; i--) if (ligOk(a[i])) { a.splice(i, 1); break } save(openId, { eventos: a }); drawer() }
  if (act === 'at') { const p = { eventos: addEv(x, 'atendeu') }; if (x.etapa === 'Novo' || x.etapa === 'Tentando contato') { p.etapa = 'Em atendimento'; p.__se = { etapa: x.etapa }; p.eventos = [...p.eventos, { t: new Date().toISOString(), tipo: 'etapa', v: 'Em atendimento', ...(me ? { por: me } : {}) }] } save(openId, p); drawer() }
  if (act === 'nota') { const v = $('nota').value.trim(); if (v) { save(openId, { eventos: addEv(x, 'nota', v) }); drawer() } }
  if (t.closest('[data-ligar]') || t.closest('[data-wazap]')) {
    const zap = t.closest('[data-wazap]'), p = { eventos: zap ? addEv(x, 'whats', zap.dataset.wazap || null) : addEv(x, 'ligacao') };
    if (zap) p.wa_enviado = true;
    if (x.etapa === 'Novo') { p.etapa = 'Tentando contato'; p.__se = { etapa: 'Novo' }; p.eventos = [...p.eventos, { t: new Date().toISOString(), tipo: 'etapa', v: 'Tentando contato', ...(me ? { por: me } : {}) }] }
    if (contatoDe(x) === 'formulario') { p.contato = 'sem_resposta'; p.__se = { ...(p.__se || {}), contato: x.contato || null }; p.eventos = [...p.eventos, { t: new Date().toISOString(), tipo: 'contato', v: 'Chamei, sem contato', ...(me ? { por: me } : {}) }] }
    const id = openId; setTimeout(() => { save(id, p); if (openId === id) drawer() }, 300); return
  }
  if (t.closest('[data-arqopen]')) { arqAberto = openId; drawer(); return }
  if (t.closest('[data-arqcancel]')) { arqAberto = null; drawer(); return }
  if (t.dataset.arqmot) { const m = t.dataset.arqmot; arqAberto = null;
    if (x.etapa === 'Arquivado') { if (m !== x.motivo) save(openId, { motivo: m, eventos: addEv(x, 'arquivo', m) }) }
    else { const ev = addEv(x, 'etapa', 'Arquivado'); save(openId, { etapa: 'Arquivado', motivo: m, eventos: [...ev, { ...ev[ev.length - 1], tipo: 'arquivo', v: m }] }) }
    drawer(); return }
  if (t.dataset.etapa) { arqAberto = null; const v = t.dataset.etapa; if (v !== x.etapa) { const p = { etapa: v, eventos: addEv(x, 'etapa', v) }; if (v !== 'Arquivado') p.motivo = ''; save(openId, p); drawer() } return }
  if (t.dataset.ret != null) { const d = Number(t.dataset.ret); save(openId, { retorno: d ? emDias(d) : '' }); drawer(); return }
  if (t.dataset.prox != null) { if (t.dataset.prox) openDr(t.dataset.prox); return }
  if (t.dataset.contato) { save(openId, { contato: t.dataset.contato, eventos: addEv(x, 'contato', (MARCAS.find(m => m[0] === t.dataset.contato) || ['', '', t.dataset.contato])[2]) }); drawer(); return }
  if (t.dataset.eti) { const cur = x.etiquetas || [], v = t.dataset.eti; save(openId, { etiquetas: cur.includes(v) ? cur.filter(q => q !== v) : [...cur, v] }); drawer() }
  if (t.dataset.copy != null) { try { await navigator.clipboard.writeText(window.__msgs[t.dataset.copy] || ''); t.textContent = 'Copiado' } catch (_) { t.textContent = 'Não copiou' } }
});
$('dr').addEventListener('change', e => {
  const k = e.target.dataset.f, x = L[openId];
  if (e.target.id === 'cWa' && x) { const p = { wa_enviado: e.target.checked }; if (e.target.checked) p.eventos = addEv(x, 'whats'); save(openId, p); return }
  if (!k || !x) return; let v = e.target.value;
  if (k === 'valor') v = num(v);
  const p = { [k]: v };
  if (k === 'etapa' && v !== x.etapa) { p.eventos = addEv(x, 'etapa', v); if (v !== 'Arquivado') p.motivo = '' }
  if (k === 'motivo' && v) p.eventos = addEv(x, 'arquivo', v);
  if (k === 'responsavel' && v !== x.responsavel) p.eventos = addEv(x, 'consultor', v || 'sem consultor');
  save(openId, p); if (['etapa', 'motivo', 'responsavel', 'origem'].includes(k)) setTimeout(drawer, 0);
});
// arrastar no funil
document.addEventListener('dragstart', e => { const c = e.target.closest?.('.cd'); if (c) e.dataTransfer.setData('text/plain', c.dataset.id) });
document.addEventListener('dragover', e => { const c = e.target.closest?.('.col'); if (c) { e.preventDefault(); c.classList.add('over') } });
document.addEventListener('dragleave', e => { const c = e.target.closest?.('.col'); if (c) c.classList.remove('over') });
document.addEventListener('drop', e => { const c = e.target.closest?.('.col'); if (!c) return; e.preventDefault(); c.classList.remove('over'); const id = e.dataTransfer.getData('text/plain'), x = L[id], st = c.dataset.col; if (x && st && x.etapa !== st) save(id, { etapa: st, motivo: '', eventos: addEv(x, 'etapa', st) }) });
addEventListener('keydown', e => { if (e.key === 'Escape') { closeDr(); closeMd() } });

// ===== Início =====
fillMe(); route();
const tm = setTimeout(() => banner(document.getElementById('login')?.hidden === false ? '' : 'Os leads estão demorando para carregar. Confira sua internet e atualize a página.'), 10000);
(async () => {
  [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
  if (!db) { clearTimeout(tm); banner('Entre com seu e-mail e senha para ver e salvar os leads.'); return }
  try { uid = user ? await user.id() : '' } catch (_) { uid = '' }
  let cfgOk = false;
  db.doc('config/geral').onSnapshot(s => {
    if (s.exists) cfg = { ...JSON.parse(JSON.stringify(CFG0)), ...s.data() };
    if (!cfgOk) { cfgOk = true; const mine = uid && cfg.equipe.find(q => q.uid === uid); me = mine ? mine.n : ''; fillMe(); if (!me && uid && !s.metadata?.fromCache) askMe() } else fillMe();
    render();
  }, () => { });
  db.collection('modelos').onSnapshot(s => { if (!s.metadata?.fromCache || s.docs.length) { const n = {}; s.docs.forEach(d => n[d.id] = { id: d.id, ...d.data() }); M = s.docs.length ? n : Object.fromEntries(MODELOS0.map(m => [m.id, m])); render() } }, () => { M = Object.fromEntries(MODELOS0.map(m => [m.id, m])) });
  db.collection('discador').onSnapshot(s => { DISC = {}; s.docs.forEach(d => DISC[d.id] = d.data()); if (view === 'discador') render() }, () => { });
  db.collection('relatorios').onSnapshot(s => { RELS = s.docs.map(d => ({ id: d.id, ...d.data() })); if (view === 'relatorios') render() }, () => { });
  db.collection('leads').onSnapshot(s => { clearTimeout(tm); banner(''); const n = {}; s.docs.forEach(d => n[d.id] = { id: d.id, etapa: 'Novo', ...d.data() }); L = n; loaded = true; render() }, err => { clearTimeout(tm); banner('Erro ao carregar: ' + (err.message || err)) });
})();
M = Object.fromEntries(MODELOS0.map(m => [m.id, m]));
}
