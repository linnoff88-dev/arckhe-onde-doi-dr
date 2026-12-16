# Playbook: From scratch to a dashboard for monitoring patients with pain

## What you’ll build

Two serverless pages that exchange data through links. The clinician creates a plan and generates a link. The patient opens it, watches an animation of the movement, logs their pain, and sends back a report link. The dashboard reads the link and displays any alerts.

```
PROFISSIONAL                         PACIENTE
monta o plano ──link #p=──────────►  aceita, vê o desenho
                                     anota dor e sinais (fica no celular)
painel com alertas ◄──link #r=─────  envia o relatório (WhatsApp)
```

The `#` keeps the data on the devices. The browser leaves out everything after the `#` when it requests the page from the server. The plan and report travel inside the links and stay on the two devices.

## Before you start

- Node 18 or later and Python 3 (tested with Node 24 and Python 3.12 on Linux on December 16, 2026).
- Git and a browser.
- Cost is zero. You can use Claude Code or Codex through your subscription to help with step 7. Both are optional.

## Final directory tree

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

Steps 1 through 6 build a small, complete version in your own directory (4 files, fewer than 150 lines). Step 7 takes you to the **kit**, the complete, tested version in this repository.

## Step 1. Set up the directory and the animation engine

Reuse the movements and illustrations from Onde Dói. 🧠 You

```bash
git clone https://github.com/linnoff88-dev/onde-doi
mkdir -p meu-dr/app meu-dr/tests
cp onde-doi/app/catalogo.js onde-doi/app/motor.js meu-dr/app/
cd meu-dr
```

Run `ls app` and look for `catalogo.js  motor.js`.

## Step 2. Put the plan and report in the link

Encode an object as short, link-safe text and calculate alerts. 🧠 You

The object is serialized to JSON, compressed with `CompressionStream('deflate-raw')` (built into the browser and Node 18+), and encoded as base64url. The resulting text contains only letters, numbers, `-`, and `_`, so it can go in a link.

Create `app/elo.js`.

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

The patient’s name comes from a link. `esc` ensures that the page displays incoming values as plain text.

Run `node -e "const E=require('./app/elo.js'); E.codificar({pac:'Ana'}).then(c => { console.log(c); return E.decodificar(c); }).then(console.log)"` → a short code (letters, digits, `-` and `_`) and, on the next line, `{ pac: 'Ana' }`.

## Step 3. Add the tests

Verify that data survives a round trip through a link and that alerts appear when expected. 🧠 You

Create `tests/teste.js`.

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

Run `node --test tests/teste.js` and look for `ℹ pass 3` and `ℹ fail 0`.

## Step 4. Build the clinician’s page

Generate a plan link and display patients alongside their alerts. 🧠 You

Patient records stay in `localStorage`, the storage the browser keeps for this page on the current device.

Create `app/profissional.html`.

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

Run `python3 -m http.server 8000` and open `http://localhost:8000/app/profissional.html`. The dropdown lists all 16 movements, including “Recolher o queixo” (Chin tuck) and “Orelha ao ombro” (Ear to shoulder). Leave the server running.

## Step 5. Build the patient’s page

Open the plan, display the animation, save pain scores, and generate a report. 🧠 You

Create `app/paciente.html`.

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

Open `http://localhost:8000/app/paciente.html` with nothing after the `#`. The page displays “Peça o link ao seu profissional.” (Ask your clinician for the link.)

## Step 6. Test the full workflow

Send a plan and receive a report. 🧠 You

Keep the server from step 4 running (`python3 -m http.server 8000`).

1. Open `http://localhost:8000/app/profissional.html`, enter “Ana,” select “Ponte” (Bridge), and click **Gerar link** (Generate link).
2. Open the link in a **private window** to simulate the patient’s phone. “Ana: Ponte” appears with the movement animation.
3. Enter a pain score of 8 and click **Salvar** (Save). The page displays “Não faça o movimento hoje e mande o relatório. Urgência: 192.” (Skip the movement today and send the report. Emergency number: 192.)
4. Click **Gerar relatório** (Generate report) and open the link in a **new tab** in the regular window to simulate the clinician’s computer. Reusing the dashboard tab would only change the `#` fragment, and the small version needs a page load to read the report.

The list should show `Ana: 1 dia(s) ⚠️ Dor 8 (limite 7)` (Ana, 1 day, ⚠️ pain score 8, threshold 7).

## Step 7. Go from the small version to the full version

Build out the dashboard in this repository. 🤖 Claude Code or Codex

Paste this prompt one part at a time and verify each part before moving on.

```
The meu-dr directory contains a clinician dashboard and a patient page that exchange plans and reports through links
(#p= and #r=), without a server. Implement the following in order, with node --test coverage for each rule:
1. Plan: support multiple movements (with a prescribed dose and times per day for each movement), a start date, a
   duration in days, and three thresholds: high pain, an increase in pain since the start, and days without a report.
   Validate and sanitize everything that comes from a link.
2. Patient page: consent before accepting the plan, a 0–10 pain scale, warning signs for the body region of each
   movement, a "Mark as done" control for each movement, an instruction to stop for the day if a warning sign
   appears or pain reaches the threshold, sharing via WhatsApp (wa.me), and a calendar reminder (.ics).
3. Dashboard: clinician profile (name, registration number, WhatsApp), summary metrics at the top (patients with
   alerts, patients with overdue reports, patients currently monitored, 7-day adherence, and average pain),
   a "Needs your attention" list with an "Acknowledge" button, a patient detail view with a pain chart and daily
   records, a QR code for the link, and a JSON backup.
Do not use a server or any external library other than an MIT-licensed QR code generator. Do not render any text
from a link as HTML.
```

After each of the three parts, the entire `node --test` suite must pass before you move on.

Run these checks on the finished kit in this repository.

```bash
cd .. && git clone https://github.com/linnoff88-dev/arckhe-onde-doi-dr && cd onde-doi-dr   # outside your meu-dr folder
node --test tests/teste.js                          # → ℹ pass 18, ℹ fail 0
npm i -D playwright && npx playwright install chromium   # uma vez, para o teste no navegador
node tests/navegador.mjs                            # → "tudo certo"
```

## Step 8. Publish

Put the dashboard online for free. 🧠 You

```bash
cd ../meu-dr          # go back to YOUR folder
git init -b main && git add -A && git commit -m "meu painel"
gh repo create meu-dr --public --source=. --push
gh api -X POST repos/<seu-usuario>/meu-dr/pages -f "source[branch]=main" -f "source[path]=/"
```

After 1 to 2 minutes, check that `https://<seu-usuario>.github.io/meu-dr/app/profissional.html` opens. This repository publishes through GitHub Actions (`.github/workflows/pages.yml`).

## Scheduling and monitoring

Everything runs when someone opens the page. The dashboard calculates alerts whenever it opens or receives a report. Each person’s data stays in their browser’s `localStorage`. Download a backup from the dashboard periodically.

## Troubleshooting

Rows 2 and 3 apply to the full kit. The small version silently ignores reports for unknown plans.

| What you see | Cause | Fix |
|---|---|---|
| The report link opens, but the dashboard stays the same | The dashboard was already open, so changing only the `#` fragment left the page loaded | Open the link in a new tab or listen for the `hashchange` event, as `app/profissional/index.html` does |
| “…é de um plano que não está neste navegador” (…is for a plan that isn’t in this browser) | The plan was created in another browser or the browser’s data was cleared | Open the backup in the dashboard |
| The link won’t open on an older phone | The browser lacks `CompressionStream` | Update the browser. The kit also accepts uncompressed links (`j…`) |
| `python3 -m http.server` fails | The port is in use | Use another port with `python3 -m http.server 8010` |

## Next steps

- To add a movement, add it with its source in [onde-doi](https://github.com/linnoff88-dev/onde-doi), then copy `catalogo.js` and `motor.js` again.
- For version 2, with automatic adjustments within clinician-defined rules and real-time alerts, see [ROADMAP.en.md](ROADMAP.en.md).