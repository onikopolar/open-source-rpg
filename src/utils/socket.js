import { io } from 'socket.io-client';

const isProd = process.env.NODE_ENV === 'production';
const isBrowser = typeof window !== 'undefined';

// Socket server em processo separado (porta 3001).
// Em dev: conecta no subdominio dedicado via Cloudflare Tunnel (WSS).
// Em prod: usa NEXT_PUBLIC_SOCKET_URL do .env
const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL
  || (!isProd ? 'https://open-source-rpg-socket.oniko.org' : undefined);

const socket = io(SOCKET_URL, {
  autoConnect: isBrowser, // nao conecta durante SSR
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 300,
  reconnectionDelayMax: 3000,
  randomizationFactor: 0.5,
  timeout: isProd ? 20000 : 30000,
});

// O cliente NAO reconecta sozinho quando o servidor derruba a conexao.
socket.on('disconnect', (reason) => {
  if (reason === 'io server disconnect') socket.connect();
});

// Apos ficar em background o socket pode estar "zumbi" (cliente acha
// que esta conectado, mas a conexao morreu). Se ficou fora por mais de
// LIMITE_ESCONDIDO_MS, fecha o transporte: o Manager reconecta e o
// evento 'connect' faz os hooks reentrarem nas salas.
const LIMITE_ESCONDIDO_MS = 5000;
let escondidoDesde = null;

function aoVoltar() {
  const tempoFora = escondidoDesde ? Date.now() - escondidoDesde : 0;
  escondidoDesde = null;

  if (!socket.connected) {
    if (!socket.active) socket.connect();
    return;
  }

  if (tempoFora > LIMITE_ESCONDIDO_MS) {
    socket.io.engine?.close();
  }
}

if (isBrowser) {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      escondidoDesde = Date.now();
    } else {
      aoVoltar();
    }
  });

  // Rede voltou (ex.: Wi-Fi para 4G): conexao antiga e invalida.
  window.addEventListener('online', () => {
    if (socket.connected) socket.io.engine?.close();
    else if (!socket.active) socket.connect();
  });

  // bfcache (Safari/iOS): a pagina volta congelada, sem recarregar.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      escondidoDesde = escondidoDesde || Date.now() - LIMITE_ESCONDIDO_MS - 1;
      aoVoltar();
    }
  });
}

if (isBrowser && !isProd) window.__socket = socket;
export default socket;
