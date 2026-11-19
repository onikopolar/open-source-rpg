// socket-server.js — Processo standalone de Socket.io
// Separado do Next.js para evitar que compilações bloqueiem o event loop.
//
// Rode com: node src/socket-server.js
// O Next.js continua no server.js (porta 3000).
// Cloudflare Tunnel: adicione um ingress para porta 3001 no config.yml

require('dotenv').config();

const dev = process.env.NODE_ENV !== 'production';
const isProd = !dev;

const express = require('express');
const http = require('http');
const app = express();
const server = http.createServer(app);

const SOCKET_PORT = parseInt(process.env.SOCKET_PORT || '3001', 10);

const io = require('socket.io')(server, {
  transports: ['websocket', 'polling'],
  pingTimeout: 20000,
  pingInterval: 10000,
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,
    skipMiddlewares: true,
  },
  maxHttpBufferSize: 1e6,
  connectTimeout: isProd ? 10000 : 45000,
  perMessageDeflate: isProd ? { threshold: 1024 } : false,
  maxListeners: 30,
  //  CRÍTICO: desabilita Nagle (TCP_NODELAY) para minimizar latência
  // Em processo separado, não há Next.js pra segurar o event loop
  allowEIO3: true,
});

// Prisma (snapshot de estado)
// A query abaixo espelha src/pages/api/Tabletop/state.js.
// Se mudar o formato do snapshot, atualize os dois.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function buildTabletopState() {
  const [tokens, nevoa] = await prisma.$transaction([
    prisma.tabletopToken.findMany({
      where: { parentId: { not: null } },
      orderBy: { zIndex: 'asc' },
    }),
    prisma.tabletopNevoa.findMany({
      orderBy: { createdAt: 'asc' },
    }),
  ]);
  return { tokens, nevoa, serverTime: new Date().toISOString() };
}

// ─── Health check ──────────────────────────────────────────
app.get('/health', (_req, res) => {
  const count = io.engine.clientsCount;
  res.json({ status: 'ok', clients: count, uptime: process.uptime() });
});

// ─── Socket Handlers ───────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`[socket-server] conectado: ${socket.id.slice(0, 8)} (total: ${io.engine.clientsCount})`);

  // Ping para medição de latência
  socket.on('ping', (cb) => { if (typeof cb === 'function') cb(); });

  socket.on('room:join', (roomName) => socket.join(roomName));

  socket.on('update_hit_points', (data) => {
    io.to(`portrait_character_${data.character_id}`).emit('update_hit_points', data);
  });

  socket.on('dice_roll', (data) => {
    io.to(`dice_character_${data.character_id}`).emit('dice_roll', data);
  });

  socket.on('characterUpdated', (data) => {
    io.emit('characterUpdated', data);
  });

  // ─── Tabletop ──────────────────────────────────────────

  socket.on('tabletop:join', async (data) => {
    const room = `tabletop_${data.tabletopId}`;
    socket.join(room);
    console.log(`[socket-server] [P2P] ${socket.id.slice(0, 8)} entrou em tabletop_${data.tabletopId}`);

    // Empurra snapshot de estado para quem acabou de entrar.
    // Cobre reconexões: o cliente sempre recebe o estado mais recente
    // no join, sem precisar pedir.
    try {
      const state = await buildTabletopState();
      socket.emit('tabletop:state', state);
      console.log(`[socket-server] [STATE] enviado: ${state.tokens.length} tokens, ${state.nevoa.length} nevoa → ${socket.id.slice(0, 8)}`);
    } catch (err) {
      console.error('[socket-server] [STATE] falha no join:', err.message);
    }

    socket.to(room).emit('webrtc:user-joined', { userId: socket.id });

    const roomSockets = io.sockets.adapter.rooms.get(room);
    if (roomSockets) {
      const users = Array.from(roomSockets);
      console.log(`[socket-server] [P2P] sala tabletop_${data.tabletopId}: ${users.length} users`);
      socket.emit('webrtc:room-users', { userIds: users });
    }
  });

  // Resync explícito — o cliente pede quando detecta que o estado pode estar
  // stale (ex: veio de aba suspensa, sem disconnect formal do socket).
  socket.on('tabletop:request-state', async () => {
    try {
      const state = await buildTabletopState();
      socket.emit('tabletop:state', state);
      console.log(`[socket-server] [STATE] enviado (request): ${state.tokens.length} tokens, ${state.nevoa.length} nevoa → ${socket.id.slice(0, 8)}`);
    } catch (err) {
      console.error('[socket-server] [STATE] falha no request:', err.message);
    }
  });

  socket.on('webrtc:get-users', (data) => {
    const room = `tabletop_${data.tabletopId}`;
    const roomSockets = io.sockets.adapter.rooms.get(room);
    if (roomSockets) {
      socket.emit('webrtc:room-users', { userIds: Array.from(roomSockets) });
    }
  });

  // Helper: broadcast para sala
  const broadcast = (event, data) => {
    io.to(`tabletop_${data.tabletopId}`).emit(event, data);
  };

  socket.on('tabletop:tokenMoved', (data) => {
    // socket.to() não devolve o pacote para quem enviou. O cliente já
    // ignorava os próprios eventos, então só economiza tráfego.
    socket.to(`tabletop_${data.tabletopId}`).emit('tabletop:tokenUpdated', data);
  });
  socket.on('tabletop:tokensMoved', (data) => broadcast('tabletop:tokensMoved', data));
  socket.on('tabletop:tokenUpdated', (data) => broadcast('tabletop:tokenUpdated', data));
  socket.on('tabletop:tokenCreated', (data) => broadcast('tabletop:tokenCreated', data));
  socket.on('tabletop:tokenDeleted', (data) => broadcast('tabletop:tokenDeleted', data));

  socket.on('tabletop:tokenInverted', (data) => {
    broadcast('tabletop:tokenUpdated', data);
  });

  socket.on('tabletop:tokenVisibilityChanged', (data) => broadcast('tabletop:tokenUpdated', data));
  socket.on('tabletop:tokenLockChanged', (data) => broadcast('tabletop:tokenUpdated', data));
  socket.on('tabletop:tokenSelected', (data) => broadcast('tabletop:tokenSelected', data));
  socket.on('tabletop:tokenDeselected', (data) => broadcast('tabletop:tokenDeselected', data));
  // Arrastos em andamento deste socket (tokenId -> tabletopId), para avisar
  // o fim do arrasto se o socket cair sem mandar o DragEnd.
  const arrastosAtivos = new Map();

  socket.on('tabletop:tokenDragStart', (data) => {
    if (data && data.tokenId) arrastosAtivos.set(data.tokenId, data.tabletopId);
    broadcast('tabletop:tokenDragStart', data);
  });
  socket.on('tabletop:tokenDragEnd', (data) => {
    if (data && data.tokenId) arrastosAtivos.delete(data.tokenId);
    broadcast('tabletop:tokenDragEnd', data);
  });

  socket.on('tabletop:nevoaCreated', (data) => broadcast('tabletop:nevoaCreated', data));
  socket.on('tabletop:nevoaUpdated', (data) => broadcast('tabletop:nevoaUpdated', data));
  socket.on('tabletop:nevoaDeleted', (data) => broadcast('tabletop:nevoaDeleted', data));
  socket.on('tabletop:nevoaMoved', (data) => broadcast('tabletop:nevoaMoved', data));

  // ─── WebRTC Signaling Relay ──────────────────────────────

  socket.on('webrtc:offer', (data) => {
    if (data.targetUserId) {
      console.log(`[socket-server] [SIG] offer ${socket.id.slice(0, 8)} → ${data.targetUserId.slice(0, 8)}`);
      io.to(data.targetUserId).emit('webrtc:offer', {
        fromUserId: socket.id,
        offer: data.offer,
      });
    }
  });

  socket.on('webrtc:answer', (data) => {
    if (data.targetUserId) {
      console.log(`[socket-server] [SIG] answer ${socket.id.slice(0, 8)} → ${data.targetUserId.slice(0, 8)}`);
      io.to(data.targetUserId).emit('webrtc:answer', {
        fromUserId: socket.id,
        answer: data.answer,
      });
    }
  });

  socket.on('webrtc:ice-candidate', (data) => {
    if (data.targetUserId) {
      io.to(data.targetUserId).emit('webrtc:ice-candidate', {
        fromUserId: socket.id,
        candidate: data.candidate,
      });
    }
  });

  // Avisa a sala que o peer saiu, para o P2P limpar sem esperar
  // o timeout de ICE (~30s). `disconnecting` ainda tem socket.rooms
  // populado; `disconnect` já limpou.
  socket.on('disconnecting', () => {
    for (const room of socket.rooms) {
      if (room.startsWith('tabletop_')) {
        socket.to(room).emit('webrtc:user-left', { userId: socket.id });
      }
    }
  });


  socket.on('disconnect', () => {
    for (const [tokenId, tabletopId] of arrastosAtivos) {
      io.to(`tabletop_${tabletopId}`).emit('tabletop:tokenDragEnd', {
        tabletopId,
        tokenId,
        userId: socket.id,
      });
    }
    arrastosAtivos.clear();
    console.log(`[socket-server] desconectado: ${socket.id.slice(0, 8)} (total: ${io.engine.clientsCount})`);
  });
});

// ─── Inicialização ────────────────────────────────────────
server.listen(SOCKET_PORT, () => {
  console.log(`[socket-server] Rodando na porta ${SOCKET_PORT} (independente do Next.js)`);
  console.log(`[socket-server] Health check: http://localhost:${SOCKET_PORT}/health`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('[socket-server] SIGTERM — desligando...');
  // Fire-and-forget: o pool do Prisma se fecha quando todas as queries
  // em voo terminarem. Não awaitamos para não atrasar o shutdown.
  prisma.$disconnect().catch((e) => console.error('[socket-server] Prisma disconnect:', e.message));
  io.close();
  server.close(() => process.exit(0));
});

process.on('SIGINT', () => {
  console.log('[socket-server] SIGINT — desligando...');
  prisma.$disconnect().catch((e) => console.error('[socket-server] Prisma disconnect:', e.message));
  io.close();
  server.close(() => process.exit(0));
});
