/* Motor do onde-doi: transforma poses em desenho SVG e entende o que a pessoa escreveu.
 * Sem dependências. Roda no navegador e no Node. */
(function (raiz) {
  const L = { tronco: 90, braco: 48, antebraco: 46, coxa: 66, canela: 64 };
  const rad = g => g * Math.PI / 180;
  const soma = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const mistura = (a, b, k) => {
    if (Array.isArray(a)) return a.map((v, i) => v + (b[i] - v) * k);
    return typeof a === 'number' ? a + (b - a) * k : a;
  };

  /* Duas peças (a, b) da raiz até o alvo; s escolhe o lado da dobra. */
  function ik(r, alvo, a, b, s) {
    let d = dist(r, alvo);
    const ang = Math.atan2(alvo[1] - r[1], alvo[0] - r[0]);
    d = Math.min(Math.max(d, Math.abs(a - b) + 0.5), a + b - 0.01);
    const abre = Math.acos((a * a + d * d - b * b) / (2 * a * d));
    const meio = [r[0] + a * Math.cos(ang + s * abre), r[1] + a * Math.sin(ang + s * abre)];
    return [meio, [r[0] + d * Math.cos(ang), r[1] + d * Math.sin(ang)]];
  }

  function esqueleto(mov, pose) {
    if (mov.vista === 'livre') return pose;
    const frente = mov.vista === 'frente';
    let q = pose.q, om;
    if (pose.om) {
      om = pose.om;
      const a = Math.atan2(om[1] - q[1], om[0] - q[0]);
      if (dist(q, om) > L.tronco + 6 || dist(q, om) < L.tronco - 6) q = [om[0] - L.tronco * Math.cos(a), om[1] - L.tronco * Math.sin(a)];
    } else {
      om = soma(q, [L.tronco * Math.cos(rad(pose.t)), -L.tronco * Math.sin(rad(pose.t))]);
    }
    const ux = (om[0] - q[0]) / dist(q, om), uy = (om[1] - q[1]) / dist(q, om);
    const perp = [uy, -ux]; /* para cima quando o tronco está deitado apontando para a direita */
    const c = pose.c || 0;
    const meio = [(q[0] + om[0]) / 2 + perp[0] * c, (q[1] + om[1]) / 2 + perp[1] * c];
    const j = { quadril: q, pescoco: om, meio, cabeca: soma(om, pose.cab || [0, -30]) };
    const lados = [['1', 1], ['2', -1]];
    for (const [n, s] of lados) {
      const ombro = frente ? soma(om, [26 * s, 4]) : om;
      const anca = frente ? soma(q, [14 * s, 0]) : q;
      j['ombro' + n] = ombro;
      j['anca' + n] = anca;
      const m = ik(ombro, pose['m' + n], L.braco, L.antebraco, pose['e' + n] || (frente ? -s : 1));
      j['cotovelo' + n] = m[0]; j['mao' + n] = m[1];
      if (pose['k' + n]) { j['joelho' + n] = pose['k' + n]; j['pe' + n] = pose['p' + n]; }
      else if (frente) { j['pe' + n] = pose['p' + n]; j['joelho' + n] = [(anca[0] + pose['p' + n][0]) / 2 + 3 * s, (anca[1] + pose['p' + n][1]) / 2]; }
      else { const p = ik(anca, pose['p' + n], L.coxa, L.canela, pose['j' + n] || -1); j['joelho' + n] = p[0]; j['pe' + n] = p[1]; }
    }
    if (pose.esc1) { j.esc1 = pose.esc1; j.esc2 = pose.esc2; }
    return j;
  }

  /* Pose no instante u (0..1) de um ciclo ida e volta por todas as poses, com pausa em cada uma. */
  function poseEm(mov, u) {
    const ps = mov.poses;
    const circular = ps.length >= 6;
    const seq = circular || ps.length === 4 ? ps.concat([ps[0]]) : ps.concat(ps.slice(0, -1).reverse());
    const n = seq.length - 1;
    const x = (u % 1) * n, i = Math.min(Math.floor(x), n - 1);
    let k = x - i;
    if (!circular) { k = Math.min(Math.max((k - 0.2) / 0.6, 0), 1); k = k * k * (3 - 2 * k); }
    const a = seq[i], b = seq[i + 1], r = {};
    for (const c in a) r[c] = b[c] === undefined ? a[c] : mistura(a[c], b[c], k);
    return r;
  }
  const juntas = (mov, u) => esqueleto(mov, poseEm(mov, u));

  const n1 = v => Math.round(v * 10) / 10;
  const P = p => n1(p[0]) + ' ' + n1(p[1]);
  const traco = (pts, cor, larg, extra) => `<path d="M ${pts.map(P).join(' L ')}" fill="none" stroke="${cor}" stroke-width="${larg}" stroke-linecap="round" stroke-linejoin="round" ${extra || ''}/>`;
  const bola = (p, r, cor, extra) => `<circle cx="${n1(p[0])}" cy="${n1(p[1])}" r="${r}" fill="${cor}" ${extra || ''}/>`;

  const PONTO_DOR = { pescoco: 'pescoco', ombro: 'ombro1', costas: 'meio', lombar: 'lombar', quadril: 'anca1', joelho: 'joelho1', tornozelo: 'pe1', punho: 'mao1' };
  const COR = { corpo: '#f4f4f5', atras: '#8b8b96', cena: '#4a4a55', dor: '#ef4444', seta: '#6c67bd', destaque: '#2dd4bf', pele: '#f1c9a5', ajuda: '#2dd4bf' };
  const texto = (x, y, t, cor, tam) => `<text x="${x}" y="${y}" fill="${cor || '#d4d4d8'}" font-family="system-ui,sans-serif" font-size="${tam || 15}" text-anchor="middle">${t}</text>`;

  /* Mão: antebraço, palma e dedos separados, apontando de b (punho) para c. */
  function mao(a, b, c, cor) {
    const ang = Math.atan2(c[1] - b[1], c[0] - b[0]), comp = dist(b, c);
    const pt = (d, lado) => [b[0] + d * Math.cos(ang) - lado * Math.sin(ang), b[1] + d * Math.sin(ang) + lado * Math.cos(ang)];
    let s = traco([a, b], cor, 30);
    s += traco([pt(4, 0), pt(comp * 0.45, 0)], cor, 36);
    for (const [lado, fim] of [[-13, 0.93], [-4, 1.02], [5, 1], [14, 0.86]]) s += traco([pt(comp * 0.45, lado), pt(comp * fim, lado)], cor, 7);
    s += traco([pt(12, 15), pt(comp * 0.5, 28)], cor, 9);
    return s;
  }
  /* Mão que ajuda: braço que chega e dedos envolvendo o ponto b. */
  function ajuda(a, b) {
    return traco([a, b], COR.ajuda, 18) + bola(b, 15, COR.ajuda) + [-9, 0, 9].map(d => traco([[b[0], b[1] + d], [b[0] - 22, b[1] + d]], COR.ajuda, 6)).join('');
  }
  /* Pé visto de lado: calcanhar, sola e dedos. */
  function pe(tornozelo, ponta) {
    const ang = Math.atan2(ponta[1] - tornozelo[1], ponta[0] - tornozelo[0]), comp = dist(tornozelo, ponta);
    const pt = (d, lado) => [tornozelo[0] + d * Math.cos(ang) - lado * Math.sin(ang), tornozelo[1] + d * Math.sin(ang) + lado * Math.cos(ang)];
    const forma = [pt(-16, -10), pt(8, -18), pt(comp * 0.75, -4), pt(comp, 4), pt(comp * 0.92, 18), pt(comp * 0.4, 18), pt(-16, 18)];
    return `<path d="M ${forma.map(P).join(' L ')} Z" fill="${COR.pele}" stroke="${COR.pele}" stroke-width="10" stroke-linejoin="round"/>` +
      [0.86, 0.96].map(k => traco([pt(comp * k, 6), pt(comp * k + 9, 6)], '#d9a878', 3)).join('');
  }

  function desenhoCorpo(mov, j) {
    let s = '';
    if (mov.vista === 'livre') {
      if (mov.forma === 'mao') s += mao(j.cotovelo, j.punho, j.dedos, COR.pele) + ajuda(j.outra0, j.outra);
      else s += traco([j.topo, j.joelho], COR.atras, 40) + traco([j.joelho, j.tornozelo], COR.pele, 30) + pe(j.tornozelo, j.ponta);
      return s;
    }
    const lado = mov.vista === 'lado';
    const cor2 = lado ? COR.atras : COR.corpo;
    s += traco([j.anca2, j.joelho2, j.pe2], cor2, 13) + traco([j.ombro2, j.cotovelo2, j.mao2], cor2, 10);
    s += `<path d="M ${P(j.quadril)} Q ${P([2 * j.meio[0] - (j.quadril[0] + j.pescoco[0]) / 2, 2 * j.meio[1] - (j.quadril[1] + j.pescoco[1]) / 2])} ${P(j.pescoco)}" fill="none" stroke="${COR.corpo}" stroke-width="18" stroke-linecap="round"/>`;
    if (!lado) s += traco([j.ombro2, j.pescoco, j.ombro1], COR.corpo, 14) + traco([j.anca2, j.quadril, j.anca1], COR.corpo, 14);
    s += traco([j.pescoco, j.cabeca], COR.corpo, 9) + bola(j.cabeca, 18, COR.corpo);
    s += traco([j.anca1, j.joelho1, j.pe1], mov.destaca ? COR.destaque : COR.corpo, 14) + traco([j.ombro1, j.cotovelo1, j.mao1], COR.corpo, 11);
    if (j.esc1) {
      s += `<path d="M ${P([j.cabeca[0] - 18, j.cabeca[1] + 4])} A 18 18 0 1 1 ${P([j.cabeca[0] + 18, j.cabeca[1] + 4])} Z" fill="#6b4f3a"/>`;
      [[j.esc1, 1], [j.esc2, -1]].forEach(([e, d]) => {
        s += bola(e, 9, COR.seta) + traco([[e[0] + 52 * d, e[1]], [e[0] + 16 * d, e[1]]], COR.seta, 6) + traco([[e[0] + 27 * d, e[1] - 9], [e[0] + 16 * d, e[1]], [e[0] + 27 * d, e[1] + 9]], COR.seta, 6);
      });
    }
    return s;
  }

  function pontoDor(mov, j) {
    if (mov.dor === 'panturrilha') return [(j.joelho2[0] + j.pe2[0]) / 2, (j.joelho2[1] + j.pe2[1]) / 2];
    if (mov.dor) return j[mov.dor];
    const nome = PONTO_DOR[mov.regiao];
    if (nome === 'lombar') return [j.quadril[0] * 0.7 + j.meio[0] * 0.3, j.quadril[1] * 0.7 + j.meio[1] * 0.3];
    return j[nome];
  }

  /* Caminho pontilhado amarelo por onde a parte principal passa, com seta. */
  function seta(mov) {
    if (mov.semSeta) return '';
    const circular = mov.poses.length >= 6;
    const fim = circular ? 0.85 : mov.poses.length === 4 ? 0.25 : 0.5;
    const pts = [];
    for (let i = 0; i <= 24; i++) pts.push(juntas(mov, fim * i / 24)[mov.foco]);
    const b = pts[pts.length - 1];
    let a = null;
    for (let i = pts.length - 2; i >= 0; i--) if (dist(pts[i], b) > 6) { a = pts[i]; break; }
    if (!a) return '';
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const ponta = d => [b[0] - 13 * Math.cos(ang + d), b[1] - 13 * Math.sin(ang + d)];
    const desce = mov.setaDy ? ` transform="translate(0 ${mov.setaDy})"` : '';
    return `<g${desce}>` + traco(pts, COR.seta, 4, 'stroke-dasharray="6 7"') + traco([ponta(0.5), b, ponta(-0.5)], COR.seta, 4) + '</g>';
  }

  function cena(mov) {
    return (mov.cena || []).map(c => traco([[c[1], c[2]], [c[3], c[4]]], COR.cena, 6)).join('');
  }

  function quadro(mov, u) {
    const j = juntas(mov, u);
    const d = pontoDor(mov, j);
    const rotulos = (mov.rotulos || []).map(r => texto(r[0], r[1], r[2], r[3])).join('');
    return desenhoCorpo(mov, j) + bola(d, 17, COR.dor, 'opacity="0.45"') + bola(d, 7, COR.dor) + rotulos;
  }

  const abre = (rotulo, faixa = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${-faixa} 400 ${300 + 2 * faixa}" role="img" aria-label="${rotulo}"><rect y="${-faixa}" width="400" height="${300 + 2 * faixa}" rx="14" fill="#14141a"/>`;
  const svgParado = (mov, u) => abre(mov.nome) + cena(mov) + quadro(mov, u) + seta(mov) + '</svg>';

  /* SVG animado autônomo (abre em qualquer navegador, sem JavaScript). */
  function svgAnimado(mov, quadros = 48, segundos = 6, legenda = false) {
    let s = abre(mov.nome, legenda ? 34 : 0) + cena(mov);
    if (legenda) s += texto(200, -10, mov.nome, '#6c67bd', 17) + texto(200, 322, mov.dose, '#f4f4f5', 13);
    for (let i = 0; i < quadros; i++) {
      const a = i / quadros, b = (i + 1) / quadros;
      const tempos = i === 0 ? `values="inline;none" keyTimes="0;${b}"` : `values="none;inline;none" keyTimes="0;${a};${b}"`;
      s += `<g display="${i === 0 ? 'inline' : 'none'}"><animate attributeName="display" ${tempos} calcMode="discrete" dur="${segundos}s" repeatCount="indefinite"/>${quadro(mov, a)}</g>`;
    }
    return s + seta(mov) + '</svg>';
  }

  const limpa = t => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const PALAVRAS_ALERTA = ['peito', 'falta de ar', 'infarto', 'desmai', 'cai', 'caiu', 'queda', 'bati', 'batida', 'acidente', 'atropel', 'fratura', 'quebr', 'febre', 'dormen', 'formig', 'sem forca', 'fraqueza', 'urina', 'xixi', 'evacu', 'inchad', 'estalo', 'estalou', 'sangr', 'avc', 'coracao', 'tombo', 'escorreg', 'adormec', 'braco esquerdo'];

  /* "dói embaixo nas costas" -> { regioes: ['lombar'], alerta: [] } */
  function entender(texto, cat) {
    const t = (' ' + limpa(texto) + ' ').replace(/ pe d[ao] (barriga|ouvido|estomago) /g, ' $1 ').replace(/ nervo do dente /g, ' dente ');
    const tem = w => t.includes(' ' + limpa(w) + ' ');
    const alerta = PALAVRAS_ALERTA.filter(w => w === 'cai' || w === 'avc' || w === 'bati' ? tem(w) : t.includes(' ' + w));
    let achou = cat.regioes.filter(r => r.busca.some(tem)).map(r => r.id);
    if (tem('entre os ombros')) achou = achou.filter(r => r !== 'ombro');
    const costas = tem('costas') || tem('costa') || tem('coluna') || tem('espinhaco');
    if (costas && !achou.includes('lombar') && !achou.includes('costas')) {
      if (/ (embaixo|baixo|final) /.test(t)) achou.push('lombar');
      else if (/ (cima|alto|alta) /.test(t)) achou.push('costas');
      else achou.push('lombar', 'costas');
    }
    if (!achou.length && (tem('perna') || tem('pernas') || tem('coxa'))) achou = ['quadril', 'joelho', 'tornozelo'];
    if (!achou.length && (tem('braco') || tem('cotovelo'))) achou = ['ombro', 'punho'];
    return { regioes: achou, alerta };
  }

  const motor = { juntas, quadro, cena, seta, svgParado, svgAnimado, entender, L, dist };
  if (typeof module !== 'undefined') module.exports = motor; else raiz.MOTOR = motor;
})(this);
