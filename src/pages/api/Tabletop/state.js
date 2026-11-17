// src/pages/api/Tabletop/state.js
//
// Snapshot completo do estado da mesa para resync.
// Fonte canônica para socket-server (R2) e fallback HTTP (R5).
//
// Hoje: single-tabletop (sem filtro por tabletopId). Se virar multi-mesa,
// adicionar `?tabletopId=` e filtrar ambos os models.
//
// Retorno:
//   tokens:     instâncias ativas (parentId != null), ordenadas por zIndex
//   nevoa:      todas as camadas de névoa
//   serverTime: ISO do momento da leitura — cliente usa para descartar
//               snapshot mais velho que o último estado aplicado

import { prisma } from '../../../lib/prisma';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  // Snapshot nunca deve ser cacheado por CDN/proxy — cada leitura é o estado vivo.
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  try {
    // $transaction garante consistência entre as duas leituras.
    // Sem isso, um token poderia ser lido enquanto uma nevoa é criada
    // e o snapshot refletiria dois instantes diferentes.
    const [tokens, nevoa] = await prisma.$transaction([
      prisma.tabletopToken.findMany({
        where: { parentId: { not: null } },
        orderBy: { zIndex: 'asc' },
      }),
      prisma.tabletopNevoa.findMany({
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    return res.status(200).json({
      tokens,
      nevoa,
      serverTime: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[API Tabletop/state] GET - Erro:', error.message);
    return res.status(500).json({ error: 'Erro ao carregar estado da mesa' });
  }
}