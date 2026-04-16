// GET /api/setup — crea le tabelle Turso al primo avvio
import { createClient } from '@libsql/client';

export default async function handler(req, res) {
  if (req.headers.authorization !== 'Bearer ' + process.env.ADMIN_SECRET)
    return res.status(401).json({ error: 'Non autorizzato' });

  const client = createClient({ url: process.env.TURSO_URL, authToken: process.env.TURSO_TOKEN });

  const sql = `
    CREATE TABLE IF NOT EXISTS categorie (
      id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL,
      ordine INTEGER DEFAULT 0, attivo INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS prodotti (
      id INTEGER PRIMARY KEY AUTOINCREMENT, categoria_id INTEGER,
      nome TEXT NOT NULL, descrizione TEXT, prezzo REAL NOT NULL,
      disponibile INTEGER DEFAULT 1, ordine INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS ordini (
      id TEXT PRIMARY KEY, tipo TEXT NOT NULL,
      stato TEXT DEFAULT 'nuovo', nome TEXT, tel TEXT,
      email TEXT, indirizzo TEXT, slot TEXT, note TEXT,
      totale REAL, pagato INTEGER DEFAULT 0,
      creato_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS ordine_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ordine_id TEXT,
      prodotto_id INTEGER, nome TEXT, prezzo REAL, quantita INTEGER
    );
    CREATE TABLE IF NOT EXISTS slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT, orario TEXT NOT NULL,
      tipo TEXT DEFAULT 'entrambi', max_ordini INTEGER DEFAULT 5,
      attivo INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS zone (
      id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT, cap TEXT,
      min_ordine REAL DEFAULT 0, costo_consegna REAL DEFAULT 0,
      attivo INTEGER DEFAULT 1
    );
  `;

  try {
    for (const stmt of sql.split(';').map(s => s.trim()).filter(Boolean)) {
      await client.execute(stmt);
    }
    // Seed slots di default
    const existing = await client.execute('SELECT COUNT(*) as n FROM slots');
    if (Number(existing.rows[0].n) === 0) {
      const defaultSlots = ['12:00','12:30','13:00','19:00','19:30','20:00','20:30','21:00'];
      for (const o of defaultSlots) {
        await client.execute({ sql: 'INSERT INTO slots (orario,tipo,max_ordini) VALUES (?,?,?)', args: [o,'entrambi',5] });
      }
    }
    res.json({ ok: true, message: 'Database inizializzato' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
