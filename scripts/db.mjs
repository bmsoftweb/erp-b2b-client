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

export const pool = mysql.createPool({
  host: required('MYSQL_HOST'),
  port: Number(process.env.MYSQL_PORT) || 3306,
  user: required('MYSQL_USER'),
  password: required('MYSQL_PASSWORD'),
  database: required('MYSQL_DATABASE'),
  waitForConnections: true,
  connectionLimit: 5,
  connectTimeout: 20000,
});
