# Onde Dói DR

**🇧🇷 [Português](README.md) · 🇺🇸 [English](README.en.md) · 🇪🇸 [Español](README.es.md)**

[![Onde Dói DR](capa/capa.png)](https://linnoff88-dev.github.io/arckhe-onde-doi-dr/guia/es/)

## Qué es

Un panel gratuito para que médicos y fisioterapeutas hagan un seguimiento de los pacientes con dolor entre consultas.
Durante la consulta, el profesional elige los movimientos y la dosis, firma el plan y lo entrega mediante un enlace
o un código QR. El paciente ve cada movimiento en una animación, marca los que hizo y anota su dolor del 0 al 10
todos los días. Cuando envía el informe por WhatsApp, el panel del profesional muestra las cifras y activa las alertas.
Funciona en el navegador, sin registro ni servidor, y no realiza diagnósticos.

- **Panel del profesional:** https://linnoff88-dev.github.io/arckhe-onde-doi-dr/app/profissional/
- **Pantalla del paciente** (se abre con el enlace del plan): https://linnoff88-dev.github.io/arckhe-onde-doi-dr/app/paciente/
- **Guía:** https://linnoff88-dev.github.io/arckhe-onde-doi-dr/guia/es/
- **Crear desde cero:** [PLAYBOOK.es.md](PLAYBOOK.es.md) · **Qué viene después:** [ROADMAP.es.md](ROADMAP.es.md)
- **De dónde sale cada movimiento y cada alerta:** [FONTES.md](FONTES.md) (en portugués)
- **Proyecto hermano, para que el paciente lo use por su cuenta:** [Onde Dói](https://github.com/linnoff88-dev/onde-doi)

## Pídeselo a tu IA

```
Lee el repositorio https://github.com/linnoff88-dev/arckhe-onde-doi-dr (el README, el FONTES.md, el ROADMAP.md y la carpeta app).
Explícame en términos sencillos cómo usaría esto un médico o fisioterapeuta con sus pacientes, qué hace el sistema
y qué no hace. No instales ni cambies nada hasta que te diga que sí.
```

## Cómo funciona para cada persona

| | Profesional | Paciente |
|---|---|---|
| Durante la consulta | Elige los movimientos (16, de 8 regiones), ajusta la dosis, indica cuándo quiere recibir avisos y firma el plan | Escanea el código QR o recibe el enlace y acepta el seguimiento |
| Todos los días | — | Ve las animaciones, marca los movimientos que hizo, anota el dolor del 0 al 10 e indica si apareció algún signo de alarma |
| Dolor en el límite o signo de alarma | — | La aplicación indica que suspenda los movimientos ese día, explica cuándo es una urgencia (192) y le pide que envíe el informe |
| Cuando lo acuerden | Abre el enlace del informe en el teléfono o en la computadora y se actualiza el panel de ese dispositivo | Pulsa «Enviar informe por WhatsApp» |
| En el panel | Cifras de la parte superior (con alerta, sin informe a tiempo, en seguimiento, movimientos realizados y dolor promedio), lista «Te necesita» y evolución de cada paciente | — |

**Qué no hace el sistema:** no envía avisos automáticos (el profesional solo ve lo que el paciente envía), no realiza
diagnósticos, no guarda nada en un servidor y no cobra nada. Antes de dar indicaciones a distancia, consulta las
normas de tu consejo profesional.

---

## Instalación técnica

Necesitas Node 18 o una versión posterior para ejecutar los comandos y las pruebas. Para abrir las páginas basta con el navegador.

```bash
git clone https://github.com/linnoff88-dev/arckhe-onde-doi-dr && cd onde-doi-dr
python3 -m http.server 8000               # painel em http://localhost:8000/app/profissional/
node --test tests/teste.js                # 18 testes do núcleo
npm i -D playwright && npx playwright install chromium   # uma vez, para o teste no navegador
node tests/navegador.mjs                  # ponta a ponta no navegador
node kit/dr.js movimentos                 # lista os movimentos
node kit/dr.js plano --pac "Ana" --mov ponte,gato --pro "Dra. X"   # gera o link do plano
node kit/dr.js ler "<link do plano ou do relatório>"              # mostra o que tem no link
```

| Archivo | Para qué sirve |
|---|---|
| `app/profissional/index.html` | Panel con perfil, creación de planes con enlace y QR, cifras, alertas, ficha del paciente y copia de seguridad |
| `app/paciente/index.html` | Aceptación del seguimiento, escala del dolor, signos de alarma, movimientos animados, informe por WhatsApp y recordatorio de calendario |
| `app/comum/elo.js` | Lógica central del plan, el diario, el informe, las alertas y las cifras del panel |
| `app/comum/catalogo.js`, `motor.js` | Movimientos e ilustraciones copiados sin cambios de [onde-doi](https://github.com/linnoff88-dev/onde-doi) (commit en `ORIGEM-onde-doi.txt`) |
| `app/comum/qrcode.js` | Generador de códigos QR (qrcode-generator, MIT) |
| `kit/dr.js` | Línea de comandos |
| `tests/teste.js`, `tests/navegador.mjs` | Pruebas |

**Cómo circulan los datos.** El plan va dentro del enlace, después del `#`. Esa parte de la dirección se queda en el
dispositivo cuando se carga la página. El diario se guarda en el `localStorage` del teléfono del paciente. El informe
también vuelve al profesional en un enlace, con `#r=`. El panel lo lee y lo guarda en el `localStorage` de su navegador.
El informe incluye el plan. Si el profesional lo abre en un dispositivo donde aún no figuraba ese paciente, el paciente
se añade al panel de ese dispositivo. Cada dispositivo guarda su propio panel. Para reunir los datos, usa la copia de
seguridad. Todo se guarda como JSON comprimido con deflate y codificado en base64url. El sistema limpia el contenido
que llega por enlace y lo muestra siempre como texto, sin interpretarlo como HTML.

**Alertas** (reglas en `avaliar()`, `app/comum/elo.js`):

| Alerta | Cuándo se activa | Color |
|---|---|---|
| Signo de alarma | El paciente marcó un signo de alarma (general o de alguna región del plan) | Rojo |
| Dolor intenso | Último valor de dolor ≥ límite del plan (7 por defecto) | Rojo |
| Aumento del dolor | Último valor de dolor − menor valor de los 3 primeros registros ≥ límite (3 por defecto) | Rojo |
| Sin informe | Días desde el último informe ≥ límite (3 por defecto) | Amarillo |
| Pocos movimientos | Menos del 50 % de los movimientos realizados en los últimos 7 días | Amarillo |

Al pulsar «Enterado», se desactivan las alertas rojas que ya se han visto. Si otro día se registra un problema, la alerta se vuelve a activar.

**Pruebas.** `tests/teste.js` comprueba el envío del plan y la devolución del informe por enlace, la validación de los
datos externos (tamaños, movimientos desconocidos, fechas no válidas y códigos demasiado grandes), los signos de alarma
por región, el registro diario, cada alerta, la opción «Enterado», el cumplimiento del plan, las cifras del panel, el
escape de HTML, el enlace de WhatsApp, el recordatorio de calendario, el gráfico y la línea de comandos.
`tests/navegador.mjs` recorre todo el proceso en dos navegadores (profesional y paciente) y verifica que el HTML de un
nombre se muestra como texto y que el sistema rechaza el informe de un plan desconocido.

## El proceso, de principio a fin

1. 🧠 Decidir el cambio (movimiento nuevo, regla de alerta o pantalla).
2. 🤖 Incorporar todo movimiento o región nuevos primero en [onde-doi](https://github.com/linnoff88-dev/onde-doi), con su fuente. Después, copiar `catalogo.js` y `motor.js` a `app/comum/` y actualizar `ORIGEM-onde-doi.txt`.
3. 🤖 Si cambia una regla de alerta o una cifra del panel, modificar `app/comum/elo.js` y la prueba correspondiente en `tests/teste.js`.
4. ⚙️ Ejecutar `node --test tests/teste.js` y `node tests/navegador.mjs`.
5. 🧠 Abrir el panel con «Ver con pacientes de ejemplo» y revisar las pantallas.
6. 🤖 Actualizar la guía (`guia/`) y los archivos README si cambia algo que se muestra al usuario.
7. 🧠 Ejecutar `git commit` y `git push`. GitHub Pages publica automáticamente.

## Límites

Los movimientos proceden de folletos para pacientes (NHS, Versus Arthritis, AAOS). Algunos se diseñaron para personas
con artritis o en recuperación de una lesión. Ningún fisioterapeuta ha revisado el conjunto. El profesional que firma
el plan decide qué movimientos indica. Los datos se guardan en el navegador. Si se borran los datos del navegador, se
pierde el panel. La copia de seguridad permite recuperarlo. El profesional solo recibe la información que el paciente envía.