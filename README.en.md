# Onde Dói DR

**🇧🇷 [Português](README.md) · 🇺🇸 [English](README.en.md) · 🇪🇸 [Español](README.es.md)**

[![Onde Dói DR](capa/capa.png)](https://linnoff88-dev.github.io/arckhe-onde-doi-dr/guia/en/)

## What it is

A free dashboard for doctors and physical therapists to follow up with patients experiencing pain between appointments.
During the appointment, the clinician selects the exercises, sets how much to do, signs the plan, and shares it via a
link or QR code. The patient sees an animated illustration of each exercise, checks off what they did, and records their
pain on a scale of 0 to 10 each day. When the patient sends a report through WhatsApp, the clinician’s dashboard shows
the numbers and flags any alerts. It runs in the browser without an account or a server and does not provide diagnoses.

- **Clinician dashboard:** https://linnoff88-dev.github.io/arckhe-onde-doi-dr/app/profissional/
- **Patient screen** (opens from the plan link): https://linnoff88-dev.github.io/arckhe-onde-doi-dr/app/paciente/
- **Guide:** https://linnoff88-dev.github.io/arckhe-onde-doi-dr/guia/en/
- **Build from scratch:** [PLAYBOOK.en.md](PLAYBOOK.en.md) · **What’s next:** [ROADMAP.en.md](ROADMAP.en.md)
- **Sources for each exercise and alert:** [FONTES.md](FONTES.md) (in Portuguese)
- **Companion project for patients to use on their own:** [Onde Dói](https://github.com/linnoff88-dev/onde-doi)

## Ask your AI

```
Read the repository at https://github.com/linnoff88-dev/arckhe-onde-doi-dr (the README.en.md, FONTES.md, ROADMAP.en.md, and the app folder).
Explain in plain language how a doctor or physical therapist would use this with patients, what the system does,
and what it does not do. Do not install or change anything until I say yes.
```

## How it works for clinicians and patients

| | Clinician | Patient |
|---|---|---|
| At the appointment | Selects exercises (16 across 8 body regions), sets how much to do, chooses when to be alerted, and signs the plan | Scans the QR code or receives the link and agrees to follow-up |
| Every day | — | Views the illustrations, checks off completed exercises, records pain from 0 to 10, and indicates whether any warning signs appeared |
| Pain reaches the threshold or a warning sign appears | — | The app tells the patient to stop the exercises for the day, explains when to call emergency services (192), and asks them to send the report |
| At the agreed time | Opens the report link on a phone or computer, and the dashboard on that device updates | Taps “Send report via WhatsApp” |
| On the dashboard | Sees the figures at the top (patients with alerts, overdue reports, patients being followed, completed exercises, and average pain), the “Needs your attention” list, and each patient’s progress | — |

**What the system does not do:** It sends no automatic notifications. The clinician only sees what the patient sends.
It provides no diagnoses, stores no data on a server, and charges no fees. Check your professional board’s rules
before providing guidance remotely.

---

## Technical setup

The commands and tests require Node.js 18 or later. The pages themselves only need a browser.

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

| File | Purpose |
|---|---|
| `app/profissional/index.html` | Dashboard with a profile, new plans with links and QR codes, figures, alerts, patient details, and backup |
| `app/paciente/index.html` | Consent, pain scale, warning signs, animated exercises, WhatsApp reporting, and calendar reminder |
| `app/comum/elo.js` | Core logic for plans, daily logs, reports, alerts, and dashboard figures |
| `app/comum/catalogo.js`, `motor.js` | Exercises and illustrations copied as-is from [onde-doi](https://github.com/linnoff88-dev/onde-doi) (commit recorded in `ORIGEM-onde-doi.txt`) |
| `app/comum/qrcode.js` | QR code generator (qrcode-generator, MIT) |
| `kit/dr.js` | Command-line interface |
| `tests/teste.js`, `tests/navegador.mjs` | Tests |

**How the data moves.** The plan is stored in the link after the `#`. That part of the address stays on the device
when the page loads. The daily log stays in the patient’s phone browser’s `localStorage`. The report also goes back to
the clinician as a link, this time with `#r=`. The dashboard reads it and stores it in the clinician’s browser
`localStorage`. The report includes the plan, so opening it on a device that doesn’t yet have that patient adds
the patient there too. Each device stores its own dashboard data. Use the backup to combine data from different
devices. Everything is serialized as JSON, compressed with deflate, and encoded in base64url. All text received
through a link is sanitized and displayed as plain text.

**Alerts** (rules in `avaliar()`, `app/comum/elo.js`):

| Alert | When it appears | Color |
|---|---|---|
| Warning sign | The patient reported a warning sign (general or specific to a body region in the plan) | Red |
| High pain | Latest pain score ≥ plan threshold (default 7) | Red |
| Rising pain | Latest pain score − lowest pain score in the first 3 entries ≥ threshold (default 3) | Red |
| Missing report | Days since the last report ≥ threshold (default 3) | Yellow |
| Low exercise completion | Less than 50% completed in the last 7 days | Yellow |

“Acknowledge” clears red alerts the clinician has reviewed. If a problem is recorded on a new day, the alert reappears.

**Tests.** `tests/teste.js` covers sending the plan and report via links, validating and sanitizing incoming data
(lengths, unknown exercises, invalid dates, and oversized codes), region-specific warning signs, daily entries, each
alert, acknowledgment and adherence, dashboard figures, HTML escaping, the WhatsApp link, the calendar reminder,
the chart, and the command-line interface. `tests/navegador.mjs` runs the entire workflow in two browsers (clinician
and patient) and checks that HTML in a name is treated as text and that reports for unknown plans are rejected.

## The process from start to finish

1. 🧠 Decide what to change (a new exercise, an alert rule, or a screen).
2. 🤖 For a new exercise or body region, add it to [onde-doi](https://github.com/linnoff88-dev/onde-doi) first and include its source. Then copy `catalogo.js` and `motor.js` to `app/comum/` and update `ORIGEM-onde-doi.txt`.
3. 🤖 For a change to an alert rule or dashboard figure, update `app/comum/elo.js` and the corresponding test in `tests/teste.js`.
4. ⚙️ Run `node --test tests/teste.js` and `node tests/navegador.mjs`.
5. 🧠 Open the dashboard using “View with sample patients” and review the screens.
6. 🤖 Update the guide (`guia/`) and the README files if anything visible to users changes.
7. 🧠 Run `git commit` and `git push`. GitHub Pages publishes automatically.

## Limitations

The exercises come from patient handouts (NHS, Versus Arthritis, AAOS), some of which are intended for people with
arthritis or recovering from an injury. The exercise collection has yet to be reviewed by a physical therapist. The
clinician who signs the plan decides which exercises are appropriate. Dashboard data is stored in the browser, so
clearing browser data removes it. The backup lets users save a copy. The clinician only sees what the patient sends.