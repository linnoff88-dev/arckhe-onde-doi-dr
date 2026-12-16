/* elo.js — o elo entre o profissional e o paciente no Onde Dói DR.
 * Tudo roda no navegador: o plano vai do profissional ao paciente dentro do link (depois do #),
 * o diário fica no celular do paciente e o relatório volta ao profissional também dentro de um link.
 * Nenhum servidor recebe dado de saúde. Funciona no navegador e no Node (testes). */
(function (raiz) {
  const LIMITE_LINK = 24000;             // caracteres aceitos num código (#p= ou #r=)
  const MAX_REGISTROS = 60;              // dias guardados no relatório
  const PADRAO = { dor: 7, subida: 3, sem: 3 };

  /* ---------- datas (sempre no fuso local, formato AAAA-MM-DD) ---------- */
  const doisDig = n => String(n).padStart(2, '0');
  const dataISO = (d = new Date()) => `${d.getFullYear()}-${doisDig(d.getMonth() + 1)}-${doisDig(d.getDate())}`;
  const deISO = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
  const somaDias = (s, n) => { const d = deISO(s); d.setDate(d.getDate() + n); return dataISO(d); };
  const diasEntre = (a, b) => Math.round((deISO(b) - deISO(a)) / 864e5);
  const ehData = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(deISO(s)) && dataISO(deISO(s)) === s;
  const dataBR = s => { const [a, m, d] = s.split('-'); return `${d}/${m}`; };

  /* ---------- texto seguro ---------- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const txt = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
  const inteiro = (n, min, max, pad) => { n = Math.round(Number(n)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : pad; };
  const soDigitos = s => String(s ?? '').replace(/\D/g, '').slice(0, 15);

  /* ---------- código de link: JSON → deflate → base64url ---------- */
  const b64 = {
    de(bytes) {
      let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    },
    para(s) {
      s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
      const bin = atob(s), out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
  };
  async function passa(bytes, fluxo) {
    const r = new Blob([bytes]).stream().pipeThrough(fluxo);
    return new Uint8Array(await new Response(r).arrayBuffer());
  }
  const temCompressao = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

  async function codificar(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    if (temCompressao()) return 'z' + b64.de(await passa(bytes, new CompressionStream('deflate-raw')));
    return 'j' + b64.de(bytes);
  }
  async function decodificar(codigo) {
    codigo = String(codigo || '').trim();
    if (!codigo || codigo.length > LIMITE_LINK) throw new Error('Código vazio ou grande demais.');
    if (!/^[zj][A-Za-z0-9_-]+$/.test(codigo)) throw new Error('Código com formato desconhecido.');
    let bytes = b64.para(codigo.slice(1));
    if (codigo[0] === 'z') {
      if (!temCompressao()) throw new Error('Este navegador é antigo demais para abrir o código.');
      bytes = await passa(bytes, new DecompressionStream('deflate-raw'));
    }
    if (bytes.length > 200000) throw new Error('Código grande demais.');
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  /* Aceita o link inteiro, só o trecho depois do #, ou o texto do WhatsApp com o link no meio. */
  function extrairCodigo(texto, chave) {
    const m = String(texto || '').match(new RegExp('[#&]' + chave + '=([zj][A-Za-z0-9_-]+)'));
    if (m) return m[1];
    const s = String(texto || '').trim();
    return /^[zj][A-Za-z0-9_-]+$/.test(s) ? s : '';
  }

  /* ---------- plano (do profissional) ---------- */
  function novoId() {
    const a = new Uint8Array(6);
    (raiz.crypto || globalThis.crypto).getRandomValues(a);
    return [...a].map(x => x.toString(36).padStart(2, '0')).join('').slice(0, 10);
  }

  /* Limpa e confere um plano vindo de fora (link). Lança erro se não servir. */
  function validarPlano(p, cat) {
    if (!p || p.t !== 'p' || p.v !== 1) throw new Error('Isto não é um plano do Onde Dói DR.');
    const id = txt(p.id, 16);
    if (!/^[a-z0-9]{4,16}$/.test(id)) throw new Error('Plano sem identificação.');
    if (!ehData(p.inicio)) throw new Error('Plano sem data de início.');
    const movs = (Array.isArray(p.movs) ? p.movs : []).slice(0, 12)
      .filter(m => m && cat.movimentos.some(c => c.id === m.id))
      .map(m => ({ id: m.id, dose: txt(m.dose, 120), vezes: inteiro(m.vezes, 1, 4, 1) }));
    if (!movs.length) throw new Error('O plano não tem movimentos que este app conheça.');
    const lim = p.lim || {};
    return {
      t: 'p', v: 1, id, versao: inteiro(p.versao, 1, 999, 1),
      pro: { nome: txt(p.pro && p.pro.nome, 80), reg: txt(p.pro && p.pro.reg, 40), whats: soDigitos(p.pro && p.pro.whats) },
      pac: txt(p.pac, 60), inicio: p.inicio, dias: inteiro(p.dias, 1, 120, 28), movs,
      lim: { dor: inteiro(lim.dor, 3, 10, PADRAO.dor), subida: inteiro(lim.subida, 1, 10, PADRAO.subida), sem: inteiro(lim.sem, 1, 30, PADRAO.sem) },
      ori: txt(p.ori, 800)
    };
  }

  function criarPlano(dados, cat) {
    const limpos = Object.fromEntries(Object.entries(dados || {}).filter(([, v]) => v !== undefined && v !== ''));
    return validarPlano(Object.assign({ t: 'p', v: 1, id: novoId(), versao: 1, inicio: dataISO() }, limpos), cat);
  }

  /* Sinais de alerta perguntados ao paciente todo dia: os gerais e os das regiões do plano. */
  function sinaisDoPlano(plano, cat) {
    const regioes = [...new Set(plano.movs.map(m => cat.movimentos.find(c => c.id === m.id).regiao))];
    const lista = [...cat.alertaGeral];
    regioes.forEach(r => cat.regioes.find(x => x.id === r).alerta.forEach(a => { if (!lista.includes(a)) lista.push(a); }));
    return lista;
  }

  /* ---------- diário (do paciente) ---------- */
  function limparRegistro(r, plano) {
    if (!r || !ehData(r.d)) return null;
    const ids = plano ? plano.movs.map(m => m.id) : null;
    const dor = r.dor === null || r.dor === undefined || r.dor === '' ? null : inteiro(r.dor, 0, 10, null);
    return {
      d: r.d, dor,
      f: [...new Set((Array.isArray(r.f) ? r.f : []).map(x => txt(x, 40)))].filter(x => !ids || ids.includes(x)).slice(0, 12),
      s: (Array.isArray(r.s) ? r.s : []).map(x => txt(x, 160)).filter(Boolean).slice(0, 12),
      n: txt(r.n, 280)
    };
  }
  /* Grava ou troca o registro do dia; devolve a lista nova em ordem de data. */
  function registrar(registros, reg, plano) {
    const limpo = limparRegistro(reg, plano);
    if (!limpo) throw new Error('Registro sem data.');
    return registros.filter(r => r.d !== limpo.d).concat(limpo).sort((a, b) => a.d < b.d ? -1 : 1).slice(-MAX_REGISTROS);
  }

  /* ---------- relatório (do paciente para o profissional) ---------- */
  function montarRelatorio(plano, registros, agora = new Date()) {
    // O plano vai junto: assim o profissional abre o relatório em qualquer aparelho dele (celular ou computador).
    return { t: 'r', v: 1, plano: plano.id, versao: plano.versao, pac: plano.pac, env: agora.toISOString(), p: plano,
      regs: registros.slice(-MAX_REGISTROS).map(r => limparRegistro(r, plano)).filter(Boolean) };
  }
  function validarRelatorio(r, cat) {
    if (!r || r.t !== 'r' || r.v !== 1) throw new Error('Isto não é um relatório do Onde Dói DR.');
    const plano = txt(r.plano, 16);
    if (!/^[a-z0-9]{4,16}$/.test(plano)) throw new Error('Relatório sem plano.');
    const env = new Date(r.env);
    let planoJunto = null;
    if (cat && r.p) { try { planoJunto = validarPlano(r.p, cat); if (planoJunto.id !== plano) planoJunto = null; } catch { planoJunto = null; } }
    return { t: 'r', v: 1, plano, versao: inteiro(r.versao, 1, 999, 1), pac: txt(r.pac, 60), p: planoJunto,
      env: isNaN(env) ? new Date().toISOString() : env.toISOString(),
      regs: (Array.isArray(r.regs) ? r.regs : []).slice(-MAX_REGISTROS).map(x => limparRegistro(x, null)).filter(Boolean) };
  }
  /* Junta o relatório novo ao que o profissional já tinha: o dia mais novo do relatório vence. */
  function juntarRegistros(antigos, novos) {
    const mapa = new Map(antigos.map(r => [r.d, r]));
    novos.forEach(r => mapa.set(r.d, r));
    return [...mapa.values()].sort((a, b) => a.d < b.d ? -1 : 1).slice(-MAX_REGISTROS);
  }

  /* ---------- avaliação: números e alertas ---------- */
  function avaliar(plano, registros, hoje = dataISO(), opc = {}) {
    const dia = diasEntre(plano.inicio, hoje) + 1;
    const fim = somaDias(plano.inicio, plano.dias - 1);
    const ativo = dia >= 1 && hoje <= fim && !opc.encerrado;
    const regs = registros.filter(r => r.d >= plano.inicio && r.d <= hoje);
    const comDor = regs.filter(r => r.dor !== null);
    const ultima = comDor.length ? comDor[comDor.length - 1] : null;
    const base = comDor.length ? Math.min(...comDor.slice(0, 3).map(r => r.dor)) : null;

    // Adesão: últimos 7 dias do plano até hoje; hoje só conta se já tem registro.
    const temHoje = regs.some(r => r.d === hoje);
    const ate = temHoje ? hoje : somaDias(hoje, -1);
    const de = [somaDias(ate, -6), plano.inicio].sort().pop();
    let devido = 0, feito = 0;
    for (let d = de; d <= ate && d <= fim; d = somaDias(d, 1)) {
      devido += plano.movs.length;
      const r = regs.find(x => x.d === d);
      if (r) feito += r.f.length;
    }
    const adesao = devido ? Math.round(100 * feito / devido) : null;

    // "Ciente": o profissional já viu os alertas até essa data; só dias depois dela voltam a acender.
    const novo = r => !opc.ciente || r.d > opc.ciente;
    const alertas = [];
    const comSinal = regs.filter(r => r.s.length && novo(r));
    if (comSinal.length) {
      const r = comSinal[comSinal.length - 1];
      alertas.push({ nivel: 'vermelho', tipo: 'sinal', texto: `Sinal de alerta em ${dataBR(r.d)}: ${r.s.join('; ')}` });
    }
    if (ultima && novo(ultima) && ultima.dor >= plano.lim.dor)
      alertas.push({ nivel: 'vermelho', tipo: 'dor', texto: `Dor ${ultima.dor} de 10 em ${dataBR(ultima.d)} (limite ${plano.lim.dor})` });
    if (ultima && novo(ultima) && base !== null && ultima.dor - base >= plano.lim.subida)
      alertas.push({ nivel: 'vermelho', tipo: 'subida', texto: `A dor subiu ${ultima.dor - base} pontos desde o começo (de ${base} para ${ultima.dor})` });
    const ultimoContato = opc.recebido ? dataISO(new Date(opc.recebido)) : (regs.length ? regs[regs.length - 1].d : null);
    if (ativo && opc.recebido !== undefined) {
      const ref = ultimoContato || plano.inicio;
      const semDias = diasEntre(ref, hoje);
      if (semDias >= plano.lim.sem) alertas.push({ nivel: 'amarelo', tipo: 'sem', texto: ultimoContato ? `Sem relatório há ${semDias} dias` : `Nenhum relatório desde o início (${semDias} dias)` });
    }
    if (ativo && adesao !== null && adesao < 50 && dia > 2)
      alertas.push({ nivel: 'amarelo', tipo: 'adesao', texto: `Fez ${adesao}% dos movimentos nos últimos 7 dias` });

    return { dia, totalDias: plano.dias, fim, ativo, ultimaDor: ultima ? ultima.dor : null, base, adesao, alertas,
      serie: comDor.map(r => ({ d: r.d, dor: r.dor })) };
  }

  /* Números do topo do painel do profissional. pacientes = [{plano, registros, recebido, encerrado}] */
  function resumoPainel(pacientes, hoje = dataISO()) {
    const av = pacientes.map(p => ({ p, a: avaliar(p.plano, p.registros, hoje, { recebido: p.recebido || null, encerrado: p.encerrado, ciente: p.ciente }) }));
    const ativos = av.filter(x => x.a.ativo);
    const vermelhos = ativos.filter(x => x.a.alertas.some(a => a.nivel === 'vermelho'));
    const sem = ativos.filter(x => x.a.alertas.some(a => a.tipo === 'sem'));
    const ades = ativos.map(x => x.a.adesao).filter(x => x !== null);
    const dores = ativos.map(x => x.a.ultimaDor).filter(x => x !== null);
    const media = l => l.length ? Math.round(10 * l.reduce((s, x) => s + x, 0) / l.length) / 10 : null;
    return { ativos: ativos.length, comAlerta: vermelhos.length, semNoticia: sem.length,
      adesaoMedia: ades.length ? Math.round(media(ades)) : null, dorMedia: media(dores), avaliados: av };
  }

  /* ---------- links e lembrete ---------- */
  function linkWhats(numero, texto) {
    const n = soDigitos(numero);
    return 'https://wa.me/' + (n ? (n.length <= 11 ? '55' + n : n) : '') + '?text=' + encodeURIComponent(texto);
  }

  /* Arquivo de calendário: um lembrete por dia, na hora escolhida, durante o plano. */
  function lembreteICS(plano, hora = '09:00', agora = new Date()) {
    const [h, m] = (/^\d{2}:\d{2}$/.test(hora) ? hora : '09:00').split(':');
    const ini = plano.inicio.replace(/-/g, '') + 'T' + h + m + '00';
    const fimD = somaDias(plano.inicio, plano.dias - 1).replace(/-/g, '');
    const carimbo = agora.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ARCKHÉ AI//Onde Doi DR//PT', 'BEGIN:VEVENT',
      'UID:' + plano.id + '-v' + plano.versao + '@onde-doi-dr', 'DTSTAMP:' + carimbo, 'DTSTART:' + ini,
      'DURATION:PT15M', 'RRULE:FREQ=DAILY;UNTIL=' + fimD + 'T235959', 'SUMMARY:Movimentos do Onde Dói DR',
      'DESCRIPTION:Abra o app\\, faça os movimentos e registre a dor.', 'BEGIN:VALARM', 'TRIGGER:PT0M',
      'ACTION:DISPLAY', 'DESCRIPTION:Movimentos do Onde Dói DR', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  }

  /* Gráfico simples da dor (0 a 10) por dia, em SVG, com os números escritos. */
  function graficoDor(serie, plano, larg = 320, alt = 120) {
    const m = { e: 26, d: 8, c: 8, b: 20 };
    const w = larg - m.e - m.d, h = alt - m.c - m.b;
    const n = Math.max(plano.dias - 1, 1);
    const x = d => m.e + w * Math.min(Math.max(diasEntre(plano.inicio, d), 0), n) / n;
    const y = v => m.c + h * (1 - v / 10);
    let s = `<svg viewBox="0 0 ${larg} ${alt}" role="img" aria-label="Dor por dia, de 0 a 10" class="grafico">`;
    [0, 5, 10].forEach(v => { s += `<line x1="${m.e}" x2="${larg - m.d}" y1="${y(v)}" y2="${y(v)}" class="g-linha"/><text x="${m.e - 6}" y="${y(v) + 4}" text-anchor="end" class="g-txt">${v}</text>`; });
    s += `<line x1="${m.e}" x2="${larg - m.d}" y1="${y(plano.lim.dor)}" y2="${y(plano.lim.dor)}" class="g-limite"/>`;
    s += `<text x="${m.e}" y="${alt - 5}" class="g-txt">dia 1</text><text x="${larg - m.d}" y="${alt - 5}" text-anchor="end" class="g-txt">dia ${plano.dias}</text>`;
    if (serie.length) {
      s += `<polyline class="g-serie" points="${serie.map(p => x(p.d).toFixed(1) + ',' + y(p.dor).toFixed(1)).join(' ')}"/>`;
      serie.forEach(p => { s += `<circle cx="${x(p.d).toFixed(1)}" cy="${y(p.dor).toFixed(1)}" r="3.5" class="${p.dor >= plano.lim.dor ? 'g-alto' : 'g-ponto'}"><title>${dataBR(p.d)}: dor ${p.dor}</title></circle>`; });
    }
    return s + '</svg>';
  }

  const elo = { PADRAO, LIMITE_LINK, dataISO, somaDias, diasEntre, dataBR, esc, codificar, decodificar, extrairCodigo,
    novoId, validarPlano, criarPlano, sinaisDoPlano, registrar, montarRelatorio, validarRelatorio, juntarRegistros,
    avaliar, resumoPainel, linkWhats, lembreteICS, graficoDor };
  if (typeof module !== 'undefined') module.exports = elo; else raiz.ELO = elo;
})(this);
