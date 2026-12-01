import type { ListaPreco } from './lib/precos';
import type { ContextoCliente } from './lib/precoB2B';

export type StatusPedido =
  | 'aberto'
  | 'fechado'
  | 'bloqueado'
  | 'faturado'
  | 'enviado'
  | 'entregue'
  | 'cancelado_cliente'
  | 'cancelado_loja';

export interface EmpresaTenant {
  id: string;
  uuid?: string;
  razao_social: string;
  nome_fantasia: string;
  cnpj: string;
  segmento: string;
  cidade_uf: string;
  logo?: string;
}

export interface ClienteB2B {
  id: string;
  empresa_id: string;
  grupo_economico_id: string;
  tipo_unidade: 'matriz' | 'filial';
  razao_social: string;
  nome_fantasia: string;
  cnpj: string; // formato limpo ou formatado
  inscricao_estadual: string;
  cidade: string;
  uf: string;
  endereco: string;
  cep: string;
  endereco_logradouro?: string;
  endereco_numero?: string;
  endereco_bairro?: string;
  endereco_cidade?: string;
  endereco_uf?: string;
  endereco_cep?: string;
  status_credito?: 'aprovado' | 'em_analise' | 'suspenso' | 'bloqueado';
  ativo?: boolean | number;
  limite_credito_total: number;
  limite_credito_utilizado: number;
  /** Listas de preço do erp-estoque que valem para o cliente, e o contexto dele (src/lib/precoB2B.ts) */
  listas_preco: ListaPreco[];
  contexto_preco: ContextoCliente;
  condicoes_pagamento_habilitadas: string[];
  titulos_vencidos_count: number;
  titulos_vencidos_total: number;
}

export interface RegraDescontoVolume {
  qtd_minima: number;
  desconto_percentual: number;
}

export interface ProdutoB2B {
  id: string;
  empresa_id: string;
  sku: string;
  ean: string;
  descricao: string;
  categoria: string;
  aplicacao: string;
  unidade_medida: 'UN' | 'CX' | 'PC' | 'KG';
  multiplo_venda: number;
  estoque_disponivel: number;
  estoque_minimo: number;
  preco_base: number;
  categoria_id?: number | null;
  marca_id?: number | null;
  imagem_url: string;
  foto1?: string | null;
  foto2?: string | null;
  foto3?: string | null;
  foto4?: string | null;
  regras_volume: RegraDescontoVolume[];
  status_estoque: 'pronta_entrega' | 'sob_encomenda' | 'baixo_estoque';
  ncm: string;
}

export interface ItemCarrinho {
  produto: ProdutoB2B;
  quantidade: number;
  preco_unitario_tabela: number;
  desconto_volume_pct: number;
  preco_unitario_liquido: number;
  subtotal: number;
}

export interface PedidoItemHistorico {
  id: string;
  pedido_id: string;
  status_anterior: StatusPedido | null;
  status_novo: StatusPedido;
  data_hora: string;
  autor_nome: string;
  autor_tipo: 'cliente' | 'sistema' | 'financeiro' | 'logistica' | 'gestor_loja';
  motivo_justificativa?: string;
  detalhes?: string;
}

export interface PedidoItem {
  id: string;
  produto_id: string;
  sku: string;
  descricao: string;
  unidade: string;
  quantidade: number;
  preco_tabela: number;
  desconto_aplicado_pct: number;
  preco_praticado: number;
  valor_total: number;
}

export interface PedidoB2B {
  id: string;
  empresa_id: string;
  cliente_id: string;
  numero_pedido: string;
  data_emissao: string;
  data_previsao_entrega: string;
  status: StatusPedido;
  condicao_pagamento: string;
  tipo_frete: 'CIF' | 'FOB_REDESPACHO' | 'RETIRADA_FABRICA';
  transportadora_nome: string;
  valor_produtos: number;
  valor_frete: number;
  valor_descontos: number;
  valor_total: number;
  itens: PedidoItem[];
  historico_status: PedidoItemHistorico[];
  chave_nfe?: string;
  codigo_rastreio?: string;
  observacoes?: string;
  limite_credito_momento: number;
  excedeu_limite: boolean;
  create_at?: string;
  updated_at?: string;
}

export interface GrupoEconomico {
  id: string;
  empresa_id: string;
  codigo_grupo: string;
  nome_grupo: string;
  created_at: string;
  update_at?: string;
}

export interface UsuarioClienteAcesso {
  usuario_id: string;
  cliente_id: string;
  pode_emitir_pedido: boolean | number;
  pode_aprovar_orcamento: boolean | number;
  created_at: string;
}

export interface TituloFinanceiro {
  id: string;
  empresa_id: string;
  cliente_id: string;
  pedido_numero: string;
  numero_documento: string;
  parcela: string;
  valor: number;
  data_emissao: string;
  data_vencimento: string;
  data_pagamento?: string;
  status: 'aberto' | 'vencido' | 'liquidado';
  linha_digitavel?: string;
}

export interface CurvaABCItem {
  sku: string;
  descricao: string;
  categoria: string;
  quantidade_comprada_6m: number;
  valor_total_faturado: number;
  participacao_acumulada_pct: number;
  classe: 'A' | 'B' | 'C';
}

export interface UsuarioAutenticado {
  id: string;
  empresa_id?: string;
  nome: string;
  email: string;
  cargo: string;
  grupo_economico_id: string;
  cliente_ativo_id: string;
  clientes_autorizados: ClienteB2B[];
}

export interface DbConnectionStatus {
  connected: boolean;
  latencyMs: number;
  version?: string;
  database?: string;
  host?: string;
  port?: number;
  user?: string;
  error?: string;
  tableCounts?: Record<string, number>;
}

