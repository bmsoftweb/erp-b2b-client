import express, { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { getIronSession } from 'iron-session';
import { pool, checkDbHealth, variaveisAusentes } from './db.js';
import { listasDoCliente, precoB2B, type ClientePreco, type ContextoCliente } from '../src/lib/precoB2B.js';
import type { CampoCriterio, ListaPreco } from '../src/lib/precos.js';

/**
 * Portal B2B do comprador sobre o ERP (bmerp_000000).
 *
 *   empresa (filial que vende) = sys_empresas      cliente = cad_pessoas
 *   produto = cad_produtos (+ b2b_produtos)        comprador = b2b_usuarios
 *   pedido  = b2b_pedidos -> erp-vendas (Requisições Externas, origem BM-B2B)
 *
 * Tudo sai da sessão (cookie iron-session): empresa, comprador e os clientes
 * liberados em b2b_usuarios_clientes. Nada de empresa_id/usuario_id da query.
 */

interface Sessao {
  usuarioId?: number;
}

interface Ctx {
  usuarioId: number;
  nome: string;
  empresaId: number;
  grupoId: number;
  pessoas: number[];
  podeEmitir: number[];
}

type Consulta = Pick<typeof pool, 'query'>;

const OPCOES_SESSAO = {
  cookieName: 'bm_b2b_portal_sessao',
  password: process.env.SESSION_SECRET || '',
  cookieOptions: { httpOnly: true, sameSite: 'lax' as const, secure: Boolean(process.env.VERCEL), maxAge: 60 * 60 * 12 },
};

const sessao = (req: Request, res: Response) => getIronSession<Sessao>(req, res, OPCOES_SESSAO);

class ErroHttp extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

const ctxDe = (req: Request) => (req as any).ctx as Ctx;

/** Cliente pedido pelo front, só se estiver liberado para o comprador da sessão */
function clienteDe(ctx: Ctx, valor: unknown): number {
  const id = Number(valor);
  if (!ctx.pessoas.includes(id)) throw new ErroHttp(403, 'Cliente não liberado para este usuário.');
  return id;
}

function responderErro(res: Response, err: any) {
  res.status(err instanceof ErroHttp ? err.status : 500).json({ success: false, error: err.message });
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function formatarDoc(d: string | null): string {
  const s = String(d || '');
  if (s.length === 14) return `${s.slice(0, 2)}.${s.slice(2, 5)}.${s.slice(5, 8)}/${s.slice(8, 12)}-${s.slice(12)}`;
  if (s.length === 11) return `${s.slice(0, 3)}.${s.slice(3, 6)}.${s.slice(6, 9)}-${s.slice(9)}`;
  return s;
}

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

// ------------------------------------------------------------
// SQL compartilhado
// ------------------------------------------------------------

/** Títulos (ti) que são dívida do cliente: fora previsões e recebíveis da operadora de cartão (mesma regra da cobrança do erp-financ e do admin) */
const SQL_TITULO_CLIENTE = `ti.provisorio = 0 AND ti.origem <> 'cartao_adquirente'`;

/** Parcela vencida no financeiro do ERP */
const SQL_VENCIDO = `(r.status IN ('aberta', 'parcial') AND r.vencimento < CURDATE())`;

/** Parcelas vencidas do cliente p */
const SQL_VENCIDOS_DO_CLIENTE = `FROM fin_receber_parcelas r JOIN fin_receber_titulos ti ON ti.id = r.titulo_id
              WHERE ti.pessoa_id = p.id AND ${SQL_TITULO_CLIENTE} AND ${SQL_VENCIDO}`;

/** Limite utilizado: saldo das parcelas em aberto + pedidos do portal ainda não faturados (mesma conta do admin) */
const SQL_LIMITE_UTILIZADO = `(COALESCE((SELECT SUM(r.saldo) FROM fin_receber_parcelas r JOIN fin_receber_titulos ti ON ti.id = r.titulo_id
      WHERE ti.pessoa_id = p.id AND ${SQL_TITULO_CLIENTE} AND r.status IN ('aberta', 'parcial')), 0)
   + COALESCE((SELECT SUM(bp.valor_total) FROM b2b_pedidos bp WHERE bp.pessoa_id = p.id AND bp.status IN ('aberto', 'fechado', 'bloqueado')), 0))`;

const SQL_ESTOQUE = `(SELECT COALESCE(SUM(s.quantidade - s.reservado), 0)
    FROM est_estoque_saldo s
    JOIN cad_produtos_lotes l ON l.id = s.lote_id
    JOIN cad_produtos_localizacoes lc ON lc.id = s.localizacao_id
   WHERE l.produto_id = p.id AND lc.empresa_id = ? AND lc.tipo NOT IN ('virtual', 'terceiros'))`;

/** N-ésima foto do produto (sem variante), na ordem do erp-estoque: a principal primeiro */
const sqlFoto = (n: number) =>
  `(SELECT i.url FROM cad_produtos_imagens i WHERE i.produto_id = p.id AND i.variante_id IS NULL
     ORDER BY i.principal DESC, i.ordem, i.id LIMIT 1 OFFSET ${n - 1})`;

const CONDICOES_PADRAO = ['Boleto 30/60/90 Dias', 'Boleto 28 DDL', 'Boleto à Vista', 'PIX Faturado', 'Cartão Corporativo'];

/** Planos de pagamento da empresa (cadastro do erp-vendas); sem cadastro, a lista padrão do portal */
async function condicoesPagamento(empresaId: number, db: Consulta = pool): Promise<string[]> {
  const [rows] = await db.query<any[]>(
    'SELECT nome FROM ven_planos_pagamento WHERE empresa_id = ? AND ativo = 1 ORDER BY nome',
    [empresaId],
  );
  return rows.length ? rows.map((r) => r.nome) : CONDICOES_PADRAO;
}

/** Frete e prazo de entrega do portal (regra comercial do protótipo) */
function freteDe(tipo: string, valorProdutos: number) {
  if (tipo === 'CIF') return { valor: valorProdutos > 15000 ? 0 : 450, dias: 4 };
  if (tipo === 'FOB_REDESPACHO') return { valor: 280, dias: 6 };
  return { valor: 0, dias: 1 };
}

// ------------------------------------------------------------
// Leitura no formato que o front espera
// ------------------------------------------------------------

async function carregarEmpresa(empresaId: number) {
  const [[e]] = await pool.query<any[]>(
    'SELECT id, razao_social, nome_fantasia, cnpj, tipo_atuacao, cidade, uf, email, telefone FROM sys_empresas WHERE id = ?',
    [empresaId],
  );
  if (!e) throw new ErroHttp(401, 'Empresa da sessão não encontrada.');
  return {
    id: String(e.id),
    razao_social: e.razao_social,
    nome_fantasia: e.nome_fantasia || e.razao_social,
    cnpj: formatarDoc(e.cnpj),
    segmento: e.tipo_atuacao,
    cidade_uf: e.cidade && e.uf ? `${e.cidade}/${e.uf}` : '',
    email_contato: e.email || '',
    telefone: e.telefone || '',
    logo: '🏭',
  };
}

/** Colunas de cad_pessoas que as listas de preço usam como critério (mesmas do erp-estoque) */
const COLUNAS_CONTEXTO = 'p.tipo_cliente_id, p.cidade_id, p.cidade_uf, p.regiao_id, p.vendedor_id, p.clube_desconto';

/** Contexto do cliente para as listas de preço; o canal é sempre "B2B" */
const contextoDe = (c: any): ContextoCliente => ({
  cliente: c.id,
  tipo_cliente: c.tipo_cliente_id ?? null,
  cidade: c.cidade_id ?? null,
  uf: c.cidade_uf ?? null,
  regiao: c.regiao_id ?? null,
  vendedor: c.vendedor_id ?? null,
  clube: Number(c.clube_desconto) === 1 ? '1' : null,
  canal: 'B2B',
});

const dataIso = (v: any): string | null => (!v ? null : v instanceof Date ? v.toLocaleDateString('sv-SE') : String(v).slice(0, 10));
const numOuNulo = (v: any) => (v === null || v === undefined ? null : Number(v));

/** Listas de preço ativas do grupo (cadastro do erp-estoque: pre_listas); banco sem as tabelas = só preço base */
async function carregarListas(grupoId: number, db: Consulta = pool): Promise<ListaPreco[]> {
  try {
    const [ls] = await db.query<any[]>('SELECT * FROM pre_listas WHERE ativo = 1 AND grupo_id = ?', [grupoId]);
    if (!ls.length) return [];
    const ids = ls.map((l) => l.id);
    const [cs] = await db.query<any[]>('SELECT lista_id, campo, valor FROM pre_lista_criterios WHERE lista_id IN (?)', [ids]);
    const [is] = await db.query<any[]>('SELECT lista_id, escopo, escopo_id, tipo, valor FROM pre_lista_itens WHERE lista_id IN (?)', [ids]);
    return ls.map((l): ListaPreco => {
      const criterios: ListaPreco['criterios'] = {};
      for (const c of cs.filter((x) => x.lista_id === l.id)) (criterios[c.campo as CampoCriterio] ??= []).push(String(c.valor));
      return {
        id: l.id, nome: l.nome, prioridade: l.prioridade, ativo: true,
        vigenciaInicio: dataIso(l.vigencia_inicio), vigenciaFim: dataIso(l.vigencia_fim),
        qtdMin: numOuNulo(l.qtd_min), qtdMax: numOuNulo(l.qtd_max),
        valorPedidoMin: numOuNulo(l.valor_pedido_min), valorPedidoMax: numOuNulo(l.valor_pedido_max),
        prazoMin: numOuNulo(l.prazo_min), prazoMax: numOuNulo(l.prazo_max),
        ajustePercentual: numOuNulo(l.ajuste_percentual),
        criterios,
        itens: is.filter((x) => x.lista_id === l.id).map((x) => ({ escopo: x.escopo, escopoId: x.escopo_id, tipo: x.tipo, valor: Number(x.valor) })),
      };
    });
  } catch (e: any) {
    if (e.code === 'ER_NO_SUCH_TABLE') return [];
    throw e;
  }
}

async function carregarClientes(ctx: Pick<Ctx, 'empresaId' | 'grupoId'>, ids: number[]) {
  if (!ids.length) return [];
  const [rows] = await pool.query<any[]>(
    `SELECT p.id, p.nome, p.nome_fantasia, p.cpf_cnpj, p.ie, p.logradouro, p.numero, p.bairro, p.cidade_nome, p.cidade_uf, p.cep,
            p.limite_credito, p.bloqueado, p.ativo, ${COLUNAS_CONTEXTO},
            ${SQL_LIMITE_UTILIZADO} AS limite_utilizado,
            (SELECT COUNT(*) ${SQL_VENCIDOS_DO_CLIENTE}) AS vencidos_qtd,
            (SELECT COALESCE(SUM(r.saldo), 0) ${SQL_VENCIDOS_DO_CLIENTE}) AS vencidos_total
       FROM cad_pessoas p
      WHERE p.id IN (?) AND p.grupo_id = ? AND p.ativo = 1 AND p.date_delete IS NULL AND p.b2b_liberado = 1
      ORDER BY (SUBSTRING(p.cpf_cnpj, 9, 4) = '0001') DESC, COALESCE(NULLIF(p.nome_fantasia, ''), p.nome)`,
    [ids, ctx.grupoId],
  );
  const condicoes = await condicoesPagamento(ctx.empresaId);
  const listas = await carregarListas(ctx.grupoId);
  return rows.map((c) => {
    const doc = String(c.cpf_cnpj || '');
    const contexto = contextoDe(c);
    return {
      id: String(c.id),
      empresa_id: String(ctx.empresaId),
      // Grupo econômico = raiz do CNPJ: matriz e filiais ficam juntas na troca de unidade
      grupo_economico_id: doc.length === 14 ? doc.slice(0, 8) : doc,
      tipo_unidade: doc.length === 14 && doc.slice(8, 12) !== '0001' ? 'filial' : 'matriz',
      razao_social: c.nome,
      nome_fantasia: c.nome_fantasia || c.nome,
      cnpj: formatarDoc(doc),
      inscricao_estadual: c.ie || '',
      cidade: c.cidade_nome || '',
      uf: c.cidade_uf || '',
      endereco: [c.logradouro, c.numero].filter(Boolean).join(', ') + (c.bairro ? ` - ${c.bairro}` : ''),
      cep: c.cep && String(c.cep).length === 8 ? `${String(c.cep).slice(0, 5)}-${String(c.cep).slice(5)}` : c.cep || '',
      ativo: Boolean(c.ativo),
      limite_credito_total: Number(c.limite_credito || 0),
      limite_credito_utilizado: Number(c.limite_utilizado || 0),
      status_credito: c.bloqueado ? 'bloqueado' : 'aprovado',
      // Só as listas que valem para este cliente; o front calcula o preço com o mesmo motor do servidor
      listas_preco: listasDoCliente(listas, contexto),
      contexto_preco: contexto,
      condicoes_pagamento_habilitadas: condicoes,
      titulos_vencidos_count: Number(c.vencidos_qtd || 0),
      titulos_vencidos_total: Number(c.vencidos_total || 0),
    };
  });
}

/** Produtos publicados no portal; com `ids`, só esses (para pedido e carrinho) */
async function carregarProdutos(ctx: Pick<Ctx, 'empresaId' | 'grupoId'>, ids?: number[], db: Consulta = pool) {
  if (ids && !ids.length) return [];
  const [rows] = await db.query<any[]>(
    `SELECT p.id, p.sku, p.codigo_barras, p.nome, p.ncm, p.preco_venda, p.categoria_id, p.marca_id,
            COALESCE(c.nome, '') AS categoria, COALESCE(um.sigla, 'UN') AS unidade,
            b.aplicacao, COALESCE(b.multiplo_venda, 1) AS multiplo_venda, b.preco_promocao,
            COALESCE(b.estoque_minimo, 0) AS estoque_minimo,
            ${SQL_ESTOQUE} AS estoque,
            ${sqlFoto(1)} AS foto1, ${sqlFoto(2)} AS foto2, ${sqlFoto(3)} AS foto3, ${sqlFoto(4)} AS foto4
       FROM cad_produtos p
       LEFT JOIN b2b_produtos b ON b.produto_id = p.id
       LEFT JOIN cad_produtos_categorias c ON c.id = p.categoria_id
       LEFT JOIN cad_produtos_unidades_medida um ON um.id = p.unidade_id
      WHERE p.grupo_id = ? AND p.ativo = 1 AND p.servico = 0 AND COALESCE(b.publicado, 1) = 1
            ${ids ? 'AND p.id IN (?)' : ''}
      ORDER BY p.nome`,
    ids ? [ctx.empresaId, ctx.grupoId, ids] : [ctx.empresaId, ctx.grupoId],
  );
  const [regras] = rows.length
    ? await db.query<any[]>(
        `SELECT produto_id, qtd_minima, desconto_percentual FROM b2b_descontos_volume
          WHERE produto_id IN (?) ORDER BY produto_id, qtd_minima`,
        [rows.map((p) => p.id)],
      )
    : [[] as any[]];
  const regrasPor = agruparPor(regras as any[], (r) => String(r.produto_id));

  return rows.map((p) => {
    const estoque = Number(p.estoque || 0);
    const minimo = Number(p.estoque_minimo || 0);
    const promocao = Number(p.preco_promocao || 0);
    return {
      id: String(p.id),
      empresa_id: String(ctx.empresaId),
      sku: p.sku || String(p.id),
      ean: p.codigo_barras || '',
      descricao: p.nome,
      categoria: p.categoria,
      aplicacao: p.aplicacao || '',
      ncm: p.ncm || '',
      unidade_medida: p.unidade,
      multiplo_venda: Number(p.multiplo_venda) || 1,
      preco_base: promocao > 0 ? promocao : Number(p.preco_venda || 0),
      categoria_id: p.categoria_id ?? null,
      marca_id: p.marca_id ?? null,
      estoque_disponivel: estoque,
      estoque_minimo: minimo,
      status_estoque: estoque <= 0 ? 'sob_encomenda' : estoque <= minimo ? 'baixo_estoque' : 'pronta_entrega',
      imagem_url: p.foto1 || '',
      foto1: p.foto1 || null,
      foto2: p.foto2 || null,
      foto3: p.foto3 || null,
      foto4: p.foto4 || null,
      regras_volume: (regrasPor.get(String(p.id)) || []).map((r) => ({
        qtd_minima: Number(r.qtd_minima),
        desconto_percentual: Number(r.desconto_percentual),
      })),
    };
  });
}

/**
 * Situação de crédito do cliente para um pedido de `valor`.
 * ponytail: limite 0 = sem limite definido no ERP (nenhum cliente tem limite hoje); só bloqueia quando há limite.
 */
async function avaliarCredito(db: Consulta, pessoaId: number, valor: number, descontarPedidoId?: number) {
  const [[c]] = await db.query<any[]>(
    `SELECT p.limite_credito, p.bloqueado, p.motivo_bloqueio,
            ${SQL_LIMITE_UTILIZADO} AS utilizado,
            (SELECT COUNT(*) ${SQL_VENCIDOS_DO_CLIENTE}) AS vencidos,
            COALESCE((SELECT valor_total FROM b2b_pedidos WHERE id = ?), 0) AS proprio
       FROM cad_pessoas p WHERE p.id = ? FOR UPDATE`,
    [descontarPedidoId || 0, pessoaId],
  );
  const limite = Number(c.limite_credito || 0);
  const disponivel = limite - (Number(c.utilizado) - (descontarPedidoId ? Number(c.proprio) : 0));
  const excedeu = limite > 0 && valor > disponivel;
  const motivos: string[] = [];
  if (c.bloqueado) motivos.push(`Crédito bloqueado${c.motivo_bloqueio ? `: ${c.motivo_bloqueio}` : ''}`);
  if (excedeu) motivos.push('Valor excede o limite de crédito disponível');
  if (Number(c.vencidos) > 0) motivos.push('Há títulos vencidos');
  return { disponivel: Math.max(0, disponivel), excedeu, motivo: motivos.join('; ') || null };
}

async function registrarHistorico(
  db: Consulta,
  pedidoId: number,
  anterior: string | null,
  novo: string,
  autorTipo: string,
  autorNome: string,
  motivo: string | null,
) {
  await db.query(
    `INSERT INTO b2b_pedido_historico (pedido_id, status_anterior, status_novo, autor_tipo, autor_nome, motivo_justificativa, data_hora)
     VALUES (?, ?, ?, ?, ?, ?, NOW())`,
    [pedidoId, anterior, novo, autorTipo, autorNome, motivo],
  );
}

// ------------------------------------------------------------
// Sessão
// ------------------------------------------------------------

async function exigirSessao(req: Request, res: Response, next: NextFunction) {
  try {
    const s = await sessao(req, res);
    if (!s.usuarioId) return res.status(401).json({ error: 'Sessão encerrada. Entre novamente.' });
    // Relê a cada chamada: comprador desativado ou cliente retirado perde o acesso na hora
    const [[u]] = await pool.query<any[]>(
      `SELECT u.id, u.nome, u.empresa_id, e.grupo_id
         FROM b2b_usuarios u JOIN sys_empresas e ON e.id = u.empresa_id AND e.ativo = 1
        WHERE u.id = ? AND u.ativo = 1`,
      [s.usuarioId],
    );
    if (!u) {
      s.destroy();
      return res.status(401).json({ error: 'Usuário inativo. Entre em contato com o fornecedor.' });
    }
    const [acessos] = await pool.query<any[]>(
      `SELECT uc.pessoa_id, uc.pode_emitir_pedido
         FROM b2b_usuarios_clientes uc
         JOIN cad_pessoas p ON p.id = uc.pessoa_id AND p.grupo_id = ? AND p.ativo = 1 AND p.date_delete IS NULL AND p.b2b_liberado = 1
        WHERE uc.usuario_id = ?`,
      [u.grupo_id, u.id],
    );
    (req as any).ctx = {
      usuarioId: Number(u.id),
      nome: u.nome,
      empresaId: Number(u.empresa_id),
      grupoId: Number(u.grupo_id),
      pessoas: acessos.map((a) => Number(a.pessoa_id)),
      podeEmitir: acessos.filter((a) => a.pode_emitir_pedido).map((a) => Number(a.pessoa_id)),
    } satisfies Ctx;
    next();
  } catch (err) {
    responderErro(res, err);
  }
}

// ------------------------------------------------------------
// App
// ------------------------------------------------------------

/**
 * Monta o app Express com todas as rotas /api. Sem listen e sem arquivos estáticos:
 *   local    -> server.ts adiciona o Vite e dá listen
 *   produção -> api/index.ts exporta este app como função serverless
 */
export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Diagnóstico de ambiente: diz SE a variável existe, nunca o valor
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: variaveisAusentes.length === 0,
      runtime: process.env.VERCEL ? 'vercel' : 'local',
      vercelEnv: process.env.VERCEL_ENV || null,
      node: process.version,
      variaveisAusentes,
    });
  });

  app.use('/api', (_req: Request, res: Response, next) => {
    if (variaveisAusentes.length) {
      return res.status(503).json({ error: 'Ambiente não configurado.', variaveisAusentes });
    }
    next();
  });

  // Login do comprador: CNPJ do cliente + e-mail + senha
  app.post('/api/login', async (req: Request, res: Response) => {
    try {
      const doc = String(req.body?.cnpj || '').replace(/\D/g, '');
      const email = String(req.body?.email || req.body?.usuario || '').trim().toLowerCase();
      const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';
      if (!email || (doc.length !== 14 && doc.length !== 11)) {
        return res.status(400).json({ success: false, error: 'Informe o CNPJ (14 dígitos) e o e-mail.' });
      }

      // O mesmo e-mail pode existir em mais de uma empresa: vale a que liberou este cliente
      const [[u]] = await pool.query<any[]>(
        `SELECT u.id, u.nome, u.email, u.cargo, u.senha_hash, u.empresa_id, e.grupo_id, p.id AS pessoa_id
           FROM b2b_usuarios u
           JOIN sys_empresas e ON e.id = u.empresa_id AND e.ativo = 1
           JOIN b2b_usuarios_clientes uc ON uc.usuario_id = u.id
           JOIN cad_pessoas p ON p.id = uc.pessoa_id AND p.grupo_id = e.grupo_id AND p.cpf_cnpj = ?
                             AND p.ativo = 1 AND p.date_delete IS NULL AND p.b2b_liberado = 1
          WHERE LOWER(u.email) = ? AND u.ativo = 1
          LIMIT 1`,
        [doc, email],
      );
      if (!u) return res.status(401).json({ success: false, error: 'Usuário, CNPJ ou senha não conferem.' });

      let primeiroAcesso = false;
      if (!String(u.senha_hash || '').trim()) {
        // Primeiro acesso: a senha digitada passa a ser a senha do comprador
        if (senha.length < 6) {
          return res.status(400).json({ success: false, error: 'Primeiro acesso: crie uma senha com pelo menos 6 caracteres.' });
        }
        await pool.query('UPDATE b2b_usuarios SET senha_hash = ? WHERE id = ?', [bcrypt.hashSync(senha, 10), u.id]);
        primeiroAcesso = true;
      } else if (!bcrypt.compareSync(senha, u.senha_hash)) {
        return res.status(401).json({ success: false, error: 'Usuário, CNPJ ou senha não conferem.' });
      }

      const s = await sessao(req, res);
      s.usuarioId = Number(u.id);
      await s.save();

      const ctx = { empresaId: Number(u.empresa_id), grupoId: Number(u.grupo_id) };
      const [acessos] = await pool.query<any[]>('SELECT pessoa_id FROM b2b_usuarios_clientes WHERE usuario_id = ?', [u.id]);
      const clientes = await carregarClientes(ctx, acessos.map((a) => Number(a.pessoa_id)));
      const cliente = clientes.find((c) => c.id === String(u.pessoa_id))!;

      res.json({
        success: true,
        primeiroAcesso,
        message: primeiroAcesso ? 'Primeiro acesso: sua senha foi cadastrada.' : undefined,
        cliente,
        empresa: await carregarEmpresa(ctx.empresaId),
        usuario: {
          id: String(u.id),
          nome: u.nome,
          email: u.email,
          cargo: u.cargo || 'Comprador B2B',
          empresa_id: String(u.empresa_id),
          grupo_economico_id: cliente.grupo_economico_id,
        },
        clientesDoGrupo: clientes,
      });
    } catch (err) {
      responderErro(res, err);
    }
  });

  app.post('/api/logout', async (req: Request, res: Response) => {
    (await sessao(req, res)).destroy();
    res.json({ success: true });
  });

  // Daqui para baixo, só com sessão
  app.use('/api', exigirSessao);

  app.get('/api/db/status', async (_req: Request, res: Response) => {
    res.json(await checkDbHealth());
  });

  app.get('/api/empresas', async (req: Request, res: Response) => {
    try {
      res.json([await carregarEmpresa(ctxDe(req).empresaId)]);
    } catch (err) {
      responderErro(res, err);
    }
  });

  app.get('/api/clientes', async (req: Request, res: Response) => {
    try {
      const ctx = ctxDe(req);
      res.json(await carregarClientes(ctx, ctx.pessoas));
    } catch (err) {
      responderErro(res, err);
    }
  });

  app.get('/api/produtos', async (req: Request, res: Response) => {
    try {
      res.json(await carregarProdutos(ctxDe(req)));
    } catch (err) {
      responderErro(res, err);
    }
  });

  // Pedidos dos clientes liberados (ou de um deles, com ?cliente_id=)
  app.get('/api/pedidos', async (req: Request, res: Response) => {
    try {
      const ctx = ctxDe(req);
      const pessoas = req.query.cliente_id ? [clienteDe(ctx, req.query.cliente_id)] : ctx.pessoas;
      if (!pessoas.length) return res.json([]);

      const [pedidos] = await pool.query<any[]>(
        `SELECT bp.*, p.nome AS cliente_razao_social, p.cpf_cnpj AS cliente_cnpj
           FROM b2b_pedidos bp JOIN cad_pessoas p ON p.id = bp.pessoa_id
          WHERE bp.empresa_id = ? AND bp.pessoa_id IN (?)
          ORDER BY bp.id DESC`,
        [ctx.empresaId, pessoas],
      );
      const ids = pedidos.map((p) => p.id);
      const [itens] = ids.length
        ? await pool.query<any[]>('SELECT * FROM b2b_pedido_itens WHERE pedido_id IN (?) ORDER BY pedido_id, id', [ids])
        : [[] as any[]];
      const [historico] = ids.length
        ? await pool.query<any[]>('SELECT * FROM b2b_pedido_historico WHERE pedido_id IN (?) ORDER BY pedido_id, data_hora, id', [ids])
        : [[] as any[]];
      const itensPor = agruparPor(itens as any[], (i) => String(i.pedido_id));
      const histPor = agruparPor(historico as any[], (h) => String(h.pedido_id));

      res.json(
        pedidos.map((p) => ({
          id: String(p.id),
          empresa_id: String(p.empresa_id),
          cliente_id: String(p.pessoa_id),
          cliente_razao_social: p.cliente_razao_social,
          cliente_cnpj: formatarDoc(p.cliente_cnpj),
          numero_pedido: String(p.numero_pedido),
          status: p.status,
          condicao_pagamento: p.condicao_pagamento,
          tipo_frete: p.tipo_frete,
          transportadora_nome: p.transportadora_nome,
          valor_produtos: Number(p.valor_produtos),
          valor_frete: Number(p.valor_frete),
          valor_descontos: Number(p.valor_descontos),
          valor_total: Number(p.valor_total),
          limite_credito_momento: Number(p.limite_credito_momento),
          excedeu_limite: Boolean(p.excedeu_limite),
          chave_nfe: p.chave_nfe || undefined,
          codigo_rastreio: p.codigo_rastreio || undefined,
          observacoes: p.observacoes || undefined,
          data_emissao: p.data_emissao,
          data_previsao_entrega: p.data_previsao_entrega,
          itens: (itensPor.get(String(p.id)) || []).map((i) => ({
            id: String(i.id),
            produto_id: String(i.produto_id),
            sku: i.sku,
            descricao: i.descricao,
            unidade: i.unidade,
            quantidade: Number(i.quantidade),
            preco_tabela: Number(i.preco_tabela),
            desconto_aplicado_pct: Number(i.desconto_aplicado_pct),
            preco_praticado: Number(i.preco_praticado),
            valor_total: Number(i.valor_total),
          })),
          historico_status: (histPor.get(String(p.id)) || []).map((h) => ({
            id: String(h.id),
            pedido_id: String(h.pedido_id),
            status_anterior: h.status_anterior,
            status_novo: h.status_novo,
            autor_tipo: h.autor_tipo,
            autor_nome: h.autor_nome,
            motivo_justificativa: h.motivo_justificativa || undefined,
            detalhes: h.detalhes == null ? undefined : typeof h.detalhes === 'string' ? h.detalhes : JSON.stringify(h.detalhes),
            data_hora: h.data_hora,
          })),
        })),
      );
    } catch (err) {
      responderErro(res, err);
    }
  });

  // Novo pedido: preços, totais, frete e situação de crédito são recalculados aqui
  app.post('/api/pedidos', async (req: Request, res: Response) => {
    const ctx = ctxDe(req);
    const conn = await pool.getConnection();
    try {
      const b = req.body || {};
      const pessoaId = clienteDe(ctx, b.cliente_id);
      if (!ctx.podeEmitir.includes(pessoaId)) throw new ErroHttp(403, 'Usuário sem permissão para emitir pedido para este cliente.');

      // Quantidade por produto (repetidos somam)
      const qtdPor = new Map<number, number>();
      for (const it of Array.isArray(b.itens) ? b.itens : []) {
        const id = Number(it?.produto_id ?? it?.produto?.id);
        const qtd = Number(it?.quantidade);
        if (!id || !(qtd > 0)) throw new ErroHttp(400, 'Item do pedido com produto ou quantidade inválida.');
        qtdPor.set(id, (qtdPor.get(id) || 0) + qtd);
      }
      if (!qtdPor.size) throw new ErroHttp(400, 'O pedido não tem itens.');

      const tipoFrete = ['CIF', 'FOB_REDESPACHO', 'RETIRADA_FABRICA'].includes(b.tipo_frete) ? b.tipo_frete : 'CIF';
      const condicoes = await condicoesPagamento(ctx.empresaId, conn);
      const condicao = condicoes.includes(b.condicao_pagamento) ? b.condicao_pagamento : null;
      if (!condicao) throw new ErroHttp(400, 'Condição de pagamento não habilitada.');

      await conn.beginTransaction();

      const [[cli]] = await conn.query<any[]>(`SELECT p.id, ${COLUNAS_CONTEXTO} FROM cad_pessoas p WHERE p.id = ?`, [pessoaId]);
      const contexto = contextoDe(cli);
      const precos: ClientePreco = { listas_preco: listasDoCliente(await carregarListas(ctx.grupoId, conn), contexto), contexto_preco: contexto };

      const produtos = await carregarProdutos(ctx, [...qtdPor.keys()], conn);
      const itens = [...qtdPor].map(([id, qtd]) => {
        const p = produtos.find((x) => x.id === String(id));
        if (!p) throw new ErroHttp(400, `Produto ${id} não está disponível no portal.`);
        const passos = qtd / p.multiplo_venda;
        if (Math.abs(passos - Math.round(passos)) > 1e-9) {
          throw new ErroHttp(400, `${p.sku}: a quantidade deve ser múltipla de ${p.multiplo_venda}.`);
        }
        const { precoTabela, desconto, precoPraticado } = precoB2B(precos, p, qtd);
        return { p, qtd, precoTabela, desconto, precoPraticado, total: r2(precoPraticado * qtd) };
      });

      const valorProdutos = r2(itens.reduce((s, i) => s + i.total, 0));
      const valorDescontos = r2(itens.reduce((s, i) => s + (i.precoTabela - i.precoPraticado) * i.qtd, 0));
      const frete = freteDe(tipoFrete, valorProdutos);
      const valorTotal = r2(valorProdutos + frete.valor);

      const credito = await avaliarCredito(conn, pessoaId, valorTotal);
      const status = b.status === 'aberto' ? 'aberto' : credito.motivo ? 'bloqueado' : 'fechado';

      const [[seq]] = await conn.query<any[]>(
        'SELECT COALESCE(MAX(numero_pedido), 0) + 1 AS n FROM b2b_pedidos WHERE empresa_id = ? FOR UPDATE',
        [ctx.empresaId],
      );
      const [ins] = await conn.query<any>(
        `INSERT INTO b2b_pedidos (empresa_id, numero_pedido, pessoa_id, usuario_id, status, condicao_pagamento, tipo_frete,
            transportadora_nome, valor_produtos, valor_frete, valor_descontos, valor_total, limite_credito_momento,
            excedeu_limite, observacoes, obs_bloqueio, data_emissao, data_previsao_entrega)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), CURDATE() + INTERVAL ? DAY)`,
        [
          ctx.empresaId, seq.n, pessoaId, ctx.usuarioId, status, condicao, tipoFrete,
          tipoFrete === 'RETIRADA_FABRICA' ? 'Retirada na fábrica' : String(b.transportadora_nome || '').slice(0, 120) || null,
          valorProdutos, frete.valor, valorDescontos, valorTotal, credito.disponivel, credito.excedeu ? 1 : 0,
          String(b.observacoes || '').slice(0, 1000) || null, status === 'bloqueado' ? credito.motivo : null, frete.dias,
        ],
      );
      const pedidoId = Number(ins.insertId);

      await conn.query(
        `INSERT INTO b2b_pedido_itens (pedido_id, produto_id, sku, descricao, unidade, quantidade,
            preco_tabela, desconto_aplicado_pct, preco_praticado, valor_total) VALUES ?`,
        [itens.map((i) => [pedidoId, i.p.id, i.p.sku, String(i.p.descricao).slice(0, 200), i.p.unidade_medida, i.qtd,
          i.precoTabela, i.desconto, i.precoPraticado, i.total])],
      );

      await registrarHistorico(conn, pedidoId, null, 'aberto', 'cliente', ctx.nome, 'Pedido digitado no portal B2B');
      if (status !== 'aberto') {
        await registrarHistorico(conn, pedidoId, 'aberto', status, status === 'bloqueado' ? 'sistema' : 'cliente',
          status === 'bloqueado' ? 'Análise de crédito' : ctx.nome, status === 'bloqueado' ? credito.motivo : 'Pedido transmitido');
      }

      await conn.query('DELETE FROM b2b_carrinho_itens WHERE usuario_id = ? AND pessoa_id = ?', [ctx.usuarioId, pessoaId]);
      await conn.commit();

      res.status(201).json({
        success: true,
        pedido_id: String(pedidoId),
        numero_pedido: String(seq.n),
        status,
        excedeu_limite: credito.excedeu,
      });
    } catch (err) {
      await conn.rollback().catch(() => {});
      responderErro(res, err);
    } finally {
      conn.release();
    }
  });

  // Status pelo comprador: transmitir rascunho, cancelar antes da loja receber, confirmar entrega.
  // Faturamento vem do erp-vendas (nota autorizada), não daqui.
  app.patch('/api/pedidos/:id/status', async (req: Request, res: Response) => {
    const ctx = ctxDe(req);
    const conn = await pool.getConnection();
    try {
      const novo = String(req.body?.status_novo || '');
      await conn.beginTransaction();
      const [[ped]] = await conn.query<any[]>(
        'SELECT * FROM b2b_pedidos WHERE id = ? AND empresa_id = ? FOR UPDATE',
        [Number(req.params.id), ctx.empresaId],
      );
      if (!ped || !ctx.pessoas.includes(Number(ped.pessoa_id))) throw new ErroHttp(404, 'Pedido não encontrado.');

      const permitidas: Record<string, string[]> = {
        aberto: ['fechado', 'cancelado_cliente'],
        fechado: ['cancelado_cliente'],
        bloqueado: ['cancelado_cliente'],
        enviado: ['entregue'],
      };
      if (!permitidas[ped.status]?.includes(novo)) {
        throw new ErroHttp(400, `O pedido está "${ped.status}" e não pode passar para "${novo}" pelo portal.`);
      }
      if (novo === 'fechado' && !ctx.podeEmitir.includes(Number(ped.pessoa_id))) {
        throw new ErroHttp(403, 'Usuário sem permissão para emitir pedido para este cliente.');
      }
      if (novo === 'cancelado_cliente') {
        const [[re]] = await conn.query<any[]>('SELECT id FROM ven_requisicoes_externas WHERE b2b_pedido_id = ? LIMIT 1', [ped.id]);
        if (re) throw new ErroHttp(400, 'A loja já recebeu este pedido. Peça o cancelamento ao fornecedor.');
      }

      let status = novo;
      let motivo: string | null = req.body?.motivo_justificativa ? String(req.body.motivo_justificativa).slice(0, 500) : null;
      let autor = { tipo: 'cliente', nome: ctx.nome };
      if (novo === 'fechado') {
        // Transmitir um rascunho passa pela mesma análise de crédito da emissão
        const credito = await avaliarCredito(conn, Number(ped.pessoa_id), Number(ped.valor_total), Number(ped.id));
        if (credito.motivo) {
          status = 'bloqueado';
          motivo = credito.motivo;
          autor = { tipo: 'sistema', nome: 'Análise de crédito' };
        }
        await conn.query(
          'UPDATE b2b_pedidos SET limite_credito_momento = ?, excedeu_limite = ?, obs_bloqueio = ? WHERE id = ?',
          [credito.disponivel, credito.excedeu ? 1 : 0, status === 'bloqueado' ? credito.motivo : null, ped.id],
        );
      }

      await conn.query('UPDATE b2b_pedidos SET status = ? WHERE id = ?', [status, ped.id]);
      await registrarHistorico(conn, Number(ped.id), ped.status, status, autor.tipo, autor.nome, motivo);
      await conn.commit();
      res.json({ success: true, id: String(ped.id), status_anterior: ped.status, status_novo: status });
    } catch (err) {
      await conn.rollback().catch(() => {});
      responderErro(res, err);
    } finally {
      conn.release();
    }
  });

  // Parcelas a receber do cliente no financeiro do ERP: a liquidada com o valor original, a em aberto com o saldo
  app.get('/api/titulos', async (req: Request, res: Response) => {
    try {
      const ctx = ctxDe(req);
      const pessoas = req.query.cliente_id ? [clienteDe(ctx, req.query.cliente_id)] : ctx.pessoas;
      if (!pessoas.length) return res.json([]);
      const [rows] = await pool.query<any[]>(
        `SELECT r.id, ti.pessoa_id AS cliente_id, COALESCE(NULLIF(r.documento, ''), ti.numero_documento) AS descricao,
                CONCAT(r.numero, '/', r.total_parcelas) AS parcela, IF(r.status = 'quitada', r.valor_original, r.saldo) AS valor,
                ti.data_emissao, r.vencimento AS data_vencimento,
                (SELECT MAX(b.data_pagamento) FROM fin_receber_baixas b
                  WHERE b.parcela_id = r.id AND r.status = 'quitada' AND b.estornada_em IS NULL AND b.estorno_de_id IS NULL) AS data_recebimento,
                CASE WHEN r.status = 'quitada' THEN 'liquidado' WHEN ${SQL_VENCIDO} THEN 'vencido' ELSE 'aberto' END AS situacao
           FROM fin_receber_parcelas r JOIN fin_receber_titulos ti ON ti.id = r.titulo_id
          WHERE ti.pessoa_id IN (?) AND ${SQL_TITULO_CLIENTE} AND r.status IN ('aberta', 'parcial', 'quitada')
          ORDER BY r.vencimento`,
        [pessoas],
      );
      res.json(
        rows.map((t) => ({
          id: String(t.id),
          empresa_id: String(ctx.empresaId),
          cliente_id: String(t.cliente_id),
          pedido_numero: '',
          numero_documento: t.descricao || `CR-${t.id}`,
          parcela: t.parcela,
          valor: Number(t.valor),
          data_emissao: t.data_emissao,
          data_vencimento: t.data_vencimento,
          data_pagamento: t.data_recebimento || undefined,
          status: t.situacao,
        })),
      );
    } catch (err) {
      responderErro(res, err);
    }
  });

  // Carrinho persistido por comprador e cliente
  app.get('/api/carrinho', async (req: Request, res: Response) => {
    try {
      const ctx = ctxDe(req);
      const pessoaId = clienteDe(ctx, req.query.cliente_id);
      const [rows] = await pool.query<any[]>(
        'SELECT * FROM b2b_carrinho_itens WHERE usuario_id = ? AND pessoa_id = ? ORDER BY id',
        [ctx.usuarioId, pessoaId],
      );
      const produtos = await carregarProdutos(ctx, rows.map((r) => Number(r.produto_id)));
      res.json(
        rows
          .map((r) => ({ r, produto: produtos.find((p) => p.id === String(r.produto_id)) }))
          .filter((x) => x.produto) // produto despublicado sai do carrinho
          .map(({ r, produto }) => ({
            produto,
            quantidade: Number(r.quantidade),
            preco_unitario_tabela: Number(r.preco_unitario_tabela),
            desconto_volume_pct: Number(r.desconto_volume_pct),
            preco_unitario_liquido: Number(r.preco_unitario_liquido),
            subtotal: Number(r.subtotal),
          })),
      );
    } catch (err) {
      responderErro(res, err);
    }
  });

  app.put('/api/carrinho', async (req: Request, res: Response) => {
    const ctx = ctxDe(req);
    const conn = await pool.getConnection();
    try {
      const pessoaId = clienteDe(ctx, req.body?.cliente_id);
      const itens: any[] = Array.isArray(req.body?.itens) ? req.body.itens : [];
      await conn.beginTransaction();
      await conn.query('DELETE FROM b2b_carrinho_itens WHERE usuario_id = ? AND pessoa_id = ?', [ctx.usuarioId, pessoaId]);
      for (const it of itens) {
        const produtoId = Number(it?.produto_id ?? it?.produto?.id);
        const qtd = Number(it?.quantidade);
        if (!produtoId || !(qtd > 0)) continue;
        // O carrinho é só rascunho: os preços valem de novo na emissão do pedido
        await conn.query(
          `INSERT INTO b2b_carrinho_itens (usuario_id, pessoa_id, produto_id, quantidade, preco_unitario_tabela,
              desconto_volume_pct, preco_unitario_liquido, subtotal)
           SELECT ?, ?, p.id, ?, ?, ?, ?, ? FROM cad_produtos p WHERE p.id = ? AND p.grupo_id = ?
           ON DUPLICATE KEY UPDATE quantidade = VALUES(quantidade), preco_unitario_tabela = VALUES(preco_unitario_tabela),
              desconto_volume_pct = VALUES(desconto_volume_pct), preco_unitario_liquido = VALUES(preco_unitario_liquido),
              subtotal = VALUES(subtotal)`,
          [ctx.usuarioId, pessoaId, qtd, Number(it.preco_unitario_tabela) || 0, Number(it.desconto_volume_pct) || 0,
            Number(it.preco_unitario_liquido) || 0, r2(Number(it.subtotal) || 0), produtoId, ctx.grupoId],
        );
      }
      await conn.commit();
      res.json({ success: true, count: itens.length });
    } catch (err) {
      await conn.rollback().catch(() => {});
      responderErro(res, err);
    } finally {
      conn.release();
    }
  });

  app.delete('/api/carrinho', async (req: Request, res: Response) => {
    try {
      const ctx = ctxDe(req);
      const pessoaId = clienteDe(ctx, req.query.cliente_id);
      await pool.query('DELETE FROM b2b_carrinho_itens WHERE usuario_id = ? AND pessoa_id = ?', [ctx.usuarioId, pessoaId]);
      res.json({ success: true });
    } catch (err) {
      responderErro(res, err);
    }
  });

  return app;
}
