import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Package,
  ShoppingCart,
  CheckCircle,
  Plus,
  Minus,
  Sparkles,
  Layers,
  Image as ImageIcon,
  ZoomIn,
  Check,
} from 'lucide-react';
import { ProdutoB2B, ClienteB2B, ItemCarrinho } from '../types';
import { formatCurrencyBRL } from '../utils/formatters';
import { getProductPhotoSlots, ProductPhotoSlot } from '../utils/productImages';

interface ProductGalleryModalProps {
  produto: ProdutoB2B | null;
  cliente: ClienteB2B;
  onClose: () => void;
  onAddToCart: (produto: ProdutoB2B, quantidade: number) => void;
  initialSlotIndex?: number;
  itemNoCarrinho?: ItemCarrinho;
}

export const ProductGalleryModal: React.FC<ProductGalleryModalProps> = ({
  produto,
  cliente,
  onClose,
  onAddToCart,
  initialSlotIndex = 1,
  itemNoCarrinho,
}) => {
  const [activeSlotIndex, setActiveSlotIndex] = useState<number>(initialSlotIndex);
  const [quantity, setQuantity] = useState<number>(1);
  const [isAdded, setIsAdded] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);

  useEffect(() => {
    if (produto) {
      setActiveSlotIndex(initialSlotIndex);
      setQuantity(produto.multiplo_venda || 1);
      setIsAdded(false);
      setIsZoomed(false);
    }
  }, [produto, initialSlotIndex]);

  // Teclado: Esc para fechar, setas para navegar
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        setActiveSlotIndex((prev) => (prev > 1 ? prev - 1 : 4));
      } else if (e.key === 'ArrowRight') {
        setActiveSlotIndex((prev) => (prev < 4 ? prev + 1 : 1));
      }
    },
    [onClose]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  if (!produto) return null;

  const slots = getProductPhotoSlots(produto);
  const currentSlot: ProductPhotoSlot = slots.find((s) => s.index === activeSlotIndex) || slots[0];
  const photosCount = slots.filter((s) => s.hasPhoto).length;

  // Cálculos comerciais
  const precoTabela = produto.preco_base * (1 - (cliente.desconto_padrao_pct || 0) / 100);
  let maiorDescVol = 0;
  for (const r of produto.regras_volume) {
    if (quantity >= r.qtd_minima && r.desconto_percentual > maiorDescVol) {
      maiorDescVol = r.desconto_percentual;
    }
  }
  const precoLiquido = precoTabela * (1 - maiorDescVol / 100);
  const totalItem = precoLiquido * quantity;

  const handlePrev = () => {
    setActiveSlotIndex((prev) => (prev > 1 ? prev - 1 : 4));
  };

  const handleNext = () => {
    setActiveSlotIndex((prev) => (prev < 4 ? prev + 1 : 1));
  };

  const handleQtyChange = (delta: number) => {
    const mult = produto.multiplo_venda || 1;
    setQuantity((prev) => Math.max(mult, prev + delta * mult));
  };

  const handleAdd = () => {
    onAddToCart(produto, quantity);
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 1800);
  };

  return (
    <div
      id="product-gallery-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-950/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho do Modal */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/90 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 px-2 py-0.5 rounded-md shrink-0">
              {produto.sku}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-stone-900 dark:text-white truncate">
                  {produto.descricao}
                </h2>
                {itemNoCarrinho && (
                  <span
                    id="modal-badge-esta-no-carrinho"
                    className="inline-flex items-center gap-1 bg-emerald-600 text-white font-black text-[10px] tracking-wider uppercase px-2 py-0.5 rounded-md shadow-xs border border-emerald-500"
                  >
                    <ShoppingCart className="w-3 h-3 stroke-[2.5]" />
                    <span>ESTÁ NO CARRINHO</span>
                    <span className="bg-emerald-800 text-emerald-100 font-mono text-[9px] px-1 rounded">
                      {itemNoCarrinho.quantidade} {produto.unidade_medida}
                    </span>
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                {produto.categoria} • EAN: {produto.ean || 'N/D'} • NCM: {produto.ncm || 'N/D'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 text-xs text-stone-500 dark:text-stone-400 font-medium px-2 py-1 bg-stone-100 dark:bg-stone-800 rounded-lg">
              <ImageIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>
                {photosCount > 0 ? `${photosCount} foto(s) cadastrada(s)` : 'Sem fotos'}
              </span>
            </span>
            <button
              id="btn-fechar-galeria"
              onClick={onClose}
              title="Fechar (ESC)"
              className="p-1.5 rounded-lg text-stone-400 hover:text-stone-900 dark:hover:text-white hover:bg-stone-200/60 dark:hover:bg-stone-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Corpo: Foto Grande + Informações */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Lado Esquerdo: Área Visual da Foto (7 colunas) */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            {/* Palco Principal da Foto */}
            <div className="relative aspect-4/3 w-full bg-stone-100 dark:bg-stone-950/80 rounded-2xl border border-stone-200 dark:border-stone-800 flex items-center justify-center overflow-hidden group select-none shadow-inner">
              {currentSlot.hasPhoto && currentSlot.url ? (
                <div
                  className="w-full h-full flex items-center justify-center p-4 cursor-zoom-in"
                  onClick={() => setIsZoomed(!isZoomed)}
                  title="Clique para alternar zoom"
                >
                  <img
                    src={currentSlot.url}
                    alt={`${produto.descricao} - ${currentSlot.label}`}
                    referrerPolicy="no-referrer"
                    className={`max-h-full max-w-full object-contain transition-transform duration-300 ${
                      isZoomed ? 'scale-150 cursor-zoom-out' : 'group-hover:scale-105'
                    }`}
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center p-6 text-stone-400 dark:text-stone-500">
                  <div className="w-16 h-16 rounded-2xl bg-stone-200/70 dark:bg-stone-800/80 flex items-center justify-center mb-3 text-stone-400">
                    <Package className="w-8 h-8 stroke-1" />
                  </div>
                  <span className="font-semibold text-sm text-stone-600 dark:text-stone-300">
                    {currentSlot.label} não cadastrada
                  </span>
                  <p className="text-xs text-stone-400 max-w-xs mt-1">
                    Esta imagem ainda não foi inserida no campo "{currentSlot.label.toLowerCase()}" da tabela de produtos.
                  </p>
                </div>
              )}

              {/* Botões de Navegação Anterior / Próximo */}
              <button
                id="btn-galeria-anterior"
                onClick={handlePrev}
                title="Foto anterior (Seta para a esquerda)"
                className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 dark:bg-stone-800/90 text-stone-800 dark:text-white flex items-center justify-center shadow-md hover:bg-white dark:hover:bg-stone-700 transition-all cursor-pointer opacity-80 hover:opacity-100"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                id="btn-galeria-proxima"
                onClick={handleNext}
                title="Próxima foto (Seta para a direita)"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 dark:bg-stone-800/90 text-stone-800 dark:text-white flex items-center justify-center shadow-md hover:bg-white dark:hover:bg-stone-700 transition-all cursor-pointer opacity-80 hover:opacity-100"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              {/* Tag com o indicador do slot */}
              <div className="absolute top-3 left-3 bg-stone-900/80 backdrop-blur-xs text-white text-[11px] font-semibold px-2.5 py-1 rounded-md shadow-xs">
                {currentSlot.label} de 4
              </div>

              {/* Zoom hint se houver foto */}
              {currentSlot.hasPhoto && (
                <button
                  onClick={() => setIsZoomed(!isZoomed)}
                  className="absolute bottom-3 right-3 bg-stone-900/80 backdrop-blur-xs text-white p-1.5 rounded-md hover:bg-stone-900 transition-colors shadow-xs cursor-pointer text-xs flex items-center gap-1"
                  title="Alternar zoom"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span className="text-[10px] hidden sm:inline">
                    {isZoomed ? 'Reduzir' : 'Zoom'}
                  </span>
                </button>
              )}
            </div>

            {/* Miniaturas das 4 Fotos (foto1, foto2, foto3, foto4) */}
            <div className="grid grid-cols-4 gap-2.5">
              {slots.map((slot) => {
                const isActive = slot.index === activeSlotIndex;
                return (
                  <button
                    key={slot.index}
                    id={`btn-slot-foto-${slot.index}`}
                    onClick={() => {
                      setActiveSlotIndex(slot.index);
                      setIsZoomed(false);
                    }}
                    className={`relative aspect-4/3 rounded-xl border-2 overflow-hidden transition-all flex flex-col items-center justify-center cursor-pointer p-1 ${
                      isActive
                        ? 'border-blue-600 dark:border-blue-500 shadow-md ring-2 ring-blue-500/20 bg-blue-50/50 dark:bg-blue-950/40'
                        : 'border-stone-200 dark:border-stone-700/80 bg-stone-50 dark:bg-stone-800/60 hover:border-stone-400 dark:hover:border-stone-600'
                    }`}
                  >
                    {slot.hasPhoto && slot.url ? (
                      <img
                        src={slot.url}
                        alt={slot.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-stone-300 dark:text-stone-600">
                        <Package className="w-4 h-4 mb-0.5" />
                        <span className="text-[9px] font-medium">Vazia</span>
                      </div>
                    )}
                    <span
                      className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 text-[9px] font-bold px-1.5 rounded-full ${
                        isActive
                          ? 'bg-blue-600 text-white'
                          : 'bg-stone-900/70 text-white'
                      }`}
                    >
                      {slot.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lado Direito: Especificações Técnicas e Compra Rápida (5 colunas) */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* Status de Estoque & Aplicação */}
            <div className="bg-stone-50 dark:bg-stone-800/50 p-4 rounded-xl border border-stone-200/80 dark:border-stone-700/60 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-500 dark:text-stone-400">Disponibilidade:</span>
                <span
                  className={`font-semibold px-2 py-0.5 rounded-full text-[11px] ${
                    produto.status_estoque === 'pronta_entrega'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : produto.status_estoque === 'baixo_estoque'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                  }`}
                >
                  {produto.status_estoque.replace('_', ' ')}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-500 dark:text-stone-400">Saldo Disponível:</span>
                <span className="font-bold text-stone-800 dark:text-stone-200">
                  {produto.estoque_disponivel} {produto.unidade_medida}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-500 dark:text-stone-400">Múltiplo de Venda:</span>
                <span className="font-mono text-stone-700 dark:text-stone-300">
                  {produto.multiplo_venda} {produto.unidade_medida}
                </span>
              </div>
              {produto.aplicacao && (
                <div className="pt-2 border-t border-stone-200 dark:border-stone-700/60 text-xs">
                  <span className="text-stone-500 dark:text-stone-400 block font-medium mb-0.5">
                    Aplicação Técnica:
                  </span>
                  <p className="text-stone-700 dark:text-stone-300 leading-relaxed">
                    {produto.aplicacao}
                  </p>
                </div>
              )}
            </div>

            {/* Escala de Desconto por Volume */}
            {produto.regras_volume.length > 0 && (
              <div className="bg-stone-50 dark:bg-stone-800/40 p-3.5 rounded-xl border border-stone-200/80 dark:border-stone-700/60">
                <div className="flex items-center gap-1.5 text-xs font-bold text-stone-800 dark:text-stone-200 mb-2">
                  <Layers className="w-3.5 h-3.5 text-amber-500" />
                  <span>Escala Progressiva de Preços por Volume:</span>
                </div>
                <div className="space-y-1.5 text-xs">
                  {produto.regras_volume.map((r) => {
                    const descAplicado = quantity >= r.qtd_minima;
                    const precoCalculado = precoTabela * (1 - r.desconto_percentual / 100);
                    return (
                      <div
                        key={r.qtd_minima}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors ${
                          descAplicado
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 font-semibold border border-emerald-200 dark:border-emerald-800'
                            : 'text-stone-600 dark:text-stone-400'
                        }`}
                      >
                        <span>A partir de {r.qtd_minima} {produto.unidade_medida}:</span>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            -{r.desconto_percentual}%
                          </span>
                          <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                            ({formatCurrencyBRL(precoCalculado)})
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Bloco de Preço & Compra */}
            <div className="p-4 rounded-xl bg-blue-50/50 dark:bg-stone-800/80 border border-blue-100 dark:border-stone-700 mt-auto">
              <div className="flex items-baseline justify-between mb-3">
                <div>
                  <span className="text-[11px] text-stone-500 dark:text-stone-400 block font-medium">
                    Preço Líquido Unitário:
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-black text-blue-700 dark:text-blue-400 font-mono">
                      {formatCurrencyBRL(precoLiquido)}
                    </span>
                    <span className="text-xs text-stone-500">/{produto.unidade_medida}</span>
                  </div>
                  {maiorDescVol > 0 && (
                    <span className="inline-block mt-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 rounded">
                      -{maiorDescVol}% de desconto por escala
                    </span>
                  )}
                </div>

                <div className="text-right">
                  <span className="text-[11px] text-stone-400 block">Subtotal:</span>
                  <span className="text-lg font-bold text-stone-900 dark:text-white font-mono">
                    {formatCurrencyBRL(totalItem)}
                  </span>
                </div>
              </div>

              {/* Controles de Quantidade e Adicionar ao Carrinho */}
              <div className="flex items-center gap-2.5">
                <div className="flex items-center border border-stone-300 dark:border-stone-600 rounded-xl overflow-hidden bg-white dark:bg-stone-900 shadow-2xs">
                  <button
                    onClick={() => handleQtyChange(-1)}
                    className="p-2.5 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 transition-colors cursor-pointer"
                    title="Diminuir"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    value={quantity}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      const mult = produto.multiplo_venda || 1;
                      if (!isNaN(v) && v >= mult) setQuantity(v);
                    }}
                    step={produto.multiplo_venda || 1}
                    className="w-14 text-center font-bold font-mono text-xs bg-transparent text-stone-900 dark:text-white focus:outline-hidden"
                  />
                  <button
                    onClick={() => handleQtyChange(1)}
                    className="p-2.5 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 transition-colors cursor-pointer"
                    title="Aumentar"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  id="btn-galeria-comprar"
                  onClick={handleAdd}
                  className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-xs sm:text-sm transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer ${
                    isAdded
                      ? 'bg-emerald-600 text-white'
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  {isAdded ? (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      <span>Adicionado ao Carrinho!</span>
                    </>
                  ) : (
                    <>
                      <ShoppingCart className="w-4 h-4" />
                      <span>{itemNoCarrinho ? 'Adicionar Mais' : 'Adicionar ao Carrinho'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
