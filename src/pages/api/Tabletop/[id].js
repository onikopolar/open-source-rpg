// src/pages/api/Tabletop/[id].js
import { prisma } from '../../../lib/prisma';
import fs from 'fs';
import path from 'path';

export default async function handler(req, res) {
  const { id } = req.query;

  if (req.method === 'GET') {
    try {
      const token = await prisma.tabletopToken.findUnique({
        where: { id }
      });

      if (!token) {
        return res.status(404).json({ error: 'Token não encontrado' });
      }

      return res.status(200).json(token);
    } catch (error) {
      console.error('[API Tabletop/[id]] GET - Erro:', error.message);
      return res.status(500).json({ error: 'Erro ao buscar token' });
    }
  }

  if (req.method === 'PUT') {
    try {
      const {
        x, y, escala, invertido, oculto, bloqueado, zIndex, rotacao, nome,
        folderId,
        expectedUpdatedAt,
      } = req.body;

      // folderId só se aplica a templates (parentId === null).
      // Instância não mora em pasta de biblioteca.
      if (folderId !== undefined) {
        const atual = await prisma.tabletopToken.findUnique({
          where: { id },
          select: { parentId: true },
        });
        if (!atual) return res.status(404).json({ error: 'Token não encontrado' });
        if (atual.parentId !== null) {
          return res.status(400).json({ error: 'folderId só se aplica a tokens da biblioteca' });
        }
        if (folderId !== null) {
          const folder = await prisma.tokenFolder.findUnique({ where: { id: folderId } });
          if (!folder) return res.status(404).json({ error: 'Pasta não encontrada' });
        }
      }

      const updateData = {
        ...(x !== undefined && { x }),
        ...(y !== undefined && { y }),
        ...(escala !== undefined && { escala }),
        ...(invertido !== undefined && { invertido }),
        ...(oculto !== undefined && { oculto }),
        ...(bloqueado !== undefined && { bloqueado }),
        ...(zIndex !== undefined && { zIndex }),
        ...(rotacao !== undefined && { rotacao }),
        ...(nome !== undefined && { nome }),
        ...(folderId !== undefined && { folderId }),
        updatedAt: new Date()
      };

      // Concorrência otimista: se o cliente informou a versão que conhece,
      // o UPDATE só executa se o banco ainda estiver nessa versão.
      // A checagem é atômica no banco (WHERE avaliado junto com o UPDATE).
      const whereClause = expectedUpdatedAt != null
        ? { id, updatedAt: new Date(expectedUpdatedAt) }
        : { id };

      let token;
      try {
        token = await prisma.tabletopToken.update({
          where: whereClause,
          data: updateData
        });
      } catch (err) {
        // P2025 = registro não encontrado OU updatedAt divergente.
        if (err.code === 'P2025') {
          const current = await prisma.tabletopToken.findUnique({ where: { id } });
          if (!current) {
            return res.status(404).json({ error: 'Token não encontrado' });
          }

          // Remove o base64 da resposta para não trafegar 400KB à toa.
          // O cliente já tem a imagem localmente; ele só precisa dos metadados
          // (x, y, zIndex, updatedAt) para sincronizar o estado.
          console.log('[409]', id.slice(-6), 'esperado=', new Date(expectedUpdatedAt).toISOString(), 'banco=', current.updatedAt.toISOString(), 'campos=', Object.keys(req.body).join(','));
          const { imageBase64, ...currentSafe } = current;

          return res.status(409).json({
            error: 'Token foi modificado por outro usuário',
            code: 'STALE_WRITE',
            current: currentSafe
          });
        }
        throw err;
      }

      // Se renomeou um token de biblioteca (parentId=null), propaga o nome
      // para todas as instâncias filhas no tabletop.
      if (nome !== undefined && token.parentId === null) {
        await prisma.tabletopToken.updateMany({
          where: { parentId: id },
          data: { nome, updatedAt: new Date() }
        });
      }

      return res.status(200).json(token);
    } catch (error) {
      console.error('[API Tabletop/[id]] PUT - Erro:', error.message);
      return res.status(500).json({ error: 'Erro ao atualizar token' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const token = await prisma.tabletopToken.findUnique({
        where: { id }
      });

      if (!token) {
        return res.status(404).json({ error: 'Token não encontrado' });
      }

      // 1. Deleta os filhos (instâncias) primeiro para liberar a Foreign Key
      await prisma.tabletopToken.deleteMany({
        where: { parentId: id }
      });

      // 2. Verifica se a imagem do token ainda é referenciada por OUTROS tokens
      if (token.imageUrl) {
        const outrosTokens = await prisma.tabletopToken.findMany({
          where: {
            imageUrl: token.imageUrl,
            id: { not: id } // Ignora o próprio token que está sendo deletado
          }
        });

        const aindaReferenciado = outrosTokens.length > 0;

        if (!aindaReferenciado) {
          const filePath = path.join(process.cwd(), 'public', token.imageUrl);
          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            console.log(`[API DELETE] Arquivo físico apagado: ${token.imageUrl}`);
          }
        } else {
          console.log(`[API DELETE] Arquivo ${token.imageUrl} mantido pois é usado por ${outrosTokens.length} token(s).`);
        }
      }

      // 3. Deleta o token principal
      await prisma.tabletopToken.delete({
        where: { id }
      });

      return res.status(200).json({ success: true, deletedParentId: token.parentId });
    } catch (error) {
      console.error('[API Tabletop/[id]] DELETE - Erro:', error.message);
      return res.status(500).json({ error: 'Erro ao deletar token' });
    }
  }

  return res.status(405).json({ error: 'Método não permitido' });
}
