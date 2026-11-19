// src/pages/api/upload/token.js

import { IncomingForm } from 'formidable';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  try {
    const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'tokens');
    
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const form = new IncomingForm({
      uploadDir,
      keepExtensions: true,
      maxFileSize: 10 * 1024 * 1024,
    });

    // Transformando o callback em Promise para o Next.js esperar
    const { files } = await new Promise((resolve, reject) => {
      form.parse(req, (err, fields, files) => {
        if (err) reject(err);
        else resolve({ fields, files });
      });
    });

    const file = files.file?.[0] || files.imagem?.[0];
    if (!file) {
      return res.status(400).json({ error: 'Nenhum arquivo enviado' });
    }

    const mimeType = file.mimetype || 'image/png';
    let ext = path.extname(file.originalFilename || '');
    
    if (!ext) {
      const mimeMap = {
        'image/png': '.png',
        'image/jpeg': '.jpg',
        'image/jpg': '.jpg',
        'image/gif': '.gif',
        'image/webp': '.webp',
        'image/bmp': '.bmp',
        'image/svg+xml': '.svg',
      };
      ext = mimeMap[mimeType] || '.png';
    }
    
    const nomeArquivo = `${Date.now()}${ext}`;
    const caminhoAntigo = file.filepath;
    const caminhoNovo = path.join(uploadDir, nomeArquivo);

    console.log('[API Upload] Movendo arquivo:', nomeArquivo);
    let salvo = false;
    if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext.toLowerCase())) {
      try {
        await sharp(caminhoAntigo).rotate().resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true }).toFile(caminhoNovo);
        fs.unlinkSync(caminhoAntigo);
        salvo = true;
      } catch (e) {
        console.error('[API Upload] sharp falhou, salvando original:', e.message);
      }
    }
    if (salvo === false) fs.renameSync(caminhoAntigo, caminhoNovo);
    
    const url = `/uploads/tokens/${nomeArquivo}`;
    
    // Agora a resposta é enviada de forma limpa e síncrona para o Next.js
    return res.status(200).json({ url, nome: nomeArquivo });

  } catch (error) {
    console.error('[API Upload] Erro no handler:', error.message);
    return res.status(500).json({ error: 'Erro interno no upload' });
  }
}