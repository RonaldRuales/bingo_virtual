/**
 * Adaptador opcional para conectar el frontend con backend real en la nube:
 * - Cloudflare Worker + Durable Object WebSocket (recomendado Free Tier sin pausa)
 * - Supabase Postgres + Realtime (alternativa visual)
 * Si el modo es 'local', opera sin errores de red usando BroadcastChannel.
 */

let activeSocket = null;

export function connectCloudRoom({ cloudConfig, onEvent, onStatus }) {
  disconnectCloudRoom();
  const mode = cloudConfig?.mode || 'local';

  if (mode === 'local') {
    onStatus?.({ connected: false, mode: 'local', message: 'Modo local activo (multi-pestaña instantáneo).' });
    return;
  }

  if (mode === 'cloudflare') {
    const base = String(cloudConfig.workerBaseUrl || '').trim().replace(/\/+$/, '');
    const room = encodeURIComponent(String(cloudConfig.roomCode || 'SALA-01').trim());
    if (!/^https:\/\//i.test(base) && !/^http:\/\/localhost/i.test(base)) {
      onStatus?.({ connected: false, mode: 'cloudflare', message: 'URL del Worker inválida (debe iniciar con https://).' });
      return;
    }
    const wsUrl = base.replace(/^http/i, 'ws') + `/ws/room/${room}`;
    try {
      activeSocket = new WebSocket(wsUrl);
      onStatus?.({ connected: false, mode: 'cloudflare', message: 'Conectando a sala en Cloudflare...' });

      activeSocket.addEventListener('open', () => {
        onStatus?.({ connected: true, mode: 'cloudflare', message: `Conectado en vivo (${cloudConfig.roomCode}).` });
      });
      activeSocket.addEventListener('message', (evt) => {
        try {
          const data = JSON.parse(evt.data);
          onEvent?.(data);
        } catch {
          // Ignorar tramas malformadas
        }
      });
      activeSocket.addEventListener('close', () => {
        onStatus?.({ connected: false, mode: 'cloudflare', message: 'Conexión WebSocket cerrada.' });
      });
      activeSocket.addEventListener('error', () => {
        onStatus?.({ connected: false, mode: 'cloudflare', message: 'No se pudo conectar al Worker (verifique despliegue y CORS).' });
      });
    } catch (err) {
      onStatus?.({ connected: false, mode: 'cloudflare', message: `Error de conexión: ${err.message}` });
    }
    return;
  }

  if (mode === 'supabase') {
    const url = String(cloudConfig.supabaseUrl || '').trim();
    if (!/^https:\/\//i.test(url) || !cloudConfig.supabaseAnonKey) {
      onStatus?.({
        connected: false,
        mode: 'supabase',
        message: 'Complete Supabase URL y clave pública anon en Configuración.',
      });
      return;
    }
    onStatus?.({
      connected: false,
      mode: 'supabase',
      message: 'Configuración de Supabase lista. Active el cliente Realtime siguiendo docs/GUIA_DESPLIEGUE_NUBE.md.',
    });
  }
}

export function disconnectCloudRoom() {
  if (activeSocket) {
    try {
      activeSocket.close();
    } catch {
      // noop
    }
    activeSocket = null;
  }
}

export async function testCloudHealth(workerBaseUrl) {
  const base = String(workerBaseUrl || '').trim().replace(/\/+$/, '');
  if (!base) return { ok: false, message: 'Ingrese la URL del Worker.' };
  try {
    const resp = await fetch(`${base}/api/health`);
    if (!resp.ok) return { ok: false, message: `Servidor respondió HTTP ${resp.status}.` };
    const data = await resp.json();
    return { ok: true, message: `En línea: ${data.service || 'Bingo API'} (${data.status || 'ok'}).` };
  } catch (err) {
    return { ok: false, message: `Sin respuesta: ${err.message}` };
  }
}
