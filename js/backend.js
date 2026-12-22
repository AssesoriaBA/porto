// Liga o CRM ao Supabase.
// O app.js foi escrito para o banco do Claude (claude.use('db') e claude.use('user')).
// Este arquivo oferece o mesmo jeito de usar, mas guardando tudo no Supabase,
// e mostra a tela de login antes de abrir o sistema.
(function () {
  const C = window.CRM_CONFIG || {};
  const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  window.crmSupabase = sb;

  // ===== Tela de login =====
  const css = `
  #login{position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;background:var(--bg,#f3f6fa);padding:16px}
  #login[hidden]{display:none}
  #login form{background:var(--card,#fff);color:var(--ink,#0f1c2d);border:1px solid var(--line,#d9e2ec);border-radius:16px;padding:28px;width:100%;max-width:360px;display:flex;flex-direction:column;gap:12px;box-shadow:0 10px 30px rgba(0,0,0,.08)}
  #login img{width:150px;margin:0 auto 4px;display:block}
  #login h2{margin:0;font-size:22px;text-align:center}
  #login label{font-size:13px;color:var(--mut,#5a6878);display:flex;flex-direction:column;gap:4px}
  #login input{font:inherit;padding:10px 12px;border-radius:9px;border:1px solid var(--line,#d9e2ec);background:transparent;color:inherit}
  #login button{font:inherit;font-weight:600;padding:11px;border-radius:9px;border:0;background:var(--pb,#0a5bd3);color:#fff;cursor:pointer}
  #login button.l{background:transparent;color:var(--mut,#5a6878);font-weight:500;padding:4px}
  #login .msg{font-size:14px;min-height:1em;color:var(--mut,#5a6878);text-align:center;margin:0}
  #login .msg.err{color:#c0392b}
  #sair{color:#cbdcf0;font-size:13px;display:inline-block;margin-top:8px;padding:0!important}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const box = document.createElement('div');
  box.id = 'login'; box.hidden = true;
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(box));
  if (document.body) document.body.appendChild(box);

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function tela(modo, msg, err) {
    box.hidden = false;
    const logo = '<img src="img/porto-logo.png" alt="Porto">';
    const m = `<p class="msg${err ? ' err' : ''}" id="lgMsg">${esc(msg || '')}</p>`;
    if (modo === 'entrar') box.innerHTML = `<form id="lgF">${logo}<h2>CRM Youseg</h2>
      <label>E-mail<input type="email" id="lgE" autocomplete="username" required></label>
      <label>Senha<input type="password" id="lgS" autocomplete="current-password" required></label>
      <button type="submit">Entrar</button>${m}<button type="button" class="l" id="lgEsq">Esqueci a senha</button></form>`;
    if (modo === 'esqueci') box.innerHTML = `<form id="lgF">${logo}<h2>Nova senha</h2>
      <p class="msg">Digite seu e-mail. Vamos mandar um link para você criar uma senha nova.</p>
      <label>E-mail<input type="email" id="lgE" autocomplete="username" required></label>
      <button type="submit">Mandar link</button>${m}<button type="button" class="l" id="lgVolta">Voltar</button></form>`;
    if (modo === 'nova') box.innerHTML = `<form id="lgF">${logo}<h2>Criar senha nova</h2>
      <label>Senha nova (mínimo 8 letras ou números)<input type="password" id="lgS" autocomplete="new-password" minlength="8" required></label>
      <button type="submit">Salvar senha</button>${m}</form>`;
    if (modo === 'semacesso') box.innerHTML = `<form id="lgF">${logo}<h2>Sem acesso</h2>
      <p class="msg err">${esc(msg)}</p><button type="button" id="lgSair">Sair</button></form>`;
    box.dataset.modo = modo;
    const f = box.querySelector('input'); if (f) f.focus();
  }

  box.addEventListener('click', async e => {
    if (e.target.id === 'lgEsq') tela('esqueci');
    if (e.target.id === 'lgVolta') tela('entrar');
    if (e.target.id === 'lgSair') { await sb.auth.signOut(); tela('entrar') }
  });
  box.addEventListener('submit', async e => {
    e.preventDefault();
    const modo = box.dataset.modo, msg = box.querySelector('#lgMsg'), bt = box.querySelector('button[type=submit]');
    const diz = (t, err) => { msg.textContent = t; msg.className = 'msg' + (err ? ' err' : '') };
    bt.disabled = true;
    try {
      if (modo === 'entrar') {
        diz('Entrando…');
        const { error } = await sb.auth.signInWithPassword({ email: box.querySelector('#lgE').value.trim(), password: box.querySelector('#lgS').value });
        if (error) diz(error.message === 'Invalid login credentials' ? 'E-mail ou senha não conferem.' : error.message, true);
      }
      if (modo === 'esqueci') {
        const { error } = await sb.auth.resetPasswordForEmail(box.querySelector('#lgE').value.trim(), { redirectTo: location.origin + location.pathname });
        diz(error ? error.message : 'Se o e-mail tiver acesso, o link chega em alguns minutos.', !!error);
      }
      if (modo === 'nova') {
        const { error } = await sb.auth.updateUser({ password: box.querySelector('#lgS').value });
        if (error) diz(error.message, true); else { recuperando = false; history.replaceState(null, '', location.pathname); liberar() }
      }
    } finally { bt.disabled = false }
  });

  // ===== Acesso liberado =====
  // Link de convite ou de "esqueci a senha": primeiro a pessoa cria a senha.
  const tipoLink = new URLSearchParams(location.hash.slice(1)).get('type');
  let pronto, sessao = null, recuperando = tipoLink === 'invite' || tipoLink === 'recovery';
  const liberado = new Promise(r => pronto = r);
  async function liberar() {
    const { data } = await sb.auth.getSession();
    sessao = data.session;
    if (!sessao) return tela('entrar');
    const { data: m, error } = await sb.from('membros').select('email').limit(1);
    if (error || !m || !m.length) return tela('semacesso', `O e-mail ${sessao.user.email} ainda não foi liberado no CRM. Peça ao administrador para incluir você.`);
    // O guia de vendas fica no banco, para só quem tem login ler.
    const { data: g } = await sb.from('docs').select('data').eq('collection', 'conteudo').eq('id', 'guia').maybeSingle();
    if (g && g.data) { window.GUIA = g.data.GUIA || []; window.GUIA_OBJ = g.data.GUIA_OBJ || [] }
    box.hidden = true;
    botaoSair();
    pronto();
  }
  function botaoSair() {
    const me = document.querySelector('#side .me');
    if (!me || document.getElementById('sair')) return;
    const a = document.createElement('a'); a.href = '#'; a.id = 'sair'; a.textContent = 'Sair';
    a.addEventListener('click', async e => { e.preventDefault(); await sb.auth.signOut(); location.reload() });
    me.appendChild(a);
  }
  sb.auth.onAuthStateChange((ev, s) => {
    if (ev === 'PASSWORD_RECOVERY') { recuperando = true; tela('nova'); return }
    if (ev === 'SIGNED_IN') { if (recuperando) tela('nova'); else liberar() }
    if (ev === 'SIGNED_OUT') { sessao = null; tela('entrar') }
  });
  const inicio = async () => { if (!recuperando) return liberar(); const { data } = await sb.auth.getSession(); if (data.session) tela('nova') };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inicio); else inicio();

  // ===== Banco no formato que o app.js espera =====
  const cache = {};          // cache[colecao] = Map(id -> data)
  const ouvintes = {};       // ouvintes[colecao] = Set(fn)
  const carregado = {};      // carregado[colecao] = Promise
  const avisa = {};

  const snapDoc = (id, data) => ({ id, exists: data !== undefined, data: () => data, metadata: { fromCache: false } });
  function emite(col) {
    clearTimeout(avisa[col]);
    avisa[col] = setTimeout(() => (ouvintes[col] || new Set()).forEach(fn => fn()), 60);
  }
  async function carrega(col) {
    const m = new Map(); const passo = 1000;
    for (let de = 0; ; de += passo) {
      const { data, error } = await sb.from('docs').select('id,data').eq('collection', col).order('id').range(de, de + passo - 1);
      if (error) throw error;
      data.forEach(r => m.set(r.id, r.data));
      if (data.length < passo) break;
    }
    cache[col] = m; emite(col);
  }
  const garante = col => carregado[col] || (carregado[col] = carrega(col).catch(e => { delete carregado[col]; throw e }));
  async function recarregaUm(col, id) {
    const { data, error } = await sb.from('docs').select('id,data').eq('collection', col).eq('id', id).maybeSingle();
    if (error || !cache[col]) return;
    if (data) cache[col].set(id, data.data); else cache[col].delete(id);
    emite(col);
  }
  const resync = () => Object.keys(carregado).forEach(col => { delete carregado[col]; garante(col).catch(() => { }) });

  let canal = null, caiu = false;
  function aoVivo() {
    if (canal) return;
    canal = sb.channel('crm-docs')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, p => {
        const r = p.eventType === 'DELETE' ? p.old : p.new;
        const col = r && r.collection; if (!col || !cache[col]) return;
        if (p.eventType === 'DELETE') cache[col].delete(r.id);
        else if (r.data !== undefined) cache[col].set(r.id, r.data);
        else return void recarregaUm(col, r.id);
        emite(col);
      })
      .subscribe(s => {
        if (s === 'SUBSCRIBED') { if (caiu) resync(); caiu = false }
        if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') caiu = true;
      });
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && sessao) resync() });

  const parte = path => { const i = path.indexOf('/'); return [path.slice(0, i), path.slice(i + 1)] };
  const db = {
    doc(path) {
      const [col, id] = parte(path);
      return {
        async set(obj) {
          const { error } = await sb.from('docs').upsert({ collection: col, id, data: obj });
          if (error) throw error; await recarregaUm(col, id);
        },
        async update(patch) {
          const { error } = await sb.rpc('doc_merge', { p_collection: col, p_id: id, p_patch: patch });
          if (error) throw error; await recarregaUm(col, id);
        },
        async delete() {
          const { error } = await sb.from('docs').delete().eq('collection', col).eq('id', id);
          if (error) throw error; await recarregaUm(col, id);
        },
        onSnapshot(cb, onErr) {
          const fn = () => cb(snapDoc(id, cache[col] && cache[col].get(id)));
          (ouvintes[col] = ouvintes[col] || new Set()).add(fn);
          aoVivo(); garante(col).catch(e => onErr && onErr(e));
          return () => ouvintes[col].delete(fn);
        }
      };
    },
    collection(col) {
      return {
        onSnapshot(cb, onErr) {
          const fn = () => cb({ docs: [...(cache[col] || new Map())].map(([id, d]) => snapDoc(id, d)), metadata: { fromCache: false } });
          (ouvintes[col] = ouvintes[col] || new Set()).add(fn);
          aoVivo(); garante(col).catch(e => onErr && onErr(e));
          return () => ouvintes[col].delete(fn);
        }
      };
    }
  };
  const user = { async id() { return sessao ? sessao.user.id : '' }, async email() { return sessao ? sessao.user.email : '' } };

  window.claude = {
    async use(nome) {
      await liberado;
      if (nome === 'db') return db;
      if (nome === 'user') return user;
      return null;
    }
  };
})();
