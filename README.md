# BuffoTracker — spese e budget

Web app installabile (PWA) per registrare spese ed entrate con **categorie e sottocategorie illimitate** (qualsiasi profondità), budget mensili, grafici ed export. Nessuna dipendenza, nessun server: i dati restano nel dispositivo.

## Funzionalità

- **Panoramica** con grafico ad anello per categoria; tocca una categoria per entrare nelle sue sottocategorie (Casa › Bollette › Luce …).
- Periodi: giorno, settimana, mese, anno, tutto.
- **Categorie illimitate** con icona (emoji) e colore. Le crei dalla sezione Categorie o al volo mentre inserisci una spesa.
- **Budget mensile per categoria**: include le sottocategorie, avvisa all'80% e quando lo superi.
- **Statistiche**: andamento di 12 mesi, stato dei budget, dove spendi di più, media giornaliera, tasso di risparmio.
- **Ricerca** su note, categorie e importi in tutto lo storico.
- **Export/Import CSV** (compatibile con Excel in italiano, separatore `;`) e **backup/ripristino JSON** completo.
- **Modalità privacy**: il tasto a forma di occhio in alto oscura tutti gli importi. All'apertura (e quando l'app torna dal background) gli importi partono sempre oscurati.
- Tema chiaro/scuro automatico, funziona offline.

## Avviarla sul computer

Serve un piccolo server locale (il service worker non funziona aprendo il file direttamente):

```bash
python3 -m http.server 5173
```

Poi apri http://localhost:5173

## Installarla sul telefono (come app)

1. Pubblica la cartella su un hosting statico HTTPS gratuito (Netlify Drop, GitHub Pages, Cloudflare Pages, Vercel): basta caricare questi file.
2. Apri l'indirizzo dal telefono:
   - **iPhone (Safari)**: Condividi → «Aggiungi alla schermata Home».
   - **Android (Chrome)**: menu ⋮ → «Installa app».

I dati sono salvati nel browser di quel dispositivo: usa ogni tanto **Opzioni → Backup completo** per non perderli.

## Passare a un'app nativa (App Store / Play Store)

Il codice è HTML/CSS/JS puro, quindi si può impacchettare con [Capacitor](https://capacitorjs.com) senza riscriverlo:

```bash
npm init -y && npm i @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
npx cap init BuffoTracker it.buffotracker.app --web-dir www
```

Copia i file dell'app in `www/`, poi `npx cap add ios` / `npx cap add android` e apri il progetto in Xcode o Android Studio. Da valutare in quel momento:

- spostare i dati da `localStorage` a SQLite (`@capacitor-community/sqlite`) per maggiore robustezza;
- usare `@capacitor/filesystem` + `@capacitor/share` per export e backup;
- notifiche locali per i promemoria di budget.

## File

| File | Cosa contiene |
|---|---|
| `index.html` | struttura della pagina |
| `styles.css` | stile, tema chiaro/scuro |
| `app.js` | tutta la logica (dati, categorie, budget, grafici, import/export) |
| `sw.js` | service worker per l'uso offline |
| `manifest.webmanifest`, `icons/` | installazione come app |

## Formato CSV

```
Data;Tipo;Importo;Categoria;Note
2026-12-03;Spesa;45,90;Casa > Bollette > Luce;Bolletta dicembre
```

All'import le categorie mancanti vengono create automaticamente seguendo il percorso con `>`. Sono accettate anche date `GG/MM/AAAA` e file di estratti conto con importi negativi (uscite) e positivi (entrate).
