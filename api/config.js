export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.json({
    stripePk: process.env.STRIPE_PUBLISHABLE_KEY || '',
    nomeRistorante: process.env.NOME_RISTORANTE || 'Il Ristorante',
    currency: process.env.CURRENCY || 'CHF',
  });
}
