# CRM Youseg

Sistema de vendas da equipe de consórcio Porto: dia a dia, leads, funil, Assina Aí, tráfego pago, bolsão, simulador, tabelas, mensagens prontas, guia de vendas e relatórios.

É um site estático (HTML + JavaScript) e os dados ficam no **Supabase**, protegidos por login.

## O que fica onde

| Parte | Onde | Público? |
| --- | --- | --- |
| Telas do sistema (`index.html`, `js/`, `img/`) | GitHub e a hospedagem | Sim, qualquer um pode baixar estes arquivos |
| Leads, mensagens prontas, configurações | Supabase, tabela `docs` | Não: só e-mails da tabela `membros`, com login |
| Guia de vendas (aba Materiais) | Supabase, documento `conteudo/guia` | Não: carregado só depois do login |
| Tabelas de taxas e Porto Week (`js/dados.js`) | Arquivo do site | Sim |

Por isso **nenhum dado de lead** entra neste repositório. A pasta `privado/` e os arquivos de carga (`carga*.sql`) estão no `.gitignore`.

## Como o site conversa com o banco

O `js/app.js` veio do CRM que rodava no Claude e continua igual. O `js/backend.js` oferece a ele o mesmo jeito de usar o banco (`doc().set/update/delete/onSnapshot`, `collection().onSnapshot`), só que gravando no Supabase, com atualização ao vivo entre consultores. Ele também mostra a tela de login e o botão **Sair**.

## Montar do zero

1. **Supabase › New project** (região *South America (São Paulo)*).
2. **SQL Editor › New query**: cole `supabase/schema.sql` e clique em **Run**.
3. **Authentication › Sign In / Providers**: desligue *Allow new users to sign up*.
4. **Authentication › Users › Add user**: crie o usuário de cada consultor (e-mail e senha).
5. **SQL Editor**: libere esses e-mails no CRM (troque pelos e-mails de verdade):
   ```sql
   insert into public.membros (email, nome) values
     ('email-do-bruno@exemplo.com', 'Bruno'),
     ('email-do-rafael@exemplo.com', 'Rafael');
   ```
6. **Carga dos dados**: rode no SQL Editor o arquivo `carga.sql` (gerado por `node scripts/gerar-carga.mjs <pasta-da-exportação> carga.sql`, fora do GitHub). No fim ele mostra quantos leads entraram.
7. **Project Settings › API**: copie *Project URL* e a chave *anon / publishable* para `js/config.js`. A chave *anon* foi feita para ficar no site; nunca use a *service_role*.
8. **Authentication › URL Configuration**: em *Site URL*, coloque o endereço final do site (ex.: `https://crm.seudominio.com.br`), para o "Esqueci a senha" funcionar.

## Publicar

Qualquer hospedagem de site estático serve. Duas opções:

- **GitHub Pages**: *Settings › Pages › Deploy from a branch › main / (root)*. No plano grátis do GitHub o repositório precisa ser público (o código fica visível, os dados não). Para o domínio próprio, crie o arquivo `CNAME` com o endereço (ex.: `crm.seudominio.com.br`) e, na **Hostinger › Domínios › DNS**, um registro `CNAME` com nome `crm` apontando para `SEU-USUARIO.github.io`.
- **Hospedagem da Hostinger**: envie o conteúdo desta pasta para `public_html` do subdomínio (Gerenciador de Arquivos ou *Git* no hPanel). Assim o repositório pode continuar privado.

Depois de publicar, ative o **HTTPS** (no GitHub Pages: *Enforce HTTPS*; na Hostinger: SSL do subdomínio).

## Testar no computador

Abra um servidor local na pasta (ex.: `npx serve .` ou `python -m http.server 8080`) e acesse `http://localhost:8080`. Coloque `http://localhost:8080` também em *Authentication › URL Configuration › Redirect URLs* se quiser testar o "Esqueci a senha".
