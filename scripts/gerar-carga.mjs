// Gera o SQL que copia os dados do CRM antigo (no Claude) para o Supabase.
// Uso: node scripts/gerar-carga.mjs <pasta-da-exportacao> <saida.sql>
// A pasta precisa ter leads.jsonl, modelos.jsonl e config.jsonl (um documento por linha: {id, data}).
// ATENÇÃO: o SQL gerado tem nomes e telefones dos leads. Não coloque no GitHub.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const [pasta, saida] = process.argv.slice(2);
if (!pasta || !saida) { console.error('Uso: node scripts/gerar-carga.mjs <pasta> <saida.sql>'); process.exit(1); }

const lerJsonl = arq => readFileSync(join(pasta, arq), 'utf8').split('\n').filter(l => l.trim())
  .map(l => JSON.parse(l.slice(l.indexOf('{'))))
  .map(o => ({ id: String(o.id), data: o.data || {} }));

// Aspas seguras para Postgres: dollar-quoting com uma etiqueta que não aparece no texto.
function literal(txt) {
  let tag = 'j', n = 0;
  while (txt.includes(`$${tag}$`)) tag = 'j' + (++n);
  return `$${tag}$${txt}$${tag}$`;
}

const colecoes = { leads: lerJsonl('leads.jsonl'), modelos: lerJsonl('modelos.jsonl'), config: lerJsonl('config.jsonl') };

// O "uid" da equipe era a conta do Claude; no site novo cada pessoa se liga de novo ao entrar.
for (const d of colecoes.config) {
  if (d.id === 'geral' && Array.isArray(d.data.equipe)) d.data.equipe = d.data.equipe.map(e => ({ ...e, uid: '' }));
}

// Guia de vendas (privado/guia.js): vai para o banco como conteudo/guia, fora dos arquivos públicos do site.
const guiaArq = join(dirname(fileURLToPath(import.meta.url)), '..', 'privado', 'guia.js');
try {
  const ctx = { window: {} }; vm.runInNewContext(readFileSync(guiaArq, 'utf8'), ctx);
  colecoes.conteudo = [{ id: 'guia', data: JSON.parse(JSON.stringify({ GUIA: ctx.window.GUIA || [], GUIA_OBJ: ctx.window.GUIA_OBJ || [] })) }];
} catch (e) { console.warn('Guia de vendas não incluído: ' + e.message); }

let sql = '-- Carga do CRM Youseg. Gerado em ' + new Date().toISOString() + '\nbegin;\n';
for (const [col, docs] of Object.entries(colecoes)) {
  for (let i = 0; i < docs.length; i += 100) {
    const linhas = docs.slice(i, i + 100).map(d => `(${literal(col)}, ${literal(d.id)}, ${literal(JSON.stringify(d.data))}::jsonb)`);
    sql += `insert into public.docs (collection, id, data) values\n${linhas.join(',\n')}\non conflict (collection, id) do update set data = excluded.data;\n`;
  }
}
sql += 'commit;\n';
sql += `-- Conferência: deve mostrar ${Object.entries(colecoes).map(([c, d]) => c + ' ' + d.length).join(', ')}\n`;
sql += 'select collection, count(*) from public.docs group by collection order by collection;\n';
writeFileSync(saida, sql);
console.log(`OK: ${colecoes.leads.length} leads, ${colecoes.modelos.length} modelos, ${colecoes.config.length} config -> ${saida}`);
