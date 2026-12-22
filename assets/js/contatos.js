/* Pedidos de contato
   - Os dois formulários do site (o curto do topo e o do fim da página) gravam
     cada pedido no banco de dados do Firebase, o mesmo projeto do login.
   - A aba Contatos do sistema lista os pedidos, com o crachá (token) de quem
     entrou. Quem visita o site só consegue enviar; ler, marcar e excluir
     ficam para quem está dentro do sistema (as regras do banco garantem isso). */
(function () {
  'use strict';

  var COLECAO = 'contatos';
  var ORIGENS = { topo: 'Formulário do topo', contato: 'Formulário de contato', pagina: 'Página do site' };
  var abertoEm = Date.now();

  function config() { return window.WFA_FIREBASE_CONFIG || {}; }
  function base() { return 'https://firestore.googleapis.com/v1/projects/' + config().projectId + '/databases/(default)/documents'; }
  function limpo(valor) { return String(valor == null ? '' : valor).replace(/\s+/g, ' ').trim(); }
  function digitos(valor) { return String(valor || '').replace(/\D/g, ''); }
  function emailValido(valor) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(valor); }
  function idNovo() {
    var letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var bytes = new Uint8Array(20);
    (window.crypto || window.msCrypto).getRandomValues(bytes);
    return Array.prototype.map.call(bytes, function (b) { return letras[b % letras.length]; }).join('');
  }

  /* ============ Motivo do contato ============
     As opções vêm de um trecho editável na personalização (uma por linha).
     Os dois formulários usam a mesma lista. */
  // fora da homepage (páginas criadas no sistema) a lista vem do conteúdo publicado dela
  var MOTIVOS_PADRAO = 'Assessoria contábil<br>Contabilidade pública<br>Planejamento orçamentário (PPA, LDO e LOA)<br>Prestação de contas e SICOM<br>Responsabilidade fiscal<br>Transparência e controle interno<br>Consultoria gerencial<br>Proposta ou orçamento<br>Parcerias<br>Outro assunto';
  var motivosDaHome = null;
  function lerMotivos() {
    var fonte = document.querySelector('.motivos-lista');
    return separarMotivos(fonte ? fonte.innerHTML : (motivosDaHome || MOTIVOS_PADRAO));
  }
  function separarMotivos(html) {
    var caixa = document.createElement('textarea');
    var vistos = {};
    return String(html).split(/<br\s*\/?>|<\/div>|<\/p>|\n/i).map(function (pedaco) {
      caixa.innerHTML = pedaco.replace(/<[^>]*>/g, '');
      return limpo(caixa.value).slice(0, 80);
    }).filter(function (texto) {
      if (!texto || vistos[texto.toLowerCase()]) return false;
      vistos[texto.toLowerCase()] = true;
      return true;
    });
  }
  function montarMotivos() {
    var motivos = lerMotivos();
    document.querySelectorAll('select[data-motivos]').forEach(function (campo) {
      var escolhido = campo.value;
      campo.innerHTML = '';
      var vazio = new Option(campo.getAttribute('data-motivos') || 'Selecione', '');
      campo.add(vazio);
      motivos.forEach(function (texto) { campo.add(new Option(texto, texto)); });
      campo.value = motivos.indexOf(escolhido) !== -1 ? escolhido : '';
      campo.classList.toggle('sem-escolha', !campo.value);
    });
  }
  function vigiarMotivos() {
    var fonte = document.querySelector('.motivos-lista');
    montarMotivos();
    if (!fonte) {
      fetch('/conteudo/home.json?v=' + Math.floor(Date.now() / 6e4), { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (home) {
          var b = home && home.blocos && home.blocos['inicio.b18'];
          if (b && typeof b.v === 'string' && b.v.trim()) { motivosDaHome = b.v; montarMotivos(); }
        }).catch(function () { /* fica a lista padrão */ });
    }
    if (!fonte || !window.MutationObserver) return;
    var espera = null;
    new MutationObserver(function () { clearTimeout(espera); espera = setTimeout(montarMotivos, 150); })
      .observe(fonte, { childList: true, characterData: true, subtree: true });
    document.addEventListener('change', function (evento) {
      if (evento.target.matches && evento.target.matches('select[data-motivos]')) evento.target.classList.toggle('sem-escolha', !evento.target.value);
    });
  }

  /* ============ Envio pelos formulários do site ============ */
  function gravar(dados) {
    var cfg = config();
    if (!cfg.projectId || !cfg.apiKey) return Promise.reject(new Error('sem configuração'));
    var campos = {};
    Object.keys(dados).forEach(function (chave) { campos[chave] = { stringValue: dados[chave] }; });
    var nome = 'projects/' + cfg.projectId + '/databases/(default)/documents/' + COLECAO + '/' + idNovo();
    var corpo = { writes: [{
      update: { name: nome, fields: campos },
      currentDocument: { exists: false },
      updateTransforms: [{ fieldPath: 'criadoEm', setToServerValue: 'REQUEST_TIME' }]
    }] };
    return fetch(base() + ':commit?key=' + encodeURIComponent(cfg.apiKey), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo)
    }).then(function (resposta) { if (!resposta.ok) throw new Error('envio ' + resposta.status); });
  }

  function avisar(form, texto, erro) {
    var aviso = form.querySelector('.form-aviso');
    if (!aviso) return;
    aviso.textContent = texto;
    aviso.classList.toggle('erro', Boolean(erro));
    aviso.hidden = false;
  }

  function ligarFormulario(form) {
    if (!form || form.hasAttribute('data-ligado')) return;
    form.setAttribute('data-ligado', '');
    var botao = form.querySelector('button[type="submit"]');
    form.addEventListener('submit', function (evento) {
      evento.preventDefault();
      if (document.body.classList.contains('cms-editando')) { avisar(form, 'No modo de edição o formulário não envia. Saia da edição para testar.', true); return; }
      var el = form.elements;
      var valor = function (nome) { return el[nome] ? limpo(el[nome].value) : ''; };
      var dados = { origem: form.getAttribute('data-origem') || 'contato', status: 'novo', nome: valor('nome'), telefone: valor('telefone'), email: valor('email') };
      // formulário numa página criada no sistema: guarda de qual página veio
      if (dados.origem === 'pagina') {
        var pg = document.body.getAttribute('data-pagina') || new URLSearchParams(window.location.search).get('p') || '';
        if (/^[a-z0-9-]{1,60}$/.test(pg)) dados.pagina = pg;
      }
      ['municipio', 'interesse', 'mensagem'].forEach(function (nome) { if (el[nome]) dados[nome] = nome === 'mensagem' ? String(el[nome].value || '').trim() : valor(nome); });

      if (dados.nome.length < 2) { avisar(form, 'Informe o seu nome.', true); el.nome.focus(); return; }
      if (!dados.telefone && !dados.email) { avisar(form, 'Informe um telefone ou um e-mail (ou os dois).', true); (el.telefone || el.email).focus(); return; }
      if (dados.telefone && digitos(dados.telefone).length < 8) { avisar(form, 'Confira o telefone: faltam números.', true); el.telefone.focus(); return; }
      if (dados.email && !emailValido(dados.email)) { avisar(form, 'Confira o e-mail: ele parece incompleto.', true); el.email.focus(); return; }
      if (el.interesse && el.interesse.required && !dados.interesse) { avisar(form, 'Escolha o motivo do contato.', true); el.interesse.focus(); return; }
      if (el.municipio && el.municipio.required && !dados.municipio) { avisar(form, 'Informe o município ou a instituição.', true); el.municipio.focus(); return; }
      if (el.mensagem && el.mensagem.required && !dados.mensagem) { avisar(form, 'Escreva uma mensagem curta.', true); el.mensagem.focus(); return; }

      var sucesso = 'Recebemos seus dados. A WFA vai entrar em contato com você em breve.';
      // campo invisível preenchido ou envio instantâneo: é robô; finge que deu certo
      if ((el.site && el.site.value) || Date.now() - abertoEm < 1500) { form.reset(); avisar(form, sucesso, false); return; }

      var rotulo = botao ? botao.innerHTML : '';
      if (botao) { botao.disabled = true; botao.textContent = 'Enviando…'; }
      gravar(dados).then(function () {
        form.reset();
        montarMotivos();
        avisar(form, sucesso, false);
      }).catch(function () {
        avisar(form, 'Não foi possível enviar agora. Tente de novo em instantes ou fale com a WFA pelo WhatsApp.', true);
      }).then(function () {
        if (botao) { botao.disabled = false; botao.innerHTML = rotulo; }
      });
    });
    // ao voltar a digitar, o aviso de erro some
    form.addEventListener('input', function () {
      var aviso = form.querySelector('.form-aviso.erro');
      if (aviso) aviso.hidden = true;
    });
  }

  /* ============ Aba Contatos do sistema ============ */
  var lista = [];
  var filtro = 'novos';
  var estado = 'vazio'; // vazio | carregando | pronto | erro
  var ativo = false;
  var relogio = null;

  function escapar(texto) {
    return String(texto == null ? '' : texto).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function pedir(caminho, opcoes) {
    var obter = window.wfaAuthToken ? window.wfaAuthToken() : Promise.resolve(null);
    return obter.then(function (token) {
      if (!token) throw new Error('sem login');
      opcoes = opcoes || {};
      return fetch(base() + caminho, {
        method: opcoes.method || 'GET',
        headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: opcoes.body ? JSON.stringify(opcoes.body) : undefined
      });
    }).then(function (resposta) {
      if (!resposta.ok) throw new Error('banco ' + resposta.status);
      return resposta.status === 204 ? null : resposta.json();
    });
  }
  function lerDocumento(doc) {
    var f = doc.fields || {};
    var texto = function (chave) { return f[chave] && f[chave].stringValue != null ? f[chave].stringValue : ''; };
    return {
      id: doc.name.split('/').pop(),
      nome: texto('nome'), telefone: texto('telefone'), email: texto('email'),
      municipio: texto('municipio'), interesse: texto('interesse'), mensagem: texto('mensagem'),
      origem: texto('origem'), pagina: texto('pagina'), status: texto('status') || 'novo',
      criadoEm: f.criadoEm && f.criadoEm.timestampValue ? new Date(f.criadoEm.timestampValue) : null
    };
  }
  var buscando = false;
  function carregar() {
    if (buscando) return Promise.resolve();
    buscando = true;
    if (!lista.length) { estado = 'carregando'; desenhar(); }
    return pedir('/' + COLECAO + '?pageSize=300&orderBy=' + encodeURIComponent('criadoEm desc')).then(function (dados) {
      lista = ((dados && dados.documents) || []).map(lerDocumento);
      estado = 'pronto';
    }).catch(function () {
      estado = 'erro';
    }).then(function () {
      buscando = false;
      contar();
      desenhar();
    });
  }
  function contar() {
    var selo = document.getElementById('contatosNovos');
    if (!selo) return;
    var novos = lista.filter(function (c) { return c.status !== 'respondido'; }).length;
    selo.textContent = novos ? String(novos) : '';
    selo.hidden = !novos;
  }
  function quando(data) {
    if (!data) return '';
    var hoje = new Date();
    var ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1);
    var hora = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (data.toDateString() === hoje.toDateString()) return 'Hoje às ' + hora;
    if (data.toDateString() === ontem.toDateString()) return 'Ontem às ' + hora;
    return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' às ' + hora;
  }
  function linkWhatsapp(telefone) {
    var n = digitos(telefone);
    if (n.length === 10 || n.length === 11) n = '55' + n;
    return n.length >= 12 ? 'https://wa.me/' + n : '';
  }
  function cartao(c) {
    var zap = linkWhatsapp(c.telefone);
    var dados = '';
    if (c.telefone) dados += '<div><dt>Telefone</dt><dd><a href="tel:' + escapar(digitos(c.telefone)) + '">' + escapar(c.telefone) + '</a></dd></div>';
    if (c.email) dados += '<div><dt>E-mail</dt><dd><a href="mailto:' + escapar(c.email) + '">' + escapar(c.email) + '</a></dd></div>';
    if (c.municipio) dados += '<div><dt>Município / órgão</dt><dd>' + escapar(c.municipio) + '</dd></div>';
    if (c.interesse) dados += '<div><dt>Motivo</dt><dd>' + escapar(c.interesse) + '</dd></div>';
    var respondido = c.status === 'respondido';
    return '<article class="contato-item' + (respondido ? ' respondido' : '') + '" data-id="' + escapar(c.id) + '">' +
      '<header><div><h3>' + escapar(c.nome || 'Sem nome') + '</h3><p>' + escapar(quando(c.criadoEm)) + (c.origem ? ' · ' + escapar(ORIGENS[c.origem] || c.origem) + (c.pagina ? ' /' + escapar(c.pagina) + '/' : '') : '') + '</p></div>' +
      '<span class="contato-selo">' + (respondido ? 'Respondido' : 'Novo') + '</span></header>' +
      (dados ? '<dl>' + dados + '</dl>' : '') +
      (c.mensagem ? '<p class="contato-mensagem">' + escapar(c.mensagem) + '</p>' : '') +
      '<footer>' +
        (zap ? '<a class="contato-acao principal" href="' + zap + '" target="_blank" rel="noopener">Chamar no WhatsApp</a>' : '') +
        (c.email ? '<a class="contato-acao' + (zap ? '' : ' principal') + '" href="mailto:' + escapar(c.email) + '">Responder por e-mail</a>' : '') +
        '<button type="button" class="contato-acao" data-contato-acao="status">' + (respondido ? 'Voltar para novos' : 'Marcar como respondido') + '</button>' +
        '<button type="button" class="contato-acao discreta" data-contato-acao="excluir">Excluir</button>' +
      '</footer></article>';
  }
  function desenhar() {
    var caixa = document.getElementById('contatosLista');
    if (!caixa) return;
    document.querySelectorAll('[data-contatos-filtro]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-contatos-filtro') === filtro); });
    if (estado === 'carregando') { caixa.innerHTML = '<p class="contatos-vazio">Carregando os pedidos…</p>'; return; }
    if (estado === 'erro' && !lista.length) {
      caixa.innerHTML = '<div class="contatos-vazio"><p>Não foi possível carregar os pedidos agora.</p><button type="button" class="ghost-button" data-contato-acao="recarregar">Tentar de novo</button></div>';
      return;
    }
    var visiveis = filtro === 'novos' ? lista.filter(function (c) { return c.status !== 'respondido'; }) : lista;
    if (!visiveis.length) {
      caixa.innerHTML = '<p class="contatos-vazio">' + (lista.length ? 'Nenhum pedido novo. Os já respondidos estão em <b>Todos</b>.' : 'Nenhum pedido ainda. Quando alguém preencher um formulário do site, ele aparece aqui.') + '</p>';
      return;
    }
    caixa.innerHTML = visiveis.map(cartao).join('');
  }
  function acharContato(botao) {
    var item = botao.closest('.contato-item');
    var id = item && item.getAttribute('data-id');
    for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return lista[i];
    return null;
  }
  function trocarStatus(c) {
    var novo = c.status === 'respondido' ? 'novo' : 'respondido';
    var antes = c.status;
    c.status = novo; contar(); desenhar();
    pedir('/' + COLECAO + '/' + encodeURIComponent(c.id) + '?updateMask.fieldPaths=status', { method: 'PATCH', body: { fields: { status: { stringValue: novo } } } })
      .catch(function () { c.status = antes; contar(); desenhar(); alert('Não foi possível salvar agora. Tente de novo.'); });
  }
  function excluir(c) {
    var perguntar = window.wfaConfirmar ? window.wfaConfirmar('O pedido de ' + (c.nome || 'sem nome') + ' será apagado de vez. Não dá para desfazer.', 'Excluir pedido?', 'Excluir') : Promise.resolve(window.confirm('Excluir este pedido?'));
    perguntar.then(function (sim) {
      if (!sim) return;
      pedir('/' + COLECAO + '/' + encodeURIComponent(c.id), { method: 'DELETE' }).then(function () {
        lista = lista.filter(function (x) { return x !== c; });
        contar(); desenhar();
      }).catch(function () { alert('Não foi possível excluir agora. Tente de novo.'); });
    });
  }

  function ligarAba() {
    var aba = document.getElementById('contatosView');
    if (!aba) return;
    aba.addEventListener('click', function (evento) {
      var filtroBotao = evento.target.closest('[data-contatos-filtro]');
      if (filtroBotao) { filtro = filtroBotao.getAttribute('data-contatos-filtro'); desenhar(); return; }
      var botao = evento.target.closest('[data-contato-acao]');
      if (!botao) return;
      var acao = botao.getAttribute('data-contato-acao');
      if (acao === 'recarregar') { carregar(); return; }
      var c = acharContato(botao);
      if (!c) return;
      if (acao === 'status') trocarStatus(c);
      if (acao === 'excluir') excluir(c);
    });
    var atualizar = document.getElementById('contatosAtualizar');
    if (atualizar) atualizar.addEventListener('click', function () { carregar(); });
  }

  window.wfaContatos = {
    abrir: function () { carregar(); },
    aoEntrar: function () {
      ativo = true;
      carregar();
      clearInterval(relogio);
      // de cinco em cinco minutos, com a aba do navegador à vista, confere se chegou pedido
      relogio = setInterval(function () { if (ativo && !document.hidden) carregar(); }, 5 * 60 * 1000);
    },
    sair: function () {
      ativo = false;
      clearInterval(relogio);
      lista = []; estado = 'vazio'; contar(); desenhar();
    }
  };

  // formulários que aparecem depois (seção de formulário nas páginas criadas no sistema)
  function ligarNovos() {
    var novos = document.querySelectorAll('form[data-origem]:not([data-ligado])');
    if (!novos.length) return;
    novos.forEach(ligarFormulario);
    montarMotivos();
  }
  function iniciar() {
    vigiarMotivos();
    ligarFormulario(document.getElementById('heroContato'));
    ligarFormulario(document.getElementById('contactForm'));
    ligarNovos();
    if (window.MutationObserver) {
      var espera = null;
      new MutationObserver(function () { clearTimeout(espera); espera = setTimeout(ligarNovos, 120); })
        .observe(document.body, { childList: true, subtree: true });
    }
    ligarAba();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
}());
