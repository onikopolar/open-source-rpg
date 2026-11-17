// src/pages/api/uploads/character-image.js
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { prisma } from '../../../../database';

// Garante que a pasta existe
const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'characters');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname) || '.png';
    cb(null, `${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }
});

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
    // Transforma o Multer em Promise para o Next.js esperar ele terminar
    await new Promise((resolve, reject) => {
      upload.single('image')(req, res, (err) => {
        if (err) reject(err);
        else resolve(true);
      });
    });

    const characterId = req.body.characterId;
    const type = req.body.type;

    if (!characterId || !type) {
      return res.status(400).json({ error: 'characterId e type são obrigatórios' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Nenhuma imagem enviada' });
    }

    const imageUrl = `/uploads/characters/${req.file.filename}`;

    const urlField = type === 'standard' ? 'standard_character_picture_url' : 'injured_character_picture_url';
    const imageField = type === 'standard' ? 'standard_character_image' : 'injured_character_image';
    const mimeField = type === 'standard' ? 'standard_image_mime' : 'injured_image_mime';

    await prisma.character.update({
      where: { id: parseInt(characterId) },
      data: {
        [urlField]: imageUrl,
        [imageField]: null,
        [mimeField]: null
      }
    });

    console.log(`[API Upload] Imagem ${type} salva em disco: ${imageUrl}`);
    return res.status(200).json({ success: true, url: imageUrl });

  } catch (error) {
    console.error('[API Upload] Erro ao salvar:', error);
    return res.status(500).json({ error: 'Erro interno do servidor' });
  }
}