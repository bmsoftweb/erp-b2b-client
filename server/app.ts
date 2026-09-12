import express, { Request, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { pool, checkDbHealth, variaveisAusentes } from './db.js';
import { seedDatabaseIfEmpty } from './seeder.js';

function verifyPasswordMatch(inputPassword: string, storedHash: string): boolean {
  if (!storedHash || storedHash.trim() === '') return false;

  // 1. Bcrypt hash check ($2a$, $2b$, $2y$)
  if (storedHash.startsWith('$2a$') || storedHash.startsWith('$2b$') || storedHash.startsWith('$2y$')) {
    try {
      if (bcrypt.compareSync(inputPassword, storedHash)) return true;
    } catch {
      // ignora e segue para outros métodos
    }
  }

  // 2. Match exato em texto plano (senhas de desenvolvimento / migração)
  if (inputPassword === storedHash) return true;

  // 3. Hash MD5
  const md5 = crypto.createHash('md5').update(inputPassword).digest('hex');
  if (md5.toLowerCase() === storedHash.toLowerCase()) return true;

  // 4. Hash SHA-256
  const sha256 = crypto.createHash('sha256').update(inputPassword).digest('hex');
  if (sha256.toLowerCase() === storedHash.toLowerCase()) return true;

  // 5. Hash SHA-1
  const sha1 = crypto.createHash('sha1').update(inputPassword).digest('hex');
  if (sha1.toLowerCase() === storedHash.toLowerCase()) return true;

  return false;
}

async function initCarrinhoTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS carrinho_itens (
        id INT AUTO_INCREMENT PRIMARY KEY,
        usuario_id INT NOT NULL,
        cliente_id INT NOT NULL,
        empresa_id INT NOT NULL,
        produto_id INT NOT NULL,
        quantidade INT NOT NULL DEFAULT 1,
        preco_unitario_tabela DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
        desconto_volume_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
        preco_unitario_liquido DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
        subtotal DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_user_client_prod (usuario_id, cliente_id, produto_id),
        KEY idx_usuario_cliente (usuario_id, cliente_id),
        KEY idx_empresa (empresa_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
  } catch (err: any) {
    console.warn('Aviso: Tabela carrinho_itens não pôde ser auto-inicializada:', err.message);
  }
}

/**
 * Agrupa linhas por chave. Usado para resolver N+1: em vez de uma query por
 * registro, faz-se uma query com IN (...) e agrupa o resultado em memoria.
 * Com o banco remoto (~700ms de ida e volta) e o pool reduzido das funcoes
 * serverless, o padrao N+1 leva minutos e estoura o limite de execucao.
 */
function agruparPor<T>(linhas: T[], chave: (linha: T) => string): Map<string, T[]> {
  const mapa = new Map<string, T[]>();
  for (const linha of linhas) {
    const k = chave(linha);
    const atual = mapa.get(k);
    if (atual) atual.push(linha);
    else mapa.set(k, [linha]);
  }
  return mapa;
}

let carrinhoInicializado = false;

/**
 * Monta o app Express com todas as rotas /api. Sem listen e sem middleware de
 * arquivos estaticos: quem chama decide como servir.
 *
 *   local     -> server.ts adiciona o Vite e da listen numa porta
 *   producao  -> api/index.ts exporta este app como funcao serverless
 *
 * Assim dev e producao compartilham exatamente o mesmo codigo de rotas.
 */
export function createApp() {
  // Uma vez por instancia (a serverless reaproveita o modulo entre invocacoes)
  if (!carrinhoInicializado) {
    carrinhoInicializado = true;
    initCarrinhoTable().catch((err) => {
      console.warn('Aviso: Tabela carrinho_itens em background:', err.message);
    });
  }

  const app = express();
  app.use(express.json());

  // Diagnostico de ambiente. Reporta apenas SE a variavel existe, nunca o valor.
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: variaveisAusentes.length === 0,
      runtime: process.env.VERCEL ? 'vercel' : 'local',
      vercelEnv: process.env.VERCEL_ENV || null,
      node: process.version,
      variaveisAusentes,
    });
  });

  // Sem credenciais nao ha o que fazer: responde JSON claro em vez de estourar.
  app.use('/api', (_req: Request, res: Response, next) => {
    if (variaveisAusentes.length) {
      return res.status(503).json({
        error: 'Banco de dados nao configurado neste ambiente.',
        variaveisAusentes,
      });
    }
    next();
  });

  // ==========================================
  // API ROUTES
  // ==========================================

  // 0. Autenticação B2B (CNPJ, Usuário/E-mail e Senha)
  // Fluxo de Negócio:
  // 1. Busca o usuário na tabela 'usuarios' pelo e-mail ou nome
  // 2. Obtém empresa_id (indústria / fornecedor) e grupo_economico_id vinculados ao usuário
  // 3. Valida a senha (ou grava em bcrypt caso esteja em branco no banco)
  // 4. Valida se o CNPJ digitado pertence a um cliente ativo desta indústria/fornecedor
  // 5. O fornecedor fica travado e retorna todas as unidades compradoras do grupo econômico para permitir alternância
  app.post('/api/login', async (req: Request, res: Response) => {
    try {
      const { cnpj, usuario, email, senha } = req.body || {};
      const userLogin = (email || usuario || '').trim().toLowerCase();
      const passwordInput = typeof senha === 'string' ? senha : '';

      if (!cnpj || !userLogin) {
        return res.status(400).json({
          success: false,
          error: 'CNPJ e Usuário (e-mail) são campos obrigatórios.',
        });
      }

      const cleanCnpj = cnpj.replace(/\D/g, '');
      if (cleanCnpj.length < 11) {
        return res.status(400).json({ success: false, error: 'CNPJ inválido.' });
      }
      // Aceita CPF (11) ou CNPJ (14). Tamanhos intermediários indicam digitação incompleta.
      if (cleanCnpj.length !== 11 && cleanCnpj.length !== 14) {
        return res.status(400).json({
          success: false,
          error: `Documento incompleto: foram informados ${cleanCnpj.length} dígitos. Digite os 14 dígitos do CNPJ (ou 11, no caso de CPF).`,
        });
      }

      // 1. Localizar usuário na tabela 'usuarios'
      const [userRows] = await pool.query<any[]>(`
        SELECT 
          u.id, u.empresa_id, u.grupo_economico_id, u.nome, u.email, u.senha_hash, u.cargo, u.ativo
        FROM usuarios u
        WHERE (LOWER(TRIM(u.email)) = ? OR LOWER(TRIM(u.nome)) = ?) AND u.ativo = 1
        LIMIT 1
      `, [userLogin, userLogin]);

      if (!userRows.length) {
        return res.status(401).json({
          success: false,
          error: `Usuário "${userLogin}" não localizado ou inativo.`,
        });
      }

      const foundUser = userRows[0];
      const fornecedorId = foundUser.empresa_id;

      // 2. Resolver grupo_economico_id caso esteja zerado ou nulo
      let userGrupoId = foundUser.grupo_economico_id;
      if (!userGrupoId || Number(userGrupoId) === 0) {
        const [cliGrupoRows] = await pool.query<any[]>(`
          SELECT c.grupo_economico_id
          FROM clientes c
          WHERE c.empresa_id = ? AND REPLACE(REPLACE(REPLACE(REPLACE(c.cnpj, '.', ''), '/', ''), '-', ''), ' ', '') = ?
          LIMIT 1
        `, [fornecedorId, cleanCnpj]);

        if (cliGrupoRows.length && cliGrupoRows[0].grupo_economico_id) {
          userGrupoId = cliGrupoRows[0].grupo_economico_id;
          await pool.query('UPDATE usuarios SET grupo_economico_id = ? WHERE id = ?', [userGrupoId, foundUser.id]).catch(() => {});
        } else {
          const [ucaRows] = await pool.query<any[]>(`
            SELECT c.grupo_economico_id
            FROM usuarios_clientes_acesso uca
            JOIN clientes c ON uca.cliente_id = c.id
            WHERE uca.usuario_id = ? AND c.empresa_id = ?
            LIMIT 1
          `, [foundUser.id, fornecedorId]);
          if (ucaRows.length && ucaRows[0].grupo_economico_id) {
            userGrupoId = ucaRows[0].grupo_economico_id;
            await pool.query('UPDATE usuarios SET grupo_economico_id = ? WHERE id = ?', [userGrupoId, foundUser.id]).catch(() => {});
          }
        }
      }

      // 3. Validação de Senha
      const isSenhaEmBranco = !foundUser.senha_hash || String(foundUser.senha_hash).trim() === '' || String(foundUser.senha_hash).toUpperCase() === 'NULL';
      let cadastrouSenhaNova = false;

      if (isSenhaEmBranco) {
        const salt = bcrypt.genSaltSync(10);
        const novoHashBcrypt = bcrypt.hashSync(passwordInput, salt);

        await pool.query(`
          UPDATE usuarios 
          SET senha_hash = ? 
          WHERE id = ?
        `, [novoHashBcrypt, foundUser.id]);

        cadastrouSenhaNova = true;
      } else {
        const senhaValida = verifyPasswordMatch(passwordInput, foundUser.senha_hash);
        if (!senhaValida) {
          return res.status(401).json({
            success: false,
            error: passwordInput === ''
              ? 'Este usuário já possui senha cadastrada. Por favor, digite a sua senha de acesso.'
              : 'Senha incorreta para o usuário informado.',
          });
        }
      }

      // 4. Buscar a Indústria / Fornecedor vinculado ao usuário (empresas)
      const [empresaRows] = await pool.query<any[]>(`
        SELECT id, uuid, razao_social, nome_fantasia, cnpj, segmento, email_contato, telefone, cidade, uf
        FROM empresas
        WHERE id = ? AND ativo = 1
        LIMIT 1
      `, [fornecedorId]);

      if (!empresaRows.length) {
        return res.status(401).json({
          success: false,
          error: 'Indústria / Fornecedor vinculado a este usuário não está ativo.',
        });
      }
      const empRow = empresaRows[0];

      // 5. Buscar o cliente correspondente ao CNPJ digitado para este fornecedor.
      // Busca sem filtrar por 'ativo' para distinguir "cadastro inexistente" de "cadastro inativo";
      // o ORDER BY garante que, havendo duplicidade de CNPJ, a unidade ativa prevaleça.
      const [clientRows] = await pool.query<any[]>(`
        SELECT 
          c.*,
          tp.nome as tabela_nome, tp.fator_multiplicador
        FROM clientes c
        LEFT JOIN tabelas_preco tp ON c.tabela_preco_id = tp.id
        WHERE c.empresa_id = ?
          AND REPLACE(REPLACE(REPLACE(REPLACE(c.cnpj, '.', ''), '/', ''), '-', ''), ' ', '') = ?
        ORDER BY c.ativo DESC
        LIMIT 1
      `, [fornecedorId, cleanCnpj]);

      if (!clientRows.length) {
        return res.status(401).json({
          success: false,
          error: 'O CNPJ informado não foi localizado para a indústria/fornecedor deste usuário.',
        });
      }

      if (!clientRows[0].ativo) {
        return res.status(401).json({
          success: false,
          error: `O cadastro de "${clientRows[0].razao_social}" está inativo junto a ${empRow.nome_fantasia || empRow.razao_social}. Entre em contato com a indústria para reativar o acesso.`,
        });
      }

      const cli = clientRows[0];

      if (!userGrupoId && cli.grupo_economico_id) {
        userGrupoId = cli.grupo_economico_id;
      }

      // Registrar acesso se não existir
      await pool.query(`
        INSERT IGNORE INTO usuarios_clientes_acesso (usuario_id, cliente_id, pode_emitir_pedido, pode_aprovar_orcamento)
        VALUES (?, ?, 1, 1)
      `, [foundUser.id, cli.id]).catch(() => {});

      // 6. Buscar todas as unidades compradoras do mesmo grupo econômico vinculadas a este fornecedor
      let groupClientsQuery = `
        SELECT 
          c.*,
          tp.nome as tabela_nome, tp.fator_multiplicador
        FROM clientes c
        LEFT JOIN tabelas_preco tp ON c.tabela_preco_id = tp.id
        WHERE c.empresa_id = ?
      `;
      const groupParams: any[] = [fornecedorId];

      if (userGrupoId && Number(userGrupoId) > 0) {
        groupClientsQuery += ` AND (c.grupo_economico_id = ? OR c.id = ?)`;
        groupParams.push(userGrupoId, cli.id);
      } else {
        groupClientsQuery += ` AND c.id = ?`;
        groupParams.push(cli.id);
      }

      groupClientsQuery += ` AND c.ativo = 1 ORDER BY (c.tipo_unidade = 'matriz') DESC, c.nome_fantasia ASC`;
      const [allGroupClients] = await pool.query<any[]>(groupClientsQuery, groupParams);

      const formatClientRow = (c: any) => ({
        id: String(c.id),
        empresa_id: String(c.empresa_id),
        grupo_economico_id: c.grupo_economico_id ? String(c.grupo_economico_id) : String(userGrupoId || '0'),
        tipo_unidade: c.tipo_unidade,
        razao_social: c.razao_social,
        nome_fantasia: c.nome_fantasia,
        cnpj: c.cnpj.length === 14
          ? `${c.cnpj.slice(0, 2)}.${c.cnpj.slice(2, 5)}.${c.cnpj.slice(5, 8)}/${c.cnpj.slice(8, 12)}-${c.cnpj.slice(12)}`
          : c.cnpj,
        inscricao_estadual: c.inscricao_estadual || '',
        cidade: c.endereco_cidade || 'São Paulo',
        uf: c.endereco_uf || 'SP',
        endereco: `${c.endereco_logradouro || ''}, ${c.endereco_numero || ''} - ${c.endereco_bairro || ''}`,
        cep: c.endereco_cep || '',
        limite_credito_total: Number(c.limite_credito_total),
        limite_credito_utilizado: Number(c.limite_credito_utilizado),
        status_credito: c.status_credito,
        tabela_preco_id: String(c.tabela_preco_id),
        tabela_nome: c.tabela_nome || 'Tabela Padrão',
        desconto_padrao_pct: Math.round((1 - Number(c.fator_multiplicador || 1)) * 100),
        condicoes_pagamento_habilitadas: [
          'Boleto 30/60/90 Dias',
          'Boleto 28 DDL',
          'Boleto à Vista (-3%)',
          'PIX Faturado',
          'Cartão Corporativo',
        ],
        titulos_vencidos_count: 0,
        titulos_vencidos_total: 0,
      });

      const formattedCliente = formatClientRow(cli);
      const formattedClientesGrupo = allGroupClients.map(formatClientRow);

      const empresaFinal = {
        id: String(empRow.id),
        uuid: empRow.uuid || '',
        razao_social: empRow.razao_social,
        nome_fantasia: empRow.nome_fantasia,
        cnpj: empRow.cnpj
          ? `${empRow.cnpj.slice(0, 2)}.${empRow.cnpj.slice(2, 5)}.${empRow.cnpj.slice(5, 8)}/${empRow.cnpj.slice(8, 12)}-${empRow.cnpj.slice(12)}`
          : '',
        segmento: empRow.segmento,
        cidade_uf: empRow.cidade && empRow.uf ? `${empRow.cidade}/${empRow.uf}` : '',
        email_contato: empRow.email_contato || '',
        telefone: empRow.telefone || '',
        logo: String(empRow.id) === '2' ? '🏭' : '⚡',
      };

      const usuarioFinal = {
        id: String(foundUser.id),
        nome: foundUser.nome,
        email: foundUser.email,
        cargo: foundUser.cargo || 'Comprador B2B',
        empresa_id: String(fornecedorId),
        grupo_economico_id: String(userGrupoId || cli.grupo_economico_id || '0'),
        pode_emitir_pedido: true,
        pode_aprovar_orcamento: true,
      };

      res.json({
        success: true,
        primeiroAcesso: cadastrouSenhaNova,
        message: cadastrouSenhaNova
          ? 'Primeiro acesso: sua senha foi registrada e criptografada com bcrypt!'
          : undefined,
        cliente: formattedCliente,
        empresa: empresaFinal,
        usuario: usuarioFinal,
        clientesDoGrupo: formattedClientesGrupo,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 1. Status da Conexão e Métricas
  app.get('/api/db/status', async (req: Request, res: Response) => {
    const health = await checkDbHealth();
    res.json(health);
  });

  // 2. Sincronização / Carga Inicial
  app.post('/api/db/seed', async (req: Request, res: Response) => {
    try {
      const force = req.body?.force === true;
      const result = await seedDatabaseIfEmpty(force);
      const health = await checkDbHealth();
      res.json({ success: true, result, health });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 3. Empresas (Tenants)
  app.get('/api/empresas', async (req: Request, res: Response) => {
    try {
      const [rows] = await pool.query<any[]>(`
        SELECT id, uuid, razao_social, nome_fantasia, cnpj, inscricao_estadual, segmento, email_contato, telefone, cidade, uf, ativo
        FROM empresas
        WHERE ativo = 1
        ORDER BY id ASC
      `);

      const formatted = rows.map((r, idx) => ({
        id: String(r.id),
        uuid: r.uuid,
        razao_social: r.razao_social,
        nome_fantasia: r.nome_fantasia,
        cnpj: r.cnpj.length === 14 
          ? `${r.cnpj.slice(0, 2)}.${r.cnpj.slice(2, 5)}.${r.cnpj.slice(5, 8)}/${r.cnpj.slice(8, 12)}-${r.cnpj.slice(12)}`
          : r.cnpj,
        segmento: r.segmento,
        cidade_uf: `${r.cidade}/${r.uf}`,
        email_contato: r.email_contato,
        telefone: r.telefone,
        logo: idx === 0 ? '🏭' : '⚡',
      }));

      res.json(formatted);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 3.1. Empresa Específica por UUID, ID ou CNPJ
  app.get('/api/empresas/:identifier', async (req: Request, res: Response) => {
    try {
      const { identifier } = req.params;
      const cleanIdent = identifier ? identifier.trim() : '';
      const digitsOnly = cleanIdent.replace(/\D/g, '');

      const [rows] = await pool.query<any[]>(`
        SELECT id, uuid, razao_social, nome_fantasia, cnpj, inscricao_estadual, segmento, email_contato, telefone, cidade, uf, ativo
        FROM empresas
        WHERE (
          LOWER(uuid) = LOWER(?) OR 
          id = ? OR 
          (LENGTH(?) >= 11 AND REPLACE(REPLACE(REPLACE(cnpj, '.', ''), '/', ''), '-', '') = ?)
        ) AND ativo = 1
        LIMIT 1
      `, [cleanIdent, cleanIdent, digitsOnly, digitsOnly]);

      if (!rows.length) {
        return res.status(404).json({ error: 'Empresa não encontrada ou inativa.' });
      }

      const r = rows[0];
      res.json({
        id: String(r.id),
        uuid: r.uuid,
        razao_social: r.razao_social,
        nome_fantasia: r.nome_fantasia,
        cnpj: r.cnpj.length === 14 
          ? `${r.cnpj.slice(0, 2)}.${r.cnpj.slice(2, 5)}.${r.cnpj.slice(5, 8)}/${r.cnpj.slice(8, 12)}-${r.cnpj.slice(12)}`
          : r.cnpj,
        segmento: r.segmento,
        cidade_uf: `${r.cidade}/${r.uf}`,
        email_contato: r.email_contato,
        telefone: r.telefone,
        logo: String(r.id) === '2' ? '🏭' : '⚡',
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 4. Clientes B2B
  app.get('/api/clientes', async (req: Request, res: Response) => {
    try {
      const empresaId = req.query.empresa_id;
      let query = `
        SELECT 
          c.id, c.empresa_id, c.grupo_economico_id, c.tabela_preco_id, c.tipo_unidade,
          c.cnpj, c.razao_social, c.nome_fantasia, c.inscricao_estadual,
          c.endereco_logradouro, c.endereco_numero, c.endereco_bairro, c.endereco_cidade, c.endereco_uf, c.endereco_cep,
          c.limite_credito_total, c.limite_credito_utilizado, c.status_credito, c.ativo,
          tp.nome as tabela_nome, tp.fator_multiplicador,
          ge.nome_grupo as grupo_nome
        FROM clientes c
        LEFT JOIN tabelas_preco tp ON c.tabela_preco_id = tp.id
        LEFT JOIN grupos_economicos ge ON c.grupo_economico_id = ge.id
        WHERE c.ativo = 1
      `;
      const params: any[] = [];
      if (empresaId) {
        query += ` AND c.empresa_id = ?`;
        params.push(empresaId);
      }
      query += ` ORDER BY c.id ASC`;

      const [rows] = await pool.query<any[]>(query, params);

      // Títulos vencidos de todos os clientes numa query só
      const idsClientes = rows.map((c) => c.id);
      const [titulosRows] = idsClientes.length
        ? await pool.query<any[]>(`
            SELECT cliente_id, COUNT(*) as count_vencidos, COALESCE(SUM(valor), 0) as total_vencido
            FROM titulos_financeiros
            WHERE status = 'vencido' AND cliente_id IN (?)
            GROUP BY cliente_id
          `, [idsClientes])
        : [[] as any[]];
      const titulosPorCliente = agruparPor(titulosRows as any[], (t) => String(t.cliente_id));

      const formatted = await Promise.all(
        rows.map(async (cli) => {
          const titulos = titulosPorCliente.get(String(cli.id)) || [];

          const descontoPct = Math.round((1 - Number(cli.fator_multiplicador || 1)) * 100);

          return {
            id: String(cli.id),
            empresa_id: String(cli.empresa_id),
            grupo_economico_id: cli.grupo_economico_id ? String(cli.grupo_economico_id) : undefined,
            tipo_unidade: cli.tipo_unidade,
            razao_social: cli.razao_social,
            nome_fantasia: cli.nome_fantasia,
            cnpj: cli.cnpj.length === 14
              ? `${cli.cnpj.slice(0, 2)}.${cli.cnpj.slice(2, 5)}.${cli.cnpj.slice(5, 8)}/${cli.cnpj.slice(8, 12)}-${cli.cnpj.slice(12)}`
              : cli.cnpj,
            inscricao_estadual: cli.inscricao_estadual || '',
            cidade: cli.endereco_cidade,
            uf: cli.endereco_uf,
            endereco: `${cli.endereco_logradouro}, ${cli.endereco_numero} - ${cli.endereco_bairro}`,
            cep: cli.endereco_cep.length === 8
              ? `${cli.endereco_cep.slice(0, 5)}-${cli.endereco_cep.slice(5)}`
              : cli.endereco_cep,
            limite_credito_total: Number(cli.limite_credito_total),
            limite_credito_utilizado: Number(cli.limite_credito_utilizado),
            status_credito: cli.status_credito,
            tabela_preco_id: String(cli.tabela_preco_id),
            tabela_nome: cli.tabela_nome || 'Tabela Padrão',
            desconto_padrao_pct: Math.max(0, descontoPct),
            condicoes_pagamento_habilitadas: [
              'Boleto 30/60/90 Dias',
              'Boleto 28 DDL',
              'Boleto à Vista (-3%)',
              'PIX Faturado',
              'Cartão Corporativo',
            ],
            titulos_vencidos_count: Number(titulos[0]?.count_vencidos || 0),
            titulos_vencidos_total: Number(titulos[0]?.total_vencido || 0),
          };
        })
      );

      res.json(formatted);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 5. Produtos do Catálogo com Regras de Volume e Fotos
  // As fotos saem como URL (foto1_url..foto4_url), preenchidas pelo integrador.
  // O COALESCE mantem o base64 antigo como fallback para produtos ainda nao migrados.
  app.get('/api/produtos', async (req: Request, res: Response) => {
    try {
      const empresaId = req.query.empresa_id;
      const params: any[] = [];
      let whereClause = 'WHERE ativo = 1';
      if (empresaId) {
        whereClause += ' AND empresa_id = ?';
        params.push(empresaId);
      }

      let produtos: any[] = [];
      try {
        // Tenta buscar com os 4 campos de fotos base64 recém-criados
        const [rowsWithPhotos] = await pool.query<any[]>(`
          SELECT id, empresa_id, sku, ean, descricao, categoria, aplicacao, ncm, unidade_medida, multiplo_venda, preco_base, estoque_disponivel, estoque_minimo, status_estoque, ativo, COALESCE(NULLIF(foto1_url, ''), foto1) AS foto1, COALESCE(NULLIF(foto2_url, ''), foto2) AS foto2, COALESCE(NULLIF(foto3_url, ''), foto3) AS foto3, COALESCE(NULLIF(foto4_url, ''), foto4) AS foto4
          FROM produtos
          ${whereClause}
          ORDER BY id ASC
        `, params);
        produtos = rowsWithPhotos;
      } catch {
        // Fallback de segurança caso a tabela ainda não contenha as colunas
        const [rowsFallback] = await pool.query<any[]>(`
          SELECT id, empresa_id, sku, ean, descricao, categoria, aplicacao, ncm, unidade_medida, multiplo_venda, preco_base, estoque_disponivel, estoque_minimo, status_estoque, ativo
          FROM produtos
          ${whereClause}
          ORDER BY id ASC
        `, params);
        produtos = rowsFallback;
      }

      // Regras de volume de todos os produtos numa query só
      const idsProdutos = produtos.map((p) => p.id);
      const [regrasRows] = idsProdutos.length
        ? await pool.query<any[]>(`
            SELECT produto_id, qtd_minima, desconto_percentual
            FROM regras_desconto_volume
            WHERE produto_id IN (?)
            ORDER BY produto_id ASC, qtd_minima ASC
          `, [idsProdutos])
        : [[] as any[]];
      const regrasPorProduto = agruparPor(regrasRows as any[], (r) => String(r.produto_id));

      const formatted = await Promise.all(
        produtos.map(async (p) => {
          const regras = regrasPorProduto.get(String(p.id)) || [];

          return {
            id: String(p.id),
            empresa_id: String(p.empresa_id),
            sku: p.sku,
            ean: p.ean || '',
            descricao: p.descricao,
            categoria: p.categoria,
            aplicacao: p.aplicacao,
            ncm: p.ncm,
            unidade_medida: p.unidade_medida,
            multiplo_venda: Number(p.multiplo_venda),
            preco_base: Number(p.preco_base),
            estoque_disponivel: Number(p.estoque_disponivel),
            estoque_minimo: Number(p.estoque_minimo),
            status_estoque: p.status_estoque,
            foto1: p.foto1 || null,
            foto2: p.foto2 || null,
            foto3: p.foto3 || null,
            foto4: p.foto4 || null,
            regras_volume: regras.map((r) => ({
              qtd_minima: Number(r.qtd_minima),
              desconto_percentual: Number(r.desconto_percentual),
            })),
          };
        })
      );

      res.json(formatted);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 6. Pedidos com Itens e Histórico
  app.get('/api/pedidos', async (req: Request, res: Response) => {
    try {
      const empresaId = req.query.empresa_id;
      const clienteId = req.query.cliente_id;

      let query = `
        SELECT 
          p.id, p.empresa_id, p.cliente_id, p.numero_pedido, p.status, p.condicao_pagamento,
          p.tipo_frete, p.transportadora_nome, p.valor_produtos, p.valor_frete, p.valor_descontos, p.valor_total,
          p.limite_credito_momento, p.excedeu_limite, p.chave_nfe, p.codigo_rastreio, p.observacoes,
          p.data_emissao, p.data_previsao_entrega,
          c.razao_social as cliente_razao_social, c.cnpj as cliente_cnpj
        FROM pedidos p
        JOIN clientes c ON p.cliente_id = c.id
        WHERE 1=1
      `;
      const params: any[] = [];
      if (empresaId) {
        query += ` AND p.empresa_id = ?`;
        params.push(empresaId);
      }
      if (clienteId) {
        query += ` AND p.cliente_id = ?`;
        params.push(clienteId);
      }
      query += ` ORDER BY p.id DESC`;

      const [pedidos] = await pool.query<any[]>(query, params);

      // Itens e histórico de todos os pedidos em duas queries, não duas por pedido
      const idsPedidos = pedidos.map((p) => p.id);
      const [itensRows] = idsPedidos.length
        ? await pool.query<any[]>(`
            SELECT pedido_id, id, produto_id, sku, descricao, unidade, quantidade, preco_tabela, desconto_aplicado_pct, preco_praticado, valor_total
            FROM pedido_itens
            WHERE pedido_id IN (?)
            ORDER BY pedido_id ASC, id ASC
          `, [idsPedidos])
        : [[] as any[]];
      const [historicoRows] = idsPedidos.length
        ? await pool.query<any[]>(`
            SELECT pedido_id, id, status_anterior, status_novo, autor_tipo, autor_nome, motivo_justificativa, detalhes, data_hora
            FROM pedido_historico_status
            WHERE pedido_id IN (?)
            ORDER BY pedido_id ASC, data_hora ASC
          `, [idsPedidos])
        : [[] as any[]];
      const itensPorPedido = agruparPor(itensRows as any[], (i) => String(i.pedido_id));
      const historicoPorPedido = agruparPor(historicoRows as any[], (h) => String(h.pedido_id));

      const formatted = await Promise.all(
        pedidos.map(async (ped) => {
          const itens = itensPorPedido.get(String(ped.id)) || [];
          const historico = historicoPorPedido.get(String(ped.id)) || [];

          return {
            id: String(ped.id),
            empresa_id: String(ped.empresa_id),
            cliente_id: String(ped.cliente_id),
            cliente_razao_social: ped.cliente_razao_social,
            cliente_cnpj: ped.cliente_cnpj,
            numero_pedido: ped.numero_pedido,
            status: ped.status,
            condicao_pagamento: ped.condicao_pagamento,
            tipo_frete: ped.tipo_frete,
            transportadora_nome: ped.transportadora_nome,
            valor_produtos: Number(ped.valor_produtos),
            valor_frete: Number(ped.valor_frete),
            valor_descontos: Number(ped.valor_descontos),
            valor_total: Number(ped.valor_total),
            limite_credito_momento: Number(ped.limite_credito_momento),
            excedeu_limite: Boolean(ped.excedeu_limite),
            chave_nfe: ped.chave_nfe || undefined,
            codigo_rastreio: ped.codigo_rastreio || undefined,
            observacoes: ped.observacoes || undefined,
            data_emissao: ped.data_emissao,
            data_previsao_entrega: ped.data_previsao_entrega,
            itens: itens.map((it) => ({
              id: String(it.id),
              produto_id: String(it.produto_id),
              sku: it.sku,
              descricao: it.descricao,
              unidade: it.unidade,
              quantidade: Number(it.quantidade),
              preco_tabela: Number(it.preco_tabela),
              desconto_aplicado_pct: Number(it.desconto_aplicado_pct),
              preco_praticado: Number(it.preco_praticado),
              valor_total: Number(it.valor_total),
            })),
            historico: historico.map((h) => ({
              id: String(h.id),
              status_anterior: h.status_anterior,
              status_novo: h.status_novo,
              autor_tipo: h.autor_tipo,
              autor_nome: h.autor_nome,
              motivo_justificativa: h.motivo_justificativa || undefined,
              detalhes: h.detalhes ? (typeof h.detalhes === 'string' ? JSON.parse(h.detalhes) : h.detalhes) : undefined,
              data_hora: h.data_hora,
            })),
          };
        })
      );

      res.json(formatted);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 7. Criar Novo Pedido (Transacional no MySQL)
  app.post('/api/pedidos', async (req: Request, res: Response) => {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const {
        empresa_id,
        cliente_id,
        condicao_pagamento,
        tipo_frete,
        transportadora_nome,
        valor_produtos,
        valor_frete,
        valor_descontos,
        valor_total,
        observacoes,
        itens,
        autor_nome,
      } = req.body;

      // Buscar cliente para verificar limite de crédito
      const [cliRows] = await conn.query<any[]>(`
        SELECT limite_credito_total, limite_credito_utilizado, razao_social, cnpj
        FROM clientes
        WHERE id = ? FOR UPDATE
      `, [cliente_id]);

      if (!cliRows.length) {
        throw new Error('Cliente não encontrado');
      }

      const cli = cliRows[0];
      const limiteDisponivel = Number(cli.limite_credito_total) - Number(cli.limite_credito_utilizado);
      const excedeu = Number(valor_total) > limiteDisponivel;

      // Gerar número sequencial único para o pedido
      const [maxRows] = await conn.query<any[]>('SELECT COUNT(*) as count FROM pedidos');
      const seq = 1000 + (maxRows[0]?.count || 0) + 1;
      const numeroPedido = `PED-2026-${seq}`;

      // Inserir Cabeçalho do Pedido
      const [pedRes] = await conn.query<any>(`
        INSERT INTO pedidos (
          empresa_id, cliente_id, numero_pedido, status, condicao_pagamento, tipo_frete, transportadora_nome,
          valor_produtos, valor_frete, valor_descontos, valor_total, limite_credito_momento, excedeu_limite,
          observacoes, data_emissao, data_previsao_entrega
        ) VALUES (
          ?, ?, ?, 'aberto', ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, NOW(), CURDATE() + INTERVAL 5 DAY
        )
      `, [
        empresa_id, cliente_id, numeroPedido, condicao_pagamento, tipo_frete || 'CIF', transportadora_nome || 'Transportadora Padrão',
        valor_produtos, valor_frete || 0, valor_descontos || 0, valor_total, limiteDisponivel, excedeu ? 1 : 0,
        observacoes || null,
      ]);

      const pedidoId = pedRes.insertId;

      // Inserir Itens do Pedido
      for (const item of itens) {
        await conn.query(`
          INSERT INTO pedido_itens (
            pedido_id, produto_id, sku, descricao, unidade, quantidade,
            preco_tabela, desconto_aplicado_pct, preco_praticado, valor_total
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          pedidoId,
          item.produto_id || item.produto?.id,
          item.sku || item.produto?.sku,
          item.descricao || item.produto?.descricao,
          item.unidade || item.produto?.unidade_medida || 'UN',
          item.quantidade,
          item.preco_tabela || item.preco_unitario_liquido,
          item.desconto_volume_pct || item.desconto_aplicado_pct || 0,
          item.preco_unitario_liquido || item.preco_praticado,
          item.subtotal || item.valor_total,
        ]);
      }

      // Inserir Histórico Inicial
      await conn.query(`
        INSERT INTO pedido_historico_status (
          pedido_id, status_anterior, status_novo, autor_tipo, autor_nome, motivo_justificativa, data_hora
        ) VALUES (?, NULL, 'aberto', 'cliente', ?, 'Pedido criado via Catálogo B2B Web', NOW())
      `, [pedidoId, autor_nome || 'Operador de Compras']);

      // Atualizar limite utilizado se não excedeu e já estiver sendo confirmado
      await conn.query(`
        UPDATE clientes 
        SET limite_credito_utilizado = limite_credito_utilizado + ?
        WHERE id = ?
      `, [valor_total, cliente_id]);

      await conn.commit();

      res.status(201).json({
        success: true,
        pedido_id: String(pedidoId),
        numero_pedido: numeroPedido,
        excedeu_limite: excedeu,
      });
    } catch (err: any) {
      await conn.rollback();
      res.status(500).json({ success: false, error: err.message });
    } finally {
      conn.release();
    }
  });

  // 8. Atualizar Status do Pedido (Máquina de Estados com Auditoria)
  app.patch('/api/pedidos/:id/status', async (req: Request, res: Response) => {
    const conn = await pool.getConnection();
    try {
      const { id } = req.params;
      const { status_novo, autor_tipo, autor_nome, motivo_justificativa, chave_nfe, codigo_rastreio } = req.body;

      await conn.beginTransaction();

      const [pedRows] = await conn.query<any[]>('SELECT * FROM pedidos WHERE id = ? FOR UPDATE', [id]);
      if (!pedRows.length) {
        throw new Error('Pedido não encontrado');
      }

      const pedido = pedRows[0];
      const statusAnterior = pedido.status;

      // Validação básica da máquina de estados
      const transicoesValidas: Record<string, string[]> = {
        aberto: ['fechado', 'cancelado_cliente', 'bloqueado'],
        fechado: ['faturado', 'bloqueado', 'cancelado_loja'],
        bloqueado: ['fechado', 'cancelado_loja'],
        faturado: ['enviado', 'cancelado_loja'],
        enviado: ['entregue'],
        entregue: [],
        cancelado_cliente: [],
        cancelado_loja: [],
      };

      if (!transicoesValidas[statusAnterior]?.includes(status_novo)) {
        throw new Error(`Transição inválida de "${statusAnterior}" para "${status_novo}".`);
      }

      // Atualizar pedido
      let updateSql = 'UPDATE pedidos SET status = ?, updated_at = NOW()';
      const params: any[] = [status_novo];

      if (chave_nfe) {
        updateSql += ', chave_nfe = ?';
        params.push(chave_nfe);
      }
      if (codigo_rastreio) {
        updateSql += ', codigo_rastreio = ?';
        params.push(codigo_rastreio);
      }
      updateSql += ' WHERE id = ?';
      params.push(id);

      await conn.query(updateSql, params);

      // Registrar na trilha de auditoria
      await conn.query(`
        INSERT INTO pedido_historico_status (
          pedido_id, status_anterior, status_novo, autor_tipo, autor_nome, motivo_justificativa, data_hora
        ) VALUES (?, ?, ?, ?, ?, ?, NOW())
      `, [
        id,
        statusAnterior,
        status_novo,
        autor_tipo || 'sistema',
        autor_nome || 'Operador',
        motivo_justificativa || null,
      ]);

      await conn.commit();
      res.json({ success: true, id, status_anterior: statusAnterior, status_novo });
    } catch (err: any) {
      await conn.rollback();
      res.status(400).json({ success: false, error: err.message });
    } finally {
      conn.release();
    }
  });

  // 9. Títulos Financeiros
  app.get('/api/titulos', async (req: Request, res: Response) => {
    try {
      const clienteId = req.query.cliente_id;
      const empresaId = req.query.empresa_id;

      let query = `
        SELECT id, empresa_id, cliente_id, pedido_id, numero_documento, parcela, valor, data_emissao, data_vencimento, data_pagamento, status, linha_digitavel
        FROM titulos_financeiros
        WHERE 1=1
      `;
      const params: any[] = [];
      if (empresaId) {
        query += ` AND empresa_id = ?`;
        params.push(empresaId);
      }
      if (clienteId) {
        query += ` AND cliente_id = ?`;
        params.push(clienteId);
      }
      query += ` ORDER BY data_vencimento ASC`;

      const [rows] = await pool.query<any[]>(query, params);
      res.json(rows);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 10. Carrinho Persistido por Usuário e Cliente
  app.get('/api/carrinho', async (req: Request, res: Response) => {
    try {
      const usuarioId = req.query.usuario_id;
      const clienteId = req.query.cliente_id;

      if (!usuarioId) {
        return res.status(400).json({ error: 'usuario_id é obrigatório para consultar o carrinho' });
      }

      let query = `
        SELECT 
          c.id as cart_item_id,
          c.usuario_id,
          c.cliente_id,
          c.empresa_id,
          c.produto_id,
          c.quantidade,
          c.preco_unitario_tabela,
          c.desconto_volume_pct,
          c.preco_unitario_liquido,
          c.subtotal,
          c.updated_at,
          p.sku,
          p.descricao,
          p.categoria,
          p.aplicacao,
          p.unidade_medida,
          p.preco_base,
          p.multiplo_venda,
          p.estoque_disponivel,
          p.estoque_minimo,
          p.status_estoque,
          p.ncm,
          p.ean,
          COALESCE(NULLIF(p.foto1_url, ''), p.foto1) AS foto1, COALESCE(NULLIF(p.foto2_url, ''), p.foto2) AS foto2, COALESCE(NULLIF(p.foto3_url, ''), p.foto3) AS foto3, COALESCE(NULLIF(p.foto4_url, ''), p.foto4) AS foto4
        FROM carrinho_itens c
        JOIN produtos p ON c.produto_id = p.id
        WHERE c.usuario_id = ?
      `;
      const params: any[] = [usuarioId];

      if (clienteId) {
        query += ` AND c.cliente_id = ?`;
        params.push(clienteId);
      }

      query += ` ORDER BY c.id ASC`;

      const [rows] = await pool.query<any[]>(query, params);

      // Regras de volume dos produtos do carrinho numa query só
      const idsCarrinho = rows.map((r) => r.produto_id);
      const [regrasCarrinho] = idsCarrinho.length
        ? await pool.query<any[]>(`
            SELECT produto_id, qtd_minima, desconto_percentual
            FROM regras_desconto_volume
            WHERE produto_id IN (?)
            ORDER BY produto_id ASC, qtd_minima ASC
          `, [idsCarrinho])
        : [[] as any[]];
      const regrasPorProdutoCarrinho = agruparPor(regrasCarrinho as any[], (r) => String(r.produto_id));

      const formatted = await Promise.all(
        rows.map(async (row) => {
          const regras = regrasPorProdutoCarrinho.get(String(row.produto_id)) || [];

          return {
            produto: {
              id: String(row.produto_id),
              empresa_id: String(row.empresa_id),
              sku: row.sku,
              ean: row.ean || '',
              descricao: row.descricao,
              categoria: row.categoria,
              aplicacao: row.aplicacao,
              unidade_medida: row.unidade_medida,
              multiplo_venda: Number(row.multiplo_venda || 1),
              preco_base: Number(row.preco_base),
              estoque_disponivel: Number(row.estoque_disponivel),
              estoque_minimo: Number(row.estoque_minimo),
              status_estoque: row.status_estoque,
              ncm: row.ncm,
              imagem_url: '', // coluna nao existe em 'produtos'; as fotos vem de foto1..foto4
              foto1: row.foto1 || null,
              foto2: row.foto2 || null,
              foto3: row.foto3 || null,
              foto4: row.foto4 || null,
              regras_volume: regras.map((r) => ({
                qtd_minima: Number(r.qtd_minima),
                desconto_percentual: Number(r.desconto_percentual),
              })),
            },
            quantidade: Number(row.quantidade),
            preco_unitario_tabela: Number(row.preco_unitario_tabela),
            desconto_volume_pct: Number(row.desconto_volume_pct),
            preco_unitario_liquido: Number(row.preco_unitario_liquido),
            subtotal: Number(row.subtotal),
          };
        })
      );

      res.json(formatted);
    } catch (err: any) {
      if (err.code === 'ER_NO_SUCH_TABLE') {
        return res.json([]);
      }
      res.status(500).json({ error: err.message });
    }
  });

  // Salvar / Sincronizar Carrinho do Usuário
  app.put('/api/carrinho', async (req: Request, res: Response) => {
    const conn = await pool.getConnection();
    try {
      const { usuario_id, cliente_id, empresa_id, itens } = req.body || {};

      if (!usuario_id || !cliente_id) {
        return res.status(400).json({ error: 'usuario_id e cliente_id são obrigatórios' });
      }

      await conn.beginTransaction();

      // Remove itens anteriores do carrinho desse usuário para esse cliente
      await conn.query(
        'DELETE FROM carrinho_itens WHERE usuario_id = ? AND cliente_id = ?',
        [usuario_id, cliente_id]
      );

      if (Array.isArray(itens) && itens.length > 0) {
        for (const item of itens) {
          const produtoId = item.produto_id || item.produto?.id;
          const qtd = Number(item.quantidade) || 1;
          const precoTab = Number(item.preco_unitario_tabela) || 0;
          const descVol = Number(item.desconto_volume_pct) || 0;
          const precoLiq = Number(item.preco_unitario_liquido) || 0;
          const subtotal = Number(item.subtotal) || (precoLiq * qtd);

          if (produtoId) {
            await conn.query(`
              INSERT INTO carrinho_itens (
                usuario_id, cliente_id, empresa_id, produto_id, quantidade,
                preco_unitario_tabela, desconto_volume_pct, preco_unitario_liquido, subtotal
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON DUPLICATE KEY UPDATE
                quantidade = VALUES(quantidade),
                preco_unitario_tabela = VALUES(preco_unitario_tabela),
                desconto_volume_pct = VALUES(desconto_volume_pct),
                preco_unitario_liquido = VALUES(preco_unitario_liquido),
                subtotal = VALUES(subtotal),
                updated_at = NOW()
            `, [
              usuario_id,
              cliente_id,
              empresa_id || 1,
              produtoId,
              qtd,
              precoTab,
              descVol,
              precoLiq,
              subtotal,
            ]);
          }
        }
      }

      await conn.commit();
      res.json({ success: true, count: Array.isArray(itens) ? itens.length : 0 });
    } catch (err: any) {
      await conn.rollback();
      if (err.code === 'ER_NO_SUCH_TABLE') {
        return res.json({ success: false, error: 'Tabela carrinho_itens não existe no banco de dados' });
      }
      res.status(500).json({ success: false, error: err.message });
    } finally {
      conn.release();
    }
  });

  // Limpar Carrinho do Usuário
  app.delete('/api/carrinho', async (req: Request, res: Response) => {
    try {
      const usuarioId = req.query.usuario_id;
      const clienteId = req.query.cliente_id;

      if (!usuarioId) {
        return res.status(400).json({ error: 'usuario_id é obrigatório' });
      }

      let sql = 'DELETE FROM carrinho_itens WHERE usuario_id = ?';
      const params: any[] = [usuarioId];

      if (clienteId) {
        sql += ' AND cliente_id = ?';
        params.push(clienteId);
      }

      await pool.query(sql, params);
      res.json({ success: true });
    } catch (err: any) {
      if (err.code === 'ER_NO_SUCH_TABLE') {
        return res.json({ success: true });
      }
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return app;
}
