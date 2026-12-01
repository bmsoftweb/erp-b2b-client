import mysql from 'mysql2/promise';
import 'dotenv/config';

/**
 * Credenciais vem exclusivamente do ambiente (.env local, variaveis do host em
 * producao). Sem valor padrao: um segredo embutido no codigo vaza junto com o
 * repositorio e continua no historico do git mesmo depois de removido.
 */
const VARS_OBRIGATORIAS = ['MYSQL_HOST', 'MYSQL_USER', 'MYSQL_PASSWORD', 'MYSQL_DATABASE', 'SESSION_SECRET'] as const;

/** Nomes das variaveis ausentes. Vazio quando o ambiente esta completo. */
export const variaveisAusentes: string[] = VARS_OBRIGATORIAS.filter(
  (n) => !process.env[n] || !String(process.env[n]).trim()
);

/**
 * Nao lanca no import. Um throw aqui derruba o modulo inteiro antes de qualquer
 * rota existir, o que numa funcao serverless vira FUNCTION_INVOCATION_FAILED
 * sem diagnostico. Falhando na primeira query, o erro chega como JSON na rota.
 */
function required(name: string): string {
  return (process.env[name] || '').trim();
}

const dbConfig: mysql.PoolOptions = {
  host: required('MYSQL_HOST'),
  port: Number(process.env.MYSQL_PORT) || 3306,
  user: required('MYSQL_USER'),
  password: required('MYSQL_PASSWORD'),
  database: required('MYSQL_DATABASE'),
  waitForConnections: true,
  // Na Vercel cada instancia de funcao tem seu proprio pool e varias podem
  // existir em paralelo; 10 conexoes por instancia estoura o limite do MySQL
  // sob carga. Local, onde ha um processo so, o pool maior vale a pena.
  connectionLimit: process.env.VERCEL ? 2 : 10,
  connectTimeout: 20000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
};

export const pool = mysql.createPool(dbConfig);

// O ERP opera no horário de Brasília: NOW() e CURDATE() precisam vir em UTC-3
(pool as any).pool.on('connection', (c: any) => c.query("SET time_zone = '-03:00'"));

export async function checkDbHealth() {
  const startTime = Date.now();
  try {
    const conn = await pool.getConnection();
    const [verResult] = await conn.query<any[]>('SELECT VERSION() as version, DATABASE() as db');
    const latency = Date.now() - startTime;
    
    // Contagem de registros nas principais tabelas
    const tables = [
      'b2b_usuarios',
      'b2b_usuarios_clientes',
      'b2b_produtos',
      'b2b_descontos_volume',
      'b2b_pedidos',
      'b2b_pedido_itens',
      'b2b_pedido_historico',
      'b2b_carrinho_itens',
    ];

    const counts: Record<string, number> = {};
    for (const t of tables) {
      try {
        const [res] = await conn.query<any[]>(`SELECT COUNT(*) as cnt FROM ${t}`);
        counts[t] = res[0]?.cnt ?? 0;
      } catch {
        counts[t] = 0;
      }
    }

    conn.release();

    return {
      connected: true,
      latencyMs: latency,
      version: verResult[0]?.version || 'MySQL 8.0',
      database: verResult[0]?.db || dbConfig.database,
      tableCounts: counts,
    };
  } catch (err: any) {
    return {
      connected: false,
      latencyMs: Date.now() - startTime,
      error: err.message || 'Falha de conexão com MySQL',
      code: err.code || 'UNKNOWN',
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
      database: dbConfig.database,
      tableCounts: {},
    };
  }
}
