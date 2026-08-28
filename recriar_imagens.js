const fs = require('fs');
const data = JSON.parse(fs.readFileSync('tokens.json', 'utf8'));
const lista = Array.isArray(data) ? data : (data.tokens || data.instancias || data);
const alvos = ['1784171735612', '1787882124068'];
const alvoTokens = lista.filter(t => t.imageUrl && alvos.some(id => t.imageUrl.includes(id)));
for (const t of alvoTokens) {
  const match = t.imageUrl.match(/\/([^/]+)$/);
  if (!match) continue;
  const nome = match[1];
  const b64 = t.imageBase64.split(',')[1];
  if (!b64) {
    console.log('Sem base64 para', nome);
    continue;
  }
  const buffer = Buffer.from(b64, 'base64');
  const caminho = 'public/uploads/tokens/' + nome;
  fs.writeFileSync(caminho, buffer);
  console.log('Criado:', caminho);
}
