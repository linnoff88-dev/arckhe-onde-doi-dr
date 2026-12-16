# Onde Dói DR

**🇧🇷 [Português](README.md) · 🇺🇸 [English](README.en.md) · 🇪🇸 [Español](README.es.md)**

[![Onde Dói DR](capa/capa.png)](https://linnoff88-dev.github.io/arckhe-onde-doi-dr/guia/)

## O que é

Um painel grátis para médico e fisioterapeuta acompanharem o paciente com dor entre uma consulta e outra. Na
consulta, o profissional escolhe os movimentos e a dose, assina o plano e entrega por link ou QR code. O paciente
vê cada movimento desenhado em animação, marca o que fez e anota a dor de 0 a 10 todo dia. Quando envia o
relatório pelo WhatsApp, o painel do profissional mostra os números e acende os alertas. Roda no navegador, sem
cadastro e sem servidor, e não faz diagnóstico.

- **Painel do profissional:** https://linnoff88-dev.github.io/arckhe-onde-doi-dr/app/profissional/
- **Tela do paciente** (abre pelo link do plano): https://linnoff88-dev.github.io/arckhe-onde-doi-dr/app/paciente/
- **Guia:** https://linnoff88-dev.github.io/arckhe-onde-doi-dr/guia/
- **Construir do zero:** [PLAYBOOK.md](PLAYBOOK.md) · **O que vem depois:** [ROADMAP.md](ROADMAP.md)
- **De onde vem cada movimento e cada alerta:** [FONTES.md](FONTES.md)
- **Projeto irmão, para o paciente sozinho:** [Onde Dói](https://github.com/linnoff88-dev/onde-doi)

## Peça para a sua IA

```
Leia o repositório https://github.com/linnoff88-dev/arckhe-onde-doi-dr (o README, o FONTES.md, o ROADMAP.md e a pasta app).
Me explique em linguagem simples como um médico ou fisioterapeuta usaria isso com os pacientes, o que o sistema
faz e o que ele não faz. Não instale nem mude nada antes do meu sim.
```

## Como funciona, do lado de cada um

| | Profissional | Paciente |
|---|---|---|
| Na consulta | Escolhe os movimentos (16, de 8 regiões), ajusta a dose, marca quando quer ser avisado e assina o plano | Lê o QR code ou recebe o link e aceita o acompanhamento |
| Todo dia | — | Vê os desenhos, marca o que fez, anota a dor de 0 a 10 e responde se apareceu algum sinal de alerta |
| Dor no limite ou sinal de alerta | — | O app manda parar os movimentos naquele dia, mostra quando é urgência (192) e pede para enviar o relatório |
| Quando combinarem | Toca no link do relatório, no celular ou no computador, e o painel daquele aparelho atualiza | Toca em "Enviar relatório pelo WhatsApp" |
| No painel | Números do topo (com alerta, sem relatório no prazo, em acompanhamento, movimentos feitos, dor média), lista "Precisa de você" e a evolução de cada paciente | — |

**O que o sistema não faz:** não avisa ninguém sozinho (o profissional só vê o que o paciente enviou), não faz
diagnóstico, não guarda nada em servidor e não cobra nada. Antes de orientar a distância, confira as regras do
seu conselho profissional.

---

## Instalação técnica

Precisa de Node 18 ou mais novo para os comandos e testes. As páginas não precisam de nada além do navegador.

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

| Arquivo | Para que serve |
|---|---|
| `app/profissional/index.html` | painel: perfil, novo plano com link e QR, números, alertas, detalhe do paciente, cópia de segurança |
| `app/paciente/index.html` | aceite, régua da dor, sinais de alerta, movimentos animados, relatório pelo WhatsApp, lembrete de calendário |
| `app/comum/elo.js` | o núcleo: plano, diário, relatório, alertas e números do painel |
| `app/comum/catalogo.js`, `motor.js` | movimentos e desenhos, copiados sem mudança do [onde-doi](https://github.com/linnoff88-dev/onde-doi) (commit em `ORIGEM-onde-doi.txt`) |
| `app/comum/qrcode.js` | gerador de QR code (qrcode-generator, MIT) |
| `kit/dr.js` | linha de comando |
| `tests/teste.js`, `tests/navegador.mjs` | testes |

**Como os dados andam.** O plano vai dentro do link, depois do `#`: essa parte do endereço não sai do aparelho
quando a página carrega. O diário fica no `localStorage` do celular do paciente. O relatório volta ao profissional
também num link com `#r=`, que o painel lê e guarda no `localStorage` do navegador dele. O relatório leva o plano
junto: se o profissional abrir num aparelho que ainda não tinha aquele paciente, ele entra ali também. Cada aparelho
guarda o próprio painel; para juntar, use a cópia de segurança. Tudo é JSON comprimido
(deflate) em base64url. Todo texto que chega por link é limpo e mostrado como texto, nunca como HTML.

**Alertas** (regras em `avaliar()`, `app/comum/elo.js`):

| Alerta | Quando acende | Cor |
|---|---|---|
| Sinal de alerta | o paciente marcou um sinal (gerais + os das regiões do plano) | vermelho |
| Dor alta | última dor ≥ limite do plano (padrão 7) | vermelho |
| Dor subindo | última dor − menor dor dos 3 primeiros registros ≥ limite (padrão 3) | vermelho |
| Sem relatório | dias desde o último relatório ≥ limite (padrão 3) | amarelo |
| Poucos movimentos | menos de 50% feitos nos últimos 7 dias | amarelo |

"Ciente" apaga os alertas vermelhos já vistos; um dia novo com problema acende de novo.

**Testes.** `tests/teste.js` cobre: plano e relatório indo e voltando pelo link; limpeza do que vem de fora
(tamanhos, movimentos desconhecidos, datas inválidas, código grande demais); sinais por região; registro do dia;
cada alerta, o "ciente" e a adesão; os números do painel; escape de HTML; link do WhatsApp; lembrete de calendário;
gráfico; linha de comando. `tests/navegador.mjs` faz o caminho inteiro em dois navegadores (profissional e
paciente) e confere que nome com HTML não vira código e que relatório de plano desconhecido é recusado.

## O processo, do início ao fim

1. 🧠 Decidir a mudança (movimento novo, regra de alerta, tela).
2. 🤖 Movimento ou região nova: entra primeiro no [onde-doi](https://github.com/linnoff88-dev/onde-doi), com a fonte; depois copiar `catalogo.js` e `motor.js` para `app/comum/` e atualizar `ORIGEM-onde-doi.txt`.
3. 🤖 Regra de alerta ou número do painel: mudar `app/comum/elo.js` e o teste correspondente em `tests/teste.js`.
4. ⚙️ `node --test tests/teste.js` e `node tests/navegador.mjs`.
5. 🧠 Abrir o painel com "Ver com pacientes de exemplo" e olhar as telas.
6. 🤖 Atualizar o guia (`guia/`) e os READMEs se mudar o que a pessoa vê.
7. 🧠 `git commit` e `git push`; o GitHub Pages publica sozinho.

## Limites

Os movimentos vêm de folhetos para pacientes (NHS, Versus Arthritis, AAOS), alguns feitos para artrite ou
recuperação de lesão, e nenhum fisioterapeuta revisou o conjunto: a indicação é do profissional que assina o plano.
Os dados ficam no navegador: quem limpa o navegador perde o painel, por isso existe a cópia de segurança. O
profissional só fica sabendo do que o paciente enviar.
