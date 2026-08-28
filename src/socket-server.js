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
  pingTimeout: isProd ? 600000 : 120000,
  pingInterval: isProd ? 60000 : 30000,
  maxHttpBufferSize: 1e6,
  connectTimeout: isProd ? 10000 : 45000,
  perMessageDeflate: isProd ? { threshold: 1024 } : false,
  maxListeners: 30,
  //  CRÍTICO: desabilita Nagle (TCP_NODELAY) para minimizar latência
  // Em processo separado, não há Next.js pra segurar o event loop
  allowEIO3: true,
});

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

  socket.on('tabletop:join', (data) => {
    const room = `tabletop_${data.tabletopId}`;
    socket.join(room);
    console.log(`[socket-server] [P2P] ${socket.id.slice(0, 8)} entrou em tabletop_${data.tabletopId}`);

    socket.to(room).emit('webrtc:user-joined', { userId: socket.id });

    const roomSockets = io.sockets.adapter.rooms.get(room);
    if (roomSockets) {
      const users = Array.from(roomSockets);
      console.log(`[socket-server] [P2P] sala tabletop_${data.tabletopId}: ${users.length} users`);
      socket.emit('webrtc:room-users', { userIds: users });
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

  socket.on('tabletop:tokenMoved', (data) => broadcast('tabletop:tokenUpdated', data));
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
  socket.on('tabletop:tokenDragStart', (data) => broadcast('tabletop:tokenDragStart', data));
  socket.on('tabletop:tokenDragEnd', (data) => broadcast('tabletop:tokenDragEnd', data));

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

  socket.on('disconnect', () => {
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
  io.close();
  server.close(() => process.exit(0));
});

process.on('SIGINT', () => {
  console.log('[socket-server] SIGINT — desligando...');
  io.close();
  server.close(() => process.exit(0));
});
