/* ====================== Site: páginas, menu e configurações ======================
   Área «Site» do sistema. Cria páginas a partir de modelos, guarda título, descrição
   e situação de cada uma (publicada ou rascunho) e monta o menu do site.

   Onde fica cada coisa:
   - conteudo/site.json ............ menu e lista de páginas
   - conteudo/paginas/<end>.json ... conteúdo de cada página (salvo pelo editor)
   - <endereço>/index.html ......... cópia de pagina/index.html com título e descrição

   No ar, cada mudança vira um único registro no GitHub (token de publicação).
   Na cópia de teste (localhost), tudo fica neste navegador e nada sai dele.      */
(function () {
  'use strict';
  var DESTINO = { owner: 'wfagestaopublica-netizen', repo: 'WFA', branch: 'main' };
  var DOMINIO = 'https://wfagestaopublica.com.br';
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  var TOKEN_KEY = 'wfaGithubToken';
  var RASCUNHO = 'wfaSiteRascunho';
  var SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  // pastas e endereços que já existem no site (ou podem vir a existir)
  var RESERVADOS = ['assets', 'conteudo', 'dados', 'noticias', 'pagina', 'paginas', 'sistema', 'scripts', 'node-modules', 'node_modules',
    'output', 'tmp', 'index', '404', 'readme', 'cname', 'api', 'admin', 'wp-admin', 'login', 'img', 'css', 'js', 'wfagestaopublica-com-br', 'next-env-d-ts'];
  var SECOES_HOME = { inicio: 'Topo da página', empresa: 'A empresa', servicos: 'Soluções', noticias: 'Notícias', municipios: 'Atuação', metodo: 'Método', contato: 'Contato' };

  var site = null;          // { menu, paginas } como está agora
  var menuEdit = null;      // menu na tela, ainda sem salvar
  var menuMudou = false;
  var aba = 'paginas';
  var ocupado = false;
  var $ = function (id) { return document.getElementById(id); };

  /* ---------------- utilidades ---------------- */
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clonar(o) { return JSON.parse(JSON.stringify(o)); }
  function toast(texto) {
    var el = $('appToast');
    if (!el) return;
    el.textContent = texto;
    el.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { el.classList.remove('show'); }, 4500);
  }
  function confirmar(texto, titulo, ok) { return window.wfaConfirmar ? window.wfaConfirmar(texto, titulo, ok) : Promise.resolve(window.confirm(texto)); }
  function normalizar(s) { return window.wfaSiteNormalizar ? window.wfaSiteNormalizar(s) : { menu: null, paginas: [] }; }
  function paraSlug(texto) {
    return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
  }
  function quando(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return '';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '');
  }
  function enderecoEdicao(slug) { return '/pagina/?p=' + slug + '&editar'; }
  // no ar, a página tem endereço próprio; na cópia de teste, só o genérico existe
  function enderecoVer(slug) { return LOCAL ? '/pagina/?p=' + slug + '#homepage' : '/' + slug + '/#homepage'; }
  function enderecoPublico(slug) { return DOMINIO.replace(/^https?:\/\//, '') + '/' + slug + '/'; }
  function token() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }

  /* ---------------- GitHub ---------------- */
  function mensagemErro(status) {
    if (status === 401) return 'O token de publicação está inválido ou venceu. Gere um novo em Site > Configurações.';
    if (status === 403) return 'O token de publicação não tem permissão para salvar no site.';
    if (status === 404) return 'Não foi possível alcançar o site. Confira o token de publicação.';
    if (status === 409 || status === 422) return 'O site foi alterado ao mesmo tempo por outra sessão. Tente de novo.';
    return 'O servidor não aceitou a gravação agora. Tente de novo em instantes.';
  }
  function api(caminho, metodo, corpo) {
    return fetch('https://api.github.com/repos/' + DESTINO.owner + '/' + DESTINO.repo + caminho, {
      method: metodo || 'GET', cache: 'no-store',
      headers: { 'Authorization': 'Bearer ' + token(), 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
      body: corpo ? JSON.stringify(corpo) : undefined
    }).then(function (res) {
      if (res.status === 404 && (!metodo || metodo === 'GET')) return null;
      if (!res.ok) { var erro = new Error(mensagemErro(res.status)); erro.status = res.status; throw erro; }
      return res.status === 204 ? null : res.json();
    });
  }
  function caminhoApi(caminho) { return caminho.split('/').map(encodeURIComponent).join('/'); }
  function lerArquivo(caminho) {
    return api('/contents/' + caminhoApi(caminho) + '?ref=' + DESTINO.branch).then(function (j) {
      if (!j || typeof j.content !== 'string') return null;
      var bin = atob(j.content.replace(/\s/g, ''));
      return new TextDecoder().decode(Uint8Array.from(bin, function (c) { return c.charCodeAt(0); }));
    });
  }
  // várias mudanças de arquivo num registro só (null = apagar o arquivo)
  function commitar(arquivos, mensagem, tentativa) {
    var ref, base;
    return api('/git/ref/heads/' + DESTINO.branch).then(function (r) {
      ref = r;
      return api('/git/commits/' + ref.object.sha);
    }).then(function (c) {
      base = c;
      return Promise.all(arquivos.map(function (a) {
        if (a.conteudo !== null) return { path: a.caminho, mode: '100644', type: 'blob', content: a.conteudo };
        return api('/contents/' + caminhoApi(a.caminho) + '?ref=' + DESTINO.branch).then(function (existe) {
          return existe ? { path: a.caminho, mode: '100644', type: 'blob', sha: null } : null;
        });
      }));
    }).then(function (entradas) {
      entradas = entradas.filter(Boolean);
      if (!entradas.length) return null;
      return api('/git/trees', 'POST', { base_tree: base.tree.sha, tree: entradas })
        .then(function (arvore) { return api('/git/commits', 'POST', { message: mensagem, tree: arvore.sha, parents: [ref.object.sha] }); })
        .then(function (novo) { return api('/git/refs/heads/' + DESTINO.branch, 'PATCH', { sha: novo.sha }); });
    }).catch(function (erro) {
      // o robô de notícias pode ter gravado no meio: refaz uma vez a partir do novo estado
      if (!tentativa && (erro.status === 409 || erro.status === 422)) return commitar(arquivos, mensagem, 1);
      throw erro;
    });
  }
  function lerSiteNoGitHub() {
    return lerArquivo('conteudo/site.json').then(function (txt) {
      if (!txt) return { menu: null, paginas: [] };
      try { return normalizar(JSON.parse(txt)); } catch (e) { return { menu: null, paginas: [] }; }
    });
  }
  function jsonDoSite(s) {
    var limpo = normalizar(s);
    return JSON.stringify({ v: 1, atualizadoEm: new Date().toISOString(), menu: limpo.menu, paginas: limpo.paginas }, null, 2) + '\n';
  }
  // cópia do modelo pagina/index.html com o título, a descrição e o endereço da página
  function htmlDaPagina(info) {
    return fetch('/pagina/index.html?v=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('Não foi possível ler o modelo das páginas.');
      return r.text();
    }).then(function (html) {
      var titulo = esc(info.titulo + ' | WFA Gestão Pública');
      var descricao = esc(info.descricao || 'WFA Gestão Pública — assessoria contábil, orçamentária e fiscal em Minas Gerais.');
      var url = DOMINIO + '/' + info.slug + '/';
      var saida = html
        .replace(/\s*<!-- modelo das páginas[\s\S]*?-->/, '')
        .replace(/<title>[^<]*<\/title>/, '<title>' + titulo + '</title>')
        .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + descricao + '">')
        .replace(/<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="' + esc(info.titulo) + '">')
        .replace(/<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="' + descricao + '">')
        .replace('<meta property="og:type" content="website">', '<link rel="canonical" href="' + url + '">\n  <meta property="og:url" content="' + url + '">\n  <meta property="og:type" content="website">')
        .replace('data-pagina=""', 'data-pagina="' + info.slug + '"');
      if (saida.indexOf('data-pagina="' + info.slug + '"') === -1) throw new Error('O modelo das páginas está diferente do esperado.');
      return saida;
    });
  }

  /* ---------------- gravação (no ar ou no navegador) ---------------- */
  // muda o site.json (e, no ar, os arquivos extras) e redesenha a tela
  function alterarSite(mudar, extras, mensagem) {
    if (ocupado) return Promise.reject(new Error('Aguarde: ainda salvando a mudança anterior.'));
    if (!LOCAL && !token()) {
      trocarAba('config');
      return Promise.reject(new Error('Salve o token de publicação para mudar o site.'));
    }
    ocupado = true;
    marcarOcupado(true);
    var base;
    var passo = LOCAL ? Promise.resolve(clonar(site)) : lerSiteNoGitHub();
    return passo.then(function (atual) {
      base = atual;
      var extra = mudar(base);
      if (LOCAL) {
        localStorage.setItem(RASCUNHO, JSON.stringify(normalizar(base)));
        return extra && extra.local ? extra.local() : null;
      }
      return Promise.resolve(typeof extras === 'function' ? extras(base) : (extras || [])).then(function (arquivos) {
        return commitar([{ caminho: 'conteudo/site.json', conteudo: jsonDoSite(base) }].concat(arquivos), mensagem);
      });
    }).then(function () {
      site = normalizar(base);
      desenharPaginas();
      if (!menuMudou) { menuEdit = menuInicial(); desenharMenu(); }
    }).finally(function () {
      ocupado = false;
      marcarOcupado(false);
    });
  }
  function marcarOcupado(sim) {
    var v = $('siteView');
    if (v) v.classList.toggle('site-ocupado', sim);
  }
  function falhou(erro) { toast(erro && erro.message ? erro.message : 'Não foi possível salvar agora.'); }
  function avisoPublicado(texto) { toast(LOCAL ? texto + ' (cópia de teste: ficou só neste navegador)' : texto + ' Os visitantes veem a mudança em cerca de 1 minuto.'); }

  /* ---------------- Páginas ---------------- */
  function desenharPaginas() {
    var caixa = $('sitePaginas');
    if (!caixa || !site) return;
    var linha = function (o) {
      return '<article class="site-pagina' + (o.fixa ? ' fixa' : '') + '"' + (o.slug ? ' data-slug="' + esc(o.slug) + '"' : '') + '>' +
        '<div class="site-pagina-nome"><h3>' + esc(o.titulo) + '</h3><p>' + esc(o.endereco) + (o.nota ? ' · ' + esc(o.nota) : '') + '</p></div>' +
        '<span class="site-selo ' + o.selo[0] + '">' + esc(o.selo[1]) + '</span>' +
        '<div class="site-pagina-acoes">' + o.acoes + '</div></article>';
    };
    var html = linha({
      fixa: true, titulo: 'Página inicial', endereco: DOMINIO.replace(/^https?:\/\//, '') + '/', nota: 'cabeçalho, rodapé, cores e fontes valem para o site todo',
      selo: document.body.dataset.construcao === 'off' ? ['ok', 'No ar'] : ['aviso', 'Em construção'],
      acoes: '<button type="button" class="principal" data-site-acao="editar-home">Editar</button><a href="/#homepage" target="_blank" rel="noopener">Ver</a>'
    }) + linha({
      fixa: true, titulo: 'Atualize-se', endereco: DOMINIO.replace(/^https?:\/\//, '') + '/noticias/', nota: 'notícias automáticas',
      selo: ['neutro', 'Automática'], acoes: '<a href="/noticias/" target="_blank" rel="noopener">Ver</a>'
    });
    var noMenu = function (slug) { return (site.menu || []).some(function (m) { return m.link === '/' + slug + '/'; }); };
    site.paginas.forEach(function (p) {
      html += linha({
        slug: p.slug, titulo: p.titulo, endereco: enderecoPublico(p.slug),
        nota: [p.criadaEm ? 'criada em ' + quando(p.criadaEm) : '', noMenu(p.slug) ? 'no menu' : ''].filter(Boolean).join(' · '),
        selo: p.publicada ? ['ok', 'Publicada'] : ['rascunho', 'Rascunho'],
        acoes: '<button type="button" class="principal" data-site-acao="editar">Editar</button>' +
          '<a href="' + esc(enderecoVer(p.slug)) + '" target="_blank" rel="noopener">Ver</a>' +
          '<button type="button" data-site-acao="configurar">Configurar</button>' +
          '<button type="button" data-site-acao="duplicar" title="Criar uma cópia desta página">Duplicar</button>' +
          '<button type="button" class="perigo" data-site-acao="excluir" title="Excluir esta página">Excluir</button>'
      });
    });
    if (!site.paginas.length) html += '<div class="site-vazio"><p><b>Nenhuma página criada ainda.</b> Crie páginas de serviço, institucionais, de campanha ou de contato. Cada uma usa o cabeçalho e o rodapé do site.</p><button type="button" class="principal" data-site-acao="nova">+ Criar a primeira página</button></div>';
    caixa.innerHTML = html;
  }
  function paginaDe(botao) {
    var art = botao.closest('[data-slug]');
    return art ? site.paginas.find(function (p) { return p.slug === art.getAttribute('data-slug'); }) : null;
  }
  function slugLivre(base) {
    var s = base, n = 2;
    while (site.paginas.some(function (p) { return p.slug === s; }) || RESERVADOS.indexOf(s) !== -1) { s = base + '-' + n; n += 1; }
    return s;
  }

  /* ---------- janela: nova página ---------- */
  function abrirJanela(html, classe) {
    fecharJanela();
    var fundo = document.createElement('div');
    fundo.className = 'site-janela-fundo';
    fundo.id = 'siteJanela';
    fundo.innerHTML = '<div class="site-janela ' + (classe || '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    ($('wfaApp') || document.body).appendChild(fundo);
    fundo.addEventListener('mousedown', function (e) { if (e.target === fundo) fecharJanela(); });
    return fundo;
  }
  function fecharJanela() { var j = $('siteJanela'); if (j) j.remove(); }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('siteJanela')) fecharJanela(); });

  function abrirNovaPagina() {
    var modelos = window.wfaModelosPagina || [{ id: 'branco', nome: 'Em branco', resumo: 'Só o cabeçalho e o rodapé do site.', secoes: [] }];
    var j = abrirJanela(
      '<header><div><h3>Nova página</h3><p>Escolha um ponto de partida. Depois tudo se edita livremente, como na página inicial.</p></div><button type="button" class="site-fechar" data-site-acao="fechar" aria-label="Fechar">×</button></header>' +
      '<div class="site-modelos">' + modelos.map(function (m, i) {
        return '<button type="button" class="site-modelo' + (i === 0 ? ' escolhido' : '') + '" data-modelo="' + esc(m.id) + '">' +
          '<span class="site-modelo-mini" data-mini-pagina="' + esc(m.id) + '"></span>' +
          '<b>' + esc(m.nome) + '</b><small>' + esc(m.resumo) + '</small>' +
          (m.secoes.length ? '<span class="site-modelo-secoes" title="' + esc(m.secoes.join(' → ')) + '">' + m.secoes.map(esc).join(' · ') + '</span>' : '') +
          (m.secoes.length ? '<em>' + m.secoes.length + ' seções</em>' : '<em>vazia</em>') + '</button>';
      }).join('') + '</div>' +
      '<form class="site-form" id="siteNovaForm" novalidate>' +
      '<label>Nome da página<input name="titulo" maxlength="90" required placeholder="Ex.: Contabilidade pública" autocomplete="off"></label>' +
      '<label>Endereço<span class="site-endereco"><i>' + esc(DOMINIO.replace(/^https?:\/\//, '')) + '/</i><input name="slug" maxlength="60" required placeholder="contabilidade-publica" autocomplete="off"><i>/</i></span><small>Só letras minúsculas, números e hífen. Não muda depois de criada.</small></label>' +
      '<p class="site-erro" role="alert" hidden></p>' +
      '<footer><button type="button" data-site-acao="fechar">Cancelar</button><button type="submit" class="principal">Criar e abrir no editor</button></footer></form>', 'larga');
    // miniaturas desenhadas pelo editor da homepage
    Array.prototype.forEach.call(j.querySelectorAll('[data-mini-pagina]'), function (caixa) {
      if (!window.wfaMiniaturaPagina) return;
      var largura = caixa.clientWidth || 200;
      var mini = window.wfaMiniaturaPagina(caixa.getAttribute('data-mini-pagina'), largura);
      if (mini.childNodes.length) caixa.appendChild(mini);
      else caixa.classList.add('vazia');
    });
    var form = $('siteNovaForm');
    var slugTocado = false;
    form.titulo.addEventListener('input', function () { if (!slugTocado) form.slug.value = slugLivre(paraSlug(form.titulo.value)); });
    form.slug.addEventListener('input', function () { slugTocado = true; });
    form.slug.addEventListener('blur', function () { form.slug.value = paraSlug(form.slug.value); });
    j.querySelector('.site-modelos').addEventListener('click', function (e) {
      var b = e.target.closest('.site-modelo');
      if (!b) return;
      Array.prototype.forEach.call(j.querySelectorAll('.site-modelo'), function (x) { x.classList.toggle('escolhido', x === b); });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var titulo = form.titulo.value.trim();
      var slug = paraSlug(form.slug.value || titulo);
      var modelo = (j.querySelector('.site-modelo.escolhido') || {}).dataset;
      var erro = form.querySelector('.site-erro');
      var falha = function (t) { erro.textContent = t; erro.hidden = false; };
      if (titulo.length < 2) return falha('Dê um nome à página.');
      if (!SLUG.test(slug)) return falha('Escolha um endereço com letras e números.');
      if (RESERVADOS.indexOf(slug) !== -1) return falha('Esse endereço já é usado pelo site. Escolha outro.');
      if (site.paginas.some(function (p) { return p.slug === slug; })) return falha('Já existe uma página com esse endereço.');
      erro.hidden = true;
      var info = { slug: slug, titulo: titulo, descricao: '', publicada: false, modelo: modelo ? modelo.modelo : 'branco', criadaEm: new Date().toISOString() };
      form.querySelector('[type="submit"]').disabled = true;
      alterarSite(function (base) {
        if (base.paginas.some(function (p) { return p.slug === slug; })) throw new Error('Já existe uma página com esse endereço.');
        base.paginas.push(info);
      }, function () { return htmlDaPagina(info).then(function (html) { return [{ caminho: slug + '/index.html', conteudo: html }]; }); }, 'Cria a página ' + slug)
        .then(function () {
          fecharJanela();
          toast('Página criada. Abrindo no editor…');
          setTimeout(function () { window.location.href = enderecoEdicao(slug) + '&modelo=' + encodeURIComponent(info.modelo); }, 500);
        })
        .catch(function (er) { form.querySelector('[type="submit"]').disabled = false; falha(er.message || 'Não foi possível criar a página.'); });
    });
    setTimeout(function () { try { form.titulo.focus({ preventScroll: true }); } catch (e) { form.titulo.focus(); } }, 30);
  }

  /* ---------- janela: configurar página ---------- */
  function abrirConfigurar(p) {
    var noMenu = (site.menu || []).some(function (m) { return m.link === '/' + p.slug + '/'; });
    var j = abrirJanela(
      '<header><div><h3>Configurar página</h3><p>' + esc(enderecoPublico(p.slug)) + '</p></div><button type="button" class="site-fechar" data-site-acao="fechar" aria-label="Fechar">×</button></header>' +
      '<form class="site-form" id="siteConfigForm" novalidate>' +
      '<div class="site-situacao" role="radiogroup" aria-label="Situação">' +
        '<label><input type="radio" name="publicada" value="nao"' + (p.publicada ? '' : ' checked') + '><span><b>Rascunho</b><small>Só você vê, pelo sistema.</small></span></label>' +
        '<label><input type="radio" name="publicada" value="sim"' + (p.publicada ? ' checked' : '') + '><span><b>Publicada</b><small>Visível para os visitantes' + (document.body.dataset.construcao === 'off' ? '' : ' quando o site sair da construção') + '.</small></span></label>' +
      '</div>' +
      '<label>Nome da página<input name="titulo" maxlength="90" required value="' + esc(p.titulo) + '"><small>Aparece na aba do navegador e no Google.</small></label>' +
      '<label>Descrição<textarea name="descricao" maxlength="200" rows="3" placeholder="Uma ou duas frases sobre a página">' + esc(p.descricao) + '</textarea><small>Aparece no Google e quando alguém compartilha o link no WhatsApp. <span class="site-conta"></span></small></label>' +
      '<label class="site-chave"><input type="checkbox" name="menu"' + (noMenu ? ' checked' : '') + '><span>Mostrar no menu do site</span></label>' +
      '<p class="site-erro" role="alert" hidden></p>' +
      '<footer><button type="button" data-site-acao="fechar">Cancelar</button><button type="submit" class="principal">Salvar</button></footer></form>');
    var form = $('siteConfigForm');
    var conta = j.querySelector('.site-conta');
    var contar = function () { conta.textContent = form.descricao.value.length + ' de 200'; };
    form.descricao.addEventListener('input', contar);
    contar();
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var titulo = form.titulo.value.trim();
      var erro = form.querySelector('.site-erro');
      if (titulo.length < 2) { erro.textContent = 'Dê um nome à página.'; erro.hidden = false; return; }
      var novo = { titulo: titulo, descricao: form.descricao.value.trim(), publicada: form.publicada.value === 'sim' };
      var querMenu = form.menu.checked;
      var mudouHtml = novo.titulo !== p.titulo || novo.descricao !== p.descricao;
      form.querySelector('[type="submit"]').disabled = true;
      var alvo = null;
      alterarSite(function (base) {
        alvo = base.paginas.find(function (x) { return x.slug === p.slug; });
        if (!alvo) throw new Error('Esta página não existe mais. Recarregue o sistema.');
        Object.assign(alvo, novo);
        var link = '/' + p.slug + '/';
        var tem = (base.menu || []).some(function (m) { return m.link === link; });
        if (querMenu && !tem) base.menu = (base.menu || menuDoHtml()).concat([{ texto: novo.titulo.slice(0, 40), link: link, novaAba: false }]);
        if (!querMenu && tem) base.menu = base.menu.filter(function (m) { return m.link !== link; });
      }, function () {
        return mudouHtml ? htmlDaPagina(alvo).then(function (html) { return [{ caminho: p.slug + '/index.html', conteudo: html }]; }) : [];
      }, 'Atualiza a página ' + p.slug).then(function () {
        fecharJanela();
        avisoPublicado('Página salva.');
      }).catch(function (er) { form.querySelector('[type="submit"]').disabled = false; erro.textContent = er.message; erro.hidden = false; });
    });
  }

  function duplicar(p) {
    var slug = slugLivre(p.slug + '-copia');
    var info = { slug: slug, titulo: (p.titulo + ' (cópia)').slice(0, 90), descricao: p.descricao, publicada: false, modelo: p.modelo, criadaEm: new Date().toISOString() };
    alterarSite(function (base) {
      base.paginas.push(info);
      return { local: function () {
        // na cópia de teste o conteúdo está no rascunho do editor
        var r = localStorage.getItem('wfaPaginaRascunho:' + p.slug);
        if (r) localStorage.setItem('wfaPaginaRascunho:' + slug, r);
      } };
    }, function () {
      return Promise.all([htmlDaPagina(info), lerArquivo('conteudo/paginas/' + p.slug + '.json')]).then(function (r) {
        var arquivos = [{ caminho: slug + '/index.html', conteudo: r[0] }];
        if (r[1]) {
          try { var c = JSON.parse(r[1]); c.pagina = slug; c.atualizadoEm = new Date().toISOString(); arquivos.push({ caminho: 'conteudo/paginas/' + slug + '.json', conteudo: JSON.stringify(c, null, 2) }); }
          catch (e) { /* conteúdo ilegível: a cópia começa pelo modelo */ }
        }
        return arquivos;
      });
    }, 'Duplica a página ' + p.slug).then(function () { avisoPublicado('Cópia criada como rascunho: «' + info.titulo + '».'); }).catch(falhou);
  }

  async function excluir(p) {
    var ok = await confirmar('A página «' + p.titulo + '» sai do site e do menu. O endereço ' + enderecoPublico(p.slug) + ' deixa de existir.', 'Excluir página', 'Excluir');
    if (!ok) return;
    alterarSite(function (base) {
      base.paginas = base.paginas.filter(function (x) { return x.slug !== p.slug; });
      if (base.menu) base.menu = base.menu.filter(function (m) { return m.link !== '/' + p.slug + '/'; });
      return { local: function () { localStorage.removeItem('wfaPaginaRascunho:' + p.slug); } };
    }, [{ caminho: p.slug + '/index.html', conteudo: null }, { caminho: 'conteudo/paginas/' + p.slug + '.json', conteudo: null }], 'Exclui a página ' + p.slug)
      .then(function () { avisoPublicado('Página excluída.'); }).catch(falhou);
  }

  /* ---------------- Menu ---------------- */
  // o menu como está no HTML da homepage (com os textos publicados no editor)
  function menuDoHtml() {
    var nav = $('mainNav');
    var itens = nav ? Array.prototype.map.call(nav.querySelectorAll('a'), function (a) {
      var h = a.getAttribute('href') || '';
      if (/^#/.test(h)) h = '/' + h;
      return { texto: a.textContent.trim().slice(0, 40), link: h, novaAba: a.target === '_blank' };
    }) : [];
    return itens.filter(function (m) { return m.texto && m.link; });
  }
  function menuInicial() { return clonar(site && site.menu && site.menu.length ? site.menu : menuDoHtml()); }
  function destinos() {
    var lista = [];
    var secoes = Array.prototype.slice.call(document.querySelectorAll('body > main > section[id]')).map(function (s) { return s.id; })
      .filter(function (id) { return id && !/^nova-/.test(id); });
    Object.keys(SECOES_HOME).forEach(function (id) { if (secoes.indexOf(id) === -1 && id !== 'inicio') secoes.push(id); });
    lista.push({ grupo: 'Página inicial', itens: [{ link: '/', nome: 'Página inicial (topo)' }].concat(secoes.filter(function (id) { return id !== 'inicio'; }).map(function (id) {
      return { link: '/#' + id, nome: SECOES_HOME[id] || id };
    })) });
    lista.push({ grupo: 'Outras páginas', itens: [{ link: '/noticias/', nome: 'Atualize-se (notícias)' }].concat(site.paginas.map(function (p) {
      return { link: '/' + p.slug + '/', nome: p.titulo + (p.publicada ? '' : ' (rascunho)') };
    })) });
    return lista;
  }
  function opcoesDestino(atual) {
    var achou = false;
    var html = destinos().map(function (g) {
      return '<optgroup label="' + esc(g.grupo) + '">' + g.itens.map(function (d) {
        var sel = d.link === atual;
        if (sel) achou = true;
        return '<option value="' + esc(d.link) + '"' + (sel ? ' selected' : '') + '>' + esc(d.nome) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
    return html + '<option value="__externo"' + (achou ? '' : ' selected') + '>Outro endereço (site externo, e-mail, telefone)…</option>';
  }
  function desenharMenu() {
    var lista = $('siteMenuLista');
    if (!lista || !menuEdit) return;
    lista.innerHTML = menuEdit.map(function (m, i) {
      var externo = !destinos().some(function (g) { return g.itens.some(function (d) { return d.link === m.link; }); });
      return '<li class="site-menu-item" data-i="' + i + '" draggable="true">' +
        '<span class="site-alca" title="Arraste para mudar a ordem" aria-hidden="true">⠿</span>' +
        '<input class="site-menu-texto" value="' + esc(m.texto) + '" maxlength="40" aria-label="Texto do item ' + (i + 1) + '">' +
        '<select class="site-menu-destino" aria-label="Para onde o item ' + (i + 1) + ' leva">' + opcoesDestino(m.link) + '</select>' +
        '<input class="site-menu-url" value="' + esc(externo ? m.link : '') + '" placeholder="https://… ou mailto:…" aria-label="Endereço externo"' + (externo ? '' : ' hidden') + '>' +
        '<label class="site-menu-aba" title="Abrir em outra aba do navegador"><input type="checkbox"' + (m.novaAba ? ' checked' : '') + '> nova aba</label>' +
        '<span class="site-menu-ordem"><button type="button" data-menu="subir" title="Subir" aria-label="Subir"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button type="button" data-menu="descer" title="Descer" aria-label="Descer"' + (i === menuEdit.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '<button type="button" data-menu="remover" class="perigo" title="Tirar do menu" aria-label="Tirar do menu">×</button></span></li>';
    }).join('');
    desenharPrevia();
    var salvar = $('siteMenuSalvar');
    if (salvar) salvar.disabled = !menuMudou;
    var estado = $('siteMenuEstado');
    if (estado) estado.textContent = menuMudou ? 'Alterações ainda não salvas' : (site.menu ? 'Menu salvo no sistema' : 'Igual ao menu original do site');
  }
  function desenharPrevia() {
    var previa = $('siteMenuPrevia');
    if (!previa) return;
    previa.innerHTML = '<span class="site-previa-marca">WFA</span><span class="site-previa-links">' +
      menuEdit.filter(function (m) { return m.texto; }).map(function (m) { return '<span>' + esc(m.texto) + '</span>'; }).join('') + '</span>';
  }
  function lerLinhaMenu(li) {
    var i = Number(li.getAttribute('data-i'));
    var destino = li.querySelector('.site-menu-destino').value;
    var url = li.querySelector('.site-menu-url');
    url.hidden = destino !== '__externo';
    menuEdit[i] = {
      texto: li.querySelector('.site-menu-texto').value.slice(0, 40),
      link: destino === '__externo' ? url.value.trim() : destino,
      novaAba: li.querySelector('.site-menu-aba input').checked
    };
    menuMudou = true;
    desenharPrevia();
    $('siteMenuSalvar').disabled = false;
    $('siteMenuEstado').textContent = 'Alterações ainda não salvas';
  }
  function moverMenu(de, para) {
    if (para < 0 || para >= menuEdit.length || de === para) return;
    var item = menuEdit.splice(de, 1)[0];
    menuEdit.splice(para, 0, item);
    menuMudou = true;
    desenharMenu();
  }
  function salvarMenu() {
    var lixo = menuEdit.filter(function (m) { return !m.texto.trim() || !m.link; });
    if (lixo.length) { toast('Cada item precisa de um texto e de um destino (um endereço externo começa com https://).'); return; }
    var limpo = normalizar({ menu: menuEdit }).menu;
    if (limpo.length !== menuEdit.length) { toast('Um dos endereços externos não é válido. Use https://, mailto: ou tel:.'); return; }
    alterarSite(function (base) { base.menu = limpo; }, [], 'Atualiza o menu do site').then(function () {
      menuMudou = false;
      menuEdit = menuInicial();
      desenharMenu();
      avisoPublicado('Menu salvo.');
      if (window.wfaSiteNormalizar) aplicarMenuAqui(limpo);
    }).catch(falhou);
  }
  async function menuOriginal() {
    if (!await confirmar('O menu volta a ser o que vem no código do site (A empresa, Soluções, Atuação, Método, Atualize-se e Contato).', 'Voltar ao menu original', 'Voltar')) return;
    alterarSite(function (base) { base.menu = null; }, [], 'Volta o menu original do site').then(function () {
      menuMudou = false;
      avisoPublicado('Menu original de volta.');
      window.location.reload();
    }).catch(falhou);
  }
  // o cabeçalho da homepage (atrás do sistema) também muda na hora
  function aplicarMenuAqui(menu) {
    var nav = $('mainNav');
    if (!nav) return;
    nav.innerHTML = menu.map(function (m) {
      var h = /^\/#/.test(m.link) ? m.link.slice(1) : m.link;
      return '<a href="' + esc(h) + '"' + (m.novaAba ? ' target="_blank" rel="noopener"' : '') + '>' + esc(m.texto) + '</a>';
    }).join('');
  }

  /* ---------------- abas e eventos ---------------- */
  function trocarAba(nova) {
    aba = nova;
    Array.prototype.forEach.call(document.querySelectorAll('[data-site-aba]'), function (b) {
      var ativa = b.getAttribute('data-site-aba') === nova;
      b.classList.toggle('active', ativa);
      b.setAttribute('aria-selected', String(ativa));
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-site-painel]'), function (p) { p.hidden = p.getAttribute('data-site-painel') !== nova; });
    var nova_ = $('siteNovaPagina');
    if (nova_) nova_.hidden = nova !== 'paginas';
  }
  function ligar() {
    var view = $('siteView');
    if (!view || view.hasAttribute('data-ligado')) return;
    view.setAttribute('data-ligado', '');
    var aviso = $('siteAvisoTeste');
    if (aviso) aviso.hidden = !LOCAL;
    view.addEventListener('click', function (e) {
      var tabBtn = e.target.closest('[data-site-aba]');
      if (tabBtn) { trocarAba(tabBtn.getAttribute('data-site-aba')); return; }
      var b = e.target.closest('[data-site-acao]');
      if (!b) return;
      var acao = b.getAttribute('data-site-acao');
      var p = paginaDe(b);
      if (acao === 'nova') abrirNovaPagina();
      else if (acao === 'editar-home') { var bi = $('cmsInline'); if (bi) bi.click(); }
      else if (acao === 'editar' && p) window.location.href = enderecoEdicao(p.slug);
      else if (acao === 'configurar' && p) abrirConfigurar(p);
      else if (acao === 'duplicar' && p) duplicar(p);
      else if (acao === 'excluir' && p) excluir(p);
    });
    $('siteNovaPagina').addEventListener('click', abrirNovaPagina);
    document.addEventListener('click', function (e) {
      var b = e.target.closest('#siteJanela [data-site-acao="fechar"]');
      if (b) fecharJanela();
    });
    // menu
    var lista = $('siteMenuLista');
    lista.addEventListener('input', function (e) { var li = e.target.closest('.site-menu-item'); if (li) lerLinhaMenu(li); });
    lista.addEventListener('change', function (e) {
      var li = e.target.closest('.site-menu-item');
      if (!li) return;
      var sel = e.target.closest('.site-menu-destino');
      // ao escolher uma página, o texto vazio ganha o nome dela
      if (sel && sel.value !== '__externo' && !li.querySelector('.site-menu-texto').value.trim()) {
        li.querySelector('.site-menu-texto').value = sel.options[sel.selectedIndex].text.replace(/ \(rascunho\)$/, '').replace(/ \(.*\)$/, '').slice(0, 40);
      }
      lerLinhaMenu(li);
      if (sel && sel.value === '__externo') li.querySelector('.site-menu-url').focus();
    });
    lista.addEventListener('click', function (e) {
      var b = e.target.closest('[data-menu]');
      if (!b) return;
      var i = Number(b.closest('.site-menu-item').getAttribute('data-i'));
      var acao = b.getAttribute('data-menu');
      if (acao === 'subir') moverMenu(i, i - 1);
      if (acao === 'descer') moverMenu(i, i + 1);
      if (acao === 'remover') { menuEdit.splice(i, 1); menuMudou = true; desenharMenu(); }
    });
    var arrastando = null;
    lista.addEventListener('dragstart', function (e) {
      var li = e.target.closest('.site-menu-item');
      if (!li || e.target.closest('input, select')) { e.preventDefault(); return; }
      arrastando = Number(li.getAttribute('data-i'));
      li.classList.add('arrastando');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', String(arrastando)); } catch (er) { /* ignora */ }
    });
    lista.addEventListener('dragover', function (e) { if (arrastando !== null) { e.preventDefault(); var li = e.target.closest('.site-menu-item'); Array.prototype.forEach.call(lista.children, function (x) { x.classList.toggle('alvo', x === li); }); } });
    lista.addEventListener('drop', function (e) {
      var li = e.target.closest('.site-menu-item');
      if (arrastando === null || !li) return;
      e.preventDefault();
      moverMenu(arrastando, Number(li.getAttribute('data-i')));
      arrastando = null;
    });
    lista.addEventListener('dragend', function () { arrastando = null; Array.prototype.forEach.call(lista.children, function (x) { x.classList.remove('arrastando', 'alvo'); }); });
    $('siteMenuAdicionar').addEventListener('click', function () {
      if (menuEdit.length >= 12) { toast('O menu aceita até 12 itens.'); return; }
      menuEdit.push({ texto: '', link: '/noticias/', novaAba: false });
      menuMudou = true;
      desenharMenu();
      var ultimo = lista.lastElementChild;
      if (ultimo) ultimo.querySelector('.site-menu-texto').focus();
    });
    $('siteMenuSalvar').addEventListener('click', salvarMenu);
    $('siteMenuOriginal').addEventListener('click', menuOriginal);
    $('siteMenuDescartar').addEventListener('click', function () { menuMudou = false; menuEdit = menuInicial(); desenharMenu(); });
  }
  function abrir() {
    ligar();
    var publicado = window.wfaSitePublicado || Promise.resolve(null);
    // no ar, com o token, lê direto do GitHub: o site publicado demora ~1 minuto para mostrar a última mudança
    var carregar = LOCAL ? (window.wfaSitePronto || Promise.resolve(null)) : (token() ? lerSiteNoGitHub().catch(function () { return publicado; }) : publicado);
    // depois da primeira leitura, a tela mostra o que foi salvo nesta sessão
    (site ? Promise.resolve(site) : carregar).then(function (s) {
      site = s || { menu: null, paginas: [] };
      if (!menuMudou) menuEdit = menuInicial();
      desenharPaginas();
      desenharMenu();
    });
  }
  window.wfaSiteAdmin = { abrir: abrir };
}());
