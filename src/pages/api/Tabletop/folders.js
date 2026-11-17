// src/pages/api/Tabletop/folders.js
import { prisma } from '../../../lib/prisma';

export default async function handler(req, res) {
  if (req.method === 'GET') {
    try {
      const folders = await prisma.tokenFolder.findMany({
        orderBy: { createdAt: 'asc' },
      });
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      return res.status(200).json(folders);
    } catch (error) {
      console.error('[API folders] GET - Erro:', error.message);
      return res.status(500).json({ error: 'Erro ao buscar pastas' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { id, nome, parentId } = req.body ?? {};
      if (!nome || typeof nome !== 'string' || !nome.trim()) {
        return res.status(400).json({ error: 'Campo "nome" e obrigatorio' });
      }
      if (parentId != null) {
        const parent = await prisma.tokenFolder.findUnique({ where: { id: parentId } });
        if (!parent) return res.status(404).json({ error: 'Pasta pai nao encontrada' });
      }
      const folder = await prisma.tokenFolder.create({
        data: {
          ...(id ? { id } : {}),
          nome: nome.trim(),
          parentId: parentId ?? null,
        },
      });
      return res.status(201).json(folder);
    } catch (error) {
      if (error.code === 'P2002') {
        return res.status(409).json({ error: 'Pasta com esse ID ja existe' });
      }
      console.error('[API folders] POST - Erro:', error.message);
      return res.status(500).json({ error: 'Erro ao criar pasta' });
    }
  }

  return res.status(405).json({ error: 'Metodo nao permitido' });
}
