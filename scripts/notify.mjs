// Envía la notificación push de GymFit. Lo ejecuta GitHub Actions cada hora.
import webpush from 'web-push';
import { phraseFor } from '../phrases.js';
import { ROUTINE } from '../routine.js';

const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_SUBSCRIPTION, SCHEDULE, KIND, WATER_ML } = process.env;
if (!VAPID_PRIVATE_KEY || !PUSH_SUBSCRIPTION) {
  console.log('Faltan los secretos VAPID_PRIVATE_KEY o PUSH_SUBSCRIPTION. No se envía nada.');
  process.exit(0);
}

webpush.setVapidDetails('mailto:diegovalleg@users.noreply.github.com', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

// Hora de Lima (UTC-5, sin horario de verano)
const lima = new Date(Date.now() - 5 * 3600 * 1000);
const kind = KIND || (SCHEDULE === '45 12 * * 1-6' ? 'gym' : 'agua');

const payload = kind === 'gym'
  ? { title: '🏋️ Hora del gym', body: `Hoy toca: ${ROUTINE[lima.getUTCDay()].title}. ¡Vamos!`, tag: 'gym' }
  : { title: `💧 Toma ~${WATER_ML || 350} ml de agua`, body: phraseFor(lima), tag: 'agua' };

for (const sub of [].concat(JSON.parse(PUSH_SUBSCRIPTION))) {
  try {
    await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 3000, urgency: 'high' });
    console.log('Enviado:', kind, payload.title, '|', payload.body);
  } catch (e) {
    console.error('Error al enviar:', e.statusCode, e.body || e.message);
    process.exitCode = 1;
  }
}
