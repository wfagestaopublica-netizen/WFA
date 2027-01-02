/* Atualize-se (/noticias/): a página com todas as notícias de dados/noticias.json,
   e a página de cada notícia (/noticias/ler/?n=…), que mostra o começo da matéria
   sem sair do site. O arquivo é atualizado sozinho pelo GitHub Actions
   (scripts/noticias.mjs). Daqui só se lê: nada é enviado a lugar nenhum. */
(function () {
  'use strict';

  var POR_VEZ = 20;
  var MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  var estado = { busca:'', tema:'', fonte:'', mostrando:POR_VEZ };
  var dados = null, itens = [], fontes = [], fontesOcultas = [];
  // cursos e eventos ficam à parte: uma aba própria e, na página principal, só um bloco curto ao lado
  var agenda = [];
  var AGENDA = 'agenda';
  var OFICIAIS = ['tcu', 'tce-mg', 'cfc', 'crcmg', 'amm'];
  var $ = function (id) { return document.getElementById(id); };

  function esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function semAcento(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function linkOk(u) { return typeof u === 'string' && /^https?:\/\/[^\s"'<>]+$/.test(u) ? u : null; }
  function imagemOk(u) { return typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : null; }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function diasAtras(d) {
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var dia = new Date(d.getTime()); dia.setHours(0, 0, 0, 0);
    return Math.round((hoje - dia) / 864e5);
  }
  function quando(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    var n = diasAtras(d), hora = pad2(d.getHours()) + 'h' + pad2(d.getMinutes());
    if (n <= 0) return 'Hoje, ' + hora;
    if (n === 1) return 'Ontem, ' + hora;
    return d.getDate() + ' ' + MESES[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '');
  }
  function grupo(iso) {
    var d = new Date(iso);
    var n = isNaN(d) ? 99 : diasAtras(d);
    if (n <= 0) return 'Hoje';
    if (n === 1) return 'Ontem';
    if (n < 7) return 'Nesta semana';
    if (n < 31) return 'Neste mês';
    return 'Anteriores';
  }

  /* ---- o que está publicado: site em construção, cores e fontes escondidas ---- */
  function lerConteudo() {
    return fetch('/conteudo/home.json?v=' + Date.now(), { cache:'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }
  function aplicarCores(cores) {
    if (!cores || typeof cores !== 'object') return;
    if (cores.destaque) cores = { '--gold-500': cores.destaque };
    Object.keys(cores).forEach(function (k) {
      if (/^--[a-z0-9-]{2,40}$/.test(k) && /^#[0-9a-f]{3,8}$/i.test(String(cores[k]))) document.documentElement.style.setProperty(k, cores[k]);
    });
  }
  function liberarPagina() {
    document.documentElement.classList.remove('pr-aguardando');
    document.documentElement.classList.add('pr-liberado');
  }

  /* ---- leitura das notícias ---- */
  function lerNoticias() {
    return fetch('/dados/noticias.json?v=' + Math.floor(Date.now() / 6e5), { cache:'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  /* ---- endereço com os filtros (para mandar o link já filtrado) ---- */
  function lerEndereco() {
    var p = new URLSearchParams(window.location.search);
    estado.busca = (p.get('q') || '').slice(0, 80);
    estado.tema = (p.get('assunto') || '').slice(0, 40);
    estado.fonte = (p.get('fonte') || '').slice(0, 30);
  }
  function gravarEndereco() {
    var p = new URLSearchParams();
    if (estado.busca) p.set('q', estado.busca);
    if (estado.tema) p.set('assunto', estado.tema);
    if (estado.fonte) p.set('fonte', estado.fonte);
    var busca = p.toString();
    try { window.history.replaceState(null, '', window.location.pathname + (busca ? '?' + busca : '')); } catch (erro) { /* ignora */ }
  }

  function filtradas() {
    var termos = semAcento(estado.busca).split(/\s+/).filter(Boolean);
    var naAgenda = estado.tema === AGENDA;
    return (naAgenda ? agenda : itens).filter(function (n) {
      if (!naAgenda && estado.tema && n.tema !== estado.tema) return false;
      if (!naAgenda && estado.fonte && n.fonteId !== estado.fonte) return false;
      if (!termos.length) return true;
      var texto = semAcento([n.titulo, n.resumo, n.linha, n.fonte, n.tema].join(' '));
      return termos.every(function (t) { return texto.indexOf(t) !== -1; });
    });
  }
  function nomeDaFonte(id) { var f = fontes.find(function (x) { return x.id === id; }); return f ? f.nome : id; }

  function meta(n) {
    var d = new Date(n.data);
    return '<div class="pr-meta"><span class="pr-fonte-nome">' + esc(n.fonte) + '</span>' +
      (n.tema ? '<span class="pr-tema">' + esc(n.tema) + '</span>' : '') +
      '<time' + (isNaN(d) ? '' : ' datetime="' + esc(d.toISOString()) + '"') + '>' + esc(quando(n.data)) + '</time></div>';
  }
  function linkDe(n) { return '<a href="' + esc(enderecoDe(n)) + '"' + (temLeitura(n) ? '' : ' target="_blank" rel="noopener noreferrer"') + '>' + esc(n.titulo) + '</a>'; }
  function titulo(n, tag) { return '<' + tag + '>' + linkDe(n) + '</' + tag + '>'; }
  function img(src) { return '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">'; }

  function destaqueHtml(n) {
    var foto = imagemOk(n.imagem);
    return '<article class="pr-destaque' + (foto ? ' com-imagem' : '') + '">' +
      (foto ? '<span class="pr-destaque-foto">' + img(foto) + '</span>' : '') +
      '<div class="pr-destaque-txt">' + meta(n) + titulo(n, 'h2') +
      (n.resumo ? '<p>' + esc(n.resumo) + '</p>' : '') +
      '<span class="pr-ler" aria-hidden="true">' + (temLeitura(n) ? 'Ler a notícia <span>→</span>' : 'Ler na fonte <span>↗</span>') + '</span></div></article>';
  }
  // a notícia que não abre aqui avisa para onde leva
  function abreFora(n) {
    if (temLeitura(n)) return '';
    var host = hostDe(n.link);
    return '<span class="pr-fora" aria-hidden="true">Abre ' + (host && !/(^|\.)google\./.test(host) ? 'em ' + esc(host) : 'no site da fonte') + ' <span>↗</span></span>';
  }
  function itemHtml(n) {
    var foto = imagemOk(n.imagem);
    return '<article class="pr-item' + (foto ? ' com-imagem' : '') + '"><div class="pr-item-txt">' + meta(n) + titulo(n, 'h3') +
      (n.resumo ? '<p>' + esc(n.resumo) + '</p>' : '') + abreFora(n) + '</div>' +
      (foto ? '<span class="pr-thumb">' + img(foto) + '</span>' : '') + '</article>';
  }

  /* ---- página de cada notícia ---- */
  // o trecho vem do robô de notícias (scripts/noticias.mjs): a descrição que o
  // próprio site publica e o começo da matéria, sempre com o link para continuar lá
  function trechoDe(n) { return Array.isArray(n.trecho) ? n.trecho.filter(function (p) { return typeof p === 'string' && p.trim(); }) : []; }
  // só abre aqui a notícia com texto suficiente para uma página; com título e uma
  // frase a leitura fica vazia, e é melhor ir direto para a fonte
  var TEXTO_MINIMO = 350;
  function temLeitura(n) { return Boolean(n) && trechoDe(n).join(' ').length >= TEXTO_MINIMO; }
  // o endereço de cada notícia sai do título (que já é único na lista)
  function slug(t) {
    var k = semAcento(t).replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
    if (k.length > 70) { k = k.slice(0, 71); k = k.slice(0, k.lastIndexOf(' ') > 40 ? k.lastIndexOf(' ') : 70); }
    return k.trim().replace(/ /g, '-');
  }
  function enderecoDe(n) { return temLeitura(n) ? '/noticias/ler/?n=' + encodeURIComponent(slug(n.titulo)) : linkOk(n.link); }
  function dataLonga(iso) {
    var d = new Date(iso);
    return isNaN(d) ? '' : d.getDate() + ' de ' + MESES_LONGOS[d.getMonth()] + ' de ' + d.getFullYear();
  }
  function hostDe(u) { try { return new URL(u).hostname.replace(/^www\d?\./, ''); } catch (erro) { return ''; } }
  function nomeCompleto(n) {
    // nestas a descrição explica o que é o veículo, não é o nome dele
    if (['imprensa', 'contabilidade', 'atricon', 'contabeis', 'sebrae', 'agencia-brasil', 'agencia-minas', 'otempo', 'em'].indexOf(n.fonteId) !== -1) return n.fonte;
    var f = fontes.find(function (x) { return x.id === n.fonteId; });
    return f && f.descricao ? f.descricao : n.fonte;
  }

  function desenharLeitura() {
    var pedido = (new URLSearchParams(window.location.search).get('n') || '').slice(0, 90);
    var n = itens.find(function (x) { return slug(x.titulo) === pedido; }) || agenda.find(function (x) { return slug(x.titulo) === pedido; });
    var daAgenda = Boolean(n) && agenda.indexOf(n) !== -1;
    if (daAgenda) $('prVoltar').innerHTML = '<span aria-hidden="true">←</span> Cursos e eventos';
    if (daAgenda) $('prVoltar').href = '/noticias/?assunto=' + AGENDA;
    var artigo = $('prArtigo');
    // voltar leva à lista do jeito que estava (com os mesmos filtros)
    try {
      var ref = document.referrer ? new URL(document.referrer) : null;
      if (ref && ref.origin === window.location.origin && /^\/noticias\/?$/.test(ref.pathname) && !daAgenda) $('prVoltar').href = ref.pathname + ref.search;
    } catch (erro) { /* ignora */ }
    if (!n) {
      artigo.innerHTML = '<div class="pr-vazio"><p>Esta notícia não está mais na lista. As mais antigas saem com o tempo.</p><a href="/noticias/">Ver todas as notícias</a></div>';
      desenharOutras();
      return;
    }
    document.title = n.titulo + ' | WFA Gestão Pública';
    var foto = imagemOk(n.imagem), trecho = trechoDe(n);
    var linha = typeof n.linha === 'string' ? n.linha : '';
    // a descrição só aparece quando não repete o começo de um parágrafo
    var chave = semAcento(linha).replace(/(\.\.\.|…)$/, '').slice(0, 60);
    if (linha && trecho.some(function (p) { return semAcento(p).indexOf(chave) === 0; })) linha = '';
    var soResumo = !trecho.length && Boolean(linha);
    if (soResumo) { trecho = [linha]; linha = ''; }
    var d = new Date(n.data), host = hostDe(n.link);
    var ir = linkOk(n.link);
    artigo.innerHTML =
      '<div class="pr-meta"><span class="pr-fonte-nome">' + esc(n.fonte) + '</span>' + (n.tema ? '<span class="pr-tema">' + esc(n.tema) + '</span>' : '') +
        '<time' + (isNaN(d) ? '' : ' datetime="' + esc(d.toISOString()) + '"') + '>' + esc(dataLonga(n.data)) + '</time></div>' +
      '<h1>' + esc(n.titulo) + '</h1>' +
      (linha ? '<p class="pr-artigo-linha">' + esc(linha) + '</p>' : '') +
      (foto ? '<figure class="pr-artigo-foto"><img src="' + esc(foto) + '" alt="" decoding="async" referrerpolicy="no-referrer"></figure>' : '') +
      (trecho.length ? '<div class="pr-artigo-texto">' + trecho.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>' : '') +
      '<div class="pr-artigo-fim">' +
        (ir ? '<a class="pr-artigo-ir" href="' + esc(ir) + '" target="_blank" rel="noopener noreferrer">Continuar lendo em ' + esc(n.fonte) + ' <span aria-hidden="true">↗</span></a>' : '') +
        '<p class="pr-artigo-credito">' + (n.ia === 'ok' ? 'Resumo feito com inteligência artificial a partir da matéria de ' : soResumo ? 'Resumo publicado por ' : trecho.length ? 'Trecho publicado por ' : 'Publicado por ') + '<b>' + esc(nomeCompleto(n)) + '</b>' + (host ? ' em ' + esc(host) : '') + '. A matéria completa está no site da fonte.</p>' +
      '</div>';
    // anterior e próxima seguem a ordem da lista (a mais recente primeiro)
    var lidas = (daAgenda ? agenda : itens).filter(temLeitura), k = lidas.indexOf(n);
    var antes = k > 0 ? lidas[k - 1] : null, depois = k >= 0 && k < lidas.length - 1 ? lidas[k + 1] : null;
    $('prNavegar').innerHTML =
      (antes ? '<a class="pr-anterior" rel="prev" href="' + esc(enderecoDe(antes)) + '"><span>← Anterior</span><b>' + esc(antes.titulo) + '</b></a>' : '') +
      (depois ? '<a class="pr-proxima" rel="next" href="' + esc(enderecoDe(depois)) + '"><span>Próxima →</span><b>' + esc(depois.titulo) + '</b></a>' : '');
    $('prNavegar').hidden = !antes && !depois;
    document.addEventListener('keydown', function (evento) {
      if (evento.altKey || evento.ctrlKey || evento.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test((evento.target && evento.target.tagName) || '')) return;
      var alvo = evento.key === 'ArrowLeft' ? antes : evento.key === 'ArrowRight' ? depois : null;
      if (alvo) window.location.href = enderecoDe(alvo);
    });
    desenharOutras([n, antes, depois]);
  }
  function desenharOutras(fora) {
    fora = fora || [];
    var outras = itens.filter(function (x) { return temLeitura(x) && fora.indexOf(x) === -1; }).slice(0, 6);
    $('prOutras').innerHTML = outras.map(function (x) {
      return '<li><small>' + esc(x.fonte) + ' · ' + esc(quando(x.data)) + '</small>' + linkDe(x) + '</li>';
    }).join('');
  }

  // no computador a barra tem uma linha só: os assuntos com menos notícias que não
  // couberem vão para o botão «Mais». No celular a linha corre para o lado
  function caberTemas() {
    var lista = $('prTemas');
    if (!lista) return;
    var mais = $('prMaisTemas');
    if (!mais) {
      mais = document.createElement('div');
      mais.id = 'prMaisTemas';
      mais.className = 'pr-mais-temas';
      mais.innerHTML = '<button type="button" class="pr-mais-botao" aria-haspopup="true" aria-expanded="false" aria-controls="prMaisLista" data-pr-mais>Mais <span aria-hidden="true"></span></button><div class="pr-mais-lista" id="prMaisLista" hidden></div>';
      lista.parentNode.insertBefore(mais, lista.nextSibling);
    }
    var botoes = Array.prototype.slice.call(lista.children);
    botoes.forEach(function (b) { b.hidden = false; });
    fecharMais();
    mais.hidden = true;
    if (!window.matchMedia('(min-width:1061px)').matches) return;
    var largura = function (b) { return Math.ceil(b.getBoundingClientRect().width); };
    var caixa = lista.parentNode, cs = window.getComputedStyle(caixa);
    var espaco = caixa.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 38 - 2 * (parseFloat(cs.columnGap) || 0);
    var total = botoes.reduce(function (soma, b) { return soma + largura(b); }, 0);
    if (total <= espaco) return;
    mais.hidden = false;
    espaco -= largura(mais);
    // «Todos», «Cursos e eventos» e o assunto escolhido ficam sempre à vista
    var fixo = function (b) { return b === botoes[0] || b.hasAttribute('data-pr-agenda') || b.classList.contains('ativo'); };
    var usado = botoes.filter(fixo).reduce(function (soma, b) { return soma + largura(b); }, 0), cheio = false;
    var fora = botoes.filter(function (b) {
      if (fixo(b)) return false;
      if (!cheio && usado + largura(b) <= espaco) { usado += largura(b); return false; }
      cheio = true;
      return true;
    });
    fora.forEach(function (b) { b.hidden = true; });
    $('prMaisLista').innerHTML = fora.map(function (b) { return '<button type="button" data-pr-tema="' + esc(b.getAttribute('data-pr-tema')) + '">' + esc(b.textContent) + '</button>'; }).join('');
  }
  function fecharMais() {
    var l = $('prMaisLista');
    if (!l) return;
    l.hidden = true;
    l.previousElementSibling.setAttribute('aria-expanded', 'false');
  }

  function desenharFiltros() {
    var conta = {};
    itens.forEach(function (n) { if (n.tema) conta[n.tema] = (conta[n.tema] || 0) + 1; });
    var temas = Object.keys(conta).sort(function (a, b) { return conta[b] - conta[a]; });
    if (agenda.length) temas.push(AGENDA);
    if (estado.tema && temas.indexOf(estado.tema) === -1) estado.tema = '';
    $('prTemas').innerHTML = [''].concat(temas).map(function (t) {
      var ativo = t === estado.tema;
      var nome = t === AGENDA ? 'Cursos e eventos' : t ? t : 'Todos';
      return '<button type="button" data-pr-tema="' + esc(t) + '" aria-pressed="' + ativo + '"' + (ativo ? ' class="ativo"' : '') + (t === AGENDA ? ' data-pr-agenda' : '') + '>' + esc(nome) + '</button>';
    }).join('');
    caberTemas();
    // a fonte só filtra notícias
    $('prFonte').disabled = estado.tema === AGENDA;
    var porFonte = {};
    itens.forEach(function (n) { porFonte[n.fonteId] = (porFonte[n.fonteId] || 0) + 1; });
    var comNoticia = fontes.filter(function (f) { return porFonte[f.id]; });
    if (estado.fonte && !porFonte[estado.fonte]) estado.fonte = '';
    $('prFonte').innerHTML = '<option value="">Todas as fontes</option>' + comNoticia.map(function (f) {
      return '<option value="' + esc(f.id) + '"' + (f.id === estado.fonte ? ' selected' : '') + '>' + esc(f.nome) + ' (' + porFonte[f.id] + ')</option>';
    }).join('');
    $('prFontes').innerHTML = comNoticia.map(function (f) {
      var ativo = f.id === estado.fonte;
      return '<li><button type="button" data-pr-fonte="' + esc(f.id) + '" aria-pressed="' + ativo + '"' + (ativo ? ' class="ativo"' : '') + '>' +
        '<b>' + esc(f.nome) + '</b>' + (f.descricao ? '<span>' + esc(f.descricao) + '</span>' : '') + '<em>' + porFonte[f.id] + '</em></button></li>';
    }).join('');
  }

  function desenhar() {
    var lista = filtradas();
    var filtrando = Boolean(estado.busca || estado.tema || estado.fonte);
    var partes = [];
    var naAgenda = estado.tema === AGENDA;
    var resumo = naAgenda ? (lista.length === 1 ? '1 curso ou evento' : lista.length + ' cursos e eventos') : (lista.length === 1 ? '1 notícia' : lista.length + ' notícias');
    if (estado.tema && !naAgenda) resumo += ' sobre ' + estado.tema.toLowerCase();
    if (estado.fonte && !naAgenda) resumo += ' de ' + nomeDaFonte(estado.fonte);
    if (estado.busca) resumo += ' com «' + estado.busca + '»';
    $('prResultado').innerHTML = esc(resumo) + (filtrando ? ' <button type="button" class="pr-limpar" data-pr-limpar>Limpar filtros</button>' : '');
    if (!lista.length) {
      $('prLista').innerHTML = '<div class="pr-vazio"><p>' + (naAgenda ? 'Nenhum curso ou evento encontrado.' : 'Nenhuma notícia encontrada com esses filtros.') + '</p><button type="button" data-pr-limpar>Ver todas as notícias</button></div>';
      $('prMais').hidden = true;
      return;
    }
    // sem filtro, o destaque é a notícia mais recente de uma fonte oficial (TCU, TCE-MG,
    // CFC, CRCMG, AMM) com foto e resumo; a imprensa só entra no destaque se não houver nenhuma
    if (!filtrando) {
      var iD = -1;
      var oficial = function (n) { return OFICIAIS.indexOf(n.fonteId) !== -1; };
      var comResumo = function (n) { return n.resumo && n.resumo.length > 60; };
      [
        function (n) { return oficial(n) && imagemOk(n.imagem) && comResumo(n); },
        function (n) { return oficial(n) && comResumo(n); },
        function (n) { return imagemOk(n.imagem) && comResumo(n); },
        comResumo,
      ].some(function (regra) {
        lista.slice(0, 12).some(function (n, i) { if (regra(n)) { iD = i; return true; } return false; });
        return iD !== -1;
      });
      if (iD === -1) iD = 0;
      partes.push(destaqueHtml(lista[iD]));
      lista = lista.slice(0, iD).concat(lista.slice(iD + 1));
    }
    var atual = null;
    lista.slice(0, estado.mostrando).forEach(function (n) {
      var g = grupo(n.data);
      if (g !== atual) {
        if (atual !== null) partes.push('</div>');
        partes.push('<h2 class="pr-grupo">' + g + '</h2><div class="pr-itens">');
        atual = g;
      }
      partes.push(itemHtml(n));
    });
    if (atual !== null) partes.push('</div>');
    $('prLista').innerHTML = partes.join('');
    $('prMais').hidden = lista.length <= estado.mostrando;
  }

  function mudou() { estado.mostrando = POR_VEZ; gravarEndereco(); desenharFiltros(); desenhar(); }

  function ligarEventos() {
    ligarComuns();
    if (!$('prBusca')) return;   // página de uma notícia: sem filtros
    ligarTemas();
    var espera = null;
    $('prBusca').value = estado.busca;
    $('prBusca').addEventListener('input', function () {
      window.clearTimeout(espera);
      espera = window.setTimeout(function () { estado.busca = $('prBusca').value.trim().slice(0, 80); mudou(); }, 160);
    });
    $('prFonte').addEventListener('change', function () { estado.fonte = $('prFonte').value; mudou(); });
    $('prMais').addEventListener('click', function () { estado.mostrando += POR_VEZ; desenhar(); });
    document.addEventListener('click', function (evento) {
      var t = evento.target.closest ? evento.target : null;
      if (!t) return;
      var mais = t.closest('[data-pr-mais]');
      if (mais) {
        var abrir = $('prMaisLista').hidden;
        $('prMaisLista').hidden = !abrir;
        mais.setAttribute('aria-expanded', String(abrir));
        return;
      }
      fecharMais();
      var tema = t.closest('[data-pr-tema]');
      if (tema) {
        estado.tema = tema.getAttribute('data-pr-tema');
        if (estado.tema === AGENDA) estado.fonte = '';
        mudou();
        return;
      }
      var fonte = t.closest('[data-pr-fonte]');
      if (fonte) {
        var id = fonte.getAttribute('data-pr-fonte');
        estado.fonte = estado.fonte === id ? '' : id;
        if (estado.tema === AGENDA) estado.tema = '';   // fonte é coisa das notícias
        mudou();
        var topo = document.querySelector('.pr-grade');
        if (topo && topo.getBoundingClientRect().top < 0) window.scrollTo({ top:topo.getBoundingClientRect().top + window.scrollY - 80, behavior:'smooth' });
        return;
      }
      if (t.closest('[data-pr-limpar]')) { estado.busca = ''; estado.tema = ''; estado.fonte = ''; $('prBusca').value = ''; mudou(); }
    });
  }
  function ligarTemas() {
    var esperaTemas = null;
    window.addEventListener('resize', function () { window.clearTimeout(esperaTemas); esperaTemas = window.setTimeout(function () { if (itens.length) caberTemas(); }, 120); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (itens.length) caberTemas(); });
    document.addEventListener('keydown', function (evento) {
      if (evento.key !== 'Escape' || !$('prMaisLista') || $('prMaisLista').hidden) return;
      fecharMais();
      $('prMaisTemas').firstElementChild.focus();
    });
  }
  function ligarComuns() {
    // foto que não carrega some sem deixar buraco
    document.addEventListener('error', function (evento) {
      var el = evento.target;
      if (!el || el.tagName !== 'IMG' || !el.closest) return;
      var caixa = el.closest('.pr-thumb, .pr-destaque-foto, .pr-artigo-foto');
      if (!caixa) return;
      var art = caixa.closest('.pr-item, .pr-destaque');
      if (art) art.classList.remove('com-imagem');
      caixa.remove();
    }, true);
    // menu do celular
    var menu = $('mainNav'), botao = $('menuButton');
    if (menu && botao) {
      botao.addEventListener('click', function () { var aberto = menu.classList.toggle('open'); botao.setAttribute('aria-expanded', String(aberto)); });
      menu.addEventListener('click', function (evento) { if (evento.target.closest('a')) { menu.classList.remove('open'); botao.setAttribute('aria-expanded', 'false'); } });
    }
  }

  function iniciar() {
    lerEndereco();
    ligarEventos();
    Promise.all([lerConteudo(), lerNoticias()]).then(function (r) {
      var conteudo = r[0], noticias = r[1];
      var previa = document.documentElement.classList.contains('pr-liberado');
      // site ainda em construção para o público: esta página também fica fechada
      if (!LOCAL && !previa && !(conteudo && conteudo.emConstrucao === false)) { window.location.replace('/'); return; }
      if (conteudo) aplicarCores(conteudo.cores);
      if (conteudo && conteudo.noticias && Array.isArray(conteudo.noticias.sem)) fontesOcultas = conteudo.noticias.sem.filter(function (x) { return typeof x === 'string'; });
      liberarPagina();
      dados = noticias && Array.isArray(noticias.itens) ? noticias : { itens:[], fontes:[] };
      fontes = (Array.isArray(dados.fontes) ? dados.fontes : []).filter(function (f) { return f && typeof f.id === 'string' && fontesOcultas.indexOf(f.id) === -1; });
      itens = dados.itens.filter(function (n) {
        return n && typeof n.titulo === 'string' && n.titulo && linkOk(n.link) && fontesOcultas.indexOf(n.fonteId) === -1;
      }).sort(function (a, b) { return String(b.data).localeCompare(String(a.data)); });
      agenda = (Array.isArray(dados.agenda) ? dados.agenda : []).filter(function (n) {
        return n && typeof n.titulo === 'string' && n.titulo && linkOk(n.link);
      }).sort(function (a, b) { return String(b.data).localeCompare(String(a.data)); });
      if ($('prArtigo')) { desenharLeitura(); return; }
      var q = quando(dados.atualizadoEm);
      $('prQuando').textContent = q ? 'Atualizado ' + (/^\d/.test(q) ? 'em ' + q : q.charAt(0).toLowerCase() + q.slice(1).replace(', ', ', às ')) : '';
      if (!itens.length) {
        $('prLista').innerHTML = '<div class="pr-vazio"><p>' + (noticias ? 'Ainda não há notícias reunidas. Elas aparecem na próxima atualização automática.' : 'As notícias não puderam ser lidas agora. Tente de novo em instantes.') + '</p></div>';
        $('prResultado').textContent = '';
        return;
      }
      desenharFiltros();
      desenhar();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
}());
