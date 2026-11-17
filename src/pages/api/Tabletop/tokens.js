// src/pages/api/Tabletop/tokens.js
import { prisma } from '../../../lib/prisma';

export default async function handler(req, res) {
  if (req.method === 'GET') {
    try {
      const tokens = await prisma.tabletopToken.findMany({
        where: {
          parentId: null
        },
        orderBy: { zIndex: 'asc' }
      });

      return res.status(200).json(tokens);
    } catch (error) {
      console.error('[API Tabletop/tokens] GET - Erro:', error.message);
      return res.status(500).json({ error: 'Erro ao buscar tokens' });
    }
  }

  if (req.method === 'POST') {
    try {
      let {
        tokenId, nome, x, y, escala, larguraOriginal, alturaOriginal,
        invertido, oculto, bloqueado, rotacao, imageUrl, imageBase64, mimeType,
        parentId, folderId
      } = req.body;

      // FAXINA DE BANCO DE DADOS:
      // Ignoramos o imageBase64 recebido para não inflar o banco.
      // A imagem já está salva no disco e sua URL está em imageUrl.
      imageBase64 = null;

      // Token direto (arrastado/colado, nao veio da biblioteca):
      // parentId='__direct__' -> self-reference para satisfazer a FK
      const ehTokenDireto = parentId === '__direct__';
      // Token de biblioteca: parentId ausente/null -> vai pra biblioteca
      let ehTokenBiblioteca = false;
      if (parentId === undefined || parentId === null) {
        ehTokenBiblioteca = true;
      }

      // Valida folderId cedo (só faz sentido em template)
      if (folderId != null) {
        const folder = await prisma.tokenFolder.findUnique({ where: { id: folderId } });
        if (!folder) return res.status(404).json({ error: 'Pasta nao encontrada' });
      }

      // --- ANTI-DUPLICATA: token de biblioteca ---
      if (ehTokenBiblioteca && tokenId) {
        const existente = await prisma.tabletopToken.findFirst({
          where: { tokenId, parentId: null }
        });

        if (existente) {
          // Prepara os dados para update, usando os valores existentes como fallback
          const dadosUpdate = {
            nome: nome,
            imageUrl: imageUrl,
            imageBase64: imageBase64,
            mimeType: mimeType,
            larguraOriginal: larguraOriginal,
            alturaOriginal: alturaOriginal,
            updatedAt: new Date()
          };
          // Se os campos não vieram preenchidos, mantém o que já existia
          if (!dadosUpdate.nome) {
            dadosUpdate.nome = existente.nome;
          }
          if (!dadosUpdate.imageUrl) {
            dadosUpdate.imageUrl = existente.imageUrl;
          }
          if (!dadosUpdate.imageBase64) {
            dadosUpdate.imageBase64 = existente.imageBase64;
          }
          if (!dadosUpdate.mimeType) {
            dadosUpdate.mimeType = existente.mimeType;
          }
          if (!dadosUpdate.larguraOriginal) {
            dadosUpdate.larguraOriginal = existente.larguraOriginal;
          }
          if (!dadosUpdate.alturaOriginal) {
            dadosUpdate.alturaOriginal = existente.alturaOriginal;
          }
          // folderId: se veio, atualiza; se não veio, preserva
          if (folderId !== undefined) {
            dadosUpdate.folderId = folderId;
          }

          const updated = await prisma.tabletopToken.update({
            where: { id: existente.id },
            data: dadosUpdate
          });
          console.log(`[API] Token biblioteca atualizado (anti-duplicata): ${tokenId} -> ${existente.id}`);
          return res.status(200).json(updated);
        }
      }
      // --- FIM ANTI-DUPLICATA ---

      // Determina parentIdFinal
      let parentIdFinal = null;
      if (ehTokenDireto) {
        parentIdFinal = null;
      } else {
        if (parentId !== undefined && parentId !== null) {
          parentIdFinal = parentId;
        } else {
          parentIdFinal = null;
        }
      }

      // Calcula o próximo zIndex
      const maxZIndexToken = await prisma.tabletopToken.findFirst({
        orderBy: { zIndex: 'desc' }
      });
      let novoZIndex = 1;
      if (maxZIndexToken) {
        if (maxZIndexToken.zIndex !== undefined && maxZIndexToken.zIndex !== null) {
          novoZIndex = maxZIndexToken.zIndex + 1;
        }
      }

      // Token direto (colado/arrastado do SO): cria DUAS entradas
      if (ehTokenDireto) {
        // 1. Entrada na biblioteca (parentId=null)
        const tokenBiblio = await prisma.tabletopToken.create({
          data: {
            tokenId: `${tokenId}-biblio`,
            nome: nome ? nome : null,
            x: 0,
            y: 0,
            escala: 1,
            larguraOriginal: larguraOriginal ? larguraOriginal : 50,
            alturaOriginal: alturaOriginal ? alturaOriginal : 50,
            invertido: false,
            oculto: false,
            bloqueado: false,
            zIndex: 0,
            imageUrl: imageUrl ? imageUrl : null,
            imageBase64: imageBase64 ? imageBase64 : null,
            mimeType: mimeType ? mimeType : null,
            parentId: null,
            ...(folderId != null && { folderId }),
          }
        });
        console.log(`[API POST]  Biblioteca criada: id=${tokenBiblio.id} tokenId=${tokenBiblio.tokenId} nome="${tokenBiblio.nome}" parentId=${tokenBiblio.parentId}`);

        // 2. Instância no tabletop (parentId=biblio.id)
        // Constrói o objeto data sem spread condicional
        const dadosInstancia = {
          tokenId: tokenId,
          nome: nome ? nome : null,
          x: x,
          y: y,
          escala: escala ? escala : 1,
          larguraOriginal: larguraOriginal ? larguraOriginal : 50,
          alturaOriginal: alturaOriginal ? alturaOriginal : 50,
          invertido: invertido ? invertido : false,
          oculto: oculto ? oculto : false,
          bloqueado: bloqueado ? bloqueado : false,
          zIndex: novoZIndex,
          imageUrl: imageUrl ? imageUrl : null,
          imageBase64: imageBase64 ? imageBase64 : null,
          mimeType: mimeType ? mimeType : null,
          parentId: tokenBiblio.id,
          // folderId NÃO se aplica a instância
        };
        if (rotacao !== undefined) {
          dadosInstancia.rotacao = Number(rotacao);
        }

        const tokenInstancia = await prisma.tabletopToken.create({
          data: dadosInstancia
        });
        console.log(`[API POST]  Instância criada: id=${tokenInstancia.id} tokenId=${tokenInstancia.tokenId} nome="${tokenInstancia.nome}" parentId=${tokenInstancia.parentId}`);

        return res.status(201).json(tokenInstancia);
      }

      // Token de biblioteca (arrastado da sidebar) ou normal
      const dadosToken = {
        tokenId: tokenId,
        nome: nome ? nome : null,
        x: x,
        y: y,
        escala: escala ? escala : 1,
        larguraOriginal: larguraOriginal ? larguraOriginal : 50,
        alturaOriginal: alturaOriginal ? alturaOriginal : 50,
        invertido: invertido ? invertido : false,
        oculto: oculto ? oculto : false,
        bloqueado: bloqueado ? bloqueado : false,
        zIndex: novoZIndex,
        imageUrl: imageUrl ? imageUrl : null,
        imageBase64: imageBase64 ? imageBase64 : null,
        mimeType: mimeType ? mimeType : null,
        parentId: parentIdFinal,
        // folderId só se aplica a template (parentId === null)
        ...(parentIdFinal === null && folderId != null && { folderId }),
      };
      if (rotacao !== undefined) {
        dadosToken.rotacao = Number(rotacao);
      }

      const token = await prisma.tabletopToken.create({
        data: dadosToken
      });

      return res.status(201).json(token);
    } catch (error) {
      console.error('[API Tabletop/tokens] POST - Erro:', error.message);
      return res.status(500).json({ error: 'Erro ao criar token' });
    }
  }

  return res.status(405).json({ error: 'Método não permitido' });
}
