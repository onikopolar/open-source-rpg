/**
 * scripts/dev.js
 * Inicia o servidor de desenvolvimento (Next.js + Socket.io).
 *
 * O Cloudflare Tunnel é gerenciado como SERVIÇO do Windows (cloudflared.exe).
 * Este script NÃO sobe o túnel se ele já estiver rodando — apenas detecta
 * e reaproveita. Se não estiver rodando, cai no fallback de subir manualmente.
 *
 * Domínio: https://open-source-rpg.oniko.org
 *
 * Configuração no .env (opcional):
 *   CLOUDFLARE_TUNNEL_NAME=nome-do-tunel   (auto-detecta se não informado)
 *   CLOUDFLARE_TUNNEL_TOKEN=eyJ...          (só se for túnel gerenciado via Dashboard)
 *
 * Ctrl+C mata todos os processos corretamente.
 */
require('dotenv').config();
const { execSync, spawn } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');

const TUNNEL_PORT = 3000;
const SOCKET_PORT = parseInt(process.env.SOCKET_PORT || '3001', 10);
const SERVER_SCRIPT = path.join(__dirname, '..', 'src', 'server.js');
const SOCKET_SERVER_SCRIPT = path.join(__dirname, '..', 'src', 'socket-server.js');
const DOMAIN = 'open-source-rpg.oniko.org';
const DEFAULT_TUNNEL_NAME = 'Brasil RD Oficial';

// Processos filhos que precisam ser mortos no cleanup
const children = [];

function cleanup() {
  console.log('\n[dev] Encerrando processos...');
  for (const child of children) {
    try { child.kill('SIGTERM'); } catch (_) { /* já morreu */ }
  }
  setTimeout(() => {
    for (const child of children) {
      try { child.kill('SIGKILL'); } catch (_) { /* já morreu */ }
    }
    process.exit(0);
  }, 2000);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
process.on('exit', () => {
  for (const child of children) {
    try { child.kill('SIGKILL'); } catch (_) {}
  }
});

// ─── Helpers ─────────────────────────────────────────────────────

function isWindows() {
  return os.platform() === 'win32';
}

function isCloudflaredInstalled() {
  try {
    execSync('cloudflared --version', { stdio: 'pipe', timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Detecta automaticamente o nome do túnel Cloudflare.
 * 1. CLOUDFLARE_TUNNEL_NAME no ambiente
 * 2. `cloudflared tunnel list` (primeiro túnel da lista)
 * 3. Fallback: DEFAULT_TUNNEL_NAME
 */
function detectTunnelName() {
  if (process.env.CLOUDFLARE_TUNNEL_NAME) {
    return process.env.CLOUDFLARE_TUNNEL_NAME;
  }

  try {
    const output = execSync('cloudflared tunnel list', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 5000,
    });

    const lines = output.trim().split('\n');
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const match = line.match(/^([a-f0-9-]{36})\s+(.+?)\s+(\d{4}-\d{2}-\d{2}T)/);
      if (match) {
        return match[2].trim();
      }
    }
  } catch {
    // sem cert ou sem rede — ignora
  }

  return DEFAULT_TUNNEL_NAME;
}

/**
 * Verifica se o cloudflared está rodando (serviço ou processo manual).
 */
function isTunnelRunning() {
  try {
    const cmd = isWindows()
      ? 'tasklist /FI "IMAGENAME eq cloudflared.exe" 2>NUL'
      : 'pgrep -f cloudflared';
    const output = execSync(cmd, {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 3000,
    });
    return isWindows()
      ? output.includes('cloudflared.exe')
      : output.trim().length > 0;
  } catch {
    return false;
  }
}

// ─── Processos ───────────────────────────────────────────────────

function garantirBuild() {
  const raiz = path.join(__dirname, '..');
  const buildId = path.join(raiz, '.next', 'BUILD_ID');
  const maisRecente = (dir) => {
    let max = 0;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      const t = e.isDirectory() ? maisRecente(p) : fs.statSync(p).mtimeMs;
      if (t > max) max = t;
    }
    return max;
  };
  let precisa = !fs.existsSync(buildId);
  if (!precisa) {
    precisa = maisRecente(path.join(raiz, 'src')) > fs.statSync(buildId).mtimeMs;
  }
  if (precisa) {
    console.log('[dev]  Build ausente ou desatualizado — rodando next build (pode demorar)...');
    execSync('npx next build', { cwd: raiz, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production' } });
  } else {
    console.log('[dev]  Build de producao em dia.');
  }
}

function startServer() {
  garantirBuild();
  console.log('[dev]  Iniciando Next.js (producao) na porta', TUNNEL_PORT, '...');
  const server = spawn('node', [SERVER_SCRIPT], {
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production' },
  });
  children.push(server);

  server.on('error', (err) => {
    console.error('[dev] Erro ao iniciar servidor Next.js:', err.message);
    cleanup();
  });

  server.on('exit', (code) => {
    console.log(`[dev] Servidor Next.js encerrado (code ${code})`);
    cleanup();
  });
}

function startSocketServer() {
  console.log('[dev]  Iniciando Socket.io na porta', SOCKET_PORT, '...');
  const socketServer = spawn('node', [SOCKET_SERVER_SCRIPT], {
    stdio: 'inherit',
    env: { ...process.env, SOCKET_PORT: String(SOCKET_PORT) },
  });
  children.push(socketServer);

  socketServer.on('error', (err) => {
    console.error('[dev] Erro ao iniciar Socket server:', err.message);
    cleanup();
  });

  socketServer.on('exit', (code) => {
    console.log(`[dev] Socket server encerrado (code ${code})`);
    cleanup();
  });
}

function startTunnel(tunnelName, token) {
  let args;
  if (token) {
    args = ['tunnel', 'run', '--token', token];
  } else if (tunnelName) {
    args = ['tunnel', 'run', tunnelName];
  } else {
    args = ['tunnel', '--url', `http://localhost:${TUNNEL_PORT}`];
  }

  console.log('[dev]   Iniciando Cloudflare Tunnel...');
  console.log(`[dev]  Acesse: https://${DOMAIN}`);

  const tunnel = spawn('cloudflared', args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
  });

  const logStream = fs.createWriteStream(
    path.join(__dirname, '..', '.cloudflared.log'),
    { flags: 'a' }
  );
  tunnel.stdout.pipe(logStream);
  tunnel.stderr.pipe(logStream);
  children.push(tunnel);

  tunnel.on('error', (err) => {
    console.error('[dev]  Erro ao iniciar Cloudflare Tunnel:', err.message);
    if (err.message && err.message.includes('cert')) {
      console.error('[dev]  Você precisa fazer login no cloudflared primeiro:');
      console.error('[dev]    cloudflared login');
    }
    cleanup();
  });

  tunnel.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[dev] Tunnel encerrado com erro (code ${code})`);
      cleanup();
      return;
    }
    console.log('[dev] Tunnel encerrado.');
  });
}

// ─── Main ────────────────────────────────────────────────────────

if (!isCloudflaredInstalled()) {
  console.error('[dev]  cloudflared não encontrado!');
  console.error('[dev] Instale rapidamente com:');
  if (isWindows()) {
    console.error('[dev]   winget install Cloudflare.cloudflared');
  } else {
    console.error('[dev]   brew install cloudflared   (macOS)');
    console.error('[dev]   ou baixe de: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/');
  }
  process.exit(1);
}

console.log('[dev]  cloudflared detectado.');

const tunnelToken = process.env.CLOUDFLARE_TUNNEL_TOKEN || null;
const tunnelName = detectTunnelName();

if (tunnelToken) {
  console.log('[dev]  Túnel com token detectado (via CLOUDFLARE_TUNNEL_TOKEN).');
} else if (tunnelName) {
  console.log(`[dev]  Túnel detectado: "${tunnelName}"`);
} else {
  console.log('[dev]   Nenhum túnel nomeado encontrado. Usando quick tunnel (URL temporária).');
}

console.log('[dev] Verificando Cloudflare Tunnel...');

if (isTunnelRunning()) {
  console.log('[dev]  cloudflared já rodando (serviço) — usando tunnel existente.');
  console.log(`[dev]  Acesse: https://${DOMAIN}`);
} else {
  console.log('[dev]  Nenhum cloudflared ativo — iniciando tunel...');
  startTunnel(tunnelName, tunnelToken);
}

setTimeout(() => {
  startSocketServer();
  startServer();
}, 2000);