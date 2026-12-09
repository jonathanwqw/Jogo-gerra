'use strict';
// Produção: o iniciador lê o manifesto entregue; não importa ferramentas de testes.
const fs = require('node:fs'), path = require('node:path');
function lerCatalogo(root) {
  let rows;
  try { rows = JSON.parse(fs.readFileSync(path.join(root, 'resource-manifest.json'), 'utf8')); }
  catch (error) { throw new Error('Não foi possível ler resource-manifest.json: ' + error.message); }
  if (!Array.isArray(rows)) throw new Error('Manifesto inválido: esperada uma lista de arquivos.');
  const paths = new Set(), ids = new Set();
  for (const row of rows) {
    if (!row || typeof row.path !== 'string' || !row.path || row.path.includes('\\') ||
        row.path.split('/').some(p => !p || p === '.' || p === '..') || path.isAbsolute(row.path) ||
        !/^[a-f0-9]{16}$/.test(row.version || '') || typeof row.id !== 'string' || ids.has(row.id) || paths.has(row.path))
      throw new Error('Registro inválido ou repetido no manifesto: ' + String(row?.path));
    const file = path.resolve(root, row.path);
    if (!file.startsWith(path.resolve(root) + path.sep) || !fs.statSync(file, {throwIfNoEntry:false})?.isFile())
      throw new Error('Arquivo do jogo ausente: ' + row.path + '. Extraia o pacote inteiro.');
    paths.add(row.path); ids.add(row.id);
  }
  for (const row of rows) for (const id of row.dependencies || [])
    if (!ids.has(id)) throw new Error('Dependência ausente: ' + id);
  return rows;
}
module.exports = {lerCatalogo};
