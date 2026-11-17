import io from 'socket.io-client';

const isProd = process.env.NODE_ENV === 'production';

// Socket server em processo separado (porta 3001).
// Em dev: conecta no subdominio dedicado via Cloudflare Tunnel (WSS).
// Em prod: usa NEXT_PUBLIC_SOCKET_URL do .env
const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL
  || (!isProd ? 'https://open-source-rpg-socket.oniko.org' : undefined);

const socket = io(SOCKET_URL, {
  // WebSocket primeiro, polling como fallback
  // Essencial: mobile/Funnel frequentemente falha WebSocket puro
  transports: ['websocket', 'polling'],
  // Reconexão com backoff — Infinity para nunca desistir
  // (navegador em background perde conexão, precisa reconectar ao voltar)
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 200,
  reconnectionDelayMax: 5000,
  // Timeouts
  timeout: isProd ? 20000 : 30000,
});

// ─── Log de transporte: WebSocket vs Polling ───────────────────
socket.on('connect', () => {
  const transport = socket.io?.engine?.transport?.name || 'desconhecido';
  if (transport !== 'websocket') {
    console.warn('[socket] Usando polling HTTP. Latencia aumentada.');
  }
});

socket.io?.engine?.on?.('upgrade', () => {});

// Log de latencia a cada 30s
if (isProd) {
  setInterval(() => {
    if (socket.connected) {
      const start = Date.now();
      socket.emit('ping', () => { void (Date.now() - start); });
    }
  }, 30000);
}

// ─── Visibility change: reconecta ao voltar para a aba ──────────
// Quando o usuario sai da aba (mobile: troca de app, desktop: alt+tab,
// idle prolongado), o navegador throttla o socket e a conexao pode
// morrer. Ao detectar que a aba voltou a ficar visivel, forçamos
// uma reconexao limpa (disconnect + connect) para garantir que o
// socket entre nas salas novamente.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      // Pequeno delay para o navegador reativar timers de rede
      setTimeout(() => {
        if (!socket.connected) {
          // Força desconexao limpa e reconecta do zero.
          // O evento 'reconnect' disparado pelos hooks
          // (useSincronizacaoTokens, NuvemFOV) re-entra nas salas.
          socket.disconnect();
          socket.connect();
        }
      }, 300);
    }
  });
}

export default socket;