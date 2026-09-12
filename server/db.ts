import mysql from 'mysql2/promise';
import 'dotenv/config';

/**
 * Credenciais vem exclusivamente do ambiente (.env local, variaveis do host em
 * producao). Sem valor padrao: um segredo embutido no codigo vaza junto com o
 * repositorio e continua no historico do git mesmo depois de removido.
 */
function required(name: string): string {
  const v = process.env[name];
  if (!v || !v.trim()) {
    throw new Error(
      `Variavel de ambiente ${name} nao definida. Copie .env.example para .env e preencha as credenciais do MySQL.`
    );
  }
  return v.trim();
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

export async function checkDbHealth() {
  const startTime = Date.now();
  try {
    const conn = await pool.getConnection();
    const [verResult] = await conn.query<any[]>('SELECT VERSION() as version, DATABASE() as db');
    const latency = Date.now() - startTime;
    
    // Contagem de registros nas principais tabelas
    const tables = [
      'empresas',
      'usuarios',
      'tabelas_preco',
      'produtos',
      'regras_desconto_volume',
      'grupos_economicos',
      'clientes',
      'usuarios_clientes_acesso',
      'pedidos',
      'titulos_financeiros',
      'pedido_itens',
      'pedido_historico_status',
      'carrinho_itens',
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
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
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
