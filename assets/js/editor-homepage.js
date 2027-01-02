/* ====================== Editor de conteúdo da homepage ======================
       Cada bloco editável é um elemento inteiro da página (um título, um parágrafo,
       um item de lista), preservando o destaque em outra fonte e as quebras de
       linha. O conteúdo publicado vive em um arquivo à parte, lido por todos os
       visitantes quando a página carrega.                                       */
    (function () {
      'use strict';
      var DESTINO = { owner:'wfagestaopublica-netizen', repo:'WFA', branch:'main' };
      /* Página criada no sistema (Site > Páginas): o mesmo editor, com o conteúdo num
         arquivo próprio (conteudo/paginas/<endereço>.json). Cabeçalho, rodapé, cores e
         fontes continuam vindo da homepage, e por isso não se editam aqui.
         null = homepage; '' = página sem endereço válido. */
      var PAGINA = (function () {
        var b = document.body;
        if (!b || !b.hasAttribute('data-pagina')) return null;
        var p = b.getAttribute('data-pagina') || new URLSearchParams(window.location.search).get('p') || '';
        return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p) && p.length <= 60 ? p : '';
      }());
      if (PAGINA === '') return;
      var CMS_PATH = PAGINA ? 'conteudo/paginas/' + PAGINA + '.json' : 'conteudo/home.json';
      var CMS_IMG_DIR = 'conteudo/img/';
      var TOKEN_KEY = 'wfaGithubToken';
      var DRAFT_KEY = PAGINA ? 'wfaPaginaRascunho:' + PAGINA : 'wfaHomeDraft';
      var INLINE_OK = { EM:1, B:1, STRONG:1, I:1, SPAN:1, BR:1, SMALL:1, SUP:1, SUB:1, U:1 };
      var SCOPE_LABEL = { cabecalho:'Cabeçalho', inicio:'Topo do site', credentials:'Faixa de normas', empresa:'A empresa', servicos:'Soluções', noticias:'Notícias', municipios:'Atuação', metodo:'Método', contato:'Contato', rodape:'Rodapé', geral:'Outros' };
      var SCOPE_ORDER = ['cabecalho','inicio','credentials','empresa','servicos','municipios','metodo','contato','rodape','geral'];

      /* Aberto em localhost (cópia de teste no computador), o editor funciona
         inteiro, mas nunca envia nada ao GitHub: o site no ar fica intocado. */
      var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);

      var mapa = null;
      var publicado = null;
      var alteracoes = {};
      var imagensPendentes = {};
      var editando = false;
      var seletorImagem = null;
      /* Texto original de cada trecho, guardado na primeira vez que ele é visto.
         A página é redesenhada quando listas e seções mudam, e sem esta memória
         o "original" passaria a ser o que estava na tela naquele momento. */
      var textoOriginal = {};
      /* Tudo o que é layout: estilo de cada texto e imagem, listas com mais ou
         menos itens, ordem e aparência das seções, seções novas e fontes. */
      var layout = layoutVazio();
      function layoutVazio() { return { estilos:{}, listas:{}, secoes:{ ordem:[], ocultas:[], fundo:{}, espaco:{}, novas:{} }, fontes:{}, noticias:{} }; }

      function confirmar(texto, titulo, rotuloOk) {
        if (window.wfaConfirmar) return window.wfaConfirmar(texto, titulo, rotuloOk);
        return Promise.resolve(window.confirm((titulo ? titulo + '\n\n' : '') + texto));
      }
      function toast(texto) {
        var el = document.getElementById('appToast');
        if (!el) return;
        el.textContent = texto;
        el.classList.add('show');
        clearTimeout(toast.timer);
        toast.timer = setTimeout(function () { el.classList.remove('show'); }, 4000);
      }
      /* ---- ícones do editor: um só desenho para tudo (traço 1,8, cantos redondos) ---- */
      function trilha(d) { return d.split('|').map(function (x) { return '<path d="' + x + '"/>'; }).join(''); }
      var IC = {
        grip:'<circle cx="9" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.2" fill="currentColor" stroke="none"/>',
        up:trilha('M12 19V5|M6 11l6-6 6 6'), down:trilha('M12 5v14|M18 13l-6 6-6-6'),
        left:trilha('M19 12H5|M11 18l-6-6 6-6'), right:trilha('M5 12h14|M13 6l6 6-6 6'),
        dot:'<circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none"/>',
        eye:trilha('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z') + '<circle cx="12" cy="12" r="3"/>',
        'eye-off':trilha('M3 3l18 18|M10.6 5.6c.5-.1.9-.1 1.4-.1 6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.9 3.7|M6.6 6.6C4 8.3 2.5 12 2.5 12s3.5 6.5 9.5 6.5c1.6 0 3-.4 4.3-1|M9.9 9.9a3 3 0 0 0 4.2 4.2'),
        plus:trilha('M12 5v14|M5 12h14'), minus:trilha('M5 12h14'), x:trilha('M18 6L6 18|M6 6l12 12'),
        check:trilha('M5 12.5l4.5 4.5L19 7.5'),
        trash:trilha('M4 7h16|M9 7V4.5h6V7|M6.5 7l1 12.5h9l1-12.5|M10 11v5|M14 11v5'),
        copy:'<rect x="8.5" y="8.5" width="12" height="12" rx="2"/>' + trilha('M15.5 5.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h.5'),
        settings:trilha('M4 7h10|M18 7h2|M4 17h2|M10 17h10') + '<circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
        reset:trilha('M4 12a8 8 0 1 0 2.4-5.7L4 8.5|M4 4v4.5h4.5'),
        grid:'<rect x="4" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2"/>',
        edit:trilha('M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3|M14 8l2 2'),
        front:trilha('M12 15V5|M8 9l4-4 4 4|M5 19h14'), back:trilha('M12 5v10|M8 11l4 4 4-4|M5 19h14'),
        image:'<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/>' + trilha('M20.5 16l-4.5-4.5-8 8'),
        undo:trilha('M9 14l-5-5 5-5|M4 9h10.5a5.5 5.5 0 0 1 0 11H11'),
        palette:trilha('M12 20.5a8.5 8.5 0 1 1 8.5-8.5c0 2.4-1.8 3.5-3.5 3.5h-1.6a1.8 1.8 0 0 0-1.3 3 1.2 1.2 0 0 1-.9 2z') + '<circle cx="7.8" cy="11" r="1" fill="currentColor" stroke="none"/><circle cx="11" cy="7.6" r="1" fill="currentColor" stroke="none"/><circle cx="15.4" cy="8.6" r="1" fill="currentColor" stroke="none"/>',
        move:trilha('M12 3v18|M3 12h18|M9 6l3-3 3 3|M9 18l3 3 3-3|M6 9l-3 3 3 3|M18 9l3 3-3 3'),
        height:trilha('M12 4v16|M8.5 7.5L12 4l3.5 3.5|M8.5 16.5L12 20l3.5-3.5'),
        width:trilha('M4 12h16|M7.5 8.5L4 12l3.5 3.5|M16.5 8.5L20 12l-3.5 3.5'),
        center:trilha('M12 3v18|M5 8h4|M15 8h4|M7 16h2|M15 16h2'),
        titulo:trilha('M5 7V5h14v2|M12 5v14|M9 19h6'),
        subtitulo:trilha('M4 6V4.5h10V6|M9 4.5V15|M7 15h4|M16 12h4|M16 16h4|M16 20h4'),
        texto:trilha('M4 6h16|M4 10h16|M4 14h16|M4 18h10'),
        rotulo:trilha('M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9z') + '<circle cx="8" cy="8" r="1.2" fill="currentColor" stroke="none"/>',
        botao:'<rect x="3" y="7" width="18" height="10" rx="3"/>' + trilha('M8 12h8'),
        imagem:'<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/>' + trilha('M20.5 16l-4.5-4.5-8 8'),
        forma:'<rect x="4.5" y="4.5" width="15" height="15" rx="2"/>', circulo:'<circle cx="12" cy="12" r="8"/>', linha:trilha('M4 12h16'),
        icone:trilha('M12 3.5l2.6 5.3 5.9.8-4.3 4.2 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.2 5.9-.8z'),
        bold:trilha('M7 5h6a3.5 3.5 0 0 1 0 7H7z|M7 12h7a3.5 3.5 0 0 1 0 7H7z'),
        italic:trilha('M18 5h-8|M14 19H6|M15 5L9 19'), underline:trilha('M7 4v7a5 5 0 0 0 10 0V4|M5 20h14'),
        caps:trilha('M3 18l4-11 4 11|M4.5 14h5|M13 18l4-11 4 11|M14.5 14h5'),
        sparkle:trilha('M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9z'),
        'clear-format':trilha('M5 6.5V5h12v1.5|M11 5l-3.5 14|M6 19h4|M15 14l5 5|M20 14l-5 5'),
        'al-left':trilha('M4 6h16|M4 10h10|M4 14h16|M4 18h10'), 'al-center':trilha('M4 6h16|M7 10h10|M4 14h16|M7 18h10'),
        'al-right':trilha('M4 6h16|M10 10h10|M4 14h16|M10 18h10'), 'al-justify':trilha('M4 6h16|M4 10h16|M4 14h16|M4 18h16'),
        'chevron-right':trilha('M9 6l6 6-6 6'), 'chevron-down':trilha('M6 9l6 6 6-6'),
        exit:trilha('M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4|M10 16l-4-4 4-4|M6 12h10'),
        upload:trilha('M12 15V4|M7.5 8.5L12 4l4.5 4.5|M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3'),
        news:trilha('M5 20h13a2 2 0 0 0 2-2V5H8v13a2 2 0 0 1-2 2 2 2 0 0 1-2-2V9h4|M11.5 9h5|M11.5 13h5|M11.5 17h3'),
        link:trilha('M14 4h6v6|M20 4l-9 9|M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4'),
        layers:trilha('M12 3.5l8.5 4.5-8.5 4.5L3.5 8z|M3.5 12l8.5 4.5 8.5-4.5|M3.5 16l8.5 4.5 8.5-4.5')
      };
      function ic(nome) {
        return '<svg class="ei" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[nome] || '') + '</svg>';
      }
      // botões fixos da página marcados com data-ic recebem o ícone
      function colocarIcones(raiz) {
        Array.prototype.forEach.call((raiz || document).querySelectorAll('[data-ic]'), function (n) {
          if (n.querySelector('svg.ei')) return;
          n.insertAdjacentHTML('afterbegin', ic(n.getAttribute('data-ic')));
        });
      }
      function setStatus(texto, tipo) {
        var el = document.getElementById('cmsStatus');
        if (el) {
          el.textContent = texto;
          el.className = 'cms-status' + (tipo ? ' ' + tipo : '');
        }
        // durante a edição na página o painel está oculto: o retorno vai para a barra
        var naBarra = document.getElementById('cmsBarStatus');
        if (naBarra) {
          naBarra.textContent = texto;
          naBarra.className = 'cms-bar-status' + (tipo ? ' ' + tipo : '');
          // na cópia de teste os avisos neutros (sobre o token) só ocupariam espaço
          naBarra.hidden = !texto || (LOCAL && !tipo);
        }
      }

      /* ---------------- limpeza do HTML editado ---------------- */
      function sanitizar(bruto) {
        var molde = document.createElement('div');
        molde.innerHTML = bruto;
        (function limpa(no) {
          for (var i = no.childNodes.length - 1; i >= 0; i -= 1) {
            var filho = no.childNodes[i];
            if (filho.nodeType === 3) continue;
            if (filho.nodeType !== 1 || !INLINE_OK[filho.tagName]) {
              no.replaceChild(document.createTextNode(filho.textContent || ''), filho);
              continue;
            }
            // guarda a cor antes de limpar: é o único estilo que sobrevive,
            // e mesmo assim só se for uma cor reconhecível
            var corDoTrecho = filho.style && filho.style.color;
            for (var a = filho.attributes.length - 1; a >= 0; a -= 1) {
              if (filho.attributes[a].name !== 'class') filho.removeAttribute(filho.attributes[a].name);
            }
            if (corDoTrecho && /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\))$/.test(corDoTrecho.trim())) {
              filho.style.color = corDoTrecho.trim();
            }
            limpa(filho);
          }
        }(molde));
        return molde.innerHTML.replace(/\s+/g, ' ').replace(/<br>\s*(?:&nbsp;| )+/g, '<br>').replace(/&nbsp;| /g, ' ').trim();
      }

      /* ---------------- mapeamento da página ---------------- */
      function escopoDe(el) {
        var secao = el.closest('section[id], section[class], header.main-header, footer');
        if (!secao) return 'geral';
        if (secao.tagName === 'FOOTER') return 'rodape';
        if (secao.tagName === 'HEADER') return 'cabecalho';
        return secao.id || (secao.className || '').split(' ')[0] || 'geral';
      }
      function rotuloDe(el) {
        var tag = el.tagName.toLowerCase();
        var classe = (el.className || '').toString().split(' ')[0];
        return classe ? tag + '.' + classe : tag;
      }
      /* Cada trecho editável carrega o próprio nome no HTML (data-bloco).
         Antes o nome era recontado a cada carregamento, e qualquer mexida na
         página deslocava a numeração — o que estava publicado ia junto. */
      function editavel(el) {
        if (PAGINA && el.closest('.utility-bar, .main-header, body > footer')) return false;
        return !el.closest('#wfaApp, .app-toast, .site-preview-bar, .cms-edit-bar, .construction-gate, .ed-ui');
      }
      function mapear() {
        var blocos = {};
        var imagens = {};
        Array.prototype.forEach.call(document.querySelectorAll('[data-bloco]'), function (el) {
          if (!editavel(el)) return;
          if (el.closest('.service-grid')) return; // área livre: o modelo cuida desses
          var chave = el.getAttribute('data-bloco');
          // cópia de um item de lista: o original é o do item de onde ela saiu
          var raiz = chave.split('~')[0];
          if (!(chave in textoOriginal)) textoOriginal[chave] = raiz in textoOriginal ? textoOriginal[raiz] : sanitizar(el.innerHTML);
          blocos[chave] = { el:el, chave:chave, escopo:escopoDe(el), orig:textoOriginal[chave], rotulo:rotuloDe(el) };
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-imagem]'), function (el) {
          if (!editavel(el)) return;
          var chave = el.getAttribute('data-imagem');
          imagens[chave] = { el:el, chave:chave, escopo:escopoDe(el), rotulo:el.getAttribute('alt') || el.className || 'imagem' };
        });
        return { blocos:blocos, imagens:imagens };
      }

      function aplicarBloco(campo, valor) {
        campo.el.innerHTML = sanitizar(valor);
      }
      function aplicarImagem(campo, url) {
        // caminho do repositório vira caminho absoluto; blob e data seguem inteiros
        campo.el.src = /^(blob:|data:|https?:|\/)/.test(url) ? url : '/' + url;
        campo.el.hidden = false;
        var retrato = campo.el.closest('.profile-portrait');
        if (retrato) retrato.classList.add('tem-foto');
      }
      function aplicarConteudo(dados) {
        if (!dados || !mapa) return;
        // primeiro a estrutura (listas e seções), porque ela cria trechos novos
        if (dados.listas || dados.secoes) {
          var lidos = normalizarLayout(dados);
          if (dados.listas) layout.listas = lidos.listas;
          if (dados.secoes) layout.secoes = lidos.secoes;
          reconstruir();
        }
        if (dados.blocos) Object.keys(dados.blocos).forEach(function (chave) {
          var campo = mapa.blocos[chave];
          var salvo = dados.blocos[chave];
          if (!campo || !salvo || typeof salvo.v !== 'string') return;
          alteracoes[chave] = salvo.v;
          aplicarBloco(campo, salvo.v);
        });
        if (dados.areas && dados.areas[AREA]) { areaModelo = dados.areas[AREA]; desenharArea(); }
        if (dados.imagens) Object.keys(dados.imagens).forEach(function (chave) {
          var campo = mapa.imagens[chave];
          if (campo && dados.imagens[chave]) aplicarImagem(campo, dados.imagens[chave]);
        });
        if (typeof dados.emConstrucao === 'boolean') {
          document.body.dataset.construcao = dados.emConstrucao ? 'on' : 'off';
          var liberado = document.body.classList.contains('app-active') || document.body.classList.contains('previa-ativa');
          document.body.classList.toggle('em-construcao', dados.emConstrucao && !liberado);
        }
        if (dados.cores) {
          var cores = dados.cores;
          if (cores.destaque) cores = { '--gold-500': cores.destaque };   // formato antigo
          aplicarCores(cores);
        }
        if (dados.estilos || dados.fontes) {
          var lidosE = normalizarLayout(dados);
          if (dados.estilos) layout.estilos = lidosE.estilos;
          if (dados.fontes) layout.fontes = lidosE.fontes;
        }
        if (dados.noticias) layout.noticias = normalizarNoticias(dados.noticias);
        aplicarEstilos();
        aplicarFontes();
        desenharNoticias();
      }

      /* ---------------- alterações e rascunho ---------------- */
      function registrarAlteracao(chave, valor, jaNoDom) {
        var campo = mapa.blocos[chave];
        if (!campo) return;
        var limpo = sanitizar(valor);
        /* Só deixa de ser alteração quando volta a ser o que já está no ar. Antes
           a comparação era com o texto do código, e voltar um trecho publicado
           ao texto original não tinha como ser publicado. */
        var noAr = publicado && publicado.blocos && publicado.blocos[chave] && typeof publicado.blocos[chave].v === 'string' ? publicado.blocos[chave].v : null;
        if (noAr !== null ? limpo === noAr : limpo === campo.orig) delete alteracoes[chave]; else alteracoes[chave] = limpo;
        if (!jaNoDom) aplicarBloco(campo, limpo);
        gravarRascunho();
      }
      function totalAlteracoes() {
        // cor só conta quando difere da que já está no ar (antes uma cor publicada contava para sempre)
        if (PAGINA) return Object.keys(alteracoes).length + Object.keys(imagensPendentes).length + mudancasDeLayout();
        var coresNoAr = (publicado && publicado.cores) || {};
        var coresMudadas = Object.keys(coresAtuais()).filter(function (k) { return String(coresAtuais()[k]).toLowerCase() !== String(coresNoAr[k] || '').toLowerCase(); }).length;
        Object.keys(coresNoAr).forEach(function (k) { if (!(k in coresAtuais())) coresMudadas += 1; });
        var total = Object.keys(alteracoes).length + Object.keys(imagensPendentes).length + coresMudadas;
        if (areaDiferenteDaPublicada()) total += 1;
        var construcaoPublicada = publicado && typeof publicado.emConstrucao === 'boolean' ? publicado.emConstrucao : true;
        if (construcaoAtual() !== construcaoPublicada) total += 1;
        total += mudancasDeLayout();
        return total;
      }
      // quantas partes do layout diferem do que está publicado
      function mudancasDeLayout() {
        var base = normalizarLayout(publicado || {});
        var atual = normalizarLayout(layout);   // mesma forma dos dois lados: a ordem das chaves não conta
        var n = 0;
        var chaves = {};
        Object.keys(base.estilos).concat(Object.keys(atual.estilos)).forEach(function (k) { chaves[k] = 1; });
        Object.keys(chaves).forEach(function (k) {
          if (JSON.stringify(base.estilos[k] || {}) !== JSON.stringify(atual.estilos[k] || {})) n += 1;
        });
        if (JSON.stringify(base.listas) !== JSON.stringify(atual.listas)) n += 1;
        if (JSON.stringify(base.secoes) !== JSON.stringify(atual.secoes)) n += 1;
        if (JSON.stringify(base.fontes) !== JSON.stringify(atual.fontes)) n += 1;
        if (JSON.stringify(base.noticias) !== JSON.stringify(atual.noticias)) n += 1;
        return n;
      }
      var CORES_PADRAO = { '--navy-950':'#051521', '--navy-900':'#071b2b', '--gold-500':'#c39a57', '--gold-400':'#d6b476', '--red-mg':'#b72d35', '--paper':'#f5f3ef', '--ink':'#102331' };
      function coresAtuais() {
        var cores = {};
        document.querySelectorAll('[data-cms-var]').forEach(function (entrada) {
          if (entrada.value.toLowerCase() !== String(CORES_PADRAO[entrada.dataset.cmsVar]).toLowerCase()) cores[entrada.dataset.cmsVar] = entrada.value;
        });
        return cores;
      }
      function aplicarCores(cores) {
        Object.keys(CORES_PADRAO).forEach(function (nome) {
          var valor = cores && cores[nome] ? cores[nome] : CORES_PADRAO[nome];
          document.documentElement.style.setProperty(nome, valor);
          var entrada = document.querySelector('[data-cms-var="' + nome + '"]');
          if (entrada) entrada.value = valor;
        });
      }
      function construcaoAtual() { var el = document.getElementById('cmsConstrucao'); return el ? el.checked : document.body.dataset.construcao !== 'off'; }
      function gravarRascunho() {
        var blocos = {};
        Object.keys(alteracoes).forEach(function (chave) {
          var campo = mapa.blocos[chave];
          if (campo) blocos[chave] = { v:alteracoes[chave], o:campo.orig };
        });
        var areasSalvas = areaDiferenteDaPublicada() ? (function () { var a = {}; a[AREA] = areaModelo; return a; }()) : null;
        try {
          localStorage.setItem(DRAFT_KEY, JSON.stringify(PAGINA ? { blocos:blocos, estilos:layout.estilos, listas:layout.listas, secoes:layout.secoes, imagens:imagensCopiadas } :
            { blocos:blocos, areas:areasSalvas, cores:coresAtuais(), emConstrucao:construcaoAtual(), estilos:layout.estilos, listas:layout.listas, secoes:layout.secoes, fontes:layout.fontes, noticias:layout.noticias, imagens:imagensCopiadas }));
        }
        catch (error) { /* sem espaço */ }
        atualizarBotoes();
        return blocos;
      }
      function lerRascunho() {
        try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (error) { return null; }
      }
      function atualizarBotoes() {
        var total = totalAlteracoes();
        var publicar = document.getElementById('cmsPublish');
        var descartar = document.getElementById('cmsDiscard');
        if (publicar) publicar.hidden = false;
        if (descartar) descartar.hidden = total === 0;
        var contador = document.getElementById('cmsBarCount');
        if (contador) contador.textContent = total === 0 ? 'Nenhuma alteração' : total + (total === 1 ? ' alteração pendente' : ' alterações pendentes');
        [document.getElementById('cmsBarPublish'), document.getElementById('cmsBarDiscard')].forEach(function (b) { if (b) b.disabled = total === 0; });
      }

      /* ---------------- edição direto na página ---------------- */
      function entrarEdicao() {
        if (editando) return;
        editando = true;
        document.body.classList.remove('app-active');
        document.body.classList.add('cms-editando');
        marcarEditaveis();
        montarBarraArea();
        if (!areaModelo) areaModelo = modeloDaTela();
        desenharArea();
        montarFerramentas();
        window.scrollTo({ top: 0 });
        atualizarBotoes();
        toast('Clique num texto ou imagem para abrir o painel de ajustes à direita. Use a alça de pontos para arrastar e o botão + para criar itens e seções.');
      }
      function marcarEditaveis() {
        Object.keys(mapa.blocos).forEach(function (chave) {
          var el = mapa.blocos[chave].el;
          el.setAttribute('data-cms-inline', chave);
          el.setAttribute('contenteditable', 'true');
          el.setAttribute('spellcheck', 'false');
        });
        Object.keys(mapa.imagens).forEach(function (chave) { mapa.imagens[chave].el.setAttribute('data-cms-inline-img', chave); });
        var vazio = document.querySelector('.profile-photo-placeholder');
        var foto = document.getElementById('profilePhoto');
        if (vazio && foto && !foto.getAttribute('src')) {
          var chaveFoto = Object.keys(mapa.imagens).find(function (k) { return mapa.imagens[k].el === foto; });
          if (chaveFoto) vazio.setAttribute('data-cms-inline-img', chaveFoto);
        }
      }
      function sairEdicao(voltarAoPainel) {
        if (!editando) return;
        editando = false;
        esconderFormatacao();
        Object.keys(mapa.blocos).forEach(function (chave) {
          var el = mapa.blocos[chave].el;
          el.removeAttribute('data-cms-inline');
          el.removeAttribute('contenteditable');
          el.removeAttribute('spellcheck');
        });
        Object.keys(mapa.imagens).forEach(function (chave) { mapa.imagens[chave].el.removeAttribute('data-cms-inline-img'); });
        var vazio = document.querySelector('.profile-photo-placeholder');
        if (vazio) vazio.removeAttribute('data-cms-inline-img');
        removerFerramentas();
        selecionar(null);
        var botaoImagem = document.getElementById('cmsImgBtn');
        if (botaoImagem) botaoImagem.hidden = true;
        var painelCores = document.getElementById('cmsColorPanel');
        if (painelCores) painelCores.hidden = true;
        var botaoCores = document.getElementById('cmsBarColors');
        if (botaoCores) botaoCores.classList.remove('ativo');
        document.body.classList.remove('cms-editando');
        var barraArea = document.getElementById('areaBarra');
        if (barraArea) barraArea.hidden = true;
        desenharArea();
        if (voltarAoPainel !== false && !modoTesteLocal && !PAGINA) document.body.classList.add('app-active');
      }

      /* Trechos que o editor sabe salvar: os fixos da página e os campos dos
         cartões de Soluções. A barra de formatação vale para os dois. */
      var SEL_CAMPO = '[data-cms-inline],[data-area-campo]';
      function blocoDaSelecao() {
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount) return null;
        var no = sel.getRangeAt(0).commonAncestorContainer;
        var el = no.nodeType === 1 ? no : no.parentElement;
        return el ? el.closest(SEL_CAMPO) : null;
      }
      // grava o trecho pelo mesmo caminho da digitação, seja ele fixo ou de cartão
      function salvarBloco(bloco) {
        if (bloco) bloco.dispatchEvent(new Event('input', { bubbles:true }));
      }
      /* ---------------- Área livre: piloto na seção de Serviços ----------------
         Nesta seção a página deixa de ser HTML fixo e passa a ser desenhada a
         partir de um modelo: quantas colunas a grade tem, quais cartões existem,
         quanto cada um ocupa e o que está escrito neles. O HTML do arquivo
         continua servindo de ponto de partida — enquanto nada for mexido aqui,
         é ele que aparece, sem depender de JavaScript.                       */
      var AREA = 'servicos';
      var areaModelo = null;      // null enquanto a seção segue como está no código

      function areaGrade() { return document.querySelector('#' + AREA + ' .service-grid'); }
      function areaSecao() { return document.getElementById(AREA); }
      function textoDe(el) { return el ? sanitizar(el.innerHTML) : ''; }

      // lê a seção como ela está na tela e transforma no modelo
      // só os textos dos cartões, para comparar modelos sem ligar para ids e larguras
      function textosDaArea(m) {
        if (!m || !Array.isArray(m.cartoes)) return 'null';
        return JSON.stringify(m.cartoes.map(function (c) {
          var limpo = function (t) { return String(t == null ? '' : t).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim(); };
          return [limpo(c.sigla), limpo(c.titulo), limpo(c.texto), (Array.isArray(c.itens) ? c.itens : []).map(limpo).filter(Boolean)];
        }));
      }
      function areaPublicadaJson() { return JSON.stringify((publicado && publicado.areas && publicado.areas[AREA]) || null); }
      function areaDiferenteDaPublicada() { return Boolean(areaModelo) && JSON.stringify(areaModelo) !== areaPublicadaJson(); }
      var textosOriginaisDaArea = null;   // os cartões como vêm no arquivo, lidos antes do conteúdo publicado
      function modeloDaTela() {
        var grade = areaGrade();
        if (!grade) return null;
        var cartoes = [];
        Array.prototype.forEach.call(grade.querySelectorAll('.service-card'), function (art, i) {
          cartoes.push({
            id: 'srv-' + (i + 1),
            largura: 1,
            numero: textoDe(art.querySelector('.service-number span')),
            sigla: textoDe(art.querySelector('.service-number i')),
            titulo: textoDe(art.querySelector('h3')),
            texto: textoDe(art.querySelector('p')),
            itens: Array.prototype.map.call(art.querySelectorAll('li:not(.area-item-novo)'), function (li) { return textoDe(li.querySelector('[data-area-campo]') || li); })
          });
        });
        return { colunas: 3, cartoes: cartoes };
      }

      function novoIdCartao() {
        var n = 1;
        var usados = (areaModelo.cartoes || []).map(function (c) { return c.id; });
        while (usados.indexOf('srv-' + n) !== -1) n += 1;
        return 'srv-' + n;
      }

      function campo(cartao, nome, valor, tag, classe) {
        return '<' + tag + (classe ? ' class="' + classe + '"' : '') +
          ' data-area-cartao="' + escapeAttr(cartao.id) + '" data-area-campo="' + escapeAttr(nome) + '">' +
          sanitizar(valor || '') + '</' + tag + '>';
      }
      function escapeAttr(t) { return String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

      function larguras() {
        var lista = [];
        for (var n = 1; n <= areaModelo.colunas; n += 1) lista.push(n);
        return lista;
      }
      function cartaoHtml(cartao) {
        var largura = Math.min(Math.max(cartao.largura || 1, 1), areaModelo.colunas);
        var itens = (cartao.itens || []).map(function (item, i) {
          // item sem texto não aparece para o visitante (sobrava só o losango)
          if (!editando) return temTextoHtml(item) ? '<li data-area-cartao="' + escapeAttr(cartao.id) + '" data-area-campo="item:' + i + '">' + sanitizar(item) + '</li>' : '';
          // na edição o texto fica num trecho próprio e o X mora dentro do item (antes ficava fora e nunca aparecia)
          return '<li class="area-item"><span class="area-item-txt" data-area-cartao="' + escapeAttr(cartao.id) + '" data-area-campo="item:' + i + '">' + sanitizar(item) + '</span>' +
            '<button type="button" class="area-item-x" contenteditable="false" data-area-item-remover="' + escapeAttr(cartao.id) + ':' + i + '" title="Remover este item" aria-label="Remover item">' + ic('x') + '</button></li>';
        }).join('');
        var controles = editando
          ? '<div class="area-cartao-barra">' +
              '<span class="area-arrastar" title="Arraste para mudar a ordem" aria-hidden="true">' + ic('grip') + '</span>' +
              '<span class="area-larguras">' + larguras().map(function (n) {
                return '<button type="button" data-area-largura="' + escapeAttr(cartao.id) + ':' + n + '"' + (largura === n ? ' class="ativo"' : '') + ' title="Ocupar ' + n + (n === 1 ? ' coluna' : ' colunas') + '">' + n + '</button>';
              }).join('') + '</span>' +
              '<button type="button" data-area-duplicar="' + escapeAttr(cartao.id) + '" title="Duplicar cartão" aria-label="Duplicar cartão">' + ic('copy') + '</button>' +
              '<button type="button" class="perigo" data-area-remover="' + escapeAttr(cartao.id) + '" title="Excluir cartão" aria-label="Excluir cartão">' + ic('trash') + '</button>' +
            '</div>'
          : '';
        // arrasta só pela alça ⠿: com o cartão inteiro arrastável o mouse não conseguia selecionar texto
        return '<article class="service-card reveal" data-area-id="' + escapeAttr(cartao.id) + '"' +
          (editando ? ' data-arrasta-grupo="area" data-arrasta-id="' + escapeAttr(cartao.id) + '"' : '') +
          ' style="grid-column: span ' + largura + '">' + controles +
          '<div class="service-number">' + campo(cartao, 'numero', cartao.numero, 'span') + campo(cartao, 'sigla', cartao.sigla, 'i') + '</div>' +
          campo(cartao, 'titulo', cartao.titulo, 'h3') +
          campo(cartao, 'texto', cartao.texto, 'p') +
          (itens || editando ? '<ul>' + itens + (editando ? '<li class="area-item-novo"><button type="button" data-area-item-novo="' + escapeAttr(cartao.id) + '">' + ic('plus') + 'Item</button></li>' : '') + '</ul>' : '') +
          '</article>';
      }

      function desenharArea() {
        var grade = areaGrade();
        if (!grade || !areaModelo) return;
        grade.style.gridTemplateColumns = 'repeat(' + areaModelo.colunas + ', minmax(0, 1fr))';
        grade.innerHTML = areaModelo.cartoes.map(cartaoHtml).join('');
        grade.classList.toggle('area-editando', editando);
        if (editando) {
          Array.prototype.forEach.call(grade.querySelectorAll('[data-area-campo]'), function (el) {
            el.setAttribute('contenteditable', 'true');
            el.setAttribute('spellcheck', 'false');
          });
        }
        if (window.wfaObservarReveal) window.wfaObservarReveal(grade);
        Array.prototype.forEach.call(grade.querySelectorAll('.reveal'), function (el) { el.classList.add('visible'); });
        aplicarEstilos(grade);
        atualizarBarraArea();
      }

      // a seção só vira modelo quando você mexe nela pela primeira vez
      function garantirModelo() {
        if (!areaModelo) areaModelo = modeloDaTela();
        return Boolean(areaModelo);
      }
      function cartaoPorId(id) {
        return (areaModelo.cartoes || []).find(function (c) { return c.id === id; });
      }
      function areaMudou() {
        gravarRascunho();
        desenharArea();
      }

      /* ---- barra da área ---- */
      function atualizarBarraArea() {
        var barra = document.getElementById('areaBarra');
        if (!barra) return;
        barra.hidden = !editando;
        if (!editando) return;
        var colunas = areaModelo ? areaModelo.colunas : 3;
        Array.prototype.forEach.call(barra.querySelectorAll('[data-area-colunas]'), function (b) {
          b.classList.toggle('ativo', Number(b.dataset.areaColunas) === colunas);
        });
      }
      function montarBarraArea() {
        var secao = areaSecao();
        if (!secao || document.getElementById('areaBarra')) return;
        var grade = areaGrade();
        var barra = document.createElement('div');
        barra.className = 'area-barra';
        barra.id = 'areaBarra';
        barra.hidden = true;
        barra.innerHTML = '<span class="area-nome">Serviços · área livre</span>' +
          '<span class="area-grupo">Colunas' +
            [2, 3, 4].map(function (n) { return '<button type="button" data-area-colunas="' + n + '">' + n + '</button>'; }).join('') +
          '</span>' +
          '<button type="button" data-area-renumerar="1" title="Renumerar 01, 02, 03… na ordem atual">Renumerar</button>' +
          '<button type="button" class="area-novo" data-area-novo="1">' + ic('plus') + 'Cartão</button>';
        grade.parentNode.insertBefore(barra, grade);
      }

      /* ---- ações ---- */
      document.addEventListener('click', function (evento) {
        if (!editando) return;
        var alvo = evento.target.closest && evento.target.closest('[data-area-colunas],[data-area-renumerar],[data-area-novo],[data-area-largura],[data-area-duplicar],[data-area-remover],[data-area-item-novo],[data-area-item-remover]');
        if (!alvo) return;
        evento.preventDefault();
        if (!garantirModelo()) return;
        var d = alvo.dataset;
        guardarDesfazer();
        if (d.areaColunas) {
          areaModelo.colunas = Number(d.areaColunas);
          areaModelo.cartoes.forEach(function (c) { if (c.largura > areaModelo.colunas) c.largura = areaModelo.colunas; });
        } else if (d.areaRenumerar) {
          areaModelo.cartoes.forEach(function (c, i) { c.numero = String(i + 1).padStart(2, '0'); });
          toast('Cartões renumerados na ordem atual.');
        } else if (d.areaNovo) {
          areaModelo.cartoes.push({
            id: novoIdCartao(), largura: 1,
            numero: String(areaModelo.cartoes.length + 1).padStart(2, '0'), sigla: 'NV',
            titulo: 'Novo serviço', texto: 'Descreva aqui o que este serviço entrega.',
            itens: ['Primeiro item']
          });
          toast('Cartão criado. Clique no texto para escrever.');
        } else if (d.areaLargura) {
          var parteL = d.areaLargura.split(':');
          var cL = cartaoPorId(parteL[0]);
          if (cL) cL.largura = Number(parteL[1]);
        } else if (d.areaDuplicar) {
          var cD = cartaoPorId(d.areaDuplicar);
          if (cD) {
            var copia = JSON.parse(JSON.stringify(cD));
            copia.id = novoIdCartao();
            areaModelo.cartoes.splice(areaModelo.cartoes.indexOf(cD) + 1, 0, copia);
          }
        } else if (d.areaRemover) {
          if (areaModelo.cartoes.length < 2) { toast('A área precisa de ao menos um cartão.'); return; }
          areaModelo.cartoes = areaModelo.cartoes.filter(function (c) { return c.id !== d.areaRemover; });
        } else if (d.areaItemNovo) {
          var cI = cartaoPorId(d.areaItemNovo);
          // já há um item vazio no fim: usa ele em vez de criar outro
          if (cI) { cI.itens = cI.itens || []; if (!cI.itens.length || temTextoHtml(cI.itens[cI.itens.length - 1])) cI.itens.push(''); }
        } else if (d.areaItemRemover) {
          var parteR = d.areaItemRemover.split(':');
          var cR = cartaoPorId(parteR[0]);
          if (cR && cR.itens) cR.itens.splice(Number(parteR[1]), 1);
        }
        areaMudou();
        // item novo já abre pronto para escrever (se sair sem escrever, ele some)
        if (d.areaItemNovo && cartaoPorId(d.areaItemNovo)) focarItemArea(d.areaItemNovo, cartaoPorId(d.areaItemNovo).itens.length - 1, false);
      });

      // texto dos campos: escreve direto no modelo
      document.addEventListener('input', function (evento) {
        if (!editando) return;
        var campoEl = evento.target.closest && evento.target.closest('[data-area-campo]');
        if (!campoEl || !garantirModelo()) return;
        var cartao = cartaoPorId(campoEl.dataset.areaCartao);
        if (!cartao) return;
        var nome = campoEl.dataset.areaCampo;
        var valor = sanitizar(campoEl.innerHTML);
        if (nome.indexOf('item:') === 0) cartao.itens[Number(nome.slice(5))] = valor;
        else cartao[nome] = valor;
        gravarRascunho();
      });

      /* ---- itens da lista de um cartão ----
         Enter cria o item seguinte; apagar num item vazio remove o item; um
         item que ficou sem texto some ao sair dele (o losango não fica sozinho). */
      function focarItemArea(id, i, noFim) {
        var alvo = document.querySelector('[data-area-cartao="' + escSel(id) + '"][data-area-campo="item:' + i + '"]');
        if (!alvo) return;
        alvo.focus();
        var faixa = document.createRange();
        faixa.selectNodeContents(alvo);
        faixa.collapse(!noFim);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(faixa);
      }
      document.addEventListener('keydown', function (evento) {
        if (!editando || !evento.target.closest) return;
        var campoEl = evento.target.closest('[data-area-campo^="item:"]');
        if (!campoEl || !garantirModelo()) return;
        var cartao = cartaoPorId(campoEl.dataset.areaCartao);
        if (!cartao || !cartao.itens) return;
        var i = Number(campoEl.dataset.areaCampo.slice(5));
        if (evento.key === 'Enter' && !evento.shiftKey) {
          evento.preventDefault();
          evento.stopImmediatePropagation();
          guardarDesfazer();
          cartao.itens[i] = sanitizar(campoEl.innerHTML);
          cartao.itens.splice(i + 1, 0, '');
          areaMudou();
          focarItemArea(cartao.id, i + 1, false);
        } else if ((evento.key === 'Backspace' || evento.key === 'Delete') && textoVazio(campoEl)) {
          evento.preventDefault();
          evento.stopImmediatePropagation();
          guardarDesfazer();
          cartao.itens.splice(i, 1);
          areaMudou();
          if (cartao.itens.length) focarItemArea(cartao.id, Math.max(0, evento.key === 'Backspace' ? i - 1 : Math.min(i, cartao.itens.length - 1)), evento.key === 'Backspace');
        }
      }, true);
      // apertar o X ou o «+ Item» não tira o foco do texto (senão o item vazio
      // some no meio do clique e o clique cai no botão errado)
      document.addEventListener('mousedown', function (evento) {
        if (editando && evento.target.closest && evento.target.closest('.area-item-x, [data-area-item-novo]')) evento.preventDefault();
      }, true);
      function temTextoHtml(h) { var t = document.createElement('div'); t.innerHTML = h || ''; return !textoVazio(t); }
      document.addEventListener('focusout', function (evento) {
        if (!editando || !evento.target.closest) return;
        var campoEl = evento.target.closest('[data-area-campo^="item:"]');
        if (!campoEl || !textoVazio(campoEl)) return;
        window.setTimeout(function () {
          if (!campoEl.isConnected || !textoVazio(campoEl) || !garantirModelo()) return;
          var cartao = cartaoPorId(campoEl.dataset.areaCartao);
          if (!cartao || !cartao.itens) return;
          guardarDesfazer();
          cartao.itens.splice(Number(campoEl.dataset.areaCampo.slice(5)), 1);
          areaMudou();
          toast('Item vazio removido. Use Desfazer se precisar.');
        }, 0);
      });

      /* ---- arrastar para reordenar ----
         Um só mecanismo para tudo o que se arrasta: cartões de Soluções, itens
         das listas, blocos das seções novas e as próprias seções. Cada coisa
         arrastável diz a que grupo pertence, e só se solta dentro do grupo. */
      var arrasto = null;
      document.addEventListener('mousedown', function (evento) {
        if (!editando || !evento.target.closest) return;
        var alca = evento.target.closest('.area-arrastar, .ed-alca');
        if (!alca) return;
        var dono = alca.closest('[data-arrasta-grupo]');
        if (dono) dono.setAttribute('draggable', 'true');
      }, true);
      function soltarArrastaveis() {
        Array.prototype.forEach.call(document.querySelectorAll('[data-arrasta-grupo][draggable]'), function (el) { el.removeAttribute('draggable'); });
      }
      document.addEventListener('mouseup', function () { if (!arrasto) soltarArrastaveis(); });
      function limparMarcasDeSoltura() {
        Array.prototype.forEach.call(document.querySelectorAll('.arrastando, .solta-antes, .solta-depois, .solta-cima, .solta-baixo'), function (el) {
          el.classList.remove('arrastando', 'solta-antes', 'solta-depois', 'solta-cima', 'solta-baixo');
        });
      }
      function alvoDeSoltura(evento) {
        if (!arrasto || !evento.target.closest) return null;
        var alvo = evento.target.closest('[data-arrasta-grupo="' + arrasto.grupo + '"]');
        if (!alvo || alvo === arrasto.el) return null;
        var caixa = alvo.getBoundingClientRect();
        var pai = alvo.parentElement ? alvo.parentElement.getBoundingClientRect() : caixa;
        var vertical = caixa.width > pai.width * 0.6;
        var antes = vertical ? (evento.clientY - caixa.top) < caixa.height / 2 : (evento.clientX - caixa.left) < caixa.width / 2;
        return { el:alvo, id:alvo.dataset.arrastaId, antes:antes, vertical:vertical };
      }
      document.addEventListener('dragstart', function (evento) {
        if (!editando || !evento.target.closest) return;
        // a alça pode estar na camada de ferramentas, fora do que ela arrasta
        var alca = evento.target.closest('.ed-alca');
        var el = alca && alca._alvo ? alca._alvo : evento.target.closest('[data-arrasta-grupo][draggable]');
        if (!el || !el.dataset.arrastaGrupo) return;
        arrasto = { el:el, grupo:el.dataset.arrastaGrupo, id:el.dataset.arrastaId };
        el.classList.add('arrastando');
        document.body.classList.add('ed-arrastando');
        try {
          evento.dataTransfer.setData('text/plain', arrasto.id);
          evento.dataTransfer.effectAllowed = 'move';
          if (alca && alca._alvo) evento.dataTransfer.setDragImage(el, 24, 24);
        } catch (erro) { /* ignora */ }
      });
      document.addEventListener('dragend', function () {
        arrasto = null;
        document.body.classList.remove('ed-arrastando');
        limparMarcasDeSoltura();
        soltarArrastaveis();
      });
      document.addEventListener('dragover', function (evento) {
        var alvo = alvoDeSoltura(evento);
        if (!alvo) return;
        evento.preventDefault();
        Array.prototype.forEach.call(document.querySelectorAll('.solta-antes, .solta-depois, .solta-cima, .solta-baixo'), function (el) {
          el.classList.remove('solta-antes', 'solta-depois', 'solta-cima', 'solta-baixo');
        });
        alvo.el.classList.add(alvo.vertical ? (alvo.antes ? 'solta-cima' : 'solta-baixo') : (alvo.antes ? 'solta-antes' : 'solta-depois'));
      });
      document.addEventListener('drop', function (evento) {
        var alvo = alvoDeSoltura(evento);
        if (!alvo) return;
        evento.preventDefault();
        var feito = arrasto;
        arrasto = null;
        document.body.classList.remove('ed-arrastando');
        limparMarcasDeSoltura();
        soltarArrastaveis();
        moverNoGrupo(feito.grupo, feito.id, alvo.id, alvo.antes);
      });
      // reposiciona `id` antes ou depois de `destino` numa lista de ids
      function reposicionar(lista, id, destino, antes) {
        var semEle = lista.filter(function (x) { return x !== id; });
        var pos = semEle.indexOf(destino);
        if (pos === -1) return lista;
        semEle.splice(pos + (antes ? 0 : 1), 0, id);
        return semEle;
      }
      function moverNoGrupo(grupo, id, destino, antes) {
        if (grupo === 'area') {
          if (!garantirModelo()) return;
          guardarDesfazer();
          var ids = reposicionar(areaModelo.cartoes.map(function (c) { return c.id; }), id, destino, antes);
          areaModelo.cartoes = ids.map(cartaoPorId);
          areaMudou();
          toast('Cartão movido. Publique para valer no site.');
          return;
        }
        guardarDesfazer();
        if (grupo === 'secoes') {
          layout.secoes.ordem = reposicionar(ordemAtualDasSecoes(), id, destino, antes);
        } else if (grupo.indexOf('lista:') === 0) {
          var lista = garantirLista(grupo.slice(6));
          if (!lista) return;
          lista.itens = reposicionar(lista.itens, id, destino, antes);
        } else if (grupo.indexOf('sl:') === 0) {
          var sec = layout.secoes.novas[grupo.slice(3)];
          if (!sec) return;
          var ordem = reposicionar(sec.blocos.map(function (b) { return b.id; }), id, destino, antes);
          sec.blocos = ordem.map(function (bid) { return sec.blocos.find(function (b) { return b.id === bid; }); });
        } else return;
        estruturaMudou();
        toast('Movido. Publique para valer no site.');
      }

      /* Uma vez fechada por clique fora, a barra só volta quando você mexer de
         novo dentro de um trecho. Sem isso o navegador guarda a seleção antiga
         e qualquer movimento a trazia de volta. */
      /* Depois de fechada por um clique fora, a barra só volta quando você
         mexer de novo no texto: o navegador guarda a seleção antiga e sem isso
         qualquer movimento a trazia de volta. */
      var formatacaoDispensada = false;
      /* A última faixa selecionada dentro de um trecho fica guardada. É ela que
         o seletor de cor usa, então pintar não depende de o texto ainda estar
         selecionado na hora — que é justamente o que a paleta do sistema
         desfaz ao tomar o foco. */
      var ultimaFaixa = null;
      var ultimoBloco = null;

      function dentroDaBarra(el) {
        return Boolean(el && el.closest && el.closest('.cms-format-bar'));
      }
      /* Um ponto único de fechamento, e ele consulta o estado vivo da página em
         vez de um sinalizador: enquanto o foco estiver dentro da própria barra
         é porque o seletor de cor está em uso, e fechar agora mataria o clique
         dele. Assim que o foco sai, ela volta a fechar normalmente — não há
         estado que possa ficar preso. */
      function esconderFormatacao() {
        if (dentroDaBarra(document.activeElement)) return;
        var barra = document.getElementById('cmsFormatBar');
        if (barra) barra.hidden = true;
      }
      function mostrarFormatacao() {
        var barra = document.getElementById('cmsFormatBar');
        if (!barra || !editando || formatacaoDispensada) return;
        // fora da edição da página a barra não tem por que existir
        if (!document.body.classList.contains('cms-editando') || document.body.classList.contains('app-active')) { esconderFormatacao(); return; }
        // foco dentro da própria barra: é o seletor de cor em uso, deixa como está
        if (dentroDaBarra(document.activeElement)) return;
        var sel = window.getSelection();
        var bloco = blocoDaSelecao();
        if (!sel || sel.isCollapsed || !bloco) { esconderFormatacao(); return; }
        var ativo = document.activeElement;
        if (ativo !== bloco && !bloco.contains(ativo)) { esconderFormatacao(); return; }
        var faixa = sel.getRangeAt(0);
        var caixa = faixa.getBoundingClientRect();
        if (!caixa.width && !caixa.height) { esconderFormatacao(); return; }
        ultimaFaixa = faixa.cloneRange();
        ultimoBloco = bloco;
        barra.hidden = false;
        barra.style.top = Math.max(8, caixa.top - barra.offsetHeight - 10) + 'px';
        barra.style.left = Math.max(8, Math.min(window.innerWidth - barra.offsetWidth - 8, caixa.left + caixa.width / 2 - barra.offsetWidth / 2)) + 'px';
        ajustarBotoesFormatacao();
      }
      // negrito e itálico não fazem sentido onde o estilo do site já aplica o efeito:
      // o navegador inverteria a marcação e criaria um estado que não sobrevive à publicação
      function ajustarBotoesFormatacao() {
        var sel = window.getSelection();
        if (!sel.rangeCount) return;
        var no = sel.getRangeAt(0).startContainer;
        var el = no.nodeType === 1 ? no : no.parentElement;
        if (!el) return;
        var bloco = blocoDaSelecao();
        var estilo = window.getComputedStyle(el);
        // negrito vindo da folha de estilo do site x negrito aplicado aqui pelo editor:
        // o primeiro não deve ser mexido, o segundo precisa poder ser desfeito
        var marcaNegrito = el.closest('b, strong');
        var marcaItalico = el.closest('i, em');
        var negritoDoEditor = Boolean(bloco && marcaNegrito && bloco.contains(marcaNegrito));
        var italicoDoEditor = Boolean(bloco && marcaItalico && bloco.contains(marcaItalico));
        var negritoDoSite = parseInt(estilo.fontWeight, 10) >= 700 && !negritoDoEditor;
        var italicoDoSite = estilo.fontStyle === 'italic' && !italicoDoEditor;
        var botaoNegrito = document.getElementById('cmsFmtBold');
        var botaoItalico = document.getElementById('cmsFmtItalic');
        if (botaoNegrito) {
          botaoNegrito.disabled = negritoDoSite;
          botaoNegrito.classList.toggle('ativo', negritoDoEditor);
          botaoNegrito.title = negritoDoSite ? 'Este trecho já é negrito no estilo do site' : (negritoDoEditor ? 'Remover negrito' : 'Negrito');
        }
        if (botaoItalico) {
          botaoItalico.disabled = italicoDoSite;
          botaoItalico.classList.toggle('ativo', italicoDoEditor);
          botaoItalico.title = italicoDoSite ? 'Este trecho já é itálico no estilo do site' : (italicoDoEditor ? 'Remover itálico' : 'Itálico');
        }
      }
      document.addEventListener('selectionchange', function () { if (editando) mostrarFormatacao(); });
      // o foco saiu da barra: agora ela pode se recolher
      document.addEventListener('focusout', function (evento) {
        if (!dentroDaBarra(evento.target)) return;
        window.setTimeout(function () {
          if (!dentroDaBarra(document.activeElement)) esconderFormatacao();
        }, 0);
      }, true);
      window.addEventListener('scroll', function () { if (editando) esconderFormatacao(); }, { passive:true });
      document.addEventListener('mouseup', function () {
        if (!editando) return;
        var sel = window.getSelection();
        if (!sel || sel.isCollapsed) esconderFormatacao();
      });
      document.addEventListener('mousedown', function (evento) {
        if (!evento.target.closest) return;
        if (evento.target.closest('.cms-format-bar, .cms-color-panel, .cms-edit-bar')) return;
        formatacaoDispensada = !evento.target.closest(SEL_CAMPO);
        esconderFormatacao();
      }, true);
      // mexer dentro de um trecho volta a permitir a barra
      document.addEventListener('keydown', function (evento) {
        if (evento.target.closest && evento.target.closest(SEL_CAMPO)) formatacaoDispensada = false;
      }, true);
      // Esc fecha, e voltar ao painel também
      document.addEventListener('keydown', function (evento) { if (evento.key === 'Escape') esconderFormatacao(); });
      ['backToApp', 'appViewSite', 'appLogout'].forEach(function (id) {
        var botao = document.getElementById(id);
        if (botao) botao.addEventListener('click', esconderFormatacao);
      });
      document.addEventListener('focusout', function (evento) {
        if (!editando || !evento.target.closest) return;
        if (evento.target.closest(SEL_CAMPO)) esconderFormatacao();
      });

      function tagDeDestaque(bloco) {
        return bloco && bloco.closest('.hero') && bloco.tagName === 'H1' ? 'span' : 'em';
      }
      function envolverSelecao(tag, classe, cor) {
        var bloco = blocoDaSelecao();
        var sel = window.getSelection();
        if (!bloco || !sel.rangeCount || sel.isCollapsed) return;
        var faixa = sel.getRangeAt(0);
        var marca = document.createElement(tag);
        if (classe) marca.className = classe;
        if (cor) marca.style.color = cor;
        try { faixa.surroundContents(marca); }
        catch (error) { marca.appendChild(faixa.extractContents()); faixa.insertNode(marca); }
        if (cor || /cor-/.test(classe || '')) limparCoresDentro(marca);
        sel.removeAllRanges();
        esconderFormatacao();
        salvarBloco(bloco);
      }
      /* Pinta o trecho e deixa a selecao sobre ele, para dar para continuar
         mexendo na cor sem precisar selecionar de novo. */
      function pintarSelecaoLivre(cor) {
        var faixa = ultimaFaixa;
        var bloco = ultimoBloco;
        if (!faixa || !bloco || !bloco.isConnected) return null;
        // já é um trecho colorido e a seleção cobre ele inteiro: troca a cor
        // em vez de embrulhar de novo, senão as marcações vão se empilhando
        var existente = marcaDeCorQueCobre(faixa);
        if (existente) {
          existente.style.color = cor;
          existente.classList.remove('cor-ouro', 'cor-navy', 'cor-vermelho', 'cor-branco');
          limparCoresDentro(existente);
          salvarBloco(bloco);
          return existente;
        }
        var marca = document.createElement('span');
        marca.style.color = cor;
        try { faixa.surroundContents(marca); }
        catch (erro) { marca.appendChild(faixa.extractContents()); faixa.insertNode(marca); }
        limparCoresDentro(marca);
        ultimaFaixa = document.createRange();
        ultimaFaixa.selectNodeContents(marca);
        salvarBloco(bloco);
        return marca;
      }
      /* A cor aplicada agora vale sobre tudo o que ela envolve: sem isso, uma
         marcação antiga ficava por dentro e, como a de dentro vence no CSS, a
         cor da palavra não mudava por mais que se escolhesse outra. */
      function limparCoresDentro(raiz) {
        Array.prototype.forEach.call(raiz.querySelectorAll('span'), function (span) {
          span.style.removeProperty('color');
          span.classList.remove('cor-ouro', 'cor-navy', 'cor-vermelho', 'cor-branco');
          if (!span.getAttribute('style')) span.removeAttribute('style');
          if (!span.getAttribute('class')) span.removeAttribute('class');
          // sobrou um span sem função nenhuma: fica só o texto
          if (!span.attributes.length) {
            while (span.firstChild) span.parentNode.insertBefore(span.firstChild, span);
            span.parentNode.removeChild(span);
          }
        });
      }
      // devolve o span colorido que contém exatamente a faixa, se houver
      function marcaDeCorQueCobre(faixa) {
        var no = faixa.commonAncestorContainer;
        var el = no.nodeType === 1 ? no : no.parentElement;
        var marca = el && el.closest ? el.closest('span') : null;
        if (marca && (!marca.closest(SEL_CAMPO) || marca.matches(SEL_CAMPO))) marca = null;
        if (!marca) return null;
        var temCor = marca.style.color || /cor-(ouro|navy|vermelho|branco)/.test(marca.className);
        if (!temCor) return null;
        return marca.textContent === faixa.toString() ? marca : null;
      }
      function aplicarDestaque() {
        var bloco = blocoDaSelecao();
        if (bloco) envolverSelecao(tagDeDestaque(bloco));
      }
      function alternarMarcacao(comando) {
        var bloco = blocoDaSelecao();
        var sel = window.getSelection();
        if (!bloco || !sel.rangeCount || sel.isCollapsed) return;
        var botao = document.getElementById(comando === 'bold' ? 'cmsFmtBold' : 'cmsFmtItalic');
        if (botao && botao.disabled) return;
        try { document.execCommand('styleWithCSS', false, false); } catch (error) { /* navegador antigo */ }
        document.execCommand(comando);
        salvarBloco(bloco);
        var viva = window.getSelection();
        if (viva && !viva.isCollapsed) mostrarFormatacao(); else esconderFormatacao();
      }
      function limparFormatacao() {
        var bloco = blocoDaSelecao();
        var sel = window.getSelection();
        if (!bloco || !sel.rangeCount || sel.isCollapsed) return;
        try { document.execCommand('styleWithCSS', false, false); } catch (error) { /* navegador antigo */ }
        document.execCommand('removeFormat');
        if (sel.rangeCount) {
          var faixa = sel.getRangeAt(0);
          Array.prototype.slice.call(bloco.querySelectorAll('em, i, b, strong, span, small, u')).forEach(function (marca) {
            if (!marca.parentNode || !faixa.intersectsNode(marca)) return;
            while (marca.firstChild) marca.parentNode.insertBefore(marca.firstChild, marca);
            marca.remove();
          });
          bloco.normalize();
        }
        salvarBloco(bloco);
        esconderFormatacao();
      }
      function removerDestaque() {
        var bloco = blocoDaSelecao();
        var sel = window.getSelection();
        if (!bloco || !sel.rangeCount) return;
        var no = sel.getRangeAt(0).commonAncestorContainer;
        var el = no.nodeType === 1 ? no : no.parentElement;
        var marca = el.closest('em, i, span, b, strong, small, u');
        if (marca && bloco.contains(marca) && marca !== bloco) {
          while (marca.firstChild) marca.parentNode.insertBefore(marca.firstChild, marca);
          marca.remove();
          bloco.normalize();
        }
        sel.removeAllRanges();
        esconderFormatacao();
        salvarBloco(bloco);
      }

      document.addEventListener('input', function (evento) {
        var bloco = evento.target.closest ? evento.target.closest('[data-cms-inline]') : null;
        if (bloco) registrarAlteracao(bloco.dataset.cmsInline, bloco.innerHTML, true);
      });
      document.addEventListener('keydown', function (evento) {
        var bloco = evento.target.closest ? evento.target.closest(SEL_CAMPO) : null;
        if (!bloco) return;
        if (evento.key === 'Escape') { bloco.blur(); esconderFormatacao(); return; }
        if (evento.key !== 'Enter') return;
        evento.preventDefault();
        if (!document.execCommand('insertLineBreak')) {
          var sel = window.getSelection();
          if (!sel.rangeCount) return;
          var faixa = sel.getRangeAt(0);
          faixa.deleteContents();
          var quebra = document.createElement('br');
          faixa.insertNode(quebra);
          faixa.setStartAfter(quebra);
          faixa.collapse(true);
          sel.removeAllRanges();
          sel.addRange(faixa);
        }
        salvarBloco(bloco);
      });
      document.addEventListener('paste', function (evento) {
        var bloco = evento.target.closest ? evento.target.closest(SEL_CAMPO) : null;
        if (!bloco) return;
        evento.preventDefault();
        var texto = (evento.clipboardData || window.clipboardData).getData('text').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ');
        document.execCommand('insertText', false, texto);
      });
      document.addEventListener('click', function (evento) {
        if (!editando) return;
        if (evento.target.closest && evento.target.closest('.cms-edit-bar, .cms-format-bar')) return;
        var link = evento.target.closest ? evento.target.closest('a[href]') : null;
        if (link) evento.preventDefault();
      }, true);
      document.addEventListener('submit', function (evento) { if (editando) evento.preventDefault(); }, true);

      /* ---------------- imagens ---------------- */
      var temporizadorBotaoImagem = null;
      function posicionarBotaoImagem(alvo) {
        var botao = document.getElementById('cmsImgBtn');
        if (!botao) return;
        clearTimeout(temporizadorBotaoImagem);
        var caixa = alvo.getBoundingClientRect();
        botao.dataset.chave = alvo.dataset.cmsInlineImg;
        botao.hidden = false;
        var largura = botao.offsetWidth || 160;
        var altura = botao.offsetHeight || 36;
        var ALTURA_CABECALHO = 110;   // o cabeçalho fixo cobre o topo da imagem do hero
        var MARGEM = 20;
        var limiteSuperior = Math.max(caixa.top + MARGEM, ALTURA_CABECALHO);
        var base = Math.min(caixa.bottom, window.innerHeight) - altura - MARGEM;
        var topo = Math.max(limiteSuperior, Math.min(base, window.innerHeight - altura - MARGEM));
        var esquerda = Math.min(caixa.right, window.innerWidth) - largura - MARGEM;
        botao.style.top = Math.round(Math.max(MARGEM, topo)) + 'px';
        botao.style.left = Math.round(Math.max(MARGEM, esquerda)) + 'px';
      }
      function agendarOcultarBotaoImagem() {
        clearTimeout(temporizadorBotaoImagem);
        temporizadorBotaoImagem = setTimeout(function () {
          var botao = document.getElementById('cmsImgBtn');
          if (botao) botao.hidden = true;
        }, 1200);
      }
      function abrirSeletorImagem(chave) {
        if (!seletorImagem) {
          seletorImagem = document.createElement('input');
          seletorImagem.type = 'file';
          seletorImagem.accept = 'image/*';
          seletorImagem.style.display = 'none';
          seletorImagem.addEventListener('change', function () {
            var arquivo = seletorImagem.files && seletorImagem.files[0];
            var destino = seletorImagem.dataset.chave;
            seletorImagem.value = '';
            if (arquivo && destino) trocarImagem(destino, arquivo);
          });
          document.body.appendChild(seletorImagem);
        }
        seletorImagem.dataset.chave = chave;
        seletorImagem.click();
      }
      function trocarImagem(chave, arquivo) {
        prepararImagem(arquivo).then(function (resultado) {
          var url = URL.createObjectURL(resultado.blob);
          imagensPendentes[chave] = { blob:resultado.blob, extensao:resultado.extensao, url:url };
          var campo = mapa.imagens[chave];
          if (campo) aplicarImagem(campo, url);
          var vazio = document.querySelector('.profile-photo-placeholder[data-cms-inline-img]');
          if (vazio) vazio.removeAttribute('data-cms-inline-img');
          atualizarBotoes();
          toast('Imagem preparada (' + Math.round(resultado.blob.size / 1024) + ' KB). Use Publicar para enviá-la.');
        }).catch(function (erro) { toast(erro.message); });
      }
      function prepararImagem(file) {
        var LARGURA_MAX = 1920, PNG_DIRETO = 700 * 1024, PNG_LIMITE = 1500 * 1024;
        return new Promise(function (resolve, reject) {
          if (!/^image\//.test(file.type)) { reject(new Error('Selecione um arquivo de imagem.')); return; }
          if (file.type === 'image/svg+xml') { resolve({ blob:file, extensao:'svg' }); return; }
          var url = URL.createObjectURL(file);
          var img = new Image();
          img.onload = function () {
            var ehPng = file.type === 'image/png';
            if (ehPng && img.naturalWidth <= LARGURA_MAX && file.size <= PNG_DIRETO) { URL.revokeObjectURL(url); resolve({ blob:file, extensao:'png' }); return; }
            var escala = Math.min(1, LARGURA_MAX / img.naturalWidth);
            var canvas = document.createElement('canvas');
            canvas.width = Math.round(img.naturalWidth * escala);
            canvas.height = Math.round(img.naturalHeight * escala);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            function comoJpeg() {
              var fundo = document.createElement('canvas');
              fundo.width = canvas.width; fundo.height = canvas.height;
              var fctx = fundo.getContext('2d');
              fctx.fillStyle = '#ffffff';
              fctx.fillRect(0, 0, fundo.width, fundo.height);
              fctx.drawImage(canvas, 0, 0);
              fundo.toBlob(function (blob) {
                URL.revokeObjectURL(url);
                if (blob) resolve({ blob:blob, extensao:'jpg' }); else reject(new Error('Não foi possível processar a imagem.'));
              }, 'image/jpeg', 0.82);
            }
            if (ehPng) {
              canvas.toBlob(function (blob) {
                if (blob && blob.size <= PNG_LIMITE) { URL.revokeObjectURL(url); resolve({ blob:blob, extensao:'png' }); return; }
                comoJpeg();
              }, 'image/png');
            } else comoJpeg();
          };
          img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Arquivo de imagem inválido.')); };
          img.src = url;
        });
      }

      /* =====================================================================
         LAYOUT — estilos, listas, seções e o painel de ajustes
         ---------------------------------------------------------------------
         A página continua sendo o HTML do arquivo. Por cima dele o editor
         guarda só as diferenças (home.json): o estilo de cada texto e imagem,
         quais itens cada lista tem, em que ordem estão as seções e quais
         seções novas existem. Nada aqui posiciona elementos em pixels soltos:
         tudo é ordem, colunas e espaçamento, para o site seguir funcionando
         no celular.
         ===================================================================== */
      var imagensCopiadas = {};   // imagens já publicadas reaproveitadas por itens duplicados

      /* ---------- utilidades ---------- */
      function clonar(obj) { return JSON.parse(JSON.stringify(obj)); }
      function numero(v, min, max, casas) {
        var n = Number(v);
        if (!isFinite(n)) return null;
        n = Math.min(max, Math.max(min, n));
        var f = Math.pow(10, casas == null ? 2 : casas);
        return Math.round(n * f) / f;
      }
      function corValida(c) { return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c); }
      function chaveSegura(k) { return typeof k === 'string' && k.length > 0 && k.length <= 160 && /^[\w.:|~\-]+$/.test(k); }
      function hrefSeguro(h) {
        h = typeof h === 'string' ? h.trim() : '';
        return /^(#[\w-]*|\/(?!\/)[\w\-\/.]*(#[\w-]*)?|https?:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+|tel:[+\d\s().-]+)$/.test(h) ? h : '#contato';
      }
      function escSel(v) { return window.CSS && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&'); }
      function pad2(n) { return String(n).padStart(2, '0'); }

      /* ---------- fontes ---------- */
      var FONTES = [
        { id:'site-serif', nome:'Serifada do site (Cambria)', css:"Cambria, Georgia, 'Times New Roman', serif" },
        { id:'arial', nome:'Arial', css:'Arial, Helvetica, sans-serif' },
        { id:'georgia', nome:'Georgia', css:'Georgia, serif' },
        { id:'segoe', nome:'Segoe UI', css:"'Segoe UI', Roboto, Helvetica, Arial, sans-serif" },
        { id:'trebuchet', nome:'Trebuchet', css:"'Trebuchet MS', Arial, sans-serif" },
        { id:'verdana', nome:'Verdana', css:'Verdana, Arial, sans-serif' },
        { id:'playfair', nome:'Playfair Display', google:'Playfair+Display:ital,wght@0,400;0,700;0,800;1,400', css:"'Playfair Display', Georgia, serif" },
        { id:'merriweather', nome:'Merriweather', google:'Merriweather:ital,wght@0,400;0,700;0,900;1,400', css:"'Merriweather', Georgia, serif" },
        { id:'lora', nome:'Lora', google:'Lora:ital,wght@0,400;0,600;0,700;1,400', css:"'Lora', Georgia, serif" },
        { id:'libre-baskerville', nome:'Libre Baskerville', google:'Libre+Baskerville:ital,wght@0,400;0,700;1,400', css:"'Libre Baskerville', Georgia, serif" },
        { id:'montserrat', nome:'Montserrat', google:'Montserrat:ital,wght@0,400;0,600;0,700;0,800;1,400', css:"'Montserrat', Arial, sans-serif" },
        { id:'inter', nome:'Inter', google:'Inter:wght@400;500;600;700;800', css:"'Inter', Arial, sans-serif" },
        { id:'open-sans', nome:'Open Sans', google:'Open+Sans:ital,wght@0,400;0,600;0,700;0,800;1,400', css:"'Open Sans', Arial, sans-serif" },
        { id:'roboto', nome:'Roboto', google:'Roboto:ital,wght@0,400;0,500;0,700;0,900;1,400', css:"'Roboto', Arial, sans-serif" },
        { id:'oswald', nome:'Oswald', google:'Oswald:wght@400;500;600;700', css:"'Oswald', Arial, sans-serif" }
      ];
      function fontePorId(id) { return FONTES.find(function (f) { return f.id === id; }) || null; }
      function garantirFonte(f) {
        if (!f || !f.google || document.querySelector('link[data-fonte="' + f.id + '"]')) return;
        var link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family=' + f.google + '&display=swap';
        link.setAttribute('data-fonte', f.id);
        document.head.appendChild(link);
      }
      function opcoesDeFonte(atual, rotuloPadrao) {
        return '<option value="">' + rotuloPadrao + '</option>' + FONTES.map(function (f) {
          return '<option value="' + f.id + '"' + (f.id === atual ? ' selected' : '') + '>' + f.nome + '</option>';
        }).join('');
      }
      function raizesDaHomepage() {
        return Array.prototype.slice.call(document.querySelectorAll('body > .utility-bar, body > header.main-header, body > main, body > footer'));
      }
      // fonte dos títulos e do texto valem só para a homepage, nunca para o sistema
      function aplicarFontes() {
        var titulos = fontePorId(layout.fontes.titulos);
        var texto = fontePorId(layout.fontes.texto);
        garantirFonte(titulos);
        garantirFonte(texto);
        raizesDaHomepage().forEach(function (raiz) {
          if (titulos) raiz.style.setProperty('--fonte-titulos', titulos.css); else raiz.style.removeProperty('--fonte-titulos');
          if (texto) raiz.style.fontFamily = texto.css; else raiz.style.removeProperty('font-family');
        });
        var selT = document.getElementById('cmsFonteTitulos');
        var selX = document.getElementById('cmsFonteTexto');
        if (selT) selT.value = layout.fontes.titulos || '';
        if (selX) selX.value = layout.fontes.texto || '';
      }

      /* ---------- estilo de cada texto e imagem ---------- */
      var ESCOLHAS = {
        align:['left','center','right','justify'], peso:['300','400','500','600','700','800','900'],
        caixa:['none','uppercase'], italico:['normal','italic'],
        fit:['contain','cover','fill'], pos:['center','top','bottom','left','right']
      };
      var FAIXAS = {
        tam:[6, 160, 1], lh:[0.7, 3, 2], ls:[-0.1, 0.6, 3], larg:[10, 100, 0], mt:[-80, 300, 0], mb:[-80, 300, 0],
        w:[16, 2000, 0], h:[16, 1500, 0], raio:[0, 50, 0]
      };
      var ORDEM_PROPS = ['align','fonte','tam','peso','caixa','italico','lh','ls','cor','larg','mt','mb','w','h','fit','pos','raio'];
      function limparEstilo(e) {
        var saida = {};
        if (!e || typeof e !== 'object') return saida;
        ORDEM_PROPS.forEach(function (p) {
          var v = e[p];
          if (v === null || v === undefined || v === '') return;
          if (ESCOLHAS[p]) { if (ESCOLHAS[p].indexOf(String(v)) !== -1) saida[p] = String(v); }
          else if (FAIXAS[p]) { var n = numero(v, FAIXAS[p][0], FAIXAS[p][1], FAIXAS[p][2]); if (n !== null) saida[p] = n; }
          else if (p === 'fonte') { if (fontePorId(v)) saida[p] = v; }
          else if (p === 'cor') { if (corValida(v)) saida[p] = v.toLowerCase(); }
        });
        return saida;
      }
      /* Tamanho de letra que acompanha a tela: no computador é o valor escolhido,
         no celular encolhe junto, sem passar de um piso legível. */
      function tamanhoResponsivo(px) {
        var piso = Math.max(Math.round(px * 0.6), Math.min(px, 14));
        return 'clamp(' + piso + 'px, ' + (px / 11.8).toFixed(2) + 'vw, ' + px + 'px)';
      }
      function espacoResponsivo(px) {
        if (px <= 24) return px + 'px';
        return 'clamp(' + Math.round(px * 0.5) + 'px, ' + (px / 14.4).toFixed(2) + 'vw, ' + px + 'px)';
      }
      var PROPS_CSS = ['text-align','font-family','font-size','font-weight','text-transform','font-style','line-height','letter-spacing','color','max-width','margin-top','margin-bottom','width','height','object-fit','object-position','border-radius','display','margin-left','margin-right'];
      function ehImagemDeFundo(el) { return el && el.classList && el.classList.contains('hero-media'); }
      function limparEstiloEl(el) {
        PROPS_CSS.forEach(function (p) { el.style.removeProperty(p); });
        el.removeAttribute('data-ed-estilo');
        if (!el.getAttribute('style')) el.removeAttribute('style');
        var pai = el.parentElement;
        if (pai && pai.hasAttribute('data-ed-alinha')) { pai.style.removeProperty('text-align'); pai.removeAttribute('data-ed-alinha'); }
      }
      function aplicarEstiloEl(el, e) {
        limparEstiloEl(el);
        if (!e || !Object.keys(e).length) return;
        var s = el.style;
        var ehImg = el.tagName === 'IMG';
        if (e.align) {
          s.textAlign = e.align;
          // botão de seção nova: quem alinha é a caixa em volta
          if (el.parentElement && el.parentElement.classList.contains('sl-botao')) { el.parentElement.style.textAlign = e.align; el.parentElement.setAttribute('data-ed-alinha', ''); }
        }
        if (e.fonte) { var f = fontePorId(e.fonte); if (f) { garantirFonte(f); s.fontFamily = f.css; } }
        if (e.tam != null) s.fontSize = tamanhoResponsivo(e.tam);
        if (e.peso) s.fontWeight = e.peso;
        if (e.caixa) s.textTransform = e.caixa;
        if (e.italico) s.fontStyle = e.italico;
        if (e.lh != null) s.lineHeight = String(e.lh);
        if (e.ls != null) s.letterSpacing = e.ls + 'em';
        if (e.cor) s.color = e.cor;
        if (e.larg != null) { s.maxWidth = e.larg + '%'; if (e.align === 'center') { s.marginLeft = 'auto'; s.marginRight = 'auto'; } else if (e.align === 'right') s.marginLeft = 'auto'; }
        if (e.mt != null) s.marginTop = e.mt + 'px';
        if (e.mb != null) s.marginBottom = e.mb + 'px';
        if (ehImg && !ehImagemDeFundo(el)) {
          if (e.w != null) { s.width = e.w + 'px'; s.maxWidth = '100%'; }
          if (e.h != null) s.height = e.h + 'px';
          if (e.raio != null) s.borderRadius = e.raio + '%';
        }
        if (ehImg && e.fit) s.objectFit = e.fit;
        if (ehImg && e.pos) s.objectPosition = e.pos;
        // alinhamento, largura e margens não valem em elemento de linha: vira bloco
        if (!ehImg && (e.align || e.larg != null || e.mt != null || e.mb != null) && window.getComputedStyle(el).display === 'inline') s.display = 'block';
        el.setAttribute('data-ed-estilo', '');
      }
      function elementosDaChave(chave) {
        if (chave.indexOf('srv:') === 0) {
          var partes = chave.slice(4).split(':');
          return document.querySelectorAll('[data-area-cartao="' + escSel(partes[0]) + '"][data-area-campo="' + escSel(partes.slice(1).join(':')) + '"]');
        }
        return document.querySelectorAll('[data-bloco="' + escSel(chave) + '"], img[data-imagem="' + escSel(chave) + '"]');
      }
      function chaveEstiloDe(el) {
        if (!el || !el.dataset) return null;
        if (el.dataset.bloco) return el.dataset.bloco;
        if (el.dataset.areaCampo) return 'srv:' + el.dataset.areaCartao + ':' + el.dataset.areaCampo;
        if (el.tagName === 'IMG' && el.dataset.imagem) return el.dataset.imagem;
        return null;
      }
      function aplicarEstiloChave(chave) {
        Array.prototype.forEach.call(elementosDaChave(chave), function (el) { aplicarEstiloEl(el, layout.estilos[chave]); });
      }
      function aplicarEstilos(raiz) {
        var base = raiz || document;
        Array.prototype.forEach.call(base.querySelectorAll('[data-ed-estilo]'), limparEstiloEl);
        Object.keys(layout.estilos).forEach(function (chave) {
          Array.prototype.forEach.call(elementosDaChave(chave), function (el) {
            if (!raiz || raiz.contains(el)) aplicarEstiloEl(el, layout.estilos[chave]);
          });
        });
      }
      function definirEstilo(chave, prop, valor) {
        if (!chave) return;
        var e = Object.assign({}, layout.estilos[chave] || {});
        if (valor === null || valor === undefined || valor === '') delete e[prop]; else e[prop] = valor;
        e = limparEstilo(e);
        if (Object.keys(e).length) layout.estilos[chave] = e; else delete layout.estilos[chave];
        aplicarEstiloChave(chave);
        gravarRascunho();
        posicionarCamada();
      }

      /* ---------- listas: conjuntos de itens repetidos ---------- */
      var LISTAS = [
        { id:'garantias', grade:'#inicio .hero-assurances', item:'.assurance', nome:'Garantias do topo', colunas:true },
        { id:'credenciais', grade:'.credentials .credential-grid', item:'.credential-item', nome:'Faixa de normas', credencial:true, barraAbaixo:true },
        { id:'perfil', grade:'#empresa .profile-grid', item:'.profile-item', nome:'Cartões do perfil', colunas:true },
        { id:'brasoes', grade:'#municipios .crest-grid', item:'.city-crest', nome:'Brasões dos municípios', colunas:true },
        { id:'etapas', grade:'#metodo .steps', item:'.step', nome:'Etapas do método' },
        { id:'contato', grade:'#contato .contact-details', item:'.contact-detail', nome:'Destaques do contato' }
      ];
      var listaOriginais = {};
      function cfgLista(id) { return LISTAS.find(function (c) { return c.id === id; }); }
      function itensDaGrade(cfg, grade) { return Array.prototype.filter.call(grade.children, function (c) { return c.matches(cfg.item); }); }
      // guarda os itens como vieram do arquivo, antes de qualquer conteúdo publicado
      function capturarListas() {
        LISTAS.forEach(function (cfg) {
          var grade = document.querySelector(cfg.grade);
          if (!grade) return;
          var itens = itensDaGrade(cfg, grade);
          if (!itens.length) return;
          // cada item já nasce identificado: as ferramentas dependem disso mesmo sem redesenho
          itens.forEach(function (n, i) { n.setAttribute('data-lista-item', cfg.id + '|o' + i); });
          listaOriginais[cfg.id] = { grade:grade, ancora:itens[itens.length - 1].nextSibling, itens:itens.map(function (n) { return n.cloneNode(true); }) };
        });
      }
      function normalizarListas(l) {
        var saida = {};
        LISTAS.forEach(function (cfg) {
          var m = l && l[cfg.id];
          if (!m || !Array.isArray(m.itens)) return;
          var vistos = {};
          var itens = m.itens.filter(function (x) {
            if (typeof x !== 'string' || !/^[on]\d{1,4}$/.test(x) || vistos[x]) return false;
            vistos[x] = 1; return true;
          });
          if (!itens.length) return;
          var base = {};
          itens.forEach(function (x) {
            if (x[0] !== 'n') return;
            var b = m.base && m.base[x];
            base[x] = typeof b === 'string' && /^o\d{1,4}$/.test(b) ? b : 'o0';
          });
          var r = { itens:itens, base:base };
          if (cfg.colunas && m.colunas != null) { var c = numero(m.colunas, 1, 6, 0); if (c) r.colunas = c; }
          saida[cfg.id] = r;
        });
        return saida;
      }
      function garantirLista(id) {
        var info = listaOriginais[id];
        if (!info) return null;
        if (!layout.listas[id]) layout.listas[id] = { itens:info.itens.map(function (n, i) { return 'o' + i; }), base:{} };
        return layout.listas[id];
      }
      function sufixoDoItem(listaId, itemId) { return '~' + listaId + '.' + itemId; }
      function rechavear(no, sufixo) {
        [no].concat(Array.prototype.slice.call(no.querySelectorAll('*'))).forEach(function (el) {
          if (el.hasAttribute('data-bloco')) el.setAttribute('data-bloco', el.getAttribute('data-bloco').split('~')[0] + sufixo);
          if (el.hasAttribute('data-imagem')) el.setAttribute('data-imagem', el.getAttribute('data-imagem').split('~')[0] + sufixo);
          if (el.id) el.removeAttribute('id');
        });
      }
      function desenharLista(cfg) {
        var info = listaOriginais[cfg.id];
        if (!info) return;
        var grade = info.grade;
        var modelo = layout.listas[cfg.id];
        itensDaGrade(cfg, grade).forEach(function (n) { n.remove(); });
        var ids = modelo ? modelo.itens : info.itens.map(function (n, i) { return 'o' + i; });
        var ref = info.ancora && info.ancora.parentNode === grade ? info.ancora : null;
        var posicao = 0;
        ids.forEach(function (iid) {
          var origem = iid[0] === 'o' ? iid : (modelo.base[iid] || 'o0');
          var molde = info.itens[Number(origem.slice(1))];
          if (!molde) return;
          var novo = molde.cloneNode(true);
          if (iid[0] === 'n') rechavear(novo, sufixoDoItem(cfg.id, iid));
          novo.setAttribute('data-lista-item', cfg.id + '|' + iid);
          posicao += 1;
          if (novo.hasAttribute('data-number')) novo.setAttribute('data-number', pad2(posicao));
          if (novo.classList.contains('reveal')) novo.classList.add('visible');
          grade.insertBefore(novo, ref);
        });
        // colunas: variáveis lidas pelo CSS, que mantém as regras do celular
        grade.removeAttribute('data-lista-cols');
        grade.removeAttribute('data-lista-n');
        grade.removeAttribute('data-lista-centro');
        ['--lista-cols', '--lista-cols-md', '--lista-n'].forEach(function (v) { grade.style.removeProperty(v); });
        if (cfg.colunas && modelo && modelo.colunas) {
          // nunca mais colunas que itens: coluna sobrando ficaria em branco
          var cols = Math.max(1, Math.min(modelo.colunas, posicao));
          grade.setAttribute('data-lista-cols', '');
          grade.style.setProperty('--lista-cols', cols);
          grade.style.setProperty('--lista-cols-md', Math.min(cols, 2));
          // última linha incompleta fica centralizada (grade com o dobro de trilhas, cada item ocupa duas)
          var resto = posicao % cols;
          if (cols > 1 && posicao > cols && resto) {
            grade.setAttribute('data-lista-centro', '');
            itensDaGrade(cfg, grade).slice(posicao - resto).forEach(function (n, j) {
              n.style.setProperty('--col-ini', (cols - resto) + 1 + 2 * j);
              n.setAttribute('data-col-ini', '');
            });
          }
        }
        if (cfg.credencial && modelo) {
          grade.setAttribute('data-lista-n', '');
          grade.style.setProperty('--lista-n', Math.max(1, posicao));
        }
        if (!grade.getAttribute('style')) grade.removeAttribute('style');
      }
      function chavesDoElemento(el) {
        var chaves = [];
        [el].concat(Array.prototype.slice.call(el.querySelectorAll('[data-bloco],[data-imagem]'))).forEach(function (n) {
          if (n.dataset.bloco) chaves.push({ tipo:'texto', chave:n.dataset.bloco, el:n });
          if (n.dataset.imagem) chaves.push({ tipo:'imagem', chave:n.dataset.imagem, el:n });
        });
        return chaves;
      }
      function itemDaLista(listaId, itemId) { return document.querySelector('[data-lista-item="' + escSel(listaId + '|' + itemId) + '"]'); }
      function proximoId(usados, prefixo) {
        var n = 1;
        while (usados.indexOf(prefixo + n) !== -1) n += 1;
        return prefixo + n;
      }
      // copia texto, imagem e estilo de um elemento para outro com chaves novas
      function copiarConteudo(de, para) {
        chavesDoElemento(de).forEach(function (o, i) {
          var destino = chavesDoElemento(para)[i];
          if (!destino || destino.tipo !== o.tipo) return;
          if (o.tipo === 'texto') alteracoes[destino.chave] = sanitizar(o.el.innerHTML);
          else {
            var url = valorImagem(o.chave);
            if (imagensPendentes[o.chave]) imagensPendentes[destino.chave] = imagensPendentes[o.chave];
            else if (url) imagensCopiadas[destino.chave] = url;
          }
          if (layout.estilos[o.chave]) layout.estilos[destino.chave] = clonar(layout.estilos[o.chave]);
        });
      }
      function duplicarItem(listaId, itemId, silencioso) {
        var lista = garantirLista(listaId);
        if (!lista) return;
        var origemEl = itemDaLista(listaId, itemId);
        var novoId = proximoId(lista.itens, 'n');
        lista.base[novoId] = itemId[0] === 'o' ? itemId : (lista.base[itemId] || 'o0');
        lista.itens.splice(lista.itens.indexOf(itemId) + 1, 0, novoId);
        reconstruir();
        var novoEl = itemDaLista(listaId, novoId);
        if (origemEl && novoEl) {
          copiarConteudo(origemEl, novoEl);
          // número de etapa ("03") segue a posição do item novo ("04")
          var posicao = lista.itens.indexOf(novoId) + 1;
          chavesDoElemento(novoEl).forEach(function (o) {
            if (o.tipo !== 'texto') return;
            var texto = (alteracoes[o.chave] || '').trim();
            if (/^\d{1,2}$/.test(texto)) alteracoes[o.chave] = texto.length === 2 ? pad2(posicao) : String(posicao);
          });
          reconstruir();
        }
        gravarRascunho();
        if (!silencioso) toast('Item duplicado. Clique no texto ou na imagem para trocar.');
      }
      function esquecerChaves(prefixoOuTeste) {
        var teste = typeof prefixoOuTeste === 'function' ? prefixoOuTeste : function (k) { return k.indexOf(prefixoOuTeste) !== -1; };
        [alteracoes, imagensPendentes, imagensCopiadas, layout.estilos].forEach(function (mapaChaves) {
          Object.keys(mapaChaves).forEach(function (k) { if (teste(k)) delete mapaChaves[k]; });
        });
      }
      // um trecho sem nada visível (nem texto, nem imagem)
      function textoVazio(el) {
        return Boolean(el) && !el.querySelector('img') && !(el.textContent || '').replace(/[\s\u00a0\u200b]/g, '');
      }
      /* Item de lista que ficou com todos os textos vazios (e sem imagem) sai da
         lista quando o foco sai dele: antes sobrava o marcador ou a caixa vazia. */
      document.addEventListener('focusout', function (evento) {
        if (!editando || !evento.target.closest) return;
        var campoEl = evento.target.closest('[data-cms-inline]');
        var item = campoEl && campoEl.closest('[data-lista-item]');
        if (!item || !textoVazio(campoEl)) return;
        window.setTimeout(function () {
          if (!item.isConnected || item.contains(document.activeElement)) return;
          var textos = item.querySelectorAll('[data-cms-inline]');
          if (!textos.length || !Array.prototype.every.call(textos, textoVazio) || item.querySelector('img:not([hidden])')) return;
          var partes = item.getAttribute('data-lista-item').split('|');
          var lista = garantirLista(partes[0]);
          if (!lista || lista.itens.length < 2) return;
          guardarDesfazer();
          removerItem(partes[0], partes[1]);
          toast('Item vazio removido. Use Desfazer se precisar.');
        }, 0);
      });
      function removerItem(listaId, itemId) {
        var lista = garantirLista(listaId);
        if (!lista) return;
        if (lista.itens.length < 2) { toast('A lista precisa de ao menos um item.'); return; }
        lista.itens = lista.itens.filter(function (x) { return x !== itemId; });
        if (itemId[0] === 'n') { delete lista.base[itemId]; esquecerChaves(sufixoDoItem(listaId, itemId)); }
        estruturaMudou();
      }
      function moverItem(listaId, itemId, passo) {
        var lista = garantirLista(listaId);
        if (!lista) return;
        var i = lista.itens.indexOf(itemId);
        var j = i + passo;
        if (i === -1 || j < 0 || j >= lista.itens.length) return;
        lista.itens.splice(i, 1);
        lista.itens.splice(j, 0, itemId);
        estruturaMudou();
      }

      /* ---------- seções ---------- */
      var MODELOS = {
        texto: { nome:'Texto', resumo:'Rótulo, título e parágrafo', tema:'claro', colunas:1, blocos:[
          ['rotulo', 'Novo assunto'], ['titulo', 'Um título para esta seção.'],
          ['texto', 'Escreva aqui o texto desta seção. Clique para editar, e use o painel à direita para alinhar, justificar ou mudar a fonte.'] ] },
        'texto-imagem': { nome:'Texto e imagem', resumo:'Duas colunas: texto de um lado, imagem do outro', tema:'papel', colunas:2, blocos:[
          ['rotulo', 'Destaque'], ['imagem', '', { linhas:4 }], ['titulo', 'Título ao lado da imagem.'],
          ['texto', 'Um parágrafo explicando o assunto. A imagem ao lado pode ser trocada e redimensionada.'], ['botao', 'Fale com a WFA', { href:'#contato' }] ] },
        galeria: { nome:'Galeria de imagens', resumo:'Título e uma grade de imagens', tema:'claro', colunas:3, blocos:[
          ['rotulo', 'Galeria', { span:3 }], ['titulo', 'Nossos registros.', { span:3 }], ['imagem', ''], ['imagem', ''], ['imagem', ''] ] },
        cartoes: { nome:'Cartões', resumo:'Título e cartões lado a lado', tema:'cinza', colunas:3, blocos:[
          ['rotulo', 'Diferenciais', { span:3 }], ['titulo', 'Por que escolher a WFA.', { span:3 }],
          ['cartao', ['Primeiro ponto', 'Explique em poucas linhas.']], ['cartao', ['Segundo ponto', 'Explique em poucas linhas.']], ['cartao', ['Terceiro ponto', 'Explique em poucas linhas.']] ] },
        faixa: { nome:'Faixa de destaque', resumo:'Frase de impacto centralizada e botão', tema:'escuro', colunas:1, centralizar:true, blocos:[
          ['titulo', 'Uma frase de impacto para a gestão pública.'], ['texto', 'Um complemento curto para a frase acima.'], ['botao', 'Fale com a WFA', { href:'#contato' }] ] },
        formulario: { nome:'Formulário de contato', resumo:'Título e texto ao lado de um formulário; os pedidos chegam na aba Contatos do sistema', tema:'papel', colunas:2, blocos:[
          ['titulo', 'Fale com a WFA.'], ['formulario', '', { linhas:3 }],
          ['texto', 'Deixe seu nome e um telefone ou e-mail. A equipe da WFA retorna em até um dia útil.'], ['espaco', '', { altura:24 }] ] }
      };
      var TIPOS_BLOCO = {
        rotulo:{ nome:'Rótulo', padrao:'Rótulo' }, titulo:{ nome:'Título', padrao:'Novo título.' }, subtitulo:{ nome:'Subtítulo', padrao:'Subtítulo' },
        texto:{ nome:'Parágrafo', padrao:'Novo parágrafo. Clique para escrever.' }, imagem:{ nome:'Imagem' }, cartao:{ nome:'Cartão', padrao:['Título do cartão', 'Texto do cartão.'] },
        botao:{ nome:'Botão', padrao:'Saiba mais' }, espaco:{ nome:'Espaço' }, formulario:{ nome:'Formulário de contato' }
      };
      var TEMAS = { claro:'Branco', papel:'Areia', cinza:'Cinza', escuro:'Azul escuro' };
      var NOMES_SECAO = { inicio:'Topo do site', credentials:'Faixa de normas', empresa:'A empresa', servicos:'Soluções', noticias:'Notícias', municipios:'Atuação', metodo:'Método', contato:'Contato' };
      var ordemPadrao = [];

      function normalizarBloco(b, colunas) {
        if (!b || typeof b.id !== 'string' || !/^k\d{1,6}$/.test(b.id) || !TIPOS_BLOCO[b.tipo]) return null;
        var r = { id:b.id, tipo:b.tipo };
        var span = numero(b.span, 1, 4, 0); if (span && span > 1) r.span = Math.min(span, colunas || 4);
        var linhas = numero(b.linhas, 1, 6, 0); if (linhas && linhas > 1) r.linhas = linhas;
        if (b.tipo === 'botao') r.href = hrefSeguro(b.href);
        if (b.tipo === 'espaco') r.altura = numero(b.altura, 8, 400, 0) || 48;
        return r;
      }
      function normalizarSecoes(s) {
        var saida = { ordem:[], ocultas:[], fundo:{}, espaco:{}, novas:{} };
        if (!s || typeof s !== 'object') return saida;
        if (s.novas && typeof s.novas === 'object') Object.keys(s.novas).sort().forEach(function (id) {
          var m = s.novas[id];
          if (!/^nova-\d{1,6}$/.test(id) || !m || typeof m !== 'object') return;
          if (m.modelo === 'tela') {
            var tela = normalizarTela(m);
            // uma única tela por seção original
            if (tela.base && Object.keys(saida.novas).some(function (o) { return saida.novas[o].base === tela.base; })) delete tela.base;
            saida.novas[id] = tela;
            return;
          }
          var colunas = numero(m.colunas, 1, 4, 0) || 1;
          saida.novas[id] = {
            modelo: MODELOS[m.modelo] ? m.modelo : 'texto',
            tema: TEMAS[m.tema] ? m.tema : 'claro',
            colunas: colunas,
            blocos: (Array.isArray(m.blocos) ? m.blocos : []).slice(0, 80).map(function (b) { return normalizarBloco(b, colunas); }).filter(Boolean)
          };
        });
        var existe = function (k) { return chaveSegura(k) && (ordemPadrao.indexOf(k) !== -1 || saida.novas[k]); };
        if (Array.isArray(s.ordem)) s.ordem.forEach(function (k) { if (existe(k) && saida.ordem.indexOf(k) === -1) saida.ordem.push(k); });
        if (Array.isArray(s.ocultas)) s.ocultas.forEach(function (k) { if (existe(k) && k !== 'inicio' && saida.ocultas.indexOf(k) === -1) saida.ocultas.push(k); });
        if (s.fundo && typeof s.fundo === 'object') Object.keys(s.fundo).sort().forEach(function (k) { if (existe(k) && k !== 'inicio' && corValida(s.fundo[k])) saida.fundo[k] = s.fundo[k].toLowerCase(); });
        if (s.espaco && typeof s.espaco === 'object') Object.keys(s.espaco).sort().forEach(function (k) {
          var e = s.espaco[k];
          if (!existe(k) || !e) return;
          var r = {};
          var t = numero(e.t, 0, 400, 0), b = numero(e.b, 0, 400, 0);
          if (t !== null) r.t = t;
          if (b !== null) r.b = b;
          if (Object.keys(r).length) saida.espaco[k] = r;
        });
        return saida;
      }
      function normalizarLayout(dados) {
        dados = dados || {};
        var estilos = {};
        if (dados.estilos && typeof dados.estilos === 'object') Object.keys(dados.estilos).sort().forEach(function (k) {
          if (!chaveSegura(k)) return;
          var e = limparEstilo(dados.estilos[k]);
          if (Object.keys(e).length) estilos[k] = e;
        });
        var fontes = {};
        if (dados.fontes && fontePorId(dados.fontes.titulos)) fontes.titulos = dados.fontes.titulos;
        if (dados.fontes && fontePorId(dados.fontes.texto)) fontes.texto = dados.fontes.texto;
        return { estilos:estilos, listas:normalizarListas(dados.listas), secoes:normalizarSecoes(dados.secoes), fontes:fontes, noticias:normalizarNoticias(dados.noticias) };
      }

      // claridade da cor de fundo (0 = preto, 1 = branco), ou null se não for uma cor sólida
      function luzDoFundo(el) {
        var m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?/.exec(window.getComputedStyle(el).backgroundColor || '');
        if (!m || (m[4] != null && Number(m[4]) < 0.5)) return null;
        return (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255;
      }
      function chaveDaSecao(sec) { return sec.getAttribute('data-secao-livre') || sec.getAttribute('data-secao-chave') || sec.id || (sec.className || '').toString().split(' ')[0]; }
      // as seções do arquivo guardam a própria chave: uma tela livre pode herdar o id delas
      function marcarSecoesOriginais() {
        secoesDaPagina().forEach(function (s) {
          if (s.hasAttribute('data-secao-livre') || s.hasAttribute('data-secao-chave')) return;
          s.setAttribute('data-secao-chave', chaveDaSecao(s));
          if (s.id) s.setAttribute('data-id-original', s.id);
        });
      }
      function secoesDaPagina() { return Array.prototype.slice.call(document.querySelectorAll('body > main > section')); }
      function secaoPorChave(k) { return secoesDaPagina().find(function (s) { return chaveDaSecao(s) === k; }) || null; }
      function ordemAtualDasSecoes() { return secoesDaPagina().map(chaveDaSecao); }
      function nomeDaSecao(k) {
        if (NOMES_SECAO[k]) return NOMES_SECAO[k];
        var nova = layout.secoes.novas[k];
        if (nova && nova.modelo === 'tela') return nova.base ? (NOMES_SECAO[nova.base] || nova.base) + ' · livre' : 'Tela livre';
        return nova && MODELOS[nova.modelo] ? 'Seção nova · ' + MODELOS[nova.modelo].nome : k;
      }
      function chaveDoBloco(secId, b) { return 'sec:' + secId + '|' + b.id; }
      function blocoHtml(secId, b, colunas) {
        var k = escapeAttr(chaveDoBloco(secId, b));
        var span = Math.min(b.span || 1, colunas);
        var dentro = '';
        if (b.tipo === 'rotulo') dentro = '<p class="eyebrow" data-bloco="' + k + '"></p>';
        else if (b.tipo === 'titulo') dentro = '<h2 class="section-title" data-bloco="' + k + '"></h2>';
        else if (b.tipo === 'subtitulo') dentro = '<h3 class="sl-subtitulo" data-bloco="' + k + '"></h3>';
        else if (b.tipo === 'texto') dentro = '<p class="sl-texto" data-bloco="' + k + '"></p>';
        else if (b.tipo === 'botao') dentro = '<a class="button-primary" href="' + escapeAttr(hrefSeguro(b.href)) + '" data-bloco="' + k + '"></a>';
        else if (b.tipo === 'cartao') dentro = '<div class="sl-cartao-corpo"><h3 data-bloco="' + k + '|t"></h3><p data-bloco="' + k + '|p"></p></div>';
        else if (b.tipo === 'imagem') dentro = '<img data-imagem="' + k + '" alt="" hidden><div class="sl-img-vazia" data-cms-inline-img="' + k + '"><span>' + ic('image') + 'Escolher imagem</span></div>';
        else if (b.tipo === 'espaco') dentro = '<div class="sl-espaco" style="height:' + (b.altura || 48) + 'px"></div>';
        else if (b.tipo === 'formulario') dentro = formularioHtml();
        return '<div class="sl-bloco sl-' + b.tipo + '" data-sl-bloco="' + escapeAttr(b.id) + '" style="grid-column: span ' + span + (b.linhas > 1 ? '; grid-row: span ' + b.linhas : '') + '">' + dentro + '</div>';
      }
      // mesmos campos dos formulários da homepage; contatos.js liga o envio
      function formularioHtml() {
        return '<form class="contact-form sl-form" data-origem="pagina" novalidate>' +
          '<label>Nome<input name="nome" autocomplete="name" maxlength="120" placeholder="Seu nome"></label>' +
          '<div class="sl-form-par"><label>Telefone<input name="telefone" type="tel" inputmode="tel" autocomplete="tel" maxlength="40" placeholder="(31) 90000-0000"></label>' +
          '<label>E-mail<input name="email" type="email" autocomplete="email" maxlength="160" placeholder="voce@exemplo.com.br"></label></div>' +
          '<label>Motivo do contato<select name="interesse" data-motivos="Selecione o motivo" required><option value="">Selecione o motivo</option></select></label>' +
          '<label>Mensagem<textarea name="mensagem" maxlength="2000" rows="3" placeholder="Conte em poucas linhas como podemos ajudar (opcional)"></textarea></label>' +
          '<input class="campo-isca" name="site" tabindex="-1" autocomplete="off" aria-hidden="true">' +
          '<button type="submit">Enviar <span>↗</span></button><p class="form-aviso" role="status" hidden></p></form>';
      }
      function criarElementoSecao(id, sec) {
        var el = document.createElement('section');
        el.className = 'secao-livre tema-' + sec.tema;
        el.id = id;
        el.setAttribute('data-secao-livre', id);
        el.setAttribute('aria-label', MODELOS[sec.modelo].nome);
        el.innerHTML = '<div class="container sl-grade" style="--sl-cols:' + sec.colunas + '; --sl-cols-md:' + Math.min(sec.colunas, 2) + '">' +
          sec.blocos.map(function (b) { return blocoHtml(id, b, sec.colunas); }).join('') + '</div>';
        return el;
      }
      function desenharSecoes() {
        var main = document.querySelector('body > main');
        if (!main) return;
        devolverPecas();
        Array.prototype.forEach.call(main.querySelectorAll(':scope > section[data-secao-livre]'), function (s) { s.remove(); });
        Array.prototype.forEach.call(main.querySelectorAll(':scope > section[data-secao-chave]'), function (s) {
          s.classList.remove('secao-substituida');
          if (s.getAttribute('data-id-original') && !s.id) s.id = s.getAttribute('data-id-original');
        });
        Object.keys(layout.secoes.novas).forEach(function (id) {
          var nova = layout.secoes.novas[id];
          main.appendChild(nova.modelo === 'tela' ? criarElementoTela(id, nova) : criarElementoSecao(id, nova));
        });
        // ordem: a salva, completada pelo que não constar nela na posição natural
        var porChave = {};
        secoesDaPagina().forEach(function (s) { porChave[chaveDaSecao(s)] = s; });
        var final = layout.secoes.ordem.filter(function (k) { return porChave[k]; });
        ordemPadrao.forEach(function (k, i) {
          if (!porChave[k] || final.indexOf(k) !== -1) return;
          var antes = ordemPadrao[i - 1];
          var pos = antes ? final.indexOf(antes) + 1 : 0;
          final.splice(pos, 0, k);
        });
        Object.keys(layout.secoes.novas).forEach(function (k) { if (final.indexOf(k) === -1) final.push(k); });
        // o topo fica sempre em cima: é nele que o cabeçalho se apoia
        if (final.indexOf('inicio') > 0) { final.splice(final.indexOf('inicio'), 1); final.unshift('inicio'); }
        var topoLivre = telaQueSubstitui('inicio');
        if (topoLivre && final.indexOf(topoLivre) > 0) { final.splice(final.indexOf(topoLivre), 1); final.unshift(topoLivre); }
        final.forEach(function (k) { main.appendChild(porChave[k]); });
        // tela que substitui uma seção do arquivo: herda o id (âncoras do menu) e o original some
        Object.keys(layout.secoes.novas).forEach(function (id) {
          var nova = layout.secoes.novas[id];
          var el = porChave[id];
          if (!el || nova.modelo !== 'tela') return;
          el.id = id;
          var orig = nova.base && porChave[nova.base];
          if (!orig) return;
          orig.classList.add('secao-substituida');
          var idOrig = orig.getAttribute('data-id-original');
          if (idOrig) { orig.removeAttribute('id'); el.id = idOrig; }
        });
        secoesDaPagina().forEach(function (s) {
          var k = chaveDaSecao(s);
          s.classList.toggle('secao-oculta', layout.secoes.ocultas.indexOf(k) !== -1);
          ['background', 'padding-top', 'padding-bottom'].forEach(function (p) { s.style.removeProperty(p); });
          if (ehTela(k)) aplicarFundoTela(s, layout.secoes.novas[k]);
          if (layout.secoes.fundo[k]) s.style.background = layout.secoes.fundo[k];
          // fundo escolhido no editor: as seções que sabem se adaptar (notícias) trocam a cor do
          // texto para continuar legível (claro no fundo escuro, escuro no fundo claro)
          var luz = layout.secoes.fundo[k] ? luzDoFundo(s) : null;
          s.classList.toggle('fundo-escuro', luz !== null && luz < 0.45);
          s.classList.toggle('fundo-claro', luz !== null && luz >= 0.45);
          var esp = layout.secoes.espaco[k];
          if (esp && esp.t != null) s.style.paddingTop = espacoResponsivo(esp.t);
          if (esp && esp.b != null) s.style.paddingBottom = espacoResponsivo(esp.b);
          if (!s.getAttribute('style')) s.removeAttribute('style');
        });
        colocarPecas();
      }
      function criarBloco(sec, tipo, extra) {
        var b = { id:proximoId(sec.blocos.map(function (x) { return x.id; }), 'k'), tipo:tipo };
        Object.assign(b, extra || {});
        return normalizarBloco(b, sec.colunas);
      }
      function textoInicialDoBloco(secId, b, texto) {
        var k = chaveDoBloco(secId, b);
        var padrao = TIPOS_BLOCO[b.tipo].padrao;
        if (b.tipo === 'cartao') {
          var par = Array.isArray(texto) ? texto : padrao;
          alteracoes[k + '|t'] = par[0];
          alteracoes[k + '|p'] = par[1];
        } else if (padrao) alteracoes[k] = texto || padrao;
      }
      function novaSecaoDeModelo(modeloId) {
        var modelo = MODELOS[modeloId];
        if (!modelo) return null;
        var id = proximoId(Object.keys(layout.secoes.novas), 'nova-');
        var sec = { modelo:modeloId, tema:modelo.tema, colunas:modelo.colunas, blocos:[] };
        modelo.blocos.forEach(function (m) {
          var b = criarBloco(sec, m[0], m[2]);
          if (!b) return;
          sec.blocos.push(b);
          textoInicialDoBloco(id, b, m[1]);
          if (modelo.centralizar && b.tipo !== 'imagem' && b.tipo !== 'espaco' && b.tipo !== 'formulario') layout.estilos[chaveDoBloco(id, b)] = { align:'center' };
        });
        layout.secoes.novas[id] = sec;
        return id;
      }
      function criarSecao(modeloId, depoisDe) {
        if (!MODELOS[modeloId]) return;
        guardarDesfazer();
        var id = novaSecaoDeModelo(modeloId);
        var ordem = ordemAtualDasSecoes();
        ordem.splice(depoisDe && ordem.indexOf(depoisDe) !== -1 ? ordem.indexOf(depoisDe) + 1 : ordem.length, 0, id);
        layout.secoes.ordem = ordem;
        estruturaMudou();
        var nova = secaoPorChave(id);
        if (nova) nova.scrollIntoView({ behavior:'smooth', block:'start' });
        selecionar({ tipo:'secao', chave:id });
        toast('Seção criada. Clique nos textos para escrever e use o painel para ajustar.');
      }
      function adicionarBloco(secId, tipo) {
        var sec = layout.secoes.novas[secId];
        if (!sec || !TIPOS_BLOCO[tipo]) return;
        guardarDesfazer();
        var b = criarBloco(sec, tipo, tipo === 'botao' ? { href:'#contato' } : (tipo === 'titulo' || tipo === 'rotulo' ? { span:sec.colunas } : null));
        sec.blocos.push(b);
        textoInicialDoBloco(secId, b);
        estruturaMudou();
        selecionar({ tipo:'bloco', chave:secId + '|' + b.id });
      }
      function duplicarBloco(secId, blocoId) {
        var sec = layout.secoes.novas[secId];
        var b = sec && sec.blocos.find(function (x) { return x.id === blocoId; });
        if (!b) return;
        guardarDesfazer();
        var copia = Object.assign(clonar(b), { id:proximoId(sec.blocos.map(function (x) { return x.id; }), 'k') });
        sec.blocos.splice(sec.blocos.indexOf(b) + 1, 0, copia);
        reconstruir();
        var de = document.querySelector('[data-secao-livre="' + escSel(secId) + '"] [data-sl-bloco="' + escSel(blocoId) + '"]');
        var para = document.querySelector('[data-secao-livre="' + escSel(secId) + '"] [data-sl-bloco="' + escSel(copia.id) + '"]');
        if (de && para) copiarConteudo(de, para);
        estruturaMudou();
      }
      function removerBloco(secId, blocoId) {
        var sec = layout.secoes.novas[secId];
        if (!sec) return;
        guardarDesfazer();
        sec.blocos = sec.blocos.filter(function (x) { return x.id !== blocoId; });
        var prefixo = 'sec:' + secId + '|' + blocoId;
        esquecerChaves(function (k) { return k === prefixo || k.indexOf(prefixo + '|') === 0; });
        if (selecao && selecao.tipo === 'bloco' && selecao.chave === secId + '|' + blocoId) selecao = null;
        estruturaMudou();
      }
      async function excluirSecao(secId) {
        if (!layout.secoes.novas[secId]) return;
        if (!await confirmar('A seção e tudo o que foi escrito nela saem da página. Dá para voltar com Desfazer.', 'Excluir seção', 'Excluir')) return;
        guardarDesfazer();
        delete layout.secoes.novas[secId];
        ['ordem', 'ocultas'].forEach(function (c) { layout.secoes[c] = layout.secoes[c].filter(function (k) { return k !== secId; }); });
        delete layout.secoes.fundo[secId];
        delete layout.secoes.espaco[secId];
        esquecerChaves(function (k) { return k.indexOf('sec:' + secId + '|') === 0; });
        selecionar(null);
        estruturaMudou();
      }
      // para onde a seção iria (índice na ordem atual), ou -1 se não há para onde ir
      function destinoDaSecao(ordem, k, passo) {
        if (ehTopo(k)) return -1;
        var i = ordem.indexOf(k);
        var j = i + passo;
        // seções substituídas por uma tela não contam como vizinhas
        var substituida = function (x) { var el = secaoPorChave(x); return el && el.classList.contains('secao-substituida'); };
        while (j >= 0 && j < ordem.length && substituida(ordem[j])) j += passo;
        if (i === -1 || j < 0 || j >= ordem.length || ehTopo(ordem[j])) return -1;
        return j;
      }
      function podeMoverSecao(k, passo) { return destinoDaSecao(ordemAtualDasSecoes(), k, passo) !== -1; }
      function moverSecao(k, passo) {
        var ordem = ordemAtualDasSecoes();
        var j = destinoDaSecao(ordem, k, passo);
        if (j === -1) return;
        var antes = secaoPorChave(k);
        var topoAntes = antes ? antes.getBoundingClientRect().top : 0;
        guardarDesfazer();
        ordem.splice(ordem.indexOf(k), 1);
        ordem.splice(j, 0, k);
        layout.secoes.ordem = ordem;
        estruturaMudou();
        // a seção continua no mesmo ponto da tela (embaixo do mouse) e as vizinhas trocam de
        // lugar em volta dela: assim fica claro que ela subiu ou desceu, e um novo clique
        // continua movendo a mesma seção
        var s = secaoPorChave(k);
        if (!s) return;
        window.scrollBy({ top:s.getBoundingClientRect().top - topoAntes, left:0, behavior:'instant' });
        posicionarCamada();
        s.classList.remove('ed-secao-movida');
        void s.offsetWidth;
        s.classList.add('ed-secao-movida');
        setTimeout(function () { s.classList.remove('ed-secao-movida'); }, 900);
      }
      function alternarOculta(k) {
        if (ehTopo(k)) return;
        guardarDesfazer();
        var o = layout.secoes.ocultas;
        if (o.indexOf(k) === -1) o.push(k); else layout.secoes.ocultas = o.filter(function (x) { return x !== k; });
        estruturaMudou();
      }

      /* ---------- tela livre: dados e desenho ----------
         Seção em que cada elemento tem posição e tamanho próprios, como numa
         prancheta. No computador a tela acompanha a largura disponível (tudo
         em proporção, com unidades de contêiner); abaixo de 900px os
         elementos se empilham na ordem de leitura, e uma forma que contém
         outros elementos vira a caixa deles. */
      var TIPOS_TELA = {
        titulo:{ nome:'Título', tag:'h2', texto:'Um título para esta ideia.', w:560, s:{ fonte:'titulos', fs:44, fw:'700', lh:1.1, cor:'var(--navy-900)' } },
        subtitulo:{ nome:'Subtítulo', tag:'h3', texto:'Subtítulo', w:420, s:{ fonte:'titulos', fs:26, fw:'700', lh:1.2, cor:'var(--navy-900)' } },
        texto:{ nome:'Texto', tag:'p', texto:'Escreva aqui. Dê dois cliques no texto para editar.', w:460, s:{ fs:17, lh:1.7, cor:'var(--slate)' } },
        rotulo:{ nome:'Rótulo', tag:'p', texto:'Rótulo', w:260, s:{ fs:11, fw:'800', ls:0.16, tt:'uppercase', cor:'var(--gold-500)' } },
        botao:{ nome:'Botão', tag:'a', texto:'Fale com a WFA', w:230, h:52, s:{ fs:12, fw:'800', ls:0.12, tt:'uppercase', al:'center', va:'middle', bg:'var(--gold-500)', cor:'var(--navy-950)', p:[0, 22, 0, 22] } },
        imagem:{ nome:'Imagem', w:420, h:300, s:{ fit:'cover' } },
        forma:{ nome:'Forma', w:320, h:200, s:{ bg:'var(--paper)' } },
        linha:{ nome:'Linha', w:320, h:2, s:{ bg:'var(--gold-500)' } },
        icone:{ nome:'Ícone', w:56, h:56, s:{ cor:'var(--gold-500)' } },
        peca:{ nome:'Parte original' }
      };
      var TIPOS_DE_TEXTO = { titulo:1, subtitulo:1, texto:1, rotulo:1, botao:1 };
      var ICONES = {
        check:'M5 12.5l4.5 4.5L19 7.5', estrela:'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z',
        telefone:'M6.5 3.5h3l1.6 4.2-2 1.3a11 11 0 006 6l1.3-2 4.1 1.6v3a2 2 0 01-2.2 2A16.5 16.5 0 014.5 5.7a2 2 0 012-2.2z',
        email:'M3.5 6h17v12h-17z M3.5 6.5l8.5 6.5 8.5-6.5', local:'M12 21s-6.5-6.1-6.5-11.5a6.5 6.5 0 0113 0C18.5 14.9 12 21 12 21z M12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
        escudo:'M12 3l7.5 3v5.5c0 4.8-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.7-7.5-9.5V6z M8.8 12l2.2 2.2 4.4-4.4', grafico:'M4 20V11 M9.5 20V5 M15 20v-6 M20.5 20V9 M2.5 20.5h19',
        pessoas:'M9 11a3.6 3.6 0 100-7.2A3.6 3.6 0 009 11z M2.8 20v-.7A6.2 6.2 0 0115.2 19.3v.7 M16 4.2a3.4 3.4 0 010 6.6 M21.2 20v-.6a5.6 5.6 0 00-3.6-5.2',
        documento:'M6.5 2.5h8l4.5 4.5v14.5h-12.5z M14 2.5V7h5 M9.5 12.5h6 M9.5 16.5h6', calendario:'M4 5.5h16v15H4z M4 10h16 M8.5 3v4.5 M15.5 3v4.5',
        seta:'M4.5 12h15 M13.5 6l6 6-6 6', aspas:'M6 17c2.2-1 3.5-3 3.5-6V7H5v4h4.5 M14.5 17c2.2-1 3.5-3 3.5-6V7h-4.5v4H18',
        balanca:'M12 3.5v17 M6 20.5h12 M4.5 7h15 M7 7l-3 6.5a3 3 0 006 0z M17 7l-3 6.5a3 3 0 006 0z', predio:'M3 20.5h18 M5 20.5V10 M9.5 20.5V10 M14.5 20.5V10 M19 20.5V10 M2.5 9.5L12 4l9.5 5.5z',
        relogio:'M12 21a9 9 0 100-18 9 9 0 000 18z M12 7.5V12l3 2', lampada:'M9 18h6 M10 21h4 M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0012 3z',
        alvo:'M12 21a9 9 0 100-18 9 9 0 000 18z M12 16.5a4.5 4.5 0 100-9 4.5 4.5 0 000 9z M12 12.5a.5.5 0 100-1 .5.5 0 000 1z', mapa:'M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z M9 4.5v13 M15 6.5v13'
      };
      var NOMES_ICONE = { check:'Confirmado', estrela:'Estrela', telefone:'Telefone', email:'E-mail', local:'Local', escudo:'Escudo', grafico:'Gráfico', pessoas:'Pessoas', documento:'Documento', calendario:'Calendário', seta:'Seta', aspas:'Aspas', balanca:'Balança', predio:'Prédio público', relogio:'Relógio', lampada:'Ideia', alvo:'Alvo', mapa:'Mapa' };
      function iconeSvg(nome) {
        var d = ICONES[nome] || ICONES.check;
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          d.split(' M').map(function (p, i) { return '<path d="' + (i ? 'M' : '') + p + '"/>'; }).join('') + '</svg>';
      }

      /* ---- validação: tudo o que vem do arquivo publicado passa por aqui ---- */
      function corTela(v) {
        if (typeof v !== 'string') return null;
        v = v.trim();
        if (/^#[0-9a-fA-F]{3,8}$/.test(v) || /^var\(--[a-z0-9-]{1,30}\)$/.test(v) || v === 'transparent') return v.toLowerCase();
        if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d{1,4})\s*)?\)$/.test(v)) return v.replace(/\s+/g, '');
        return null;
      }
      function gradienteSeguro(v) {
        if (typeof v !== 'string' || v.length > 600 || /url|expression|[;{}<>\\]/i.test(v)) return null;
        return /^(repeating-)?(linear|radial)-gradient\((?:[^()]|\((?:[^()])*\))*\)$/.test(v.trim()) ? v.trim() : null;
      }
      function caminhoDoSite(u) {
        if (typeof u !== 'string') return null;
        u = u.replace(/^url\(\s*["']?|["']?\s*\)$/g, '');
        try { var a = new URL(u, window.location.href); if (a.origin === window.location.origin) u = a.pathname; } catch (erro) { return null; }
        u = u.replace(/^\/+/, '');
        return /^(conteudo|assets)\/[\w\-./]{1,160}\.(png|jpe?g|webp|svg|gif|avif)$/i.test(u) && u.indexOf('..') === -1 ? u : null;
      }
      function lista4(v, min, max) {
        if (!Array.isArray(v) || v.length !== 4) return null;
        var r = v.map(function (n) { return nv(n, min, max, 0); });
        return r.every(function (n) { return n !== null; }) && r.some(function (n) { return n !== 0; }) ? r : null;
      }
      // recorte de forma (triângulo, losango…): só polígonos em porcentagem
      function clipSeguro(v) {
        if (typeof v !== 'string') return null;
        v = v.trim().replace(/(^|[\s(,])0px/g, '$10');
        return v.length < 400 && /^polygon\((\s*-?[\d.]+%?\s+-?[\d.]+%?\s*,)*\s*-?[\d.]+%?\s+-?[\d.]+%?\s*\)$/.test(v) ? v : null;
      }
      function limparEstiloTela(s) {
        var r = {};
        if (!s || typeof s !== 'object') return r;
        if (s.fonte === 'titulos' || fontePorId(s.fonte)) r.fonte = s.fonte;
        var n;
        if ((n = nv(s.fs, 6, 220, 1)) !== null) r.fs = n;
        if (ESCOLHAS.peso.indexOf(String(s.fw)) !== -1) r.fw = String(s.fw);
        if (s.it === 'italic' || s.it === 'normal') r.it = s.it;
        if (s.tt === 'uppercase' || s.tt === 'none') r.tt = s.tt;
        if ((n = nv(s.lh, 0.6, 4, 2)) !== null) r.lh = n;
        if ((n = nv(s.ls, -0.2, 1, 3)) !== null) r.ls = n;
        if (ESCOLHAS.align.indexOf(s.al) !== -1) r.al = s.al;
        if (s.va === 'middle' || s.va === 'bottom') r.va = s.va;
        var c;
        if ((c = corTela(s.cor))) r.cor = c;
        if ((c = corTela(s.bg))) r.bg = c;
        if ((c = gradienteSeguro(s.grad))) r.grad = c;
        var bw = lista4(s.bw, 0, 30); if (bw) { r.bw = bw; r.bc = corTela(s.bc) || 'var(--line)'; }
        if ((n = nv(s.r, 0, 2000, 0)) !== null && n > 0) r.r = n;
        if (s.circ === true) r.circ = true;
        if ((n = nv(s.sh, 1, 3, 0)) !== null) r.sh = n;
        if ((n = nv(s.op, 0.05, 1, 2)) !== null && n < 1) r.op = n;
        var p = lista4(s.p, 0, 400); if (p) r.p = p;
        if ((n = nv(s.rot, -180, 180, 0)) !== null && n !== 0) r.rot = n;
        if ((c = clipSeguro(s.clip))) r.clip = c;
        if (ESCOLHAS.fit.indexOf(s.fit) !== -1) r.fit = s.fit;
        if (ESCOLHAS.pos.indexOf(s.pos) !== -1) r.pos = s.pos;
        return r;
      }
      var SVG_TAGS = { svg:1, g:1, path:1, circle:1, ellipse:1, rect:1, line:1, polyline:1, polygon:1, defs:1, lineargradient:1, radialgradient:1, stop:1 };
      var SVG_ATRIBUTOS = /^(viewbox|d|cx|cy|r|rx|ry|x|y|x1|y1|x2|y2|width|height|points|fill|stroke|stroke-width|stroke-linecap|stroke-linejoin|stroke-miterlimit|stroke-dasharray|opacity|fill-opacity|stroke-opacity|fill-rule|clip-rule|transform|offset|stop-color|stop-opacity|gradientunits|gradienttransform|id|xmlns|preserveaspectratio)$/;
      function limparSvg(markup) {
        if (typeof markup !== 'string' || markup.length > 20000) return '';
        var doc;
        try { doc = new DOMParser().parseFromString(markup, 'image/svg+xml'); } catch (erro) { return ''; }
        var raiz = doc.documentElement;
        if (!raiz || raiz.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) return '';
        (function limpa(no) {
          Array.prototype.slice.call(no.children).forEach(function (f) {
            if (!SVG_TAGS[f.nodeName.toLowerCase()]) { f.remove(); return; }
            limpa(f);
          });
          Array.prototype.slice.call(no.attributes).forEach(function (a) {
            var nome = a.name.toLowerCase();
            var valor = a.value;
            if (!SVG_ATRIBUTOS.test(nome) || /javascript|expression|[<>]/i.test(valor) || (/url\(/i.test(valor) && !/^url\(#[\w-]+\)$/.test(valor.trim()))) no.removeAttribute(a.name);
          });
        }(raiz));
        raiz.setAttribute('aria-hidden', 'true');
        return new XMLSerializer().serializeToString(raiz);
      }
      function textoSimples(v, max) { return typeof v === 'string' ? v.replace(/[<>]/g, '').slice(0, max || 200) : ''; }
      function normalizarElTela(e) {
        if (!e || typeof e.id !== 'string' || !/^k\d{1,6}$/.test(e.id) || !TIPOS_TELA[e.t]) return null;
        var tipo = TIPOS_TELA[e.t];
        var r = { id:e.id, t:e.t };
        r.x = nv(e.x, -6000, 8000, 0); if (r.x === null) r.x = 0;
        r.y = nv(e.y, -2000, 30000, 0); if (r.y === null) r.y = 0;
        r.w = nv(e.w, 2, 8000, 0) || tipo.w || 200;
        r.h = nv(e.h, 1, 30000, 0) || tipo.h || 40;
        if (e.ha === true) r.ha = true;
        if (e.fb === true) r.fb = true;
        if (e.mob === true || e.mob === false) r.mob = e.mob;
        if (typeof e.tag === 'string' && /^(h1|h2|h3|h4|p|div)$/.test(e.tag)) r.tag = e.tag;
        if (e.t === 'botao') r.href = hrefSeguro(e.href);
        if (e.t === 'imagem' && e.alt) r.alt = textoSimples(e.alt);
        if (e.t === 'icone') {
          if (ICONES[e.ic]) r.ic = e.ic;
          else { var svg = limparSvg(e.svg); if (svg) r.svg = svg; else r.ic = 'check'; }
        }
        if (e.t === 'peca') {
          if (typeof e.peca !== 'string' || !/^[\w-]{1,40}:\d{1,3}(\.\d{1,3}){0,14}$/.test(e.peca)) return null;
          r.peca = e.peca;
        }
        r.s = limparEstiloTela(e.s);
        return r;
      }
      function limparFundoSecao(f) {
        if (!f || typeof f !== 'object') return null;
        var r = {};
        var c = corTela(f.c); if (c) r.c = c;
        if (typeof f.i === 'string' && f.i.length <= 1500) {
          var camadas = dividirCamadas(f.i).map(function (cam) {
            var g = gradienteSeguro(cam); if (g) return g;
            var u = /^url\(/.test(cam) ? caminhoDoSite(cam) : null;
            return u ? 'url("/' + u + '")' : null;
          });
          if (camadas.length && camadas.every(Boolean)) r.i = camadas.join(', ');
        }
        ['s', 'p', 'r'].forEach(function (k) { if (typeof f[k] === 'string' && /^[\w\s.%,-]{1,120}$/.test(f[k])) r[k] = f[k]; });
        return Object.keys(r).length ? r : null;
      }
      // separa camadas de fundo pelas vírgulas de fora dos parênteses
      function dividirCamadas(v) {
        var partes = [], nivel = 0, atual = '';
        for (var i = 0; i < v.length; i += 1) {
          var ch = v[i];
          if (ch === '(') nivel += 1;
          if (ch === ')') nivel -= 1;
          if (ch === ',' && nivel === 0) { partes.push(atual.trim()); atual = ''; } else atual += ch;
        }
        if (atual.trim()) partes.push(atual.trim());
        return partes;
      }
      function normalizarTela(m) {
        var W = nv(m.W, 320, 2400, 0) || 1180;
        var vistos = {};
        var els = (Array.isArray(m.els) ? m.els : []).slice(0, 400).map(normalizarElTela).filter(function (e) {
          if (!e || vistos[e.id]) return false;
          vistos[e.id] = 1; return true;
        });
        var r = { modelo:'tela', tema:TEMAS[m.tema] ? m.tema : 'claro', W:W, H:nv(m.H, 40, 30000, 0) || 480, els:els };
        if (typeof m.base === 'string' && ordemPadrao.indexOf(m.base) !== -1) r.base = m.base;
        var f = limparFundoSecao(m.fundo); if (f) r.fundo = f;
        return r;
      }
      function nv(v, min, max, casas) { return v === null || v === undefined || v === '' || typeof v === 'boolean' ? null : numero(v, min, max, casas); }
      function ehTela(k) { var s = layout.secoes.novas[k]; return Boolean(s && s.modelo === 'tela'); }
      function telaQueSubstitui(base) {
        var achada = null;
        Object.keys(layout.secoes.novas).forEach(function (k) { var s = layout.secoes.novas[k]; if (s.modelo === 'tela' && s.base === base && !achada) achada = k; });
        return achada;
      }
      function ehTopo(k) { return k === 'inicio' || telaQueSubstitui('inicio') === k; }
      function elDaTela(secId, elId) {
        var s = layout.secoes.novas[secId];
        return s && s.els ? s.els.find(function (e) { return e.id === elId; }) || null : null;
      }

      /* ---- desenho ---- */
      var SOMBRAS = { 1:'0 6px 18px rgba(3,16,26,.12)', 2:'0 18px 44px rgba(3,16,26,.2)', 3:'0 30px 70px rgba(3,16,26,.32)' };
      function cssCaixaTela(s) {
        var c = '';
        if (s.bg) c += 'background-color:' + s.bg + ';';
        if (s.grad) c += 'background-image:' + s.grad + ';';
        if (s.bw) c += 'border-style:solid;border-width:' + s.bw.map(function (n) { return n + 'px'; }).join(' ') + ';border-color:' + s.bc + ';';
        if (s.circ) c += 'border-radius:50%;';
        else if (s.r) c += 'border-radius:calc(var(--u) * ' + s.r + ');';
        if (s.sh) c += 'box-shadow:' + SOMBRAS[s.sh] + ';';
        if (s.op != null) c += 'opacity:' + s.op + ';';
        if (s.p) c += 'padding:' + s.p.map(function (n) { return 'calc(var(--u) * ' + n + ')'; }).join(' ') + ';';
        if (s.rot) c += 'transform:rotate(' + s.rot + 'deg);';
        if (s.clip) c += 'clip-path:' + s.clip + ';';
        return c;
      }
      function cssTextoTela(s) {
        var c = '';
        if (s.fonte === 'titulos') c += 'font-family:var(--fonte-titulos);';
        else if (s.fonte) { var f = fontePorId(s.fonte); if (f) { garantirFonte(f); c += 'font-family:' + f.css + ';'; } }
        if (s.fs) c += 'font-size:calc(var(--u) * ' + s.fs + ' * var(--k) + var(--c));';
        if (s.fw) c += 'font-weight:' + s.fw + ';';
        if (s.it) c += 'font-style:' + s.it + ';';
        if (s.tt) c += 'text-transform:' + s.tt + ';';
        if (s.lh) c += 'line-height:' + s.lh + ';';
        if (s.ls != null) c += 'letter-spacing:' + s.ls + 'em;';
        if (s.cor) c += 'color:' + s.cor + ';';
        if (s.al) c += 'text-align:' + s.al + ';';
        if (s.va) c += 'justify-content:' + (s.va === 'middle' ? 'center' : 'flex-end') + ';';
        return c;
      }
      function cobreTela(e, sec) { return (e.t === 'imagem' || e.t === 'forma') && (e.fb || e.w >= sec.W * 0.9) && e.h >= sec.H * 0.8; }
      // no celular, o que estava no meio da tela continua centralizado
      function alinhamentoNoCelular(e, sec) {
        if (TIPOS_DE_TEXTO[e.t] && e.t !== 'botao') return '';
        var centro = e.x + e.w / 2;
        return Math.abs(centro - sec.W / 2) < sec.W * 0.08 ? 'center' : 'flex-start';
      }
      function htmlElTela(secId, sec, e, indice, ehFundo) {
        var k = escapeAttr('sec:' + secId + '|' + e.id);
        var s = e.s || {};
        var classes = 'tela-el tela-' + e.t + (e.ha ? ' tela-auto' : '') + (e.fb ? ' tela-fb' : '') + (cobreTela(e, sec) ? ' tela-cobre' : '') + (ehFundo ? ' tela-fundo' : '') +
          (e.mob === false ? ' tela-sem-mob' : e.mob === true ? ' tela-com-mob' : '');
        var estilo = '--x:' + e.x + ';--y:' + e.y + ';--w:' + e.w + ';--h:' + e.h + ';z-index:' + (indice + 1) + ';' + cssCaixaTela(s) + cssTextoTela(s);
        var ma = alinhamentoNoCelular(e, sec);
        if (ma) estilo += '--ma:' + ma + ';';
        var dentro = '';
        if (TIPOS_DE_TEXTO[e.t]) {
          var tag = e.t === 'botao' ? 'a' : (e.tag || TIPOS_TELA[e.t].tag);
          dentro = '<' + tag + ' class="tela-txt" data-bloco="' + k + '"' + (e.t === 'botao' ? ' href="' + escapeAttr(hrefSeguro(e.href)) + '"' : '') + '></' + tag + '>';
        } else if (e.t === 'imagem') {
          var est = (s.fit ? 'object-fit:' + s.fit + ';' : '') + (s.pos ? 'object-position:' + s.pos + ';' : '');
          dentro = '<img class="tela-img" data-imagem="' + k + '" alt="' + escapeAttr(e.alt || '') + '" hidden' + (est ? ' style="' + est + '"' : '') + '>' +
            '<div class="sl-img-vazia tela-img-vazia" data-cms-inline-img="' + k + '"><span>' + ic('image') + 'Escolher imagem</span></div>';
        } else if (e.t === 'icone') dentro = '<span class="tela-ic">' + (e.svg || iconeSvg(e.ic)) + '</span>';
        else if (e.t === 'peca') dentro = '<div class="tela-pc" data-peca="' + escapeAttr(e.peca) + '"></div>';
        return '<div class="' + classes + '" data-tela-el="' + escapeAttr(e.id) + '" style="' + escapeAttr(estilo) + '">' + dentro + '</div>';
      }
      function caixaDoEl(e, sec) { return e.fb ? { x:0, y:e.y, w:sec.W, h:e.h } : { x:e.x, y:e.y, w:e.w, h:e.h }; }
      function contemCaixa(a, b) { return b.x >= a.x - 3 && b.y >= a.y - 3 && b.x + b.w <= a.x + a.w + 3 && b.y + b.h <= a.y + a.h + 3; }
      /* Ordem de leitura para o celular: formas que estão atrás de outros
         elementos e os contêm viram grupos; depois, cortes em faixas
         (horizontais) e colunas (verticais), recursivamente. */
      function ordemDeLeitura(sec) {
        var nos = sec.els.map(function (e, i) { return { e:e, i:i, c:caixaDoEl(e, sec), filhos:[], pai:null }; });
        nos.forEach(function (n) {
          if (cobreTela(n.e, sec)) return;
          var area = n.c.w * n.c.h;
          nos.forEach(function (m) {
            if (m === n || m.e.t !== 'forma' || m.i > n.i || cobreTela(m.e, sec)) return;
            var am = m.c.w * m.c.h;
            if (am <= area || !contemCaixa(m.c, n.c)) return;
            if (!n.pai || am < n.pai.c.w * n.pai.c.h) n.pai = m;
          });
        });
        nos.forEach(function (n) { if (n.pai) n.pai.filhos.push(n); });
        function agrupar(lista, eixo, tam) {
          var ord = lista.slice().sort(function (a, b) { return a.c[eixo] - b.c[eixo]; });
          var grupos = [[ord[0]]];
          var fim = ord[0].c[eixo] + ord[0].c[tam];
          ord.slice(1).forEach(function (n) {
            if (n.c[eixo] >= fim - 4) { grupos.push([n]); fim = n.c[eixo] + n.c[tam]; }
            else { grupos[grupos.length - 1].push(n); fim = Math.max(fim, n.c[eixo] + n.c[tam]); }
          });
          return grupos;
        }
        function cortar(lista) {
          if (lista.length < 2) return lista;
          var faixas = agrupar(lista, 'y', 'h');
          if (faixas.length > 1) return [].concat.apply([], faixas.map(cortar));
          var colunas = agrupar(lista, 'x', 'w');
          if (colunas.length > 1) return [].concat.apply([], colunas.map(cortar));
          return lista.slice().sort(function (a, b) { return (a.c.y - b.c.y) || (a.c.x - b.c.x); });
        }
        function ordenar(lista) { var r = cortar(lista); r.forEach(function (n) { n.filhos = ordenar(n.filhos); }); return r; }
        var fundos = nos.filter(function (n) { return !n.pai && cobreTela(n.e, sec); });
        return fundos.concat(ordenar(nos.filter(function (n) { return !n.pai && !cobreTela(n.e, sec); })));
      }
      function htmlNoTela(secId, sec, n) {
        if (!n.filhos.length) return htmlElTela(secId, sec, n.e, n.i, false);
        var s = n.e.s || {};
        var vars = (s.bg ? '--g-bg:' + s.bg + ';' : '') + (s.grad ? '--g-bi:' + s.grad + ';' : '') +
          (s.bw ? '--g-bd:' + Math.max.apply(null, s.bw) + 'px solid ' + s.bc + ';' : '') + (s.r || s.circ ? '--g-r:' + (s.circ ? 24 : Math.min(s.r, 40)) + 'px;' : '') +
          (s.sh ? '--g-sh:' + SOMBRAS[s.sh] + ';' : '');
        // forma pequena com algo dentro (o círculo atrás de um ícone): no celular mantém tamanho e formato
        var selo = n.e.w <= 200 && n.e.h <= 200;
        if (selo) vars += '--w:' + n.e.w + ';--h:' + n.e.h + ';--ma:' + alinhamentoNoCelular(n.e, sec) + ';' + (s.circ ? '--g-r:50%;' : '');
        return '<div class="tela-grupo' + (selo ? ' tela-selo' : '') + '" style="' + escapeAttr(vars) + '">' + htmlElTela(secId, sec, n.e, n.i, true) +
          n.filhos.map(function (f) { return htmlNoTela(secId, sec, f); }).join('') + '</div>';
      }
      function criarElementoTela(id, sec) {
        var el = document.createElement('section');
        // no topo, o cabeçalho do site fica por cima: no celular a tela abre espaço para ele
        el.className = 'secao-livre secao-tela tema-' + sec.tema + (sec.base === 'inicio' ? ' tela-no-topo' : '');
        el.setAttribute('data-secao-livre', id);
        el.setAttribute('aria-label', nomeDaSecao(id));
        el.innerHTML = '<div class="tela" style="--tw:' + sec.W + '"><div class="tela-palco" style="--th:' + sec.H + '">' +
          ordemDeLeitura(sec).map(function (n) { return htmlNoTela(id, sec, n); }).join('') + '</div></div>';
        return el;
      }
      function aplicarFundoTela(el, sec) {
        var f = sec.fundo;
        if (!f) return;
        if (f.c) el.style.backgroundColor = f.c;
        if (f.i) el.style.backgroundImage = f.i;
        if (f.s) el.style.backgroundSize = f.s;
        if (f.p) el.style.backgroundPosition = f.p;
        if (f.r) el.style.backgroundRepeat = f.r;
      }

      /* ---- partes originais que não se desmontam (formulário, cartões de Soluções) ----
         O nó vivo sai do lugar e vai para a tela, com tudo o que estava
         ligado a ele; um marcador guarda o lugar para quando ele voltar. */
      var pecas = {};
      function filhosReais(no) {
        return Array.prototype.filter.call(no.children, function (f) { return !f.matches('.area-barra, .ed-ui, script, style, template'); });
      }
      function caminhoDaPeca(no, sec) {
        var indices = [];
        var atual = no;
        while (atual && atual !== sec) {
          var pai = atual.parentElement;
          if (!pai) return null;
          indices.unshift(filhosReais(pai).indexOf(atual));
          atual = pai;
        }
        return atual === sec ? chaveDaSecao(sec) + ':' + indices.join('.') : null;
      }
      function registrarPeca(caminho) {
        if (pecas[caminho]) return pecas[caminho];
        var partes = caminho.split(':');
        var sec = secoesDaPagina().find(function (s) { return s.getAttribute('data-secao-chave') === partes[0]; });
        if (!sec) return null;
        var no = sec;
        partes[1].split('.').forEach(function (i) { no = no ? filhosReais(no)[Number(i)] : null; });
        if (!no || no === sec) return null;
        var marca = document.createComment('peca ' + caminho);
        no.parentNode.insertBefore(marca, no);
        pecas[caminho] = { no:no, marca:marca };
        return pecas[caminho];
      }
      function aoMoverPeca(no) {
        // a barra da área de Soluções acompanha a grade
        var barra = document.getElementById('areaBarra');
        var grade = no.matches('.service-grid') ? no : no.querySelector('.service-grid');
        if (barra && grade && barra.nextElementSibling !== grade) grade.parentNode.insertBefore(barra, grade);
      }
      function devolverPecas() {
        Object.keys(pecas).forEach(function (c) {
          var p = pecas[c];
          if (p.marca.parentNode && p.no.previousSibling !== p.marca) { p.marca.parentNode.insertBefore(p.no, p.marca.nextSibling); aoMoverPeca(p.no); }
        });
      }
      function colocarPecas() {
        Array.prototype.forEach.call(document.querySelectorAll('.tela-pc[data-peca]'), function (alvo) {
          var p = registrarPeca(alvo.getAttribute('data-peca'));
          if (!p) { alvo.innerHTML = '<p class="tela-peca-perdida">Parte original não encontrada.</p>'; return; }
          alvo.appendChild(p.no);
          aoMoverPeca(p.no);
        });
      }

      /* ---------- redesenho ---------- */
      function valorTexto(chave) {
        if (chave in alteracoes) return alteracoes[chave];
        var p = publicado && publicado.blocos && publicado.blocos[chave];
        return p && typeof p.v === 'string' ? p.v : null;
      }
      function valorImagem(chave) {
        if (imagensPendentes[chave]) return imagensPendentes[chave].url;
        if (imagensCopiadas[chave]) return imagensCopiadas[chave];
        return publicado && publicado.imagens && publicado.imagens[chave] ? publicado.imagens[chave] : null;
      }
      function reaplicarValores() {
        Object.keys(mapa.blocos).forEach(function (k) {
          var v = valorTexto(k);
          aplicarBloco(mapa.blocos[k], v !== null ? v : mapa.blocos[k].orig);
        });
        Object.keys(mapa.imagens).forEach(function (k) {
          var u = valorImagem(k);
          if (u) aplicarImagem(mapa.imagens[k], u);
        });
        // o texto alternativo do brasão acompanha o nome do município
        Array.prototype.forEach.call(document.querySelectorAll('.city-crest'), function (c) {
          var img = c.querySelector('img'), nome = c.querySelector('h3');
          if (img && nome && nome.textContent.trim()) img.alt = 'Brasão de ' + nome.textContent.trim();
        });
      }
      function reconstruir() {
        LISTAS.forEach(desenharLista);
        desenharSecoes();
        mapa = mapear();
        reaplicarValores();
        aplicarEstilos();
        if (editando) { marcarEditaveis(); montarFerramentas(); }
      }
      function estruturaMudou() {
        reconstruir();
        gravarRascunho();
        selecionar(selecao);   // os elementos foram recriados: marca de novo o selecionado
      }

      /* ---------- desfazer ---------- */
      var pilhaDesfazer = [];
      function fotografia() { return JSON.stringify({ layout:layout, alteracoes:alteracoes, areaModelo:areaModelo, copiadas:imagensCopiadas }); }
      function guardarDesfazer() {
        var f = fotografia();
        if (pilhaDesfazer[pilhaDesfazer.length - 1] === f) return;
        pilhaDesfazer.push(f);
        if (pilhaDesfazer.length > 60) pilhaDesfazer.shift();
        atualizarDesfazer();
      }
      function desfazer() {
        var f = pilhaDesfazer.pop();
        if (!f) return;
        // se a última foto é igual ao estado atual, volta mais uma
        if (f === fotografia() && pilhaDesfazer.length) f = pilhaDesfazer.pop();
        var d = JSON.parse(f);
        layout = d.layout;
        alteracoes = d.alteracoes;
        areaModelo = d.areaModelo;
        imagensCopiadas = d.copiadas || {};
        if (!layout.noticias) layout.noticias = {};
        reconstruir();
        desenharArea();
        desenharNoticias();
        aplicarFontes();
        gravarRascunho();
        desenharPainel();
        atualizarDesfazer();
        toast('Desfeito.');
      }
      function atualizarDesfazer() {
        var b = document.getElementById('cmsBarUndo');
        if (b) b.disabled = !pilhaDesfazer.length;
      }

      /* ---------- ferramentas sobre a página ----------
         Botões de seção, de lista e de item ficam numa camada à parte, por cima
         da página: nada é inserido dentro das grades, que dependem da ordem dos
         filhos (primeiro, último, par e ímpar) para desenhar bordas. */
      var camada = null;
      var relogioCamada = null;
      var barraItem = null;
      var menuModelos = null;
      function el(tag, classe, html) {
        var n = document.createElement(tag);
        if (classe) n.className = classe;
        if (html != null) n.innerHTML = html;
        return n;
      }
      function botao(rotulo, titulo, acao, arg, classe) {
        return '<button type="button"' + (classe ? ' class="' + classe + '"' : '') + ' title="' + escapeAttr(titulo) + '" aria-label="' + escapeAttr(titulo) + '" data-ed-acao="' + acao + '"' + (arg != null ? ' data-ed-arg="' + escapeAttr(arg) + '"' : '') + '>' + rotulo + '</button>';
      }
      function montarFerramentas() {
        removerFerramentas(true);
        camada = document.getElementById('edCamada');
        if (!camada) { camada = el('div', 'ed-ui ed-camada'); camada.id = 'edCamada'; document.body.appendChild(camada); }
        if (edicaoTexto && !edicaoTexto.isConnected) edicaoTexto = null;
        secoesDaPagina().forEach(function (sec) {
          var k = chaveDaSecao(sec);
          if (sec.classList.contains('secao-substituida')) return;   // original guardado: sem ferramentas
          var oculta = layout.secoes.ocultas.indexOf(k) !== -1;
          var nova = layout.secoes.novas[k];
          var topo = ehTopo(k);
          var tela = Boolean(nova && nova.modelo === 'tela');
          if (!topo) { sec.setAttribute('data-arrasta-grupo', 'secoes'); sec.setAttribute('data-arrasta-id', k); }
          var chip = el('div', 'ed-chip' + (oculta ? ' oculta' : '') + (tela ? ' ed-chip-tela' : ''),
            (!topo ? '<span class="ed-alca" draggable="true" title="Arraste para mudar a seção de lugar">' + ic('grip') + '</span>' : '') +
            '<button type="button" class="ed-chip-nome" data-ed-acao="sel-secao" data-ed-arg="' + escapeAttr(k) + '" title="Ajustar esta seção">' + nomeDaSecao(k) + (oculta ? ' · oculta' : '') + '</button>' +
            (!topo ? '<i class="ed-sep"></i>' + botao(ic('up'), 'Subir a seção', 'secao-subir', k) + botao(ic('down'), 'Descer a seção', 'secao-descer', k) + botao(ic(oculta ? 'eye' : 'eye-off'), oculta ? 'Mostrar a seção' : 'Ocultar a seção dos visitantes', 'secao-ocultar', k) : '') +
            (tela ? botao(ic('plus') + 'Elemento', 'Adicionar texto, imagem, botão, forma ou ícone', 'tela-menu', k, 'ed-mais') : '') +
            (!nova && !SEM_TELA_LIVRE[k] ? botao(ic('move') + 'Tornar livre', 'Converter esta seção em tela livre: tudo passa a mover e redimensionar', 'secao-livre', k) : '') +
            (tela && nova.base ? botao(ic('reset') + 'Original', 'Voltar para a versão original desta seção', 'secao-original', k) : '') +
            '<i class="ed-sep"></i>' + botao(ic('plus') + 'Seção', 'Adicionar uma seção nova logo abaixo desta', 'secao-nova', k, 'ed-mais') +
            (nova && !(tela && nova.base) ? botao(ic('trash'), 'Excluir esta seção', 'secao-excluir', k, 'perigo') : ''));
          if (!topo) {
            var bSubir = chip.querySelector('[data-ed-acao="secao-subir"]'), bDescer = chip.querySelector('[data-ed-acao="secao-descer"]');
            if (bSubir && !podeMoverSecao(k, -1)) { bSubir.disabled = true; bSubir.title = 'Esta seção já está logo abaixo do topo'; }
            if (bDescer && !podeMoverSecao(k, 1)) { bDescer.disabled = true; bDescer.title = 'Esta já é a última seção'; }
          }
          chip._alvo = sec;
          chip._tipo = topo ? 'secao-topo' : 'secao';
          chip.querySelector('.ed-alca') && (chip.querySelector('.ed-alca')._alvo = sec);
          camada.appendChild(chip);
        });
        // página nova ainda vazia: um convite no lugar das seções
        var principal = document.querySelector('body > main');
        if (PAGINA && principal && !secoesDaPagina().length) {
          principal.appendChild(el('div', 'ed-ui ed-pagina-vazia',
            '<p><b>Página em branco.</b> O cabeçalho e o rodapé são os do site. Escolha a primeira seção para começar.</p>' +
            botao(ic('plus') + 'Adicionar seção', 'Escolher um modelo de seção', 'secao-nova', '', 'ed-mais')));
        }
        LISTAS.forEach(function (cfg) {
          var info = listaOriginais[cfg.id];
          if (!info) return;
          // seção convertida em tela livre: a lista original fica guardada, sem barra
          if (info.grade.closest('.secao-substituida') || !info.grade.isConnected) return;
          var itens = itensDaGrade(cfg, info.grade);
          itens.forEach(function (it) {
            var iid = (it.getAttribute('data-lista-item') || '').split('|')[1];
            if (!iid) return;
            it.setAttribute('data-arrasta-grupo', 'lista:' + cfg.id);
            it.setAttribute('data-arrasta-id', iid);
            it.setAttribute('data-ed-item', 'lista|' + cfg.id + '|' + iid);
          });
          var modelo = layout.listas[cfg.id];
          var cols = modelo && modelo.colunas ? modelo.colunas : null;
          var barra = el('div', 'ed-lista-barra',
            '<span class="ed-lista-nome">' + cfg.nome + ' · ' + itens.length + (itens.length === 1 ? ' item' : ' itens') + '</span>' +
            (cfg.colunas ? botao(ic('grid') + arranjoAtual(cfg.id, itens.length), 'Escolher colunas e linhas', 'lista-arranjo-abrir', cfg.id, 'ed-arranjo-botao') : '') +
            botao(ic('plus') + 'Item', 'Adicionar um item no fim (cópia do último)', 'lista-novo', cfg.id, 'ed-mais') +
            (modelo ? botao(ic('reset'), 'Voltar esta lista ao original do site', 'lista-restaurar', cfg.id) : ''));
          barra._alvo = info.grade;
          barra._tipo = cfg.barraAbaixo ? 'lista-abaixo' : 'lista';
          camada.appendChild(barra);
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-secao-livre] [data-sl-bloco]'), function (b) {
          var sid = b.closest('[data-secao-livre]').getAttribute('data-secao-livre');
          b.setAttribute('data-arrasta-grupo', 'sl:' + sid);
          b.setAttribute('data-arrasta-id', b.getAttribute('data-sl-bloco'));
          b.setAttribute('data-ed-item', 'sl|' + sid + '|' + b.getAttribute('data-sl-bloco'));
        });
        barraItem = el('div', 'ed-item-barra');
        barraItem.hidden = true;
        camada.appendChild(barraItem);
        alcaImagem = el('span', 'ed-alca-img');
        alcaImagem.title = 'Arraste para mudar o tamanho (Shift solta a proporção)';
        alcaImagem.hidden = true;
        ligarAlcaImagem(alcaImagem);
        camada.appendChild(alcaImagem);
        montarFerramentasTela();
        posicionarCamada();
        clearInterval(relogioCamada);
        relogioCamada = setInterval(posicionarCamada, 350);
      }
      function removerFerramentas(manterCamada) {
        clearInterval(relogioCamada);
        Array.prototype.forEach.call(document.querySelectorAll('body > main [data-arrasta-grupo], body > main [data-ed-item]'), function (n) {
          if (n.closest('.service-grid')) return;
          n.removeAttribute('data-arrasta-grupo');
          n.removeAttribute('data-arrasta-id');
          n.removeAttribute('data-ed-item');
          n.removeAttribute('draggable');
        });
        var c = document.getElementById('edCamada');
        if (c) { if (manterCamada) c.innerHTML = ''; else c.remove(); }
        Array.prototype.forEach.call(document.querySelectorAll('.ed-pagina-vazia'), function (n) { n.remove(); });
        if (!manterCamada) camada = null;
        barraItem = null;
        menuModelos = null;
        menuArranjo = null;
        moldura = null; barraTela = null; guiaV = null; guiaH = null; menuElementos = null;
      }
      function noDocumento(r) { return { top:r.top + window.scrollY, left:r.left + window.scrollX, bottom:r.bottom + window.scrollY, right:r.right + window.scrollX, width:r.width, height:r.height }; }
      function posicionarCamada() {
        if (!camada || !editando) return;
        Array.prototype.forEach.call(camada.children, function (n) {
          if (!n._alvo || !n._tipo) return;
          if (!n._alvo.isConnected) { n.hidden = true; return; }
          var r = noDocumento(n._alvo.getBoundingClientRect());
          var top = r.top + 10, left = r.left + 10;
          if (n._tipo === 'secao-topo') { top = r.top + 140; left = r.right - n.offsetWidth - 16; }
          // seção baixa (faixa de normas): o selo vai para a direita, longe do texto
          if (n._tipo === 'secao' && r.height < 220) left = r.right - n.offsetWidth - 10;
          if (n._tipo === 'secao' && r.height < 110) top = r.top - n.offsetHeight - 6;
          if (n._tipo === 'lista') { top = r.top - n.offsetHeight - 4; left = r.left; }
          if (n._tipo === 'lista-abaixo') { top = r.bottom + 4; left = r.left; }
          if (n._tipo === 'tela-altura') { n.hidden = telaEmpilhada(n._alvo); top = r.bottom - 8; left = r.left + r.width / 2; }
          n.style.top = Math.round(top) + 'px';
          n.style.left = Math.round(Math.max(4, left)) + 'px';
        });
        // duas seções baixas seguidas (a faixa de notícias e a de normas) deixariam as etiquetas
        // empilhadas no mesmo canto: a de baixo vai para o outro lado, para não clicar na errada
        var anterior = null;
        Array.prototype.forEach.call(camada.children, function (n) {
          if ((n._tipo !== 'secao' && n._tipo !== 'secao-topo') || n.hidden) return;
          if (anterior && n._tipo === 'secao') {
            var perto = n.offsetTop - (anterior.offsetTop + anterior.offsetHeight) < 48;
            var cruza = n.offsetLeft < anterior.offsetLeft + anterior.offsetWidth && anterior.offsetLeft < n.offsetLeft + n.offsetWidth;
            if (perto && cruza) {
              var r = noDocumento(n._alvo.getBoundingClientRect());
              var outroLado = n.offsetLeft > r.left + r.width / 2 ? r.left + 10 : r.right - n.offsetWidth - 10;
              n.style.left = Math.round(Math.max(4, outroLado)) + 'px';
            }
          }
          anterior = n;
        });
        // a barra que fica embaixo de uma lista não pode cobrir a etiqueta da seção seguinte
        var etiquetas = Array.prototype.filter.call(camada.children, function (n) { return n._tipo === 'secao' && !n.hidden; });
        Array.prototype.forEach.call(camada.children, function (n) {
          if (n._tipo !== 'lista-abaixo' || n.hidden) return;
          var t = n.offsetTop, l = n.offsetLeft, w = n.offsetWidth, h = n.offsetHeight;
          etiquetas.forEach(function (c) {
            if (l < c.offsetLeft + c.offsetWidth && c.offsetLeft < l + w && t < c.offsetTop + c.offsetHeight && c.offsetTop < t + h) {
              var lado = c.offsetLeft + c.offsetWidth + 8;
              if (lado + w < document.documentElement.clientWidth - 8) n.style.left = lado + 'px';
              else n.style.top = (c.offsetTop - h - 6) + 'px';
            }
          });
        });
        if (barraItem && !barraItem.hidden && barraItem._alvo) {
          if (!barraItem._alvo.isConnected) barraItem.hidden = true;
          else {
            var ri = noDocumento(barraItem._alvo.getBoundingClientRect());
            barraItem.style.top = Math.round(ri.top + 4) + 'px';
            barraItem.style.left = Math.round(Math.max(4, ri.right - barraItem.offsetWidth - 4)) + 'px';
          }
        }
        posicionarAlcaImagem();
        posicionarMoldura();
        if (menuArranjo && menuArranjo._ancora) {
          if (!menuArranjo._ancora.isConnected) fecharArranjo();
          else {
            var rb = noDocumento(menuArranjo._ancora.getBoundingClientRect());
            menuArranjo.style.top = Math.round(rb.bottom + 6) + 'px';
            menuArranjo.style.left = Math.round(Math.max(4, Math.min(rb.left, document.documentElement.clientWidth - 260))) + 'px';
          }
        }
        if (menuElementos && menuElementos._ancora) {
          if (!menuElementos._ancora.isConnected) { menuElementos.remove(); menuElementos = null; }
          else {
            var rm = noDocumento(menuElementos._ancora.getBoundingClientRect());
            menuElementos.style.top = Math.round(rm.bottom + 6) + 'px';
            menuElementos.style.left = Math.round(Math.max(4, Math.min(rm.left, document.documentElement.clientWidth - 330))) + 'px';
          }
        }
        if (menuModelos && menuModelos._ancora && menuModelos._ancora.isConnected) {
          var ra = noDocumento(menuModelos._ancora.getBoundingClientRect());
          menuModelos.style.top = Math.round(ra.bottom + 6) + 'px';
          menuModelos.style.left = Math.round(Math.max(4, Math.min(ra.left, document.documentElement.clientWidth - 300))) + 'px';
        }
      }
      window.addEventListener('resize', posicionarCamada);

      /* barra que acompanha o item sob o mouse */
      var temporizadorBarraItem = null;
      function mostrarBarraItem(item) {
        if (!barraItem) return;
        clearTimeout(temporizadorBarraItem);
        if (barraItem._alvo === item && !barraItem.hidden) return;
        var partes = item.getAttribute('data-ed-item').split('|');
        var ehBloco = partes[0] === 'sl';
        var arg = partes[1] + '|' + partes[2];
        barraItem.innerHTML = '<span class="ed-alca" draggable="true" title="Arraste para mudar a ordem">' + ic('grip') + '</span>' +
          botao(ic('copy'), 'Duplicar', ehBloco ? 'bloco-duplicar' : 'item-duplicar', arg) +
          (ehBloco ? botao(ic('settings'), 'Ajustes deste bloco', 'bloco-ajustes', arg) : botao(ic('left'), 'Mover para antes', 'item-antes', arg) + botao(ic('right'), 'Mover para depois', 'item-depois', arg)) +
          botao(ic('trash'), 'Remover', ehBloco ? 'bloco-remover' : 'item-remover', arg, 'perigo');
        barraItem.querySelector('.ed-alca')._alvo = item;
        barraItem._alvo = item;
        barraItem.hidden = false;
        posicionarCamada();
      }
      function agendarOcultarBarraItem() {
        clearTimeout(temporizadorBarraItem);
        temporizadorBarraItem = setTimeout(function () { if (barraItem) { barraItem.hidden = true; barraItem._alvo = null; } }, 500);
      }
      // com o mouse na etiqueta de uma seção, a seção que ela controla fica contornada
      var secaoApontada = null;
      document.addEventListener('mouseover', function (evento) {
        if (!editando || !evento.target.closest) return;
        var chip = evento.target.closest('.ed-chip');
        var alvo = chip && chip._alvo && (chip._tipo === 'secao' || chip._tipo === 'secao-topo') ? chip._alvo : null;
        if (alvo === secaoApontada) return;
        if (secaoApontada) secaoApontada.classList.remove('ed-secao-apontada');
        secaoApontada = alvo;
        if (alvo) alvo.classList.add('ed-secao-apontada');
      });
      document.addEventListener('mouseover', function (evento) {
        if (!editando || !barraItem || !evento.target.closest || document.body.classList.contains('ed-arrastando')) return;
        if (evento.target.closest('.ed-item-barra')) { clearTimeout(temporizadorBarraItem); return; }
        var item = evento.target.closest('[data-ed-item]');
        if (item) mostrarBarraItem(item); else agendarOcultarBarraItem();
      });

      /* colunas × linhas de uma lista */
      var menuArranjo = null;
      function arranjoAtual(listaId, n) {
        var info = listaOriginais[listaId];
        var modelo = layout.listas[listaId];
        var cols = modelo && modelo.colunas ? modelo.colunas : (info ? colunasNaTela(info.grade) : 1);
        cols = Math.max(1, Math.min(cols, n));
        return cols + ' × ' + Math.ceil(n / cols);
      }
      function fecharArranjo() { if (menuArranjo) { menuArranjo.remove(); menuArranjo = null; } }
      function abrirArranjo(ancora, listaId) {
        if (!camada) return;
        fecharArranjo();
        if (menuModelos) { menuModelos.remove(); menuModelos = null; }
        var info = listaOriginais[listaId];
        var n = itensDaGrade(cfgLista(listaId), info.grade).length;
        var atual = arranjoAtual(listaId, n).split(' × ').map(Number);
        var celulas = '';
        for (var r = 1; r <= 4; r += 1) for (var c = 1; c <= 6; c += 1) {
          celulas += '<button type="button" data-ed-acao="lista-arranjo" data-ed-arg="' + listaId + '|' + c + '|' + r + '" data-c="' + c + '" data-r="' + r + '"' +
            (c <= atual[0] && r <= atual[1] ? ' class="atual"' : '') + ' aria-label="' + c + ' colunas e ' + r + ' linhas"></button>';
        }
        var so = '';
        for (var k = 1; k <= Math.min(6, n); k += 1) so += botao(String(k), k + (k === 1 ? ' coluna' : ' colunas') + ', mantendo os ' + n + ' itens', 'lista-cols', listaId + '|' + k, k === atual[0] ? 'ativo' : '');
        menuArranjo = el('div', 'ed-arranjo',
          '<p class="ed-arranjo-titulo">Colunas × linhas</p>' +
          '<div class="ed-arranjo-grade">' + celulas + '</div>' +
          '<p class="ed-arranjo-legenda">' + atual[0] + ' × ' + atual[1] + ' · ' + n + (n === 1 ? ' item' : ' itens') + '</p>' +
          '<p class="ed-arranjo-sub">Clique num quadrado: a lista fica com esse número de itens (copia o último ou tira do fim).</p>' +
          '<div class="ed-arranjo-so"><span>Só colunas, mantendo os ' + n + ' itens</span><div>' + so + '</div></div>');
        menuArranjo._ancora = ancora;
        menuArranjo._n = n;
        menuArranjo.addEventListener('mouseover', function (evento) {
          var cel = evento.target.closest('[data-c]');
          if (!cel) return;
          var c = Number(cel.getAttribute('data-c')), r = Number(cel.getAttribute('data-r'));
          Array.prototype.forEach.call(menuArranjo.querySelectorAll('[data-c]'), function (x) {
            x.classList.toggle('marcado', Number(x.getAttribute('data-c')) <= c && Number(x.getAttribute('data-r')) <= r);
          });
          menuArranjo.querySelector('.ed-arranjo-legenda').textContent = c + ' × ' + r + ' · ' + (c * r) + ' itens' + (c * r > menuArranjo._n ? ' (+' + (c * r - menuArranjo._n) + ')' : c * r < menuArranjo._n ? ' (−' + (menuArranjo._n - c * r) + ')' : '');
        });
        camada.appendChild(menuArranjo);
        posicionarCamada();
      }
      function definirArranjo(listaId, cols, linhas) {
        var lista = garantirLista(listaId);
        if (!lista) return;
        guardarDesfazer();
        var alvo = cols * linhas;
        var removidos = 0;
        while (lista.itens.length > alvo && lista.itens.length > 1) {
          var tirar = lista.itens[lista.itens.length - 1];
          lista.itens.pop();
          removidos += 1;
          if (tirar[0] === 'n') { delete lista.base[tirar]; esquecerChaves(sufixoDoItem(listaId, tirar)); }
        }
        lista.colunas = cols;
        estruturaMudou();
        while (lista.itens.length < alvo) duplicarItem(listaId, lista.itens[lista.itens.length - 1], true);
        estruturaMudou();
        toast(removidos ? 'Lista com ' + cols + ' × ' + linhas + '. Saíram ' + removidos + ' itens do fim: use Desfazer se precisar.' : 'Lista com ' + cols + ' × ' + linhas + '. Os itens novos são cópias: clique para trocar texto e imagem.');
      }

      /* menu de modelos para seção nova */
      function abrirMenuModelos(ancora, depoisDe) {
        if (!camada) return;
        if (menuModelos) menuModelos.remove();
        menuModelos = el('div', 'ed-menu-modelos',
          '<p>Escolha um modelo para a seção nova</p>' + Object.keys(MODELOS).map(function (id) {
            return '<button type="button" data-ed-acao="modelo" data-ed-arg="' + id + '|' + escapeAttr(depoisDe) + '"><b>' + MODELOS[id].nome + '</b><small>' + MODELOS[id].resumo + '</small></button>';
          }).join('') + botao('Cancelar', 'Fechar', 'menu-fechar', null, 'ed-menu-cancelar'));
        menuModelos._ancora = ancora;
        camada.appendChild(menuModelos);
        posicionarCamada();
      }

      /* alça de redimensionar imagem */
      var alcaImagem = null;
      function imagemSelecionada() {
        if (!selecao || selecao.tipo !== 'imagem') return null;
        var img = document.querySelector('img[data-imagem="' + escSel(selecao.chave) + '"]');
        return img && !img.hidden && !ehImagemDeFundo(img) ? img : null;
      }
      function posicionarAlcaImagem() {
        if (!alcaImagem) return;
        var img = imagemSelecionada();
        if (!img) { alcaImagem.hidden = true; return; }
        var r = noDocumento(img.getBoundingClientRect());
        alcaImagem.hidden = false;
        alcaImagem.style.top = Math.round(r.bottom - 9) + 'px';
        alcaImagem.style.left = Math.round(r.right - 9) + 'px';
      }
      function ligarAlcaImagem(alca) {
        var inicio = null;
        alca.addEventListener('pointerdown', function (evento) {
          var img = imagemSelecionada();
          if (!img) return;
          evento.preventDefault();
          guardarDesfazer();
          var r = img.getBoundingClientRect();
          inicio = { x:evento.clientX, y:evento.clientY, w:r.width, h:r.height, img:img };
          try { alca.setPointerCapture(evento.pointerId); } catch (erro) { /* ignora */ }
        });
        alca.addEventListener('pointermove', function (evento) {
          if (!inicio) return;
          var w = Math.max(16, inicio.w + (evento.clientX - inicio.x));
          var h = evento.shiftKey ? Math.max(16, inicio.h + (evento.clientY - inicio.y)) : inicio.h * w / inicio.w;
          var e = Object.assign({}, layout.estilos[selecao.chave] || {}, { w:Math.round(w), h:Math.round(h) });
          layout.estilos[selecao.chave] = limparEstilo(e);
          aplicarEstiloChave(selecao.chave);
          posicionarCamada();
        });
        function fim() {
          if (!inicio) return;
          inicio = null;
          gravarRascunho();
          desenharPainel();
        }
        alca.addEventListener('pointerup', fim);
        alca.addEventListener('pointercancel', fim);
      }

      /* ---------- tela livre: edição ----------
         Clique seleciona, arrastar move, as alças redimensionam (com guias
         que encaixam nas bordas e centros), dois cliques editam o texto. */
      var moldura = null, barraTela = null, guiaV = null, guiaH = null, gesto = null, edicaoTexto = null, teclaMovendo = false;
      var ALCAS = { nw:[0, 0], n:[50, 0], ne:[100, 0], e:[100, 50], se:[100, 100], s:[50, 100], sw:[0, 100], w:[0, 50] };
      function ehTextoTela(e) { return Boolean(e && TIPOS_DE_TEXTO[e.t]); }
      function domDaTela(secId, elId) { return document.querySelector('[data-secao-livre="' + escSel(secId) + '"] [data-tela-el="' + escSel(elId) + '"]'); }
      function palcoDe(secId) { return document.querySelector('[data-secao-livre="' + escSel(secId) + '"] .tela-palco'); }
      function telaEmpilhada(palco) { return Boolean(palco) && window.getComputedStyle(palco).getPropertyValue('--empilhada').trim() === '1'; }
      function escalaDe(palco, sec) { return palco.getBoundingClientRect().width / sec.W || 1; }
      function selecaoTela() {
        if (!selecao || selecao.tipo !== 'tela') return null;
        var p = selecao.chave.split('|');
        var e = elDaTela(p[0], p[1]);
        return e ? { secId:p[0], sec:layout.secoes.novas[p[0]], e:e, dom:domDaTela(p[0], p[1]), chave:'sec:' + p[0] + '|' + p[1] } : null;
      }
      function nomeDoElTela(e) {
        if (e.t === 'forma') return e.s && e.s.circ ? 'Círculo' : 'Forma';
        return TIPOS_TELA[e.t].nome;
      }
      function atualizarDomTela(dom, e) {
        if (!dom) return;
        dom.style.setProperty('--x', e.x);
        dom.style.setProperty('--y', e.y);
        dom.style.setProperty('--w', e.w);
        dom.style.setProperty('--h', e.h);
      }
      function travarTextosTela() {
        Array.prototype.forEach.call(document.querySelectorAll('.tela-el .tela-txt[data-cms-inline]'), function (t) {
          if (!edicaoTexto || !edicaoTexto.contains(t)) t.setAttribute('contenteditable', 'false');
        });
      }
      function medirAlturaTexto(dom, e, sec) {
        var palco = dom && dom.closest('.tela-palco');
        if (!palco || telaEmpilhada(palco)) return;
        var h = Math.round(dom.getBoundingClientRect().height / escalaDe(palco, sec));
        if (h > 0) e.h = h;
      }
      function iniciarEdicaoTexto(dom, evento) {
        var txt = dom && dom.querySelector('.tela-txt');
        if (!txt) return;
        if (edicaoTexto && edicaoTexto !== dom) terminarEdicaoTexto();
        edicaoTexto = dom;
        dom.classList.add('tela-editando');
        txt.setAttribute('contenteditable', 'true');
        txt.focus();
        var sel = window.getSelection();
        var faixa = null;
        if (evento && document.caretRangeFromPoint) faixa = document.caretRangeFromPoint(evento.clientX, evento.clientY);
        if (!faixa || !txt.contains(faixa.startContainer)) { faixa = document.createRange(); faixa.selectNodeContents(txt); faixa.collapse(false); }
        sel.removeAllRanges();
        sel.addRange(faixa);
        desenharBarraTela();
      }
      function terminarEdicaoTexto() {
        var dom = edicaoTexto;
        if (!dom) return;
        edicaoTexto = null;
        dom.classList.remove('tela-editando');
        var txt = dom.querySelector('.tela-txt');
        if (txt) txt.setAttribute('contenteditable', 'false');
        // o texto pode ter crescido: a altura guardada acompanha (ordem do celular depende dela)
        var secEl = dom.closest('[data-secao-livre]');
        var secId = secEl && secEl.getAttribute('data-secao-livre');
        var e = secId && elDaTela(secId, dom.getAttribute('data-tela-el'));
        // texto apagado por inteiro: o elemento sai da tela em vez de virar uma caixa vazia
        if (e && TIPOS_DE_TEXTO[e.t] && txt && textoVazio(txt)) {
          window.setTimeout(function () {
            var sec = layout.secoes.novas[secId];
            if (!sec || sec.els.indexOf(e) === -1) return;
            guardarDesfazer();
            sec.els = sec.els.filter(function (x) { return x !== e; });
            var k = 'sec:' + secId + '|' + e.id;
            esquecerChaves(function (x) { return x === k; });
            if (selecao && selecao.tipo === 'tela' && selecao.chave === secId + '|' + e.id) selecionar(null);
            estruturaMudou();
            toast('Texto vazio removido. Use Desfazer se precisar.');
          }, 0);
          desenharBarraTela();
          return;
        }
        if (e && e.ha) { medirAlturaTexto(dom, e, layout.secoes.novas[secId]); gravarRascunho(); }
        desenharBarraTela();
      }

      /* moldura, barra e guias moram na camada de ferramentas */
      function montarFerramentasTela() {
        moldura = el('div', 'ed-moldura', Object.keys(ALCAS).map(function (a) {
          return '<span class="ed-pega" data-alca="' + a + '" style="left:' + ALCAS[a][0] + '%;top:' + ALCAS[a][1] + '%"></span>';
        }).join('') + '<span class="ed-moldura-mover" title="Arraste para mover">' + ic('move') + '<b></b></span><span class="ed-moldura-medida"></span>');
        moldura.hidden = true;
        camada.appendChild(moldura);
        barraTela = el('div', 'ed-tela-barra');
        barraTela.hidden = true;
        camada.appendChild(barraTela);
        guiaV = el('div', 'ed-guia v'); guiaV.hidden = true; camada.appendChild(guiaV);
        guiaH = el('div', 'ed-guia h'); guiaH.hidden = true; camada.appendChild(guiaH);
        Object.keys(layout.secoes.novas).forEach(function (id) {
          if (!ehTela(id)) return;
          var palco = palcoDe(id);
          if (!palco) return;
          var a = el('div', 'ed-tela-altura', ic('height') + 'Altura da seção');
          a.title = 'Arraste para mudar a altura da seção';
          a._alvo = palco;
          a._tipo = 'tela-altura';
          a._secId = id;
          camada.appendChild(a);
        });
        travarTextosTela();
        desenharBarraTela();
      }
      function desenharBarraTela() {
        if (!barraTela) return;
        var st = selecaoTela();
        if (!st) { barraTela.hidden = true; barraTela.innerHTML = ''; return; }
        var arg = st.secId + '|' + st.e.id;
        barraTela.innerHTML =
          (ehTextoTela(st.e) && !edicaoTexto ? botao(ic('edit') + 'Editar texto', 'Editar o texto (ou dois cliques nele)', 'tela-editar', arg) : '') +
          (st.e.t === 'imagem' ? botao(ic('image') + 'Trocar imagem', 'Escolher outra imagem do computador', 'tela-imagem', arg) : '') +
          (st.e.t !== 'peca' ? botao(ic('copy'), 'Duplicar (Ctrl+D)', 'tela-duplicar', arg) : '') +
          botao(ic('front'), 'Trazer uma camada para a frente', 'tela-frente', arg) +
          botao(ic('back'), 'Enviar uma camada para trás', 'tela-tras', arg) +
          botao(ic('trash'), 'Excluir (tecla Delete)', 'tela-remover', arg, 'perigo');
        barraTela.hidden = false;
      }
      function posicionarMoldura() {
        if (!moldura) return;
        var st = selecaoTela();
        var palco = st && st.dom && st.dom.closest('.tela-palco');
        if (!st || !st.dom || !st.dom.isConnected || telaEmpilhada(palco)) { moldura.hidden = true; if (barraTela) barraTela.hidden = !st; return; }
        var r = noDocumento(st.dom.getBoundingClientRect());
        moldura.hidden = false;
        moldura.style.top = Math.round(r.top) + 'px';
        moldura.style.left = Math.round(r.left) + 'px';
        moldura.style.width = Math.round(r.width) + 'px';
        moldura.style.height = Math.round(r.height) + 'px';
        var soLados = st.e.ha || st.e.t === 'peca';
        Array.prototype.forEach.call(moldura.querySelectorAll('.ed-pega'), function (p) {
          var a = p.getAttribute('data-alca');
          p.hidden = soLados && a !== 'e' && a !== 'w';
        });
        moldura.querySelector('.ed-moldura-mover b').textContent = nomeDoElTela(st.e);
        moldura.querySelector('.ed-moldura-medida').textContent = st.e.w + ' × ' + (st.e.ha ? 'auto' : st.e.h);
        if (barraTela && !barraTela.hidden) {
          var bw = barraTela.offsetWidth;
          var topo = r.top - barraTela.offsetHeight - 30;
          barraTela.style.top = Math.round(topo < window.scrollY + 8 ? r.bottom + 28 : topo) + 'px';
          barraTela.style.left = Math.round(Math.max(4, Math.min(r.right - bw, document.documentElement.clientWidth - bw - 8))) + 'px';
        }
      }

      /* guias: bordas e centros da tela e dos outros elementos */
      function alvosDeEncaixe(sec, proprio) {
        var xs = [0, sec.W / 2, sec.W], ys = [0, sec.H / 2, sec.H];
        sec.els.forEach(function (o) {
          if (o === proprio) return;
          var c = caixaDoEl(o, sec);
          xs.push(c.x, c.x + c.w / 2, c.x + c.w);
          ys.push(c.y, c.y + c.h / 2, c.y + c.h);
        });
        return { xs:xs, ys:ys };
      }
      function encaixe(pontos, alvos, limite) {
        var m = null;
        pontos.forEach(function (p) {
          alvos.forEach(function (a) {
            var d = a - p;
            if (Math.abs(d) <= limite && (!m || Math.abs(d) < Math.abs(m.d))) m = { d:d, linha:a };
          });
        });
        return m;
      }
      function mostrarGuias(g, mx, my) {
        if (!guiaV) return;
        var r = noDocumento(g.palco.getBoundingClientRect());
        guiaV.hidden = !mx;
        guiaH.hidden = !my;
        if (mx) { guiaV.style.left = Math.round(r.left + mx.linha * g.esc) + 'px'; guiaV.style.top = Math.round(r.top) + 'px'; guiaV.style.height = Math.round(r.height) + 'px'; }
        if (my) { guiaH.style.top = Math.round(r.top + my.linha * g.esc) + 'px'; guiaH.style.left = Math.round(r.left) + 'px'; guiaH.style.width = Math.round(r.width) + 'px'; }
      }
      function esconderGuias() { if (guiaV) guiaV.hidden = true; if (guiaH) guiaH.hidden = true; }

      function comecarGesto(evento, tipo, alca, st) {
        st = st || selecaoTela();
        if (!st || !st.dom) return false;
        var palco = st.dom.closest('.tela-palco');
        if (!palco || telaEmpilhada(palco)) return false;
        var e = st.e;
        gesto = { tipo:tipo, alca:alca, secId:st.secId, sec:st.sec, e:e, dom:st.dom, palco:palco, esc:escalaDe(palco, st.sec),
          x0:evento.clientX, y0:evento.clientY, orig:{ x:e.x, y:e.y, w:e.w, h:e.h }, moveu:false, alvos:alvosDeEncaixe(st.sec, e) };
        window.addEventListener('pointermove', aoMoverGesto);
        window.addEventListener('pointerup', aoSoltarGesto);
        window.addEventListener('pointercancel', aoSoltarGesto);
        return true;
      }
      function comecarGestoAltura(evento, secId) {
        var sec = layout.secoes.novas[secId];
        var palco = palcoDe(secId);
        if (!sec || !palco || telaEmpilhada(palco)) return;
        gesto = { tipo:'altura', secId:secId, sec:sec, palco:palco, esc:escalaDe(palco, sec), x0:evento.clientX, y0:evento.clientY, orig:{ H:sec.H }, moveu:false };
        window.addEventListener('pointermove', aoMoverGesto);
        window.addEventListener('pointerup', aoSoltarGesto);
        window.addEventListener('pointercancel', aoSoltarGesto);
      }
      function aoMoverGesto(evento) {
        var g = gesto;
        if (!g) return;
        var dxp = evento.clientX - g.x0, dyp = evento.clientY - g.y0;
        if (!g.moveu) {
          if (Math.abs(dxp) + Math.abs(dyp) < 4) return;
          g.moveu = true;
          guardarDesfazer();
          document.body.classList.add('ed-movendo');
          if (edicaoTexto) terminarEdicaoTexto();
          if (barraTela) barraTela.hidden = true;
        }
        var dx = dxp / g.esc, dy = dyp / g.esc;
        var limite = 6 / g.esc;
        var livre = evento.altKey;
        if (g.tipo === 'altura') {
          g.sec.H = Math.max(40, Math.round(g.orig.H + dy));
          g.palco.style.setProperty('--th', g.sec.H);
          posicionarCamada();
          return;
        }
        var e = g.e, o = g.orig, mx = null, my = null;
        if (g.tipo === 'mover') {
          var nx = o.x + dx, ny = o.y + dy;
          if (!livre) {
            mx = e.fb ? null : encaixe([nx, nx + e.w / 2, nx + e.w], g.alvos.xs, limite);
            my = encaixe([ny, ny + e.h / 2, ny + e.h], g.alvos.ys, limite);
            if (mx) nx += mx.d;
            if (my) ny += my.d;
          }
          e.x = Math.round(nx);
          e.y = Math.round(ny);
        } else {
          var a = g.alca, x = o.x, y = o.y, w = o.w, h = o.h;
          if (a.indexOf('e') !== -1) w = o.w + dx;
          if (a.indexOf('w') !== -1) { w = o.w - dx; x = o.x + dx; }
          if (a.indexOf('s') !== -1) h = o.h + dy;
          if (a.indexOf('n') !== -1) { h = o.h - dy; y = o.y + dy; }
          if (!livre) {
            if (a.indexOf('e') !== -1) { mx = encaixe([x + w], g.alvos.xs, limite); if (mx) w += mx.d; }
            if (a.indexOf('w') !== -1) { mx = encaixe([x], g.alvos.xs, limite); if (mx) { x += mx.d; w -= mx.d; } }
            if (a.indexOf('s') !== -1) { my = encaixe([y + h], g.alvos.ys, limite); if (my) h += my.d; }
            if (a.indexOf('n') !== -1) { my = encaixe([y], g.alvos.ys, limite); if (my) { y += my.d; h -= my.d; } }
          }
          var canto = a.length === 2;
          var proporcao = e.t === 'icone' || Boolean(e.s && e.s.circ) || (canto && e.t === 'imagem');
          if (evento.shiftKey) proporcao = !proporcao;
          if (proporcao && !e.ha && o.w && o.h) {
            if (canto || a === 'e' || a === 'w') { h = w * o.h / o.w; if (a.indexOf('n') !== -1) y = o.y + o.h - h; my = null; }
            else { w = h * o.w / o.h; }
          }
          var minimo = e.t === 'linha' ? 1 : 8;
          if (w < 8) { if (a.indexOf('w') !== -1) x -= 8 - w; w = 8; }
          if (h < minimo) { if (a.indexOf('n') !== -1) y -= minimo - h; h = minimo; }
          e.x = Math.round(x);
          e.w = Math.round(w);
          if (!e.ha) { e.y = Math.round(y); e.h = Math.round(h); }
        }
        atualizarDomTela(g.dom, e);
        mostrarGuias(g, mx, my);
        posicionarCamada();
      }
      function aoSoltarGesto(evento) {
        var g = gesto;
        gesto = null;
        window.removeEventListener('pointermove', aoMoverGesto);
        window.removeEventListener('pointerup', aoSoltarGesto);
        window.removeEventListener('pointercancel', aoSoltarGesto);
        esconderGuias();
        document.body.classList.remove('ed-movendo');
        if (!g) return;
        if (!g.moveu) {
          // clique sem arrastar num elemento que já estava selecionado
          if (g.tipo === 'mover' && g.segundoClique) {
            if (ehTextoTela(g.e)) iniciarEdicaoTexto(g.dom, evento);
            else if (g.e.t === 'imagem' && !valorImagem('sec:' + g.secId + '|' + g.e.id)) abrirSeletorImagem('sec:' + g.secId + '|' + g.e.id);
          }
          desenharBarraTela();
          posicionarCamada();
          return;
        }
        if (g.e && g.e.ha) medirAlturaTexto(g.dom, g.e, g.sec);
        // a seção cresce quando um elemento passa do fim dela
        if (g.e && g.e.y + g.e.h > g.sec.H) g.sec.H = g.e.y + g.e.h + 24;
        estruturaMudou();
      }
      document.addEventListener('pointerdown', function (evento) {
        if (!editando || evento.button !== 0 || !evento.target.closest) return;
        var t = evento.target;
        if (edicaoTexto && !edicaoTexto.contains(t) && !t.closest('.cms-format-bar, .ed-painel, .cms-color-panel, .ed-tela-barra')) terminarEdicaoTexto();
        var pega = t.closest('.ed-pega');
        if (pega) { if (comecarGesto(evento, 'redim', pega.getAttribute('data-alca'))) { evento.preventDefault(); evento.stopPropagation(); } return; }
        if (t.closest('.ed-moldura-mover')) { if (comecarGesto(evento, 'mover')) { evento.preventDefault(); evento.stopPropagation(); } return; }
        var alt = t.closest('.ed-tela-altura');
        if (alt) { evento.preventDefault(); comecarGestoAltura(evento, alt._secId); return; }
        if (t.closest('.ed-ui')) return;
        var dom = t.closest('.tela-el');
        if (!dom || dom.classList.contains('tela-editando')) return;
        var secEl = dom.closest('[data-secao-livre]');
        var secId = secEl && secEl.getAttribute('data-secao-livre');
        var e = secId && elDaTela(secId, dom.getAttribute('data-tela-el'));
        if (!e) return;
        var chave = secId + '|' + e.id;
        var ja = Boolean(selecao && selecao.tipo === 'tela' && selecao.chave === chave);
        // parte original (formulário, cartões): por dentro tudo funciona; move-se pela aba da moldura
        if (e.t === 'peca') { if (!ja) selecionar({ tipo:'tela', chave:chave }); return; }
        evento.preventDefault();
        if (!ja) selecionar({ tipo:'tela', chave:chave });
        var st = selecaoTela();
        if (st && st.dom && comecarGesto(evento, 'mover', null, st)) gesto.segundoClique = ja;
        else if (ja && ehTextoTela(e)) iniciarEdicaoTexto(dom, evento);   // celular: sem arrasto, só edição
      }, true);
      document.addEventListener('dblclick', function (evento) {
        if (!editando || !evento.target.closest) return;
        var dom = evento.target.closest('.tela-el');
        if (dom && !dom.classList.contains('tela-editando') && dom.querySelector('.tela-txt')) iniciarEdicaoTexto(dom, evento);
      });
      document.addEventListener('keydown', function (evento) {
        if (!editando) return;
        var alvo = evento.target;
        var digitando = alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName));
        var tecla = (evento.key || '').toLowerCase();
        if ((evento.ctrlKey || evento.metaKey) && !evento.shiftKey && tecla === 'z' && !digitando) { evento.preventDefault(); desfazer(); return; }
        if (tecla === 'escape' && edicaoTexto) { terminarEdicaoTexto(); return; }
        var st = selecaoTela();
        if (!st || digitando) return;
        if (tecla === 'escape') { selecionar(null); return; }
        if (tecla === 'delete' || tecla === 'backspace') { evento.preventDefault(); removerElTela(st.secId, st.e.id); return; }
        if ((evento.ctrlKey || evento.metaKey) && tecla === 'd') { evento.preventDefault(); duplicarElTela(st.secId, st.e.id); return; }
        if (tecla === 'enter' && ehTextoTela(st.e)) { evento.preventDefault(); iniciarEdicaoTexto(st.dom); return; }
        var passo = evento.shiftKey ? 10 : 1;
        var mov = { arrowleft:[-passo, 0], arrowright:[passo, 0], arrowup:[0, -passo], arrowdown:[0, passo] }[tecla];
        if (!mov) return;
        evento.preventDefault();
        if (!teclaMovendo) { guardarDesfazer(); teclaMovendo = true; }
        st.e.x += mov[0];
        st.e.y += mov[1];
        atualizarDomTela(st.dom, st.e);
        posicionarCamada();
        gravarRascunho();
      });
      document.addEventListener('keyup', function () { teclaMovendo = false; });

      /* ---- operações nos elementos ---- */
      function novoIdEl(sec) { return proximoId(sec.els.map(function (e) { return e.id; }), 'k'); }
      function centroVisivel(secId, sec) {
        var palco = palcoDe(secId);
        var c = { x:sec.W / 2, y:sec.H / 2 };
        if (!palco || telaEmpilhada(palco)) return c;
        var r = palco.getBoundingClientRect();
        var esc = r.width / sec.W;
        var topo = Math.max(r.top, 90), base = Math.min(r.bottom, window.innerHeight - 140);
        if (base > topo) c.y = ((topo + base) / 2 - r.top) / esc;
        return c;
      }
      function adicionarElTela(secId, tipo) {
        var sec = layout.secoes.novas[secId];
        if (!sec || sec.modelo !== 'tela') return;
        var t = tipo === 'circulo' ? 'forma' : tipo;
        var cfg = TIPOS_TELA[t];
        if (!cfg || t === 'peca') return;
        guardarDesfazer();
        var e = { id:novoIdEl(sec), t:t, w:cfg.w || 200, h:cfg.h || 40, s:clonar(cfg.s || {}) };
        if (tipo === 'circulo') { e.w = 180; e.h = 180; e.s = { bg:'var(--gold-200)', circ:true }; }
        if (ehTextoTela(e) && t !== 'botao') { e.ha = true; e.h = Math.round((cfg.s.fs || 16) * (cfg.s.lh || 1.3) * (t === 'texto' ? 2 : 1)); }
        if (t === 'botao') e.href = '#contato';
        if (t === 'icone') e.ic = 'check';
        if (sec.tema === 'escuro' && ehTextoTela(e) && t !== 'botao' && t !== 'rotulo') e.s.cor = t === 'texto' ? 'rgba(255,255,255,.72)' : '#ffffff';
        var c = centroVisivel(secId, sec);
        e.x = Math.round(c.x - e.w / 2);
        e.y = Math.round(Math.max(0, c.y - e.h / 2));
        sec.els.push(e);
        if (ehTextoTela(e)) alteracoes['sec:' + secId + '|' + e.id] = cfg.texto;
        estruturaMudou();
        selecionar({ tipo:'tela', chave:secId + '|' + e.id });
      }
      function copiarValorTela(de, para) {
        var v = valorTexto(de);
        if (v === null && mapa.blocos[de]) v = mapa.blocos[de].orig;
        if (v !== null && v !== undefined) alteracoes[para] = v;
        if (imagensPendentes[de]) imagensPendentes[para] = imagensPendentes[de];
        else {
          var u = valorImagem(de);
          if (u && !/^(blob|data):/.test(u)) imagensCopiadas[para] = u.replace(/^\/+/, '');
        }
      }
      function duplicarElTela(secId, elId) {
        var sec = layout.secoes.novas[secId];
        var e = elDaTela(secId, elId);
        if (!e) return;
        if (e.t === 'peca') { toast('A parte original não pode ser duplicada.'); return; }
        guardarDesfazer();
        var c = clonar(e);
        c.id = novoIdEl(sec);
        c.x += 24;
        c.y += 24;
        sec.els.splice(sec.els.indexOf(e) + 1, 0, c);
        copiarValorTela('sec:' + secId + '|' + e.id, 'sec:' + secId + '|' + c.id);
        estruturaMudou();
        selecionar({ tipo:'tela', chave:secId + '|' + c.id });
      }
      function removerElTela(secId, elId) {
        var sec = layout.secoes.novas[secId];
        var e = elDaTela(secId, elId);
        if (!e) return;
        guardarDesfazer();
        if (edicaoTexto) terminarEdicaoTexto();
        sec.els = sec.els.filter(function (x) { return x !== e; });
        var k = 'sec:' + secId + '|' + elId;
        esquecerChaves(function (x) { return x === k; });
        selecionar(null);
        estruturaMudou();
        toast(e.t === 'peca' ? 'A parte original saiu da tela. Use Desfazer para trazê-la de volta.' : 'Elemento excluído. Use Desfazer se precisar.');
      }
      function camadaElTela(secId, elId, passo) {
        var sec = layout.secoes.novas[secId];
        var e = elDaTela(secId, elId);
        if (!e) return;
        var i = sec.els.indexOf(e), j = i + passo;
        if (j < 0 || j >= sec.els.length) { toast(passo > 0 ? 'Já está na frente de tudo.' : 'Já está atrás de tudo.'); return; }
        guardarDesfazer();
        sec.els.splice(i, 1);
        sec.els.splice(j, 0, e);
        estruturaMudou();
      }

      /* ---------- modelos prontos (pontos de partida em tela livre) ----------
         Medidas numa tela de 1180 de largura. Depois de criado, tudo se move. */
      var NAVY = 'var(--navy-900)', SLATE = 'var(--slate)', OURO = 'var(--gold-500)', BRANCO = '#ffffff', CLARO = 'rgba(255,255,255,.72)';
      function estR(extra) { return Object.assign({ fs:11, fw:'800', ls:0.16, tt:'uppercase', cor:OURO }, extra || {}); }
      function estT(extra) { return Object.assign({ fonte:'titulos', fs:46, fw:'700', lh:1.08, cor:NAVY }, extra || {}); }
      function estS(extra) { return Object.assign({ fonte:'titulos', fs:22, fw:'700', lh:1.2, cor:NAVY }, extra || {}); }
      function estP(extra) { return Object.assign({ fs:16, lh:1.7, cor:SLATE }, extra || {}); }
      function tx(t, x, y, w, texto, s) { return { t:t, x:x, y:y, w:w, h:Math.round((s.fs || 16) * (s.lh || 1.3)), ha:true, s:s, texto:texto }; }
      function bt(x, y, w, texto, s, href) { return { t:'botao', x:x, y:y, w:w, h:52, s:Object.assign(clonar(TIPOS_TELA.botao.s), s || {}), texto:texto, href:href || '#contato' }; }
      function im(x, y, w, h, s) { return { t:'imagem', x:x, y:y, w:w, h:h, s:Object.assign({ fit:'cover' }, s || {}) }; }
      function fo(x, y, w, h, s) { return { t:'forma', x:x, y:y, w:w, h:h, s:s }; }
      function li(x, y, w, s) { return { t:'linha', x:x, y:y, w:w, h:2, s:Object.assign({ bg:OURO }, s || {}) }; }
      function icn(nome, x, y, tam, s) { return { t:'icone', ic:nome, x:x, y:y, w:tam, h:tam, s:Object.assign({ cor:OURO }, s || {}) }; }
      // ajudantes dos modelos que repetem o mesmo desenho em vários itens
      function largo(e) { e.fb = true; return e; }
      function comFoto(e, src) { e.src = src; return e; }
      function cartoesServico(itens, x0, y0) {
        var r = [];
        itens.forEach(function (it, i) {
          var x = x0 + (i % 3) * 370, y = y0 + Math.floor(i / 3) * 260;
          r.push(fo(x, y, 340, 230, { bg:BRANCO, bw:[1, 1, 1, 1], bc:'var(--line)', r:4 }), fo(x + 28, y + 28, 56, 56, { bg:'var(--paper)', circ:true }), icn(it[0], x + 42, y + 42, 28),
            tx('subtitulo', x + 28, y + 104, 284, it[1], estS({ fs:20 })), tx('texto', x + 28, y + 140, 284, it[2], estP({ fs:14, lh:1.6 })));
        });
        return r;
      }
      function listaNumerada(itens, x0, y0) {
        var r = [];
        itens.forEach(function (it, i) {
          var y = y0 + i * 125;
          r.push(tx('titulo', x0, y, 80, (i < 9 ? '0' : '') + (i + 1), estT({ fs:34, cor:OURO, lh:1 })), tx('subtitulo', x0 + 90, y + 2, 420, it[0], estS({ fs:20 })),
            tx('texto', x0 + 90, y + 36, 420, it[1], estP({ fs:14, lh:1.6 })), li(x0, y + 104, 510, { bg:'var(--line)' }));
        });
        return r;
      }
      function passos(itens, y0) {
        var r = [];
        itens.forEach(function (it, i) {
          var cx = Math.round(160 + i * 286.67);
          r.push(fo(cx - 32, y0, 64, 64, { bg:NAVY, circ:true }), tx('titulo', cx - 32, y0 + 16, 64, String(i + 1), estT({ fs:26, al:'center', cor:'var(--gold-400)', lh:1.2 })),
            tx('subtitulo', cx - 120, y0 + 88, 240, it[0], estS({ fs:19, al:'center' })), tx('texto', cx - 120, y0 + 120, 240, it[1], estP({ fs:14, lh:1.6, al:'center' })));
        });
        return r;
      }
      function cartoesCor(itens, y0) {
        var r = [];
        itens.forEach(function (it, i) {
          var x = 70 + i * 355;
          r.push(fo(x, y0, 330, 290, { bg:BRANCO, sh:1 }), fo(x, y0, 330, 8, { bg:it[0] }), tx('titulo', x + 30, y0 + 44, 270, '0' + (i + 1), estT({ fs:40, cor:it[0], lh:1 })),
            tx('subtitulo', x + 30, y0 + 112, 270, it[1], estS({ fs:22 })), tx('texto', x + 30, y0 + 152, 270, it[2], estP({ fs:15, lh:1.6 })));
        });
        return r;
      }
      function plano(x, y, h, destaque, nome, resumo, itens) {
        var claro = !destaque, top = destaque ? y + 24 : y;
        var r = [fo(x, y, 330, h, destaque ? { bg:NAVY, sh:2 } : { bg:BRANCO, bw:[1, 1, 1, 1], bc:'var(--line)' })];
        if (destaque) r.push(tx('rotulo', x + 32, y + 28, 266, 'Mais procurado', estR({ cor:'var(--gold-400)' })));
        r.push(tx('subtitulo', x + 32, top + 36, 266, nome, estS({ fs:24, cor:claro ? NAVY : BRANCO })),
          tx('texto', x + 32, top + 76, 266, resumo, estP({ fs:14, lh:1.6, cor:claro ? SLATE : CLARO })),
          li(x + 32, top + 148, 266, { bg:claro ? 'var(--line)' : 'rgba(255,255,255,.16)' }));
        itens.forEach(function (t, i) {
          r.push(icn('check', x + 32, top + 174 + i * 44, 18, { cor:claro ? OURO : 'var(--gold-400)' }), tx('texto', x + 60, top + 170 + i * 44, 238, t, estP({ fs:14, lh:1.5, cor:claro ? NAVY : BRANCO })));
        });
        r.push(bt(x + 32, y + h - 84, 266, 'Solicitar proposta', destaque ? null : { bg:'transparent', bw:[1, 1, 1, 1], bc:NAVY, cor:NAVY }));
        return r;
      }
      function regioes(nomes, x0, y0) {
        var r = [];
        nomes.forEach(function (n, i) {
          var y = y0 + i * 68;
          r.push(tx('subtitulo', x0, y, 360, n, estS({ fs:20 })), tx('titulo', x0 + 360, y - 4, 150, '00', estT({ fs:28, cor:OURO, al:'right', lh:1.1 })), li(x0, y + 46, 510, { bg:'var(--line)' }));
        });
        return r;
      }
      function selos(itens, y0) {
        var r = [];
        itens.forEach(function (it, i) {
          var cx = Math.round(147.5 + i * 295);
          r.push(fo(cx - 65, y0, 130, 130, { circ:true, bw:[2, 2, 2, 2], bc:OURO, bg:'transparent' }), icn(it[0], cx - 20, y0 + 28, 40, { cor:'var(--gold-400)' }),
            tx('rotulo', cx - 60, y0 + 82, 120, it[1], estR({ al:'center', cor:BRANCO, fs:13 })),
            tx('texto', cx - 115, y0 + 152, 230, it[2], estP({ al:'center', cor:CLARO, fs:14, lh:1.5 })));
        });
        return r;
      }
      function depoimentos(frases, y0) {
        var r = [];
        frases.forEach(function (f, i) {
          var x = 50 + i * 370;
          r.push(fo(x, y0, 340, 320, { bg:BRANCO, sh:1 }), icn('aspas', x + 30, y0 + 30, 36),
            tx('texto', x + 30, y0 + 86, 280, f, estP({ fs:17, it:'italic', cor:NAVY, lh:1.55 })), li(x + 30, y0 + 222, 40),
            tx('subtitulo', x + 30, y0 + 240, 280, 'Nome da pessoa', estS({ fs:17 })), tx('texto', x + 30, y0 + 268, 280, 'Cargo · Município (MG)', estP({ fs:13 })));
        });
        return r;
      }
      function mural(n, y0) {
        var r = [];
        for (var i = 0; i < n; i += 1) {
          var x = 60 + (i % 5) * 216, y = y0 + Math.floor(i / 5) * 100;
          r.push(fo(x, y, 196, 80, { bg:'var(--paper)', r:4 }), tx('subtitulo', x + 10, y + 28, 176, 'Município', estS({ fs:16, al:'center' })));
        }
        return r;
      }
      function pessoasRedondas(n, y0) {
        var r = [];
        for (var i = 0; i < n; i += 1) {
          var cx = Math.round(147.5 + i * 295);
          r.push(im(cx - 90, y0, 180, 180, { circ:true }), tx('subtitulo', cx - 130, y0 + 204, 260, 'Nome do profissional', estS({ fs:19, al:'center' })),
            tx('texto', cx - 130, y0 + 234, 260, 'Cargo ou especialidade', estP({ fs:14, al:'center' })));
        }
        return r;
      }
      function vistos(itens, x0, y0) {
        var r = [];
        itens.forEach(function (t, i) {
          var x = x0 + Math.floor(i / 5) * 280, y = y0 + (i % 5) * 64;
          r.push(icn('check', x, y + 2, 22), tx('texto', x + 34, y, 230, t, estP({ fs:15, cor:NAVY, lh:1.5 })));
        });
        return r;
      }
      function fotosLegenda(legendas, y0) {
        var r = [];
        legendas.forEach(function (l, i) {
          var x = 70 + i * 355;
          r.push(im(x, y0, 330, 320), fo(x, y0 + 320, 330, 100, { bg:NAVY }),
            tx('rotulo', x + 24, y0 + 342, 282, l, estR({ cor:'var(--gold-400)' })), tx('subtitulo', x + 24, y0 + 366, 282, 'Legenda da foto', estS({ fs:20, cor:BRANCO })));
        });
        return r;
      }
      function cartoesContato(itens, y0) {
        var r = [];
        itens.forEach(function (it, i) {
          var x = 70 + i * 355;
          r.push(fo(x, y0, 330, 240, { bg:BRANCO, bw:[1, 1, 1, 1], bc:'var(--line)' }), fo(x + 125, y0 + 30, 80, 80, { bg:NAVY, circ:true }),
            icn(it[0], x + 145, y0 + 50, 40, { cor:'var(--gold-400)' }), tx('subtitulo', x + 20, y0 + 132, 290, it[1], estS({ fs:18, al:'center' })),
            tx('texto', x + 20, y0 + 168, 290, it[2], estP({ al:'center' })));
        });
        return r;
      }
      // três colunas, duas linhas; no celular cada item fica inteiro (marca, título, texto)
      function itensMarcados(itens) {
        var r = [];
        itens.forEach(function (it, i) {
          var x = 70 + (i % 3) * 370, y = 270 + Math.floor(i / 3) * 130;
          r.push(fo(x, y, 44, 44, { bg:NAVY, r:4 }), icn('check', x + 11, y + 11, 22, { cor:'var(--gold-400)' }),
            tx('subtitulo', x + 64, y + 2, 250, it[0], estS({ fs:19 })), tx('texto', x + 64, y + 34, 250, it[1], estP({ fs:14, lh:1.55 })));
        });
        return r;
      }
      // cada etapa num cartão: no celular o cartão vira um bloco com tudo dentro, na ordem
      function etapasOuro(itens) {
        var r = [];
        itens.forEach(function (it, i) {
          var x = 70 + i * 265;
          r.push(fo(x, 170, 245, 250, { bg:'rgba(255,255,255,.04)', bw:[1, 1, 1, 1], bc:'rgba(255,255,255,.12)' }), fo(x, 170, 245, 3, { bg:OURO }),
            tx('titulo', x + 26, 200, 190, '0' + (i + 1), estT({ fs:64, lh:1, cor:'var(--gold-400)' })),
            tx('subtitulo', x + 26, 292, 195, it[0], estS({ fs:20, cor:BRANCO })), tx('texto', x + 26, 328, 195, it[1], estP({ fs:14, lh:1.6, cor:CLARO })));
        });
        return r;
      }
      // duas colunas, duas linhas; a barra dourada mantém pergunta e resposta juntas no celular
      function perguntasEmLista(itens) {
        var r = [];
        itens.forEach(function (it, i) {
          var x = i % 2 ? 610 : 70, y = 260 + Math.floor(i / 2) * 140;
          r.push(fo(x, y, 3, 104, { bg:OURO }), tx('subtitulo', x + 22, y, 478, it[0], estS({ fs:20 })), tx('texto', x + 22, y + 36, 478, it[1], estP({ fs:15, lh:1.6 })));
        });
        return r;
      }
      function cartoesValor(itens) {
        var r = [];
        itens.forEach(function (it, i) {
          var x = i % 2 ? 800 : 480, y = i < 2 ? 80 : 300;
          r.push(fo(x, y, 300, 190, { bg:'rgba(255,255,255,.05)', bw:[1, 1, 1, 1], bc:'rgba(255,255,255,.14)' }), fo(x, y, 300, 3, { bg:OURO }),
            tx('subtitulo', x + 28, y + 34, 244, it[0], estS({ fs:28, cor:'var(--gold-400)' })), tx('texto', x + 28, y + 86, 244, it[1], estP({ fs:14, lh:1.6, cor:CLARO })));
        });
        return r;
      }
      // um cartão areia por número: no celular número e legenda ficam juntos
      function numerosEmLinha(itens) {
        var r = [];
        itens.forEach(function (it, i) {
          var x = 70 + i * 265;
          r.push(fo(x, 60, 245, 170, { bg:'var(--paper)', r:4 }),
            tx('titulo', x + 26, 88, 200, it[0], estT({ fs:60, lh:1, cor:OURO })), tx('texto', x + 26, 164, 200, it[1], estP({ fs:15, lh:1.5, cor:NAVY })));
        });
        return r;
      }
      function cartoesIniciais(itens) {
        var r = [];
        itens.forEach(function (it, i) {
          var x = 70 + i * 268;
          r.push(fo(x, 180, 240, 220, { bg:'var(--paper)', r:4 }), fo(x + 28, 208, 76, 76, { bg:NAVY, circ:true }),
            tx('subtitulo', x + 28, 230, 76, it[0], estS({ fs:24, al:'center', cor:'var(--gold-400)', lh:1.3 })),
            tx('subtitulo', x + 28, 308, 190, it[1], estS({ fs:19 })), tx('texto', x + 28, 340, 190, it[2], estP({ fs:14, lh:1.5 })));
        });
        return r;
      }
      // o fio vertical de cada marco mantém ano, título e texto juntos no celular
      function marcos(itens) {
        var r = [];
        itens.forEach(function (it, i) {
          var x = 70 + i * 265;
          r.push(fo(x - 7, 207, 16, 16, { bg:OURO, circ:true }), fo(x, 236, 2, 150, { bg:'rgba(195,154,87,.45)' }),
            tx('titulo', x + 22, 240, 220, it[0], estT({ fs:30, cor:OURO, lh:1.1 })), tx('subtitulo', x + 22, 286, 220, it[1], estS({ fs:18 })),
            tx('texto', x + 22, 316, 220, it[2], estP({ fs:14, lh:1.6 })));
        });
        return r;
      }
      function cartoesVantagem(itens) {
        var r = [];
        itens.forEach(function (it, i) {
          var x = 70 + i * 355;
          r.push(fo(x, 170, 330, 240, { bg:'var(--paper)', r:4 }), fo(x + 28, 198, 56, 56, { bg:NAVY, circ:true }), icn(it[0], x + 44, 214, 24, { cor:'var(--gold-400)' }),
            tx('subtitulo', x + 28, 280, 274, it[1], estS({ fs:20 })), tx('texto', x + 28, 316, 274, it[2], estP({ fs:14, lh:1.6 })));
        });
        return r;
      }
      function cartoesRegiao(nomes) {
        var r = [];
        nomes.forEach(function (n, i) {
          var x = 70 + (i % 3) * 355, y = 230 + Math.floor(i / 3) * 130;
          r.push(fo(x, y, 330, 110, { bg:BRANCO, r:4, bw:[1, 1, 1, 1], bc:'var(--line)' }), tx('subtitulo', x + 26, y + 42, 200, n, estS({ fs:19 })),
            tx('titulo', x + 226, y + 32, 78, '00', estT({ fs:34, lh:1.1, cor:OURO, al:'right' })));
        });
        return r;
      }
      function linhasDeContato(itens, x0, y0) {
        var r = [];
        itens.forEach(function (it, i) {
          var y = y0 + i * 118;
          r.push(fo(x0, y, 52, 52, { circ:true, bg:'transparent', bw:[1, 1, 1, 1], bc:'rgba(214,180,118,.5)' }), icn(it[0], x0 + 14, y + 14, 24, { cor:'var(--gold-400)' }),
            tx('texto', x0 + 74, y + 2, 330, it[1], estP({ fs:12, lh:1.3, tt:'uppercase', ls:0.12, cor:CLARO })),
            tx('subtitulo', x0 + 74, y + 22, 340, it[2], estS({ fs:19, cor:BRANCO })));
          if (i < itens.length - 1) r.push(li(x0, y + 88, 410, { bg:'rgba(255,255,255,.12)' }));
        });
        return r;
      }
      // na galeria: tela em branco primeiro, depois um bloco por categoria
      function modelosEmOrdem() {
        var ordemCat = Object.keys(CATEGORIAS);
        return Object.keys(MODELOS_TELA).map(function (id, i) { return { id:id, i:i }; }).sort(function (a, b) {
          var ca = a.id === 'branco' ? -1 : ordemCat.indexOf(MODELOS_TELA[a.id].cat), cb = b.id === 'branco' ? -1 : ordemCat.indexOf(MODELOS_TELA[b.id].cat);
          return ca - cb || a.i - b.i;
        }).map(function (x) { return x.id; });
      }
      var CATEGORIAS = { apresentacao:'Apresentação', servicos:'Serviços', destaque:'Destaques', numeros:'Números', confianca:'Confiança', informacao:'Informação', imagens:'Imagens', acao:'Ação' };
      var MODELOS_TELA = {
        branco:{ nome:'Tela em branco', resumo:'Comece do zero e monte do seu jeito.', cat:'apresentacao', tema:'claro', H:420, els:[] },
        'texto-foto':{ nome:'Texto e foto', resumo:'Apresentação com foto e moldura dourada.', cat:'apresentacao', tema:'papel', H:600, els:[
          fo(668, 92, 450, 440, { bg:'var(--gold-200)' }), im(640, 64, 450, 440),
          tx('rotulo', 70, 132, 420, 'Quem somos', estR()),
          tx('titulo', 70, 162, 500, 'Gestão pública feita com proximidade.', estT()),
          tx('texto', 70, 330, 470, 'Conte em poucas linhas como a WFA trabalha, para quem e com que resultado. Troque a foto ao lado por uma imagem da equipe ou de um atendimento.', estP()),
          bt(70, 460, 230, 'Fale com a WFA') ] },
        numeros:{ nome:'Números de impacto', resumo:'Quatro números grandes sobre fundo escuro.', cat:'numeros', tema:'escuro', H:430, els:[
          tx('rotulo', 0, 76, 1180, 'Resultados', estR({ al:'center' })),
          tx('titulo', 190, 104, 800, 'A WFA em números.', estT({ al:'center', cor:BRANCO, fs:40 })),
          fo(295, 232, 1, 110, { bg:'rgba(255,255,255,.18)' }), fo(590, 232, 1, 110, { bg:'rgba(255,255,255,.18)' }), fo(885, 232, 1, 110, { bg:'rgba(255,255,255,.18)' }),
          tx('titulo', 20, 236, 255, '853', estT({ al:'center', cor:'var(--gold-400)', fs:58, lh:1 })), tx('texto', 20, 312, 255, 'municípios em Minas Gerais', estP({ al:'center', cor:CLARO, fs:12, tt:'uppercase', ls:0.12, lh:1.5 })),
          tx('titulo', 315, 236, 255, '00', estT({ al:'center', cor:'var(--gold-400)', fs:58, lh:1 })), tx('texto', 315, 312, 255, 'anos de experiência', estP({ al:'center', cor:CLARO, fs:12, tt:'uppercase', ls:0.12, lh:1.5 })),
          tx('titulo', 610, 236, 255, '00', estT({ al:'center', cor:'var(--gold-400)', fs:58, lh:1 })), tx('texto', 610, 312, 255, 'prefeituras atendidas', estP({ al:'center', cor:CLARO, fs:12, tt:'uppercase', ls:0.12, lh:1.5 })),
          tx('titulo', 905, 236, 255, '100%', estT({ al:'center', cor:'var(--gold-400)', fs:58, lh:1 })), tx('texto', 905, 312, 255, 'foco no setor público', estP({ al:'center', cor:CLARO, fs:12, tt:'uppercase', ls:0.12, lh:1.5 })) ] },
        diferenciais:{ nome:'Três diferenciais', resumo:'Ícones, títulos curtos e explicação.', cat:'apresentacao', tema:'claro', H:540, els:[
          tx('rotulo', 0, 76, 1180, 'Por que a WFA', estR({ al:'center' })),
          tx('titulo', 190, 104, 800, 'O que muda na sua gestão.', estT({ al:'center', fs:40 })),
          fo(70, 228, 76, 76, { bg:'var(--paper)', circ:true }), icn('escudo', 88, 246, 40),
          tx('subtitulo', 70, 326, 320, 'Segurança técnica', estS()), tx('texto', 70, 364, 320, 'Rotinas conferidas e alinhadas às normas, com menos risco de apontamentos.', estP({ fs:15 })),
          fo(450, 228, 76, 76, { bg:'var(--paper)', circ:true }), icn('grafico', 468, 246, 40),
          tx('subtitulo', 450, 326, 320, 'Decisão com dados', estS()), tx('texto', 450, 364, 320, 'Relatórios claros para a alta gestão decidir com base nos números.', estP({ fs:15 })),
          fo(830, 228, 76, 76, { bg:'var(--paper)', circ:true }), icn('pessoas', 848, 246, 40),
          tx('subtitulo', 830, 326, 320, 'Atendimento próximo', estS()), tx('texto', 830, 364, 320, 'Equipe que conhece a realidade do município e responde rápido.', estP({ fs:15 })) ] },
        depoimento:{ nome:'Depoimento', resumo:'Frase de um cliente, com foto e cargo.', cat:'confianca', tema:'claro', H:470, els:[
          icn('aspas', 90, 70, 70), im(860, 96, 230, 230, { circ:true }),
          tx('texto', 90, 160, 700, '“A assessoria trouxe clareza para as nossas decisões e tranquilidade com os prazos.”', estT({ fs:30, fw:'400', it:'italic', lh:1.35 })),
          li(90, 330, 64), tx('subtitulo', 90, 352, 500, 'Nome da pessoa', estS({ fs:18 })),
          tx('texto', 90, 382, 500, 'Cargo · Prefeitura de Município (MG)', estP({ fs:14 })) ] },
        faq:{ nome:'Perguntas frequentes', resumo:'Dúvidas comuns em cartões, com chamada.', cat:'informacao', tema:'cinza', H:640, els:[
          tx('rotulo', 70, 80, 400, 'Dúvidas', estR()), tx('titulo', 70, 110, 420, 'Perguntas frequentes.', estT({ fs:42 })),
          tx('texto', 70, 240, 380, 'Não encontrou a sua dúvida? Fale com a equipe e responderemos com a orientação adequada.', estP()),
          bt(70, 360, 230, 'Enviar pergunta'),
          fo(560, 70, 550, 116, { bg:BRANCO, bw:[0, 0, 0, 3], bc:OURO }), tx('subtitulo', 590, 92, 490, 'A WFA atende municípios de todo o estado?', estS({ fs:18 })), tx('texto', 590, 124, 490, 'Atendemos municípios de Minas Gerais, com presença técnica e atendimento próximo.', estP({ fs:14, lh:1.6 })),
          fo(560, 202, 550, 116, { bg:BRANCO, bw:[0, 0, 0, 3], bc:OURO }), tx('subtitulo', 590, 224, 490, 'Como começa o trabalho?', estS({ fs:18 })), tx('texto', 590, 256, 490, 'Com um diagnóstico da gestão: rotinas, dados, prazos e pontos críticos.', estP({ fs:14, lh:1.6 })),
          fo(560, 334, 550, 116, { bg:BRANCO, bw:[0, 0, 0, 3], bc:OURO }), tx('subtitulo', 590, 356, 490, 'Vocês apoiam a prestação de contas?', estS({ fs:18 })), tx('texto', 590, 388, 490, 'Sim. Conferimos e preparamos as informações destinadas aos órgãos de controle.', estP({ fs:14, lh:1.6 })),
          fo(560, 466, 550, 116, { bg:BRANCO, bw:[0, 0, 0, 3], bc:OURO }), tx('subtitulo', 590, 488, 490, 'É possível contratar só um serviço?', estS({ fs:18 })), tx('texto', 590, 520, 490, 'Sim. O escopo é montado de acordo com a necessidade do município.', estP({ fs:14, lh:1.6 })) ] },
        obrigacoes:{ nome:'Agenda de obrigações', resumo:'Prazos fiscais em cartões: SICOM, RREO, RGF, LOA.', cat:'informacao', tema:'claro', H:520, els:[
          tx('rotulo', 70, 76, 500, 'Calendário fiscal', estR()), tx('titulo', 70, 104, 640, 'Prazos que não podem passar.', estT({ fs:42 })),
          fo(70, 216, 245, 220, { bw:[1, 1, 1, 1], bc:'var(--line)', bg:BRANCO }), icn('calendario', 96, 242, 34), tx('subtitulo', 96, 296, 200, 'SICOM', estS({ fs:26 })), tx('texto', 96, 336, 200, 'Remessas periódicas de informações ao Tribunal de Contas.', estP({ fs:14, lh:1.6 })),
          fo(345, 216, 245, 220, { bw:[1, 1, 1, 1], bc:'var(--line)', bg:BRANCO }), icn('documento', 371, 242, 34), tx('subtitulo', 371, 296, 200, 'RREO', estS({ fs:26 })), tx('texto', 371, 336, 200, 'Relatório Resumido da Execução Orçamentária, bimestral.', estP({ fs:14, lh:1.6 })),
          fo(620, 216, 245, 220, { bw:[1, 1, 1, 1], bc:'var(--line)', bg:BRANCO }), icn('grafico', 646, 242, 34), tx('subtitulo', 646, 296, 200, 'RGF', estS({ fs:26 })), tx('texto', 646, 336, 200, 'Relatório de Gestão Fiscal, quadrimestral.', estP({ fs:14, lh:1.6 })),
          fo(895, 216, 245, 220, { bw:[1, 1, 1, 1], bc:'var(--line)', bg:BRANCO }), icn('balanca', 921, 242, 34), tx('subtitulo', 921, 296, 200, 'LOA', estS({ fs:26 })), tx('texto', 921, 336, 200, 'Lei Orçamentária Anual, com a previsão do exercício.', estP({ fs:14, lh:1.6 })),
          tx('texto', 70, 462, 700, 'Confira sempre o calendário oficial do seu município e do Tribunal de Contas.', estP({ fs:13, it:'italic' })) ] },
        'linha-tempo':{ nome:'Linha do tempo', resumo:'Marcos da trajetória em sequência.', cat:'confianca', tema:'claro', H:470, els:[
          tx('rotulo', 0, 76, 1180, 'Trajetória', estR({ al:'center' })), tx('titulo', 190, 104, 800, 'Uma história de trabalho sério.', estT({ al:'center', fs:40 })),
          li(90, 250, 1000, { bg:'var(--line)' }),
          fo(81, 241, 20, 20, { bg:OURO, circ:true }), tx('titulo', 70, 282, 260, '2012', estT({ fs:30, cor:OURO })), tx('subtitulo', 70, 324, 260, 'Início das atividades', estS({ fs:17 })), tx('texto', 70, 352, 260, 'A WFA nasce para apoiar a gestão pública mineira.', estP({ fs:14, lh:1.6 })),
          fo(411, 241, 20, 20, { bg:OURO, circ:true }), tx('titulo', 400, 282, 260, '20XX', estT({ fs:30, cor:OURO })), tx('subtitulo', 400, 324, 260, 'Um marco importante', estS({ fs:17 })), tx('texto', 400, 352, 260, 'Descreva uma conquista, um novo serviço ou uma parceria.', estP({ fs:14, lh:1.6 })),
          fo(741, 241, 20, 20, { bg:OURO, circ:true }), tx('titulo', 730, 282, 260, '20XX', estT({ fs:30, cor:OURO })), tx('subtitulo', 730, 324, 260, 'Outro marco', estS({ fs:17 })), tx('texto', 730, 352, 260, 'Mais uma etapa da trajetória que vale mostrar.', estP({ fs:14, lh:1.6 })),
          fo(1071, 241, 20, 20, { bg:OURO, circ:true }), tx('titulo', 960, 282, 160, 'Hoje', estT({ fs:30, cor:OURO, al:'right' })), tx('texto', 940, 330, 180, 'Onde a WFA está agora.', estP({ fs:14, lh:1.6, al:'right' })) ] },
        comparativo:{ nome:'Sem × com assessoria', resumo:'Dois cartões lado a lado mostrando a diferença.', cat:'confianca', tema:'cinza', H:580, els:[
          tx('titulo', 190, 80, 800, 'A diferença no dia a dia.', estT({ al:'center', fs:40 })),
          fo(90, 190, 480, 320, { bg:BRANCO, bw:[1, 1, 1, 1], bc:'var(--line)' }), tx('subtitulo', 126, 224, 420, 'Sem acompanhamento', estS({ cor:SLATE })),
          tx('texto', 126, 280, 410, '— Prazos acompanhados de última hora', estP({ fs:15 })), tx('texto', 126, 330, 410, '— Dados espalhados e difíceis de conferir', estP({ fs:15 })), tx('texto', 126, 380, 410, '— Decisões sem leitura técnica dos números', estP({ fs:15 })),
          fo(610, 190, 480, 320, { bg:'var(--navy-900)', sh:2 }), tx('subtitulo', 646, 224, 420, 'Com a WFA', estS({ cor:'var(--gold-400)' })),
          icn('check', 646, 282, 22), tx('texto', 680, 280, 380, 'Calendário de obrigações organizado', estP({ fs:15, cor:BRANCO })),
          icn('check', 646, 332, 22), tx('texto', 680, 330, 380, 'Informações conferidas antes do envio', estP({ fs:15, cor:BRANCO })),
          icn('check', 646, 382, 22), tx('texto', 680, 380, 380, 'Relatórios claros para a alta gestão', estP({ fs:15, cor:BRANCO })) ] },
        equipe:{ nome:'Equipe', resumo:'Três pessoas com foto, nome e função.', cat:'confianca', tema:'papel', H:660, els:[
          tx('rotulo', 70, 76, 400, 'Equipe', estR()), tx('titulo', 70, 104, 640, 'Quem cuida da sua gestão.', estT({ fs:42 })),
          im(70, 210, 330, 300), tx('subtitulo', 70, 530, 330, 'Nome do profissional', estS({ fs:20 })), tx('texto', 70, 562, 330, 'Cargo ou especialidade', estP({ fs:14 })),
          im(425, 210, 330, 300), tx('subtitulo', 425, 530, 330, 'Nome do profissional', estS({ fs:20 })), tx('texto', 425, 562, 330, 'Cargo ou especialidade', estP({ fs:14 })),
          im(780, 210, 330, 300), tx('subtitulo', 780, 530, 330, 'Nome do profissional', estS({ fs:20 })), tx('texto', 780, 562, 330, 'Cargo ou especialidade', estP({ fs:14 })) ] },
        mosaico:{ nome:'Galeria em mosaico', resumo:'Uma imagem grande e quatro menores.', cat:'imagens', tema:'claro', H:660, els:[
          tx('rotulo', 70, 70, 400, 'Galeria', estR()), tx('titulo', 70, 98, 640, 'Registros do nosso trabalho.', estT({ fs:40 })),
          im(70, 190, 540, 410), im(630, 190, 230, 195), im(880, 190, 230, 195), im(630, 405, 230, 195), im(880, 405, 230, 195) ] },
        noticias:{ nome:'Notícias e orientações', resumo:'Três publicações com imagem e resumo.', cat:'informacao', tema:'claro', H:640, els:[
          tx('rotulo', 70, 76, 400, 'Conteúdo', estR()), tx('titulo', 70, 104, 640, 'Orientações para a gestão.', estT({ fs:40 })),
          im(70, 200, 330, 200), tx('rotulo', 70, 420, 330, 'Orientação · 00/00/0000', estR({ cor:SLATE })), tx('subtitulo', 70, 446, 330, 'Título da publicação', estS({ fs:20 })), tx('texto', 70, 480, 330, 'Um resumo curto, em duas linhas, do assunto tratado.', estP({ fs:14, lh:1.6 })),
          im(425, 200, 330, 200), tx('rotulo', 425, 420, 330, 'Orientação · 00/00/0000', estR({ cor:SLATE })), tx('subtitulo', 425, 446, 330, 'Título da publicação', estS({ fs:20 })), tx('texto', 425, 480, 330, 'Um resumo curto, em duas linhas, do assunto tratado.', estP({ fs:14, lh:1.6 })),
          im(780, 200, 330, 200), tx('rotulo', 780, 420, 330, 'Orientação · 00/00/0000', estR({ cor:SLATE })), tx('subtitulo', 780, 446, 330, 'Título da publicação', estS({ fs:20 })), tx('texto', 780, 480, 330, 'Um resumo curto, em duas linhas, do assunto tratado.', estP({ fs:14, lh:1.6 })) ] },
        citacao:{ nome:'Citação em destaque', resumo:'Trecho de lei ou frase de impacto.', cat:'informacao', tema:'papel', H:380, els:[
          icn('balanca', 560, 60, 60),
          tx('texto', 140, 140, 900, '“A responsabilidade na gestão fiscal pressupõe a ação planejada e transparente.”', estT({ fs:32, fw:'400', it:'italic', lh:1.35, al:'center' })),
          li(560, 262, 60), tx('rotulo', 290, 284, 600, 'Lei de Responsabilidade Fiscal · LC 101/2000, art. 1º', estR({ al:'center', cor:SLATE })) ] },
        chamada:{ nome:'Chamada para ação', resumo:'Faixa escura com frase e botão.', cat:'acao', tema:'escuro', H:320, els:[
          fo(70, 92, 4, 136, { bg:OURO }),
          tx('titulo', 100, 88, 680, 'Vamos organizar a gestão do seu município?', estT({ cor:BRANCO, fs:38 })),
          tx('texto', 100, 188, 640, 'Uma conversa inicial, sem compromisso, para entender o momento da sua gestão.', estP({ cor:CLARO })),
          bt(850, 134, 260, 'Solicitar atendimento') ] },
        contato:{ nome:'Contato rápido', resumo:'Telefone, e-mail e local com ícones.', cat:'acao', tema:'escuro', H:400, els:[
          tx('rotulo', 70, 80, 400, 'Contato', estR()), tx('titulo', 70, 108, 460, 'Fale com a WFA.', estT({ cor:BRANCO, fs:44 })),
          tx('texto', 70, 180, 420, 'Escolha o canal mais prático. Respondemos em horário comercial.', estP({ cor:CLARO })),
          icn('telefone', 620, 96, 30), tx('subtitulo', 670, 96, 440, '(00) 0000-0000', estS({ cor:BRANCO, fs:20 })),
          icn('email', 620, 166, 30), tx('subtitulo', 670, 166, 440, 'contato@seudominio.com.br', estS({ cor:BRANCO, fs:20 })),
          icn('local', 620, 236, 30), tx('subtitulo', 670, 236, 440, 'Cidade · Minas Gerais', estS({ cor:BRANCO, fs:20 })),
          bt(70, 280, 240, 'Enviar mensagem') ] },
        /* ---- formatos diferentes: fotos de fundo, cortes, cartões coloridos, pacotes, passos ---- */
        'titulo-secao':{ nome:'Título de seção', resumo:'Rótulo, título e frase centralizados, para abrir um assunto.', cat:'apresentacao', tema:'claro', H:290, els:[
          tx('rotulo', 0, 80, 1180, 'Novo assunto', estR({ al:'center' })),
          tx('titulo', 140, 108, 900, 'Um título claro para o que vem a seguir.', estT({ al:'center', fs:44 })),
          tx('texto', 240, 180, 700, 'Uma frase curta que explica a ideia desta parte da página.', estP({ al:'center', fs:18 })) ] },
        'capa-foto':{ nome:'Capa com foto de fundo', resumo:'Foto em toda a largura, escurecida, com título grande e dois botões.', cat:'apresentacao', tema:'escuro', H:640, els:[
          largo(comFoto(im(0, 0, 1180, 640), 'assets/img/hero.jpg')),
          largo(fo(0, 0, 1180, 640, { grad:'linear-gradient(90deg, rgba(5,21,33,.94) 0%, rgba(5,21,33,.72) 55%, rgba(5,21,33,.25) 100%)' })),
          tx('rotulo', 70, 170, 520, 'Assessoria para municípios mineiros', estR({ cor:'var(--gold-400)' })),
          tx('titulo', 70, 200, 640, 'Contas em ordem, gestão tranquila.', estT({ cor:BRANCO, fs:60, lh:1.05 })),
          tx('texto', 70, 360, 520, 'Contabilidade, orçamento e controle com acompanhamento técnico de perto, do planejamento à prestação de contas.', estP({ cor:CLARO, fs:18 })),
          bt(70, 480, 240, 'Fale com a WFA'),
          bt(330, 480, 220, 'Nossos serviços', { bg:'transparent', bw:[1, 1, 1, 1], bc:'rgba(255,255,255,.6)', cor:BRANCO }, '#servicos') ] },
        diagonal:{ nome:'Faixa diagonal', resumo:'Bloco escuro cortado na diagonal sobre uma foto.', cat:'apresentacao', tema:'claro', H:560, els:[
          largo(comFoto(im(0, 0, 1180, 560), 'assets/img/hero.jpg')),
          largo(fo(0, 0, 1180, 560, { bg:'var(--navy-950)', clip:'polygon(0% 0%, 62% 0%, 47% 100%, 0% 100%)' })),
          fo(70, 150, 64, 4, { bg:OURO }),
          tx('titulo', 70, 176, 500, 'Planejamento que vira resultado.', estT({ cor:BRANCO, fs:48 })),
          tx('texto', 70, 312, 430, 'Do PPA à execução, cada etapa acompanhada por quem conhece a rotina das prefeituras mineiras.', estP({ cor:CLARO })),
          bt(70, 430, 230, 'Conhecer a WFA') ] },
        zigzag:{ nome:'Texto e foto alternados', resumo:'Dois blocos em zigue-zague: foto, texto; texto, foto.', cat:'apresentacao', tema:'claro', H:940, els:[
          im(70, 80, 520, 360),
          tx('rotulo', 650, 150, 460, 'Diagnóstico', estR()), tx('titulo', 650, 180, 460, 'Primeiro entendemos a sua realidade.', estT({ fs:34 })),
          tx('texto', 650, 290, 460, 'Levantamos rotinas, dados e prazos para saber exatamente onde a gestão precisa de apoio.', estP()),
          tx('rotulo', 70, 570, 460, 'Acompanhamento', estR()), tx('titulo', 70, 600, 460, 'Depois seguimos junto, mês a mês.', estT({ fs:34 })),
          tx('texto', 70, 710, 460, 'Relatórios claros, alertas de prazo e orientação técnica para cada decisão importante.', estP()),
          im(590, 500, 520, 360) ] },
        manifesto:{ nome:'Frase de impacto', resumo:'Título enorme em fundo escuro, estilo editorial.', cat:'destaque', tema:'escuro', H:500, els:[
          tx('rotulo', 70, 90, 400, 'Nosso compromisso', estR({ cor:'var(--gold-400)' })),
          tx('titulo', 70, 122, 1040, 'Gestão pública séria se faz com números certos, prazos cumpridos e transparência.', estT({ fs:56, cor:BRANCO, lh:1.1 })),
          fo(70, 352, 120, 4, { bg:OURO }),
          tx('texto', 70, 382, 560, 'É isso que entregamos, todos os meses, a cada município que atendemos.', estP({ cor:CLARO, fs:18 })) ] },
        aviso:{ nome:'Aviso de prazo', resumo:'Faixa de alerta com ícone, prazo e botão.', cat:'destaque', tema:'claro', H:300, els:[
          fo(70, 70, 1040, 160, { bg:'#fbf1f1', bw:[0, 0, 0, 5], bc:'var(--red-mg)' }),
          icn('relogio', 112, 120, 44, { cor:'var(--red-mg)' }),
          tx('rotulo', 182, 100, 560, 'Atenção ao prazo', estR({ cor:'var(--red-mg)' })),
          tx('subtitulo', 182, 124, 620, 'O RGF do 3º quadrimestre vence em 30 de janeiro.', estS({ fs:22 })),
          tx('texto', 182, 164, 620, 'Confira os dados com antecedência para evitar pendências.', estP({ fs:15 })),
          bt(850, 124, 220, 'Falar com a equipe') ] },
        'faixa-fina':{ nome:'Faixa dourada fina', resumo:'Uma linha de chamada e um botão, em faixa dourada.', cat:'acao', tema:'claro', H:180, els:[
          largo(fo(0, 0, 1180, 180, { bg:OURO })),
          tx('subtitulo', 70, 62, 740, 'Dúvida sobre prazos ou prestação de contas? Fale com um especialista.', estS({ fs:22, cor:'var(--navy-950)' })),
          bt(860, 64, 250, 'Falar agora', { bg:'var(--navy-950)', cor:BRANCO }) ] },
        'seis-servicos':{ nome:'Seis serviços com ícones', resumo:'Grade de cartões 3 × 2, cada um com ícone, título e texto.', cat:'servicos', tema:'claro', H:820, els:[
          tx('rotulo', 0, 76, 1180, 'Serviços', estR({ al:'center' })),
          tx('titulo', 190, 104, 800, 'Tudo o que a gestão precisa.', estT({ al:'center', fs:40 })),
          tx('texto', 240, 170, 700, 'Escolha um serviço ou monte um acompanhamento completo.', estP({ al:'center' }))
        ].concat(cartoesServico([
          ['documento', 'Contabilidade pública', 'Escrituração, demonstrativos e conferência alinhados ao MCASP.'],
          ['calendario', 'Planejamento orçamentário', 'PPA, LDO e LOA elaborados com base na realidade do município.'],
          ['grafico', 'Gestão fiscal', 'Acompanhamento dos limites da LRF e dos relatórios RREO e RGF.'],
          ['escudo', 'Controle interno', 'Rotinas de verificação que previnem falhas e apontamentos.'],
          ['balanca', 'Prestação de contas', 'Informações conferidas antes do envio aos órgãos de controle.'],
          ['pessoas', 'Capacitação', 'Treinamento das equipes para o dia a dia da administração.']
        ], 50, 260)) },
        'servicos-numerados':{ nome:'Serviços em lista numerada', resumo:'Título à esquerda e quatro serviços numerados à direita.', cat:'servicos', tema:'papel', H:640, els:[
          tx('rotulo', 70, 90, 420, 'O que fazemos', estR()),
          tx('titulo', 70, 120, 420, 'Serviços para cada etapa da gestão.', estT({ fs:42 })),
          tx('texto', 70, 290, 400, 'Do planejamento à prestação de contas, um time técnico ao lado da sua equipe.', estP()),
          bt(70, 420, 230, 'Pedir proposta')
        ].concat(listaNumerada([
          ['Planejamento', 'PPA, LDO e LOA com metas possíveis e bem fundamentadas.'],
          ['Execução', 'Acompanhamento do orçamento e dos limites ao longo do ano.'],
          ['Contabilidade', 'Registros e demonstrativos conferidos e em dia.'],
          ['Prestação de contas', 'Informações prontas e consistentes para o Tribunal de Contas.']
        ], 600, 90)) },
        processo:{ nome:'Passo a passo', resumo:'Quatro etapas numeradas ligadas por uma linha.', cat:'servicos', tema:'claro', H:520, els:[
          tx('rotulo', 0, 76, 1180, 'Como trabalhamos', estR({ al:'center' })),
          tx('titulo', 190, 104, 800, 'Quatro passos até a gestão organizada.', estT({ al:'center', fs:40 })),
          li(160, 262, 860, { bg:'var(--gold-200)' })
        ].concat(passos([
          ['Diagnóstico', 'Leitura completa das rotinas, dados e prazos.'],
          ['Plano de ação', 'Prioridades definidas junto com a gestão.'],
          ['Execução assistida', 'Equipe técnica ao lado do município.'],
          ['Acompanhamento', 'Relatórios e alertas todos os meses.']
        ], 230)) },
        'cartoes-cor':{ nome:'Cartões com faixa de cor', resumo:'Três cartões, cada um com sua cor e número.', cat:'servicos', tema:'papel', H:560, els:[
          tx('rotulo', 70, 76, 400, 'Áreas', estR()), tx('titulo', 70, 104, 640, 'Onde atuamos.', estT({ fs:40 }))
        ].concat(cartoesCor([
          [NAVY, 'Contabilidade', 'Registros, balanços e demonstrativos de acordo com as normas.'],
          [OURO, 'Orçamento', 'Planejamento e execução acompanhados de perto.'],
          ['var(--red-mg)', 'Controle', 'Verificações periódicas que dão segurança às decisões.']
        ], 200)) },
        planos:{ nome:'Pacotes de serviço', resumo:'Três formas de contratar, com o pacote do meio em destaque.', cat:'servicos', tema:'cinza', H:720, els:[
          tx('rotulo', 0, 70, 1180, 'Formas de contratação', estR({ al:'center' })),
          tx('titulo', 190, 98, 800, 'Escolha o acompanhamento ideal.', estT({ al:'center', fs:40 }))
        ].concat(plano(70, 200, 460, false, 'Essencial', 'Para quem precisa de apoio pontual em rotinas específicas.', ['Conferência mensal', 'Alertas de prazo', 'Atendimento por e-mail', 'Relatório trimestral']))
         .concat(plano(425, 180, 500, true, 'Completo', 'Acompanhamento integral da contabilidade, orçamento e controle.', ['Tudo do Essencial', 'Equipe dedicada', 'Visitas técnicas', 'Relatórios mensais']))
         .concat(plano(780, 200, 460, false, 'Sob medida', 'Escopo montado de acordo com a necessidade do município.', ['Diagnóstico inicial', 'Serviços escolhidos', 'Prazos combinados', 'Revisão periódica'])) },
        'numero-grande':{ nome:'Número gigante', resumo:'Um número enorme em destaque, com texto e foto emoldurada.', cat:'numeros', tema:'papel', H:560, els:[
          tx('titulo', 70, 100, 520, '853', estT({ fs:150, lh:1, cor:OURO })),
          tx('subtitulo', 70, 270, 460, 'municípios em Minas Gerais', estS({ fs:26 })),
          tx('texto', 70, 320, 440, 'Cada um com a sua realidade. Por isso o atendimento começa sempre por entender o município.', estP()),
          fo(700, 100, 410, 380, { bg:NAVY }), im(670, 70, 410, 380) ] },
        'atuacao-minas':{ nome:'Atuação por região', resumo:'Ícone de mapa e regiões de Minas com números.', cat:'numeros', tema:'papel', H:540, els:[
          icn('mapa', 70, 90, 64),
          tx('rotulo', 70, 180, 420, 'Presença', estR()),
          tx('titulo', 70, 208, 440, 'Atuação em todas as regiões de Minas.', estT({ fs:40 })),
          tx('texto', 70, 350, 420, 'Troque os números pela quantidade de municípios atendidos em cada região.', estP())
        ].concat(regioes(['Região Central', 'Zona da Mata', 'Sul de Minas', 'Norte de Minas', 'Triângulo Mineiro', 'Vale do Rio Doce'], 600, 90)) },
        selos:{ nome:'Selos de conformidade', resumo:'Quatro selos redondos: LRF, MCASP, SICOM, Transparência.', cat:'confianca', tema:'escuro', H:410, els:[
          tx('titulo', 190, 70, 800, 'Trabalho alinhado às normas.', estT({ al:'center', cor:BRANCO, fs:36 }))
        ].concat(selos([
          ['balanca', 'LRF', 'Lei de Responsabilidade Fiscal'],
          ['documento', 'MCASP', 'Contabilidade aplicada ao setor público'],
          ['calendario', 'SICOM', 'Remessas ao TCE-MG em dia'],
          ['escudo', 'LAI', 'Transparência e acesso à informação']
        ], 150)) },
        'depoimentos-3':{ nome:'Três depoimentos', resumo:'Cartões brancos com aspas, frase, nome e cargo.', cat:'confianca', tema:'cinza', H:600, els:[
          tx('rotulo', 0, 70, 1180, 'Depoimentos', estR({ al:'center' })),
          tx('titulo', 190, 98, 800, 'O que dizem os gestores.', estT({ al:'center', fs:40 }))
        ].concat(depoimentos(['“Os prazos deixaram de ser motivo de preocupação.”', '“Relatórios claros que a equipe inteira entende.”', '“Atendimento rápido e muito bem fundamentado.”'], 210)) },
        municipios:{ nome:'Municípios atendidos', resumo:'Grade de nomes, como um mural de clientes.', cat:'confianca', tema:'claro', H:450, els:[
          tx('titulo', 190, 76, 800, 'Municípios que confiam na WFA.', estT({ al:'center', fs:36 })),
          tx('texto', 240, 136, 700, 'Escreva o nome de cada município ou troque por brasões.', estP({ al:'center' }))
        ].concat(mural(10, 220)) },
        'equipe-redonda':{ nome:'Equipe com fotos redondas', resumo:'Quatro pessoas, fotos em círculo, nome e cargo.', cat:'confianca', tema:'claro', H:530, els:[
          tx('rotulo', 0, 70, 1180, 'Equipe', estR({ al:'center' })),
          tx('titulo', 190, 98, 800, 'Especialistas em gestão pública.', estT({ al:'center', fs:40 }))
        ].concat(pessoasRedondas(4, 200)) },
        checklist:{ nome:'Lista de verificação', resumo:'Título à esquerda e dez itens com visto em duas colunas.', cat:'informacao', tema:'claro', H:500, els:[
          tx('rotulo', 70, 90, 420, 'Acompanhamento', estR()),
          tx('titulo', 70, 118, 420, 'O que conferimos todo mês.', estT({ fs:40 })),
          tx('texto', 70, 260, 400, 'Uma rotina fixa de verificação evita surpresas na prestação de contas.', estP())
        ].concat(vistos(['Execução orçamentária', 'Limites da LRF', 'Gastos com pessoal', 'Remessas do SICOM', 'Índices de saúde e educação', 'Restos a pagar', 'Dívida consolidada', 'Transparência ativa', 'Convênios e repasses', 'Patrimônio e almoxarifado'], 560, 100)) },
        artigo:{ nome:'Texto longo (artigo)', resumo:'Coluna estreita para leitura: título, abertura e parágrafos.', cat:'informacao', tema:'claro', H:820, els:[
          tx('rotulo', 240, 80, 700, 'Artigo', estR()),
          tx('titulo', 240, 108, 700, 'Contabilidade pública como ferramenta de gestão.', estT({ fs:40 })),
          tx('texto', 240, 230, 700, 'Mais do que cumprir obrigações, os números da contabilidade mostram para onde a gestão está indo.', estP({ fs:20, cor:NAVY, lh:1.6 })),
          tx('texto', 240, 330, 700, 'Escreva aqui o primeiro parágrafo. Este modelo tem a largura ideal para leitura confortável, com linhas que não cansam os olhos.', estP()),
          tx('texto', 240, 450, 700, 'Continue o assunto no segundo parágrafo. Dê dois cliques em qualquer texto para editar e use o painel para ajustar tamanho e espaçamento.', estP()),
          tx('subtitulo', 240, 580, 700, 'Um intertítulo para organizar', estS({ fs:24 })),
          tx('texto', 240, 624, 700, 'Intertítulos ajudam quem lê a encontrar o ponto que procura. Termine com uma conclusão ou um convite para conversar.', estP()) ] },
        'fotos-legenda':{ nome:'Três fotos com legenda', resumo:'Fotos altas com legenda em faixa escura.', cat:'imagens', tema:'claro', H:660, els:[
          tx('rotulo', 70, 70, 400, 'Registros', estR()), tx('titulo', 70, 98, 640, 'Presença em todo o estado.', estT({ fs:40 }))
        ].concat(fotosLegenda(['Região Central', 'Zona da Mata', 'Sul de Minas'], 190)) },
        'chamada-foto':{ nome:'Chamada com foto', resumo:'Bloco dourado com frase e botão ao lado de uma foto.', cat:'acao', tema:'claro', H:460, els:[
          fo(70, 60, 560, 340, { bg:OURO }),
          tx('titulo', 110, 104, 480, 'Seu município pronto para a próxima prestação de contas.', estT({ fs:32, cor:'var(--navy-950)' })),
          tx('texto', 110, 236, 470, 'Agende uma conversa e receba um diagnóstico inicial da gestão.', estP({ cor:'var(--navy-900)' })),
          bt(110, 316, 240, 'Agendar conversa', { bg:'var(--navy-950)', cor:BRANCO }),
          im(630, 60, 480, 340) ] },
        'contato-cartoes':{ nome:'Contato em cartões', resumo:'Telefone, e-mail e endereço em três cartões com ícone.', cat:'acao', tema:'papel', H:500, els:[
          tx('titulo', 190, 70, 800, 'Estamos perto de você.', estT({ al:'center', fs:40 }))
        ].concat(cartoesContato([['telefone', 'Telefone', '(00) 0000-0000'], ['email', 'E-mail', 'contato@seudominio.com.br'], ['local', 'Endereço', 'Cidade · Minas Gerais']], 170)) },
        material:{ nome:'Material para baixar', resumo:'Destaque para um guia ou arquivo, com ícone e botão.', cat:'acao', tema:'escuro', H:420, els:[
          fo(70, 70, 1040, 280, { bg:'rgba(255,255,255,.05)', bw:[1, 1, 1, 1], bc:'rgba(255,255,255,.14)' }),
          icn('documento', 120, 150, 80),
          tx('rotulo', 240, 120, 520, 'Material gratuito', estR({ cor:'var(--gold-400)' })),
          tx('titulo', 240, 148, 540, 'Guia de obrigações fiscais 2027.', estT({ fs:34, cor:BRANCO })),
          tx('texto', 240, 232, 520, 'Calendário com os principais prazos do ano para prefeituras mineiras.', estP({ cor:CLARO, fs:15 })),
          bt(830, 180, 240, 'Baixar o guia') ] },
        /* ----- seções feitas para os modelos de página (também ficam na galeria) ----- */
        'capa-diagonal':{ nome:'Capa com foto em diagonal', resumo:'Fundo azul, título forte e a foto entrando em diagonal pela direita.', cat:'apresentacao', tema:'escuro', H:620, els:[
          largo(Object.assign(comFoto(im(0, 0, 1180, 620, { clip:'polygon(60% 0%, 100% 0%, 100% 100%, 48% 100%)' }), 'assets/img/hero.jpg'), { mob:false })),
          largo(Object.assign(fo(0, 0, 1180, 620, { bg:OURO, clip:'polygon(59.5% 0%, 60% 0%, 48% 100%, 47.5% 100%)' }), { mob:false })),
          li(70, 150, 64),
          tx('titulo', 70, 176, 600, 'Contabilidade pública sem sobressaltos.', estT({ cor:BRANCO, fs:52, lh:1.06 })),
          tx('texto', 70, 330, 450, 'Escrituração, balancetes e demonstrativos entregues no prazo, com conferência técnica em cada etapa.', estP({ cor:CLARO, fs:18 })),
          bt(70, 452, 250, 'Pedir uma proposta', null, '#formulario'),
          bt(340, 452, 220, 'Ligar para a WFA', { bg:'transparent', bw:[1, 1, 1, 1], bc:'rgba(255,255,255,.55)', cor:BRANCO }, 'tel:+5534999258103') ] },
        incluido:{ nome:'O que está incluído', resumo:'Título e convite no alto, seis itens com marcação dourada embaixo.', cat:'servicos', tema:'claro', H:540, els:[
          tx('titulo', 70, 90, 700, 'O que está incluído.', estT({ fs:42 })),
          tx('texto', 70, 158, 600, 'Um pacote completo para a rotina contábil, sem surpresas no fim do mês.', estP()),
          bt(860, 148, 250, 'Pedir uma proposta', null, '#formulario')
        ].concat(itensMarcados([
          ['Escrituração contábil', 'Lançamentos conferidos e conciliados todo mês.'],
          ['Balancetes mensais', 'Relatórios claros para acompanhar a execução.'],
          ['Prestação de contas', 'Documentos organizados e enviados no prazo.'],
          ['Relatórios fiscais', 'Anexos revisados antes de cada envio.'],
          ['Alertas de prazo', 'Avisos com antecedência para nada ficar para trás.'],
          ['Atendimento direto', 'Um especialista que conhece a sua rotina.']
        ])) },
        'etapas-ouro':{ nome:'Etapas com números grandes', resumo:'Fundo azul e quatro cartões com números dourados, um por etapa.', cat:'servicos', tema:'escuro', H:500, els:[
          tx('titulo', 70, 80, 600, 'Como funciona.', estT({ fs:42, cor:BRANCO }))
        ].concat(etapasOuro([
          ['Diagnóstico', 'Levantamos rotinas, dados e prazos.'],
          ['Plano de trabalho', 'Definimos entregas, responsáveis e calendário.'],
          ['Execução', 'Rotina contábil feita e conferida mês a mês.'],
          ['Acompanhamento', 'Relatórios e reuniões para decidir com segurança.']
        ])) },
        'duvidas-lado':{ nome:'Dúvidas em duas colunas', resumo:'Título e convite no alto, quatro perguntas com resposta em duas colunas.', cat:'informacao', tema:'papel', H:570, els:[
          tx('titulo', 70, 90, 700, 'Dúvidas frequentes.', estT({ fs:42 })),
          tx('texto', 70, 158, 600, 'Não encontrou o que procurava? Fale direto com a equipe.', estP()),
          bt(860, 148, 250, 'Tirar uma dúvida', null, '#formulario')
        ].concat(perguntasEmLista([
          ['Quanto tempo leva para começar?', 'Depois da conversa inicial, o diagnóstico fica pronto em poucos dias e o trabalho começa em seguida.'],
          ['Vocês atendem clientes de qualquer porte?', 'Sim. O atendimento é ajustado ao tamanho e à rotina de cada cliente.'],
          ['Como acompanho o andamento?', 'Com relatórios mensais e contato direto com o responsável técnico.'],
          ['Preciso trocar o sistema que já uso?', 'Não. Trabalhamos com o sistema que você já utiliza.']
        ])) },
        'faixa-ouro':{ nome:'Faixa dourada com chamada', resumo:'Fundo dourado, frase forte e botão escuro.', cat:'acao', tema:'claro', H:300, els:[
          largo(fo(0, 0, 1180, 300, { bg:OURO })),
          tx('titulo', 70, 92, 760, 'Vamos colocar as contas em ordem?', estT({ fs:40, cor:'var(--navy-950)' })),
          tx('texto', 70, 160, 620, 'Uma conversa rápida para entender a sua necessidade.', estP({ cor:'var(--navy-900)', fs:17 })),
          bt(860, 124, 250, 'Falar com a WFA', { bg:'var(--navy-950)', cor:BRANCO }, '#formulario') ] },
        'capa-editorial':{ nome:'Capa editorial', resumo:'Título enorme em fundo areia, texto curto e foto à direita.', cat:'apresentacao', tema:'papel', H:690, els:[
          li(70, 96, 80),
          tx('titulo', 70, 124, 960, 'Contas públicas tratadas com rigor e proximidade.', estT({ fs:66, lh:1.04 })),
          tx('texto', 70, 330, 480, 'Uma equipe dedicada à contabilidade e à gestão pública em Minas Gerais, com atendimento de perto e linguagem clara.', estP({ fs:18 })),
          bt(70, 480, 240, 'Fale com a WFA', null, '#formulario'),
          fo(700, 322, 410, 310, { bg:OURO }),
          comFoto(im(680, 302, 410, 310, { pos:'right' }), 'assets/img/hero.jpg') ] },
        'equipe-iniciais':{ nome:'Equipe com iniciais', resumo:'Quatro cartões com as iniciais em círculo, nome e cargo; não precisa de foto.', cat:'confianca', tema:'claro', H:470, els:[
          tx('titulo', 70, 80, 700, 'Quem cuida do seu atendimento.', estT({ fs:40 }))
        ].concat(cartoesIniciais([['AB', 'Nome da pessoa', 'Contador responsável'], ['CD', 'Nome da pessoa', 'Planejamento e orçamento'], ['EF', 'Nome da pessoa', 'Controle interno'], ['GH', 'Nome da pessoa', 'Atendimento']])) },
        'valores-cartoes':{ nome:'Valores em cartões', resumo:'Fundo azul e quatro cartões, cada um com uma palavra em dourado.', cat:'confianca', tema:'escuro', H:570, els:[
          tx('titulo', 70, 90, 340, 'No que acreditamos.', estT({ fs:44, cor:BRANCO })),
          tx('texto', 70, 220, 320, 'Princípios que guiam cada entrega, do primeiro contato à prestação de contas.', estP({ cor:CLARO }))
        ].concat(cartoesValor([
          ['Rigor', 'Cada número conferido antes de sair daqui.'],
          ['Clareza', 'Relatórios que qualquer gestor entende.'],
          ['Proximidade', 'Atendimento de quem conhece a sua realidade.'],
          ['Compromisso', 'Prazos cumpridos, do começo ao fim.']
        ])) },
        'numeros-linha':{ nome:'Números em cartões', resumo:'Fundo branco e quatro cartões areia com números dourados grandes.', cat:'numeros', tema:'claro', H:290, els:
          numerosEmLinha([['853', 'municípios em Minas Gerais'], ['00', 'anos de experiência'], ['00', 'clientes atendidos'], ['100%', 'foco na gestão pública']]) },
        'capa-vantagens':{ nome:'Capa com vantagens', resumo:'Fundo azul em degradê, frase forte, três vantagens e botão.', cat:'apresentacao', tema:'escuro', H:640, els:[
          largo(fo(0, 0, 1180, 640, { grad:'linear-gradient(135deg, #0d3150 0%, #051521 72%)' })),
          Object.assign(fo(690, -60, 640, 640, { circ:true, grad:'radial-gradient(circle, rgba(195,154,87,.32) 0%, rgba(195,154,87,0) 68%)' }), { mob:false }),
          Object.assign(fo(790, 110, 400, 400, { circ:true, bg:'transparent', bw:[1, 1, 1, 1], bc:'rgba(214,180,118,.4)' }), { mob:false }),
          Object.assign(fo(880, 200, 220, 220, { circ:true, bg:'transparent', bw:[1, 1, 1, 1], bc:'rgba(214,180,118,.25)' }), { mob:false }),
          Object.assign(icn('escudo', 940, 260, 100, { cor:'var(--gold-400)' }), { mob:false }),
          tx('titulo', 70, 110, 600, 'Sua prestação de contas aprovada, sem correria.', estT({ fs:56, lh:1.05, cor:BRANCO })),
          icn('check', 70, 322, 22, { cor:'var(--gold-400)' }), tx('texto', 106, 318, 560, 'Diagnóstico da situação atual', estP({ fs:17, cor:BRANCO, lh:1.5 })),
          icn('check', 70, 370, 22, { cor:'var(--gold-400)' }), tx('texto', 106, 366, 560, 'Equipe especializada em gestão pública', estP({ fs:17, cor:BRANCO, lh:1.5 })),
          icn('check', 70, 418, 22, { cor:'var(--gold-400)' }), tx('texto', 106, 414, 560, 'Atendimento em todas as regiões de Minas', estP({ fs:17, cor:BRANCO, lh:1.5 })),
          bt(70, 500, 260, 'Quero ser contatado', null, '#formulario') ] },
        'depoimento-ouro':{ nome:'Depoimento em fundo dourado', resumo:'Uma frase grande de cliente sobre fundo dourado claro.', cat:'confianca', tema:'claro', H:380, els:[
          largo(fo(0, 0, 1180, 380, { bg:'var(--gold-200)' })),
          icn('aspas', 70, 86, 56, { cor:'var(--navy-900)' }),
          tx('titulo', 160, 84, 900, '“Deixamos de correr atrás dos prazos. Hoje sabemos exatamente onde estamos.”', estT({ fs:36, lh:1.25, it:'italic', fw:'600' })),
          li(160, 218, 60, { bg:'var(--navy-900)' }),
          tx('subtitulo', 160, 244, 600, 'Nome da pessoa', estS({ fs:18 })),
          tx('texto', 160, 274, 600, 'Cargo · Município (MG)', estP({ fs:14, cor:'var(--navy-800)' })) ] },
        'artigo-abertura':{ nome:'Abertura de artigo', resumo:'Título centralizado, autoria e foto larga, para textos longos.', cat:'informacao', tema:'claro', H:820, els:[
          tx('titulo', 150, 90, 880, 'Como se preparar para o fechamento do exercício.', estT({ fs:54, lh:1.08, al:'center' })),
          li(560, 242, 60),
          tx('texto', 190, 268, 800, 'Por Equipe WFA  ·  Leitura de 5 minutos', estP({ al:'center', fs:14 })),
          comFoto(im(150, 340, 880, 420), 'assets/img/hero.jpg') ] },
        'citacao-barra':{ nome:'Citação com barra dourada', resumo:'Frase em destaque com uma barra dourada à esquerda.', cat:'informacao', tema:'papel', H:320, els:[
          fo(220, 80, 5, 160, { bg:OURO }),
          tx('titulo', 260, 80, 700, '“Planejar o fechamento com antecedência evita retrabalho e apontamentos.”', estT({ fs:32, lh:1.3, it:'italic', fw:'500' })),
          tx('texto', 260, 214, 700, 'Equipe WFA', estP({ fs:14 })) ] },
        'contato-painel':{ nome:'Contato em painel azul', resumo:'Boas-vindas à esquerda e um painel azul com telefone, e-mail e região.', cat:'acao', tema:'claro', H:560, els:[
          tx('titulo', 70, 110, 540, 'Vamos conversar.', estT({ fs:56, lh:1.05 })),
          tx('texto', 70, 210, 420, 'Conte o que você precisa. Respondemos em até um dia útil, por telefone ou e-mail.', estP({ fs:18 })),
          bt(70, 330, 250, 'Escrever mensagem', null, '#formulario'),
          fo(620, 70, 490, 420, { bg:NAVY, sh:2 })
        ].concat(linhasDeContato([['telefone', 'Telefone', '(34) 99925-8103'], ['email', 'E-mail', 'contato@wfagestaopublica.com.br'], ['local', 'Região', 'Minas Gerais · Brasil']], 660, 112)) },
        'numero-azul':{ nome:'Número gigante em azul', resumo:'Um número enorme em dourado sobre azul, com frase e botão.', cat:'numeros', tema:'escuro', H:560, els:[
          Object.assign(icn('mapa', 760, 110, 340, { cor:OURO, op:0.3 }), { mob:false }),
          tx('titulo', 70, 90, 620, '853', estT({ fs:200, lh:0.9, cor:'var(--gold-400)' })),
          tx('subtitulo', 70, 302, 560, 'municípios em Minas Gerais.', estS({ fs:30, cor:BRANCO })),
          tx('texto', 70, 362, 520, 'Atendemos em todas as regiões do estado, presencialmente ou a distância.', estP({ cor:CLARO, fs:17 })),
          bt(70, 460, 240, 'Fale com a WFA', null, '#formulario') ] },
        trajetoria:{ nome:'Trajetória', resumo:'Linha do tempo com quatro marcos, ano em dourado e texto embaixo.', cat:'confianca', tema:'papel', H:460, els:[
          tx('titulo', 70, 80, 700, 'Nossa trajetória.', estT({ fs:42 })),
          li(70, 214, 1040, { bg:'var(--line)' })
        ].concat(marcos([['20XX', 'Início das atividades', 'Conte como e por que a WFA começou.'], ['20XX', 'Um marco importante', 'Uma conquista, um novo serviço ou uma parceria.'],
          ['20XX', 'Outro marco', 'Mais uma etapa que vale mostrar.'], ['Hoje', 'Onde estamos agora', 'O tamanho da equipe e quem a WFA atende.']])) },
        beneficios:{ nome:'Vantagens em cartões', resumo:'Três cartões areia com ícone em círculo azul, título e texto.', cat:'apresentacao', tema:'claro', H:470, els:[
          tx('titulo', 70, 80, 800, 'O que você ganha com a WFA.', estT({ fs:42 }))
        ].concat(cartoesVantagem([['escudo', 'Segurança técnica', 'Rotinas conferidas e alinhadas às normas, com menos risco de apontamentos.'],
          ['grafico', 'Decisão com dados', 'Relatórios claros para decidir com base nos números.'], ['pessoas', 'Atendimento próximo', 'Uma equipe que conhece a sua realidade e responde rápido.']])) },
        'regioes-grade':{ nome:'Regiões em cartões', resumo:'Seis cartões com o nome da região e um número em dourado.', cat:'numeros', tema:'papel', H:540, els:[
          tx('titulo', 70, 80, 700, 'Presença em todas as regiões.', estT({ fs:42 })),
          tx('texto', 70, 148, 640, 'Municípios atendidos em cada região de Minas Gerais.', estP())
        ].concat(cartoesRegiao(['Região Central', 'Zona da Mata', 'Sul de Minas', 'Norte de Minas', 'Triângulo Mineiro', 'Vale do Rio Doce'])) }
      };

      /* galeria: miniaturas desenhadas pelo mesmo motor da tela, em escala */
      var galeria = null, menuElementos = null;
      /* ---------- modelos de página (Site > Páginas > Nova página) ----------
         Cada um é uma sequência de seções da galeria; depois de criada, a página se
         edita livremente como qualquer outra. Sem o rótulo pequeno acima dos títulos. */
      var MODELOS_PAGINA = {
        branco:{ nome:'Em branco', resumo:'Só o cabeçalho e o rodapé do site. Você escolhe cada seção.', secoes:[] },
        servico:{ nome:'Serviço', resumo:'Capa com foto em diagonal, o que está incluído, etapas, dúvidas e faixa dourada.', secoes:['capa-diagonal', 'incluido', 'etapas-ouro', 'duvidas-lado', 'faixa-ouro'] },
        institucional:{ nome:'Institucional', resumo:'Capa editorial, valores, números, trajetória e equipe.', secoes:['capa-editorial', 'valores-cartoes', 'numeros-linha', 'trajetoria', 'equipe-iniciais', 'faixa-ouro'] },
        captacao:{ nome:'Captação', resumo:'Página de campanha: capa com vantagens, cartões, comparação, depoimento e formulário.', secoes:['capa-vantagens', 'beneficios', 'comparativo', 'depoimento-ouro', 'formulario'] },
        artigo:{ nome:'Artigo ou orientação', resumo:'Abertura com foto, texto longo, citação e material para baixar.', secoes:['artigo-abertura', 'artigo', 'citacao-barra', 'material'] },
        contato:{ nome:'Contato', resumo:'Boas-vindas, painel com telefone e e-mail, e formulário.', secoes:['contato-painel', 'formulario'] },
        atuacao:{ nome:'Atuação', resumo:'Número gigante, regiões de Minas, municípios atendidos e chamada.', secoes:['numero-azul', 'regioes-grade', 'municipios', 'chamada'] }
      };
      // 'modelo:tema' troca o fundo da seção dentro do modelo de página (ex.: 'linha-tempo:papel')
      function partesDoItem(item) { var p = String(item).split(':'); return { id:p[0], tema:TEMAS[p[1]] ? p[1] : '' }; }
      // monta as seções do modelo de uma vez (página nova, antes da primeira edição)
      function montarModeloDePagina(id) {
        var mp = MODELOS_PAGINA[id];
        if (!mp || !mp.secoes.length) return;
        var feitas = {};
        // o formulário nasce primeiro: os botões das outras seções passam a levar até ele
        mp.secoes.forEach(function (item, i) { if (partesDoItem(item).id === 'formulario') feitas[i] = novaSecaoDeModelo('formulario'); });
        mp.secoes.forEach(function (item, i) {
          if (feitas[i]) return;
          var it = partesDoItem(item);
          var nova = novaTelaDeModelo(it.id, true);
          if (!nova) return;
          if (it.tema) layout.secoes.novas[nova].tema = it.tema;
          feitas[i] = nova;
        });
        var criadas = mp.secoes.map(function (x, i) { return feitas[i]; }).filter(Boolean);
        layout.secoes.ordem = ordemAtualDasSecoes().filter(function (k) { return criadas.indexOf(k) === -1; }).concat(criadas);
        reconstruir();
        criadas.forEach(function (k) { if (layout.secoes.novas[k].modelo === 'tela') medirTextosDaTela(k); });
      }
      // para a galeria de modelos de página do sistema
      window.wfaModelosPagina = Object.keys(MODELOS_PAGINA).map(function (id) {
        var m = MODELOS_PAGINA[id];
        return { id:id, nome:m.nome, resumo:m.resumo, secoes:m.secoes.map(function (item) { var sid = partesDoItem(item).id; return sid === 'formulario' ? MODELOS.formulario.nome : MODELOS_TELA[sid].nome; }) };
      });
      // miniatura da página: as seções do modelo empilhadas, na largura pedida
      window.wfaMiniaturaPagina = function (id, largura) {
        var mp = MODELOS_PAGINA[id];
        var caixa = document.createElement('span');
        caixa.className = 'ed-mini-pagina';
        if (!mp) return caixa;
        var escala = (largura || 220) / 1228;
        var altura = 0;
        mp.secoes.forEach(function (item) {
          var sid = partesDoItem(item).id;
          var palco = document.createElement('span');
          palco.className = 'ed-mini-escala';
          palco.style.transform = 'scale(' + escala + ')';
          palco.style.top = Math.round(altura) + 'px';
          if (sid === 'formulario') {
            var f = document.createElement('span');
            f.className = 'ed-mini-form ed-mini-form-grande';
            f.innerHTML = '<i></i><i></i><i></i><i></i><b></b>';
            palco.appendChild(f);
            altura += 420 * escala;
          } else {
            palco.appendChild(miniaturaDoModelo(sid, partesDoItem(item).tema));
            altura += MODELOS_TELA[sid].H * escala;
          }
          caixa.appendChild(palco);
        });
        caixa.style.height = Math.max(Math.round(altura), 60) + 'px';
        return caixa;
      };
      function fecharMenus() {
        if (menuModelos) { menuModelos.remove(); menuModelos = null; }
        if (menuElementos) { menuElementos.remove(); menuElementos = null; }
        fecharArranjo();
        if (galeria) { galeria.remove(); galeria = null; }
      }
      function miniaturaDoModelo(id, tema) {
        var m = MODELOS_TELA[id];
        var sec = { modelo:'tela', tema:tema || m.tema, W:1180, H:m.H, els:m.els.map(function (d, i) { var e = normalizarElTela(Object.assign({}, d, { id:'k' + (i + 1) })); if (e) e.texto = d.texto; return e; }).filter(Boolean) };
        var secEl = criarElementoTela('mini', sec);
        secEl.removeAttribute('data-secao-livre');
        secEl.removeAttribute('aria-label');
        secEl.setAttribute('aria-hidden', 'true');
        sec.els.forEach(function (e) {
          var dom = secEl.querySelector('[data-tela-el="' + e.id + '"]');
          var txt = dom && dom.querySelector('[data-bloco]');
          if (txt) { txt.textContent = e.texto || TIPOS_TELA[e.t].texto || ''; txt.removeAttribute('data-bloco'); txt.removeAttribute('href'); }
          var img = dom && dom.querySelector('img');
          if (img) img.removeAttribute('data-imagem');
          var vazia = dom && dom.querySelector('.tela-img-vazia');
          if (vazia) vazia.removeAttribute('data-cms-inline-img');
          // modelo que já vem com uma foto do site
          var d = m.els[Number(e.id.slice(1)) - 1];
          if (img && d && d.src) { img.src = '/' + d.src; img.hidden = false; }
        });
        return secEl;
      }
      function abrirGaleria(depoisDe) {
        fecharMenus();
        var cats = '<button type="button" class="ativo" data-galeria-cat="">Todos</button>' + Object.keys(CATEGORIAS).map(function (c) {
          return '<button type="button" data-galeria-cat="' + c + '">' + CATEGORIAS[c] + '</button>';
        }).join('');
        galeria = el('div', 'ed-ui ed-galeria',
          '<div class="ed-galeria-caixa" role="dialog" aria-modal="true" aria-label="Modelos de seção">' +
          '<header><div><small>Nova seção</small><h3>Escolha um ponto de partida</h3><p><b>' + Object.keys(MODELOS_TELA).length + ' modelos.</b> Depois de inserir, tudo se move, muda de tamanho e pode ser trocado.</p></div>' +
          botao(ic('x'), 'Fechar', 'galeria-fechar', null, 'ed-fechar') + '</header>' +
          '<nav class="ed-galeria-cats">' + cats + '</nav><div class="ed-galeria-grade">' +
          modelosEmOrdem().map(function (id) {
            var m = MODELOS_TELA[id];
            return '<button type="button" class="ed-modelo" data-cat="' + m.cat + '" data-ed-acao="galeria-usar" data-ed-arg="' + id + '|' + escapeAttr(depoisDe || '') + '">' +
              '<span class="ed-mini" data-mini="' + id + '"></span><b>' + m.nome + '</b><small>' + m.resumo + '</small></button>';
          }).join('') +
          '<button type="button" class="ed-modelo" data-cat="acao" data-ed-acao="modelo" data-ed-arg="formulario|' + escapeAttr(depoisDe || '') + '">' +
            '<span class="ed-mini ed-mini-form" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b></span><b>' + MODELOS.formulario.nome + '</b><small>Título e texto ao lado de um formulário. Os pedidos chegam na aba Contatos do sistema.</small></button>' +
          '</div></div>');
        document.body.appendChild(galeria);
        Array.prototype.forEach.call(galeria.querySelectorAll('[data-mini]'), function (caixa) {
          var id = caixa.getAttribute('data-mini');
          var largura = caixa.clientWidth || 260;
          var escala = largura / 1228;
          var palco = el('span', 'ed-mini-escala');
          palco.style.transform = 'scale(' + escala + ')';
          palco.appendChild(miniaturaDoModelo(id));
          caixa.style.height = Math.round(MODELOS_TELA[id].H * escala) + 'px';
          caixa.appendChild(palco);
        });
        galeria.addEventListener('click', function (evento) {
          var cat = evento.target.closest('[data-galeria-cat]');
          if (cat) {
            var c = cat.getAttribute('data-galeria-cat');
            Array.prototype.forEach.call(galeria.querySelectorAll('[data-galeria-cat]'), function (b) { b.classList.toggle('ativo', b === cat); });
            Array.prototype.forEach.call(galeria.querySelectorAll('.ed-modelo'), function (b) { b.hidden = Boolean(c) && b.getAttribute('data-cat') !== c; });
            return;
          }
          if (evento.target === galeria) fecharMenus();
        });
      }
      // cria a seção a partir do modelo (sem rolar, selecionar nem avisar); semRotulo tira
      // o rótulo pequeno de cima do título, que as páginas novas não usam
      function novaTelaDeModelo(modeloId, semRotulo) {
        var m = MODELOS_TELA[modeloId];
        if (!m) return null;
        var secId = proximoId(Object.keys(layout.secoes.novas), 'nova-');
        var sec = { modelo:'tela', tema:m.tema, W:1180, H:m.H, els:[] };
        m.els.forEach(function (d, i) {
          if (semRotulo && d.t === 'rotulo') return;
          var e = normalizarElTela(Object.assign({}, d, { id:'k' + (i + 1) }));
          if (!e) return;
          // numa página nova o formulário do fim da homepage fica em outro endereço
          if (PAGINA && e.href === '#contato') e.href = '/#contato';
          if (e.href === '#formulario') {
            var form = PAGINA ? Object.keys(layout.secoes.novas).filter(function (k) { return layout.secoes.novas[k].modelo === 'formulario'; })[0] : null;
            e.href = form ? '#' + form : PAGINA ? '/#contato' : '#contato';
          }
          sec.els.push(e);
          if (TIPOS_DE_TEXTO[e.t]) alteracoes['sec:' + secId + '|' + e.id] = d.texto || TIPOS_TELA[e.t].texto;
          if (e.t === 'imagem' && d.src) imagensCopiadas['sec:' + secId + '|' + e.id] = d.src;
        });
        layout.secoes.novas[secId] = sec;
        return secId;
      }
      function criarTelaDeModelo(modeloId, depoisDe) {
        if (!MODELOS_TELA[modeloId]) return;
        guardarDesfazer();
        var secId = novaTelaDeModelo(modeloId, Boolean(PAGINA));
        var ordem = ordemAtualDasSecoes();
        ordem.splice(depoisDe && ordem.indexOf(depoisDe) !== -1 ? ordem.indexOf(depoisDe) + 1 : ordem.length, 0, secId);
        layout.secoes.ordem = ordem;
        estruturaMudou();
        medirTextosDaTela(secId);
        gravarRascunho();
        var nova = secaoPorChave(secId);
        if (nova) nova.scrollIntoView({ behavior:'smooth', block:'start' });
        selecionar({ tipo:'secao', chave:secId });
        toast('Seção criada. Arraste os elementos, use as alças para redimensionar e dê dois cliques nos textos para escrever.');
      }
      function medirTextosDaTela(secId) {
        var sec = layout.secoes.novas[secId];
        if (!sec || sec.modelo !== 'tela') return;
        sec.els.forEach(function (e) { if (e.ha) medirAlturaTexto(domDaTela(secId, e.id), e, sec); });
      }
      function abrirMenuElementos(ancora, secId) {
        if (!camada) return;
        var aberto = menuElementos && menuElementos._ancora === ancora;
        fecharMenus();
        if (aberto) return;
        var itens = [['titulo', 'T', 'Título'], ['subtitulo', 'T', 'Subtítulo'], ['texto', '¶', 'Texto'], ['rotulo', 'ABC', 'Rótulo'], ['botao', '▭', 'Botão'],
          ['imagem', '▨', 'Imagem'], ['forma', '■', 'Retângulo'], ['circulo', '●', 'Círculo'], ['linha', '—', 'Linha'], ['icone', '✓', 'Ícone']];
        menuElementos = el('div', 'ed-menu-elementos', '<p>Adicionar à tela</p><div>' + itens.map(function (i) {
          return '<button type="button" data-ed-acao="tela-add" data-ed-arg="' + escapeAttr(secId) + '|' + i[0] + '">' + ic(i[0]) + '<span>' + i[2] + '</span></button>';
        }).join('') + '</div><small>O elemento aparece no meio da parte visível da seção.</small>');
        menuElementos._ancora = ancora;
        camada.appendChild(menuElementos);
        posicionarCamada();
      }
      /* ---------- converter uma seção do arquivo em tela livre ----------
         Mede cada texto, imagem e caixa visível da seção como está na tela e
         recria tudo como elementos livres, com as mesmas cores e fontes.
         Formulário e cartões de Soluções seguem inteiros (peças vivas).
         A seção original fica guardada, escondida, para voltar a ela. */
      var PECA_SEL = 'form, .service-grid, iframe, video, canvas, input, textarea, select';
      function corVisivel(c) {
        var m = /rgba?\(([^)]+)\)/.exec(c || '');
        if (!m) return false;
        var p = m[1].split(',');
        return p.length < 4 || parseFloat(p[3]) > 0.02;
      }
      function primeiraFamilia(ff) { return String(ff || '').split(',')[0].replace(/["']/g, '').trim().toLowerCase(); }
      function fonteDoComputado(ff, secEl) {
        if (ff === window.getComputedStyle(secEl).fontFamily) return '';
        var p = primeiraFamilia(ff);
        if (p === primeiraFamilia(window.getComputedStyle(secEl).getPropertyValue('--fonte-titulos'))) return 'titulos';
        var f = FONTES.find(function (x) { return primeiraFamilia(x.css) === p; });
        return f ? f.id : '';
      }
      function lados(cs, prefixo, sufixo) { return ['Top', 'Right', 'Bottom', 'Left'].map(function (l) { return cs[prefixo + l + (sufixo || '')]; }); }
      function bordaVisivel(cs) {
        return ['Top', 'Right', 'Bottom', 'Left'].some(function (l) { return cs['border' + l + 'Style'] !== 'none' && parseFloat(cs['border' + l + 'Width']) > 0 && corVisivel(cs['border' + l + 'Color']); });
      }
      function temCaixaVisivel(cs) {
        return corVisivel(cs.backgroundColor) || (cs.backgroundImage && cs.backgroundImage !== 'none') || bordaVisivel(cs) || (cs.boxShadow && cs.boxShadow !== 'none');
      }
      function anguloDe(transform) {
        var m = /^matrix\(([^,]+),\s*([^,]+)/.exec(transform || '');
        if (!m) return 0;
        return Math.round(Math.atan2(parseFloat(m[2]), parseFloat(m[1])) * 180 / Math.PI);
      }
      function estiloDeTexto(cs, secEl) {
        var fs = parseFloat(cs.fontSize) || 16;
        var s = { fs:Math.round(fs * 10) / 10 };
        var f = fonteDoComputado(cs.fontFamily, secEl);
        if (f) s.fonte = f;
        var fw = String(Math.min(900, Math.max(300, Math.round((parseInt(cs.fontWeight, 10) || 400) / 100) * 100)));
        if (fw !== '400') s.fw = fw;
        if (cs.fontStyle === 'italic') s.it = 'italic';
        if (cs.textTransform === 'uppercase') s.tt = 'uppercase';
        s.lh = Math.round((cs.lineHeight === 'normal' ? 1.2 : parseFloat(cs.lineHeight) / fs) * 100) / 100;
        var ls = cs.letterSpacing === 'normal' ? 0 : parseFloat(cs.letterSpacing) / fs;
        if (ls) s.ls = Math.round(ls * 1000) / 1000;
        var cor = corTela(cs.color);
        if (cor) s.cor = cor;
        var al = cs.textAlign === 'start' ? 'left' : cs.textAlign === 'end' ? 'right' : cs.textAlign;
        if (al === 'center' || al === 'right' || al === 'justify') s.al = al;
        return s;
      }
      // triângulo feito com bordas (uma lateral colorida, as vizinhas transparentes)
      function trianguloCss(cs) {
        var L = ['Top', 'Right', 'Bottom', 'Left'];
        var w = L.map(function (l) { return cs['border' + l + 'Style'] === 'none' ? 0 : parseFloat(cs['border' + l + 'Width']) || 0; });
        var vis = L.map(function (l, i) { return w[i] > 0 && corVisivel(cs['border' + l + 'Color']); });
        var lado = -1;
        vis.forEach(function (v, i) { if (v) lado = lado === -1 ? i : -2; });
        if (lado < 0) return null;
        var a = (lado + 1) % 4, b = (lado + 3) % 4, oposto = (lado + 2) % 4;
        if (!(w[a] > 0 && w[b] > 0 && !vis[a] && !vis[b] && w[oposto] === 0)) return null;
        var clip = ['polygon(0 100%, 50% 0, 100% 100%)', 'polygon(0 0, 100% 50%, 0 100%)', 'polygon(0 0, 100% 0, 50% 100%)', 'polygon(100% 0, 100% 100%, 0 50%)'];
        // a borda de baixo colorida aponta para cima, e assim por diante
        return { cor:corTela(cs['border' + L[lado] + 'Color']), clip:clip[(lado + 2) % 4] };
      }
      function estiloDeCaixa(cs, s) {
        var tri = trianguloCss(cs);
        if (tri) { s.bg = tri.cor; s.clip = tri.clip; return s; }
        if (cs.clipPath && cs.clipPath !== 'none') { var cp = clipSeguro(cs.clipPath); if (cp) s.clip = cp; }
        if (corVisivel(cs.backgroundColor)) s.bg = corTela(cs.backgroundColor);
        if (cs.backgroundImage && cs.backgroundImage !== 'none') { var g = gradienteSeguro(cs.backgroundImage); if (g) s.grad = g; }
        var bw = lados(cs, 'border', 'Width').map(function (v, i) {
          var l = ['Top', 'Right', 'Bottom', 'Left'][i];
          return cs['border' + l + 'Style'] !== 'none' && corVisivel(cs['border' + l + 'Color']) ? Math.round(parseFloat(v) || 0) : 0;
        });
        if (bw.some(Boolean)) { s.bw = bw; s.bc = corTela(cs['border' + ['Top', 'Right', 'Bottom', 'Left'][bw.findIndex(Boolean)] + 'Color']) || 'var(--line)'; }
        var raio = cs.borderTopLeftRadius || '';
        if (/%/.test(raio) && parseFloat(raio) >= 50) s.circ = true;
        else if (parseFloat(raio) > 0) s.r = Math.round(parseFloat(raio));
        if (cs.boxShadow && cs.boxShadow !== 'none') {
          var numeros = (cs.boxShadow.match(/-?\d+(\.\d+)?px/g) || []).map(function (n) { return Math.abs(parseFloat(n)); });
          var desfoque = numeros.length > 2 ? numeros[2] : 10;
          s.sh = desfoque < 14 ? 1 : desfoque < 40 ? 2 : 3;
        }
        var op = parseFloat(cs.opacity);
        if (op < 1 && op > 0.04) s.op = Math.round(op * 100) / 100;
        var p = lados(cs, 'padding').map(function (v) { return Math.round(parseFloat(v) || 0); });
        if (p.some(Boolean)) s.p = p;
        var rot = anguloDe(cs.transform);
        if (rot) s.rot = rot;
        return s;
      }
      // spans com cor vinda do CSS (o «controle, clareza» dourado do título) levam a cor junto
      function htmlComCores(el) {
        var copia = el.cloneNode(true);
        var orig = el.querySelectorAll('*'), novos = copia.querySelectorAll('*');
        var corDoPai = window.getComputedStyle(el).color;
        Array.prototype.forEach.call(orig, function (o, i) {
          var c = novos[i];
          if (!c) return;
          var cs = window.getComputedStyle(o);
          var pai = o.parentElement === el ? corDoPai : window.getComputedStyle(o.parentElement).color;
          if (cs.color !== pai) c.style.color = cs.color;
          if (/^(EM|I)$/.test(o.tagName) && cs.fontStyle !== 'italic') c.setAttribute('data-trocar', 'span');
          if (/^(B|STRONG)$/.test(o.tagName) && (parseInt(cs.fontWeight, 10) || 400) < 600) c.setAttribute('data-trocar', 'span');
        });
        Array.prototype.forEach.call(copia.querySelectorAll('[data-trocar]'), function (c) {
          var span = document.createElement('span');
          if (c.style.color) span.style.color = c.style.color;
          while (c.firstChild) span.appendChild(c.firstChild);
          c.parentNode.replaceChild(span, c);
        });
        return sanitizar(copia.innerHTML);
      }
      function temTextoDireto(el) {
        return Array.prototype.some.call(el.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); });
      }
      function textoDoPseudo(el, ps) {
        var c = ps.content || '';
        var m = /^attr\(([\w-]+)\)$/.exec(c);
        if (m) return el.getAttribute(m[1]) || '';
        m = /^"(.*)"$/.exec(c);
        return m ? m[1].replace(/\\"/g, '"') : '';
      }

      function capturarSecao(secEl) {
        var cont = secEl.querySelector(':scope > .container') || secEl;
        var sr = secEl.getBoundingClientRect(), cr = cont.getBoundingClientRect();
        var ox = cr.left, oy = sr.top;
        var r = { W:Math.round(cr.width), H:Math.round(sr.height), els:[], textos:{}, imagens:{}, pendentes:{} };
        var n = 0;
        function novoId() { n += 1; return 'k' + n; }
        function caixa(q) { return { x:Math.round(q.left - ox), y:Math.round(q.top - oy), w:Math.max(1, Math.round(q.width)), h:Math.max(1, Math.round(q.height)) }; }
        function cheia(q) { return q.left <= sr.left + 1 && q.right >= sr.right - 1; }
        // elemento girado: o retângulo da tela é o do giro; vale o tamanho real, no mesmo centro
        function caixaDe(el, cs) {
          var q = el.getBoundingClientRect();
          if (!anguloDe(cs.transform) || !el.offsetWidth) return caixa(q);
          var w = el.offsetWidth, h = el.offsetHeight;
          return { x:Math.round(q.left + q.width / 2 - w / 2 - ox), y:Math.round(q.top + q.height / 2 - h / 2 - oy), w:w, h:h };
        }
        function visivel(el, cs) {
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
          var q = el.getBoundingClientRect();
          return q.width > 0 && q.height > 0;
        }
        function guardarImagem(id, chaveOrigem, url) {
          if (chaveOrigem && imagensPendentes[chaveOrigem]) { r.pendentes[id] = imagensPendentes[chaveOrigem]; return; }
          var caminho = caminhoDoSite(url);
          if (caminho) r.imagens[id] = caminho;
        }
        function addImagem(img, cs) {
          var q = img.getBoundingClientRect();
          var s = estiloDeCaixa(cs, {});
          delete s.p;
          s.fit = ESCOLHAS.fit.indexOf(cs.objectFit) !== -1 ? cs.objectFit : 'cover';
          var pos = (cs.objectPosition || '').split(' ');
          var mapaPos = { '0%':'left', '100%':'right' };
          if (pos[1] === '0%') s.pos = 'top'; else if (pos[1] === '100%') s.pos = 'bottom'; else if (mapaPos[pos[0]]) s.pos = mapaPos[pos[0]];
          var id = novoId();
          var e = Object.assign({ id:id, t:'imagem', s:s }, caixa(q));
          if (img.alt) e.alt = img.alt;
          if (cheia(q)) e.fb = true;
          r.els.push(e);
          guardarImagem(id, img.getAttribute('data-imagem'), img.currentSrc || img.getAttribute('src'));
        }
        function addCaixa(el, cs) {
          var q = el.getBoundingClientRect();
          var s = estiloDeCaixa(cs, {});
          delete s.p;
          // fundo com foto: vira imagem atrás
          var url = /url\(/.test(cs.backgroundImage) ? caminhoDoSite((cs.backgroundImage.match(/url\([^)]*\)/) || [''])[0]) : null;
          if (s.bg || s.grad || s.bw || s.sh) {
            var e = Object.assign({ id:novoId(), t:'forma', s:s }, caixaDe(el, cs));
            if (cheia(q)) e.fb = true;
            r.els.push(e);
          }
          if (url) {
            var id = novoId();
            var ei = Object.assign({ id:id, t:'imagem', s:{ fit:cs.backgroundSize === 'contain' ? 'contain' : 'cover' } }, caixa(q));
            if (cheia(q)) ei.fb = true;
            r.els.push(ei);
            r.imagens[id] = url;
          }
        }
        function addPseudo(el, qual) {
          var ps = window.getComputedStyle(el, qual);
          if (!ps || ps.content === 'none' || ps.content === 'normal' || ps.display === 'none') return;
          if (ps.position !== 'absolute' && ps.position !== 'fixed') return;
          var w = parseFloat(ps.width), h = parseFloat(ps.height);
          if (!(w > 0 && h > 0)) return;
          var q = el.getBoundingClientRect();
          var cs = window.getComputedStyle(el);
          var bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0;
          var br = parseFloat(cs.borderRightWidth) || 0, bb = parseFloat(cs.borderBottomWidth) || 0;
          var left = parseFloat(ps.left), top = parseFloat(ps.top);
          var x = !isNaN(left) ? q.left + bl + left : q.right - br - (parseFloat(ps.right) || 0) - w;
          var y = !isNaN(top) ? q.top + bt + top : q.bottom - bb - (parseFloat(ps.bottom) || 0) - h;
          var texto = textoDoPseudo(el, ps);
          var s = estiloDeCaixa(ps, texto ? estiloDeTexto(ps, secEl) : {});
          if (!texto && !(s.bg || s.grad || s.bw || s.sh)) return;
          var id = novoId();
          var e = { id:id, t:texto ? 'texto' : 'forma', x:Math.round(x - ox), y:Math.round(y - oy), w:Math.round(w) + (texto ? 2 : 0), h:Math.round(h), s:s };
          // texto decorativo (marca-d'água): no celular fica escondido
          if (texto) { e.tag = 'div'; e.mob = false; r.textos[id] = sanitizar(texto.replace(/</g, '&lt;')); }
          r.els.push(e);
        }
        // decoração antes do texto, dentro da mesma caixa (o losango vermelho do rótulo do topo)
        function enfeiteAntes(el, cs, e) {
          var ps = window.getComputedStyle(el, '::before');
          if (!ps || ps.content === 'none' || ps.content === 'normal' || ps.display === 'none' || ps.position === 'absolute') return;
          var w = parseFloat(ps.width), h = parseFloat(ps.height);
          if (!(w > 0 && h > 0) || textoDoPseudo(el, ps)) return;
          var s = estiloDeCaixa(ps, {});
          delete s.p;
          if (!(s.bg || s.grad || s.bw)) return;
          var q = el.getBoundingClientRect();
          var pl = parseFloat(cs.paddingLeft) || 0, pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
          var bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0, bb = parseFloat(cs.borderBottomWidth) || 0;
          var alturaUtil = q.height - bt - bb - pt - pb;
          var x = q.left + bl + pl, y = q.top + bt + pt + (alturaUtil - h) / 2;
          r.els.push({ id:novoId(), t:'forma', x:Math.round(x - ox), y:Math.round(y - oy), w:Math.round(w), h:Math.round(h), s:s });
          var vao = parseFloat(cs.columnGap) || parseFloat(ps.marginRight) || 0;
          e.s.p = e.s.p || [0, 0, 0, 0];
          e.s.p[3] += Math.round(w + vao);
        }
        function tipoDeTexto(el, s) {
          if (/^H[12]$/.test(el.tagName)) return 'titulo';
          if (/^H[3-6]$/.test(el.tagName)) return 'subtitulo';
          if (s.tt === 'uppercase' && s.fs <= 13) return 'rotulo';
          return 'texto';
        }
        function addTexto(el, cs, html) {
          var q = el.getBoundingClientRect();
          var s = estiloDeTexto(cs, secEl);
          var caixaVisivel = temCaixaVisivel(cs);
          estiloDeCaixa(cs, s);
          var botaoReal = /^(A|BUTTON)$/.test(el.tagName) && caixaVisivel;
          // caixinha com o texto no meio (o «2012» do contato)
          if (/grid|flex/.test(cs.display)) {
            if (cs.alignItems === 'center' || cs.alignContent === 'center') s.va = 'middle';
            if (!s.al && (cs.justifyItems === 'center' || cs.justifyContent === 'center')) s.al = 'center';
          }
          var id = novoId();
          var e = Object.assign({ id:id, t:botaoReal ? 'botao' : tipoDeTexto(el, s), s:s }, caixaDe(el, cs));
          var tag = el.tagName.toLowerCase();
          if (!botaoReal) e.tag = /^(h1|h2|h3|h4|p)$/.test(tag) ? tag : 'div';
          if (botaoReal) {
            e.href = hrefSeguro(el.getAttribute('href') || '#contato');
            s.va = 'middle';
            if (!s.al && /center/.test(cs.justifyContent)) s.al = 'center';
          } else if (!caixaVisivel) {
            // folga para a quebra de linha não mudar por arredondamento
            e.ha = true;
            e.w += 3;
            if (s.al === 'right') e.x -= 3; else if (s.al === 'center') e.x -= 1;
          }
          if (cheia(q) && caixaVisivel) e.fb = true;
          enfeiteAntes(el, cs, e);
          r.els.push(e);
          r.textos[id] = html;
        }
        function addSvg(el, cs) {
          var svg = limparSvg(el.outerHTML);
          if (!svg) return;
          var e = Object.assign({ id:novoId(), t:'icone', svg:svg, s:{} }, caixa(el.getBoundingClientRect()));
          var cor = corTela(cs.color);
          if (cor) e.s.cor = cor;
          r.els.push(e);
        }
        function addPeca(el) {
          var caminho = caminhoDaPeca(el, secEl);
          if (!caminho || !registrarPeca(caminho)) return;
          r.els.push(Object.assign({ id:novoId(), t:'peca', peca:caminho, ha:true, s:{} }, caixa(el.getBoundingClientRect())));
        }
        function andar(no) {
          filhosReais(no).forEach(function (c) {
            if (c.matches('br, .ed-ui, .area-barra')) return;
            var cs = window.getComputedStyle(c);
            if (cs.display === 'contents') { andar(c); return; }
            if (!visivel(c, cs)) return;
            if (c.matches(PECA_SEL)) { addPeca(c); return; }
            if (c.tagName === 'IMG') { if (!c.hidden && c.getAttribute('src')) addImagem(c, cs); return; }
            if (c.tagName.toLowerCase() === 'svg') { addSvg(c, cs); return; }
            if (c.hasAttribute('data-bloco')) { addTexto(c, cs, htmlComCores(c)); return; }
            var filhos = filhosReais(c);
            var soInline = filhos.every(function (f) { return /^(B|STRONG|EM|I|SPAN|SMALL|SUP|SUB|U|BR)$/.test(f.tagName) && !f.hasAttribute('data-bloco'); });
            var folhaDeTexto = c.textContent.trim() && soInline && (temTextoDireto(c) || filhos.length);
            // texto com caixa própria leva a caixa junto; forma à parte só se houver foto de fundo
            if (temCaixaVisivel(cs) && (!folhaDeTexto || /url\(/.test(cs.backgroundImage))) addCaixa(c, cs);
            addPseudo(c, '::before');
            if (folhaDeTexto) addTexto(c, cs, htmlComCores(c));
            else andar(c);
            addPseudo(c, '::after');
          });
        }
        var csSec = window.getComputedStyle(secEl);
        var fundo = { c:corVisivel(csSec.backgroundColor) ? csSec.backgroundColor : null, i:csSec.backgroundImage !== 'none' ? csSec.backgroundImage : null, s:csSec.backgroundSize, p:csSec.backgroundPosition, r:csSec.backgroundRepeat };
        if (fundo.i) fundo.i = dividirCamadas(fundo.i).map(function (cam) { return /^url\(/.test(cam) && caminhoDoSite(cam) ? 'url(' + caminhoDoSite(cam) + ')' : cam; }).join(', ');
        r.fundo = limparFundoSecao(fundo);
        addPseudo(secEl, '::before');
        andar(secEl);
        addPseudo(secEl, '::after');
        return r;
      }
      async function converterSecao(k) {
        var secEl = secaoPorChave(k);
        if (!secEl || layout.secoes.novas[k] || telaQueSubstitui(k) || SEM_TELA_LIVRE[k]) return;
        if (window.innerWidth < 1000) { toast('Para converter, use uma janela mais larga, de computador.'); return; }
        if (!await confirmar('Cada texto, imagem e caixa da seção «' + nomeDaSecao(k) + '» passa a mover e mudar de tamanho livremente. A versão original fica guardada: o botão «Original» volta para ela.', 'Tornar a seção livre', 'Converter')) return;
        if (edicaoTexto) terminarEdicaoTexto();
        selecionar(null);
        guardarDesfazer();
        document.body.classList.add('ed-medindo');
        secEl.getBoundingClientRect();
        var r;
        try { r = capturarSecao(secEl); }
        finally { document.body.classList.remove('ed-medindo'); }
        if (!r.els.length) { toast('Não encontrei o que converter nesta seção.'); return; }
        var secId = proximoId(Object.keys(layout.secoes.novas), 'nova-');
        r.els.forEach(function (e) {
          var k2 = 'sec:' + secId + '|' + e.id;
          if (e.id in r.textos) alteracoes[k2] = r.textos[e.id];
          if (r.imagens[e.id]) imagensCopiadas[k2] = r.imagens[e.id];
          if (r.pendentes[e.id]) imagensPendentes[k2] = r.pendentes[e.id];
        });
        var tela = normalizarTela({ modelo:'tela', W:r.W, H:r.H, els:r.els, base:k, fundo:r.fundo });
        tela.tema = 'claro';
        layout.secoes.novas[secId] = tela;
        if (layout.secoes.fundo[k]) layout.secoes.fundo[secId] = layout.secoes.fundo[k];
        var ordem = ordemAtualDasSecoes();
        ordem.splice(ordem.indexOf(k) + 1, 0, secId);
        layout.secoes.ordem = ordem;
        estruturaMudou();
        selecionar({ tipo:'secao', chave:secId });
        toast('Pronto: a seção agora é livre. Arraste qualquer elemento; o botão «Original» volta para a versão anterior.');
      }
      async function voltarAoOriginal(k) {
        var sec = layout.secoes.novas[k];
        if (!sec || !sec.base) return;
        if (!await confirmar('A versão livre desta seção sai e a original volta ao lugar. Dá para recuperar com Desfazer.', 'Voltar ao original', 'Voltar ao original')) return;
        if (edicaoTexto) terminarEdicaoTexto();
        guardarDesfazer();
        delete layout.secoes.novas[k];
        ['ordem', 'ocultas'].forEach(function (c) { layout.secoes[c] = layout.secoes[c].filter(function (x) { return x !== k; }); });
        delete layout.secoes.fundo[k];
        delete layout.secoes.espaco[k];
        esquecerChaves(function (x) { return x.indexOf('sec:' + k + '|') === 0; });
        selecionar(null);
        estruturaMudou();
        toast('A seção voltou a ser a original.');
      }

      /* ---------- seleção e painel de ajustes ---------- */
      var selecao = null;
      var painel = null;
      function elementoSelecionado() {
        if (!selecao) return null;
        if (selecao.tipo === 'secao') return secaoPorChave(selecao.chave);
        if (selecao.tipo === 'bloco') {
          var p = selecao.chave.split('|');
          return document.querySelector('[data-secao-livre="' + escSel(p[0]) + '"] [data-sl-bloco="' + escSel(p[1]) + '"]');
        }
        if (selecao.tipo === 'imagem') return document.querySelector('img[data-imagem="' + escSel(selecao.chave) + '"]');
        if (selecao.tipo === 'tela') { var pt = selecao.chave.split('|'); return domDaTela(pt[0], pt[1]); }
        return elementosDaChave(selecao.chave)[0] || null;
      }
      function selecionar(nova) {
        Array.prototype.forEach.call(document.querySelectorAll('.ed-selecionado'), function (n) { n.classList.remove('ed-selecionado'); });
        selecao = nova && nova.chave ? nova : null;
        var alvo = elementoSelecionado();
        if (alvo && selecao.tipo !== 'secao' && selecao.tipo !== 'tela') alvo.classList.add('ed-selecionado');
        desenharPainel();
        desenharBarraTela();
        posicionarCamada();
      }
      function garantirPainel() {
        if (painel) return painel;
        painel = el('aside', 'ed-ui ed-painel');
        painel.id = 'edPainel';
        painel.hidden = true;
        painel.setAttribute('aria-label', 'Ajustes do elemento');
        document.body.appendChild(painel);
        // uma foto para desfazer no começo de cada mexida no painel
        painel.addEventListener('pointerdown', function (evento) { if (evento.target.closest('input, select, button')) guardarDesfazer(); });
        painel.addEventListener('keydown', function (evento) { if (evento.target.closest('input, select')) guardarDesfazer(); });
        painel.addEventListener('input', aoMexerNoPainel);
        painel.addEventListener('change', aoMexerNoPainel);
        painel.addEventListener('toggle', function (evento) {
          var d = evento.target;
          if (d.matches && d.matches('[data-pn-mais]')) painelAbertos[d.getAttribute('data-pn-mais')] = d.open;
        }, true);
        return painel;
      }
      /* ---- peças do painel ----
         O essencial fica à vista; o resto, em blocos que abrem («Mais…»).
         Todo controle diz só qual propriedade mexe (data-pn-*): quem decide
         onde gravar é pnDefinir, conforme o que está selecionado. */
      var painelAbertos = {};
      var PALETA = [['var(--navy-950)', 'Azul-noite'], ['var(--navy-900)', 'Azul-marinho'], ['var(--navy-700)', 'Azul'], ['var(--gold-500)', 'Dourado'], ['var(--gold-400)', 'Dourado claro'],
        ['var(--gold-200)', 'Areia dourada'], ['var(--paper)', 'Papel'], ['#ffffff', 'Branco'], ['var(--slate)', 'Cinza-azulado'], ['var(--red-mg)', 'Vermelho de Minas']];
      function rgbParaHex(c) {
        var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c || '');
        if (!m) return /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#000000';
        return '#' + [m[1], m[2], m[3]].map(function (x) { return pad2(Number(x).toString(16)); }).join('');
      }
      function hexDaCor(v) {
        if (!v) return '#000000';
        var m = /^var\((--[a-z0-9-]+)\)$/.exec(v);
        if (m) v = window.getComputedStyle(document.querySelector('body > main') || document.documentElement).getPropertyValue(m[1]).trim();
        return rgbParaHex(v);
      }
      function pnSec(titulo, corpo, extra) { return '<section class="pn-sec">' + (titulo ? '<h4>' + titulo + (extra || '') + '</h4>' : '') + corpo + '</section>'; }
      function pnMais(id, titulo, corpo, marcado) {
        return '<details class="pn-mais" data-pn-mais="' + id + '"' + (painelAbertos[id] ? ' open' : '') + '><summary>' + titulo +
          (marcado ? '<i class="pn-ponto" title="Há ajustes aqui"></i>' : '') + '</summary><div class="pn-mais-corpo">' + corpo + '</div></details>';
      }
      function pnLinha(rotulo, controle) { return '<div class="pn-linha"><span>' + rotulo + '</span><div>' + controle + '</div></div>'; }
      function pnSeg(prop, opcoes, atual, classe) {
        return '<div class="pn-seg' + (classe ? ' ' + classe : '') + '">' + opcoes.map(function (o) {
          return '<button type="button" data-pn-set="' + prop + '" data-v="' + escapeAttr(o[0]) + '"' + (String(atual == null ? '' : atual) === String(o[0]) ? ' class="ativo"' : '') +
            ' title="' + escapeAttr(o[2] || '') + '" aria-label="' + escapeAttr(o[2] || o[1]) + '">' + o[1] + '</button>';
        }).join('') + '</div>';
      }
      function pnPasso(prop, valor, unidade, passo) {
        return '<div class="pn-passo"><button type="button" data-pn-passo="' + prop + '" data-d="-' + passo + '" aria-label="Diminuir">' + ic('minus') + '</button>' +
          '<input type="number" data-pn-in="' + prop + '" value="' + valor + '" step="' + passo + '"><i>' + unidade + '</i>' +
          '<button type="button" data-pn-passo="' + prop + '" data-d="' + passo + '" aria-label="Aumentar">' + ic('plus') + '</button></div>';
      }
      function pnFaixa(prop, rotulo, min, max, passo, valor, unidade, mexido) {
        return '<label class="pn-faixa' + (mexido ? ' mexido' : '') + '"><span>' + rotulo + '</span>' +
          '<input type="range" min="' + min + '" max="' + max + '" step="' + passo + '" value="' + valor + '" data-pn-in="' + prop + '">' +
          '<input type="number" min="' + min + '" max="' + max + '" step="' + passo + '" value="' + valor + '" data-pn-in="' + prop + '"><i>' + unidade + '</i>' +
          '<button type="button" data-pn-reset="' + prop + '" title="Voltar ao padrão"' + (mexido ? '' : ' disabled') + '>' + ic('reset') + '</button></label>';
      }
      function pnToggle(prop, rotulo, ativo, ligado, desligado, titulo) {
        return '<button type="button" class="pn-tg' + (ativo ? ' ativo' : '') + '" data-pn-set="' + prop + '" data-v="' + escapeAttr(ativo ? desligado : ligado) + '" title="' + escapeAttr(titulo) + '" aria-pressed="' + ativo + '">' + rotulo + '</button>';
      }
      // cores: a paleta do site (acompanha a troca de cores), padrão e uma cor livre
      function pnCores(prop, atual, emHex, comNenhuma) {
        var hex = emHex ? atual : null;
        var html = '<div class="pn-cores"><button type="button" class="pn-cor pn-cor-padrao' + (!atual ? ' ativo' : '') + '" data-pn-set="' + prop + '" data-v="" title="Padrão"></button>';
        if (comNenhuma) html += '<button type="button" class="pn-cor pn-cor-nenhuma' + (atual === 'transparent' ? ' ativo' : '') + '" data-pn-set="' + prop + '" data-v="transparent" title="Sem cor"></button>';
        var achou = !atual || atual === 'transparent';
        PALETA.forEach(function (c) {
          var v = emHex ? hexDaCor(c[0]).toLowerCase() : c[0];
          var ativo = atual && String(atual).toLowerCase() === v;
          if (ativo) achou = true;
          html += '<button type="button" class="pn-cor' + (ativo ? ' ativo' : '') + '" data-pn-set="' + prop + '" data-v="' + escapeAttr(v) + '" style="--c:' + escapeAttr(c[0]) + '" title="' + c[1] + '"></button>';
        });
        html += '<label class="pn-cor pn-cor-livre' + (!achou ? ' ativo' : '') + '" title="Outra cor"' + (!achou ? ' style="--c:' + escapeAttr(atual) + '"' : '') + '>' + ic('plus') + '<input type="color" data-pn-in="' + prop + '" value="' + (hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex : hexDaCor(atual)) + '"></label>';
        return html + '</div>';
      }
      function icone(nome) { return ic('al-' + nome); }
      var OPCOES_ALINHAR = [['left', icone('left'), 'À esquerda'], ['center', icone('center'), 'Centralizado'], ['right', icone('right'), 'À direita'], ['justify', icone('justify'), 'Justificado']];
      function opcoesFonteTela(atual) {
        return '<option value="">Texto do site</option><option value="titulos"' + (atual === 'titulos' ? ' selected' : '') + '>Títulos do site</option>' +
          FONTES.map(function (f) { return '<option value="' + f.id + '"' + (f.id === atual ? ' selected' : '') + '>' + f.nome + '</option>'; }).join('');
      }
      function nomeLegivel(alvo) { return ((alvo && (alvo.innerText || alvo.textContent)) || '').replace(/\s+/g, ' ').trim().slice(0, 48); }

      /* ---- texto e imagem das seções do arquivo (estilos) ---- */
      function corpoTexto(chave, alvo) {
        var e = layout.estilos[chave] || {};
        var cs = window.getComputedStyle(alvo);
        var fs = parseFloat(cs.fontSize) || 16;
        var lh = cs.lineHeight === 'normal' ? 1.2 : (parseFloat(cs.lineHeight) / fs);
        var ls = cs.letterSpacing === 'normal' ? 0 : (parseFloat(cs.letterSpacing) / fs);
        var negrito = (parseInt(cs.fontWeight, 10) || 400) >= 600;
        var espacoMexido = e.lh != null || e.ls != null || e.mt != null || e.mb != null || e.larg != null;
        return pnSec('Texto',
            pnSeg('align', OPCOES_ALINHAR, e.align || '', 'pn-seg-icones') +
            '<select class="pn-select" data-pn-in="fonte" aria-label="Fonte">' + opcoesDeFonte(e.fonte, 'Fonte do site') + '</select>' +
            '<div class="pn-dupla">' + pnPasso('tam', Math.round(e.tam != null ? e.tam : fs), 'px', 1) +
              '<div class="pn-tgs">' + pnToggle('peso', ic('bold'), negrito, '700', '400', 'Negrito no bloco todo') +
              pnToggle('italico', ic('italic'), cs.fontStyle === 'italic', 'italic', 'normal', 'Itálico no bloco todo') +
              pnToggle('caixa', ic('caps'), cs.textTransform === 'uppercase', 'uppercase', 'none', 'Tudo em maiúsculas') + '</div></div>') +
          pnSec('Cor', pnCores('cor', e.cor || '', true) + '<p class="pn-nota">Para colorir só uma palavra, selecione-a no texto.</p>') +
          pnMais('esp-texto', 'Espaçamento e largura',
            pnFaixa('lh', 'Entre linhas', 0.7, 3, 0.05, (e.lh != null ? e.lh : lh).toFixed(2), '×', e.lh != null) +
            pnFaixa('ls', 'Entre letras', -0.1, 0.6, 0.005, (e.ls != null ? e.ls : ls).toFixed(3), 'em', e.ls != null) +
            pnFaixa('mt', 'Acima', -80, 300, 1, Math.round(e.mt != null ? e.mt : parseFloat(cs.marginTop) || 0), 'px', e.mt != null) +
            pnFaixa('mb', 'Abaixo', -80, 300, 1, Math.round(e.mb != null ? e.mb : parseFloat(cs.marginBottom) || 0), 'px', e.mb != null) +
            pnFaixa('larg', 'Largura', 10, 100, 1, e.larg != null ? e.larg : 100, '%', e.larg != null), espacoMexido);
      }
      function corpoImagem(chave, img) {
        var e = layout.estilos[chave] || {};
        var fundo = ehImagemDeFundo(img);
        var r = img && !img.hidden ? img.getBoundingClientRect() : { width:0, height:0 };
        var html = '<div class="pn-acoes">' + botao(ic('image') + 'Trocar imagem', 'Escolher outra imagem do computador', 'img-trocar', chave, 'pn-principal') + '</div>';
        if (!img || img.hidden) return html + '<p class="pn-nota">Escolha uma imagem para liberar os ajustes.</p>';
        if (!fundo) html += pnSec('Tamanho',
          '<div class="pn-wh">' + pnPasso('w', Math.round(e.w != null ? e.w : r.width), 'L', 10) + pnPasso('h', Math.round(e.h != null ? e.h : r.height), 'A', 10) + '</div>' +
          '<p class="pn-nota">A altura acompanha a largura. Ou arraste o quadradinho dourado no canto da imagem.</p>' +
          (img.closest('[data-lista-item]') ? '<div class="pn-acoes">' + botao('Usar este tamanho em toda a lista', 'Aplicar a mesma medida às imagens dos outros itens', 'img-igualar', chave) + '</div>' : ''));
        html += pnSec('Enquadramento',
          (fundo ? '' : pnSeg('fit', [['cover', 'Preencher', 'Preenche o espaço, cortando as sobras'], ['contain', 'Inteira', 'Mostra a imagem inteira']], e.fit || '')) +
          ((e.fit || (fundo ? 'cover' : '')) !== 'contain' ? pnLinha('Foco', pnSeg('pos', [['left', ic('left'), 'Esquerda'], ['top', ic('up'), 'Topo'], ['center', ic('dot'), 'Centro'], ['bottom', ic('down'), 'Base'], ['right', ic('right'), 'Direita']], e.pos || '', 'pn-seg-icones')) : ''));
        if (!fundo) html += pnSec('Cantos', pnSeg('raio', [['', 'Retos', 'Sem arredondar'], ['4', 'Suaves', 'Levemente arredondados'], ['12', 'Redondos', 'Bem arredondados'], ['50', 'Círculo', 'Círculo ou elipse']], e.raio != null ? String(e.raio) : ''));
        return html + (Object.keys(e).length ? '<div class="pn-acoes">' + botao('Restaurar imagem', 'Remove os ajustes de tamanho e enquadramento', 'estilo-limpar', chave, 'pn-discreto') + '</div>' : '');
      }

      /* ---- seção ---- */
      function corpoSecao(k) {
        var nova = layout.secoes.novas[k];
        var tela = nova && nova.modelo === 'tela';
        var sec = secaoPorChave(k);
        var cs = sec ? window.getComputedStyle(sec) : null;
        var oculta = layout.secoes.ocultas.indexOf(k) !== -1;
        var html = '';
        if (!ehTopo(k)) html += '<div class="pn-acoes pn-acoes-icones">' + botao(ic('up') + 'Subir', 'Subir a seção', 'secao-subir', k).replace('<button ', podeMoverSecao(k, -1) ? '<button ' : '<button disabled ') + botao(ic('down') + 'Descer', 'Descer a seção', 'secao-descer', k).replace('<button ', podeMoverSecao(k, 1) ? '<button ' : '<button disabled ') +
          botao(ic(oculta ? 'eye' : 'eye-off') + (oculta ? 'Mostrar' : 'Ocultar'), 'Ocultar ou mostrar a seção para os visitantes', 'secao-ocultar', k) + '</div>';
        if (tela) {
          html += pnSec('Adicionar', '<div class="pn-blocos">' + [['titulo', 'T', 'Título'], ['texto', '¶', 'Texto'], ['botao', '▭', 'Botão'], ['imagem', '▨', 'Imagem'], ['forma', '■', 'Forma'], ['circulo', '●', 'Círculo'], ['linha', '—', 'Linha'], ['icone', '✓', 'Ícone'], ['rotulo', 'ABC', 'Rótulo'], ['subtitulo', 'T', 'Subtítulo']].map(function (i) {
            return '<button type="button" data-ed-acao="tela-add" data-ed-arg="' + escapeAttr(k) + '|' + i[0] + '">' + ic(i[0]) + '<span>' + i[2] + '</span></button>';
          }).join('') + '</div>');
          html += pnSec('Fundo', pnSeg('tema', Object.keys(TEMAS).map(function (t) { return [t, TEMAS[t], 'Fundo ' + TEMAS[t].toLowerCase()]; }), nova.base ? '' : nova.tema) +
            pnLinha('Cor própria', pnCores('fundo', layout.secoes.fundo[k] || '', true)));
          html += pnSec('Altura', pnPasso('H', nova.H, 'px', 20) + '<p class="pn-nota">Ou arraste a alça «Altura da seção» na borda de baixo.</p>');
          if (nova.base) html += pnSec('Versão original', '<p class="pn-nota">Esta é a versão livre de «' + (NOMES_SECAO[nova.base] || nova.base) + '». A original está guardada.</p><div class="pn-acoes">' + botao(ic('reset') + 'Voltar ao original', 'Descartar a versão livre e voltar à original', 'secao-original', k) + '</div>');
          else html += '<div class="pn-acoes pn-rodape">' + botao('Excluir seção', 'Excluir esta seção', 'secao-excluir', k, 'perigo pn-discreto') + '</div>';
          return html;
        }
        if (nova) {
          html += pnSec('Modelo', pnLinha('Fundo', pnSeg('tema', Object.keys(TEMAS).map(function (t) { return [t, TEMAS[t], 'Fundo ' + TEMAS[t].toLowerCase()]; }), nova.tema)) +
            pnLinha('Colunas', pnSeg('colunas', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], nova.colunas)));
          html += pnSec('Adicionar bloco', '<div class="pn-blocos">' + Object.keys(TIPOS_BLOCO).map(function (t) {
            return botao(ic('plus') + '<span>' + TIPOS_BLOCO[t].nome + '</span>', 'Adicionar ' + TIPOS_BLOCO[t].nome.toLowerCase(), 'bloco-novo', k + '|' + t);
          }).join('') + '</div>');
        }
        if (k === 'noticias') html += corpoNoticias();
        if (!ehTopo(k)) html += pnSec('Fundo', pnCores('fundo', layout.secoes.fundo[k] || '', true));
        var esp = layout.secoes.espaco[k] || {};
        html += pnMais('esp-secao', 'Espaço em cima e embaixo',
          pnFaixa('esp-t', 'Em cima', 0, 240, 2, esp.t != null ? esp.t : Math.round(parseFloat(cs && cs.paddingTop) || 0), 'px', esp.t != null) +
          pnFaixa('esp-b', 'Embaixo', 0, 240, 2, esp.b != null ? esp.b : Math.round(parseFloat(cs && cs.paddingBottom) || 0), 'px', esp.b != null), esp.t != null || esp.b != null);
        if (!nova) { if (!SEM_TELA_LIVRE[k]) html += pnSec('Liberdade total', '<p class="pn-nota">Transforme esta seção em tela livre: cada texto, imagem e caixa passa a mover e mudar de tamanho. A original fica guardada.</p><div class="pn-acoes">' + botao(ic('move') + 'Tornar esta seção livre', 'Converter em tela livre', 'secao-livre', k, 'pn-principal') + '</div>'); }
        else html += '<div class="pn-acoes pn-rodape">' + botao('Excluir seção', 'Excluir esta seção', 'secao-excluir', k, 'perigo pn-discreto') + '</div>';
        return html;
      }
      function corpoBloco(secId, blocoId) {
        var sec = layout.secoes.novas[secId];
        var b = sec && sec.blocos && sec.blocos.find(function (x) { return x.id === blocoId; });
        if (!b) return '';
        var arg = secId + '|' + blocoId;
        var colunas = [];
        for (var c = 1; c <= sec.colunas; c += 1) colunas.push([c, String(c)]);
        return pnSec(TIPOS_BLOCO[b.tipo].nome + ' na grade',
          (sec.colunas > 1 ? pnLinha('Largura', pnSeg('span', colunas, b.span || 1)) : '') +
          pnLinha('Altura', pnSeg('linhas', [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']], b.linhas || 1)) +
          (b.tipo === 'botao' ? pnLinha('Link', '<input type="text" class="pn-texto" data-pn-in="href" value="' + escapeAttr(b.href || '') + '" placeholder="#contato ou https://…">') : '') +
          (b.tipo === 'espaco' ? pnFaixa('altura', 'Altura', 8, 400, 4, b.altura, 'px', false) : '') +
          '<div class="pn-acoes">' + botao(ic('copy') + 'Duplicar', 'Duplicar o bloco', 'bloco-duplicar', arg) + botao('Remover', 'Remover o bloco', 'bloco-remover', arg, 'perigo') + '</div>');
      }
      function corpoContexto(alvo) {
        var html = '';
        var item = alvo && alvo.closest && alvo.closest('[data-lista-item]');
        if (item) {
          var p = item.getAttribute('data-lista-item').split('|');
          var cfg = cfgLista(p[0]);
          var todos = itensDaGrade(cfg, listaOriginais[p[0]].grade);
          var arg = p[0] + '|' + p[1];
          html += pnSec('Item ' + (todos.indexOf(item) + 1) + ' de ' + todos.length + ' · ' + cfg.nome,
            '<div class="pn-acoes pn-acoes-icones">' + botao(ic('copy') + 'Duplicar', 'Duplicar este item', 'item-duplicar', arg) + botao(ic('left'), 'Mover para antes', 'item-antes', arg) +
            botao(ic('right'), 'Mover para depois', 'item-depois', arg) + botao('Remover', 'Remover este item', 'item-remover', arg, 'perigo') + '</div>');
        }
        var bloco = alvo && alvo.closest && alvo.closest('[data-sl-bloco]');
        if (bloco && (!selecao || selecao.tipo !== 'bloco')) html += corpoBloco(bloco.closest('[data-secao-livre]').getAttribute('data-secao-livre'), bloco.getAttribute('data-sl-bloco'));
        var sec = alvo && alvo.closest && alvo.closest('body > main > section');
        if (sec && (!selecao || selecao.tipo !== 'secao')) html += '<div class="pn-acoes pn-rodape">' + botao('<span>Seção «' + nomeDaSecao(chaveDaSecao(sec)) + '»</span>' + ic('chevron-right'), 'Fundo, espaço, ordem e visibilidade da seção', 'sel-secao', chaveDaSecao(sec), 'pn-link') + '</div>';
        return html;
      }

      /* ---- elemento da tela livre ---- */
      function corpoTela(st) {
        var e = st.e, s = e.s || {};
        var html = '';
        if (ehTextoTela(e)) {
          var negrito = (parseInt(s.fw || (e.t === 'titulo' || e.t === 'subtitulo' ? '700' : '400'), 10)) >= 600;
          html += pnSec('Texto',
            pnSeg('al', OPCOES_ALINHAR, s.al || '', 'pn-seg-icones') +
            '<select class="pn-select" data-pn-in="fonte" aria-label="Fonte">' + opcoesFonteTela(s.fonte || '') + '</select>' +
            '<div class="pn-dupla">' + pnPasso('fs', s.fs || 16, 'px', 1) +
              '<div class="pn-tgs">' + pnToggle('fw', ic('bold'), negrito, '700', '400', 'Negrito') + pnToggle('it', ic('italic'), s.it === 'italic', 'italic', 'normal', 'Itálico') +
              pnToggle('tt', ic('caps'), s.tt === 'uppercase', 'uppercase', 'none', 'Maiúsculas') + '</div></div>' +
            (e.t === 'botao' || e.s.bg || e.s.bw ? pnLinha('Vertical', pnSeg('va', [['', 'Topo'], ['middle', 'Meio'], ['bottom', 'Base']], s.va || '')) : '')) +
            pnSec('Cor do texto', pnCores('cor', s.cor || '', false));
          if (e.t === 'botao') html += pnSec('Link', '<input type="text" class="pn-texto" data-pn-in="href" value="' + escapeAttr(e.href || '') + '" placeholder="#contato, https://… ou mailto:">' +
            '<p class="pn-nota">#contato leva à seção de contato; também vale https://, mailto: e tel:.</p>');
          html += pnMais('esp-tela', 'Espaçamento', pnFaixa('lh', 'Entre linhas', 0.7, 3, 0.05, (s.lh || 1.3).toFixed(2), '×', s.lh != null) +
            pnFaixa('ls', 'Entre letras', -0.1, 0.6, 0.005, (s.ls || 0).toFixed(3), 'em', s.ls != null) +
            pnFaixa('pad', 'Margem interna', 0, 120, 1, s.p ? s.p[3] : 0, 'px', Boolean(s.p)), s.lh != null || s.ls != null || Boolean(s.p));
        }
        if (e.t === 'imagem') {
          var k = st.chave;
          html += '<div class="pn-acoes">' + botao(valorImagem(k) ? ic('image') + 'Trocar imagem' : ic('image') + 'Escolher imagem', 'Escolher uma imagem do computador', 'tela-imagem', st.secId + '|' + e.id, 'pn-principal') + '</div>' +
            pnSec('Enquadramento', pnSeg('fit', [['cover', 'Preencher', 'Preenche, cortando as sobras'], ['contain', 'Inteira', 'Mostra a imagem inteira']], s.fit || 'cover') +
              ((s.fit || 'cover') === 'cover' ? pnLinha('Foco', pnSeg('pos', [['left', ic('left'), 'Esquerda'], ['top', ic('up'), 'Topo'], ['', ic('dot'), 'Centro'], ['bottom', ic('down'), 'Base'], ['right', ic('right'), 'Direita']], s.pos || '', 'pn-seg-icones')) : '')) +
            pnSec('Descrição', '<input type="text" class="pn-texto" data-pn-in="alt" value="' + escapeAttr(e.alt || '') + '" placeholder="O que a imagem mostra (para leitores de tela)">');
        }
        if (e.t === 'icone') {
          html += pnSec('Ícone', '<div class="pn-icones">' + Object.keys(ICONES).map(function (n) {
            return '<button type="button" data-pn-set="ic" data-v="' + n + '"' + (e.ic === n ? ' class="ativo"' : '') + ' title="' + NOMES_ICONE[n] + '">' + iconeSvg(n) + '</button>';
          }).join('') + '</div>') + pnSec('Cor', pnCores('cor', s.cor || '', false));
        }
        if (e.t === 'forma' || e.t === 'linha') html += pnSec('Cor', pnCores('bg', s.bg || '', false, true));
        if (e.t !== 'peca' && e.t !== 'linha') {
          var bw = s.bw ? Math.max.apply(null, s.bw) : 0;
          var caixaMexida = Boolean((e.t !== 'forma' && s.bg) || s.bw || s.r || s.circ || s.sh || s.op != null || s.grad);
          html += pnMais('caixa-tela', e.t === 'forma' ? 'Borda, cantos e sombra' : 'Fundo, borda e sombra',
            (e.t !== 'forma' && e.t !== 'imagem' ? pnLinha('Fundo', pnCores('bg', s.bg || '', false, true)) : '') +
            pnLinha('Borda', pnSeg('borda', [['0', 'Sem'], ['1', 'Fina'], ['2', 'Média'], ['4', 'Grossa']], String(bw))) +
            (bw ? pnLinha('Cor da borda', pnCores('bc', s.bc || '', false)) : '') +
            pnLinha('Cantos', pnSeg('cantos', [['0', 'Retos'], ['6', 'Suaves'], ['18', 'Redondos'], ['circ', 'Círculo']], s.circ ? 'circ' : s.r ? (s.r <= 8 ? '6' : '18') : '0')) +
            pnLinha('Sombra', pnSeg('sh', [['', 'Sem'], ['1', 'Leve'], ['2', 'Média'], ['3', 'Forte']], s.sh ? String(s.sh) : '')) +
            pnFaixa('op', 'Opacidade', 10, 100, 1, Math.round((s.op != null ? s.op : 1) * 100), '%', s.op != null) +
            (s.grad ? '<div class="pn-acoes">' + botao('Tirar o degradê', 'Remove o degradê do fundo', 'tela-sem-degrade', st.secId + '|' + e.id, 'pn-discreto') + '</div>' : ''), caixaMexida);
        }
        html += pnMais('geo-tela', 'Posição e tamanho exatos',
          '<div class="pn-geo">' + ['x', 'y', 'w', 'h'].map(function (g) {
            var rot = { x:'X', y:'Y', w:'Largura', h:'Altura' }[g];
            if (g === 'h' && e.ha) return '<label><span>Altura</span><input type="text" value="automática" disabled></label>';
            return '<label><span>' + rot + '</span><input type="number" data-pn-in="' + g + '" value="' + e[g] + '"></label>';
          }).join('') + '</div>' +
          '<div class="pn-acoes">' + botao(ic('center') + 'Centralizar', 'Centralizar na largura da seção', 'tela-centralizar', st.secId + '|' + e.id) +
          botao(ic('width') + 'Largura total', 'Ocupar toda a largura do conteúdo', 'tela-largura', st.secId + '|' + e.id) +
          (ehTextoTela(e) && e.t !== 'botao' ? botao(e.ha ? 'Altura fixa' : 'Altura automática', 'Alternar entre altura automática e fixa', 'tela-altura-auto', st.secId + '|' + e.id) : '') + '</div>' +
          '<p class="pn-nota">Setas do teclado movem 1px (com Shift, 10px). Alt ao arrastar desliga as guias.</p>');
        var padraoMob = e.t !== 'forma' && e.t !== 'linha';
        var noCelular = e.mob === undefined ? padraoMob : e.mob;
        html += pnSec('No celular', pnSeg('mob', [['sim', 'Mostrar'], ['nao', 'Esconder']], noCelular ? 'sim' : 'nao') +
          '<p class="pn-nota">No celular a tela vira uma coluna, na ordem de leitura' + (padraoMob ? '' : '; formas decorativas ficam escondidas por padrão') + '.</p>');
        return html;
      }

      function desenharPainel() {
        var p = garantirPainel();
        if (!editando || !selecao) { p.hidden = true; document.body.classList.remove('ed-painel-aberto'); return; }
        var alvo = elementoSelecionado();
        if (!alvo && selecao.tipo !== 'imagem') { selecao = null; p.hidden = true; document.body.classList.remove('ed-painel-aberto'); return; }
        var titulo = { texto:'Texto', imagem:'Imagem', secao:'Seção', bloco:'Bloco', tela:'Elemento' }[selecao.tipo];
        var nome = '';
        var corpo = '';
        var temEstilo = false;
        if (selecao.tipo === 'texto') { corpo = corpoTexto(selecao.chave, alvo); nome = nomeLegivel(alvo) || 'sem texto'; temEstilo = Boolean(layout.estilos[selecao.chave]); }
        else if (selecao.tipo === 'imagem') { corpo = corpoImagem(selecao.chave, alvo); nome = alvo && alvo.alt ? alvo.alt : 'Imagem'; }
        else if (selecao.tipo === 'secao') { corpo = corpoSecao(selecao.chave); nome = nomeDaSecao(selecao.chave); }
        else if (selecao.tipo === 'bloco') { var pb = selecao.chave.split('|'); corpo = corpoBloco(pb[0], pb[1]); nome = nomeDaSecao(pb[0]); }
        else if (selecao.tipo === 'tela') {
          var st = selecaoTela();
          if (!st) { selecao = null; p.hidden = true; return; }
          corpo = corpoTela(st);
          titulo = nomeDoElTela(st.e);
          nome = ehTextoTela(st.e) ? nomeLegivel(alvo) || 'sem texto' : nomeDaSecao(st.secId);
        }
        var rolagem = p.querySelector('.ed-painel-corpo') ? p.querySelector('.ed-painel-corpo').scrollTop : 0;
        p.innerHTML = '<header><div><small>' + titulo + '</small><b>' + escapeAttr(nome) + '</b></div><button type="button" class="ed-fechar" data-ed-acao="painel-fechar" title="Fechar o painel (Esc)" aria-label="Fechar o painel">' + ic('x') + '</button></header>' +
          '<div class="ed-painel-corpo">' + corpo +
          (temEstilo ? '<div class="pn-acoes">' + botao(ic('reset') + 'Restaurar o estilo deste texto', 'Remove alinhamento, fonte, tamanho e espaçamentos próprios', 'estilo-limpar', selecao.chave, 'pn-discreto') + '</div>' : '') +
          (selecao.tipo === 'texto' || selecao.tipo === 'imagem' ? corpoContexto(alvo) : '') + '</div>';
        p.querySelector('.ed-painel-corpo').scrollTop = rolagem;
        p.hidden = false;
        document.body.classList.add('ed-painel-aberto');
      }

      /* ---- quem grava cada mexida do painel ---- */
      var SO_DIGITANDO = { href:1, alt:1 };
      function definirEstiloTela(st, prop, valor) {
        var e = st.e;
        var s = Object.assign({}, e.s || {});
        var vazio = valor === null || valor === undefined || valor === '';
        var reconstruirTudo = false;
        if (prop === 'x' || prop === 'y' || prop === 'w' || prop === 'h') {
          if (vazio || !isFinite(Number(valor))) return;
          e[prop] = Math.round(Number(valor));
          if (prop === 'w' && e.w < 2) e.w = 2;
          if (prop === 'h' && e.h < 1) e.h = 1;
        }
        else if (prop === 'href') { e.href = hrefSeguro(valor); var a = st.dom && st.dom.querySelector('a'); if (a) a.setAttribute('href', e.href); }
        else if (prop === 'alt') { e.alt = textoSimples(valor); if (!e.alt) delete e.alt; var im = st.dom && st.dom.querySelector('img'); if (im) im.alt = e.alt || ''; }
        else if (prop === 'ic') { e.ic = valor; delete e.svg; reconstruirTudo = true; }
        else if (prop === 'mob') { var padrao = e.t !== 'forma' && e.t !== 'linha'; var quer = valor === 'sim'; if (quer === padrao) delete e.mob; else e.mob = quer; reconstruirTudo = true; }
        else {
          if (prop === 'borda') { var n = Number(valor) || 0; if (n) { s.bw = [n, n, n, n]; s.bc = s.bc || 'var(--line)'; } else { delete s.bw; delete s.bc; } }
          else if (prop === 'cantos') { delete s.circ; delete s.r; if (valor === 'circ') s.circ = true; else if (Number(valor)) s.r = Number(valor); }
          else if (prop === 'pad') { var pd = Number(valor) || 0; if (pd) s.p = e.t === 'botao' ? [0, pd, 0, pd] : [pd, pd, pd, pd]; else delete s.p; }
          else if (prop === 'op') { if (vazio || Number(valor) >= 100) delete s.op; else s.op = Number(valor) / 100; }
          else if (prop === 'grad') delete s.grad;
          else if (vazio) delete s[prop];
          else s[prop] = valor;
          e.s = limparEstiloTela(s);
        }
        if (reconstruirTudo) { estruturaMudou(); return; }
        // só este elemento muda: estilo e medidas aplicados direto, sem redesenhar a página
        if (st.dom) {
          var indice = st.sec.els.indexOf(e);
          var ehFundo = st.dom.classList.contains('tela-fundo');
          var molde = document.createElement('div');
          molde.innerHTML = htmlElTela(st.secId, st.sec, e, indice, ehFundo);
          var novo = molde.firstChild;
          st.dom.setAttribute('style', novo.getAttribute('style'));
          st.dom.className = novo.className;
          var img = st.dom.querySelector('img.tela-img'), imgNova = novo.querySelector('img.tela-img');
          if (img && imgNova) { if (imgNova.getAttribute('style')) img.setAttribute('style', imgNova.getAttribute('style')); else img.removeAttribute('style'); }
          if (e.ha) medirAlturaTexto(st.dom, e, st.sec);
        }
        gravarRascunho();
        posicionarCamada();
      }
      function pnDefinir(prop, valor) {
        if (!selecao) return;
        if (selecao.tipo === 'texto' || selecao.tipo === 'imagem') {
          if (prop === 'w' && selecao.tipo === 'imagem') {
            // a altura acompanha a largura, na proporção atual
            var img = elementoSelecionado();
            var r = img ? img.getBoundingClientRect() : null;
            if (r && r.width && valor) definirEstilo(selecao.chave, 'h', Math.round(Number(valor) * r.height / r.width));
          }
          definirEstilo(selecao.chave, prop, valor);
          return;
        }
        if (selecao.tipo === 'tela') { var st = selecaoTela(); if (st) definirEstiloTela(st, prop, valor); return; }
        if (selecao.tipo === 'secao') {
          var k = selecao.chave;
          var nova = layout.secoes.novas[k];
          if (prop.indexOf('nt-') === 0) { definirNoticias(prop.slice(3), valor); return; }
          if (prop === 'tema' && nova) { nova.tema = valor; if (nova.modelo === 'tela') delete layout.secoes.fundo[k]; estruturaMudou(); return; }
          if (prop === 'colunas' && nova && nova.blocos) {
            nova.colunas = Number(valor);
            nova.blocos.forEach(function (b) { if (b.span > nova.colunas) b.span = nova.colunas; if (b.span === 1) delete b.span; });
            estruturaMudou();
            return;
          }
          if (prop === 'H' && nova && nova.modelo === 'tela') { nova.H = Math.max(40, Math.round(Number(valor) || nova.H)); var palco = palcoDe(k); if (palco) palco.style.setProperty('--th', nova.H); gravarRascunho(); posicionarCamada(); return; }
          if (prop === 'fundo') {
            var cor = valor && corValida(valor) ? valor.toLowerCase() : null;
            if (cor) layout.secoes.fundo[k] = cor; else delete layout.secoes.fundo[k];
            desenharSecoes(); gravarRascunho(); posicionarCamada();
            return;
          }
          if (prop === 'esp-t' || prop === 'esp-b') {
            var lado = prop.slice(4);
            var esp = Object.assign({}, layout.secoes.espaco[k] || {});
            if (valor === null || valor === '') delete esp[lado]; else esp[lado] = numero(valor, 0, 400, 0);
            if (Object.keys(esp).length) layout.secoes.espaco[k] = esp; else delete layout.secoes.espaco[k];
            desenharSecoes(); gravarRascunho(); posicionarCamada();
          }
          return;
        }
        var partes = (selecao.tipo === 'bloco' ? selecao.chave : blocoDaSelecaoAtual()).split('|');
        var sec = layout.secoes.novas[partes[0]];
        var b = sec && sec.blocos && sec.blocos.find(function (x) { return x.id === partes[1]; });
        if (!b) return;
        if (prop === 'span' || prop === 'linhas') { var nn = Number(valor); if (nn > 1) b[prop] = nn; else delete b[prop]; }
        else if (prop === 'href') b.href = hrefSeguro(valor);
        else if (prop === 'altura') b.altura = numero(valor, 8, 400, 0);
        else return;
        estruturaMudou();
      }
      // quais mexidas redesenham o painel (botões) e quais não (barras, enquanto arrasta)
      function aoMexerNoPainel(evento) {
        var alvo = evento.target;
        var prop = alvo.getAttribute && alvo.getAttribute('data-pn-in');
        if (!prop || !selecao) return;
        var v = alvo.type === 'checkbox' ? (alvo.checked ? 'sim' : 'nao') : alvo.value;
        if (SO_DIGITANDO[prop] && evento.type !== 'change') return;
        if (alvo.type === 'range' || alvo.type === 'number') {
          if (v === '') return;
          Array.prototype.forEach.call(painel.querySelectorAll('[data-pn-in="' + prop + '"]'), function (outro) { if (outro !== alvo) outro.value = v; });
          var linha = alvo.closest('.pn-faixa');
          if (linha) { linha.classList.add('mexido'); var r = linha.querySelector('[data-pn-reset]'); if (r) r.disabled = false; }
          v = Number(v);
        }
        pnDefinir(prop, v);
        if (evento.type === 'change' && (alvo.tagName === 'SELECT' || alvo.type === 'color' || alvo.type === 'checkbox')) desenharPainel();
      }
      function aoClicarNoPainel(t) {
        var set = t.closest('[data-pn-set]');
        if (set) { guardarDesfazer(); pnDefinir(set.getAttribute('data-pn-set'), set.getAttribute('data-v')); desenharPainel(); return true; }
        var reset = t.closest('[data-pn-reset]');
        if (reset) { guardarDesfazer(); pnDefinir(reset.getAttribute('data-pn-reset'), null); desenharPainel(); return true; }
        var passo = t.closest('[data-pn-passo]');
        if (passo) {
          var prop = passo.getAttribute('data-pn-passo');
          var campo = passo.parentNode.querySelector('[data-pn-in="' + prop + '"]');
          var v = (Number(campo && campo.value) || 0) + Number(passo.getAttribute('data-d'));
          if (campo) campo.value = Math.round(v * 100) / 100;
          guardarDesfazer();
          pnDefinir(prop, Math.max(1, Math.round(v * 100) / 100));
          return true;
        }
        return false;
      }

      // bloco de seção nova que contém o texto ou imagem selecionado
      function blocoDaSelecaoAtual() {
        var alvo = elementoSelecionado();
        var b = alvo && alvo.closest('[data-sl-bloco]');
        if (!b) return '';
        return b.closest('[data-secao-livre]').getAttribute('data-secao-livre') + '|' + b.getAttribute('data-sl-bloco');
      }

      /* ---------- todos os cliques das ferramentas ---------- */
      document.addEventListener('click', function (evento) {
        if (!editando || !evento.target.closest) return;
        var t = evento.target;
        if (menuArranjo && !t.closest('.ed-arranjo, .ed-arranjo-botao')) fecharArranjo();
        if (menuElementos && !t.closest('.ed-menu-elementos, [data-ed-acao="tela-menu"]')) { menuElementos.remove(); menuElementos = null; }
        // botões do painel
        if (painel && t.closest('.ed-painel') && aoClicarNoPainel(t)) return;
        var acao = t.closest('[data-ed-acao]');
        if (acao) { evento.preventDefault(); executarAcao(acao.getAttribute('data-ed-acao'), acao.getAttribute('data-ed-arg'), acao); return; }
        if (t.closest('.ed-ui, .cms-edit-bar, .cms-format-bar, .cms-color-panel, .cms-img-btn, .area-barra, .area-cartao-barra')) return;
        var noCanvas = t.closest('.tela-el');
        if (noCanvas && !noCanvas.classList.contains('tela-peca')) { if (t.closest('a')) evento.preventDefault(); return; }
        // clique na página: escolhe o que o painel mostra
        var vazia = t.closest('.sl-img-vazia');
        if (vazia) { selecionar({ tipo:'imagem', chave:vazia.getAttribute('data-cms-inline-img') }); abrirSeletorImagem(vazia.getAttribute('data-cms-inline-img')); return; }
        var img = t.closest('img[data-cms-inline-img]');
        if (img) { selecionar({ tipo:'imagem', chave:img.getAttribute('data-cms-inline-img') }); return; }
        var campo = t.closest(SEL_CAMPO);
        if (campo) { var ch = chaveEstiloDe(campo); if (ch && (!selecao || selecao.chave !== ch)) selecionar({ tipo:'texto', chave:ch }); }
      });
      function executarAcao(acao, arg, origem) {
        var p = (arg || '').split('|');
        if (acao === 'painel-fechar') { selecionar(null); return; }
        if (acao === 'sel-secao') { selecionar({ tipo:'secao', chave:arg }); return; }
        if (acao === 'secao-subir') { moverSecao(arg, -1); return; }
        if (acao === 'secao-descer') { moverSecao(arg, 1); return; }
        if (acao === 'secao-ocultar') { alternarOculta(arg); return; }
        if (acao === 'secao-nova') { abrirGaleria(arg); return; }
        if (acao === 'galeria-fechar') { fecharMenus(); return; }
        if (acao === 'galeria-usar') { fecharMenus(); criarTelaDeModelo(p[0], p.slice(1).join('|')); return; }
        if (acao === 'secao-excluir') { excluirSecao(arg); return; }
        if (acao === 'menu-fechar') { if (menuModelos) { menuModelos.remove(); menuModelos = null; } return; }
        if (acao === 'modelo') { if (menuModelos) { menuModelos.remove(); menuModelos = null; } fecharMenus(); criarSecao(p[0], p.slice(1).join('|')); return; }
        if (acao === 'bloco-novo') { adicionarBloco(p[0], p[1]); return; }
        if (acao === 'bloco-duplicar') { duplicarBloco(p[0], p[1]); return; }
        if (acao === 'bloco-remover') { removerBloco(p[0], p[1]); return; }
        if (acao === 'bloco-ajustes') { selecionar({ tipo:'bloco', chave:arg }); return; }
        if (acao === 'item-duplicar') { guardarDesfazer(); duplicarItem(p[0], p[1]); return; }
        if (acao === 'item-remover') { guardarDesfazer(); removerItem(p[0], p[1]); return; }
        if (acao === 'item-antes') { guardarDesfazer(); moverItem(p[0], p[1], -1); return; }
        if (acao === 'item-depois') { guardarDesfazer(); moverItem(p[0], p[1], 1); return; }
        if (acao === 'lista-novo') {
          var lista = garantirLista(arg);
          if (lista) { guardarDesfazer(); duplicarItem(arg, lista.itens[lista.itens.length - 1]); }
          return;
        }
        if (acao === 'lista-arranjo-abrir') { if (menuArranjo && menuArranjo._ancora === origem) fecharArranjo(); else abrirArranjo(origem, arg); return; }
        if (acao === 'lista-arranjo') { fecharArranjo(); definirArranjo(p[0], Number(p[1]), Number(p[2])); return; }
        if (acao === 'lista-cols') {
          fecharArranjo();
          var lc = garantirLista(p[0]);
          if (!lc) return;
          guardarDesfazer();
          lc.colunas = Math.max(1, Math.min(6, Number(p[1])));
          estruturaMudou();
          return;
        }
        if (acao === 'lista-colunas') {
          var l = garantirLista(p[0]);
          if (!l) return;
          guardarDesfazer();
          var atual = l.colunas || colunasNaTela(listaOriginais[p[0]].grade);
          l.colunas = Math.min(6, Math.max(1, atual + Number(p[1])));
          estruturaMudou();
          return;
        }
        if (acao === 'lista-restaurar') {
          guardarDesfazer();
          delete layout.listas[arg];
          esquecerChaves('~' + arg + '.');
          estruturaMudou();
          toast('Lista de volta ao original. Use Desfazer se mudar de ideia.');
          return;
        }
        if (acao === 'tela-menu') { abrirMenuElementos(origem, arg); return; }
        if (acao === 'tela-add') { fecharMenus(); adicionarElTela(p[0], p[1]); return; }
        if (acao === 'tela-editar') { var stE = selecaoTela(); if (stE && stE.dom) iniciarEdicaoTexto(stE.dom); return; }
        if (acao === 'tela-imagem') { abrirSeletorImagem('sec:' + arg); return; }
        if (acao === 'tela-duplicar') { duplicarElTela(p[0], p[1]); return; }
        if (acao === 'tela-frente') { camadaElTela(p[0], p[1], 1); return; }
        if (acao === 'tela-tras') { camadaElTela(p[0], p[1], -1); return; }
        if (acao === 'tela-remover') { removerElTela(p[0], p[1]); return; }
        if (acao === 'tela-sem-degrade' || acao === 'tela-centralizar' || acao === 'tela-largura' || acao === 'tela-altura-auto') {
          var stA = selecaoTela();
          if (!stA) return;
          guardarDesfazer();
          var eA = stA.e;
          if (acao === 'tela-sem-degrade') { definirEstiloTela(stA, 'grad', null); desenharPainel(); return; }
          if (acao === 'tela-centralizar') eA.x = Math.round((stA.sec.W - eA.w) / 2);
          if (acao === 'tela-largura') { eA.x = 0; eA.w = stA.sec.W; }
          if (acao === 'tela-altura-auto') { if (eA.ha) delete eA.ha; else eA.ha = true; }
          estruturaMudou();
          var stB = selecaoTela();
          if (stB && stB.e.ha) { medirAlturaTexto(stB.dom, stB.e, stB.sec); gravarRascunho(); posicionarCamada(); }
          return;
        }
        if (acao === 'secao-livre') { converterSecao(arg); return; }
        if (acao === 'secao-original') { voltarAoOriginal(arg); return; }
        if (acao === 'img-trocar') { abrirSeletorImagem(arg); return; }
        if (acao === 'img-igualar') { igualarImagensDaLista(arg); return; }
        if (acao === 'estilo-limpar') { guardarDesfazer(); delete layout.estilos[arg]; aplicarEstiloChave(arg); gravarRascunho(); desenharPainel(); posicionarCamada(); return; }
      }
      function colunasNaTela(grade) {
        var c = window.getComputedStyle(grade).gridTemplateColumns;
        return c && c !== 'none' ? c.split(' ').length : 1;
      }
      function igualarImagensDaLista(chave) {
        var img = document.querySelector('img[data-imagem="' + escSel(chave) + '"]');
        var item = img && img.closest('[data-lista-item]');
        if (!item) return;
        guardarDesfazer();
        var modelo = layout.estilos[chave] || {};
        var r = img.getBoundingClientRect();
        var copia = { w:modelo.w != null ? modelo.w : Math.round(r.width), h:modelo.h != null ? modelo.h : Math.round(r.height), fit:modelo.fit, pos:modelo.pos, raio:modelo.raio };
        Array.prototype.forEach.call(item.parentElement.querySelectorAll('[data-lista-item] img[data-imagem]'), function (outra) {
          var k = outra.getAttribute('data-imagem');
          layout.estilos[k] = limparEstilo(Object.assign({}, layout.estilos[k] || {}, copia));
          aplicarEstiloChave(k);
        });
        gravarRascunho();
        toast('Todas as imagens da lista ficaram com o mesmo tamanho.');
      }
      // alinhar direto da barra de formatação, que aparece ao selecionar texto
      function alinharPelaBarra(valor) {
        var bloco = blocoDaSelecao() || ultimoBloco;
        var chave = chaveEstiloDe(bloco);
        if (!chave) return;
        guardarDesfazer();
        var atual = (layout.estilos[chave] || {}).align;
        definirEstilo(chave, 'align', atual === valor ? null : valor);
        if (selecao && selecao.chave === chave) desenharPainel();
      }

      /* ---------- o que vai ao ar: só chaves que ainda existem ---------- */
      function chaveViva(chave) {
        if (chave.indexOf('sec:') === 0) {
          var p = chave.slice(4).split('|');
          var sec = layout.secoes.novas[p[0]];
          if (sec && sec.modelo === 'tela') return sec.els.some(function (e) { return e.id === p[1]; });
          return Boolean(sec && sec.blocos.some(function (b) { return b.id === p[1]; }));
        }
        var til = chave.indexOf('~');
        if (til !== -1) {
          var resto = chave.slice(til + 1).split('.');
          var lista = layout.listas[resto[0]];
          return Boolean(lista && lista.itens.indexOf(resto[1]) !== -1);
        }
        return true;
      }
      function soVivas(obj) {
        var saida = {};
        Object.keys(obj || {}).forEach(function (k) { if (chaveViva(k)) saida[k] = obj[k]; });
        return saida;
      }

      /* ---------------- gravação ---------------- */
      function token() { return localStorage.getItem(TOKEN_KEY) || ''; }
      function cabecalhos() { return { 'Authorization':'Bearer ' + token(), 'Accept':'application/vnd.github+json', 'X-GitHub-Api-Version':'2022-11-28' }; }
      function urlConteudo(caminho) { return 'https://api.github.com/repos/' + DESTINO.owner + '/' + DESTINO.repo + '/contents/' + caminho; }
      function mensagemErro(status) {
        if (status === 401) return 'O token de publicação está inválido ou venceu. Gere um novo e salve novamente.';
        if (status === 403) return 'O token de publicação não tem permissão para salvar alterações.';
        if (status === 404) return 'Não foi possível alcançar o destino das alterações. Verifique o token de publicação.';
        if (status === 409) return 'O conteúdo foi alterado em outra sessão. Recarregue a página e salve novamente.';
        return 'O servidor não aceitou a gravação no momento. Tente de novo em instantes.';
      }
      function lerVersao(caminho) {
        return fetch(urlConteudo(caminho) + '?ref=' + DESTINO.branch, { headers:cabecalhos(), cache:'no-store' })
          .then(function (res) {
            if (res.status === 404) return null;
            if (!res.ok) throw new Error(mensagemErro(res.status));
            return res.json().then(function (json) { return json.sha; });
          });
      }
      function gravar(caminho, base64, resumo) {
        return lerVersao(caminho).then(function (versao) {
          var corpo = { message:resumo, content:base64, branch:DESTINO.branch };
          if (versao) corpo.sha = versao;
          return fetch(urlConteudo(caminho), { method:'PUT', headers:Object.assign({ 'Content-Type':'application/json' }, cabecalhos()), body:JSON.stringify(corpo) })
            .then(function (res) {
              if (!res.ok) throw new Error(mensagemErro(res.status));
              return res.json();
            });
        });
      }
      function bytesParaBase64(bytes) {
        var saida = '', passo = 0x8000;
        for (var i = 0; i < bytes.length; i += passo) saida += String.fromCharCode.apply(null, bytes.subarray(i, i + passo));
        return btoa(saida);
      }
      function publicar() {
        if (LOCAL) {
          gravarRascunho();
          setStatus('Cópia de teste: nada foi enviado ao site. As alterações ficam guardadas neste navegador.', 'ok');
          toast('Cópia de teste — publicar está desligado aqui. Nada saiu do seu computador.');
          return;
        }
        if (!token()) { setStatus('Configure o token de publicação antes de salvar.', 'erro'); toast('Token de publicação não configurado.'); return; }
        var botoes = [document.getElementById('cmsPublish'), document.getElementById('cmsBarPublish')].filter(Boolean);
        botoes.forEach(function (b) { b.disabled = true; });
        setStatus('Salvando as alterações…', '');
        toast('Salvando as alterações…');
        var blocos = gravarRascunho();
        var limpo = normalizarLayout(layout);
        var conteudo = PAGINA ? {
          v: 3,
          pagina: PAGINA,
          atualizadoEm: new Date().toISOString(),
          blocos: soVivas(Object.assign({}, (publicado && publicado.blocos) || {}, blocos)),
          imagens: soVivas(Object.assign({}, (publicado && publicado.imagens) || {}, imagensCopiadas)),
          estilos: soVivas(limpo.estilos),
          listas: limpo.listas,
          secoes: limpo.secoes
        } : {
          v: 3,
          atualizadoEm: new Date().toISOString(),
          // trechos de itens e seções que foram apagados não vão mais ao ar
          blocos: soVivas(Object.assign({}, (publicado && publicado.blocos) || {}, blocos)),
          areas: Object.assign({}, (publicado && publicado.areas) || {}, areaDiferenteDaPublicada() ? (function () { var a = {}; a[AREA] = areaModelo; return a; }()) : {}),
          imagens: soVivas(Object.assign({}, (publicado && publicado.imagens) || {}, imagensCopiadas)),
          cores: coresAtuais(),
          emConstrucao: construcaoAtual(),
          estilos: soVivas(limpo.estilos),
          listas: limpo.listas,
          secoes: limpo.secoes,
          fontes: limpo.fontes,
          noticias: limpo.noticias
        };
        var fila = Promise.resolve();
        Object.keys(imagensPendentes).filter(chaveViva).forEach(function (chave) {
          fila = fila.then(function () {
            setStatus('Enviando imagem…', '');
            return imagensPendentes[chave].blob.arrayBuffer().then(function (buffer) {
              var caminho = CMS_IMG_DIR + chave.replace(/[^\w.-]/g, '-') + '-' + Date.now() + '.' + imagensPendentes[chave].extensao;
              return gravar(caminho, bytesParaBase64(new Uint8Array(buffer)), PAGINA ? 'Atualiza imagem da página ' + PAGINA : 'Atualiza imagem da homepage')
                .then(function () { conteudo.imagens[chave] = caminho; });
            });
          });
        });
        fila.then(function () {
          setStatus('Aplicando as alterações…', '');
          return gravar(CMS_PATH, bytesParaBase64(new TextEncoder().encode(JSON.stringify(conteudo, null, 2))), PAGINA ? 'Atualiza a página ' + PAGINA : 'Atualiza o conteúdo da homepage');
        }).then(function () {
          publicado = conteudo;
          imagensPendentes = {};
          imagensCopiadas = {};
          localStorage.removeItem(DRAFT_KEY);
          atualizarBotoes();
          setStatus('Alterações salvas no servidor. Aguarde cerca de 1 minuto até que a atualização se propague para os visitantes.', 'ok');
          toast('Alterações salvas. A atualização propaga em cerca de 1 minuto.');
        }).catch(function (erro) {
          setStatus(erro.message, 'erro');
          toast('Não foi possível salvar as alterações.');
        }).then(function () {
          botoes.forEach(function (b) { b.disabled = false; });
          atualizarBotoes();
        });
      }
      async function descartar() {
        if (!await confirmar('Todas as alterações que ainda não foram publicadas serão perdidas.', 'Descartar alterações', 'Descartar')) return;
        localStorage.removeItem(DRAFT_KEY);
        alteracoes = {};
        imagensPendentes = {};
        window.location.reload();
      }

      /* ---------------- notícias automáticas ----------------
         dados/noticias.json é atualizado sozinho pelo GitHub Actions
         (scripts/noticias.mjs). Aqui só se escolhe formato (faixa ou cartões),
         quantas aparecem e de quais fontes; as notícias não são editadas à mão.
         A lista completa fica na página /noticias/ («Atualize-se»). */
      // seção que não vira tela livre: o conteúdo dela é montado sozinho
      var SEM_TELA_LIVRE = { noticias:1 };
      // faixa: n é o máximo por vez (sem n, quantas couberem na largura); cartões: n é quantos
      var NOTICIAS_N = { faixa:0, cartoes:6 };
      var NOTICIAS_OPCOES = { faixa:[1, 2, 3, 4], cartoes:[3, 6, 9, 12] };
      // temas da faixa: os de «uma linha» mostram cada manchete numa linha só e trocam sozinhos;
      // min é a largura mínima de cada notícia, que decide quantas cabem lado a lado
      var TEMAS_NOTICIAS = {
        'linha':         { nome:'Linha clara',   umaPorVez:true,  min:460 },
        'linha-escura':  { nome:'Linha escura',  umaPorVez:true,  min:460 },
        'linha-dourada': { nome:'Linha dourada', umaPorVez:true,  min:460 },
        'manchete':      { nome:'Manchete',      umaPorVez:true,  min:540 },
        'colunas':       { nome:'Colunas',       umaPorVez:false, min:290 },
        'etiquetas':     { nome:'Etiquetas',     umaPorVez:false, min:310 }
      };
      var noticiasDados = null, noticiasPedido = null, noticiasFiltro = '', noticiasRolagem = null, noticiasToque = 0, noticiasPagina = 0, noticiasPaginas = 1, noticiasPorPagina = 1;
      function temaNoticias(cfg) { return TEMAS_NOTICIAS[(cfg || {}).tema] ? cfg.tema : 'linha'; }
      function rolarNoticias(cfg) { return typeof cfg.rolar === 'boolean' ? cfg.rolar : TEMAS_NOTICIAS[temaNoticias(cfg)].umaPorVez; }
      var MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
      function formatoNoticias(cfg) { return (cfg || layout.noticias || {}).formato === 'cartoes' ? 'cartoes' : 'faixa'; }
      function normalizarNoticias(d) {
        var r = {};
        if (!d || typeof d !== 'object') return r;
        if (d.formato === 'cartoes') r.formato = 'cartoes';
        if (!r.formato && TEMAS_NOTICIAS[d.tema] && d.tema !== 'linha') r.tema = d.tema;
        var n = !d.n ? null : (r.formato ? numero(d.n, 2, 24, 0) : numero(d.n, 1, 6, 0));
        if (n && n !== NOTICIAS_N[r.formato || 'faixa']) r.n = n;
        if (Array.isArray(d.sem)) {
          var sem = [];
          d.sem.forEach(function (x) { if (typeof x === 'string' && /^[a-z0-9-]{1,30}$/.test(x) && sem.indexOf(x) === -1) sem.push(x); });
          if (sem.length) r.sem = sem.sort().slice(0, 20);
        }
        ['destaque', 'filtros', 'resumo'].forEach(function (k) { if (d[k] === false) r[k] = false; });
        // fotos: na faixa só com «true»; nos cartões vêm ligadas e só «false» desliga
        if (r.formato === 'cartoes' ? d.imagens === false : d.imagens === true) r.imagens = d.imagens;
        if (!r.formato && typeof d.rolar === 'boolean' && d.rolar !== TEMAS_NOTICIAS[r.tema || 'linha'].umaPorVez) r.rolar = d.rolar;
        return r;
      }
      function secaoNoticias() { return document.querySelector('body > main > section.news'); }
      function carregarNoticias() {
        if (!noticiasPedido) {
          noticiasPedido = fetch('/dados/noticias.json?v=' + Math.floor(Date.now() / 6e5), { cache:'no-cache' })
            .then(function (res) { return res.ok ? res.json() : null; })
            .catch(function () { return null; })
            .then(function (d) { noticiasDados = d && Array.isArray(d.itens) ? d : { itens:[], falhou:true }; return noticiasDados; });
        }
        return noticiasPedido;
      }
      function linkDeNoticia(u) { return typeof u === 'string' && /^https?:\/\/[^\s"'<>]+$/.test(u) ? u : null; }
      function imagemDeNoticia(n, cfg) { return cfg.imagens !== false && imagemValida(n.imagem) ? n.imagem : null; }
      function imagemValida(u) { return typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u); }
      function juntarNomes(l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]; }
      // «TCE-MG» fica como está; «Jornal Digital da Região» vira «JDR»
      function siglaFonte(nome) {
        var p = String(nome || '').trim().split(/\s+/).filter(function (x) { return x.length > 2; });
        if (p.length < 2) return String(nome || '').trim().slice(0, 6).toUpperCase();
        return p.map(function (x) { return x.charAt(0); }).join('').slice(0, 3).toUpperCase();
      }
      function quandoFoi(iso) {
        var d = new Date(iso);
        if (isNaN(d)) return '';
        var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
        var dia = new Date(d.getTime()); dia.setHours(0, 0, 0, 0);
        var dias = Math.round((hoje - dia) / 864e5);
        if (dias <= 0) return 'Hoje';
        if (dias === 1) return 'Ontem';
        if (dias < 7) return 'Há ' + dias + ' dias';
        return d.getDate() + ' ' + MESES[d.getMonth()] + (d.getFullYear() !== hoje.getFullYear() ? ' ' + d.getFullYear() : '');
      }
      function metaNoticia(n, comTema) {
        var data = new Date(n.data);
        // na faixa, a seta ao lado da fonte avisa que a notícia abre no site dela
        var fora = !comTema && !temLeituraNoticia(n);
        return '<div class="news-meta"><span class="news-fonte">' + escapeAttr(n.fonte || '') + (fora ? ' <span title="Abre no site da fonte">↗</span>' : '') + '</span>' +
          (comTema && n.tema ? '<span class="news-tema">' + escapeAttr(n.tema) + '</span>' : '') +
          '<time' + (isNaN(data) ? '' : ' datetime="' + escapeAttr(data.toISOString()) + '"') + '>' + quandoFoi(n.data) + '</time></div>';
      }
      // com o trecho guardado pelo robô de notícias, a notícia abre na página dela, dentro
      // do site (/noticias/ler/); sem trecho, vai direto para o site da fonte.
      // O endereço sai do título, igual ao de assets/js/pagina-noticias.js
      // a mesma regra de pagina-noticias.js: sem texto suficiente, o link vai para a fonte
      function temLeituraNoticia(n) { return Array.isArray(n.trecho) && n.trecho.filter(function (p) { return typeof p === 'string' && p.trim(); }).join(' ').length >= 350; }
      function slugNoticia(t) {
        var k = String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
        if (k.length > 70) { k = k.slice(0, 71); k = k.slice(0, k.lastIndexOf(' ') > 40 ? k.lastIndexOf(' ') : 70); }
        return k.trim().replace(/ /g, '-');
      }
      function tituloNoticia(n) {
        var dentro = temLeituraNoticia(n);
        var href = dentro ? '/noticias/ler/?n=' + encodeURIComponent(slugNoticia(n.titulo)) : linkDeNoticia(n.link);
        return '<h3><a href="' + escapeAttr(href) + '"' + (dentro ? '' : ' target="_blank" rel="noopener noreferrer"') + '>' + escapeAttr(n.titulo) + '</a></h3>';
      }
      function imgNoticia(src) { return '<img src="' + escapeAttr(src) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">'; }
      function cartaoNoticia(n, cfg, destaque) {
        var img = imagemDeNoticia(n, cfg);
        return '<article class="news-card' + (destaque ? ' news-destaque' : '') + (img ? ' com-imagem' : '') + '">' +
          (img ? '<span class="news-capa">' + imgNoticia(img) + '</span>' : '') +
          metaNoticia(n, true) + tituloNoticia(n) +
          (cfg.resumo !== false && n.resumo ? '<p>' + escapeAttr(n.resumo) + '</p>' : '') +
          '<span class="news-abrir" aria-hidden="true">' + (temLeituraNoticia(n) ? 'Ler a notícia <span>→</span>' : 'Ler na fonte <span>↗</span>') + '</span></article>';
      }
      function itemFaixa(n, comFoto) {
        var img = comFoto && imagemValida(n.imagem) ? n.imagem : null;
        return '<article class="news-item">' +
          (comFoto ? '<span class="news-thumb" aria-hidden="true"><b>' + escapeAttr(siglaFonte(n.fonte)) + '</b>' + (img ? imgNoticia(img) : '') + '</span>' : '') +
          '<div class="news-item-txt">' + metaNoticia(n, false) + tituloNoticia(n) + '</div></article>';
      }
      function cabemNaFaixa(grid, cfg) {
        var largura = grid.getBoundingClientRect().width;
        // seção ainda escondida (atrás do sistema ou do aviso de construção): estima pela tela;
        // quando ela aparecer, o observador de tamanho mede de novo
        if (largura < 40) largura = Math.max(0, (document.documentElement.clientWidth || window.innerWidth || 0) - 300);
        var cabem = Math.max(1, Math.floor(largura / TEMAS_NOTICIAS[temaNoticias(cfg)].min));
        return Math.min(cabem, cfg.n || 6);
      }
      function desenharNoticias() {
        var sec = secaoNoticias();
        var grid = sec && sec.querySelector('.news-grid');
        if (!grid) return;
        var cfg = layout.noticias || {};
        var faixa = formatoNoticias(cfg) === 'faixa';
        sec.classList.toggle('news-faixa', faixa);
        sec.classList.toggle('news-cartoes', !faixa);
        var filtros = sec.querySelector('.news-filtros'), mais = sec.querySelector('.news-mais'), nota = sec.querySelector('.news-nota'), setas = sec.querySelector('.news-setas');
        if (!noticiasDados) {
          if (!grid.children.length) grid.innerHTML = '<div class="news-card news-esqueleto"></div><div class="news-card news-esqueleto"></div><div class="news-card news-esqueleto"></div>';
          carregarNoticias().then(function () { desenharNoticias(); if (selecao && selecao.tipo === 'secao' && selecao.chave === 'noticias') desenharPainel(); });
          return;
        }
        var sem = cfg.sem || [];
        var itens = noticiasDados.itens.filter(function (n) { return n && typeof n.titulo === 'string' && n.titulo && linkDeNoticia(n.link) && sem.indexOf(n.fonteId) === -1; });
        sec.classList.toggle('news-vazia', !itens.length);
        var porVez = cfg.n || NOTICIAS_N[faixa ? 'faixa' : 'cartoes'];
        var aviso = '<p class="news-aviso">' + (noticiasDados.falhou ? 'As notícias não puderam ser lidas agora. Elas voltam na próxima atualização.' : 'Nenhuma notícia das fontes escolhidas no momento.') + '</p>';
        var lista = itens;
        if (faixa) {
          if (filtros) { filtros.hidden = true; filtros.innerHTML = ''; }
          var tema = temaNoticias(cfg), umaPorVez = TEMAS_NOTICIAS[tema].umaPorVez;
          var fotos = !umaPorVez && cfg.imagens === true;
          sec.setAttribute('data-tema', tema);
          sec.classList.toggle('news-uma', umaPorVez);
          sec.classList.toggle('news-com-fotos', fotos);
          var porPagina = cabemNaFaixa(grid, cfg);
          // trocou a quantidade (largura da tela ou escolha): continua da notícia que estava na frente
          if (porPagina !== noticiasPorPagina) { noticiasPagina = Math.floor(noticiasPagina * noticiasPorPagina / porPagina); noticiasPorPagina = porPagina; }
          var pool = itens.slice(0, Math.max(12, porPagina * 3));
          noticiasPaginas = Math.max(1, Math.ceil(pool.length / porPagina));
          if (noticiasPagina >= noticiasPaginas) noticiasPagina = 0;
          grid.style.setProperty('--nc', porPagina);
          grid.innerHTML = pool.slice(noticiasPagina * porPagina, (noticiasPagina + 1) * porPagina).map(function (n) { return itemFaixa(n, fotos); }).join('') || aviso;
          if (setas) setas.hidden = noticiasPaginas < 2;
        } else {
          sec.removeAttribute('data-tema');
          sec.classList.remove('news-uma', 'news-com-fotos');
          grid.style.removeProperty('--nc');
          // os assuntos que mais aparecem viram filtros
          var conta = {};
          itens.forEach(function (n) { if (typeof n.tema === 'string' && n.tema) conta[n.tema] = (conta[n.tema] || 0) + 1; });
          var temas = Object.keys(conta).sort(function (a, b) { return conta[b] - conta[a]; }).slice(0, 6);
          var usarFiltros = cfg.filtros !== false && temas.length > 1;
          if (noticiasFiltro && (!usarFiltros || temas.indexOf(noticiasFiltro) === -1)) noticiasFiltro = '';
          if (filtros) {
            filtros.hidden = !usarFiltros;
            filtros.innerHTML = usarFiltros ? [''].concat(temas).map(function (t) {
              var ativo = t === noticiasFiltro;
              return '<button type="button" data-news-tema="' + escapeAttr(t) + '" aria-pressed="' + ativo + '"' + (ativo ? ' class="ativo"' : '') + '>' + (t ? escapeAttr(t) : 'Todas') + '</button>';
            }).join('') : '';
          }
          if (noticiasFiltro) lista = itens.filter(function (n) { return n.tema === noticiasFiltro; });
          var comDestaque = cfg.destaque !== false;
          // o destaque vai para a mais recente com imagem e resumo (ou ao menos resumo)
          if (comDestaque) {
            var primeiras = lista.slice(0, 8), iD = -1;
            primeiras.some(function (n, i) { if (imagemDeNoticia(n, cfg) && n.resumo && n.resumo.length > 60) { iD = i; return true; } return false; });
            if (iD === -1) primeiras.some(function (n, i) { if (n.resumo && n.resumo.length > 60) { iD = i; return true; } return false; });
            if (iD > 0) lista = [lista[iD]].concat(lista.slice(0, iD), lista.slice(iD + 1));
          }
          grid.classList.toggle('news-com-destaque', comDestaque);
          grid.innerHTML = lista.slice(0, porVez).map(function (n, i) { return cartaoNoticia(n, cfg, comDestaque && i === 0); }).join('') || aviso;
        }
        if (mais) mais.hidden = faixa || lista.length <= porVez;
        var quando = new Date(noticiasDados.atualizadoEm);
        if (nota) {
          var nomes = (noticiasDados.fontes || []).filter(function (f) { return f && sem.indexOf(f.id) === -1; }).map(function (f) { return String(f.nome); });
          nota.textContent = (isNaN(quando) ? '' : 'Atualizado em ' + quando.toLocaleDateString('pt-BR') + ', às ' + pad2(quando.getHours()) + 'h' + pad2(quando.getMinutes()) + '. ') +
            (nomes.length ? 'Fontes: ' + juntarNomes(nomes) + '. ' : '') + 'Cada notícia abre no site de origem.';
        }
        ligarRolagemNoticias();
      }
      // a faixa troca sozinha de 6 em 6 segundos (se o tema ou a escolha pedir); para com o
      // mouse em cima, com o foco dentro, depois de um toque, na edição e para quem pede menos movimento
      function ligarRolagemNoticias() {
        if (noticiasRolagem) return;
        noticiasRolagem = window.setInterval(function () {
          var sec = secaoNoticias(), cfg = layout.noticias || {};
          if (!sec || editando || document.hidden || formatoNoticias(cfg) !== 'faixa' || !rolarNoticias(cfg)) return;
          if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
          if (sec.matches(':hover') || sec.contains(document.activeElement) || Date.now() - noticiasToque < 12000) return;
          var r = sec.getBoundingClientRect();
          if (r.bottom < 0 || r.top > window.innerHeight) return;
          moverFaixa(1);
        }, 6000);
      }
      function moverFaixa(dir) {
        var sec = secaoNoticias();
        var grid = sec && sec.querySelector('.news-grid');
        if (!grid || noticiasPaginas < 2) return;
        noticiasPagina = (noticiasPagina + dir + noticiasPaginas) % noticiasPaginas;
        grid.classList.add('news-trocando');
        window.setTimeout(function () {
          desenharNoticias();
          window.requestAnimationFrame(function () { grid.classList.remove('news-trocando'); });
        }, 220);
      }
      document.addEventListener('touchstart', function (evento) { if (evento.target.closest && evento.target.closest('.news')) noticiasToque = Date.now(); }, { passive:true });
      // a largura da faixa muda com a janela e também quando a seção aparece (ao sair do
      // sistema, entrar na edição, abrir a pré-visualização): em todos os casos, mede de novo
      var noticiasRedimensiona = null;
      function remedirFaixa() {
        clearTimeout(noticiasRedimensiona);
        noticiasRedimensiona = setTimeout(function () {
          var sec = secaoNoticias(), grid = sec && sec.querySelector('.news-grid');
          var cfg = layout.noticias || {};
          if (!grid || !noticiasDados || formatoNoticias(cfg) !== 'faixa') return;
          if (grid.getBoundingClientRect().width < 40) return;
          if (cabemNaFaixa(grid, cfg) !== noticiasPorPagina) desenharNoticias();
        }, 120);
      }
      window.addEventListener('resize', remedirFaixa);
      if (window.ResizeObserver) {
        var gradeObservada = secaoNoticias() && secaoNoticias().querySelector('.news-grid');
        if (gradeObservada) new ResizeObserver(remedirFaixa).observe(gradeObservada);
      }
      // o site aparece ou some trocando classes do <body> (sistema, construção, prévia, edição)
      if (window.MutationObserver) new MutationObserver(remedirFaixa).observe(document.body, { attributes:true, attributeFilter:['class'] });
      document.addEventListener('click', function (evento) {
        var t = evento.target && evento.target.closest ? evento.target : null;
        if (!t) return;
        var seta = t.closest('[data-news-seta]');
        if (seta) { noticiasToque = Date.now(); moverFaixa(Number(seta.getAttribute('data-news-seta'))); return; }
        var tema = t.closest('[data-news-tema]');
        if (tema) { noticiasFiltro = tema.getAttribute('data-news-tema'); desenharNoticias(); }
      });
      // imagem que não carrega (o site de origem bloqueou ou tirou do ar): some sem deixar buraco
      document.addEventListener('error', function (evento) {
        var img = evento.target;
        if (!img || img.tagName !== 'IMG' || !img.closest) return;
        var capa = img.closest('.news-capa');
        if (capa) { var card = capa.closest('.news-card'); if (card) card.classList.remove('com-imagem'); capa.remove(); }
        else if (img.closest('.news-thumb')) img.remove();
      }, true);
      function corpoNoticias() {
        var cfg = layout.noticias || {};
        var formato = formatoNoticias(cfg), faixa = formato === 'faixa';
        var tema = temaNoticias(cfg), umaPorVez = TEMAS_NOTICIAS[tema].umaPorVez;
        var sem = cfg.sem || [];
        var fontes = (noticiasDados && noticiasDados.fontes) || [];
        var corpo = '<p class="pn-nota">Chegam sozinhas, 4 vezes por dia. Aqui você só escolhe a aparência e o que aparece.</p>' +
          pnLinha('Formato', pnSeg('nt-formato', [['faixa', 'Faixa', 'Uma linha fina logo abaixo do topo'], ['cartoes', 'Cartões', 'Bloco maior, com destaque e filtros']], formato));
        if (faixa) {
          corpo += '<div class="pn-temas-nt" role="group" aria-label="Tema da faixa">' + Object.keys(TEMAS_NOTICIAS).map(function (t) {
            return '<button type="button" data-pn-set="nt-tema" data-v="' + t + '"' + (t === tema ? ' class="ativo"' : '') + ' title="' + escapeAttr(TEMAS_NOTICIAS[t].nome) + '">' +
              '<i class="pn-tn pn-tn-' + t + '" aria-hidden="true"><b></b><s></s><s></s></i><span>' + TEMAS_NOTICIAS[t].nome + '</span></button>';
          }).join('') + '</div>';
          corpo += pnLinha('Por vez', pnSeg('nt-n', [[0, 'Auto', 'Quantas couberem na largura da tela']].concat(NOTICIAS_OPCOES.faixa.map(function (n) { return [n, String(n), 'No máximo ' + n + ' por vez (em telas estreitas aparecem menos)']; })), cfg.n || 0));
          if (!umaPorVez) corpo += pnLinha('Fotos', pnSeg('nt-imagens', [['0', 'Sem'], ['1', 'Com']], cfg.imagens === true ? '1' : '0'));
          corpo += pnLinha('Movimento', pnSeg('nt-rolar', [['1', 'Troca sozinha', 'Passa para a próxima a cada 6 segundos'], ['0', 'Parada', 'Só muda pelas setas']], rolarNoticias(cfg) ? '1' : '0'));
        } else {
          corpo += pnLinha('Quantas', pnSeg('nt-n', NOTICIAS_OPCOES.cartoes.map(function (n) { return [n, String(n)]; }), cfg.n || NOTICIAS_N.cartoes)) +
            pnLinha('Fotos', pnSeg('nt-imagens', [['1', 'Com'], ['0', 'Sem']], cfg.imagens === false ? '0' : '1')) +
            pnLinha('Primeira', pnSeg('nt-destaque', [['1', 'Maior', 'A notícia mais recente ganha destaque'], ['0', 'Igual', 'Todas do mesmo tamanho']], cfg.destaque === false ? '0' : '1')) +
            pnLinha('Resumo', pnSeg('nt-resumo', [['1', 'Mostrar'], ['0', 'Esconder']], cfg.resumo === false ? '0' : '1')) +
            pnLinha('Assuntos', pnSeg('nt-filtros', [['1', 'Mostrar', 'Botões para filtrar por assunto'], ['0', 'Esconder']], cfg.filtros === false ? '0' : '1'));
        }
        corpo += '<a class="pn-abrir" href="/noticias/" target="_blank" rel="noopener">' + ic('link') + 'Abrir a página «Atualize-se» (todas as notícias)</a>';
        return pnSec('Notícias automáticas', corpo) +
          (fontes.length ? pnSec('Fontes', '<div class="pn-fontes">' + fontes.map(function (f) {
            var ligada = sem.indexOf(f.id) === -1;
            return pnToggle('nt-fonte:' + f.id, (ligada ? ic('check') : ic('plus')) + '<span>' + escapeAttr(f.nome) + '</span>', ligada, '1', '0', (ligada ? 'Esconder' : 'Mostrar') + ' as notícias de ' + f.nome);
          }).join('') + '</div><p class="pn-nota">Vale para a faixa e para a página «Atualize-se».</p>') : '');
      }
      function definirNoticias(prop, valor) {
        var cfg = Object.assign({}, layout.noticias || {});
        var faixa = formatoNoticias(cfg) === 'faixa';
        if (prop === 'formato') { if (valor === 'cartoes') cfg.formato = 'cartoes'; else delete cfg.formato; delete cfg.n; delete cfg.imagens; delete cfg.rolar; }
        else if (prop === 'tema') { cfg.tema = valor; delete cfg.rolar; }
        else if (prop === 'n') { if (Number(valor) > 0) cfg.n = Number(valor); else delete cfg.n; }
        else if (prop === 'imagens') { if (faixa) cfg.imagens = valor === '1'; else cfg.imagens = valor !== '0'; }
        else if (prop === 'rolar') cfg.rolar = valor === '1';
        else if (/^(destaque|filtros|resumo)$/.test(prop)) { if (valor === '0') cfg[prop] = false; else delete cfg[prop]; }
        else if (prop.indexOf('fonte:') === 0) {
          var id = prop.slice(6);
          cfg.sem = (cfg.sem || []).filter(function (x) { return x !== id; });
          if (valor === '0') cfg.sem.push(id);
        }
        layout.noticias = normalizarNoticias(cfg);
        noticiasPagina = 0;
        desenharNoticias();
        gravarRascunho();
        posicionarCamada();
      }

      /* ---------------- interface ---------------- */
      function ao(id, evento, fn) { var alvo = document.getElementById(id); if (alvo) alvo.addEventListener(evento, fn); }
      function ligarInterface() {
        var entradaToken = document.getElementById('cmsToken');
        if (!entradaToken && !PAGINA) return;
        if (!entradaToken) { /* página nova: sem o cartão do sistema */ }
        else if (token()) { entradaToken.value = '••••••••••••'; setStatus('Token de publicação configurado neste navegador.', 'ok'); }
        else setStatus('Sem o token de publicação, as alterações ficam apenas neste navegador.', '');

        ao('cmsTokenSave', 'click', function () {
          var valor = entradaToken.value.trim();
          if (!valor || /^•+$/.test(valor)) { setStatus('Cole o token de publicação no campo acima.', 'erro'); return; }
          localStorage.setItem(TOKEN_KEY, valor);
          entradaToken.value = '••••••••••••';
          setStatus('Token salvo neste navegador.', 'ok');
        });
        ao('cmsTokenClear', 'click', function () {
          localStorage.removeItem(TOKEN_KEY);
          entradaToken.value = '';
          setStatus('Token removido deste navegador.', '');
        });
        ao('cmsInline', 'click', entrarEdicao);
        ao('cmsBarExit', 'click', async function () {
          if (totalAlteracoes() && !await confirmar('As alterações ficam guardadas neste navegador e você pode publicar depois.', 'Sair sem publicar', 'Sair assim mesmo')) return;
          // página nova: volta para a lista de páginas no sistema
          if (PAGINA) { editando = false; window.location.href = '/?rota=' + encodeURIComponent('/sistema/site'); return; }
          sairEdicao(true);
        });
        if (PAGINA) { var bc = document.getElementById('cmsBarColors'); if (bc) bc.style.display = 'none'; }
        var botaoDesfazer = document.getElementById('cmsBarUndo');
        if (botaoDesfazer) botaoDesfazer.addEventListener('click', desfazer);
        var avisoTeste = document.getElementById('cmsBarTeste');
        if (avisoTeste) avisoTeste.hidden = !LOCAL;
        if (LOCAL) { var bp = document.getElementById('cmsBarPublish'); if (bp) { bp.textContent = 'Publicar'; bp.title = 'Na cópia de teste nada é enviado ao site'; } }
        // alinhamento e sublinhado na barra que aparece ao selecionar texto
        Array.prototype.forEach.call(document.querySelectorAll('[data-alinhar]'), function (b) {
          b.addEventListener('mousedown', function (e) { e.preventDefault(); alinharPelaBarra(b.getAttribute('data-alinhar')); });
        });
        var botaoSublinhar = document.getElementById('cmsFmtUnder');
        if (botaoSublinhar) botaoSublinhar.addEventListener('mousedown', function (e) {
          e.preventDefault();
          var bloco = blocoDaSelecao();
          var sel = window.getSelection();
          if (!bloco || !sel.rangeCount || sel.isCollapsed) return;
          try { document.execCommand('styleWithCSS', false, false); } catch (erro) { /* navegador antigo */ }
          document.execCommand('underline');
          salvarBloco(bloco);
        });
        // fontes do site inteiro, no mesmo painel das cores
        [['cmsFonteTitulos', 'titulos', 'Cambria (atual)'], ['cmsFonteTexto', 'texto', 'Arial (atual)']].forEach(function (par) {
          var sel = document.getElementById(par[0]);
          if (!sel) return;
          sel.innerHTML = opcoesDeFonte(layout.fontes[par[1]], par[2]);
          sel.addEventListener('change', function () {
            guardarDesfazer();
            if (sel.value) layout.fontes[par[1]] = sel.value; else delete layout.fontes[par[1]];
            aplicarFontes();
            gravarRascunho();
            posicionarCamada();
          });
        });
        ao('cmsBarPublish', 'click', publicar);
        ao('cmsBarDiscard', 'click', descartar);
        ao('cmsBarColors', 'click', function () {
          var painel = document.getElementById('cmsColorPanel');
          painel.hidden = !painel.hidden;
          this.classList.toggle('ativo', !painel.hidden);
        });
        ao('cmsFormatOn', 'mousedown', function (e) { e.preventDefault(); aplicarDestaque(); });
        ao('cmsFormatOff', 'mousedown', function (e) { e.preventDefault(); limparFormatacao(); });
        ao('cmsFmtBold', 'mousedown', function (e) { e.preventDefault(); alternarMarcacao('bold'); });
        ao('cmsFmtItalic', 'mousedown', function (e) { e.preventDefault(); alternarMarcacao('italic'); });
        // só os quadradinhos de cor fixa: o botão da cor livre também vive aqui dentro
        document.querySelectorAll('.cms-cores button[data-cor]').forEach(function (botao) {
          botao.addEventListener('mousedown', function (e) { e.preventDefault(); envolverSelecao('span', botao.dataset.cor); });
        });
        /* A cor livre abre o seletor do sistema, e isso tira o foco do texto —
           por isso a faixa selecionada é guardada antes e devolvida na hora de
           pintar. */
        var seletorCor = document.getElementById('cmsCorLivre');
        var botaoCorLivre = document.getElementById('cmsCorLivreBotao');
        if (seletorCor && botaoCorLivre) {
          var trechoPintado = null;
          /* Quem recebe o clique é um botão de verdade, que bloqueia o padrão do
             mousedown: assim o texto continua selecionado e o foco não sai dele.
             A paleta é aberta pelo próprio navegador, por showPicker quando
             existe — antes o clique tinha de atravessar um campo invisível, e
             era aí que ele se perdia. */
          botaoCorLivre.addEventListener('mousedown', function (evento) { evento.preventDefault(); });
          botaoCorLivre.addEventListener('click', function (evento) {
            evento.preventDefault();
            trechoPintado = null;
            if (typeof seletorCor.showPicker === 'function') {
              try { seletorCor.showPicker(); return; } catch (erro) { /* navegador recusou: cai no clique */ }
            }
            seletorCor.click();
          });
          /* A paleta dispara a cada arrasto: na primeira vez o trecho é
             envolvido, nas seguintes só a cor dele muda. Assim não se acumulam
             marcações e dá para ajustar o tom sem selecionar de novo. */
          seletorCor.addEventListener('input', function () {
            if (trechoPintado && trechoPintado.isConnected) {
              trechoPintado.style.color = seletorCor.value;
              var dono = trechoPintado.closest(SEL_CAMPO);
              if (dono) salvarBloco(dono);
              return;
            }
            trechoPintado = pintarSelecaoLivre(seletorCor.value);
          });
        }
        var botaoImagem = document.getElementById('cmsImgBtn');
        botaoImagem.addEventListener('click', function () {
          if (botaoImagem.dataset.chave) abrirSeletorImagem(botaoImagem.dataset.chave);
        });
        document.addEventListener('mouseover', function (evento) {
          if (!editando || !evento.target.closest) return;
          if (evento.target.closest('.cms-img-btn')) return;
          var alvo = evento.target.closest('[data-cms-inline-img]');
          if (!alvo || alvo.closest('.tela-el')) return;
          posicionarBotaoImagem(alvo);
        });
        botaoImagem.addEventListener('mouseenter', function () { clearTimeout(temporizadorBotaoImagem); });
        botaoImagem.addEventListener('mouseleave', agendarOcultarBotaoImagem);
        document.addEventListener('mouseout', function (evento) {
          if (!editando) return;
          var indo = evento.relatedTarget;
          if (indo && indo.closest && indo.closest('[data-cms-inline-img], .cms-img-btn')) return;
          if (!evento.target.closest || !evento.target.closest('[data-cms-inline-img]')) return;
          agendarOcultarBotaoImagem();
        });
        window.addEventListener('scroll', function () { if (editando) botaoImagem.hidden = true; }, { passive:true });
        ao('cmsPublish', 'click', publicar);
        ao('cmsDiscard', 'click', descartar);
        document.querySelectorAll('[data-cms-var]').forEach(function (entrada) {
          entrada.addEventListener('input', function () {
            document.documentElement.style.setProperty(entrada.dataset.cmsVar, entrada.value);
            gravarRascunho();
          });
        });
        ao('cmsResetCores', 'click', function () {
          aplicarCores(null);
          gravarRascunho();
          toast('Cores originais restauradas. Publique para valer no site.');
        });
        var construcao = document.getElementById('cmsConstrucao');
        if (construcao) construcao.addEventListener('change', function () {
          document.body.dataset.construcao = construcao.checked ? 'on' : 'off';
          gravarRascunho();
          setStatus(construcao.checked ? 'Ao publicar, os visitantes continuarão vendo o aviso de construção.' : 'Ao publicar, o site ficará aberto ao público.', '');
        });
        atualizarBotoes();
      }

      var modoTesteLocal = false;
      function lerJson(url) {
        return fetch(url + '?v=' + Date.now(), { cache:'no-store' })
          .then(function (res) { return res.ok ? res.json() : null; })
          .catch(function () { return null; });
      }
      /* página nova: cabeçalho, rodapé, cores, fontes e o aviso de construção são os
         da homepage (o que se publica lá vale aqui) */
      function aplicarGlobais(home) {
        if (!home) return;
        var blocos = home.blocos || {};
        Array.prototype.forEach.call(document.querySelectorAll('.utility-bar [data-bloco], .main-header [data-bloco], body > footer [data-bloco]'), function (el) {
          var k = el.getAttribute('data-bloco');
          if (blocos[k] && typeof blocos[k].v === 'string') el.innerHTML = sanitizar(blocos[k].v);
          var e = home.estilos && home.estilos[k] ? limparEstilo(home.estilos[k]) : null;
          if (e && Object.keys(e).length) aplicarEstiloEl(el, e);
        });
        if (home.cores) aplicarCores(home.cores.destaque ? { '--gold-500': home.cores.destaque } : home.cores);
        layout.fontes = normalizarLayout({ fontes:home.fontes }).fontes;
        aplicarFontes();
        if (typeof home.emConstrucao === 'boolean') {
          document.body.dataset.construcao = home.emConstrucao ? 'on' : 'off';
          var liberado = document.body.classList.contains('previa-ativa');
          document.body.classList.toggle('em-construcao', home.emConstrucao && !liberado);
        }
      }
      function iniciar() {
        colocarIcones();
        // antes de qualquer conteúdo publicado: é daqui que saem os originais
        marcarSecoesOriginais();
        capturarListas();
        ordemPadrao = ordemAtualDasSecoes();
        mapa = mapear();
        textosOriginaisDaArea = textosDaArea(modeloDaTela());
        var doSite = PAGINA ? Promise.all([lerJson('/conteudo/home.json'), window.wfaSitePronto || Promise.resolve(null)]) : Promise.resolve([null, null]);
        Promise.all([lerJson('/' + CMS_PATH), doSite])
          .then(function (lidos) {
            var dados = lidos[0], home = lidos[1][0], site = lidos[1][1];
            if (PAGINA) aplicarGlobais(home);
            publicado = dados;
            aplicarConteudo(dados);
            if (!dados) desenharNoticias();
            alteracoes = {};
            var rascunho = lerRascunho();
            // página nova sem nada publicado nem rascunho: começa pelo modelo escolhido ao criá-la
            if (PAGINA && !dados && !rascunho) {
              var info = site && Array.isArray(site.paginas) ? site.paginas.find(function (pg) { return pg.slug === PAGINA; }) : null;
              // logo depois de criada, o modelo vem no endereço (a lista do site ainda está a caminho)
              var doEndereco = new URLSearchParams(window.location.search).get('modelo');
              var modelo = info && info.modelo ? info.modelo : doEndereco;
              if (modelo && Object.prototype.hasOwnProperty.call(MODELOS_PAGINA, modelo)) montarModeloDePagina(modelo);
            }
            if (rascunho && rascunho.imagens && typeof rascunho.imagens === 'object') {
              Object.keys(rascunho.imagens).forEach(function (k) {
                var u = rascunho.imagens[k];
                if (chaveSegura(k) && typeof u === 'string' && /^(conteudo|assets)\/[\w.\/-]+$/.test(u)) imagensCopiadas[k] = u;
              });
            }
            // um rascunho velho pode trazer os cartões de Soluções do jeito que vêm no arquivo
            // (guardados antes de o conteúdo publicado chegar): isso não é uma edição e não pode
            // apagar os textos que já estão no ar
            if (rascunho && rascunho.areas && rascunho.areas[AREA] && publicado && publicado.areas && publicado.areas[AREA] &&
                textosDaArea(rascunho.areas[AREA]) === textosOriginaisDaArea && textosDaArea(publicado.areas[AREA]) !== textosOriginaisDaArea) {
              delete rascunho.areas;
            }
            if (rascunho) aplicarConteudo(rascunho);
            if (rascunho && rascunho.cores) aplicarCores(rascunho.cores);
            var interruptor = document.getElementById('cmsConstrucao');
            if (interruptor) interruptor.checked = document.body.dataset.construcao !== 'off';
            ligarInterface();
            atualizarDesfazer();
            // cópia de teste: endereço com ?editar abre a edição direto, sem login
            if (LOCAL && /(^|[?&])editar(=|&|$)/.test(window.location.search)) {
              modoTesteLocal = true;
              document.body.classList.remove('em-construcao');
              document.body.classList.add('previa-ativa');
              entrarEdicao();
            } else if (PAGINA && /(^|[?&])editar(=|&|$)/.test(window.location.search)) {
              // página nova no ar: quem tem o token de publicação neste navegador edita
              if (token()) {
                document.body.classList.remove('em-construcao');
                document.body.classList.add('previa-ativa');
                entrarEdicao();
              } else toast('Para editar esta página, entre no sistema e salve o token de publicação em Site > Configurações.');
            }
          });
      }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
      else iniciar();
    }());
