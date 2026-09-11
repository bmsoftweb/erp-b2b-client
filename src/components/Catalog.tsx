import React, { useState, useMemo } from 'react';
import {
  Search,
  LayoutGrid,
  List,
  Filter,
  Plus,
  Minus,
  ShoppingCart,
  CheckCircle,
  Clock,
  AlertTriangle,
  Layers,
  Sparkles,
  ChevronDown,
  Image as ImageIcon,
  Images,
  Eye,
  Package,
} from 'lucide-react';
import { ProdutoB2B, ClienteB2B, ItemCarrinho } from '../types';
import { formatCurrencyBRL } from '../utils/formatters';
import { normalizeProductImage, countValidPhotos } from '../utils/productImages';
import { ProductGalleryModal } from './ProductGalleryModal';

interface CatalogProps {
  produtos: ProdutoB2B[];
  cliente: ClienteB2B;
  onAddToCart: (produto: ProdutoB2B, quantidade: number) => void;
  carrinho?: ItemCarrinho[];
}

export const Catalog: React.FC<CatalogProps> = ({ produtos, cliente, onAddToCart, carrinho = [] }) => {
  // Padrão de apresentação dos produtos como Grade (cards)
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoria, setSelectedCategoria] = useState<string>('todas');
  const [selectedEstoque, setSelectedEstoque] = useState<string>('todos');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);
  const [selectedProductForGallery, setSelectedProductForGallery] = useState<ProdutoB2B | null>(null);

  // Mapeamento em O(1) dos produtos que já estão no carrinho
  const cartItemsMap = useMemo(() => {
    const map = new Map<string, ItemCarrinho>();
    if (carrinho) {
      for (const item of carrinho) {
        map.set(item.produto.id, item);
      }
    }
    return map;
  }, [carrinho]);

  // Extrair categorias únicas
  const categorias = useMemo(() => {
    const set = new Set(produtos.map((p) => p.categoria));
    return ['todas', ...Array.from(set)];
  }, [produtos]);

  // Preço calculado considerando a tabela do cliente
  const getPrecoCliente = (produto: ProdutoB2B) => {
    const descontoTabela = cliente.desconto_padrao_pct || 0;
    return produto.preco_base * (1 - descontoTabela / 100);
  };

  // Calcular desconto por volume dado uma quantidade
  const getDescontoVolume = (produto: ProdutoB2B, qtd: number) => {
    let maiorDesconto = 0;
    for (const regra of produto.regras_volume) {
      if (qtd >= regra.qtd_minima && regra.desconto_percentual > maiorDesconto) {
        maiorDesconto = regra.desconto_percentual;
      }
    }
    return maiorDesconto;
  };

  // Preço final unitário com volume
  const getPrecoFinalUnitario = (produto: ProdutoB2B, qtd: number) => {
    const precoTabela = getPrecoCliente(produto);
    const descVol = getDescontoVolume(produto, qtd);
    return precoTabela * (1 - descVol / 100);
  };

  // Filtros aplicados
  const produtosFiltrados = useMemo(() => {
    return produtos.filter((prod) => {
      const matchSearch =
        prod.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
        prod.ean.toLowerCase().includes(searchQuery.toLowerCase()) ||
        prod.descricao.toLowerCase().includes(searchQuery.toLowerCase()) ||
        prod.aplicacao.toLowerCase().includes(searchQuery.toLowerCase());

      const matchCat =
        selectedCategoria === 'todas' || prod.categoria === selectedCategoria;

      const matchEstoque =
        selectedEstoque === 'todos' || prod.status_estoque === selectedEstoque;

      return matchSearch && matchCat && matchEstoque;
    });
  }, [produtos, searchQuery, selectedCategoria, selectedEstoque]);

  const handleQtyChange = (prodId: string, delta: number, multiplo: number) => {
    setQuantities((prev) => {
      const current = prev[prodId] || multiplo;
      const next = Math.max(multiplo, current + delta * multiplo);
      return { ...prev, [prodId]: next };
    });
  };

  const handleDirectInput = (prodId: string, val: string, multiplo: number) => {
    const num = parseInt(val, 10);
    if (isNaN(num) || num < multiplo) {
      setQuantities((prev) => ({ ...prev, [prodId]: multiplo }));
    } else {
      setQuantities((prev) => ({ ...prev, [prodId]: num }));
    }
  };

  const handleAdd = (produto: ProdutoB2B) => {
    const qty = quantities[produto.id] || produto.multiplo_venda || 1;
    onAddToCart(produto, qty);
    setAddedFeedback(produto.id);
    setTimeout(() => {
      setAddedFeedback(null);
    }, 1800);
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Banner de Tabela de Preço Ativa do Cliente */}
      <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white rounded-2xl p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider bg-blue-800 text-blue-200 px-2.5 py-0.5 rounded-full border border-blue-700">
              Política Comercial B2B
            </span>
            <span className="text-xs text-blue-200 font-mono">
              CNPJ: {cliente.cnpj}
            </span>
          </div>
          <h2 className="text-lg font-bold mt-1">{cliente.tabela_nome}</h2>
          <p className="text-xs text-blue-200 mt-0.5">
            Preços com aplicação direta do desconto contratual de{' '}
            <strong className="text-white">{cliente.desconto_padrao_pct}%</strong> + bonificação progressiva por escala de volume.
          </p>
        </div>

        <div className="flex items-center gap-3 bg-blue-950/60 border border-blue-700/60 rounded-xl px-4 py-2.5">
          <div className="text-right">
            <span className="text-[11px] text-blue-300 block">Limite de Crédito Disponível</span>
            <span className="text-base font-bold text-emerald-300">
              {formatCurrencyBRL(
                Math.max(0, cliente.limite_credito_total - cliente.limite_credito_utilizado)
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Barra de Filtros e Modos de Visualização */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Busca rápida por SKU / EAN / Descrição */}
          <div className="relative flex-1 min-w-[280px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3 pointer-events-none" />
            <input
              id="input-busca-catalogo"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por SKU, EAN (Código de Barras), Descrição ou Aplicação..."
              className="w-full text-sm bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl pl-10 pr-4 py-2 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
            />
          </div>

          {/* Toggle de Visualização (Grid vs Lista Compacta) */}
          <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl border border-stone-200 dark:border-stone-700">
            <button
              id="btn-view-grid"
              onClick={() => setViewMode('grid')}
              title="Modo Grade com Fotos e Detalhes"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-stone-900 text-blue-700 dark:text-blue-400 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>Grade (Cards)</span>
            </button>
            <button
              id="btn-view-table"
              onClick={() => setViewMode('table')}
              title="Modo Lista Compacta (Foco em Agilidade de Compra B2B)"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-stone-900 text-blue-700 dark:text-blue-400 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
              }`}
            >
              <List className="w-4 h-4" />
              <span>Lista Compacta B2B</span>
            </button>
          </div>
        </div>

        {/* Linha 2 de Filtros: Categorias e Estoque */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-stone-100 dark:border-stone-800 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-stone-500">Categoria:</span>
            <select
              id="select-categoria"
              value={selectedCategoria}
              onChange={(e) => setSelectedCategoria(e.target.value)}
              className="bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg px-2.5 py-1 text-stone-800 dark:text-stone-200 focus:outline-hidden"
            >
              {categorias.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'todas' ? 'Todas as Categorias' : cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-semibold text-stone-500">Disponibilidade:</span>
            <select
              id="select-disponibilidade"
              value={selectedEstoque}
              onChange={(e) => setSelectedEstoque(e.target.value)}
              className="bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg px-2.5 py-1 text-stone-800 dark:text-stone-200 focus:outline-hidden"
            >
              <option value="todos">Todos os Estoques</option>
              <option value="pronta_entrega">Pronta Entrega</option>
              <option value="baixo_estoque">Estoque Baixo</option>
              <option value="sob_encomenda">Sob Encomenda</option>
            </select>
          </div>

          <span className="text-stone-400 ml-auto">
            Exibindo <strong>{produtosFiltrados.length}</strong> itens cadastrados
          </span>
        </div>
      </div>

      {/* Modo Alternativo: Lista Compacta (Table) */}
      {viewMode === 'table' ? (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 uppercase tracking-wider font-semibold border-b border-stone-200 dark:border-stone-700">
                <tr>
                  <th className="py-3 px-3 text-center w-14">Foto</th>
                  <th className="py-3 px-4">SKU / EAN</th>
                  <th className="py-3 px-4">Descrição & Aplicação</th>
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4">Estoque</th>
                  <th className="py-3 px-4">Preço Tabela</th>
                  <th className="py-3 px-4">Desconto Volume</th>
                  <th className="py-3 px-4">Qtd Compra</th>
                  <th className="py-3 px-4 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                {produtosFiltrados.map((prod) => {
                  const currentQty = quantities[prod.id] || prod.multiplo_venda || 1;
                  const precoTab = getPrecoCliente(prod);
                  const descVol = getDescontoVolume(prod, currentQty);
                  const precoLiq = getPrecoFinalUnitario(prod, currentQty);
                  const isAdded = addedFeedback === prod.id;
                  const foto1Url = normalizeProductImage(prod.foto1) || normalizeProductImage(prod.imagem_url);
                  const totalFotos = countValidPhotos(prod);
                  const itemNoCarrinho = cartItemsMap.get(prod.id);
                  const estaNoCarrinho = Boolean(itemNoCarrinho);

                  return (
                    <tr
                      key={prod.id}
                      className={`hover:bg-stone-50 dark:hover:bg-stone-800/40 transition-colors ${
                        estaNoCarrinho ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                      }`}
                    >
                      {/* Foto Miniatura Clicável */}
                      <td className="py-2.5 px-3 align-middle text-center">
                        <button
                          onClick={() => setSelectedProductForGallery(prod)}
                          title="Clique para ver fotos na galeria"
                          className={`w-11 h-11 rounded-xl bg-stone-100 dark:bg-stone-800 border ${
                            estaNoCarrinho
                              ? 'border-emerald-500 ring-2 ring-emerald-500/30'
                              : 'border-stone-200 dark:border-stone-700'
                          } overflow-hidden flex items-center justify-center hover:border-blue-500 hover:ring-2 hover:ring-blue-500/20 transition-all cursor-pointer mx-auto relative group shadow-2xs`}
                        >
                          {foto1Url ? (
                            <img
                              src={foto1Url}
                              alt={prod.descricao}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain p-1 group-hover:scale-110 transition-transform"
                            />
                          ) : (
                            <Package className="w-5 h-5 text-stone-400 group-hover:text-blue-600 transition-colors" />
                          )}
                          {totalFotos > 0 && (
                            <span className="absolute bottom-0 right-0 bg-blue-600 text-white text-[8px] font-bold px-1 rounded-tl">
                              {totalFotos}
                            </span>
                          )}
                        </button>
                      </td>

                      {/* SKU / EAN */}
                      <td className="py-3 px-4 align-middle">
                        <div className="font-mono font-bold text-blue-700 dark:text-blue-400">
                          {prod.sku}
                        </div>
                        <div className="font-mono text-[10px] text-stone-400">
                          EAN: {prod.ean || 'N/D'}
                        </div>
                      </td>

                      {/* Descrição & Aplicação */}
                      <td className="py-3 px-4 align-middle max-w-sm">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            onClick={() => setSelectedProductForGallery(prod)}
                            className="font-semibold text-stone-900 dark:text-stone-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                          >
                            {prod.descricao}
                          </span>
                          {estaNoCarrinho && (
                            <span
                              id={`badge-tabela-carrinho-${prod.id}`}
                              className="inline-flex items-center gap-1 bg-emerald-600 text-white font-black text-[9px] tracking-wider uppercase px-2 py-0.5 rounded-md shadow-2xs border border-emerald-500 shrink-0"
                            >
                              <ShoppingCart className="w-2.5 h-2.5 stroke-[2.5]" />
                              <span>ESTÁ NO CARRINHO</span>
                              {itemNoCarrinho && itemNoCarrinho.quantidade > 0 && (
                                <span className="bg-emerald-800 text-emerald-100 font-mono text-[8px] px-1 rounded">
                                  {itemNoCarrinho.quantidade} {prod.unidade_medida}
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500 truncate mt-0.5" title={prod.aplicacao}>
                          Aplicação: {prod.aplicacao}
                        </div>
                      </td>

                      {/* Categoria */}
                      <td className="py-3 px-4 align-middle">
                        <span className="bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 px-2 py-0.5 rounded text-[11px]">
                          {prod.categoria}
                        </span>
                      </td>

                      {/* Estoque */}
                      <td className="py-3 px-4 align-middle">
                        <div className="flex items-center gap-1.5">
                          {prod.status_estoque === 'pronta_entrega' && (
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          )}
                          {prod.status_estoque === 'baixo_estoque' && (
                            <span className="w-2 h-2 rounded-full bg-amber-500" />
                          )}
                          {prod.status_estoque === 'sob_encomenda' && (
                            <span className="w-2 h-2 rounded-full bg-blue-500" />
                          )}
                          <span className="font-medium text-stone-700 dark:text-stone-300">
                            {prod.estoque_disponivel} {prod.unidade_medida}
                          </span>
                        </div>
                        <span className="text-[10px] text-stone-400 block capitalize">
                          {prod.status_estoque.replace('_', ' ')}
                        </span>
                      </td>

                      {/* Preço de Tabela */}
                      <td className="py-3 px-4 align-middle">
                        {cliente.desconto_padrao_pct > 0 && (
                          <span className="text-[10px] text-stone-400 line-through block">
                            {formatCurrencyBRL(prod.preco_base)}
                          </span>
                        )}
                        <span className="font-bold text-stone-900 dark:text-stone-100">
                          {formatCurrencyBRL(precoTab)}
                        </span>
                        <span className="text-[10px] text-stone-400 block">
                          /{prod.unidade_medida}
                        </span>
                      </td>

                      {/* Desconto por Volume */}
                      <td className="py-3 px-4 align-middle">
                        {prod.regras_volume.length > 0 ? (
                          <div>
                            {descVol > 0 ? (
                              <span className="bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold px-2 py-0.5 rounded text-[10px]">
                                -{descVol}% aplicado ({formatCurrencyBRL(precoLiq)})
                              </span>
                            ) : (
                              <span className="text-[11px] text-stone-500">
                                A partir de {prod.regras_volume[0].qtd_minima} un: -{prod.regras_volume[0].desconto_percentual}%
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-stone-400">—</span>
                        )}
                      </td>

                      {/* Seletor de Quantidade */}
                      <td className="py-3 px-4 align-middle">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleQtyChange(prod.id, -1, prod.multiplo_venda)}
                            className="w-7 h-7 rounded border border-stone-300 dark:border-stone-700 flex items-center justify-center hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            value={currentQty}
                            onChange={(e) =>
                              handleDirectInput(prod.id, e.target.value, prod.multiplo_venda)
                            }
                            step={prod.multiplo_venda}
                            className="w-14 text-center font-bold font-mono text-xs bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded py-1 text-stone-900 dark:text-stone-100 focus:outline-hidden"
                          />
                          <button
                            onClick={() => handleQtyChange(prod.id, 1, prod.multiplo_venda)}
                            className="w-7 h-7 rounded border border-stone-300 dark:border-stone-700 flex items-center justify-center hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        {prod.multiplo_venda > 1 && (
                          <span className="text-[10px] text-stone-400 block mt-0.5">
                            Múltiplo de {prod.multiplo_venda}
                          </span>
                        )}
                      </td>

                      {/* Botão de Ação */}
                      <td className="py-3 px-4 align-middle text-right">
                        <button
                          onClick={() => handleAdd(prod)}
                          className={`px-3 py-1.5 rounded-lg font-semibold text-xs transition-all shadow-xs flex items-center gap-1.5 ml-auto cursor-pointer ${
                            isAdded
                              ? 'bg-emerald-600 text-white'
                              : estaNoCarrinho
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-blue-700 hover:bg-blue-800 text-white'
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <CheckCircle className="w-3.5 h-3.5" />
                              <span>Adicionado!</span>
                            </>
                          ) : estaNoCarrinho ? (
                            <>
                              <ShoppingCart className="w-3.5 h-3.5" />
                              <span>+ Adicionar</span>
                            </>
                          ) : (
                            <>
                              <ShoppingCart className="w-3.5 h-3.5" />
                              <span>Comprar</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Modo Padrão: Grade (Cards) com Foto 1 e Abertura de Galeria ao Clicar */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {produtosFiltrados.map((prod) => {
            const currentQty = quantities[prod.id] || prod.multiplo_venda || 1;
            const precoTab = getPrecoCliente(prod);
            const descVol = getDescontoVolume(prod, currentQty);
            const precoLiq = getPrecoFinalUnitario(prod, currentQty);
            const isAdded = addedFeedback === prod.id;
            const foto1Url = normalizeProductImage(prod.foto1) || normalizeProductImage(prod.imagem_url);
            const totalFotos = countValidPhotos(prod);
            const itemNoCarrinho = cartItemsMap.get(prod.id);
            const estaNoCarrinho = Boolean(itemNoCarrinho);

            return (
              <div
                key={prod.id}
                onClick={() => setSelectedProductForGallery(prod)}
                className={`bg-white dark:bg-stone-900 border ${
                  estaNoCarrinho
                    ? 'border-emerald-500 dark:border-emerald-500 ring-2 ring-emerald-500/20 shadow-md shadow-emerald-500/5'
                    : 'border-stone-200 dark:border-stone-800'
                } rounded-2xl p-4 shadow-xs flex flex-col justify-between hover:border-blue-500 dark:hover:border-blue-500 hover:shadow-md transition-all cursor-pointer group relative`}
              >
                <div>
                  {/* Header do Card */}
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 px-2 py-0.5 rounded-md shrink-0">
                        {prod.sku}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                        prod.status_estoque === 'pronta_entrega'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : prod.status_estoque === 'baixo_estoque'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                      }`}
                    >
                      {prod.status_estoque.replace('_', ' ')}
                    </span>
                  </div>

                  {/* Foto 1 do Produto em Destaque no Card */}
                  <div className="relative aspect-4/3 w-full bg-stone-50 dark:bg-stone-800/40 rounded-xl overflow-hidden border border-stone-200/60 dark:border-stone-700/60 mb-3 flex items-center justify-center group-hover:border-blue-300 dark:group-hover:border-blue-700 transition-colors">
                    {/* Badge ESTÁ NO CARRINHO sobre a foto */}
                    {estaNoCarrinho && (
                      <div
                        id={`badge-grade-carrinho-${prod.id}`}
                        className="absolute top-2 left-2 z-10 flex items-center gap-1.5 bg-emerald-600 text-white font-black text-[10px] tracking-wider uppercase px-2.5 py-1 rounded-lg shadow-md border border-emerald-500 backdrop-blur-xs"
                      >
                        <ShoppingCart className="w-3 h-3 stroke-[2.5]" />
                        <span>ESTÁ NO CARRINHO</span>
                        {itemNoCarrinho && itemNoCarrinho.quantidade > 0 && (
                          <span className="bg-emerald-800 text-emerald-100 font-mono text-[9px] px-1.5 py-0.2 rounded ml-0.5">
                            {itemNoCarrinho.quantidade} {prod.unidade_medida}
                          </span>
                        )}
                      </div>
                    )}

                    {foto1Url ? (
                      <img
                        src={foto1Url}
                        alt={prod.descricao}
                        referrerPolicy="no-referrer"
                        className="max-h-full max-w-full object-contain p-2 group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-stone-300 dark:text-stone-600 p-4 text-center">
                        <Package className="w-10 h-10 stroke-1 mb-1 text-stone-400 group-hover:text-blue-500 transition-colors" />
                        <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                          Clique para ver fotos
                        </span>
                      </div>
                    )}

                    {/* Tag com contagem de fotos */}
                    <div className="absolute bottom-2 right-2 flex items-center gap-1 bg-stone-900/80 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded-md shadow-xs transition-transform group-hover:scale-105">
                      <Images className="w-3 h-3 text-blue-400" />
                      <span>{totalFotos > 0 ? `${totalFotos} foto(s)` : 'Galeria'}</span>
                    </div>

                    {/* Hover Hint de Galeria */}
                    <div className="absolute inset-0 bg-blue-950/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                      <span className="bg-white/95 dark:bg-stone-900/95 text-stone-900 dark:text-white text-xs font-bold px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1.5 transform -translate-y-1 group-hover:translate-y-0 transition-all">
                        <Eye className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Ver 4 Fotos</span>
                      </span>
                    </div>
                  </div>

                  {/* Título & Descrição */}
                  <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 line-clamp-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    {prod.descricao}
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 line-clamp-2 mt-1">
                    {prod.aplicacao}
                  </p>

                  <div className="mt-3 py-2 border-y border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs">
                    <span className="text-stone-400">EAN: {prod.ean || 'N/D'}</span>
                    <span className="font-semibold text-stone-700 dark:text-stone-300">
                      Disp: {prod.estoque_disponivel} {prod.unidade_medida}
                    </span>
                  </div>

                  {/* Tabela de Volume Mini */}
                  {prod.regras_volume.length > 0 && (
                    <div className="mt-2.5 bg-stone-50 dark:bg-stone-800/50 p-2 rounded-lg text-[11px] space-y-1 border border-stone-100 dark:border-stone-800">
                      <span className="font-semibold text-stone-600 dark:text-stone-400 block">
                        Escala de Desconto por Volume:
                      </span>
                      {prod.regras_volume.map((r) => (
                        <div key={r.qtd_minima} className="flex justify-between text-stone-500">
                          <span>A partir de {r.qtd_minima} {prod.unidade_medida}:</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            -{r.desconto_percentual}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer do Card com Preço e Ação */}
                <div
                  className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-800"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-baseline justify-between mb-3">
                    <div>
                      <span className="text-[11px] text-stone-400 block">Preço Líquido B2B:</span>
                      <span className="text-lg font-black text-blue-700 dark:text-blue-400 font-mono">
                        {formatCurrencyBRL(precoLiq)}
                      </span>
                      <span className="text-[10px] text-stone-400"> /{prod.unidade_medida}</span>
                    </div>
                    {descVol > 0 && (
                      <span className="text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded">
                        -{descVol}% Volume
                      </span>
                    )}
                  </div>

                  {/* Controles de Compra */}
                  <div className="flex items-center gap-2">
                    <div className="flex items-center border border-stone-300 dark:border-stone-700 rounded-lg overflow-hidden bg-white dark:bg-stone-800">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleQtyChange(prod.id, -1, prod.multiplo_venda);
                        }}
                        className="px-2.5 py-1.5 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-2 font-mono font-bold text-xs">
                        {currentQty}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleQtyChange(prod.id, 1, prod.multiplo_venda);
                        }}
                        className="px-2.5 py-1.5 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAdd(prod);
                      }}
                      className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                        isAdded
                          ? 'bg-emerald-600 text-white'
                          : estaNoCarrinho
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-blue-700 hover:bg-blue-800 text-white'
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Adicionado</span>
                        </>
                      ) : estaNoCarrinho ? (
                        <>
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span>+ Adicionar Mais</span>
                        </>
                      ) : (
                        <>
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span>Comprar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Galeria com as 4 fotos em formato base64 */}
      <ProductGalleryModal
        produto={selectedProductForGallery}
        cliente={cliente}
        onClose={() => setSelectedProductForGallery(null)}
        onAddToCart={onAddToCart}
        itemNoCarrinho={selectedProductForGallery ? cartItemsMap.get(selectedProductForGallery.id) : undefined}
      />
    </div>
  );
};
