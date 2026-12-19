/* Demonstração do e-mail do sistema (só abre no computador, em localhost).
   E-mails inventados, com endereços de exemplo (.example), para ver e testar a
   tela sem uma conta Google ligada. Imita as respostas da API do Gmail.
   Nada aqui sai do navegador: o "envio" só guarda a mensagem em Enviados. */
(function () {
  'use strict';

  const paraB64url = (bytes) => {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const utf8 = (t) => paraB64url(new TextEncoder().encode(t));
  const latin1 = (t) => paraB64url(Uint8Array.from(Array.from(t), (c) => c.charCodeAt(0) & 0xff));
  const tamanhoDe = (b64) => Math.floor(b64.length * 3 / 4);

  const PDF = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n' +
    '4 0 obj<</Length 66>>stream\nBT /F1 18 Tf 72 760 Td (Balancete - documento de demonstracao) Tj ET\nendstream endobj\n' +
    '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n';

  const EU = 'demonstracao@example.com';
  const NOSSO = 'contato@wfagestaopublica.com.br';
  const agora = Date.now(), HORA = 3600e3, DIA = 24 * HORA;
  const anexos = {};
  let seq = 1;

  function mensagem(o) {
    const id = 'm' + (seq++);
    const headers = [
      { name: 'From', value: o.de },
      { name: 'To', value: o.para || NOSSO },
      { name: 'Subject', value: o.assunto },
      { name: 'Date', value: new Date(agora - o.ha).toUTCString() },
      { name: 'Message-ID', value: '<' + id + '@demo.example>' }
    ];
    if (o.cc) headers.push({ name: 'Cc', value: o.cc });
    const charset = o.charset || 'UTF-8';
    const codificar = charset === 'ISO-8859-1' ? latin1 : utf8;
    const parteTexto = { partId: '0.0', mimeType: 'text/plain', filename: '', headers: [{ name: 'Content-Type', value: 'text/plain; charset="' + charset + '"' }], body: { size: o.texto.length, data: codificar(o.texto) } };
    const parteHtml = o.html ? { partId: '0.1', mimeType: 'text/html', filename: '', headers: [{ name: 'Content-Type', value: 'text/html; charset="' + charset + '"' }], body: { size: o.html.length, data: codificar(o.html) } } : null;
    let payload;
    const alternativa = parteHtml ? { partId: '0', mimeType: 'multipart/alternative', filename: '', headers: [], body: { size: 0 }, parts: [parteTexto, parteHtml] } : Object.assign({}, parteTexto, { partId: '0' });
    if (o.anexos && o.anexos.length) {
      payload = { partId: '', mimeType: 'multipart/mixed', filename: '', headers: headers, body: { size: 0 }, parts: [alternativa].concat(o.anexos.map((a, i) => {
        const aid = 'a' + id + i;
        anexos[aid] = a.dados;
        return { partId: String(i + 1), mimeType: a.tipo, filename: a.nome, headers: [{ name: 'Content-Disposition', value: 'attachment; filename="' + a.nome + '"' }], body: { attachmentId: aid, size: tamanhoDe(a.dados) } };
      })) };
    } else {
      payload = Object.assign({}, alternativa, { partId: '', headers: headers.concat(alternativa.headers || []) });
    }
    return {
      id: id, threadId: o.conversa, labelIds: o.rotulos.slice(),
      snippet: o.texto.replace(/\s+/g, ' ').slice(0, 140),
      internalDate: String(agora - o.ha),
      payload: payload, sizeEstimate: 2000
    };
  }

  const pdf = paraB64url(new TextEncoder().encode(PDF));
  const MSGS = [
    mensagem({ conversa: 't1', ha: 0.4 * HORA, rotulos: ['INBOX', 'UNREAD'], de: 'Setor de Finanças - Vila Serena <financas@vilaserena.example.org>', assunto: 'Balancete de novembro para conferência',
      texto: 'Bom dia,\n\nSegue o balancete de novembro para conferência antes do envio ao Sicom.\nQualquer divergência, por favor nos avise até sexta.\n\nAtenciosamente,\nMarina Lopes\nSetor de Finanças',
      html: '<p>Bom dia,</p><p>Segue o <b>balancete de novembro</b> para conferência antes do envio ao Sicom.<br>Qualquer divergência, por favor nos avise até <u>sexta-feira</u>.</p><p>Atenciosamente,<br>Marina Lopes<br><span style="color:#777">Setor de Finanças · Vila Serena (exemplo)</span></p>',
      anexos: [{ nome: 'Balancete novembro 2026.pdf', tipo: 'application/pdf', dados: pdf }] }),
    mensagem({ conversa: 't2', ha: 2 * DIA, rotulos: ['INBOX'], de: 'Câmara de Lagoa Bonita <secretaria@lagoabonita.example.org>', assunto: 'Dúvida sobre o fechamento do exercício',
      texto: 'Olá, equipe WFA.\n\nPrecisamos saber até quando os empenhos de dezembro podem ser liquidados para entrarem no exercício de 2026.\n\nObrigado,\nCarlos Mendes' }),
    mensagem({ conversa: 't2', ha: 1.8 * DIA, rotulos: ['SENT'], de: 'WFA Gestão Pública <' + NOSSO + '>', para: 'Câmara de Lagoa Bonita <secretaria@lagoabonita.example.org>', assunto: 'Re: Dúvida sobre o fechamento do exercício',
      texto: 'Olá, Carlos.\n\nOs empenhos podem ser liquidados até o último dia útil de dezembro. Depois disso, o que não for liquidado vai para restos a pagar.\n\nAbraço,\nEquipe WFA' }),
    mensagem({ conversa: 't2', ha: 1.5 * HORA, rotulos: ['INBOX', 'UNREAD'], de: 'Câmara de Lagoa Bonita <secretaria@lagoabonita.example.org>', assunto: 'Re: Dúvida sobre o fechamento do exercício',
      texto: 'Perfeito, muito obrigado pelo retorno rápido!\nVamos organizar as liquidações por aqui.\n\nCarlos' }),
    mensagem({ conversa: 't3', ha: 5 * HORA, rotulos: ['INBOX', 'STARRED'], de: 'Ana Souza <ana.souza@example.com>', assunto: 'Reunião de alinhamento — quinta, 10h',
      texto: 'Oi!\n\nConfirmando nossa reunião de alinhamento na quinta, às 10h, por videochamada.\nPauta: cronograma de prestação de contas e envio do RREO.\n\nAté lá,\nAna' }),
    mensagem({ conversa: 't4', ha: 1 * DIA, rotulos: ['INBOX'], de: 'Boletim Contábil (exemplo) <boletim@noticias.example.com>', assunto: 'Boletim semanal: prazos de dezembro',
      texto: 'Prazos de dezembro: confira as datas de envio do Sicom e do Siconfi.',
      html: '<div style="max-width:560px;margin:auto;font-family:Georgia,serif"><img src="https://picsum.photos/560/160" alt="Capa do boletim" style="display:block;width:100%"><h1 style="color:#0a2940">Prazos de dezembro</h1><p>Confira as datas de envio do Sicom e do Siconfi e prepare o fechamento do exercício com antecedência.</p><p><a href="https://www.example.com/boletim">Ler o boletim completo</a></p></div>' }),
    mensagem({ conversa: 't5', ha: 3 * DIA, rotulos: ['INBOX'], charset: 'ISO-8859-1', de: 'Secretaria de Administração <adm@rioverde.example.org>', assunto: 'Ofício nº 45/2026 – solicitação de documentos',
      texto: 'Prezados,\n\nSolicitamos o envio das certidões negativas atualizadas para a renovação do contrato de assessoria.\n\nAtenciosamente,\nJoão Araújo\nSecretaria de Administração' }),
    mensagem({ conversa: 't6', ha: 4 * DIA, rotulos: ['SENT'], de: 'WFA Gestão Pública <' + NOSSO + '>', para: 'Prefeitura de Exemplo <gabinete@exemplo.example.net>', assunto: 'Proposta de assessoria contábil',
      texto: 'Prezado(a),\n\nConforme conversamos, envio a proposta de assessoria contábil para 2027.\n\nFicamos à disposição.\nEquipe WFA' }),
    mensagem({ conversa: 't7', ha: 6 * HORA, rotulos: ['SPAM', 'UNREAD'], de: 'Promoções <promo@premios.example>', assunto: 'Você ganhou um prêmio!!!',
      texto: 'Clique aqui para resgatar seu prêmio agora mesmo.' }),
    mensagem({ conversa: 't8', ha: 9 * DIA, rotulos: ['TRASH'], de: 'Eventos (exemplo) <eventos@example.com>', assunto: 'Convite: webinar de novembro',
      texto: 'Participe do nosso webinar sobre a nova contabilidade aplicada ao setor público.' }),
    mensagem({ conversa: 't9', ha: 12 * DIA, rotulos: ['INBOX'], de: 'Protocolo (exemplo) <protocolo@example.org>', assunto: 'Confirmação de recebimento',
      texto: 'Recebemos sua solicitação. Número do protocolo: 2026-1234.' })
  ];

  const conversas = () => {
    const mapa = new Map();
    MSGS.forEach((m) => { if (!mapa.has(m.threadId)) mapa.set(m.threadId, []); mapa.get(m.threadId).push(m); });
    return mapa;
  };
  const copia = (o) => JSON.parse(JSON.stringify(o));
  const tem = (m, r) => m.labelIds.indexOf(r) !== -1;
  function mudar(msgs, corpo) {
    msgs.forEach((m) => {
      (corpo.removeLabelIds || []).forEach((r) => { m.labelIds = m.labelIds.filter((x) => x !== r); });
      (corpo.addLabelIds || []).forEach((r) => { if (!tem(m, r)) m.labelIds.push(r); });
    });
  }
  function semAcento(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function texto(m, nome) { const h = (m.payload.headers || []).find((x) => x.name === nome); return h ? h.value : ''; }

  function decodificarCabecalho(v) {
    return v.replace(/=\?UTF-8\?B\?([^?]+)\?=\s*/gi, (s, b) => new TextDecoder().decode(Uint8Array.from(atob(b), (c) => c.charCodeAt(0))));
  }
  function guardarEnviada(mime, threadId) {
    const cab = mime.split(/\r\n\r\n/)[0].replace(/\r\n /g, ' ');
    const pegar = (n) => { const m = new RegExp('^' + n + ': (.*)$', 'mi').exec(cab); return m ? decodificarCabecalho(m[1]) : ''; };
    const textoPlano = /Content-Type: text\/plain; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/.exec(mime);
    const corpo = textoPlano ? new TextDecoder().decode(Uint8Array.from(atob(textoPlano[1].replace(/\s/g, '')), (c) => c.charCodeAt(0))) : '';
    const conversa = threadId || 'n' + Date.now();
    const m = mensagem({ conversa: conversa, ha: 0, rotulos: ['SENT'], de: pegar('From'), para: pegar('To'), cc: pegar('Cc'), assunto: pegar('Subject'), texto: corpo || '(mensagem enviada na demonstração)' });
    m.internalDate = String(Date.now());
    MSGS.push(m);
    return { id: m.id, threadId: conversa, labelIds: ['SENT'] };
  }

  async function api(caminho, op) {
    await new Promise((ok) => setTimeout(ok, 120));
    const url = new URL(caminho, 'https://demo.example/');
    const partes = url.pathname.replace(/^.*\/users\/me/, '').split('/').filter(Boolean);
    const corpo = op.json || {};
    if (partes[0] === 'profile') return { emailAddress: EU };
    if (partes[0] === 'settings') return { sendAs: [{ sendAsEmail: EU, isPrimary: true, isDefault: false }, { sendAsEmail: NOSSO, displayName: 'WFA Gestão Pública', isDefault: true, verificationStatus: 'accepted' }] };
    if (partes[0] === 'labels') {
      let n = 0;
      conversas().forEach((msgs) => { if (msgs.some((m) => tem(m, 'INBOX')) && msgs.some((m) => tem(m, 'UNREAD'))) n++; });
      return { id: 'INBOX', threadsUnread: n };
    }
    if (partes[0] === 'threads' && partes.length === 1) {
      const rotulo = url.searchParams.get('labelIds');
      const q = semAcento(url.searchParams.get('q'));
      const lixo = url.searchParams.get('includeSpamTrash') === 'true';
      const lista = [];
      conversas().forEach((msgs, id) => {
        if (rotulo && !msgs.some((m) => tem(m, rotulo))) return;
        if (!lixo && msgs.every((m) => tem(m, 'SPAM') || tem(m, 'TRASH'))) return;
        if (q && !msgs.some((m) => semAcento(texto(m, 'Subject') + ' ' + texto(m, 'From') + ' ' + m.snippet).indexOf(q) !== -1)) return;
        lista.push({ id: id, quando: Math.max.apply(null, msgs.map((m) => Number(m.internalDate))) });
      });
      lista.sort((a, b) => b.quando - a.quando);
      return { threads: lista.map((t) => ({ id: t.id })) };
    }
    if (partes[0] === 'threads') {
      const msgs = conversas().get(partes[1]);
      if (!msgs) throw new Error('Esta mensagem não existe mais.');
      if (partes[2] === 'modify') { mudar(msgs, corpo); return {}; }
      if (partes[2] === 'trash') { mudar(msgs, { addLabelIds: ['TRASH'] }); return {}; }
      if (partes[2] === 'untrash') { mudar(msgs, { removeLabelIds: ['TRASH'] }); msgs.forEach((m) => { if (!tem(m, 'SENT') && !tem(m, 'INBOX')) m.labelIds.push('INBOX'); }); return {}; }
      return { id: partes[1], messages: copia(msgs) };
    }
    if (partes[0] === 'messages' && partes[1] === 'send') {
      if (op.json) return guardarEnviada(atob(op.json.raw.replace(/-/g, '+').replace(/_/g, '/')), op.json.threadId);
      const meta = /application\/json; charset=UTF-8\r\n\r\n(.*)\r\n/.exec(op.body);
      const mime = op.body.split('Content-Type: message/rfc822\r\n\r\n')[1] || '';
      return guardarEnviada(mime, meta ? JSON.parse(meta[1]).threadId : null);
    }
    if (partes[0] === 'messages') {
      const m = MSGS.find((x) => x.id === partes[1]);
      if (!m) throw new Error('Esta mensagem não existe mais.');
      if (partes[2] === 'modify') { mudar([m], corpo); return {}; }
      if (partes[2] === 'attachments') return { data: anexos[partes[3]], size: tamanhoDe(anexos[partes[3]] || '') };
    }
    throw new Error('A demonstração não conhece este pedido.');
  }

  window.wfaEmailDemo = { api: api };
}());
