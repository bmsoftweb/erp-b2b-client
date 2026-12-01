// Conferência do preço do portal: npx tsx src/lib/precoB2B.teste.ts (listas iguais às de demonstração do banco)
import assert from 'node:assert/strict';
import { precoB2B, listasDoCliente } from './precoB2B.js';
import type { ListaPreco } from './precos.js';

const L = (id: number, nome: string, prioridade: number, ajuste: number | null, criterios: any = {}, itens: any[] = [], qtdMin: number | null = null): ListaPreco =>
  ({ id, nome, prioridade, ativo: true, ajustePercentual: ajuste, criterios, itens, qtdMin });
const listas = [
  L(1, 'Promoção da semana', 5, null, {}, [{ escopo: 'produto', escopoId: 54, tipo: 'preco', valor: 7.99 }]),
  L(2, 'Revenda', 10, -12, { tipo_cliente: ['2'] }),
  L(3, 'Bares e restaurantes', 15, -3, { tipo_cliente: ['3'] }, [{ escopo: 'marca', escopoId: 6, tipo: 'percentual', valor: -10 }]),
  L(4, 'Atacado 24+', 20, -8, {}, [{ escopo: 'categoria', escopoId: 9, tipo: 'percentual', valor: -10 }], 24),
  L(5, 'Interior - frete', 30, 4, { regiao: ['3'] }),
];
const cli = (ctx: any) => {
  const contexto_preco = { canal: 'B2B', ...ctx };
  return { contexto_preco, listas_preco: listasDoCliente(listas, contexto_preco) };
};
const prod = { id: 1, preco_base: 10, categoria_id: 9, marca_id: 6, regras_volume: [{ qtd_minima: 12, desconto_percentual: 5 }] };

// Revenda (tipo 2): só as listas sem critério + a Revenda vão para o navegador
const revenda = cli({ cliente: 1, tipo_cliente: 2 });
assert.deepEqual(revenda.listas_preco.map((l) => l.id), [1, 2, 4]);
assert.deepEqual(precoB2B(revenda, prod, 1), { precoTabela: 8.8, lista: 'Revenda', desconto: 0, precoPraticado: 8.8 });
assert.equal(precoB2B(revenda, prod, 12).precoPraticado, 8.36); // 8,80 - 5% por volume
// Sem tipo: 1 un = base; 24 un = Atacado, regra da categoria (-10%) -> 9,00, e -5% por volume -> 8,55
const comum = cli({ cliente: 2 });
assert.equal(precoB2B(comum, prod, 1).precoTabela, 10);
assert.deepEqual(precoB2B(comum, prod, 24), { precoTabela: 9, lista: 'Atacado 24+', desconto: 5, precoPraticado: 8.55 });
// Bar (tipo 3): regra da marca -10% -> 9,00; o produto 54 tem preço fixo na promoção (prioridade 5)
const bar = cli({ cliente: 3, tipo_cliente: 3 });
assert.equal(precoB2B(bar, prod, 1).precoTabela, 9);
assert.equal(precoB2B(bar, { ...prod, id: 54 }, 1).precoTabela, 7.99);
// Lista só do canal Balcão não vale no portal
assert.equal(listasDoCliente([L(9, 'Balcão', 1, -50, { canal: ['Balcão'] })], { canal: 'B2B' }).length, 0);
console.log('ok: preços do B2B');
