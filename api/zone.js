import { createClient } from '@libsql/client';

function db() {
  return createClient({ url: process.env.TURSO_URL, authToken: process.env.TURSO_TOKEN });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const client = db();
  const { indirizzo } = req.query;
  if (!indirizzo) return res.status(400).json({ error: 'indirizzo mancante' });

  try {
    // Estrai CAP dall'indirizzo (4-5 cifre)
    const capMatch = indirizzo.match(/\b(\d{4,5})\b/);
    const cap = capMatch ? capMatch[1] : null;
    const zones = await client.execute('SELECT * FROM zone WHERE attivo=1');

    // Cerca match per CAP o parola chiave nel nome zona
    let found = null;
    for (const z of zones.rows) {
      const caps = (z.cap || '').split(',').map(c => c.trim());
      if (cap && caps.includes(cap)) { found = z; break; }
      // Fallback: controlla se la zona è nel testo indirizzo
      if (z.nome && indirizzo.toLowerCase().includes(z.nome.toLowerCase())) { found = z; break; }
    }

    if (found) {
      return res.json({
        ok: true,
        zona: { id: found.id, nome: found.nome, costo_consegna: Number(found.costo_consegna), min_ordine: Number(found.min_ordine) }
      });
    }
    return res.json({ ok: false });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
