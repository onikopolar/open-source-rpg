// src/pages/api/Tabletop/folders/[id].js
import { prisma } from '../../../../lib/prisma';

export default async function handler(req, res) {
  const { id } = req.query;

  if (req.method === 'GET') {
    try {
      const folder = await prisma.tokenFolder.findUnique({
        where: { id },
        include: {
          children: { orderBy: { nome: 'asc' } },
          tokens: { where: { parentId: null }, orderBy: { nome: 'asc' } },
        },
      });
      if (!folder) return res.status(404).json({ error: 'Pasta nao encontrada' });
      return res.status(200).json(folder);
    } catch (error) {
      console.error('[API folders/[id]] GET - Erro:', error.message);
      return res.status(500).json({ error: 'Erro ao buscar pasta' });
    }
  }

  if (req.method === 'PUT') {
    try {
      const body = req.body ?? {};

      if (body.nome !== undefined && (typeof body.nome !== 'string' || !body.nome.trim())) {
        return res.status(400).json({ error: 'Nome invalido' });
      }
      if (body.parentId !== undefined && body.parentId === id) {
        return res.status(400).json({ error: 'Pasta nao pode ser pai de si mesma' });
      }

      const result = await prisma.$transaction(async (tx) => {
        const folder = await tx.tokenFolder.findUnique({ where: { id } });
        if (!folder) return { status: 404, body: { error: 'Pasta nao encontrada' } };

        const data = {};
        if (body.nome !== undefined) data.nome = body.nome.trim();
        if (body.parentId !== undefined) {
          if (body.parentId != null) {
            let cursor = body.parentId;
            const visitados = new Set();
            while (cursor) {
              if (cursor === id) return { status: 400, body: { error: 'Ciclo detectado' } };
              if (visitados.has(cursor)) break;
              visitados.add(cursor);
              const p = await tx.tokenFolder.findUnique({
                where: { id: cursor },
                select: { parentId: true },
              });
              if (!p) return { status: 404, body: { error: 'Pasta pai nao encontrada' } };
              cursor = p.parentId;
            }
          }
          data.parentId = body.parentId;
        }
        if (Object.keys(data).length === 0) {
          return { status: 400, body: { error: 'Nenhum campo para atualizar' } };
        }
        const updated = await tx.tokenFolder.update({ where: { id }, data });
        return { status: 200, body: updated };
      });

      return res.status(result.status).json(result.body);
    } catch (error) {
      console.error('[API folders/[id]] PUT - Erro:', error.message);
      return res.status(500).json({ error: 'Erro ao atualizar pasta' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const result = await prisma.$transaction(async (tx) => {
        const folder = await tx.tokenFolder.findUnique({ where: { id } });
        if (!folder) return null;

        const novoParentId = folder.parentId ?? null;

        await tx.tokenFolder.updateMany({
          where: { parentId: id },
          data: { parentId: novoParentId },
        });
        await tx.tabletopToken.updateMany({
          where: { folderId: id },
          data: { folderId: novoParentId },
        });
        await tx.tokenFolder.delete({ where: { id } });

        return { reparentedTo: novoParentId };
      });

      if (!result) return res.status(404).json({ error: 'Pasta nao encontrada' });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[API folders/[id]] DELETE - Erro:', error.message);
      return res.status(500).json({ error: 'Erro ao deletar pasta' });
    }
  }

  return res.status(405).json({ error: 'Metodo nao permitido' });
}
