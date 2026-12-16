# Playbook: de cero a un panel para el seguimiento de pacientes con dolor

## Qué vas a construir

Dos páginas que se comunican mediante enlaces, sin servidor. El profesional prepara el plan y genera un enlace. El paciente lo abre, ve el movimiento ilustrado, registra el dolor y devuelve un enlace con el informe. El panel lee ese enlace y activa las alertas.

```
PROFISSIONAL                         PACIENTE
monta o plano ──link #p=──────────►  aceita, vê o desenho
                                     anota dor e sinais (fica no celular)
painel com alertas ◄──link #r=─────  envia o relatório (WhatsApp)
```

La parte de la dirección que sigue al `#` se queda en el navegador al cargar la página. El plan y el informe viajan dentro del enlace y se guardan únicamente en los dispositivos de las dos personas.

## Antes de empezar

- Node 18 o posterior y Python 3 (probado con Node 24 y Python 3.12 en Linux el 16/12/2026).
- Git y un navegador.
- Sin coste. Puedes usar Claude Code o Codex con tu suscripción para el paso 7. Su uso es opcional.

## Árbol de archivos final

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

En los pasos 1 a 6 crearás una versión pequeña y funcional en una carpeta propia (4 archivos, menos de 150 líneas). El paso 7 te lleva al **kit**, la versión completa y probada que contiene este repositorio.

## Paso 1. La carpeta y el motor de dibujo

El objetivo es reutilizar los movimientos y los dibujos de Onde Dói. 🧠 Tú

```bash
git clone https://github.com/linnoff88-dev/onde-doi
mkdir -p meu-dr/app meu-dr/tests
cp onde-doi/app/catalogo.js onde-doi/app/motor.js meu-dr/app/
cd meu-dr
```

Ejecuta `ls app` y comprueba que aparecen `catalogo.js  motor.js`.

## Paso 2. El vínculo entre el plan y el informe

El objetivo es convertir un objeto en texto breve que quepa en un enlace y calcular las alertas. 🧠 Tú

El objeto se convierte en JSON, se comprime con `CompressionStream('deflate-raw')`, disponible en el navegador y en Node 18 o posterior, y se codifica en base64url. El resultado solo contiene letras, números, `-` y `_`, por lo que se puede incluir en un enlace.

Crea el archivo `app/elo.js` con este contenido.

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

El nombre del paciente llega en un enlace. `esc` permite mostrarlo, al igual que los demás datos externos, como texto literal.

Ejecuta `node -e "const E=require('./app/elo.js'); E.codificar({pac:'Ana'}).then(c => { console.log(c); return E.decodificar(c); }).then(console.log)"` → un código corto (letras, números, `-` y `_`) y, en la línea de abajo, `{ pac: 'Ana' }`.

## Paso 3. Las pruebas

El objetivo es comprobar que el enlace conserva los datos al codificarlos y decodificarlos y que se activan las alertas. 🧠 Tú

Crea el archivo `tests/teste.js` con este contenido.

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

Ejecuta `node --test tests/teste.js` y comprueba que aparecen `ℹ pass 3` y `ℹ fail 0`.

## Paso 4. La página del profesional

El objetivo es generar el enlace al plan y mostrar la lista de pacientes con sus alertas. 🧠 Tú

El navegador guarda los datos de los pacientes en el `localStorage` de la página, únicamente en este dispositivo.

Crea el archivo `app/profissional.html` con este contenido.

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

Ejecuta `python3 -m http.server 8000` y abre `http://localhost:8000/app/profissional.html`. Comprueba que el selector muestra los 16 movimientos («Recolher o queixo», «Orelha ao ombro», etc.). Deja el servidor en marcha.

## Paso 5. La página del paciente

El objetivo es abrir el plan, mostrar el dibujo, registrar el dolor y generar el informe. 🧠 Tú

Crea el archivo `app/paciente.html` con este contenido.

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

Abre `http://localhost:8000/app/paciente.html` sin nada después del `#`. Debe aparecer «Peça o link ao seu profissional.» («Pídele el enlace a tu profesional»).

## Paso 6. El ciclo completo

El objetivo es comprobar que el plan llega al paciente y el informe vuelve al profesional. 🧠 Tú

Con el servidor del paso 4 en marcha (`python3 -m http.server 8000`), sigue estos pasos.

1. Abre `http://localhost:8000/app/profissional.html`, escribe «Ana», elige «Ponte» (puente) y pulsa **Gerar link** (Generar enlace).
2. Abre el enlace en una **ventana de incógnito** para simular el móvil de la paciente. Aparece «Ana: Ponte» con el dibujo animado.
3. Introduce un nivel de dolor de 8 y pulsa **Salvar** (Guardar). Aparece «Não faça o movimento hoje e mande o relatório. Urgência: 192.» («No hagas el movimiento hoy y envía el informe. Urgencias: 192»).
4. Pulsa **Gerar relatório** (Generar informe) y abre el enlace en una **pestaña nueva** de la ventana normal, que representa el equipo del profesional. En la misma pestaña del panel solo cambiaría el `#` y la página de la versión pequeña no se recargaría.

Comprueba que la lista muestra `Ana: 1 dia(s) ⚠️ Dor 8 (limite 7)`.

## Paso 7. De la versión pequeña a la completa

El objetivo es llegar al panel de este repositorio. 🤖 Claude Code o Codex

Pega esta solicitud por partes y comprueba cada una antes de pasar a la siguiente.

```
En la carpeta meu-dr hay un panel para el profesional y una página para el paciente que intercambian el plan y el informe mediante enlaces
(#p= y #r=), sin servidor. Implementa lo siguiente en este orden, con pruebas en node --test para cada regla:
1. Plan con varios movimientos (dosis y veces al día por movimiento), fecha de inicio, duración en días y tres umbrales:
   dolor alto, aumento del dolor desde el inicio y días sin informe. Valida y sanea todos los datos que lleguen del enlace.
2. Paciente: aceptación con consentimiento, escala de dolor de 0 a 10, señales de alerta de la zona de cada movimiento,
   opción de «marcar como hecho» para cada movimiento, aviso de suspender el ejercicio ese día si aparece una señal de alerta
   o si el dolor alcanza el límite, envío por WhatsApp (wa.me) y recordatorio de calendario (.ics).
3. Panel: perfil del profesional (nombre, número de colegiación, WhatsApp), indicadores en la parte superior (con alertas,
   sin informe dentro del plazo, en seguimiento, adherencia en los últimos 7 días, dolor medio), lista «Necesitan tu atención»
   con botón «Enterado», vista de detalle con gráfico del dolor y registro diario, código QR del enlace y copia de seguridad en JSON.
No uses servidor ni ninguna biblioteca externa salvo un generador de códigos QR con licencia MIT. No muestres como HTML
ningún texto que llegue desde un enlace.
```

Después de cada una de las tres partes, todas las pruebas de `node --test` deben pasar antes de continuar.

Para comprobar el kit completo de este repositorio, ejecuta estos comandos.

```bash
cd .. && git clone https://github.com/linnoff88-dev/arckhe-onde-doi-dr && cd onde-doi-dr   # fuera de tu carpeta meu-dr
node --test tests/teste.js                          # → ℹ pass 18, ℹ fail 0
npm i -D playwright && npx playwright install chromium   # uma vez, para o teste no navegador
node tests/navegador.mjs                            # → "tudo certo"
```

## Paso 8. Publicar

El objetivo es publicar el panel gratis. 🧠 Tú

```bash
cd ../meu-dr          # vuelve a TU carpeta
git init -b main && git add -A && git commit -m "meu painel"
gh repo create meu-dr --public --source=. --push
gh api -X POST repos/<seu-usuario>/meu-dr/pages -f "source[branch]=main" -f "source[path]=/"
```

Al cabo de uno o dos minutos, comprueba que se abre `https://<seu-usuario>.github.io/meu-dr/app/profissional.html`.
Este repositorio se publica mediante GitHub Actions (`.github/workflows/pages.yml`).

## Programación y seguimiento

Todo se ejecuta al abrir la página. El panel calcula las alertas cada vez que se abre o recibe un informe. Los datos se guardan en el `localStorage` del navegador de cada persona. Descarga periódicamente la copia de seguridad desde el panel.

## Cómo resolver problemas

La segunda y la tercera fila de la tabla corresponden al kit completo. La versión pequeña ignora sin aviso los informes de planes que desconoce.

| Qué ocurre | Causa | Solución |
|---|---|---|
| El informe se abre, pero el panel no cambia | El panel ya estaba abierto y solo cambió el `#`, por lo que la página no se recargó | Abre el enlace en una pestaña nueva o escucha el evento `hashchange`, como en `app/profissional/index.html` |
| «…é de um plano que não está neste navegador» («…pertenece a un plan que no está en este navegador») | El plan se creó en otro navegador o se borraron los datos del navegador | Abre la copia de seguridad en el panel |
| El enlace no se abre en un móvil antiguo | El navegador no admite `CompressionStream` | Actualiza el navegador. El kit también admite enlaces sin compresión (`j…`) |
| Falla `python3 -m http.server` | El puerto está ocupado | Usa otro puerto con `python3 -m http.server 8010` |

## Próximos pasos

- Para añadir un movimiento, incorpóralo a [onde-doi](https://github.com/linnoff88-dev/onde-doi) con su fuente y vuelve a copiar `catalogo.js` y `motor.js`.
- Para la versión 2, que incluye ajustes automáticos según las reglas del profesional y alertas en tiempo real, consulta [ROADMAP.es.md](ROADMAP.es.md).