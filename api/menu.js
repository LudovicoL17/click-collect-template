import { createClient } from '@libsql/client';

function db() {
  return createClient({ url: process.env.TURSO_URL, authToken: process.env.TURSO_TOKEN });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const client = db();

  try {
    if (req.method === 'GET') {
      const [cats, prods] = await Promise.all([
        client.execute('SELECT * FROM categorie ORDER BY ordine,id'),
        client.execute('SELECT * FROM prodotti ORDER BY ordine,id'),
      ]);
      return res.json({
        categorie: cats.rows.map(r => ({ ...r, attivo: Number(r.attivo) === 1 })),
        prodotti: prods.rows.map(r => ({ ...r, disponibile: Number(r.disponibile) === 1 })),
      });
    }

    // Admin routes — require auth header
    const auth = req.headers.authorization;
    if (auth !== 'Bearer ' + process.env.ADMIN_SECRET) return res.status(401).json({ error: 'Non autorizzato' });

    if (req.method === 'POST') {
      const { type, ...data } = req.body;
      if (type === 'categoria') {
        await client.execute({ sql: 'INSERT INTO categorie (nome,ordine,attivo) VALUES (?,?,1)', args: [data.nome, data.ordine || 0] });
      } else {
        await client.execute({
          sql: 'INSERT INTO prodotti (categoria_id,nome,descrizione,prezzo,disponibile,ordine) VALUES (?,?,?,?,1,?)',
          args: [data.categoria_id, data.nome, data.descrizione || '', data.prezzo, data.ordine || 0],
        });
      }
      return res.json({ ok: true });
    }

    if (req.method === 'PUT') {
      const { type, id, ...data } = req.body;
      if (type === 'categoria') {
        await client.execute({ sql: 'UPDATE categorie SET nome=?,ordine=?,attivo=? WHERE id=?', args: [data.nome, data.ordine, data.attivo ? 1 : 0, id] });
      } else {
        await client.execute({
          sql: 'UPDATE prodotti SET nome=?,descrizione=?,prezzo=?,disponibile=?,ordine=?,categoria_id=? WHERE id=?',
          args: [data.nome, data.descrizione, data.prezzo, data.disponibile ? 1 : 0, data.ordine, data.categoria_id, id],
        });
      }
      return res.json({ ok: true });
    }

    if (req.method === 'DELETE') {
      const { type, id } = req.query;
      if (type === 'categoria') await client.execute({ sql: 'DELETE FROM categorie WHERE id=?', args: [id] });
      else await client.execute({ sql: 'DELETE FROM prodotti WHERE id=?', args: [id] });
      return res.json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
}
