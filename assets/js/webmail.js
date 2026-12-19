/* E-mail do sistema WFA
   ---------------------------------------------------------------------------
   Caixa de entrada, leitura, resposta, encaminhamento e envio com anexos,
   dentro do sistema interno e com o visual do WFA.

   Onde ficam os e-mails: numa conta Gmail ligada ao domínio. O que chega em
   @wfagestaopublica.com.br é entregue nela, e o que sai daqui vai assinado pelo
   domínio. Esta tela conversa com a API do Gmail direto do navegador: não há
   servidor no meio e nenhuma senha ou segredo fica no site. O acesso é dado
   pela própria pessoa, ao entrar com a conta Google; ele dura cerca de uma hora
   e fica só nesta aba do navegador.

   Para ligar: o código do cliente Google (Client ID) vai em CONFIG.clientId.
   Ele é público (não é senha). Antes de publicar, dá para colar na própria tela. */
(function () {
  'use strict';

  const CONFIG = {
    // false: a área aparece "em construção" para o cliente (no computador local há uma prévia)
    liberado: false,
    clientId: '',
    dominio: 'wfagestaopublica.com.br'
  };

  const ESCOPO = 'https://www.googleapis.com/auth/gmail.modify';
  const API = 'https://gmail.googleapis.com/gmail/v1/users/me';
  const ENVIO_GRANDE = 'https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=multipart';
  const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  const LIMITE_ANEXOS = 10 * 1024 * 1024;   // o serviço de envio aceita mensagens de até ~14 MB
  const POR_PAGINA = 30;

  const PASTAS = [
    { id: 'entrada', nome: 'Caixa de entrada', label: 'INBOX' },
    { id: 'estrela', nome: 'Com estrela', label: 'STARRED' },
    { id: 'enviados', nome: 'Enviados', label: 'SENT' },
    { id: 'todos', nome: 'Todos' },
    { id: 'spam', nome: 'Spam', label: 'SPAM', lixo: true },
    { id: 'lixeira', nome: 'Lixeira', label: 'TRASH', lixo: true }
  ];

  const ICONES = {
    envelope: '<rect x="3.5" y="5" width="13" height="10" rx="1"/><path d="m4 6 6 4.6L16 6"/>',
    escrever: '<path d="M4 16h3.2l8.4-8.4a1.4 1.4 0 0 0 0-2l-1.2-1.2a1.4 1.4 0 0 0-2 0L4 12.8z"/><path d="m11.5 5.3 3.2 3.2"/>',
    atualizar: '<path d="M15.5 10a5.5 5.5 0 1 1-1.6-3.9"/><path d="M15.8 3.8v3h-3"/>',
    ajustes: '<circle cx="10" cy="10" r="2.4"/><path d="M10 3.6v1.8M10 14.6v1.8M16.4 10h-1.8M5.4 10H3.6M14.5 5.5l-1.3 1.3M6.8 13.2l-1.3 1.3M14.5 14.5l-1.3-1.3M6.8 6.8 5.5 5.5"/>',
    arquivar: '<path d="M3.5 5.5h13v3h-13z"/><path d="M4.8 8.5v7h10.4v-7M8.3 11.5h3.4"/>',
    lixeira: '<path d="M4.5 6h11M8 6V4.5h4V6M6 6l.7 9.5h6.6L14 6"/>',
    estrela: '<path d="m10 3.8 1.9 3.9 4.3.6-3.1 3 .7 4.3L10 13.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z"/>',
    spam: '<circle cx="10" cy="10" r="6.5"/><path d="M10 6.8v4M10 13.2v.1"/>',
    entrada: '<path d="M3.5 11.5 5.5 5h9l2 6.5v3.5h-13z"/><path d="M3.5 11.5h4l.8 1.6h3.4l.8-1.6h4"/>',
    restaurar: '<path d="M5 8.5a5.5 5.5 0 1 1 .8 5"/><path d="M4.5 4.5v4h4"/>',
    voltar: '<path d="M11.8 5.5 7.3 10l4.5 4.5"/>',
    responder: '<path d="M8.5 6 4.5 10l4 4"/><path d="M4.8 10h6.7a4 4 0 0 1 4 4v1"/>',
    todos: '<path d="M7.5 6 3.5 10l4 4"/><path d="M11 6 7 10l4 4"/><path d="M7.3 10h4.2a4 4 0 0 1 4 4v1"/>',
    encaminhar: '<path d="m11.5 6 4 4-4 4"/><path d="M15.2 10H8.5a4 4 0 0 0-4 4v1"/>',
    clip: '<path d="M13.6 7.3 8.4 12.5a1.6 1.6 0 0 0 2.3 2.3l5.2-5.2a3 3 0 0 0-4.3-4.3l-5.4 5.4a4.4 4.4 0 0 0 6.2 6.2l3.9-3.9"/>',
    baixar: '<path d="M10 4v8.5M6.5 9 10 12.5 13.5 9M4.5 15.5h11"/>',
    fechar: '<path d="m5.5 5.5 9 9M14.5 5.5l-9 9"/>',
    busca: '<circle cx="9" cy="9" r="4.8"/><path d="m12.6 12.6 3.4 3.4"/>',
    naoLida: '<rect x="3.5" y="5" width="13" height="10" rx="1"/><path d="m4 6 6 4.6L16 6"/><circle cx="15.5" cy="5" r="2" fill="currentColor" stroke="none"/>'
  };
  const icone = (nome, classe) => '<svg class="em-svg' + (classe ? ' ' + classe : '') + '" viewBox="0 0 20 20" aria-hidden="true" focusable="false">' + (ICONES[nome] || '') + '</svg>';

  /* ------------------------------------------------------------ utilidades */
  const $ = (seletor, raizBusca) => (raizBusca || document).querySelector(seletor);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const guardado = {
    ler(chave) { try { return localStorage.getItem(chave); } catch (e) { return null; } },
    gravar(chave, valor) { try { if (valor == null || valor === '') localStorage.removeItem(chave); else localStorage.setItem(chave, valor); } catch (e) { /* sem armazenamento */ } }
  };
  const clientId = () => (guardado.ler('wfaEmailClientId') || CONFIG.clientId || '').trim();
  function desfazerEntidades(texto) { const a = document.createElement('textarea'); a.innerHTML = texto; return a.value; }
  function tamanho(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';
  }
  function dataCurta(ms) {
    const d = new Date(Number(ms)), hoje = new Date();
    if (!ms) return '';
    if (d.toDateString() === hoje.toDateString()) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (d.getFullYear() === hoje.getFullYear()) return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '');
    return d.toLocaleDateString('pt-BR');
  }
  const dataLonga = (ms) => new Date(Number(ms)).toLocaleString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  /* base64: o Gmail usa a variante de endereço (base64url) */
  function b64urlParaBytes(s) {
    const bin = atob(String(s || '').replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function bytesParaB64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  const textoParaB64 = (texto) => bytesParaB64(new TextEncoder().encode(texto));
  const paraB64url = (b64) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const quebrarLinhas = (b64) => b64.replace(/.{76}/g, '$&\r\n');
  /* Texto de uma parte. Alguns e-mails dizem um conjunto de caracteres e chegam
     em outro: se os bytes forem UTF-8 válido com acentos, fica o UTF-8. */
  function decodificarParte(dados, charset) {
    const bytes = b64urlParaBytes(dados);
    const declarado = String(charset || 'utf-8').toLowerCase();
    if (declarado !== 'utf-8' && declarado !== 'utf8') {
      try {
        const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        if (/[^\x00-\x7f]/.test(utf8)) return utf8;
      } catch (e) { /* não é UTF-8: usa o declarado */ }
    }
    try { return new TextDecoder(declarado).decode(bytes); } catch (e) { return new TextDecoder('utf-8').decode(bytes); }
  }

  /* cabeçalhos e endereços */
  function cabecalhoDe(lista, nome) {
    const achado = (lista || []).find((h) => h.name.toLowerCase() === nome.toLowerCase());
    return achado ? achado.value : '';
  }
  const cabecalho = (msg, nome) => cabecalhoDe(msg && msg.payload && msg.payload.headers, nome);
  function enderecos(valor) {
    const pedacos = [];
    let atual = '', aspas = false, angulo = false;
    for (const c of String(valor || '')) {
      if (c === '"') aspas = !aspas;
      if (c === '<') angulo = true;
      if (c === '>') angulo = false;
      if ((c === ',' || c === ';') && !aspas && !angulo) { if (atual.trim()) pedacos.push(atual.trim()); atual = ''; } else atual += c;
    }
    if (atual.trim()) pedacos.push(atual.trim());
    return pedacos.map((p) => {
      const m = p.match(/^(.*?)<([^>]+)>\s*$/);
      if (m) return { nome: m[1].trim().replace(/^"|"$/g, '').trim(), email: m[2].trim() };
      return { nome: '', email: p.replace(/^"|"$/g, '').trim() };
    }).filter((a) => a.email);
  }
  // nome para mostrar: o do cabeçalho, ou o já visto em outra mensagem, ou o começo do endereço
  const nomeCurto = (a) => {
    if (!a) return '';
    const conhecido = !a.nome && estado.contatos.get(minusculo(a.email));
    return a.nome || (conhecido && conhecido.nome) || a.email.split('@')[0];
  };
  const emailValido = (e) => /^[^\s@<>(),;"]+@[^\s@<>(),;"]+\.[^\s@<>(),;"]+$/.test(e);
  const minusculo = (s) => String(s || '').toLowerCase();

  /* ------------------------------------------------------------ estado */
  let raiz = null;
  const estado = {
    demo: false,
    token: null, expira: 0,
    conta: '',
    remetentes: [],
    pasta: 'entrada', busca: '',
    lista: [], proxima: null,
    aberta: null,
    naoLidas: 0,
    contatos: new Map(),
    imagensLiberadas: new Set(),
    contaCarregada: false
  };
  const pastaAtual = () => PASTAS.find((p) => p.id === estado.pasta) || PASTAS[0];
  const meusEnderecos = () => new Set([minusculo(estado.conta)].concat(estado.remetentes.map((r) => minusculo(r.email))));

  /* ------------------------------------------------------------ acesso (Google) */
  function tokenValido() { return estado.demo || Boolean(estado.token && Date.now() < estado.expira); }
  function recuperarToken() {
    try {
      const t = JSON.parse(sessionStorage.getItem('wfaEmailToken') || 'null');
      if (t && t.e > Date.now()) { estado.token = t.t; estado.expira = t.e; }
    } catch (e) { /* ignora */ }
  }
  function guardarToken(resposta) {
    estado.token = resposta.access_token;
    estado.expira = Date.now() + (Number(resposta.expires_in || 3600) - 120) * 1000;
    try { sessionStorage.setItem('wfaEmailToken', JSON.stringify({ t: estado.token, e: estado.expira })); } catch (e) { /* ignora */ }
  }
  function limparToken() {
    estado.token = null; estado.expira = 0;
    try { sessionStorage.removeItem('wfaEmailToken'); } catch (e) { /* ignora */ }
  }

  let googlePronto = null, clienteToken = null, esperaToken = null;
  function carregarGoogle() {
    if (googlePronto) return googlePronto;
    googlePronto = new Promise((ok, falha) => {
      if (window.google && google.accounts && google.accounts.oauth2) { ok(); return; }
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => ok();
      s.onerror = () => { googlePronto = null; falha(new Error('Não foi possível abrir o login do Google. Verifique a internet.')); };
      document.head.appendChild(s);
    });
    return googlePronto;
  }
  // precisa ser chamado a partir de um clique: o Google abre uma janelinha
  function entrarNoGoogle(pedirTudoDeNovo) {
    return carregarGoogle().then(() => new Promise((ok, falha) => {
      esperaToken = { ok, falha };
      if (!clienteToken) {
        clienteToken = google.accounts.oauth2.initTokenClient({
          client_id: clientId(),
          scope: ESCOPO,
          callback: (r) => {
            const espera = esperaToken; esperaToken = null;
            if (!espera) return;
            if (r.error) { espera.falha(new Error('O Google recusou o acesso (' + (r.error_description || r.error) + ').')); return; }
            if (!google.accounts.oauth2.hasGrantedAllScopes(r, ESCOPO)) { espera.falha(new Error('Para usar o e-mail aqui, marque a permissão do Gmail ao entrar.')); return; }
            guardarToken(r);
            espera.ok();
          },
          error_callback: (e) => {
            const espera = esperaToken; esperaToken = null;
            if (!espera) return;
            const tipo = e && e.type;
            espera.falha(new Error(tipo === 'popup_closed' ? 'O login do Google foi fechado antes de terminar.'
              : tipo === 'popup_failed_to_open' ? 'O navegador bloqueou a janela do Google. Permita janelas deste site e tente de novo.'
              : 'Não foi possível entrar no Google.'));
          }
        });
      }
      const conta = guardado.ler('wfaEmailConta');
      const pedido = { prompt: pedirTudoDeNovo ? 'consent' : '' };
      if (conta && !pedirTudoDeNovo) pedido.login_hint = conta;
      clienteToken.requestAccessToken(pedido);
    }));
  }

  /* ------------------------------------------------------------ conversa com o Gmail */
  function semSessao() { const e = new Error('Sua sessão do Google terminou.'); e.semSessao = true; return e; }
  function traduzirErro(status, mensagem) {
    if (status === 403 && /scope|insufficient/i.test(mensagem)) return 'Falta a permissão do Gmail. Use “Desconectar” nos ajustes e entre de novo, marcando todas as permissões.';
    if (status === 403 && /not been used|disabled|not enabled/i.test(mensagem)) return 'A API do Gmail ainda não foi ativada no projeto do Google.';
    if (status === 429) return 'O Gmail pediu uma pausa. Tente de novo em alguns segundos.';
    if (status === 413) return 'A mensagem ficou grande demais para enviar.';
    if (status === 404) return 'Esta mensagem não existe mais (talvez tenha sido apagada em outro aparelho).';
    return 'O Gmail respondeu com erro ' + status + (mensagem ? ': ' + mensagem : '.');
  }
  async function api(caminho, opcoes) {
    const op = opcoes || {};
    if (estado.demo) return window.wfaEmailDemo.api(caminho, op);
    if (!tokenValido()) throw semSessao();
    const cab = { Authorization: 'Bearer ' + estado.token };
    let corpo = op.body;
    if (op.json !== undefined) { cab['Content-Type'] = 'application/json'; corpo = JSON.stringify(op.json); }
    if (op.tipo) cab['Content-Type'] = op.tipo;
    let resposta;
    try {
      resposta = await fetch(caminho.indexOf('http') === 0 ? caminho : API + caminho, { method: op.method || (corpo ? 'POST' : 'GET'), headers: cab, body: corpo });
    } catch (e) {
      throw new Error('Sem conexão com o Gmail. Verifique a internet.');
    }
    if (resposta.status === 401) { limparToken(); throw semSessao(); }
    if (!resposta.ok) {
      let mensagem = '';
      try { mensagem = (await resposta.json()).error.message; } catch (e) { /* sem detalhe */ }
      throw new Error(traduzirErro(resposta.status, mensagem));
    }
    const texto = await resposta.text();
    return texto ? JSON.parse(texto) : {};
  }
  // pede várias coisas ao mesmo tempo, sem passar de n por vez
  async function emLotes(itens, n, fn) {
    const saida = new Array(itens.length);
    let proximo = 0;
    async function trabalhador() {
      while (proximo < itens.length) {
        const k = proximo++;
        try { saida[k] = await fn(itens[k]); } catch (e) { if (e.semSessao) throw e; saida[k] = null; }
      }
    }
    await Promise.all(Array.from({ length: Math.min(n, itens.length) }, trabalhador));
    return saida;
  }

  /* ------------------------------------------------------------ avisos */
  let avisoTimer = null;
  function aviso(texto, erro, desfazer) {
    const caixa = raiz && $('#emAviso', raiz);
    if (!caixa) return;
    clearTimeout(avisoTimer);
    caixa.innerHTML = '<span>' + esc(texto) + '</span>' + (desfazer ? '<button type="button" data-em-acao="desfazer">Desfazer</button>' : '');
    caixa.classList.toggle('erro', Boolean(erro));
    caixa.classList.add('visivel');
    caixa._desfazer = desfazer || null;
    avisoTimer = setTimeout(() => { caixa.classList.remove('visivel'); caixa._desfazer = null; }, desfazer ? 7000 : 4200);
  }
  function falhou(e) {
    if (e && e.semSessao) { mostrarSessao(true); return; }
    aviso(e && e.message ? e.message : 'Algo deu errado.', true);
  }
  function mostrarSessao(sim) {
    const barra = raiz && $('#emSessao', raiz);
    if (barra) barra.hidden = !sim;
  }

  /* ------------------------------------------------------------ montagem da tela */
  function montar() {
    raiz.innerHTML =
      '<div class="em-cartaz" id="emCartaz" hidden></div>' +
      '<div class="em-app" id="emApp" hidden>' +
        '<header class="em-cabeca">' +
          '<div class="em-titulo"><h2>E-mail</h2><small id="emConta"></small></div>' +
          '<form class="em-busca" id="emBuscaForm" role="search">' + icone('busca') + '<input id="emBusca" type="search" placeholder="Buscar e-mails" aria-label="Buscar e-mails" autocomplete="off"></form>' +
          '<div class="em-cabeca-acoes">' +
            '<button type="button" class="em-escrever" data-em-acao="escrever">' + icone('escrever') + '<span>Escrever</span></button>' +
            '<button type="button" class="em-icone" data-em-acao="atualizar" title="Atualizar" aria-label="Atualizar">' + icone('atualizar') + '</button>' +
            '<button type="button" class="em-icone" data-em-acao="ajustes" title="Ajustes do e-mail" aria-label="Ajustes do e-mail" aria-expanded="false">' + icone('ajustes') + '</button>' +
          '</div>' +
        '</header>' +
        '<div class="em-ajustes" id="emAjustes" hidden>' +
          '<label>Assinatura <small>vai no fim das mensagens que você escreve</small><textarea id="emAssinatura" rows="4" placeholder="Nome&#10;WFA Gestão Pública&#10;(31) 0000-0000"></textarea></label>' +
          '<div class="em-ajustes-acoes"><button type="button" class="em-botao" data-em-acao="salvar-assinatura">Salvar assinatura</button><button type="button" class="em-botao-leve" data-em-acao="desconectar">Desconectar a conta Google</button></div>' +
        '</div>' +
        '<nav class="em-pastas" id="emPastas" aria-label="Pastas">' +
          PASTAS.map((p) => '<button type="button" data-em-pasta="' + p.id + '">' + esc(p.nome) + (p.id === 'entrada' ? ' <b></b>' : '') + '</button>').join('') +
        '</nav>' +
        '<div class="em-sessao" id="emSessao" hidden><span>Sua sessão do Google terminou. Por segurança, ela dura cerca de uma hora.</span><button type="button" data-em-acao="reconectar">Continuar</button></div>' +
        '<div class="em-corpo">' +
          '<section class="em-lista" id="emLista" aria-label="Mensagens"></section>' +
          '<section class="em-leitor" id="emLeitor" aria-label="Leitura"></section>' +
        '</div>' +
      '</div>' +
      '<div class="em-escrita" id="emEscrita" hidden>' +
        '<form class="em-escrita-caixa" id="emEscritaForm" role="dialog" aria-modal="true" aria-labelledby="emEscritaTitulo" novalidate>' +
          '<header class="em-escrita-cabeca"><h3 id="emEscritaTitulo">Nova mensagem</h3><button type="button" class="em-icone" data-em-acao="fechar-escrita" title="Fechar" aria-label="Fechar">' + icone('fechar') + '</button></header>' +
          '<label class="em-campo" id="emCampoDe"><span>De</span><select id="emDe"></select></label>' +
          '<div class="em-campo"><label for="emPara">Para</label><input id="emPara" type="email" multiple list="emContatos" autocomplete="off" spellcheck="false"><button type="button" class="em-cc-botao" data-em-acao="mostrar-cc">Cc e Cco</button></div>' +
          '<div class="em-campo em-cc" hidden><label for="emCc">Cc</label><input id="emCc" type="email" multiple list="emContatos" autocomplete="off" spellcheck="false"></div>' +
          '<div class="em-campo em-cc" hidden><label for="emCco">Cco</label><input id="emCco" type="email" multiple list="emContatos" autocomplete="off" spellcheck="false"></div>' +
          '<div class="em-campo"><label for="emAssunto">Assunto</label><input id="emAssunto" type="text" autocomplete="off"></div>' +
          '<div class="em-ferramentas" role="toolbar" aria-label="Formatação">' +
            '<button type="button" data-em-formato="bold" title="Negrito"><b>N</b></button>' +
            '<button type="button" data-em-formato="italic" title="Itálico"><i>I</i></button>' +
            '<button type="button" data-em-formato="underline" title="Sublinhado"><u>S</u></button>' +
            '<span></span>' +
            '<button type="button" data-em-formato="insertUnorderedList" title="Lista com marcadores">• Lista</button>' +
            '<button type="button" data-em-formato="insertOrderedList" title="Lista numerada">1. Lista</button>' +
            '<button type="button" data-em-formato="link" title="Inserir link">Link</button>' +
            '<button type="button" data-em-formato="removeFormat" title="Tirar a formatação">Limpar</button>' +
          '</div>' +
          '<div class="em-editor" id="emEditor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Texto da mensagem"></div>' +
          '<p class="em-citacao" id="emCitacao" hidden></p>' +
          '<ul class="em-anexos-escrita" id="emAnexosEscrita"></ul>' +
          '<footer class="em-escrita-pe">' +
            '<button type="submit" class="em-enviar" id="emEnviar">Enviar</button>' +
            '<label class="em-anexar" title="Anexar arquivos">' + icone('clip') + '<span>Anexar</span><input type="file" id="emArquivos" multiple hidden></label>' +
            '<span class="em-escrita-aviso" id="emEscritaAviso" role="status"></span>' +
            '<button type="button" class="em-descartar" data-em-acao="descartar" title="Descartar" aria-label="Descartar">' + icone('lixeira') + '</button>' +
          '</footer>' +
        '</form>' +
        '<datalist id="emContatos"></datalist>' +
      '</div>' +
      '<div class="em-aviso" id="emAviso" role="status" aria-live="polite"></div>';

    raiz.addEventListener('click', aoClicar);
    $('#emBuscaForm', raiz).addEventListener('submit', (ev) => { ev.preventDefault(); buscar($('#emBusca', raiz).value.trim()); });
    $('#emBusca', raiz).addEventListener('search', (ev) => { if (!ev.target.value) buscar(''); });
    $('#emEscritaForm', raiz).addEventListener('submit', enviar);
    $('#emArquivos', raiz).addEventListener('change', (ev) => { adicionarArquivos(ev.target.files); ev.target.value = ''; });
    $('#emEscritaForm', raiz).addEventListener('input', guardarRascunhoLogo);
    $('#emEscritaForm', raiz).addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); $('#emEnviar', raiz).click(); }
    });
    const editor = $('#emEditor', raiz);
    editor.addEventListener('dragover', (ev) => { if (ev.dataTransfer && Array.from(ev.dataTransfer.types).indexOf('Files') !== -1) ev.preventDefault(); });
    editor.addEventListener('drop', (ev) => { if (ev.dataTransfer && ev.dataTransfer.files.length) { ev.preventDefault(); adicionarArquivos(ev.dataTransfer.files); } });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && !$('#emEscrita', raiz).hidden) { ev.stopPropagation(); fecharEscrita(); }
    }, true);
    $('#emAssinatura', raiz).value = guardado.ler('wfaEmailAssinatura') || '';
  }

  /* Uma tela de aviso no lugar da caixa: ligar, entrar, demonstração. */
  function mostrarCartaz(html) {
    $('#emApp', raiz).hidden = true;
    const cartaz = $('#emCartaz', raiz);
    cartaz.innerHTML = '<div class="em-cartaz-caixa"><span class="em-cartaz-marca">' + icone('envelope') + '</span>' + html + '</div>';
    cartaz.hidden = false;
  }
  function mostrarApp() {
    $('#emCartaz', raiz).hidden = true;
    $('#emApp', raiz).hidden = false;
  }

  function cartazLigar() {
    mostrarCartaz(
      '<h2>Ligar o e-mail</h2>' +
      '<p>O e-mail ainda não está ligado a este sistema. Com as contas criadas, cole aqui o <b>código do cliente Google</b> (termina em <code>.apps.googleusercontent.com</code>) e entre com a conta que guarda os e-mails da WFA.</p>' +
      '<form class="em-cartaz-form" data-em-form="client-id"><input id="emClientId" type="text" spellcheck="false" autocomplete="off" placeholder="0000000000-xxxx.apps.googleusercontent.com" aria-label="Código do cliente Google"><button type="submit" class="em-botao">Salvar e continuar</button></form>' +
      '<p class="em-cartaz-nota">O código não é senha: ele só diz ao Google qual é o seu sistema. Fica guardado neste navegador até ser publicado no site.</p>' +
      (LOCAL ? '<p class="em-cartaz-nota"><button type="button" class="em-botao-leve" data-em-acao="demo">Ver com e-mails de demonstração</button></p>' : '')
    );
    const form = $('[data-em-form="client-id"]', raiz);
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const valor = $('#emClientId', raiz).value.trim();
      if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(valor)) { aviso('Esse código não parece certo. Ele termina em .apps.googleusercontent.com.', true); return; }
      guardado.gravar('wfaEmailClientId', valor);
      clienteToken = null;
      iniciar();
    });
  }
  function cartazEntrar() {
    mostrarCartaz(
      '<h2>Entrar no e-mail</h2>' +
      '<p>Escolha a conta Google que guarda os e-mails da WFA. O acesso vale para esta aba e dura cerca de uma hora; depois disso o sistema pede para continuar.</p>' +
      '<p><button type="button" class="em-botao em-botao-google" data-em-acao="entrar">Entrar com a conta Google</button></p>' +
      '<p class="em-cartaz-nota">Na primeira vez, o Google avisa que o app “não foi verificado”. É normal: o e-mail é de uso interno da WFA. Toque em “Avançado” e em continuar, e marque a permissão do Gmail.</p>' +
      (LOCAL ? '<p class="em-cartaz-nota"><button type="button" class="em-botao-leve" data-em-acao="demo">Ver com e-mails de demonstração</button></p>' : '')
    );
  }

  let previaLocal = false;
  function cartazConstrucao() {
    mostrarCartaz(
      '<h2>E-mail em construção</h2>' +
      '<p>Esta área está sendo preparada e ficará disponível aqui em breve.</p>' +
      (LOCAL ? '<p class="em-cartaz-nota"><button type="button" class="em-botao-leve" data-em-acao="previa">Ver a prévia (só neste computador)</button></p>' : '')
    );
  }

  /* ------------------------------------------------------------ início */
  function iniciar() {
    if (!CONFIG.liberado && !previaLocal) { cartazConstrucao(); return; }
    if (estado.demo) { comecar(); return; }
    if (!clientId()) { cartazLigar(); return; }
    recuperarToken();
    if (tokenValido()) { comecar(); return; }
    cartazEntrar();
  }
  async function comecar() {
    mostrarApp();
    marcarPasta();
    try {
      if (!estado.contaCarregada) await carregarConta();
      await Promise.all([carregarLista(false), contarNaoLidas()]);
    } catch (e) { falhou(e); }
  }
  async function carregarConta() {
    const perfil = await api('/profile');
    estado.conta = perfil.emailAddress || '';
    if (!estado.demo) guardado.gravar('wfaEmailConta', estado.conta);
    let lista = [];
    try {
      const r = await api('/settings/sendAs');
      lista = (r.sendAs || [])
        .filter((x) => x.isPrimary || x.verificationStatus === 'accepted')
        .map((x) => ({ email: x.sendAsEmail, nome: x.displayName || '', padrao: Boolean(x.isDefault) }));
    } catch (e) { if (e.semSessao) throw e; }
    if (!lista.length) lista = [{ email: estado.conta, nome: '', padrao: true }];
    // o endereço do domínio vem primeiro: é ele que os clientes veem
    const doDominio = (r) => minusculo(r.email).endsWith('@' + CONFIG.dominio) ? 1 : 0;
    lista.sort((a, b) => (doDominio(b) - doDominio(a)) || (Number(b.padrao) - Number(a.padrao)));
    estado.remetentes = lista;
    estado.contaCarregada = true;
    $('#emConta', raiz).textContent = lista[0].email + (estado.demo ? ' · demonstração' : '');
  }
  async function contarNaoLidas() {
    try {
      const l = await api('/labels/INBOX');
      estado.naoLidas = Number(l.threadsUnread || 0);
    } catch (e) { if (e.semSessao) mostrarSessao(true); return; }
    desenharContador();
  }
  function desenharContador() {
    const n = estado.naoLidas;
    const meta = document.getElementById('emailNaoLidas');
    if (meta) { meta.textContent = n > 99 ? '99+' : String(n); meta.hidden = !n; }
    const naPasta = raiz && $('[data-em-pasta="entrada"] b', raiz);
    if (naPasta) naPasta.textContent = n ? String(n) : '';
  }

  /* ------------------------------------------------------------ lista */
  let pedidoDaLista = 0;
  async function carregarLista(mais, silencioso) {
    const meu = ++pedidoDaLista;
    const pasta = pastaAtual();
    const q = new URLSearchParams({ maxResults: String(POR_PAGINA) });
    if (pasta.label) q.append('labelIds', pasta.label);
    if (pasta.lixo) q.set('includeSpamTrash', 'true');
    if (estado.busca) q.set('q', estado.busca);
    if (mais && estado.proxima) q.set('pageToken', estado.proxima);
    if (!mais && !silencioso) $('#emLista', raiz).innerHTML = '<p class="em-carregando">Carregando…</p>';
    const r = await api('/threads?' + q.toString());
    const ids = (r.threads || []).map((t) => t.id);
    const conversas = await emLotes(ids, 6, (id) => api('/threads/' + encodeURIComponent(id) + '?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Cc&metadataHeaders=Subject'));
    if (meu !== pedidoDaLista) return;
    const resumos = conversas.filter(Boolean).map(resumir);
    estado.lista = mais ? estado.lista.concat(resumos) : resumos;
    estado.proxima = r.nextPageToken || null;
    desenharLista();
  }
  function lembrarContato(a) {
    if (!a || !emailValido(a.email)) return;
    const chave = minusculo(a.email);
    if (meusEnderecos().has(chave)) return;
    if (!estado.contatos.has(chave) || (a.nome && !estado.contatos.get(chave).nome)) estado.contatos.set(chave, a);
  }
  function resumir(t) {
    const msgs = t.messages || [];
    const primeira = msgs[0] || {}, ultima = msgs[msgs.length - 1] || {};
    const temRotulo = (m, r) => (m.labelIds || []).indexOf(r) !== -1;
    const recebidas = msgs.filter((m) => !temRotulo(m, 'SENT'));
    msgs.forEach((m) => ['From', 'To', 'Cc'].forEach((h) => enderecos(cabecalho(m, h)).forEach(lembrarContato)));
    let quem;
    if (estado.pasta === 'enviados' || !recebidas.length) {
      const enviadas = msgs.filter((m) => temRotulo(m, 'SENT'));
      const base = enviadas[enviadas.length - 1] || ultima;
      quem = 'Para: ' + (enderecos(cabecalho(base, 'To')).map(nomeCurto).join(', ') || '(sem destinatário)');
    } else {
      const nomes = [];
      recebidas.forEach((m) => { const n = nomeCurto(enderecos(cabecalho(m, 'From'))[0]); if (n && nomes.indexOf(n) === -1) nomes.push(n); });
      quem = nomes.slice(-3).join(', ');
    }
    return {
      id: t.id,
      quem: quem,
      quantas: msgs.length,
      assunto: cabecalho(primeira, 'Subject') || '(sem assunto)',
      trecho: desfazerEntidades(ultima.snippet || ''),
      data: Number(ultima.internalDate || 0),
      naoLida: msgs.some((m) => temRotulo(m, 'UNREAD')),
      estrela: msgs.some((m) => temRotulo(m, 'STARRED')),
      anexo: msgs.some((m) => m.payload && /multipart\/mixed/i.test(m.payload.mimeType || ''))
    };
  }
  function desenharLista() {
    const caixa = $('#emLista', raiz);
    if (!estado.lista.length) {
      caixa.innerHTML = '<p class="em-vazio">' + (estado.busca ? 'Nenhum e-mail encontrado para “' + esc(estado.busca) + '”.' : 'Nenhuma mensagem aqui.') + '</p>';
      return;
    }
    const aberta = estado.aberta && estado.aberta.id;
    caixa.innerHTML = (estado.busca ? '<p class="em-busca-resumo">Resultado da busca por “' + esc(estado.busca) + '” <button type="button" data-em-acao="limpar-busca">Limpar</button></p>' : '') +
      '<ul class="em-itens">' + estado.lista.map((c) =>
        '<li><button type="button" class="em-item' + (c.naoLida ? ' nao-lida' : '') + (aberta === c.id ? ' ativa' : '') + '" data-em-abrir="' + esc(c.id) + '">' +
          '<span class="em-item-linha"><span class="em-item-quem">' + esc(c.quem) + (c.quantas > 1 ? ' <i>' + c.quantas + '</i>' : '') + '</span><time>' + esc(dataCurta(c.data)) + '</time></span>' +
          '<span class="em-item-assunto">' + (c.estrela ? '<span class="em-estrela-mini" title="Com estrela">★</span>' : '') + '<span>' + esc(c.assunto) + '</span>' + (c.anexo ? icone('clip', 'em-item-clip') : '') + '</span>' +
          '<span class="em-item-trecho">' + esc(c.trecho) + '</span>' +
        '</button></li>').join('') + '</ul>' +
      (estado.proxima ? '<button type="button" class="em-mais" data-em-acao="mais">Carregar mais</button>' : '');
  }
  function marcarPasta() {
    raiz.querySelectorAll('[data-em-pasta]').forEach((b) => {
      const ativa = b.getAttribute('data-em-pasta') === estado.pasta && !estado.busca;
      b.classList.toggle('ativa', ativa);
      b.setAttribute('aria-current', ativa ? 'true' : 'false');
    });
    desenharContador();
  }
  function leitorVazio() {
    estado.aberta = null;
    raiz.classList.remove('lendo');
    $('#emLeitor', raiz).innerHTML = '<div class="em-leitor-vazio">' + icone('envelope') + '<p>Escolha uma mensagem para ler.</p></div>';
  }
  function trocarPasta(id) {
    estado.pasta = id;
    estado.busca = '';
    $('#emBusca', raiz).value = '';
    estado.proxima = null;
    marcarPasta();
    leitorVazio();
    return carregarLista(false);
  }
  function buscar(termo) {
    estado.busca = termo;
    estado.proxima = null;
    marcarPasta();
    leitorVazio();
    return carregarLista(false).catch(falhou);
  }

  /* ------------------------------------------------------------ leitura */
  function partesDa(payload) {
    const todas = [];
    (function andar(p) { if (!p) return; todas.push(p); (p.parts || []).forEach(andar); }(payload));
    return todas;
  }
  const cabecalhoDaParte = (p, nome) => cabecalhoDe(p.headers, nome);
  function charsetDa(p) {
    const m = /charset="?([^";\s]+)"?/i.exec(cabecalhoDaParte(p, 'Content-Type'));
    return m ? m[1] : 'utf-8';
  }
  function conteudoDa(m) {
    const partes = partesDa(m.payload);
    const comDados = (p) => p.body && (p.body.data || p.body.attachmentId);
    const ehAnexo = (p) => Boolean(p.filename) || /^attachment/i.test(cabecalhoDaParte(p, 'Content-Disposition'));
    const html = partes.find((p) => p.mimeType === 'text/html' && !ehAnexo(p) && p.body && p.body.data);
    const texto = partes.find((p) => p.mimeType === 'text/plain' && !ehAnexo(p) && p.body && p.body.data);
    const corpoHtml = html ? decodificarParte(html.body.data, charsetDa(html)) : null;
    const embutidas = partes.filter((p) => comDados(p) && /^image\//i.test(p.mimeType || '') && cabecalhoDaParte(p, 'Content-ID'));
    const citadas = new Set(embutidas.filter((p) => corpoHtml && corpoHtml.indexOf('cid:' + cabecalhoDaParte(p, 'Content-ID').replace(/^<|>$/g, '')) !== -1));
    return {
      html: corpoHtml,
      texto: texto ? decodificarParte(texto.body.data, charsetDa(texto)) : null,
      embutidas: Array.from(citadas),
      anexos: partes.filter((p) => comDados(p) && ehAnexo(p) && p.filename && !citadas.has(p))
    };
  }
  async function dadosDaParte(msgId, parte) {
    if (parte.body.data) return parte.body.data;
    const r = await api('/messages/' + encodeURIComponent(msgId) + '/attachments/' + encodeURIComponent(parte.body.attachmentId));
    return r.data;
  }

  const CSS_DO_EMAIL = 'html{background:#fff}body{margin:0;padding:2px 2px 10px;font:14px/1.6 Arial,Helvetica,sans-serif;color:#102331;overflow-wrap:anywhere}' +
    'img{max-width:100%;height:auto}pre{white-space:pre-wrap}a{color:#205e8a}' +
    'blockquote{margin:0 0 0 .8ex;padding-left:1ex;border-left:2px solid #d7dce0;color:#5c6c77}';
  /* O HTML do e-mail é aberto como documento inerte, limpo do que pode agir
     (scripts, formulários, quadros), e mostrado num quadro isolado que não roda
     nada. Imagens de fora ficam ocultas até a pessoa pedir: elas avisam ao
     remetente que o e-mail foi aberto. */
  function limparHtml(html, liberarImagens) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,noscript,iframe,frame,frameset,object,embed,applet,base,meta,link,form,input,button,select,textarea').forEach((n) => n.remove());
    let ocultas = 0;
    doc.querySelectorAll('*').forEach((el) => {
      Array.from(el.attributes).forEach((a) => {
        const nome = a.name.toLowerCase();
        if (nome.indexOf('on') === 0 || nome === 'srcdoc' || nome === 'formaction') el.removeAttribute(a.name);
        else if (/^(href|src|xlink:href|action|background|poster)$/.test(nome) && /^\s*(javascript|vbscript|data:text\/html)/i.test(a.value)) el.removeAttribute(a.name);
      });
    });
    doc.querySelectorAll('a[href]').forEach((a) => { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); });
    if (!liberarImagens) {
      doc.querySelectorAll('img').forEach((img) => {
        const src = img.getAttribute('src') || '';
        if (/^\s*(https?:)?\/\//i.test(src)) { img.removeAttribute('src'); img.removeAttribute('srcset'); img.setAttribute('alt', img.getAttribute('alt') || ''); ocultas++; }
      });
      if (/url\(\s*['"]?\s*(https?:)?\/\//i.test(html) || doc.querySelector('[background^="http"]')) ocultas++;
    }
    const politica = "default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:" + (liberarImagens ? ' https: http:' : '') + '; font-src data:' + (liberarImagens ? ' https:' : '') + '; media-src data: blob:';
    return {
      ocultas: ocultas,
      html: '<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + politica + '"><base target="_blank"><style>' + CSS_DO_EMAIL + '</style>' + doc.head.innerHTML + '</head><body>' + doc.body.innerHTML + '</body></html>'
    };
  }
  function textoComLinks(texto) {
    return esc(texto).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
  }

  async function abrirConversa(id) {
    estado.aberta = { id: id, messages: [] };
    raiz.querySelectorAll('.em-item.ativa').forEach((b) => b.classList.remove('ativa'));
    const botao = raiz.querySelector('[data-em-abrir="' + CSS.escape(id) + '"]');
    if (botao) botao.classList.add('ativa');
    raiz.classList.add('lendo');
    $('#emLeitor', raiz).innerHTML = '<p class="em-carregando">Abrindo…</p>';
    const t = await api('/threads/' + encodeURIComponent(id) + '?format=full');
    if (!estado.aberta || estado.aberta.id !== id) return;
    estado.aberta = t;
    desenharConversa();
    const temNaoLida = (t.messages || []).some((m) => (m.labelIds || []).indexOf('UNREAD') !== -1);
    if (temNaoLida) {
      api('/threads/' + encodeURIComponent(id) + '/modify', { json: { removeLabelIds: ['UNREAD'] } }).then(() => {
        (t.messages || []).forEach((m) => { m.labelIds = (m.labelIds || []).filter((l) => l !== 'UNREAD'); });
        const item = estado.lista.find((c) => c.id === id);
        if (item) item.naoLida = false;
        if (botao) botao.classList.remove('nao-lida');
        estado.naoLidas = Math.max(0, estado.naoLidas - 1);
        desenharContador();
        contarNaoLidas();
      }).catch(falhou);
    }
  }
  function rotulosDa(t) {
    const todos = new Set();
    (t.messages || []).forEach((m) => (m.labelIds || []).forEach((l) => todos.add(l)));
    return todos;
  }
  function desenharConversa() {
    const t = estado.aberta;
    const msgs = t.messages || [];
    if (!msgs.length) { leitorVazio(); return; }
    const rotulos = rotulosDa(t);
    const tudoNaLixeira = msgs.every((m) => (m.labelIds || []).indexOf('TRASH') !== -1);
    const noSpam = rotulos.has('SPAM');
    const naEntrada = rotulos.has('INBOX');
    const comEstrela = rotulos.has('STARRED');
    const botao = (acao, nome, rotulo, extra) => '<button type="button" class="em-icone' + (extra || '') + '" data-em-acao="' + acao + '" title="' + rotulo + '" aria-label="' + rotulo + '">' + icone(nome) + '</button>';
    const barra = [
      '<button type="button" class="em-icone em-voltar" data-em-acao="voltar" title="Voltar à lista" aria-label="Voltar à lista">' + icone('voltar') + '</button>',
      tudoNaLixeira ? botao('restaurar', 'restaurar', 'Tirar da lixeira')
        : noSpam ? botao('nao-spam', 'entrada', 'Não é spam')
        : naEntrada ? botao('arquivar', 'arquivar', 'Arquivar') : botao('para-entrada', 'entrada', 'Mover para a caixa de entrada'),
      tudoNaLixeira ? '' : botao('excluir', 'lixeira', 'Mover para a lixeira'),
      tudoNaLixeira || noSpam ? '' : botao('spam', 'spam', 'Marcar como spam'),
      botao('nao-lida', 'naoLida', 'Marcar como não lida'),
      botao('estrela', 'estrela', comEstrela ? 'Tirar a estrela' : 'Marcar com estrela', comEstrela ? ' com-estrela' : '')
    ].join('');
    const ultima = msgs.length - 1;
    $('#emLeitor', raiz).innerHTML =
      '<div class="em-leitor-barra">' + barra + '</div>' +
      '<div class="em-leitor-rolagem">' +
        '<h2 class="em-assunto">' + esc(cabecalho(msgs[0], 'Subject') || '(sem assunto)') + '</h2>' +
        (noSpam ? '<p class="em-alerta">Esta conversa está no spam. Cuidado com links e anexos.</p>' : '') +
        '<div class="em-msgs">' + msgs.map((m, i) => cartaoDaMensagem(m, i === ultima || (m.labelIds || []).indexOf('UNREAD') !== -1)).join('') + '</div>' +
        (tudoNaLixeira ? '' : '<div class="em-responder">' +
          '<button type="button" class="em-botao-leve" data-em-acao="responder">' + icone('responder') + 'Responder</button>' +
          '<button type="button" class="em-botao-leve" data-em-acao="responder-todos">' + icone('todos') + 'Responder a todos</button>' +
          '<button type="button" class="em-botao-leve" data-em-acao="encaminhar">' + icone('encaminhar') + 'Encaminhar</button>' +
        '</div>') +
      '</div>';
    raiz.querySelectorAll('.em-msg.aberta').forEach(pintarCorpo);
  }
  const CORES = ['#205e8a', '#8a5a20', '#2f7a4f', '#7a2f5c', '#4f4f8a', '#8a2f2f', '#2f6f7a'];
  function avatar(a) {
    const nome = nomeCurto(a) || '?';
    const partes = nome.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/);
    const iniciais = ((partes[0] || '?')[0] + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
    let h = 0; for (const c of minusculo(a && a.email)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return '<span class="em-avatar" style="background:' + CORES[h % CORES.length] + '" aria-hidden="true">' + esc(iniciais) + '</span>';
  }
  function cartaoDaMensagem(m, aberta) {
    const de = enderecos(cabecalho(m, 'From'))[0] || { nome: '', email: '' };
    const para = enderecos(cabecalho(m, 'To')).concat(enderecos(cabecalho(m, 'Cc')));
    const meus = meusEnderecos();
    const nomesPara = para.map((a) => (meus.has(minusculo(a.email)) ? 'mim' : nomeCurto(a))).join(', ');
    const conteudo = aberta ? conteudoDa(m) : null;
    return '<article class="em-msg' + (aberta ? ' aberta' : '') + '" data-em-msg="' + esc(m.id) + '">' +
      '<header class="em-msg-cabeca" data-em-acao="alternar" data-id="' + esc(m.id) + '">' + avatar(de) +
        '<div class="em-msg-quem"><b>' + esc(de.nome || de.email) + '</b>' + (de.nome ? ' <small>' + esc(de.email) + '</small>' : '') +
          '<span class="em-msg-para">' + (nomesPara ? 'para ' + esc(nomesPara) : '') + '</span>' +
          '<span class="em-msg-trecho">' + esc(desfazerEntidades(m.snippet || '')) + '</span></div>' +
        '<time datetime="' + new Date(Number(m.internalDate)).toISOString() + '">' + esc(dataLonga(m.internalDate)) + '</time>' +
      '</header>' +
      '<div class="em-msg-corpo"></div>' +
      (conteudo && conteudo.anexos.length ? '<ul class="em-anexos">' + conteudo.anexos.map((p) =>
        '<li><button type="button" class="em-anexo" data-em-acao="anexo" data-msg="' + esc(m.id) + '" data-parte="' + esc(p.partId) + '" title="Abrir ' + esc(p.filename) + '">' + icone('clip') +
          '<span><b>' + esc(p.filename) + '</b><small>' + esc(tamanho(p.body.size || 0)) + '</small></span></button>' +
          '<button type="button" class="em-icone em-anexo-baixar" data-em-acao="baixar" data-msg="' + esc(m.id) + '" data-parte="' + esc(p.partId) + '" title="Baixar" aria-label="Baixar ' + esc(p.filename) + '">' + icone('baixar') + '</button></li>').join('') + '</ul>' : '') +
    '</article>';
  }
  function mensagemPorId(id) { return ((estado.aberta && estado.aberta.messages) || []).find((m) => m.id === id); }
  async function pintarCorpo(cartao) {
    const alvo = cartao.querySelector('.em-msg-corpo');
    if (!alvo || alvo.dataset.pronto) return;
    alvo.dataset.pronto = '1';
    const m = mensagemPorId(cartao.getAttribute('data-em-msg'));
    if (!m) return;
    const c = conteudoDa(m);
    if (!c.html) { alvo.innerHTML = '<div class="em-texto">' + textoComLinks(c.texto || m.snippet || '') + '</div>'; return; }
    let html = c.html;
    // imagens que vêm dentro do próprio e-mail (cid:)
    for (const p of c.embutidas) {
      try {
        const dados = await dadosDaParte(m.id, p);
        const cid = cabecalhoDaParte(p, 'Content-ID').replace(/^<|>$/g, '');
        html = html.split('cid:' + cid).join('data:' + p.mimeType + ';base64,' + bytesParaB64(b64urlParaBytes(dados)));
      } catch (e) { if (e.semSessao) { falhou(e); return; } }
    }
    const pronto = limparHtml(html, estado.imagensLiberadas.has(m.id));
    const quadro = document.createElement('iframe');
    quadro.className = 'em-quadro';
    quadro.title = 'Conteúdo do e-mail';
    quadro.setAttribute('sandbox', 'allow-same-origin allow-popups allow-popups-to-escape-sandbox');
    quadro.setAttribute('referrerpolicy', 'no-referrer');
    quadro.addEventListener('load', () => {
      ajustarAltura(quadro);
      try { new ResizeObserver(() => ajustarAltura(quadro)).observe(quadro.contentDocument.body); } catch (e) { /* sem observador */ }
    });
    quadro.srcdoc = pronto.html;
    alvo.innerHTML = pronto.ocultas ? '<p class="em-imagens">Imagens de fora ocultas para proteger sua privacidade. <button type="button" data-em-acao="imagens" data-id="' + esc(m.id) + '">Mostrar imagens</button></p>' : '';
    alvo.appendChild(quadro);
  }
  function ajustarAltura(quadro) {
    try {
      const d = quadro.contentDocument;
      const altura = Math.min(Math.max(d.body.scrollHeight, d.body.offsetHeight) + 6, 30000);
      if (Math.abs((parseInt(quadro.style.height, 10) || 0) - altura) > 2) quadro.style.height = altura + 'px';
    } catch (e) { /* ignora */ }
  }

  async function abrirAnexo(botao, baixar) {
    const m = mensagemPorId(botao.getAttribute('data-msg'));
    const parte = m && partesDa(m.payload).find((p) => p.partId === botao.getAttribute('data-parte'));
    if (!parte) return;
    const visualizavel = !baixar && /^(application\/pdf|image\/(png|jpe?g|gif|webp))$/i.test(parte.mimeType || '');
    // a janela abre já no clique, senão o navegador a bloqueia
    const janela = visualizavel ? window.open('', '_blank') : null;
    if (janela) janela.document.write('<p style="font:14px Arial,sans-serif;padding:20px">Abrindo ' + esc(parte.filename) + '…</p>');
    try {
      const dados = await dadosDaParte(m.id, parte);
      const url = URL.createObjectURL(new Blob([b64urlParaBytes(dados)], { type: parte.mimeType || 'application/octet-stream' }));
      if (janela) { janela.location.href = url; } else {
        const a = document.createElement('a');
        a.href = url; a.download = parte.filename || 'anexo';
        document.body.appendChild(a); a.click(); a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (e) { if (janela) janela.close(); throw e; }
  }

  /* ------------------------------------------------------------ ações na conversa */
  function tirarDaLista(id) {
    estado.lista = estado.lista.filter((c) => c.id !== id);
    desenharLista();
    leitorVazio();
  }
  async function modificar(corpo, texto, saiDaPasta, desfazerCorpo) {
    const id = estado.aberta.id;
    await api('/threads/' + encodeURIComponent(id) + '/modify', { json: corpo });
    if (saiDaPasta) tirarDaLista(id); else { await recarregarAberta(); }
    contarNaoLidas();
    aviso(texto, false, desfazerCorpo ? async () => {
      await api('/threads/' + encodeURIComponent(id) + '/modify', { json: desfazerCorpo });
      await carregarLista(false, true);
      contarNaoLidas();
    } : null);
  }
  async function recarregarAberta() {
    if (!estado.aberta) return;
    const t = await api('/threads/' + encodeURIComponent(estado.aberta.id) + '?format=full');
    estado.aberta = t;
    desenharConversa();
    const item = estado.lista.find((c) => c.id === t.id);
    if (item) {
      const novo = resumir({ id: t.id, messages: t.messages });
      Object.assign(item, novo);
      desenharLista();
    }
  }
  const ACOES_DA_CONVERSA = {
    arquivar: () => modificar({ removeLabelIds: ['INBOX'] }, 'Conversa arquivada.', estado.pasta === 'entrada', { addLabelIds: ['INBOX'] }),
    'para-entrada': () => modificar({ addLabelIds: ['INBOX'] }, 'Conversa movida para a caixa de entrada.', false),
    spam: () => modificar({ addLabelIds: ['SPAM'], removeLabelIds: ['INBOX'] }, 'Conversa marcada como spam.', true, { removeLabelIds: ['SPAM'], addLabelIds: ['INBOX'] }),
    'nao-spam': () => modificar({ removeLabelIds: ['SPAM'], addLabelIds: ['INBOX'] }, 'Conversa devolvida à caixa de entrada.', estado.pasta === 'spam'),
    'nao-lida': async () => {
      const id = estado.aberta.id;
      await api('/threads/' + encodeURIComponent(id) + '/modify', { json: { addLabelIds: ['UNREAD'] } });
      const item = estado.lista.find((c) => c.id === id);
      if (item) item.naoLida = true;
      desenharLista();
      leitorVazio();
      contarNaoLidas();
    },
    estrela: async () => {
      const msgs = estado.aberta.messages || [];
      if (rotulosDa(estado.aberta).has('STARRED')) await api('/threads/' + encodeURIComponent(estado.aberta.id) + '/modify', { json: { removeLabelIds: ['STARRED'] } });
      else await api('/messages/' + encodeURIComponent(msgs[msgs.length - 1].id) + '/modify', { json: { addLabelIds: ['STARRED'] } });
      if (estado.pasta === 'estrela' && rotulosDa(estado.aberta).has('STARRED')) { tirarDaLista(estado.aberta.id); return; }
      await recarregarAberta();
    },
    excluir: async () => {
      const id = estado.aberta.id;
      await api('/threads/' + encodeURIComponent(id) + '/trash', { method: 'POST' });
      tirarDaLista(id);
      contarNaoLidas();
      aviso('Conversa movida para a lixeira. Ela fica lá por 30 dias.', false, async () => {
        await api('/threads/' + encodeURIComponent(id) + '/untrash', { method: 'POST' });
        await carregarLista(false, true);
      });
    },
    restaurar: async () => {
      const id = estado.aberta.id;
      await api('/threads/' + encodeURIComponent(id) + '/untrash', { method: 'POST' });
      tirarDaLista(id);
      aviso('Conversa tirada da lixeira.');
    }
  };

  /* ------------------------------------------------------------ escrever */
  let escrita = null;   // { modo, threadId, inReplyTo, references, citacaoHtml, citacaoTexto, arquivos:[File], originais:[{msgId, parte}] }
  function preencherRemetentes(preferido) {
    const sel = $('#emDe', raiz);
    sel.innerHTML = estado.remetentes.map((r, i) => '<option value="' + i + '">' + esc(r.nome ? r.nome + ' <' + r.email + '>' : r.email) + '</option>').join('');
    const i = preferido ? estado.remetentes.findIndex((r) => minusculo(r.email) === minusculo(preferido)) : 0;
    sel.value = String(i >= 0 ? i : 0);
    $('#emCampoDe', raiz).hidden = estado.remetentes.length < 2;
  }
  function preencherContatos() {
    $('#emContatos', raiz).innerHTML = Array.from(estado.contatos.values()).slice(0, 400).map((a) =>
      '<option value="' + esc(a.email) + '">' + esc(a.nome || '') + '</option>').join('');
  }
  function assinaturaHtml() {
    const s = (guardado.ler('wfaEmailAssinatura') || '').trim();
    return s ? '<br><div class="em-assinatura">--<br>' + esc(s).replace(/\n/g, '<br>') + '</div>' : '';
  }
  const listaDeEnderecos = (lista) => lista.map((a) => a.email).join(', ');
  function abrirEscrita(modo, msgBase) {
    const rascunho = modo === 'novo' ? lerRascunho() : null;
    escrita = { modo: modo, threadId: null, inReplyTo: '', references: '', citacaoHtml: '', citacaoTexto: '', arquivos: [], originais: [] };
    let para = [], cc = [], assunto = '', preferido = '', titulo = 'Nova mensagem';
    if (msgBase) {
      const meus = meusEnderecos();
      const de = enderecos(cabecalho(msgBase, 'From'))[0] || { nome: '', email: '' };
      const paraOriginal = enderecos(cabecalho(msgBase, 'To'));
      const ccOriginal = enderecos(cabecalho(msgBase, 'Cc'));
      const enviadaPorMim = meus.has(minusculo(de.email));
      preferido = (paraOriginal.concat(ccOriginal).find((a) => meus.has(minusculo(a.email))) || {}).email || (enviadaPorMim ? de.email : '');
      const assuntoOriginal = cabecalho(msgBase, 'Subject') || '';
      const conteudo = conteudoDa(msgBase);
      const dataOriginal = dataLonga(msgBase.internalDate);
      const quem = de.nome ? de.nome + ' <' + de.email + '>' : de.email;
      const corpoOriginal = conteudo.html ? corpoLimpoParaCitar(conteudo.html) : esc(conteudo.texto || '').replace(/\n/g, '<br>');
      const textoOriginal = conteudo.texto || textoDeHtml(conteudo.html || '');
      if (modo === 'encaminhar') {
        titulo = 'Encaminhar';
        assunto = /^(enc|fwd?):/i.test(assuntoOriginal) ? assuntoOriginal : 'Enc: ' + assuntoOriginal;
        escrita.citacaoHtml = '<br><div>---------- Mensagem encaminhada ----------<br>De: ' + esc(quem) + '<br>Data: ' + esc(dataOriginal) + '<br>Assunto: ' + esc(assuntoOriginal) +
          '<br>Para: ' + esc(cabecalho(msgBase, 'To')) + '<br><br>' + corpoOriginal + '</div>';
        escrita.citacaoTexto = '\n\n---------- Mensagem encaminhada ----------\nDe: ' + quem + '\nData: ' + dataOriginal + '\nAssunto: ' + assuntoOriginal + '\n\n' + textoOriginal;
        escrita.originais = conteudo.anexos.map((p) => ({ msgId: msgBase.id, parte: p }));
      } else {
        titulo = modo === 'todos' ? 'Responder a todos' : 'Responder';
        const responderPara = enderecos(cabecalho(msgBase, 'Reply-To'));
        para = enviadaPorMim ? paraOriginal : (responderPara.length ? responderPara : [de]);
        if (modo === 'todos') {
          const ja = new Set(para.map((a) => minusculo(a.email)));
          cc = paraOriginal.concat(ccOriginal).filter((a) => !meus.has(minusculo(a.email)) && !ja.has(minusculo(a.email)) && ja.add(minusculo(a.email)));
        }
        assunto = /^(re|res):/i.test(assuntoOriginal) ? assuntoOriginal : 'Re: ' + assuntoOriginal;
        escrita.threadId = msgBase.threadId;
        const idOriginal = cabecalho(msgBase, 'Message-ID') || cabecalho(msgBase, 'Message-Id');
        escrita.inReplyTo = idOriginal;
        escrita.references = ((cabecalho(msgBase, 'References') || '') + ' ' + idOriginal).trim();
        escrita.citacaoHtml = '<br><div class="gmail_quote">Em ' + esc(dataOriginal) + ', ' + esc(quem) + ' escreveu:<br><blockquote style="margin:0 0 0 .8ex;border-left:1px solid #ccc;padding-left:1ex">' + corpoOriginal + '</blockquote></div>';
        escrita.citacaoTexto = '\n\nEm ' + dataOriginal + ', ' + quem + ' escreveu:\n' + textoOriginal.split('\n').map((l) => '> ' + l).join('\n');
      }
    }
    $('#emEscritaTitulo', raiz).textContent = titulo;
    preencherRemetentes(rascunho ? rascunho.de : preferido);
    preencherContatos();
    $('#emPara', raiz).value = rascunho ? rascunho.para : listaDeEnderecos(para);
    $('#emCc', raiz).value = rascunho ? rascunho.cc : listaDeEnderecos(cc);
    $('#emCco', raiz).value = rascunho ? rascunho.cco : '';
    const mostrarCc = Boolean($('#emCc', raiz).value || $('#emCco', raiz).value);
    raiz.querySelectorAll('.em-cc').forEach((c) => { c.hidden = !mostrarCc; });
    $('[data-em-acao="mostrar-cc"]', raiz).hidden = mostrarCc;
    $('#emAssunto', raiz).value = rascunho ? rascunho.assunto : assunto;
    $('#emEditor', raiz).innerHTML = rascunho ? rascunho.html : '<div><br></div>' + assinaturaHtml();
    const citacao = $('#emCitacao', raiz);
    citacao.hidden = !msgBase;
    citacao.innerHTML = modo === 'encaminhar' ? 'O conteúdo da mensagem original' + (escrita.originais.length ? ' e os anexos dela vão' : ' vai') + ' junto, abaixo do seu texto.'
      : '<label><input type="checkbox" id="emIncluirCitacao" checked> Incluir a mensagem anterior, citada abaixo do seu texto</label>';
    desenharAnexosDaEscrita();
    $('#emEscritaAviso', raiz).textContent = rascunho ? 'Rascunho recuperado.' : '';
    $('#emEnviar', raiz).disabled = false;
    $('#emEnviar', raiz).textContent = 'Enviar';
    $('#emEscrita', raiz).hidden = false;
    document.body.classList.add('em-escrevendo');
    setTimeout(() => {
      if (!$('#emPara', raiz).value) $('#emPara', raiz).focus();
      else { const ed = $('#emEditor', raiz); ed.focus(); const sel = window.getSelection(); sel.selectAllChildren(ed.firstChild || ed); sel.collapseToStart(); }
    }, 30);
  }
  function corpoLimpoParaCitar(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,noscript,iframe,frame,object,embed,applet,base,meta,link,form,input,button,select,textarea,style,title').forEach((n) => n.remove());
    doc.querySelectorAll('*').forEach((el) => Array.from(el.attributes).forEach((a) => {
      if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && /^\s*(javascript|vbscript|data:text\/html)/i.test(a.value))) el.removeAttribute(a.name);
    }));
    return doc.body.innerHTML;
  }
  function textoDeHtml(html) {
    const doc = new DOMParser().parseFromString(String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li|h\d)>/gi, '\n'), 'text/html');
    return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  }
  function desenharAnexosDaEscrita() {
    const lista = $('#emAnexosEscrita', raiz);
    const itens = escrita.originais.map((o, i) => '<li>' + icone('clip') + '<span>' + esc(o.parte.filename) + ' <small>' + esc(tamanho(o.parte.body.size || 0)) + '</small></span><button type="button" class="em-icone" data-em-acao="tirar-original" data-i="' + i + '" aria-label="Tirar ' + esc(o.parte.filename) + '">' + icone('fechar') + '</button></li>')
      .concat(escrita.arquivos.map((f, i) => '<li>' + icone('clip') + '<span>' + esc(f.name) + ' <small>' + esc(tamanho(f.size)) + '</small></span><button type="button" class="em-icone" data-em-acao="tirar-arquivo" data-i="' + i + '" aria-label="Tirar ' + esc(f.name) + '">' + icone('fechar') + '</button></li>'));
    lista.innerHTML = itens.join('');
    const total = totalDosAnexos();
    $('#emEscritaAviso', raiz).textContent = total > LIMITE_ANEXOS ? 'Anexos com ' + tamanho(total) + ': acima de 10 MB o envio pode falhar.' : '';
  }
  const totalDosAnexos = () => escrita.arquivos.reduce((s, f) => s + f.size, 0) + escrita.originais.reduce((s, o) => s + (o.parte.body.size || 0), 0);
  function adicionarArquivos(lista) {
    if (!escrita) return;
    Array.from(lista || []).forEach((f) => escrita.arquivos.push(f));
    desenharAnexosDaEscrita();
  }
  function temConteudo() {
    const ed = $('#emEditor', raiz);
    const texto = (ed.innerText || '').replace(/--[\s\S]*$/, '').trim();
    return Boolean(texto || $('#emPara', raiz).value.trim() || $('#emAssunto', raiz).value.trim() || escrita.arquivos.length);
  }
  async function fecharEscrita(semPerguntar) {
    if (!escrita) return;
    if (!semPerguntar && temConteudo() && escrita.modo !== 'novo') {
      const ok = window.wfaConfirmar ? await window.wfaConfirmar('O que você escreveu será perdido.', 'Descartar a resposta?', 'Descartar') : window.confirm('Descartar a resposta?');
      if (!ok) return;
    }
    $('#emEscrita', raiz).hidden = true;
    document.body.classList.remove('em-escrevendo');
    escrita = null;
  }
  /* o rascunho de uma mensagem nova fica guardado neste navegador até ser enviado ou descartado */
  let rascunhoTimer = null;
  function guardarRascunhoLogo() {
    if (!escrita || escrita.modo !== 'novo') return;
    clearTimeout(rascunhoTimer);
    rascunhoTimer = setTimeout(() => {
      if (!escrita) return;
      const r = { de: (estado.remetentes[Number($('#emDe', raiz).value)] || {}).email || '', para: $('#emPara', raiz).value, cc: $('#emCc', raiz).value, cco: $('#emCco', raiz).value, assunto: $('#emAssunto', raiz).value, html: $('#emEditor', raiz).innerHTML };
      guardado.gravar('wfaEmailRascunho', temConteudo() ? JSON.stringify(r) : null);
    }, 600);
  }
  function lerRascunho() { try { return JSON.parse(guardado.ler('wfaEmailRascunho') || 'null'); } catch (e) { return null; } }

  /* Monta a mensagem no formato de e-mail (MIME). Tudo que não é ASCII vai
     codificado, então o texto final é ASCII puro. */
  function codificarCabecalho(texto) {
    if (/^[\x20-\x7e]*$/.test(texto)) return texto;
    const pedacos = [];
    let atual = '', bytes = 0;
    for (const c of texto) {
      const n = new TextEncoder().encode(c).length;
      if (bytes + n > 42) { pedacos.push(atual); atual = ''; bytes = 0; }
      atual += c; bytes += n;
    }
    if (atual) pedacos.push(atual);
    return pedacos.map((p) => '=?UTF-8?B?' + textoParaB64(p) + '?=').join('\r\n ');
  }
  function formatarEndereco(a) {
    if (!a.nome) return a.email;
    const nome = /^[\x20-\x7e]*$/.test(a.nome) ? '"' + a.nome.replace(/["\\]/g, '') + '"' : codificarCabecalho(a.nome);
    return nome + ' <' + a.email + '>';
  }
  function nomeDeArquivo(nome) {
    if (/^[\x20-\x7e]*$/.test(nome)) return 'filename="' + nome.replace(/["\\]/g, '_') + '"';
    return "filename*=UTF-8''" + encodeURIComponent(nome).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  }
  function montarMime(d) {
    const linha = '\r\n';
    const lim = () => 'wfa_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    const cab = [];
    cab.push('From: ' + formatarEndereco(d.de));
    if (d.para.length) cab.push('To: ' + d.para.map(formatarEndereco).join(', '));
    if (d.cc.length) cab.push('Cc: ' + d.cc.map(formatarEndereco).join(', '));
    if (d.cco.length) cab.push('Bcc: ' + d.cco.map(formatarEndereco).join(', '));
    cab.push('Subject: ' + codificarCabecalho(d.assunto));
    if (d.inReplyTo) cab.push('In-Reply-To: ' + d.inReplyTo);
    if (d.references) cab.push('References: ' + d.references);
    cab.push('MIME-Version: 1.0');
    const alt = lim();
    const corpoAlternativo =
      '--' + alt + linha + 'Content-Type: text/plain; charset="UTF-8"' + linha + 'Content-Transfer-Encoding: base64' + linha + linha + quebrarLinhas(textoParaB64(d.texto)) + linha +
      '--' + alt + linha + 'Content-Type: text/html; charset="UTF-8"' + linha + 'Content-Transfer-Encoding: base64' + linha + linha + quebrarLinhas(textoParaB64(d.html)) + linha +
      '--' + alt + '--';
    if (!d.anexos.length) return cab.join(linha) + linha + 'Content-Type: multipart/alternative; boundary="' + alt + '"' + linha + linha + corpoAlternativo + linha;
    const mix = lim();
    let corpo = '--' + mix + linha + 'Content-Type: multipart/alternative; boundary="' + alt + '"' + linha + linha + corpoAlternativo + linha;
    d.anexos.forEach((a) => {
      corpo += '--' + mix + linha +
        'Content-Type: ' + (a.tipo || 'application/octet-stream') + '; name="' + codificarCabecalho(a.nome).replace(/"/g, '') + '"' + linha +
        'Content-Disposition: attachment; ' + nomeDeArquivo(a.nome) + linha +
        'Content-Transfer-Encoding: base64' + linha + linha + quebrarLinhas(a.b64) + linha;
    });
    corpo += '--' + mix + '--' + linha;
    return cab.join(linha) + linha + 'Content-Type: multipart/mixed; boundary="' + mix + '"' + linha + linha + corpo;
  }
  function lerArquivo(arquivo) {
    return new Promise((ok, falha) => {
      const leitor = new FileReader();
      leitor.onload = () => ok(bytesParaB64(new Uint8Array(leitor.result)));
      leitor.onerror = () => falha(new Error('Não foi possível ler o arquivo ' + arquivo.name + '.'));
      leitor.readAsArrayBuffer(arquivo);
    });
  }
  async function enviar(ev) {
    ev.preventDefault();
    if (!escrita) return;
    const avisoEscrita = (t) => { $('#emEscritaAviso', raiz).textContent = t; };
    const para = enderecos($('#emPara', raiz).value), cc = enderecos($('#emCc', raiz).value), cco = enderecos($('#emCco', raiz).value);
    if (!para.length && !cc.length && !cco.length) { avisoEscrita('Coloque pelo menos um destinatário.'); $('#emPara', raiz).focus(); return; }
    const errado = para.concat(cc, cco).find((a) => !emailValido(a.email));
    if (errado) { avisoEscrita('Este endereço não parece certo: ' + errado.email); return; }
    const assunto = $('#emAssunto', raiz).value.trim();
    if (!assunto) {
      const ok = window.wfaConfirmar ? await window.wfaConfirmar('A mensagem vai sem assunto.', 'Enviar sem assunto?', 'Enviar') : window.confirm('Enviar sem assunto?');
      if (!ok) return;
    }
    if (!tokenValido()) {
      try { await entrarNoGoogle(); mostrarSessao(false); } catch (e) { avisoEscrita(e.message); return; }
    }
    const botao = $('#emEnviar', raiz);
    botao.disabled = true;
    botao.textContent = 'Enviando…';
    try {
      const editor = $('#emEditor', raiz);
      const incluir = escrita.modo === 'encaminhar' || ($('#emIncluirCitacao', raiz) && $('#emIncluirCitacao', raiz).checked);
      const html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#102331">' + editor.innerHTML + (incluir ? escrita.citacaoHtml : '') + '</div>';
      const texto = (editor.innerText || '').trim() + (incluir ? escrita.citacaoTexto : '');
      const anexos = [];
      for (const o of escrita.originais) {
        const dados = await dadosDaParte(o.msgId, o.parte);
        anexos.push({ nome: o.parte.filename, tipo: o.parte.mimeType, b64: bytesParaB64(b64urlParaBytes(dados)) });
      }
      for (const f of escrita.arquivos) anexos.push({ nome: f.name, tipo: f.type, b64: await lerArquivo(f) });
      const de = estado.remetentes[Number($('#emDe', raiz).value)] || estado.remetentes[0];
      const mime = montarMime({ de: de, para: para, cc: cc, cco: cco, assunto: assunto, html: html, texto: texto, anexos: anexos, inReplyTo: escrita.inReplyTo, references: escrita.references });
      if (mime.length < 4500000) {
        await api('/messages/send', { json: escrita.threadId ? { raw: paraB64url(btoa(mime)), threadId: escrita.threadId } : { raw: paraB64url(btoa(mime)) } });
      } else {
        const lim = 'wfa_envio_' + Date.now().toString(36);
        const corpo = '--' + lim + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(escrita.threadId ? { threadId: escrita.threadId } : {}) +
          '\r\n--' + lim + '\r\nContent-Type: message/rfc822\r\n\r\n' + mime + '\r\n--' + lim + '--';
        await api(ENVIO_GRANDE, { body: corpo, tipo: 'multipart/related; boundary=' + lim });
      }
      para.concat(cc, cco).forEach(lembrarContato);
      const respondeuAberta = escrita.threadId && estado.aberta && estado.aberta.id === escrita.threadId;
      if (escrita.modo === 'novo') guardado.gravar('wfaEmailRascunho', null);
      await fecharEscrita(true);
      aviso('Mensagem enviada.');
      if (respondeuAberta) recarregarAberta().catch(falhou);
      if (estado.pasta === 'enviados') carregarLista(false, true).catch(falhou);
    } catch (e) {
      botao.disabled = false;
      botao.textContent = 'Enviar';
      if (e.semSessao) { avisoEscrita('Sua sessão do Google terminou. Clique em Enviar de novo para continuar.'); return; }
      avisoEscrita(e.message || 'Não foi possível enviar.');
    }
  }
  function formatar(comando) {
    const editor = $('#emEditor', raiz);
    editor.focus();
    if (comando === 'link') {
      const url = window.prompt('Endereço do link (começando com https://):', 'https://');
      if (!url || !/^(https?:\/\/|mailto:)/i.test(url.trim())) return;
      document.execCommand('createLink', false, url.trim());
      editor.querySelectorAll('a[href]').forEach((a) => { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); });
      return;
    }
    document.execCommand(comando, false, null);
  }

  /* ------------------------------------------------------------ cliques */
  async function aoClicar(ev) {
    const alvo = ev.target.closest('[data-em-acao],[data-em-pasta],[data-em-abrir],[data-em-formato]');
    if (!alvo || !raiz.contains(alvo)) return;
    if (alvo.hasAttribute('data-em-formato')) { ev.preventDefault(); formatar(alvo.getAttribute('data-em-formato')); return; }
    const acao = alvo.getAttribute('data-em-acao');
    // ações que não falam com o Gmail
    if (acao === 'demo') { ligarDemo(); return; }
    if (acao === 'previa') { if (LOCAL) { previaLocal = true; iniciar(); } return; }
    if (acao === 'mostrar-cc') { raiz.querySelectorAll('.em-cc').forEach((c) => { c.hidden = false; }); alvo.hidden = true; $('#emCc', raiz).focus(); return; }
    if (acao === 'fechar-escrita') { fecharEscrita(); return; }
    if (acao === 'descartar') { if (escrita && escrita.modo === 'novo') guardado.gravar('wfaEmailRascunho', null); fecharEscrita(true); aviso('Mensagem descartada.'); return; }
    if (acao === 'tirar-arquivo') { escrita.arquivos.splice(Number(alvo.getAttribute('data-i')), 1); desenharAnexosDaEscrita(); return; }
    if (acao === 'tirar-original') { escrita.originais.splice(Number(alvo.getAttribute('data-i')), 1); desenharAnexosDaEscrita(); return; }
    if (acao === 'voltar') { leitorVazio(); desenharLista(); return; }
    if (acao === 'ajustes') { const painel = $('#emAjustes', raiz); painel.hidden = !painel.hidden; alvo.setAttribute('aria-expanded', String(!painel.hidden)); return; }
    if (acao === 'salvar-assinatura') { guardado.gravar('wfaEmailAssinatura', $('#emAssinatura', raiz).value.trim()); $('#emAjustes', raiz).hidden = true; aviso('Assinatura salva neste navegador.'); return; }
    if (acao === 'alternar') {
      const cartao = alvo.closest('.em-msg');
      if (cartao && !cartao.classList.contains('aberta')) {
        const m = mensagemPorId(cartao.getAttribute('data-em-msg'));
        const novo = document.createElement('div');
        novo.innerHTML = cartaoDaMensagem(m, true);
        cartao.replaceWith(novo.firstChild);
        pintarCorpo(raiz.querySelector('[data-em-msg="' + CSS.escape(m.id) + '"]'));
      } else if (cartao && cartao.parentNode.lastElementChild !== cartao) {
        cartao.classList.remove('aberta');
      }
      return;
    }
    if (acao === 'imagens') {
      estado.imagensLiberadas.add(alvo.getAttribute('data-id'));
      const cartao = alvo.closest('.em-msg');
      const corpo = cartao.querySelector('.em-msg-corpo');
      corpo.innerHTML = ''; delete corpo.dataset.pronto;
      pintarCorpo(cartao);
      return;
    }
    if (acao === 'desfazer') {
      const caixa = $('#emAviso', raiz);
      const fn = caixa._desfazer; caixa._desfazer = null; caixa.classList.remove('visivel');
      if (fn) { try { await comSessao(fn); aviso('Desfeito.'); } catch (e) { falhou(e); } }
      return;
    }
    if (acao === 'desconectar') {
      const ok = window.wfaConfirmar ? await window.wfaConfirmar('Para usar o e-mail de novo será preciso entrar com a conta Google.', 'Desconectar a conta Google?', 'Desconectar') : true;
      if (!ok) return;
      sair(true);
      return;
    }
    if (acao === 'entrar' || acao === 'reconectar') {
      try { await entrarNoGoogle(); mostrarSessao(false); comecar(); } catch (e) { aviso(e.message, true); }
      return;
    }
    // daqui em diante precisa do Gmail; se a sessão acabou, o próprio clique pede para continuar
    try {
      await comSessao(async () => {
        if (alvo.hasAttribute('data-em-pasta')) { await trocarPasta(alvo.getAttribute('data-em-pasta')); return; }
        if (alvo.hasAttribute('data-em-abrir')) { await abrirConversa(alvo.getAttribute('data-em-abrir')); return; }
        if (acao === 'escrever') { if (!estado.contaCarregada) await carregarConta(); abrirEscrita('novo'); return; }
        if (acao === 'atualizar') { await Promise.all([carregarLista(false), contarNaoLidas()]); aviso('Caixa atualizada.'); return; }
        if (acao === 'mais') { alvo.disabled = true; alvo.textContent = 'Carregando…'; await carregarLista(true); return; }
        if (acao === 'limpar-busca') { $('#emBusca', raiz).value = ''; await buscar(''); return; }
        if (acao === 'anexo' || acao === 'baixar') { await abrirAnexo(alvo, acao === 'baixar'); return; }
        if (acao === 'responder' || acao === 'responder-todos' || acao === 'encaminhar') {
          const msgs = estado.aberta.messages || [];
          abrirEscrita(acao === 'responder' ? 'responder' : acao === 'encaminhar' ? 'encaminhar' : 'todos', msgs[msgs.length - 1]);
          return;
        }
        if (ACOES_DA_CONVERSA[acao] && estado.aberta) { alvo.disabled = true; await ACOES_DA_CONVERSA[acao](); }
      });
    } catch (e) {
      falhou(e);
    } finally {
      if (alvo.isConnected && alvo.disabled && alvo.classList.contains('em-icone')) alvo.disabled = false;
    }
  }
  // se a sessão terminou, este clique abre o Google para continuar e depois faz a ação
  async function comSessao(fn) {
    if (!tokenValido()) { await entrarNoGoogle(); mostrarSessao(false); }
    return fn();
  }

  /* ------------------------------------------------------------ demonstração (só no computador) */
  function ligarDemo() {
    if (!LOCAL) return;
    const pronto = () => { estado.demo = true; estado.contaCarregada = false; comecar(); };
    if (window.wfaEmailDemo) { pronto(); return; }
    const s = document.createElement('script');
    s.src = '/assets/js/webmail-demo.js?v=' + Date.now();
    s.onload = pronto;
    s.onerror = () => aviso('Não foi possível abrir a demonstração.', true);
    document.head.appendChild(s);
  }

  /* ------------------------------------------------------------ atualização automática */
  let relogio = null;
  function vigiar() {
    if (relogio) return;
    relogio = setInterval(() => {
      if (document.hidden || !tokenValido() || !estado.contaCarregada) return;
      contarNaoLidas();
      const naTela = raiz && raiz.closest('.app-view') && raiz.closest('.app-view').classList.contains('active');
      const lista = raiz && $('#emLista', raiz);
      if (naTela && estado.pasta === 'entrada' && !estado.busca && lista && lista.scrollTop < 40) carregarLista(false, true).catch(() => {});
    }, 60000);
  }

  /* ------------------------------------------------------------ ligação com o sistema */
  function abrir() {
    raiz = raiz || document.getElementById('emailView');
    if (!raiz) return;
    if (!raiz.dataset.montado) { montar(); raiz.dataset.montado = '1'; leitorVazio(); }
    if ($('#emApp', raiz).hidden || !estado.contaCarregada) iniciar();
    if (CONFIG.liberado || previaLocal) vigiar();
  }
  // ao entrar no sistema: se ainda há sessão do Google nesta aba, mostra as não lidas na barra lateral
  function aoEntrarNoSistema() {
    raiz = raiz || document.getElementById('emailView');
    // se o sistema já abriu na tela do e-mail, ela mesma carrega tudo
    if (!CONFIG.liberado || !clientId() || !raiz || raiz.classList.contains('active')) return;
    recuperarToken();
    if (!tokenValido()) return;
    if (!raiz.dataset.montado) { montar(); raiz.dataset.montado = '1'; leitorVazio(); }
    carregarConta().then(contarNaoLidas).catch(() => {});
    vigiar();
  }
  function sair(esquecerConta) {
    if (esquecerConta && estado.token && window.google && google.accounts && google.accounts.oauth2) {
      try { google.accounts.oauth2.revoke(estado.token, () => {}); } catch (e) { /* ignora */ }
    }
    limparToken();
    if (esquecerConta) guardado.gravar('wfaEmailConta', null);
    estado.demo = false;
    estado.contaCarregada = false;
    estado.lista = []; estado.aberta = null; estado.naoLidas = 0;
    clienteToken = null;
    desenharContador();
    if (raiz && raiz.dataset.montado) { fecharEscrita(true); $('#emAjustes', raiz).hidden = true; iniciar(); }
  }

  window.wfaEmail = { abrir: abrir, aoEntrar: aoEntrarNoSistema, sair: sair };
}());
