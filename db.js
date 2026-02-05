const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'tombola.db'));

// Creazione tabelle
db.exec(`
  -- Tabella stanze (con status e tema)
  CREATE TABLE IF NOT EXISTS rooms (
    room_id TEXT PRIMARY KEY,
    room_name TEXT NOT NULL,
    admin_name TEXT NOT NULL,
    status TEXT DEFAULT 'lobby' CHECK(status IN ('lobby', 'live', 'terminata')),
    theme_color TEXT DEFAULT '#d32f2f',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  -- Tabella log transizioni stato stanze
  CREATE TABLE IF NOT EXISTS room_status_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL,
    old_status TEXT,
    new_status TEXT NOT NULL,
    changed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms(room_id) ON DELETE CASCADE
  );

  -- Tabella messaggi chat
  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL,
    user_name TEXT NOT NULL,
    message TEXT NOT NULL,
    is_admin INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms(room_id) ON DELETE CASCADE
  );

  -- Tabella utenti (con room_id)
  CREATE TABLE IF NOT EXISTS utenti (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL,
    nome TEXT NOT NULL,
    pin TEXT UNIQUE NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms(room_id) ON DELETE CASCADE
  );

  -- Tabella vincite (Gamification)
  CREATE TABLE IF NOT EXISTS vincite (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    tipo_premio TEXT NOT NULL,
    punti INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES utenti(id) ON DELETE CASCADE,
    UNIQUE(user_id, tipo_premio)
  );

  -- Tabella cartelle (con room_id)
  CREATE TABLE IF NOT EXISTS cartelle (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL,
    utente_id INTEGER NOT NULL,
    numero_cartella INTEGER NOT NULL,
    dati TEXT NOT NULL,
    FOREIGN KEY (room_id) REFERENCES rooms(room_id) ON DELETE CASCADE,
    FOREIGN KEY (utente_id) REFERENCES utenti(id) ON DELETE CASCADE
  );

  -- Tabella numeri estratti (con room_id)
  CREATE TABLE IF NOT EXISTS numeri_estratti (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL,
    numero INTEGER NOT NULL,
    estratto_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms(room_id) ON DELETE CASCADE,
    UNIQUE(room_id, numero)
  );

  -- Tabella tabellone admin (con room_id)
  CREATE TABLE IF NOT EXISTS tabellone_admin (
    room_id TEXT NOT NULL,
    numero INTEGER NOT NULL,
    chiuso INTEGER DEFAULT 0,
    PRIMARY KEY (room_id, numero),
    FOREIGN KEY (room_id) REFERENCES rooms(room_id) ON DELETE CASCADE
  );
`);

// ========== MIGRAZIONI AUTOMATICHE (Per DB esistenti) ==========

try {
  const columns = db.prepare("PRAGMA table_info(rooms)").all();

  // 1. Aggiunta colonna 'status'
  const hasStatus = columns.some(c => c.name === 'status');
  if (!hasStatus) {
    console.log('🔄 Migrazione DB: Aggiunta colonna status a rooms...');
    db.exec("ALTER TABLE rooms ADD COLUMN status TEXT DEFAULT 'lobby'");
  }

  // 2. Aggiunta colonna 'theme_color'
  const hasTheme = columns.some(c => c.name === 'theme_color');
  if (!hasTheme) {
    console.log('🔄 Migrazione DB: Aggiunta colonna theme_color a rooms...');
    db.exec("ALTER TABLE rooms ADD COLUMN theme_color TEXT DEFAULT '#d32f2f'");
  }

} catch (error) {
  console.error('Errore migrazioni:', error);
}

// ===============================================================

// Migrazione dati esistenti (se presenti) alla stanza di default
const checkExistingRooms = db.prepare('SELECT COUNT(*) as count FROM rooms').get();
if (checkExistingRooms.count === 0) {
  console.log('🔄 Migrazione database a sistema multi-stanza...');

  // Crea stanza di default
  const defaultRoomId = 'default';
  db.prepare('INSERT OR IGNORE INTO rooms (room_id, room_name, admin_name, theme_color) VALUES (?, ?, ?, ?)').run(
    defaultRoomId,
    'Stanza Principale',
    'Admin',
    '#d32f2f'
  );

  // Migra utenti esistenti (se presenti)
  try {
    const existingUsers = db.prepare('SELECT id FROM utenti WHERE room_id IS NULL OR room_id = ""').all();
    if (existingUsers.length > 0) {
      db.prepare('UPDATE utenti SET room_id = ? WHERE room_id IS NULL OR room_id = ""').run(defaultRoomId);
      console.log(`✅ Migrati ${existingUsers.length} utenti alla stanza default`);
    }
  } catch (e) {
    // Colonna room_id potrebbe non esistere ancora se la tabella è appena stata creata
  }

  // Migra cartelle esistenti
  try {
    db.prepare('UPDATE cartelle SET room_id = ? WHERE room_id IS NULL OR room_id = ""').run(defaultRoomId);
  } catch (e) { }

  // Migra numeri estratti esistenti
  try {
    db.prepare('UPDATE numeri_estratti SET room_id = ? WHERE room_id IS NULL OR room_id = ""').run(defaultRoomId);
  } catch (e) { }

  // Migra tabellone esistente
  try {
    db.prepare('UPDATE tabellone_admin SET room_id = ? WHERE room_id IS NULL OR room_id = ""').run(defaultRoomId);
  } catch (e) { }

  // Inizializza tabellone per stanza default (se vuoto)
  const existingTabellone = db.prepare('SELECT COUNT(*) as count FROM tabellone_admin WHERE room_id = ?').get(defaultRoomId);
  if (existingTabellone.count === 0) {
    const initTabellone = db.prepare('INSERT OR IGNORE INTO tabellone_admin (room_id, numero, chiuso) VALUES (?, ?, 0)');
    for (let i = 1; i <= 90; i++) {
      initTabellone.run(defaultRoomId, i);
    }
    console.log('✅ Tabellone inizializzato per stanza default');
  }
}

console.log('✅ Database inizializzato');

module.exports = db;
