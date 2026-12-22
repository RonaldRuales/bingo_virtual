/**
 * Durable Object autoritativo para una sala de Bingo en tiempo real (Cloudflare SQLite DO).
 * - Genera cada bolilla en el servidor con crypto.getRandomValues (imposible manipular desde el cliente).
 * - Mantiene estado persistente entre reconexiones y difunde cambios por WebSocket.
 */
function secureShuffle(items) {
  const arr = [...items];
  const buf = new Uint32Array(1);
  for (let i = arr.length - 1; i > 0; i--) {
    const maxExclusive = i + 1;
    const limit = 0xffffffff - ((0xffffffff + 1) % maxExclusive);
    let val;
    do {
      crypto.getRandomValues(buf);
      val = buf[0];
    } while (val > limit);
    const j = val % maxExclusive;
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export class BingoRoomDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sessions = new Set();
    this.roomState = null;
  }

  async ensureLoaded(roomCode = 'SALA-01') {
    if (this.roomState) return this.roomState;
    const stored = await this.state.storage.get('roomState');
    if (stored) {
      this.roomState = stored;
      return stored;
    }
    const max = 75;
    this.roomState = {
      roomCode,
      variant: '75',
      activePatternId: 'quina-linea',
      status: 'esperando',
      drawnNumbers: [],
      remainingPool: secureShuffle(Array.from({ length: max }, (_, i) => i + 1)),
      lastBall: null,
      updatedAt: new Date().toISOString(),
    };
    await this.state.storage.put('roomState', this.roomState);
    return this.roomState;
  }

  broadcast(payload) {
    const serialized = JSON.stringify(payload);
    for (const ws of this.sessions) {
      try {
        ws.send(serialized);
      } catch {
        this.sessions.delete(ws);
      }
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    const roomCode = url.searchParams.get('room') || 'SALA-01';
    const room = await this.ensureLoaded(roomCode);

    // Conexión WebSocket de jugadores / pantalla TV
    if (request.headers.get('Upgrade') === 'websocket') {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();
      this.sessions.add(server);
      server.send(JSON.stringify({ type: 'ROOM_STATE', session: this.publicSession(room) }));

      server.addEventListener('close', () => this.sessions.delete(server));
      server.addEventListener('error', () => this.sessions.delete(server));

      return new Response(null, { status: 101, webSocket: client });
    }

    if (request.method === 'GET' && url.pathname.endsWith('/state')) {
      return Response.json({ ok: true, session: this.publicSession(room) });
    }

    if (request.method === 'POST' && url.pathname.endsWith('/draw')) {
      if (room.remainingPool.length === 0) {
        return Response.json({ ok: false, error: 'Todas las bolillas ya fueron cantadas.' }, { status: 409 });
      }
      const next = room.remainingPool.pop();
      room.drawnNumbers.push(next);
      room.lastBall = next;
      room.status = 'en_curso';
      room.updatedAt = new Date().toISOString();
      await this.state.storage.put('roomState', room);

      const pub = this.publicSession(room);
      this.broadcast({ type: 'ROOM_STATE', ball: next, session: pub });
      return Response.json({ ok: true, ball: next, session: pub });
    }

    if (request.method === 'POST' && url.pathname.endsWith('/reset')) {
      let body = {};
      try { body = await request.json(); } catch { /* noop */ }
      const variant = body.variant === '90' ? '90' : '75';
      const max = variant === '90' ? 90 : 75;
      room.variant = variant;
      room.status = 'esperando';
      room.drawnNumbers = [];
      room.remainingPool = secureShuffle(Array.from({ length: max }, (_, i) => i + 1));
      room.lastBall = null;
      room.updatedAt = new Date().toISOString();
      await this.state.storage.put('roomState', room);

      const pub = this.publicSession(room);
      this.broadcast({ type: 'ROOM_STATE', reset: true, session: pub });
      return Response.json({ ok: true, session: pub });
    }

    return Response.json({ ok: false, error: 'Ruta de sala no válida.' }, { status: 404 });
  }

  publicSession(room) {
    // Nunca exponer remainingPool al navegador (evita predecir futuras bolillas)
    return {
      roomCode: room.roomCode,
      variant: room.variant,
      activePatternId: room.activePatternId,
      status: room.status,
      drawnNumbers: room.drawnNumbers,
      lastBall: room.lastBall,
      updatedAt: room.updatedAt,
      connectedClients: this.sessions.size,
    };
  }
}
