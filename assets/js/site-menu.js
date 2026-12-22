/* ====================== Menu do site e páginas criadas no sistema ======================
   conteudo/site.json guarda o menu (Site > Menu) e a lista de páginas criadas em
   Site > Páginas. Este arquivo roda em todas as páginas públicas:
   - troca os links do menu pelos salvos no sistema (sem menu salvo, fica o do HTML);
   - nas páginas novas, mostra «página não encontrada» ou «ainda não publicada».
   Na cópia de teste (localhost) vale o rascunho guardado neste navegador.        */
(function () {
  'use strict';
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  var RASCUNHO = 'wfaSiteRascunho';
  var SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

  function texto(v, max) { return typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max) : ''; }
  // só endereços do próprio site, páginas web, e-mail e telefone
  function link(v) {
    v = typeof v === 'string' ? v.trim() : '';
    if (/^\/(?!\/)[\w\-./#?=&%]*$/.test(v) || /^#[\w-]*$/.test(v)) return v;
    if (/^https?:\/\/[^\s"'<>]+$/i.test(v) || /^mailto:[^\s"'<>]+$/i.test(v) || /^tel:\+?[\d\s()-]+$/i.test(v)) return v;
    return '';
  }
  function normalizar(site) {
    var saida = { menu:null, paginas:[] };
    if (!site || typeof site !== 'object') return saida;
    if (Array.isArray(site.menu)) {
      saida.menu = site.menu.slice(0, 12).map(function (m) {
        return m && { texto:texto(m.texto, 40), link:link(m.link), novaAba:m.novaAba === true };
      }).filter(function (m) { return m && m.texto && m.link; });
    }
    if (Array.isArray(site.paginas)) {
      site.paginas.slice(0, 200).forEach(function (p) {
        if (!p || !SLUG.test(p.slug || '') || p.slug.length > 60) return;
        if (saida.paginas.some(function (o) { return o.slug === p.slug; })) return;
        saida.paginas.push({
          slug:p.slug, titulo:texto(p.titulo, 90) || p.slug, descricao:texto(p.descricao, 200),
          publicada:p.publicada === true, modelo:texto(p.modelo, 30), criadaEm:texto(p.criadaEm, 30)
        });
      });
    }
    return saida;
  }
  function lerRascunho() {
    if (!LOCAL) return null;
    try { return JSON.parse(localStorage.getItem(RASCUNHO) || 'null'); } catch (erro) { return null; }
  }

  var publicado = fetch('/conteudo/site.json?v=' + Math.floor(Date.now() / 6e4), { cache:'no-cache' })
    .then(function (res) { return res.ok ? res.json() : null; })
    .catch(function () { return null; });
  window.wfaSitePublicado = publicado.then(normalizar);
  window.wfaSitePronto = publicado.then(function (pub) { return normalizar(lerRascunho() || pub); });
  window.wfaSiteNormalizar = normalizar;

  var ehHome = window.location.pathname === '/' || window.location.pathname === '/index.html';
  // na homepage, «/#empresa» vira «#empresa» (rola sem recarregar); fora dela, o contrário
  function hrefNaPagina(h) {
    if (ehHome && /^\/#/.test(h)) return h.slice(1);
    if (!ehHome && /^#/.test(h)) return '/' + h;
    return h;
  }
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function aplicarMenu(menu) {
    var nav = document.getElementById('mainNav');
    if (!nav || !menu || !menu.length) return;
    var aqui = window.location.pathname.replace(/index\.html$/, '');
    nav.innerHTML = menu.map(function (m) {
      var h = hrefNaPagina(m.link);
      var atual = !/#/.test(h) && h.replace(/[?#].*$/, '') === aqui && aqui !== '/';
      return '<a href="' + esc(h) + '"' + (m.novaAba ? ' target="_blank" rel="noopener"' : '') + (atual ? ' aria-current="page"' : '') + '>' + esc(m.texto) + '</a>';
    }).join('');
    nav.setAttribute('data-menu-salvo', '');
  }
  // menu do celular: fecha ao escolher um link (vale para links recriados)
  function ligarFechamento() {
    var nav = document.getElementById('mainNav');
    var botao = document.getElementById('menuButton');
    if (!nav || nav.hasAttribute('data-fecha-ligado')) return;
    nav.setAttribute('data-fecha-ligado', '');
    nav.addEventListener('click', function (evento) {
      if (!evento.target.closest('a')) return;
      nav.classList.remove('open');
      if (botao) botao.setAttribute('aria-expanded', 'false');
    });
  }

  /* ---------- página criada no sistema ---------- */
  var ehPagina = document.body && document.body.hasAttribute('data-pagina');
  function slugDaPagina() {
    var p = document.body.getAttribute('data-pagina') || new URLSearchParams(window.location.search).get('p') || '';
    return SLUG.test(p) && p.length <= 60 ? p : '';
  }
  function liberada() {
    if (/(^|[?&])editar(=|&|$)/.test(window.location.search)) return true;
    try { return sessionStorage.getItem('wfaPreviaPublica') === '1'; } catch (erro) { return false; }
  }
  function avisoNaPagina(titulo, frase) {
    document.body.classList.add('pagina-aviso');
    var caixa = document.getElementById('paginaAviso');
    if (!caixa) return;
    caixa.querySelector('h1').textContent = titulo;
    caixa.querySelector('p').textContent = frase;
    caixa.hidden = false;
  }
  function tratarPagina(site) {
    var slug = slugDaPagina();
    var info = slug ? site.paginas.find(function (p) { return p.slug === slug; }) : null;
    // recém-criada: no ar, a lista nova leva cerca de 1 minuto para chegar; quem edita já entra
    if (!info && liberada() && /(^|[?&])editar(=|&|$)/.test(window.location.search)) return;
    if (!info) {
      document.title = 'Página não encontrada | WFA Gestão Pública';
      avisoNaPagina('Página não encontrada', 'O endereço pode ter mudado ou a página foi retirada do site.');
      return;
    }
    // o endereço genérico (/pagina/?p=) não tem título próprio no HTML
    if (!document.body.getAttribute('data-pagina')) document.title = info.titulo + ' | WFA Gestão Pública';
    if (!info.publicada && !liberada()) avisoNaPagina('Página em preparação', 'Este conteúdo ainda não foi publicado. Volte em breve.');
  }

  // nas páginas novas ninguém mais liga o botão do menu do celular
  function ligarBotaoMenu() {
    var nav = document.getElementById('mainNav');
    var botao = document.getElementById('menuButton');
    if (!ehPagina || !nav || !botao) return;
    botao.addEventListener('click', function () {
      var aberto = nav.classList.toggle('open');
      botao.setAttribute('aria-expanded', String(aberto));
    });
  }
  function iniciar() {
    ligarFechamento();
    ligarBotaoMenu();
    window.wfaSitePronto.then(function (site) {
      aplicarMenu(site.menu);
      if (ehPagina) tratarPagina(site);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
}());
