# 🎲 Tombola Web App

Un'applicazione web completa per gestire partite di Tombola con sistema multi-stanza, chat in tempo reale e gamification.

## 📋 Caratteristiche

### 🎯 Funzionalità Principali
- **Sistema Multi-Stanza**: Crea e gestisci più partite simultanee
- **Gestione Utenti**: Registrazione con PIN univoco a 6 cifre
- **Cartelle Automatiche**: Generazione automatica di cartelle valide (3x9)
- **Estrazione Numeri**: Sistema di estrazione casuale con validazione
- **Tabellone Admin**: Interfaccia per amministratori con controllo completo
- **Chat in Tempo Reale**: Sistema di messaggistica per ogni stanza
- **Gamification**: Sistema di punti e badge per premi (Ambo, Terno, Quaterna, Cinquina, Tombola)
- **Classifica Live**: Leaderboard in tempo reale con aggiornamenti automatici

### 🏆 Sistema Premi
- **Ambo**: 2 punti
- **Terno**: 3 punti
- **Quaterna**: 4 punti
- **Cinquina**: 5 punti
- **Tombola**: 10 punti

### 🎨 Interfacce
- **Pin.html**: Pagina di login per utenti
- **Live.html**: Vista giocatore con cartelle e chat
- **Admin-room.html**: Pannello amministratore per gestione stanza
- **Rooms-dashboard.html**: Dashboard per gestione di tutte le stanze
- **Numero.html**: Display per proiezione del numero estratto

## 🚀 Installazione

### Prerequisiti
- Node.js (v14 o superiore)
- npm

### Setup
```bash
# Clona il repository
git clone <url-repository>

# Entra nella directory
cd seisporttombola

# Installa le dipendenze
npm install

# Avvia il server
npm start
```

Il server sarà disponibile su `http://localhost:3000`

## 📦 Tecnologie Utilizzate

- **Backend**:
  - Node.js
  - Express.js
  - Socket.io (comunicazione real-time)
  - Better-SQLite3 (database)

- **Frontend**:
  - HTML5
  - CSS3
  - JavaScript (Vanilla)
  - Socket.io Client

## 🗄️ Struttura Database

### Tabelle Principali
- `rooms`: Gestione stanze di gioco
- `utenti`: Informazioni giocatori
- `cartelle`: Cartelle tombola generate
- `numeri_estratti`: Storico estrazioni per stanza
- `tabellone_admin`: Stato tabellone amministratore
- `vincite`: Sistema gamification (premi e punti)
- `chat_messages`: Messaggi chat per stanza
- `room_status_log`: Log transizioni stato stanze

## 🎮 Come Giocare

### Per l'Amministratore
1. Accedi a `/rooms-dashboard.html`
2. Crea una nuova stanza con ID, nome e colore tema
3. Registra i giocatori inserendo nome e numero cartelle (1-12)
4. Cambia lo stato della stanza da "Lobby" a "Live"
5. Estrai i numeri e assegna i premi
6. Monitora la classifica in tempo reale

### Per i Giocatori
1. Accedi alla homepage (`/`)
2. Inserisci il PIN ricevuto dall'amministratore
3. Visualizza le tue cartelle
4. Segna i numeri estratti
5. Partecipa alla chat
6. Controlla i tuoi punti e badge

## 🔧 API Endpoints

### Stanze
- `GET /api/rooms` - Lista tutte le stanze
- `POST /api/rooms` - Crea nuova stanza
- `GET /api/rooms/:roomId` - Info stanza specifica
- `DELETE /api/rooms/:roomId` - Elimina stanza
- `POST /api/rooms/:roomId/status` - Cambia stato stanza
- `POST /api/rooms/:roomId/reset` - Reset stanza

### Utenti
- `POST /api/rooms/:roomId/utenti` - Crea utente
- `GET /api/rooms/:roomId/utenti` - Lista utenti stanza
- `DELETE /api/rooms/:roomId/utenti/:id` - Elimina utente
- `POST /api/login` - Login con PIN

### Gioco
- `POST /api/rooms/:roomId/estrai` - Estrai numero
- `GET /api/rooms/:roomId/ultimo-numero` - Ultimo numero estratto
- `GET /api/rooms/:roomId/tabellone` - Stato tabellone
- `POST /api/rooms/:roomId/tabellone/:numero` - Toggle casella

### Gamification
- `POST /api/rooms/:roomId/premi` - Assegna/rimuovi premio
- `GET /api/rooms/:roomId/leaderboard` - Classifica live

## 🔌 Eventi Socket.io

### Client → Server
- `join_room` - Entra in una stanza
- `send_message` - Invia messaggio chat

### Server → Client
- `receive_message` - Ricevi messaggio chat
- `numero_estratto` - Notifica nuovo numero estratto
- `aggiorna_tabellone` - Aggiornamento tabellone
- `cambio_stato` - Cambio stato stanza
- `update_premi` - Aggiornamento premi utente
- `notifica_vincita` - Notifica vincita premio
- `update_leaderboard` - Aggiornamento classifica
- `reset_room` - Reset stanza

## 📁 Struttura Progetto

```
seisporttombola/
├── public/
│   ├── admin-room.html      # Pannello admin stanza
│   ├── admin.html           # Admin legacy
│   ├── chat.css             # Stili chat
│   ├── chat.js              # Logica chat
│   ├── live.html            # Vista giocatore
│   ├── numero.html          # Display numero estratto
│   ├── pin.html             # Login utente
│   ├── rooms-dashboard.html # Dashboard stanze
│   └── style.css            # Stili globali
├── db.js                    # Configurazione database
├── server.js                # Server principale
├── package.json             # Dipendenze
└── README.md                # Questo file
```

## 🛡️ Stati Stanza

Le stanze seguono un ciclo di vita definito:
- **lobby**: Registrazione giocatori
- **live**: Partita in corso
- **terminata**: Partita conclusa

### Transizioni Valide
- `lobby` → `live` ✅
- `live` → `terminata` ✅
- `terminata` → `lobby` (solo via reset) ✅

## 🎨 Personalizzazione

Ogni stanza può avere un colore tema personalizzato che viene applicato all'interfaccia utente.

## 📝 Note di Sviluppo

- Il database SQLite viene creato automaticamente al primo avvio
- Le cartelle vengono generate seguendo le regole ufficiali della Tombola italiana
- Il sistema supporta fino a 12 cartelle per giocatore
- La chat è persistente e salvata nel database

## 🤝 Contributi

Contributi, issues e feature requests sono benvenuti!

## 📄 Licenza

ISC

## 👨‍💻 Autore

Creato con ❤️ per rendere le partite di Tombola più divertenti e organizzate!
