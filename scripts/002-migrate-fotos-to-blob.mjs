/**
 * Migra as fotos de produtos de base64 (produtos.foto1..foto4, MEDIUMTEXT)
 * para o Vercel Blob, gravando a URL publica em produtos.foto1_url..foto4_url.
 *
 * Roda na SUA MAQUINA, nunca como funcao serverless: sao ~1.966 produtos e
 * ~139 MB de base64, muito alem do tempo/limite de uma invocacao na Vercel.
 *
 * Propriedades:
 *  - Idempotente e retomavel: so processa slots com foto e sem URL. Pode ser
 *    interrompido (Ctrl+C) e reexecutado.
 *  - Enderecado por conteudo: o nome do arquivo e o SHA-256 do binario, entao
 *    a mesma foto repetida entre produtos e enviada uma unica vez.
 *  - Nao destrutivo: nao apaga o base64. A limpeza e um passo separado,
 *    depois de validar o catalogo com backup feito.
 *
 * Uso:
 *   node scripts/002-migrate-fotos-to-blob.mjs --dry-run      # so relata
 *   node scripts/002-migrate-fotos-to-blob.mjs --limit=20     # amostra
 *   node scripts/002-migrate-fotos-to-blob.mjs                # tudo
 *
 * Requer BLOB_READ_WRITE_TOKEN no ambiente (ou no .env).
 */
import crypto from 'crypto';
import { put } from '@vercel/blob';
import { pool } from './db.mjs';

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const LIMIT = Number(args.find((a) => a.startsWith('--limit='))?.split('=')[1]) || 0;
const BATCH = 25;
const SLOTS = [1, 2, 3, 4];

const token = process.env.BLOB_READ_WRITE_TOKEN;
if (!token && !DRY_RUN) {
  console.error('Falta BLOB_READ_WRITE_TOKEN. Pegue em Vercel > Storage > seu Blob store > .env.local,');
  console.error('coloque no .env do projeto e rode de novo. Para apenas inspecionar, use --dry-run.');
  process.exit(1);
}

/** Detecta o tipo pelos magic bytes do binario ja decodificado. */
function sniffImage(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ['image/jpeg', 'jpg'];
  if (buf.length > 8 && buf.toString('hex', 0, 8) === '89504e470d0a1a0a') return ['image/png', 'png'];
  if (buf.length > 6 && buf.toString('ascii', 0, 6).startsWith('GIF8')) return ['image/gif', 'gif'];
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return ['image/webp', 'webp'];
  if (buf.toString('ascii', 0, 200).trimStart().startsWith('<svg') || buf.toString('ascii', 0, 200).includes('<?xml')) return ['image/svg+xml', 'svg'];
  return [null, null];
}

/** Converte o valor cru da coluna em Buffer, ou devolve a URL se ja for uma. */
function decodeSlot(raw) {
  if (!raw) return { skip: 'vazio' };
  const t = String(raw).trim();
  if (!t || t === 'null' || t === 'undefined') return { skip: 'vazio' };
  if (t.startsWith('http://') || t.startsWith('https://')) return { alreadyUrl: t };

  const b64 = t.startsWith('data:') ? t.slice(t.indexOf(',') + 1) : t;
  let buf;
  try {
    buf = Buffer.from(b64, 'base64');
  } catch {
    return { skip: 'base64 invalido' };
  }
  if (buf.length < 100) return { skip: 'pequeno demais' };
  return { buf };
}

const seen = new Map(); // sha256 -> url, evita reenviar a mesma imagem
const stats = { lidos: 0, enviados: 0, dedup: 0, jaUrl: 0, invalidos: 0, bytes: 0, erros: 0 };

async function uploadOnce(buf) {
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  if (seen.has(sha)) { stats.dedup++; return seen.get(sha); }

  const [contentType, ext] = sniffImage(buf);
  if (!contentType) { stats.invalidos++; return null; }

  const pathname = `produtos/${sha}.${ext}`;
  if (DRY_RUN) { seen.set(sha, `(dry-run) ${pathname}`); return seen.get(sha); }

  const { url } = await put(pathname, buf, {
    access: 'public',
    contentType,
    addRandomSuffix: false, // nome = hash do conteudo, entao reenvio e inofensivo
    allowOverwrite: true,
    cacheControlMaxAge: 31536000, // 1 ano: o nome muda quando a imagem muda
    token,
  });
  seen.set(sha, url);
  stats.enviados++;
  stats.bytes += buf.length;
  return url;
}

const cond = SLOTS.map((n) => `(foto${n} IS NOT NULL AND foto${n} <> '' AND foto${n}_url IS NULL)`).join(' OR ');

const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM produtos WHERE ${cond}`);
console.log(`Produtos com foto pendente de migracao: ${total}`);
if (DRY_RUN) console.log('--- DRY RUN: nada sera enviado nem gravado ---');

let processados = 0;
while (true) {
  if (LIMIT && processados >= LIMIT) break;
  const take = LIMIT ? Math.min(BATCH, LIMIT - processados) : BATCH;

  const [rows] = await pool.query(
    `SELECT id, empresa_id, foto1, foto2, foto3, foto4,
            foto1_url, foto2_url, foto3_url, foto4_url
     FROM produtos WHERE ${cond} ORDER BY id ASC LIMIT ?`,
    [take]
  );
  if (!rows.length) break;

  for (const row of rows) {
    const sets = [];
    const vals = [];
    for (const n of SLOTS) {
      if (row[`foto${n}_url`]) continue;
      const r = decodeSlot(row[`foto${n}`]);
      stats.lidos++;
      if (r.skip) { if (r.skip !== 'vazio') stats.invalidos++; continue; }
      if (r.alreadyUrl) { stats.jaUrl++; sets.push(`foto${n}_url = ?`); vals.push(r.alreadyUrl); continue; }
      try {
        const url = await uploadOnce(r.buf);
        if (url) { sets.push(`foto${n}_url = ?`); vals.push(url); }
      } catch (err) {
        stats.erros++;
        console.error(`  produto ${row.id} foto${n}: ${err.message}`);
      }
    }
    if (sets.length && !DRY_RUN) {
      await pool.query(`UPDATE produtos SET ${sets.join(', ')} WHERE id = ?`, [...vals, row.id]);
    }
    processados++;
    if (processados % 25 === 0) {
      console.log(`  ${processados}/${LIMIT || total} produtos | ${stats.enviados} enviadas | ${stats.dedup} dedup | ${(stats.bytes / 1048576).toFixed(1)} MB`);
    }
  }

  // Em dry-run o WHERE nunca deixa de casar, entao para na primeira leva.
  if (DRY_RUN) break;
}

console.log('\n=== resumo ===');
console.table([{ ...stats, MB: (stats.bytes / 1048576).toFixed(1) }]);
await pool.end();
