import { CAMPOS_CRITERIO, resolverPreco, type ContextoVenda, type ListaPreco } from './precos.js';

/**
 * Preço do item no portal, igual no front (catálogo, carrinho) e no servidor (fechamento do pedido):
 *   preço base (promoção ou preço de venda) -> lista de preço do erp-estoque -> desconto por volume do produto.
 * Lista com faixa de valor do pedido ou de prazo médio não vale no portal (o contexto não leva esses dados).
 */

/** Contexto fixo do cliente; quantidade e data entram no cálculo */
export type ContextoCliente = Omit<ContextoVenda, 'quantidade' | 'data'>;

export interface ClientePreco {
  listas_preco: ListaPreco[];
  contexto_preco: ContextoCliente;
}

export interface ProdutoPrecoB2B {
  id: string | number;
  preco_base: number;
  categoria_id?: number | null;
  marca_id?: number | null;
  regras_volume: { qtd_minima: number; desconto_percentual: number }[];
}

/** Hoje no horário de Brasília (aaaa-mm-dd), para a vigência das listas */
export const hojeBrasilia = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

/** Listas cujos critérios (cliente, tipo, cidade, canal…) batem com o cliente: só essas vão para o navegador */
export const listasDoCliente = (listas: ListaPreco[], c: ContextoCliente) =>
  listas.filter((l) =>
    CAMPOS_CRITERIO.every((k) => {
      const valores = l.criterios[k];
      const v = c[k];
      return !valores?.length || (v != null && v !== '' && valores.map(String).includes(String(v)));
    }),
  );

/** Maior desconto por volume que a quantidade atinge */
export const descontoVolume = (p: Pick<ProdutoPrecoB2B, 'regras_volume'>, qtd: number) =>
  p.regras_volume.reduce((maior, r) => (qtd >= r.qtd_minima && r.desconto_percentual > maior ? r.desconto_percentual : maior), 0);

export function precoB2B(cliente: ClientePreco, produto: ProdutoPrecoB2B, quantidade: number) {
  const r = resolverPreco(
    cliente.listas_preco,
    { ...cliente.contexto_preco, data: hojeBrasilia(), quantidade },
    { id: Number(produto.id), categoriaId: produto.categoria_id ?? null, marcaId: produto.marca_id ?? null, precoBase: produto.preco_base },
  );
  const desconto = descontoVolume(produto, quantidade);
  return {
    /** Preço da lista para o cliente (ou o base, sem lista) */
    precoTabela: r.preco,
    lista: r.lista?.nome ?? null,
    desconto,
    precoPraticado: Math.round(r.preco * (1 - desconto / 100) * 10000) / 10000,
  };
}
