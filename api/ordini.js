import { createClient } from '@libsql/client';

function db() {
  return createClient({ url: process.env.TURSO_URL, authToken: process.env.TURSO_TOKEN });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const client = db();

  try {
    if (req.method === 'GET') {
      const { id, cucina } = req.query;
      if (id) {
        const r = await client.execute({ sql: 'SELECT * FROM ordini WHERE id=?', args: [id] });
        if (!r.rows.length) return res.status(404).json({ error: 'Non trovato' });
        const ordine = r.rows[0];
        const items = await client.execute({ sql: 'SELECT * FROM ordine_items WHERE ordine_id=?', args: [id] });
        return res.json({ ...ordine, items: items.rows });
      }
      if (cucina) {
        // Kitchen: ultimi ordini attivi (no annullati)
        const r = await client.execute("SELECT * FROM ordini WHERE stato != 'annullato' ORDER BY creato_at DESC LIMIT 50");
        const ids = r.rows.map(o => o.id);
        let itemsMap = {};
        if (ids.length) {
          const placeholders = ids.map(() => '?').join(',');
          const items = await client.execute({ sql: `SELECT * FROM ordine_items WHERE ordine_id IN (${placeholders})`, args: ids });
          items.rows.forEach(i => { if (!itemsMap[i.ordine_id]) itemsMap[i.ordine_id] = []; itemsMap[i.ordine_id].push(i); });
        }
        return res.json(r.rows.map(o => ({ ...o, items: itemsMap[o.id] || [] })));
      }
      // Admin: tutti gli ordini
      const r = await client.execute('SELECT * FROM ordini ORDER BY creato_at DESC LIMIT 200');
      return res.json(r.rows);
    }

    if (req.method === 'POST') {
      const { id, tipo, nome, tel, email, indirizzo, slot, note, totale, items, pagato } = req.body;
      await client.execute({
        sql: 'INSERT INTO ordini (id,tipo,stato,nome,tel,email,indirizzo,slot,note,totale,pagato) VALUES (?,?,\'nuovo\',?,?,?,?,?,?,?,?)',
        args: [id, tipo, nome, tel, email || null, indirizzo || null, slot, note || null, totale, pagato ? 1 : 0],
      });
      if (items?.length) {
        for (const item of items) {
          await client.execute({
            sql: 'INSERT INTO ordine_items (ordine_id,prodotto_id,nome,prezzo,quantita) VALUES (?,?,?,?,?)',
            args: [id, item.id, item.nome, item.prezzo, item.qty],
          });
        }
      }
      // Notify
      try {
        await fetch(process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}/api/notify` : 'http://localhost:3000/api/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tipo: 'nuovo_ordine', id, nome, tel, email, slot, totale }),
        });
      } catch {}
      return res.json({ ok: true });
    }

    if (req.method === 'PATCH') {
      const { id } = req.query;
      const { stato, tavolo } = req.body;
      if (!id) return res.status(400).json({ error: 'id mancante' });
      if (stato) await client.execute({ sql: 'UPDATE ordini SET stato=? WHERE id=?', args: [stato, id] });
      if (tavolo !== undefined) await client.execute({ sql: 'UPDATE ordini SET tavolo=? WHERE id=?', args: [tavolo, id] });
      return res.json({ ok: true });
    }

    if (req.method === 'DELETE') {
      const { id } = req.query;
      await client.execute({ sql: 'DELETE FROM ordini WHERE id=?', args: [id] });
      await client.execute({ sql: 'DELETE FROM ordine_items WHERE ordine_id=?', args: [id] });
      return res.json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
}
