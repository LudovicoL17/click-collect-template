export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).end();

  const { tipo, id, nome, tel, email, slot, totale } = req.body;

  // ── SMS via Twilio (opzionale) ───────────────────────────
  if (process.env.TWILIO_SID && process.env.TWILIO_TOKEN && tel) {
    try {
      const body = tipo === 'nuovo_ordine'
        ? `✅ Ordine confermato #${String(id).slice(-6).toUpperCase()}!\nOrario: ${slot}\nTotale: CHF ${Number(totale).toFixed(2)}\nGrazie!`
        : `Il tuo ordine #${String(id).slice(-6).toUpperCase()} è pronto! 🎉`;

      const auth = Buffer.from(`${process.env.TWILIO_SID}:${process.env.TWILIO_TOKEN}`).toString('base64');
      await fetch(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_SID}/Messages.json`, {
        method: 'POST',
        headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ From: process.env.TWILIO_FROM, To: tel, Body: body }).toString(),
      });
    } catch (e) { console.error('Twilio error:', e.message); }
  }

  // ── Email via Resend (opzionale) ─────────────────────────
  if (process.env.RESEND_API_KEY && email) {
    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || 'ordini@ristorante.it',
          to: email,
          subject: `Ordine confermato #${String(id).slice(-6).toUpperCase()}`,
          html: `<h2>Grazie, ${nome}!</h2><p>Il tuo ordine è stato ricevuto.</p><p><strong>Orario:</strong> ${slot}<br><strong>Totale:</strong> CHF ${Number(totale).toFixed(2)}</p>`,
        }),
      });
    } catch (e) { console.error('Resend error:', e.message); }
  }

  res.json({ ok: true });
}
