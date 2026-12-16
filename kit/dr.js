#!/usr/bin/env node
/* Linha de comando do Onde Dói DR.
 *   node kit/dr.js movimentos                         lista os movimentos (id, região, dose da fonte)
 *   node kit/dr.js plano --pac NOME --mov id1,id2 [--pro "Dra. X"] [--reg CRM] [--whats 11999990000]
 *                        [--inicio AAAA-MM-DD] [--dias 28] [--dor 7] [--subida 3] [--sem 3] [--ori "texto"]
 *                                                      gera o link do plano para o paciente
 *   node kit/dr.js ler <link ou código>               mostra o que há num link de plano ou de relatório
 * Endereço do app: variável ODR_APP (padrão https://linnoff88-dev.github.io/arckhe-onde-doi-dr/app/). */
const E = require('../app/comum/elo.js');
const C = require('../app/comum/catalogo.js');
const APP = (process.env.ODR_APP || 'https://linnoff88-dev.github.io/arckhe-onde-doi-dr/app/').replace(/\/?$/, '/');

const [cmd, ...resto] = process.argv.slice(2);
const opc = {};
for (let i = 0; i < resto.length; i++) if (resto[i].startsWith('--')) opc[resto[i].slice(2)] = resto[++i];
const movNome = id => (C.movimentos.find(m => m.id === id) || { nome: id }).nome;

(async () => {
  if (cmd === 'movimentos') {
    C.movimentos.forEach(m => console.log(`${m.id.padEnd(22)} ${m.regiao.padEnd(10)} ${m.dose}`));
  } else if (cmd === 'plano') {
    if (!opc.pac || !opc.mov) throw new Error('faltam --pac e --mov');
    const p = E.criarPlano({ pro: { nome: opc.pro || '', reg: opc.reg || '', whats: opc.whats || '' }, pac: opc.pac,
      movs: opc.mov.split(',').map(id => ({ id: id.trim() })), inicio: opc.inicio, dias: opc.dias,
      lim: { dor: opc.dor, subida: opc.subida, sem: opc.sem }, ori: opc.ori }, C);
    console.log(`Plano ${p.id} para ${p.pac}: ${p.movs.map(m => movNome(m.id)).join(', ')}; ${p.dias} dias desde ${p.inicio}.`);
    console.log(APP + 'paciente/#p=' + await E.codificar(p));
  } else if (cmd === 'ler') {
    const alvo = resto[0] || '';
    const cod = E.extrairCodigo(alvo, 'p') || E.extrairCodigo(alvo, 'r');
    if (!cod) throw new Error('não achei código de plano (#p=) nem de relatório (#r=)');
    const obj = await E.decodificar(cod);
    if (obj.t === 'p') {
      const p = E.validarPlano(obj, C);
      console.log(`Plano ${p.id} v${p.versao} de ${p.pro.nome || '(sem nome)'} para ${p.pac}, ${p.dias} dias desde ${p.inicio}`);
      p.movs.forEach(m => console.log(`  - ${movNome(m.id)}: ${m.dose || '(dose da fonte)'}${m.vezes > 1 ? `, ${m.vezes}x ao dia` : ''}`));
      console.log(`  avisa com dor >= ${p.lim.dor}, subida de ${p.lim.subida}, ${p.lim.sem} dias sem relatório`);
    } else {
      const r = E.validarRelatorio(obj);
      console.log(`Relatório do plano ${r.plano} (${r.pac}), enviado ${r.env}`);
      r.regs.forEach(x => console.log(`  ${x.d}  dor ${x.dor ?? '-'}  feitos ${x.f.length}${x.s.length ? '  SINAL: ' + x.s.join('; ') : ''}${x.n ? '  "' + x.n + '"' : ''}`));
    }
  } else {
    console.log('Uso: node kit/dr.js movimentos | plano --pac NOME --mov id1,id2 [...] | ler <link>');
    process.exitCode = cmd ? 1 : 0;
  }
})().catch(e => { console.error('Erro: ' + e.message); process.exit(1); });
