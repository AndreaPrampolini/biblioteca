# Biblioteca Prampolini

Catalogo dei libri di casa per PC e iPhone: lettura dal vivo del codice a barre con la fotocamera, dati del libro cercati online dall'ISBN (Google Books, con Open Library come riserva), classificazione per categoria, genere, serie, autore, casa editrice e posizione (stanza › libreria › ripiano).

L'app è composta solo da file statici. Si pubblica gratis con GitHub Pages; il catalogo vive in un file `biblioteca.json` dentro un **secondo repository, privato**, così PC e iPhone restano sincronizzati.

---

## 1. Pubblica l'app (repository pubblico)

1. Su github.com crea un nuovo repository chiamato **`biblioteca`**, **Public**.
2. Nella pagina del repository: **Add file › Upload files**, trascina tutti i file di questa cartella (`index.html`, `app.js`, `sw.js`, `manifest.webmanifest`, `zxing.min.js`, `qrcode.js`, le tre icone PNG, questo README) e premi **Commit changes**.
3. **Settings › Pages**: in *Build and deployment* scegli *Source: Deploy from a branch*, ramo **main**, cartella **/ (root)**, poi **Save**.
4. Dopo un paio di minuti l'app è online su `https://<tuo-utente>.github.io/biblioteca/`.

Il repository pubblico contiene solo il programma, nessun dato tuo.

## 2. Crea l'archivio dei dati (repository privato)

1. Crea un secondo repository chiamato **`biblioteca-dati`**, **Private**, spuntando **Add a README file** (il repository non deve essere vuoto).
2. Non serve altro: il file `biblioteca.json` lo crea l'app al primo salvataggio.

## 3. Crea il token di accesso

1. Su GitHub: foto profilo › **Settings › Developer settings › Personal access tokens › Fine-grained tokens › Generate new token**.
2. Nome: `Biblioteca`. Scadenza: quella che preferisci (quando scade ne generi uno nuovo e lo reinserisci).
3. **Repository access › Only select repositories** › scegli solo **`biblioteca-dati`**.
4. **Permissions › Repository permissions › Contents › Read and write**.
5. **Generate token** e copia il codice `github_pat_…` (GitHub lo mostra una volta sola).

Il token dà accesso solo a quel repository e resta salvato solo nei tuoi dispositivi.

## 4. Collega PC e iPhone

**Sul PC**: apri l'app › **Impostazioni** › inserisci utente GitHub, `biblioteca-dati` e il token › **Salva e collega**. Deve comparire *Collegato … (privato)*.

**Sull'iPhone**: sul PC premi **Mostra QR per l'altro dispositivo**, inquadralo con la Fotocamera dell'iPhone e apri il link in Safari: il collegamento si configura da solo. Poi in Safari tocca **Condividi › Aggiungi alla schermata Home** per avere l'app con la sua icona. Nascondi il QR quando hai finito: contiene il token.

## 4b. Attiva la ricerca dei libri (chiave Google Books)

Senza una chiave personale Google Books rifiuta quasi tutte le ricerche, e i libri restano con il solo ISBN.

1. Vai su **console.cloud.google.com** e accedi con il tuo account Google (accetta i termini se richiesto).
2. In alto clicca il selettore dei progetti › **Nuovo progetto** › nome `Biblioteca` › **Crea**, poi selezionalo.
3. Menu ☰ › **API e servizi › Libreria** › cerca **Books API** › **Abilita**.
4. **API e servizi › Credenziali › + Crea credenziali › Chiave API** e copia la chiave (inizia con `AIza`).
5. Consigliato: **Modifica chiave API** › *Limitazioni delle applicazioni*: **Siti web**, aggiungi `https://TUO-UTENTE.github.io/*`; *Limitazioni delle API*: **Limita chiave** › **Books API** › **Salva**.
6. Nell'app: **Impostazioni › Ricerca dei libri** › incolla la chiave › **Salva e prova**.
7. Premi **Cerca i dati mancanti** (riquadro *Copie di sicurezza*) per completare i libri già scansionati.

## 5. Inventario di uno scaffale

1. **Scansiona** › scrivi stanza, libreria e ripiano.
2. **Avvia la fotocamera** e passa i libri uno dopo l'altro con il codice a barre dentro il riquadro: bip, il libro è registrato e i dati arrivano da soli in un secondo.
3. Finito il ripiano premi **Ripiano successivo**.
4. Con **Salva subito** registri in serie; con **Apri la scheda** controlli ogni libro prima di salvarlo.
5. Se un libro è già in catalogo l'app te lo segnala e lo aggiunge solo se premi **Altra copia**.
6. I libri non trovati online finiscono nel filtro **Da completare** del catalogo: aprili e completa a mano.

Senza fotocamera (PC) puoi scrivere l'ISBN o usare un lettore di codici a barre USB/Bluetooth nel campo sotto la fotocamera: ogni lettura con Invio aggiunge il libro.

## Altre funzioni

- **Catalogo**: ricerca su tutti i campi, filtri per categoria, genere, stanza, stato (da leggere, in lettura, letto, in prestito, da completare), raggruppamento per autore, genere, categoria, serie, casa editrice o posizione.
- **Scaffali**: la casa ripiano per ripiano, con i libri come dorsi colorati per genere.
- **Impostazioni**: importa un elenco di ISBN incollato, esporta CSV per Excel, copia di sicurezza completa in JSON e ripristino, ricerca dei dati mancanti per tutti i libri.
- Funziona anche offline: le modifiche vengono inviate a GitHub appena torni in rete. Ogni salvataggio diventa un commit nel repository dei dati, quindi hai anche la cronologia completa delle modifiche.

## Note

- La serie (saga) e la collana raramente sono presenti nei dati online: si compilano a mano, con i suggerimenti dei valori già usati.
- Su iPhone, quando l'app è aperta dalla schermata Home, iOS può chiedere il permesso della fotocamera a ogni avvio.
- Per aggiornare l'app basta ricaricare i file nel repository `biblioteca`; i dati non vengono toccati.
- Se perdi un dispositivo, revoca il token da GitHub e creane uno nuovo.

Librerie incluse: ZXing (Apache 2.0, `LICENSE-zxing.txt`) per la lettura dei codici a barre, qrcode-generator di Kazuhiko Arase (MIT) per il QR.
