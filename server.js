const express = require('express');
const path = require('path');
const http = require('http'); // Modulo HTTP nativo necessario per Socket.io
const { Server } = require("socket.io"); // Socket.io
const db = require('./db');

const app = express();
const server = http.createServer(app); // Crea server HTTP wrappando Express
const io = new Server(server, {
    cors: {
        origin: "*", // Permetti connessioni da ovunque (utile per debug/sviluppo locale)
    }
});

const PORT = 3000;

app.use(express.json());
app.use(express.static('public'));

// ========== SOCKET.IO LOGIC ==========

io.on('connection', (socket) => {
    console.log('🔌 Nuovo client connesso:', socket.id);

    // Entra in una stanza specifica
    socket.on('join_room', (roomId) => {
        socket.join(roomId);
        console.log(`👤 Client ${socket.id} entrato nella stanza: ${roomId}`);
    });

    // Gestione Chat
    socket.on('send_message', (data) => {
        const { roomId, userName, message, isAdmin } = data;

        // Salva nel DB
        try {
            const insert = db.prepare('INSERT INTO chat_messages (room_id, user_name, message, is_admin) VALUES (?, ?, ?, ?)');
            const result = insert.run(roomId, userName, message, isAdmin ? 1 : 0);

            // Invia a tutti nella stanza (incluso mittente per conferma immediata o gestito lato client)
            io.to(roomId).emit('receive_message', {
                id: result.lastInsertRowid,
                user_name: userName,
                message: message,
                is_admin: isAdmin,
                created_at: new Date().toISOString()
            });
        } catch (e) {
            console.error('Errore salvataggio chat:', e);
        }
    });

    socket.on('disconnect', () => {
        console.log('❌ Client disconnesso:', socket.id);
    });
});

// ========== UTILITY FUNCTIONS ==========

// Genera PIN univoco a 6 cifre
function generaPIN() {
    let pin;
    let exists = true;
    while (exists) {
        pin = Math.floor(100000 + Math.random() * 900000).toString();
        const check = db.prepare('SELECT pin FROM utenti WHERE pin = ?').get(pin);
        exists = !!check;
    }
    return pin;
}

// Genera una cartella tombola (3 righe x 9 colonne)
function generaCartella() {
    const cartella = Array(3).fill(null).map(() => Array(9).fill(0));

    // Ogni riga deve avere esattamente 5 numeri
    for (let riga = 0; riga < 3; riga++) {
        const posizioniRiga = [];
        while (posizioniRiga.length < 5) {
            const pos = Math.floor(Math.random() * 9);
            if (!posizioniRiga.includes(pos)) {
                posizioniRiga.push(pos);
            }
        }
        posizioniRiga.sort((a, b) => a - b);

        // Assegna numeri alle posizioni
        for (const col of posizioniRiga) {
            let num;
            let valid = false;

            while (!valid) {
                // Range per colonna: 1-9, 10-19, ..., 80-90
                const min = col === 0 ? 1 : col * 10;
                const max = col === 8 ? 90 : (col + 1) * 10 - 1;
                num = Math.floor(Math.random() * (max - min + 1)) + min;

                // Verifica che il numero non sia già presente nella colonna
                valid = !cartella.some(r => r[col] === num);
            }

            cartella[riga][col] = num;
        }
    }

    // Ordina i numeri in ogni colonna
    for (let col = 0; col < 9; col++) {
        const numeriColonna = cartella.map(r => r[col]).filter(n => n > 0).sort((a, b) => a - b);
        let idx = 0;
        for (let riga = 0; riga < 3; riga++) {
            if (cartella[riga][col] > 0) {
                cartella[riga][col] = numeriColonna[idx++];
            }
        }
    }

    return cartella;
}

// ========== API ENDPOINTS ==========

// ========== API STANZE ==========

// Lista tutte le stanze
app.get('/api/rooms', (req, res) => {
    try {
        const rooms = db.prepare('SELECT * FROM rooms ORDER BY created_at DESC').all();
        res.json(rooms);
    } catch (error) {
        console.error('Errore lista stanze:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Ottieni info stanza specifica
app.get('/api/rooms/:roomId', (req, res) => {
    try {
        const room = db.prepare('SELECT * FROM rooms WHERE room_id = ?').get(req.params.roomId);

        if (!room) {
            return res.status(404).json({ error: 'Stanza non trovata' });
        }

        res.json(room);
    } catch (error) {
        console.error('Errore info stanza:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Crea nuova stanza
app.post('/api/rooms', (req, res) => {
    const { roomId, roomName, adminName, themeColor } = req.body;

    if (!roomId || !roomName || !adminName) {
        return res.status(400).json({ error: 'Tutti i campi sono richiesti' });
    }

    // Default colore se non specificato
    const color = themeColor || '#d32f2f';

    try {
        // Verifica che room_id non esista già
        const existing = db.prepare('SELECT room_id FROM rooms WHERE room_id = ?').get(roomId);
        if (existing) {
            return res.status(400).json({ error: 'ID stanza già esistente' });
        }

        // Crea stanza
        db.prepare('INSERT INTO rooms (room_id, room_name, admin_name, theme_color) VALUES (?, ?, ?, ?)').run(
            roomId,
            roomName,
            adminName,
            color
        );

        // Inizializza tabellone per questa stanza
        const initTabellone = db.prepare('INSERT INTO tabellone_admin (room_id, numero, chiuso) VALUES (?, ?, 0)');
        for (let i = 1; i <= 90; i++) {
            initTabellone.run(roomId, i);
        }

        res.json({ success: true, roomId });
    } catch (error) {
        console.error('Errore creazione stanza:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Elimina stanza
app.delete('/api/rooms/:roomId', (req, res) => {
    try {
        // Il CASCADE si occuperà di eliminare tutti i dati correlati
        db.prepare('DELETE FROM rooms WHERE room_id = ?').run(req.params.roomId);
        res.json({ success: true });
    } catch (error) {
        console.error('Errore eliminazione stanza:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Cambia stato stanza
app.post('/api/rooms/:roomId/status', (req, res) => {
    const { roomId } = req.params;
    const { newStatus } = req.body;

    // Validazione stato
    const validStatuses = ['lobby', 'live', 'terminata'];
    if (!validStatuses.includes(newStatus)) {
        return res.status(400).json({ error: 'Stato non valido' });
    }

    try {
        // Ottieni stato corrente
        const room = db.prepare('SELECT status FROM rooms WHERE room_id = ?').get(roomId);

        if (!room) {
            return res.status(404).json({ error: 'Stanza non trovata' });
        }

        const oldStatus = room.status;

        // Validazione transizioni
        // lobby → live ✅
        // live → terminata ✅
        // live → lobby ❌
        // terminata → * ❌

        if (oldStatus === newStatus) {
            return res.status(400).json({ error: 'La stanza è già in questo stato' });
        }

        if (oldStatus === 'terminata') {
            return res.status(400).json({ error: 'Una stanza terminata non può cambiare stato. Usa il reset.' });
        }

        if (oldStatus === 'live' && newStatus === 'lobby') {
            return res.status(400).json({ error: 'Non puoi tornare da Live a Lobby' });
        }

        if (oldStatus === 'lobby' && newStatus === 'terminata') {
            return res.status(400).json({ error: 'Devi prima passare a Live' });
        }

        // Aggiorna stato
        db.prepare('UPDATE rooms SET status = ? WHERE room_id = ?').run(newStatus, roomId);

        // Log transizione
        db.prepare('INSERT INTO room_status_log (room_id, old_status, new_status) VALUES (?, ?, ?)').run(
            roomId,
            oldStatus,
            newStatus
        );

        // Notifica tutti i client della stanza
        io.to(roomId).emit('cambio_stato', { status: newStatus });

        res.json({
            success: true,
            oldStatus,
            newStatus,
            message: `Stanza passata da ${oldStatus} a ${newStatus}`
        });
    } catch (error) {
        console.error('Errore cambio stato:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Ottieni log transizioni stanza
app.get('/api/rooms/:roomId/status-log', (req, res) => {
    try {
        const log = db.prepare(`
            SELECT old_status, new_status, changed_at 
            FROM room_status_log 
            WHERE room_id = ? 
            ORDER BY changed_at DESC
        `).all(req.params.roomId);

        res.json(log);
    } catch (error) {
        console.error('Errore log stato:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// ========== API UTENTI PER STANZA ==========

// Crea nuovo utente in una stanza
app.post('/api/rooms/:roomId/utenti', (req, res) => {
    const { roomId } = req.params;
    const { nome, numCartelle } = req.body;

    if (!nome || nome.trim() === '') {
        return res.status(400).json({ error: 'Nome richiesto' });
    }

    const cartelleDaGenerare = numCartelle && numCartelle >= 1 && numCartelle <= 12 ? numCartelle : 6;

    const pin = generaPIN();

    try {
        const insert = db.prepare('INSERT INTO utenti (room_id, nome, pin) VALUES (?, ?, ?)');
        const result = insert.run(roomId, nome.trim(), pin);
        const utenteId = result.lastInsertRowid;

        // Genera il numero specificato di cartelle per l'utente
        const insertCartella = db.prepare('INSERT INTO cartelle (room_id, utente_id, numero_cartella, dati) VALUES (?, ?, ?, ?)');

        for (let i = 1; i <= cartelleDaGenerare; i++) {
            const cartella = generaCartella();
            insertCartella.run(roomId, utenteId, i, JSON.stringify(cartella));
        }

        res.json({
            id: utenteId,
            nome: nome.trim(),
            pin,
            cartelle: cartelleDaGenerare
        });
    } catch (error) {
        console.error('Errore creazione utente:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Lista utenti di una stanza (Arricchita con premi)
app.get('/api/rooms/:roomId/utenti', (req, res) => {
    try {
        const utenti = db.prepare(`
      SELECT u.id, u.nome, u.pin, COUNT(c.id) as num_cartelle,
      (SELECT GROUP_CONCAT(tipo_premio) FROM vincite WHERE user_id = u.id) as premi_str,
      (SELECT COALESCE(SUM(punti), 0) FROM vincite WHERE user_id = u.id) as punti_totali
      FROM utenti u
      LEFT JOIN cartelle c ON u.id = c.utente_id
      WHERE u.room_id = ?
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `).all(req.params.roomId);

        // Formatta premi
        const utentiFormattati = utenti.map(u => ({
            ...u,
            premi: u.premi_str ? u.premi_str.split(',') : []
        }));

        res.json(utentiFormattati);
    } catch (error) {
        console.error('Errore lista utenti:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

/* === GAMIFICATION === */

// Assegna premio
app.post('/api/rooms/:roomId/premi', (req, res) => {
    const { roomId } = req.params;
    const { userId, tipoPremio, rimuovi } = req.body;

    // Configurazione punti
    const puntiMap = { 'ambo': 2, 'terno': 3, 'quaterna': 4, 'cinquina': 5, 'tombola': 10 };
    const punti = puntiMap[tipoPremio] || 0;

    try {
        if (rimuovi) {
            db.prepare('DELETE FROM vincite WHERE user_id = ? AND tipo_premio = ?').run(userId, tipoPremio);
        } else {
            db.prepare('INSERT OR IGNORE INTO vincite (room_id, user_id, tipo_premio, punti) VALUES (?, ?, ?, ?)').run(roomId, userId, tipoPremio, punti);
        }

        // Recupera dati aggiornati per notifiche
        const userData = db.prepare('SELECT COALESCE(SUM(punti), 0) as tot FROM vincite WHERE user_id = ?').get(userId);
        const userName = db.prepare('SELECT nome FROM utenti WHERE id = ?').get(userId).nome;

        // Emitti evento socket: update_premi (per UI utente) e leaderboard (per admin/live)
        io.to(roomId).emit('update_premi', { userId, tipoPremio, rimuovi, tot: userData.tot });

        if (!rimuovi) {
            io.to(roomId).emit('notifica_vincita', { userName, tipoPremio, punti });
        }

        // Aggiorna leaderboard
        const leaderboard = db.prepare(`
            SELECT u.id, u.nome, COALESCE(SUM(v.punti), 0) as punti_totali
            FROM utenti u
            LEFT JOIN vincite v ON u.id = v.user_id
            WHERE u.room_id = ?
            GROUP BY u.id
            ORDER BY punti_totali DESC
            LIMIT 10
        `).all(roomId);
        io.to(roomId).emit('update_leaderboard', leaderboard);

        res.json({ success: true, puntiTotali: userData.tot });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Errore assegnazione premio' });
    }
});

// Get Classifica Live
app.get('/api/rooms/:roomId/leaderboard', (req, res) => {
    try {
        const { roomId } = req.params;
        const classifica = db.prepare(`
            SELECT u.id, u.nome, COALESCE(SUM(v.punti), 0) as punti_totali,
            GROUP_CONCAT(v.tipo_premio) as badge_str
            FROM utenti u
            LEFT JOIN vincite v ON u.id = v.user_id
            WHERE u.room_id = ?
            GROUP BY u.id
            ORDER BY punti_totali DESC
         `).all(roomId);

        const classificaFmt = classifica.map(c => ({
            ...c,
            badge: c.badge_str ? c.badge_str.split(',') : []
        }));

        res.json(classificaFmt);
    } catch (e) {
        res.status(500).json({ error: 'Errore classifica' });
    }
});

// Elimina utente di una stanza
app.delete('/api/rooms/:roomId/utenti/:id', (req, res) => {
    try {
        const deleteCartelle = db.prepare('DELETE FROM cartelle WHERE utente_id = ? AND room_id = ?');
        const deleteUtente = db.prepare('DELETE FROM utenti WHERE id = ? AND room_id = ?');

        deleteCartelle.run(req.params.id, req.params.roomId);
        deleteUtente.run(req.params.id, req.params.roomId);

        res.json({ success: true });
    } catch (error) {
        console.error('Errore eliminazione utente:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// ========== API ESTRAZIONE PER STANZA ==========

// Estrai numero per una stanza
app.post('/api/rooms/:roomId/estrai', (req, res) => {
    try {
        const { roomId } = req.params;

        // Verifica stato stanza
        const room = db.prepare('SELECT status FROM rooms WHERE room_id = ?').get(roomId);
        if (!room) {
            return res.status(404).json({ error: 'Stanza non trovata' });
        }

        if (room.status !== 'live') {
            return res.status(400).json({
                error: `Impossibile estrarre numeri. La stanza è in stato "${room.status}". Deve essere "live".`
            });
        }

        const estratti = db.prepare('SELECT numero FROM numeri_estratti WHERE room_id = ?').all(roomId).map(n => n.numero);
        const disponibili = Array.from({ length: 90 }, (_, i) => i + 1).filter(n => !estratti.includes(n));

        if (disponibili.length === 0) {
            return res.status(400).json({ error: 'Tutti i numeri sono stati estratti' });
        }

        const numero = disponibili[Math.floor(Math.random() * disponibili.length)];

        db.prepare('INSERT INTO numeri_estratti (room_id, numero) VALUES (?, ?)').run(roomId, numero);

        // AUTOMAZIONE TABELLONE: Segna automaticamente il numero come estratto nel tabellone admin
        db.prepare('UPDATE tabellone_admin SET chiuso = 1 WHERE room_id = ? AND numero = ?').run(roomId, numero);

        // Notifica estrazione via Socket
        io.to(roomId).emit('numero_estratto', { numero });
        // Notifica aggiornamento tabellone grafico
        io.to(roomId).emit('aggiorna_tabellone', { numero, chiuso: 1 });

        res.json({ numero });
    } catch (error) {
        console.error('SERVER ERROR - ESTRAZIONE:', error);
        res.status(500).json({ error: 'Errore server: ' + error.message });
    }
});

// Ultimo numero estratto per una stanza
app.get('/api/rooms/:roomId/ultimo-numero', (req, res) => {
    try {
        const ultimo = db.prepare('SELECT numero FROM numeri_estratti WHERE room_id = ? ORDER BY estratto_at DESC LIMIT 1').get(req.params.roomId);
        res.json({ numero: ultimo ? ultimo.numero : null });
    } catch (error) {
        console.error('Errore ultimo numero:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// ========== API TABELLONE PER STANZA ==========

// Tabellone admin per una stanza
app.get('/api/rooms/:roomId/tabellone', (req, res) => {
    try {
        const tabellone = db.prepare('SELECT numero, chiuso FROM tabellone_admin WHERE room_id = ? ORDER BY numero').all(req.params.roomId);
        res.json(tabellone);
    } catch (error) {
        console.error('Errore tabellone:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Toggle casella tabellone per una stanza
app.post('/api/rooms/:roomId/tabellone/:numero', (req, res) => {
    try {
        const { roomId, numero } = req.params;
        db.prepare('UPDATE tabellone_admin SET chiuso = NOT chiuso WHERE room_id = ? AND numero = ?').run(roomId, numero);
        const updated = db.prepare('SELECT chiuso FROM tabellone_admin WHERE room_id = ? AND numero = ?').get(roomId, numero);

        // Notifica aggiornamento tabellone
        io.to(roomId).emit('aggiorna_tabellone', { numero: parseInt(numero), chiuso: updated.chiuso });

        res.json({ numero: parseInt(numero), chiuso: updated.chiuso });
    } catch (error) {
        console.error('Errore toggle tabellone:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// ========== API RESET PER STANZA ==========

// Reset stanza specifica
app.post('/api/rooms/:roomId/reset', (req, res) => {
    try {
        const { roomId } = req.params;

        db.prepare('DELETE FROM cartelle WHERE room_id = ?').run(roomId);
        db.prepare('DELETE FROM utenti WHERE room_id = ?').run(roomId);
        db.prepare('DELETE FROM numeri_estratti WHERE room_id = ?').run(roomId);
        db.prepare('UPDATE tabellone_admin SET chiuso = 0 WHERE room_id = ?').run(roomId);

        // Riporta lo stato a lobby
        const oldStatus = db.prepare('SELECT status FROM rooms WHERE room_id = ?').get(roomId);
        if (oldStatus) {
            db.prepare('UPDATE rooms SET status = ? WHERE room_id = ?').run('lobby', roomId);

            // Log transizione
            db.prepare('INSERT INTO room_status_log (room_id, old_status, new_status) VALUES (?, ?, ?)').run(
                roomId,
                oldStatus.status,
                'lobby'
            );
        }

        // Notifica reset stanza
        io.to(roomId).emit('reset_room');
        io.to(roomId).emit('cambio_stato', { status: 'lobby' });

        res.json({ success: true });
    } catch (error) {
        console.error('Errore reset stanza:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// ========== API LEGACY (per retrocompatibilità con stanza default) ==========

// Crea nuovo utente (stanza default)
app.post('/api/utenti', (req, res) => {
    const { nome, numCartelle } = req.body;

    if (!nome || nome.trim() === '') {
        return res.status(400).json({ error: 'Nome richiesto' });
    }

    const cartelleDaGenerare = numCartelle && numCartelle >= 1 && numCartelle <= 12 ? numCartelle : 6;

    const pin = generaPIN();

    try {
        const insert = db.prepare('INSERT INTO utenti (room_id, nome, pin) VALUES (?, ?, ?)');
        const result = insert.run('default', nome.trim(), pin);
        const utenteId = result.lastInsertRowid;

        // Genera il numero specificato di cartelle per l'utente
        const insertCartella = db.prepare('INSERT INTO cartelle (room_id, utente_id, numero_cartella, dati) VALUES (?, ?, ?, ?)');

        for (let i = 1; i <= cartelleDaGenerare; i++) {
            const cartella = generaCartella();
            insertCartella.run('default', utenteId, i, JSON.stringify(cartella));
        }

        res.json({
            id: utenteId,
            nome: nome.trim(),
            pin,
            cartelle: cartelleDaGenerare
        });
    } catch (error) {
        console.error('Errore creazione utente:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Lista utenti (stanza default)
app.get('/api/utenti', (req, res) => {
    try {
        const utenti = db.prepare(`
      SELECT u.id, u.nome, u.pin, COUNT(c.id) as num_cartelle
      FROM utenti u
      LEFT JOIN cartelle c ON u.id = c.utente_id
      WHERE u.room_id = 'default'
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `).all();

        res.json(utenti);
    } catch (error) {
        console.error('Errore lista utenti:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Elimina utente (stanza default)
app.delete('/api/utenti/:id', (req, res) => {
    try {
        const deleteCartelle = db.prepare('DELETE FROM cartelle WHERE utente_id = ?');
        const deleteUtente = db.prepare('DELETE FROM utenti WHERE id = ?');

        deleteCartelle.run(req.params.id);
        deleteUtente.run(req.params.id);

        res.json({ success: true });
    } catch (error) {
        console.error('Errore eliminazione utente:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Login con PIN (funziona per tutte le stanze)
app.post('/api/login', (req, res) => {
    const { pin } = req.body;

    try {
        const utente = db.prepare('SELECT id, nome, pin, room_id FROM utenti WHERE pin = ?').get(pin);

        if (!utente) {
            return res.status(404).json({ error: 'PIN non valido' });
        }

        const cartelle = db.prepare('SELECT numero_cartella, dati FROM cartelle WHERE utente_id = ? AND room_id = ? ORDER BY numero_cartella').all(utente.id, utente.room_id);

        res.json({
            utente: {
                id: utente.id,
                nome: utente.nome,
                pin: utente.pin,
                room_id: utente.room_id
            },
            cartelle: cartelle.map(c => ({
                numero: c.numero_cartella,
                dati: JSON.parse(c.dati)
            }))
        });
    } catch (error) {
        console.error('Errore login:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Estrai numero (stanza default)
app.post('/api/estrai', (req, res) => {
    try {
        const estratti = db.prepare('SELECT numero FROM numeri_estratti WHERE room_id = ?').all('default').map(n => n.numero);
        const disponibili = Array.from({ length: 90 }, (_, i) => i + 1).filter(n => !estratti.includes(n));

        if (disponibili.length === 0) {
            return res.status(400).json({ error: 'Tutti i numeri sono stati estratti' });
        }

        const numero = disponibili[Math.floor(Math.random() * disponibili.length)];

        db.prepare('INSERT INTO numeri_estratti (room_id, numero) VALUES (?, ?)').run('default', numero);

        res.json({ numero });
    } catch (error) {
        console.error('Errore estrazione:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Ultimo numero estratto (stanza default)
app.get('/api/ultimo-numero', (req, res) => {
    try {
        const ultimo = db.prepare('SELECT numero FROM numeri_estratti WHERE room_id = ? ORDER BY estratto_at DESC LIMIT 1').get('default');
        res.json({ numero: ultimo ? ultimo.numero : null });
    } catch (error) {
        console.error('Errore ultimo numero:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Tabellone admin (stanza default)
app.get('/api/tabellone', (req, res) => {
    try {
        const tabellone = db.prepare('SELECT numero, chiuso FROM tabellone_admin WHERE room_id = ? ORDER BY numero').all('default');
        res.json(tabellone);
    } catch (error) {
        console.error('Errore tabellone:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Toggle casella tabellone (stanza default)
app.post('/api/tabellone/:numero', (req, res) => {
    try {
        const { numero } = req.params;
        db.prepare('UPDATE tabellone_admin SET chiuso = NOT chiuso WHERE room_id = ? AND numero = ?').run('default', numero);
        const updated = db.prepare('SELECT chiuso FROM tabellone_admin WHERE room_id = ? AND numero = ?').get('default', numero);
        res.json({ numero: parseInt(numero), chiuso: updated.chiuso });
    } catch (error) {
        console.error('Errore toggle tabellone:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// Reset totale (stanza default)
app.post('/api/reset', (req, res) => {
    try {
        db.prepare('DELETE FROM cartelle WHERE room_id = ?').run('default');
        db.prepare('DELETE FROM utenti WHERE room_id = ?').run('default');
        db.prepare('DELETE FROM numeri_estratti WHERE room_id = ?').run('default');
        db.prepare('UPDATE tabellone_admin SET chiuso = 0 WHERE room_id = ?').run('default');

        res.json({ success: true });
    } catch (error) {
        console.error('Errore reset:', error);
        res.status(500).json({ error: 'Errore server' });
    }
});

// ========== ROUTES ==========

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'pin.html'));
});

// Usa server.listen invece di app.listen per Socket.io
server.listen(PORT, '0.0.0.0', () => {
    console.log(`🎲 Tombola server in esecuzione.`);
    console.log(`🌍 Pubblico: http://units-struct.gl.at.ply.gg:46679`);
    console.log(`👑 Admin: http://units-struct.gl.at.ply.gg:46679/rooms-dashboard.html`);
});
