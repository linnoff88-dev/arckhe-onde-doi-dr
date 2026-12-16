# Playbook: do zero ao painel que acompanha o paciente com dor

## O que você vai construir

Duas páginas que conversam por link, sem servidor. O profissional monta o plano e gera um link. O paciente abre,
vê o movimento desenhado, anota a dor e devolve um link de relatório. O painel lê esse link e acende os alertas.

```
PROFISSIONAL                         PACIENTE
monta o plano ──link #p=──────────►  aceita, vê o desenho
                                     anota dor e sinais (fica no celular)
painel com alertas ◄──link #r=─────  envia o relatório (WhatsApp)
```

Por que o `#`: a parte do endereço depois do `#` não vai para o servidor quando a página carrega. O plano e o
relatório viajam dentro do link e ficam só nos aparelhos das duas pessoas.

## Antes de começar

- Node 18 ou mais novo e Python 3 (testado com Node 24 e Python 3.12, Linux, em 16/12/2026).
- Git e um navegador.
- Custo: zero. O Claude Code ou o Codex ajudam no passo 7, pela sua assinatura, mas não são obrigatórios.

## Árvore final

```
onde-doi-dr/
  app/profissional/index.html   painel: plano com link e QR, números, alertas, detalhe do paciente
  app/paciente/index.html       aceite, régua da dor, sinais, movimentos animados, relatório
  app/comum/elo.js              núcleo: plano, diário, relatório, alertas e números
  app/comum/catalogo.js         movimentos, regiões e sinais de alerta (do onde-doi)
  app/comum/motor.js            desenho animado dos movimentos (do onde-doi)
  app/comum/qrcode.js           gerador de QR code (MIT)
  app/comum/estilo.css          visual comum
  kit/dr.js                     linha de comando
  tests/teste.js                testes do núcleo
  tests/navegador.mjs           ponta a ponta no navegador
```

Os passos 1 a 6 montam uma versão pequena e completa numa pasta sua (4 arquivos, menos de 150 linhas). O passo 7
leva ao **kit**: a versão completa e testada, que é este repositório.

## Passo 1. Pasta e o motor de desenho

Objetivo: reaproveitar os movimentos e os desenhos do Onde Dói. 🧠 você

```bash
git clone https://github.com/linnoff88-dev/onde-doi
mkdir -p meu-dr/app meu-dr/tests
cp onde-doi/app/catalogo.js onde-doi/app/motor.js meu-dr/app/
cd meu-dr
```

Conferência: `ls app` → `catalogo.js  motor.js`

## Passo 2. O elo: plano e relatório dentro do link

Objetivo: transformar um objeto em texto curto para link e calcular os alertas. 🧠 você

O objeto vira JSON, é comprimido com `CompressionStream('deflate-raw')` (compressão que já vem no navegador e no
Node 18+) e vira base64url, um texto só com letras, números, `-` e `_`, que pode ir num link.

Arquivo `app/elo.js`:

```js
/* elo.js — leva o plano e o relatório dentro do link e calcula os alertas. */
(function (raiz) {
  const b64 = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const deB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
  const passa = async (bytes, fluxo) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(fluxo)).arrayBuffer());

  async function codificar(obj) {
    return b64(await passa(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('deflate-raw')));
  }
  async function decodificar(codigo) {
    if (!/^[A-Za-z0-9_-]{1,20000}$/.test(codigo)) throw new Error('código inválido');
    return JSON.parse(new TextDecoder().decode(await passa(deB64(codigo), new DecompressionStream('deflate-raw'))));
  }
  const hoje = () => new Date().toLocaleDateString('sv-SE'); // AAAA-MM-DD no fuso local

  /* regs = [{ d, dor, sinal }] em ordem de data */
  function avaliar(plano, regs) {
    const alertas = [], ult = regs[regs.length - 1];
    if (regs.some(r => r.sinal)) alertas.push('Sinal de alerta relatado');
    if (ult && ult.dor >= plano.limite) alertas.push(`Dor ${ult.dor} (limite ${plano.limite})`);
    if (ult && regs.length > 1 && ult.dor - regs[0].dor >= 3) alertas.push(`Dor subiu ${ult.dor - regs[0].dor} pontos`);
    return alertas;
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

  const elo = { codificar, decodificar, hoje, avaliar, esc };
  if (typeof module !== 'undefined') module.exports = elo; else raiz.ELO = elo;
})(this);
```

`esc` existe porque o nome do paciente vem de um link: tudo que vem de fora é mostrado como texto, nunca como HTML.

Conferência: `node -e "const E=require('./app/elo.js'); E.codificar({pac:'Ana'}).then(c => { console.log(c); return E.decodificar(c); }).then(console.log)"` → um código curto (letras, números, `-` e `_`) e, na linha de baixo, `{ pac: 'Ana' }`

## Passo 3. Os testes

Objetivo: provar que o link vai e volta e que os alertas acendem. 🧠 você

Arquivo `tests/teste.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../app/elo.js');

test('plano vai e volta pelo link', async () => {
  const plano = { id: 'a1', pac: 'Ana', mov: 'ponte', limite: 7 };
  assert.deepEqual(await E.decodificar(await E.codificar(plano)), plano);
  await assert.rejects(E.decodificar('<script>'), /inválido/);
});

test('alertas: sinal, dor no limite e subida', () => {
  const plano = { limite: 7 };
  assert.deepEqual(E.avaliar(plano, [{ dor: 3 }, { dor: 4 }]), []);
  assert.equal(E.avaliar(plano, [{ dor: 3 }, { dor: 7 }]).length, 2);
  assert.deepEqual(E.avaliar(plano, [{ dor: 2, sinal: true }]), ['Sinal de alerta relatado']);
});

test('texto vira texto, não HTML', () => {
  assert.equal(E.esc('<b>'), '&#60;b&#62;');
});
```

Conferência: `node --test tests/teste.js` → `ℹ pass 3` e `ℹ fail 0`

## Passo 4. A página do profissional

Objetivo: gerar o link do plano e mostrar os pacientes com os alertas. 🧠 você

Os pacientes ficam no `localStorage`: a memória que o navegador guarda para esta página, só neste aparelho.

Arquivo `app/profissional.html`:

```html
<!doctype html>
<html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Painel</title>
<body style="font:17px system-ui;max-width:720px;margin:20px auto;padding:0 12px">
<h1>Painel do profissional</h1>
<h2>Novo plano</h2>
<p><input id="pac" placeholder="Nome do paciente"> <select id="mov"></select>
   Avisar com dor ≥ <input id="limite" type="number" value="7" style="width:4em"> <button id="gerar">Gerar link</button></p>
<p id="link" style="word-break:break-all"></p>
<h2>Pacientes</h2>
<ul id="lista"></ul>
<script src="catalogo.js"></script><script src="elo.js"></script>
<script>
const $ = id => document.getElementById(id), base = JSON.parse(localStorage.getItem('dr') || '{}');
CATALOGO.movimentos.forEach(m => $('mov').add(new Option(m.nome, m.id)));
$('gerar').onclick = async () => {
  const plano = { id: Math.random().toString(36).slice(2, 10), pac: $('pac').value, mov: $('mov').value, limite: +$('limite').value };
  base[plano.id] = { plano, regs: [] }; localStorage.setItem('dr', JSON.stringify(base));
  $('link').textContent = new URL('paciente.html#p=' + await ELO.codificar(plano), location.href).href; lista();
};
function lista() {
  $('lista').innerHTML = Object.values(base).map(p => {
    const a = ELO.avaliar(p.plano, p.regs);
    return `<li><b>${ELO.esc(p.plano.pac)}</b>: ${p.regs.length} dia(s) ${a.length ? '⚠️ ' + ELO.esc(a.join('; ')) : '· em dia'}</li>`;
  }).join('');
}
(async () => {
  const m = location.hash.match(/#r=([A-Za-z0-9_-]+)/);
  if (m) {
    const r = await ELO.decodificar(m[1]);
    if (base[r.id]) { base[r.id].regs = r.regs; localStorage.setItem('dr', JSON.stringify(base)); }
    history.replaceState(null, '', location.pathname);
  }
  lista();
})();
</script>
</body></html>
```

Conferência: `python3 -m http.server 8000` e abra `http://localhost:8000/app/profissional.html` → o seletor lista os
16 movimentos (Recolher o queixo, Orelha ao ombro, …). Deixe o servidor rodando.

## Passo 5. A página do paciente

Objetivo: abrir o plano, mostrar o desenho, guardar a dor e gerar o relatório. 🧠 você

Arquivo `app/paciente.html`:

```html
<!doctype html>
<html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Meu plano</title>
<body style="font:17px system-ui;max-width:520px;margin:20px auto;padding:0 12px">
<h1 id="titulo">Meu plano</h1>
<div id="desenho"></div>
<p>Dor hoje (0 a 10): <input id="dor" type="number" min="0" max="10" style="width:4em">
   <label><input id="sinal" type="checkbox"> apareceu sinal de alerta</label> <button id="salvar">Salvar</button></p>
<p id="aviso"></p>
<p><button id="relatorio">Gerar relatório</button></p>
<p id="link" style="word-break:break-all"></p>
<script src="catalogo.js"></script><script src="motor.js"></script><script src="elo.js"></script>
<script>
const $ = id => document.getElementById(id);
let st = JSON.parse(localStorage.getItem('pac') || 'null');
(async () => {
  const m = location.hash.match(/#p=([A-Za-z0-9_-]+)/);
  if (m) { st = { plano: await ELO.decodificar(m[1]), regs: [] }; localStorage.setItem('pac', JSON.stringify(st)); history.replaceState(null, '', location.pathname); }
  if (!st) { $('titulo').textContent = 'Peça o link ao seu profissional.'; return; }
  const mov = CATALOGO.movimentos.find(x => x.id === st.plano.mov);
  $('titulo').textContent = `${st.plano.pac}: ${mov.nome}`;
  let t = 0; setInterval(() => { t = (t + 0.01) % 1; $('desenho').innerHTML = MOTOR.svgParado(mov, t); }, 60);
})();
$('salvar').onclick = () => {
  const reg = { d: ELO.hoje(), dor: +$('dor').value, sinal: $('sinal').checked };
  st.regs = st.regs.filter(r => r.d !== reg.d).concat(reg);
  localStorage.setItem('pac', JSON.stringify(st));
  const pare = reg.sinal || reg.dor >= st.plano.limite;
  $('aviso').textContent = pare ? 'Não faça o movimento hoje e mande o relatório. Urgência: 192.' : 'Guardado.';
};
$('relatorio').onclick = async () => {
  $('link').textContent = new URL('profissional.html#r=' + await ELO.codificar({ id: st.plano.id, regs: st.regs }), location.href).href;
};
</script>
</body></html>
```

Conferência: abra `http://localhost:8000/app/paciente.html` sem nada depois do `#` → "Peça o link ao seu profissional."

## Passo 6. O ciclo inteiro

Objetivo: ver o plano ir e o relatório voltar. 🧠 você

Com o servidor do passo 4 rodando (`python3 -m http.server 8000`):

1. Abra `http://localhost:8000/app/profissional.html`, escreva "Ana", escolha "Ponte" e toque em **Gerar link**.
2. Abra o link numa **janela anônima** (é o celular da paciente). Aparece "Ana: Ponte" com o desenho se mexendo.
3. Escreva dor 8 e toque em **Salvar** → "Não faça o movimento hoje e mande o relatório. Urgência: 192."
4. Toque em **Gerar relatório** e abra o link numa **aba nova** da janela normal (é o computador do profissional).
   Na mesma aba do painel só o `#` mudaria e a página pequena não recarrega.

Conferência: a lista mostra `Ana: 1 dia(s) ⚠️ Dor 8 (limite 7)`.

## Passo 7. Da versão pequena à completa

Objetivo: chegar ao painel deste repositório. 🤖 Claude Code ou Codex

Cole este pedido, uma parte por vez, conferindo cada uma antes da próxima:

```
Na pasta meu-dr há um painel de profissional e uma página de paciente que trocam plano e relatório por link
(#p= e #r=), sem servidor. Faça, nesta ordem, com testes em node --test para cada regra:
1. Plano com vários movimentos (dose e vezes ao dia por movimento), início, duração em dias e três limites:
   dor alta, subida desde o começo e dias sem relatório. Valide e limpe tudo que vem do link.
2. Paciente: aceite com consentimento, régua de dor 0 a 10, sinais de alerta da região de cada movimento,
   "marcar como feito" por movimento, aviso de parar no dia de sinal ou dor no limite, envio pelo WhatsApp
   (wa.me) e lembrete de calendário (.ics).
3. Painel: perfil do profissional (nome, registro, WhatsApp), números no topo (com alerta, sem relatório no
   prazo, em acompanhamento, adesão de 7 dias, dor média), lista "Precisa de você" com botão "Ciente",
   detalhe com gráfico da dor e dia a dia, QR code do link, cópia de segurança em JSON.
Não use servidor nem biblioteca externa além de um gerador de QR code MIT. Não mostre nenhum texto vindo de
link como HTML.
```

Depois de cada uma das três partes, `node --test` tem de passar inteiro antes de seguir.

Conferência no kit pronto (este repositório):

```bash
cd .. && git clone https://github.com/linnoff88-dev/arckhe-onde-doi-dr && cd onde-doi-dr   # fora da sua pasta meu-dr
node --test tests/teste.js                          # → ℹ pass 18, ℹ fail 0
npm i -D playwright && npx playwright install chromium   # uma vez, para o teste no navegador
node tests/navegador.mjs                            # → "tudo certo"
```

## Passo 8. Publicar

Objetivo: deixar o painel no ar, grátis. 🧠 você

```bash
cd ../meu-dr          # volte para a SUA pasta
git init -b main && git add -A && git commit -m "meu painel"
gh repo create meu-dr --public --source=. --push
gh api -X POST repos/<seu-usuario>/meu-dr/pages -f "source[branch]=main" -f "source[path]=/"
```

Conferência: depois de 1 a 2 minutos, `https://<seu-usuario>.github.io/meu-dr/app/profissional.html` abre.
Este repositório publica por GitHub Actions (`.github/workflows/pages.yml`).

## Agendamento e monitoramento

Não há nada agendado: tudo roda quando alguém abre a página. O "monitoramento" são os alertas calculados toda vez
que o painel abre ou recebe um relatório. Os dados ficam no `localStorage` do navegador de cada um: no painel,
baixe a cópia de segurança de vez em quando.

## Quando der errado

As linhas 2 e 3 valem para o kit completo; a versão pequena ignora relatório de plano desconhecido sem avisar.

| O que aparece | Causa | Correção |
|---|---|---|
| O relatório abre, mas o painel não muda | O painel já estava aberto e só o `#` mudou: a página não recarrega | Abrir numa aba nova, ou ouvir o evento `hashchange` (feito em `app/profissional/index.html`) |
| "…é de um plano que não está neste navegador" | O plano foi criado em outro navegador ou o navegador foi limpo | Abrir a cópia de segurança no painel |
| O link não abre no celular antigo | O navegador não tem `CompressionStream` | Atualizar o navegador; o kit também aceita links sem compressão (`j…`) |
| `python3 -m http.server` falha | A porta está ocupada | Use outra porta: `python3 -m http.server 8010` |

## Próximos passos

- Movimento novo: acrescente no [onde-doi](https://github.com/linnoff88-dev/onde-doi), com a fonte, e copie
  `catalogo.js` e `motor.js` de novo.
- Versão 2 (ajuste automático dentro de regras do profissional, alerta em tempo real): veja o [ROADMAP.md](ROADMAP.md).
