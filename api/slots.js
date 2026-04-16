import { createClient } from '@libsql/client';

function db() {
  return createClient({ url: process.env.TURSO_URL, authToken: process.env.TURSO_TOKEN });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,PATCH,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  const client = db();
  try {
    if (req.method === 'GET') {
      const [slots, counts] = await Promise.all([
        client.execute('SELECT * FROM slots ORDER BY orario'),
        client.execute("SELECT slot, COUNT(*) as n FROM ordini WHERE stato != 'annullato' GROUP BY slot"),
      ]);
      const countMap = Object.fromEntries(counts.rows.map(r => [r.slot, Number(r.n)]));
      return res.json(slots.rows.map(s => ({
        id: s.id, orario: s.orario, tipo: s.tipo,
        max_ordini: Number(s.max_ordini), attivo: Number(s.attivo) === 1,
        prenotati: countMap[s.orario] || 0,
        pieno: (countMap[s.orario] || 0) >= Number(s.max_ordini),
      })));
    }
    if (req.method === 'PATCH') {
      const { id } = req.query;
      const { attivo, max_ordini } = req.body;
      await client.execute({ sql: 'UPDATE slots SET attivo=?,max_ordini=? WHERE id=?', args: [attivo ? 1 : 0, max_ordini, id] });
      return res.json({ ok: true });
    }
    res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
