require('dotenv').config();

const dev = process.env.NODE_ENV !== 'production';
const isProd = !dev;

const express = require('express');
const path = require('path');
const fs = require('fs');
const app = express();
const server = require('http').createServer(app);
const next = require('next');

const port = process.env.PORT || 3000;

const nextApp = next({ dev, turbo: false });
const nextHandler = nextApp.getRequestHandler();

const log = (...args) => { if (dev) console.log(...args); };
const logError = (...args) => { console.error(...args); };

console.log(`[Server] Iniciando na porta ${port} (${dev ? 'dev' : 'prod'})`);
console.log(`[Server] Socket server deve rodar separadamente: node src/socket-server.js`);

// Configuração de arquivos estáticos
const uploadsPath = path.join(process.cwd(), 'public/uploads');
if (!fs.existsSync(uploadsPath)) fs.mkdirSync(uploadsPath, { recursive: true });

// Remove trailing slash de URLs de arquivos estáticos.
// Com trailingSlash: true no Next.js, algumas requisições podem vir com
// barra no final (ex: /uploads/tokens/img.png/), e o express.static
// interpreta como diretório, retornando 404 para o arquivo.
app.use('/uploads', (req, res, next) => {
  if (req.path.endsWith('/') && req.path.length > 1) {
    // Redireciona /uploads/tokens/img.png/ → /uploads/tokens/img.png
    const cleanPath = req.path.replace(/\/+$/, '');
    return res.redirect(301, cleanPath + (req.url.slice(req.path.length) || ''));
  }
  next();
});

app.use('/uploads', express.static(uploadsPath));

// ─── Filtro anti-scanner ────────────────────────────────────────
// Silencia requisições de bots que escaneiam por arquivos sensíveis
// Retorna 404 sem poluir o log — são inofensivos mas barulhentos
const SCANNER_PATTERNS = [
  /\.env/i,                     // .env, .env.docker, .env.live, etc.
  /\.runtimeconfig\.json/i,     // Firebase/GCP
  /\.git/i,                     // .git, .git/config, .git/HEAD
  /wp-admin/i,                  // WordPress
  /wp-login/i,                  // WordPress
  /\.aws/i,                     // AWS credentials
  /\.dockerenv/i,               // Docker
  /\.htaccess/i,                // Apache
  /\.bash/i,                    // .bash_history, .bashrc
  /phpmyadmin/i,                // phpMyAdmin
  /config\.json/i,              // config.json
  /adminer/i,                   // Adminer
  /actuator/i,                  // Spring Boot Actuator
  /\.DS_Store/i,                // macOS
  /cgi-bin/i,                   // CGI exploits
  /\.vscode/i,                  // VS Code
  /vendor/i,                    // PHP composer
  /node_modules/i,              // Node modules
  /composer\.(json|lock)/i,     // PHP composer
  /package-lock\.json/i,        // npm
  /yarn\.lock/i,                // Yarn
  /Gemfile/i,                   // Ruby
  /\.ssh/i,                     // SSH keys
  /id_rsa/i,                    // SSH keys
  /\.config/i,                  // Config files
  /sendgrid/i,                  // SendGrid
];

function isScannerRequest(url) {
  return SCANNER_PATTERNS.some((p) => p.test(url));
}

app.use((req, res, next) => {
  if (isScannerRequest(req.url)) {
    // Responde silenciosamente — sem log, sem barulho
    return res.status(404).end();
  }
  next();
});

nextApp.prepare().then(() => {
  app.all('*', (req, res) => nextHandler(req, res));

  server.listen(port, (err) => {
    if (err) { console.error('[Server] Erro:', err); throw err; }
    console.log(`[Server] Rodando em http://localhost:${port}`);
  });
}).catch((err) => {
  console.error('[Server] Falha na preparacao do Next.js:', err);
  process.exit(1);
});

process.on('SIGTERM', () => {
  console.log('[Server] SIGTERM recebido, desligando graciosamente');
  server.close(() => {
    console.log('[Server] Processo terminado');
  });
});

process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[Server] Unhandled Rejection at:', promise, 'reason:', reason);
});