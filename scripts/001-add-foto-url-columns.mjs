/**
 * Adiciona as colunas foto1_url..foto4_url em 'produtos'.
 *
 * Aditivo e idempotente: as colunas antigas (foto1..foto4, base64) permanecem
 * intactas, de modo que a aplicacao possa ler a URL e cair no base64 enquanto
 * a migracao nao terminou. Rollback = DROP COLUMN.
 *
 *   node scripts/001-add-foto-url-columns.mjs
 */
import mysql from 'mysql2/promise';
import 'dotenv/config';

// Credenciais so do ambiente, como em server/db.ts.
function required(name) {
  const v = process.env[name];
  if (!v || !v.trim()) {
    throw new Error(`Variavel de ambiente ${name} nao definida. Preencha o .env na raiz do projeto.`);
  }
  return v.trim();
}

const pool = mysql.createPool({
  host: required('MYSQL_HOST'),
  port: Number(process.env.MYSQL_PORT) || 3306,
  user: required('MYSQL_USER'),
  password: required('MYSQL_PASSWORD'),
  database: required('MYSQL_DATABASE'),
  connectionLimit: 2,
  connectTimeout: 20000,
});

const COLS = ['foto1_url', 'foto2_url', 'foto3_url', 'foto4_url'];

const [existing] = await pool.query(
  `SELECT COLUMN_NAME FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'produtos' AND COLUMN_NAME IN (?)`,
  [COLS]
);
const have = new Set(existing.map((r) => r.COLUMN_NAME));
const missing = COLS.filter((c) => !have.has(c));

if (!missing.length) {
  console.log('Colunas ja existem, nada a fazer.');
} else {
  const adds = missing.map((c) => `ADD COLUMN ${c} VARCHAR(512) NULL`).join(', ');
  // ALGORITHM=INSTANT: adicionar coluna nullable no fim da tabela nao reescreve
  // os dados nem bloqueia a tabela no MySQL 8.
  const sql = `ALTER TABLE produtos ${adds}, ALGORITHM=INSTANT`;
  console.log(sql);
  try {
    await pool.query(sql);
  } catch (err) {
    if (err.code === 'ER_ALTER_OPERATION_NOT_SUPPORTED_REASON') {
      console.warn('INSTANT indisponivel, refazendo com INPLACE...');
      await pool.query(`ALTER TABLE produtos ${adds}, ALGORITHM=INPLACE, LOCK=NONE`);
    } else {
      throw err;
    }
  }
  console.log(`Criadas: ${missing.join(', ')}`);
}

const [check] = await pool.query("SHOW COLUMNS FROM produtos LIKE 'foto%'");
console.table(check.map((c) => ({ campo: c.Field, tipo: c.Type, nulo: c.Null })));
await pool.end();
