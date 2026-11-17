// src/prisma/migrate-folders.cjs
// Uso:
//   node src/prisma/migrate-folders.cjs --dry-run
//   node src/prisma/migrate-folders.cjs
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const CONFIG_KEY = 'token_library_folders';
const DRY_RUN = process.argv.includes('--dry-run');

async function main() {
  const config = await prisma.config.findUnique({ where: { name: CONFIG_KEY } });
  if (!config?.value) { console.log('Nada a migrar (Config ausente).'); return; }

  let pastas;
  try { pastas = JSON.parse(config.value); }
  catch (e) { throw new Error('Config.value corrompido: ' + e.message); }
  if (!Array.isArray(pastas)) throw new Error('Config.value nao e array');

  console.log('[migrate] ' + pastas.length + ' pastas no JSON' + (DRY_RUN ? ' (DRY-RUN)' : ''));

  const pastasJSON = new Map();
  for (const p of pastas) {
    if (!p?.id || !p?.nome) { console.warn('  [skip] pasta sem id/nome:', p); continue; }
    pastasJSON.set(p.id, p);
  }

  const parentDe = new Map();
  const orfasReparentadas = [];
  for (const [id, p] of pastasJSON) {
    const pai = p.pastaPai ?? null;
    if (pai && pastasJSON.has(pai)) parentDe.set(id, pai);
    else if (pai) { parentDe.set(id, null); orfasReparentadas.push({ id, paiOriginal: pai }); }
    else parentDe.set(id, null);
  }
  if (orfasReparentadas.length) {
    console.log('[migrate] ' + orfasReparentadas.length + ' orfas -> raiz:');
    orfasReparentadas.forEach(o => console.log('  ' + o.id + ' (pai original apagado: ' + o.paiOriginal + ')'));
  }

  const visitados = new Set(), ciclos = [];
  for (const id of pastasJSON.keys()) {
    if (visitados.has(id)) continue;
    const caminho = new Set();
    let cur = id;
    while (cur) {
      if (caminho.has(cur)) { ciclos.push([...caminho, cur]); break; }
      if (visitados.has(cur)) break;
      caminho.add(cur);
      cur = parentDe.get(cur);
    }
    caminho.forEach(x => visitados.add(x));
  }
  if (ciclos.length) throw new Error('Ciclos detectados: ' + JSON.stringify(ciclos));

  for (const [id, p] of pastasJSON) {
    if (DRY_RUN) { console.log('  [dry] CREATE ' + id + ' "' + p.nome + '" parent=null'); continue; }
    await prisma.tokenFolder.upsert({
      where: { id },
      update: { nome: p.nome, parentId: null },
      create: { id, nome: p.nome, parentId: null },
    });
  }

  for (const [id, parentId] of parentDe) {
    if (parentId === null) continue;
    if (DRY_RUN) { console.log('  [dry] SET parent ' + id + ' -> ' + parentId); continue; }
    await prisma.tokenFolder.update({ where: { id }, data: { parentId } });
  }

  const tokenToFolder = new Map();
  for (const [folderId, p] of pastasJSON) {
    for (const item of p.itens ?? []) {
      if (item?.tipo !== 'token' || !item?.id) continue;
      if (tokenToFolder.has(item.id)) {
        console.warn('  [warn] token ' + item.id + ' em >1 pasta; mantendo a primeira');
      } else {
        tokenToFolder.set(item.id, folderId);
      }
    }
  }

  const bancoTokens = await prisma.tabletopToken.findMany({
    where: { id: { in: [...tokenToFolder.keys()] } },
    select: { id: true, parentId: true, nome: true },
  });
  const bancoPorId = new Map(bancoTokens.map(t => [t.id, t]));

  let linkados = 0; const ausentes = [], instancias = [];
  for (const [tokenId, folderId] of tokenToFolder) {
    const t = bancoPorId.get(tokenId);
    if (!t) { ausentes.push(tokenId); continue; }
    if (t.parentId !== null) { instancias.push(tokenId); continue; }
    if (DRY_RUN) { console.log('  [dry] LINK token ' + tokenId + ' -> ' + folderId); linkados++; continue; }
    await prisma.tabletopToken.update({ where: { id: tokenId }, data: { folderId } });
    linkados++;
  }

  const templatesSemPasta = await prisma.tabletopToken.count({
    where: { parentId: null, folderId: null },
  });

  console.log('');
  console.log('=== RESUMO ===');
  console.log('Pastas criadas/atualizadas: ' + pastasJSON.size);
  console.log('Orfas reparentadas a raiz: ' + orfasReparentadas.length);
  console.log('Tokens linkados: ' + linkados);
  console.log('Tokens referenciados ausentes (ignorados): ' + ausentes.length + ' ' + JSON.stringify(ausentes));
  console.log('Tokens referenciados que sao instancia (ignorados): ' + instancias.length + ' ' + JSON.stringify(instancias));
  console.log('Templates na raiz (folderId=null): ' + templatesSemPasta);
  if (!DRY_RUN) {
    console.log('');
    console.log('Config NAO foi apagada. Valide a UI e depois execute:');
    console.log('  await prisma.config.delete({ where: { name: "' + CONFIG_KEY + '" } })');
  }
}

main()
  .catch(e => { console.error('[migrate] FALHOU:', e.message); process.exit(1); })
  .finally(() => prisma.$disconnect());
