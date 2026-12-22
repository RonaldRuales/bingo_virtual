/**
 * Configuración de canales de notificación gratuitos.
 *
 * SEGURIDAD:
 * - TELEGRAM_BOT_TOKEN y RESEND_API_KEY / BREVO_API_KEY deben configurarse
 *   EXCLUSIVAMENTE como secretos del backend (Cloudflare Worker / Supabase Edge Function).
 * - Desde el navegador solo se habilitan:
 *   1) Enlaces directos WhatsApp (wa.me) sin tokens.
 *   2) Notificaciones nativas del navegador (Web Notifications / Push).
 *   3) Webhook opcional hacia su propio backend seguro (Cloudflare Worker).
 *   4) Publicación operativa directa a un tópico privado de ntfy.sh (sin datos personales sensibles).
 */
export const DEFAULT_NOTIFICATIONS_CONFIG = Object.freeze({
  whatsapp: {
    enabled: true,
    organizerPhone: '', // Formato internacional sin '+' (ej: 593991234567)
    countryCode: '593',
    groupInviteUrl: '', // Opcional: enlace al Grupo o Canal de WhatsApp del evento
    liveStreamUrl: '', // Opcional: enlace de Zoom, Meet, Facebook Live o YouTube Live
    inviteTemplate:
      '¡Participa en {marca}!\n' +
      '{organizador}\n' +
      '• Sala: {sala}\n' +
      '• Precio por cartón: {precio}\n' +
      '• Conéctate aquí: {enlace}',
    saleTemplate:
      'Hola {jugador}, tu cartón de {marca} ya está registrado.\n' +
      '• Código: {codigo}\n' +
      '• Ronda: {ronda}\n' +
      '• Estado: {estado}\n' +
      '• Monto: {monto}\n' +
      'Abre tu cartón aquí: {enlace}',
    winnerTemplate:
      '¡FELICIDADES {jugador}! Tu cartón {codigo} fue verificado ganador en {marca} ({patron}).',
  },
  ntfy: {
    enabled: false,
    serverUrl: 'https://ntfy.sh',
    topic: '', // Ej: mi-bingo-privado-a9f3c2 (usar un nombre aleatorio difícil de adivinar)
    notifyOnSale: true,
    notifyOnClaim: true,
    notifyOnRoundStart: true,
  },
  browserPush: {
    enabled: false,
    vapidPublicKey: '', // Clave pública VAPID (la privada solo va en el backend)
  },
  backendWebhook: {
    enabled: false,
    endpointUrl: '', // Ej: https://tu-worker.workers.dev/api/notify
    notifyTelegramViaBackend: false,
    notifyEmailViaBackend: false,
  },
});
