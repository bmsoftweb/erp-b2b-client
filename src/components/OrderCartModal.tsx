import React, { useState } from 'react';
import {
  X,
  Trash2,
  Plus,
  Minus,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Truck,
  ShieldCheck,
  Calendar,
  DollarSign,
  ArrowRight,
  FileCheck,
  Database,
} from 'lucide-react';
import { ItemCarrinho, ClienteB2B, PedidoB2B, StatusPedido, UsuarioAutenticado } from '../types';
import { formatCurrencyBRL, formatDateBR } from '../utils/formatters';

interface OrderCartModalProps {
  isOpen: boolean;
  onClose: () => void;
  cartItems: ItemCarrinho[];
  cliente: ClienteB2B;
  usuario?: UsuarioAutenticado | null;
  onUpdateQuantity: (produtoId: string, novaQtd: number) => void;
  onRemoveItem: (produtoId: string) => void;
  onClearCart: () => void;
  onFinalizarPedido: (novoPedido: Omit<PedidoB2B, 'id' | 'numero_pedido' | 'data_emissao' | 'historico_status'>, statusInicial: StatusPedido) => void;
}

export const OrderCartModal: React.FC<OrderCartModalProps> = ({
  isOpen,
  onClose,
  cartItems,
  cliente,
  usuario,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onFinalizarPedido,
}) => {
  const [condicaoPagamento, setCondicaoPagamento] = useState('Boleto 30/60/90 Dias');
  const [tipoFrete, setTipoFrete] = useState<'CIF' | 'FOB_REDESPACHO' | 'RETIRADA_FABRICA'>('CIF');
  const [transportadora, setTransportadora] = useState('Braspress Transportes Rápidos');
  const [observacoes, setObservacoes] = useState('');

  if (!isOpen) return null;

  // Cálculos do Carrinho
  const valorProdutos = cartItems.reduce((acc, it) => acc + it.subtotal, 0);
  const valorDescontos = cartItems.reduce(
    (acc, it) => acc + (it.preco_unitario_tabela - it.preco_unitario_liquido) * it.quantidade,
    0
  );

  let valorFrete = 0;
  let diasPrevisao = 4;

  if (tipoFrete === 'CIF') {
    valorFrete = valorProdutos > 15000 ? 0 : 450.0;
    diasPrevisao = 4;
  } else if (tipoFrete === 'FOB_REDESPACHO') {
    valorFrete = 280.0;
    diasPrevisao = 6;
  } else {
    // Retirada fábrica
    valorFrete = 0.0;
    diasPrevisao = 1;
  }

  const valorTotal = valorProdutos + valorFrete;

  // Verificação de Limite de Crédito em Tempo Real
  const limiteDisponivel = Math.max(0, cliente.limite_credito_total - cliente.limite_credito_utilizado);
  const excedeuLimite = valorTotal > limiteDisponivel;
  const possuiInadimplencia = cliente.titulos_vencidos_count > 0;

  // Data prevista calculada
  const dataPrevisao = new Date();
  dataPrevisao.setDate(dataPrevisao.getDate() + diasPrevisao);
  const dataPrevisaoStr = dataPrevisao.toISOString().split('T')[0];

  const handleEmitir = (tipo: 'fechar' | 'salvar_rascunho') => {
    if (cartItems.length === 0) return;

    let statusFinal: StatusPedido = 'aberto';
    if (tipo === 'fechar') {
      if (excedeuLimite || possuiInadimplencia) {
        statusFinal = 'bloqueado';
      } else {
        statusFinal = 'fechado';
      }
    }

    const pedidoPayload = {
      empresa_id: cliente.empresa_id,
      cliente_id: cliente.id,
      data_previsao_entrega: dataPrevisaoStr,
      status: statusFinal,
      condicao_pagamento: condicaoPagamento,
      tipo_frete: tipoFrete,
      transportadora_nome: tipoFrete === 'RETIRADA_FABRICA' ? 'Retirada na Fábrica (Própria)' : transportadora,
      valor_produtos: valorProdutos,
      valor_frete: valorFrete,
      valor_descontos: valorDescontos,
      valor_total: valorTotal,
      limite_credito_momento: limiteDisponivel,
      excedeu_limite: excedeuLimite,
      observacoes: observacoes || undefined,
      itens: cartItems.map((it) => ({
        id: `item_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        produto_id: it.produto.id,
        sku: it.produto.sku,
        descricao: it.produto.descricao,
        unidade: it.produto.unidade_medida,
        quantidade: it.quantidade,
        preco_tabela: it.preco_unitario_tabela,
        desconto_aplicado_pct: it.desconto_volume_pct,
        preco_praticado: it.preco_unitario_liquido,
        valor_total: it.subtotal,
      })),
    };

    onFinalizarPedido(pedidoPayload, statusFinal);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/80 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-2xl max-w-4xl w-full my-6 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-white p-5 flex items-center justify-between border-b border-stone-200 dark:border-stone-800 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                Emissão de Pedido B2B
              </span>
              <span className="text-stone-500 dark:text-stone-400 text-xs">• {cliente.nome_fantasia}</span>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-lg font-bold text-stone-900 dark:text-white">Carrinho de Compras Corporativo</h2>
              {usuario && (
                <span
                  id="badge-carrinho-persistencia"
                  title={`Itens sincronizados com a tabela carrinho_itens no MySQL para o usuário ${usuario.nome}`}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-full shadow-xs"
                >
                  <Database className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>Salvo no MySQL ({usuario.nome.split(' ')[0]})</span>
                </span>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-white p-1 rounded-lg hover:bg-stone-200 dark:hover:bg-stone-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Banner de Verificação de Limite de Crédito em Tempo Real */}
          <div
            className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
              excedeuLimite
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-900 text-rose-900 dark:text-rose-200'
                : possuiInadimplencia
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
            }`}
          >
            <div className="flex items-center gap-3">
              {excedeuLimite ? (
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              ) : possuiInadimplencia ? (
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              )}
              <div>
                <span className="font-bold block text-sm">
                  {excedeuLimite
                    ? 'Atenção: Limite de Crédito Excedido!'
                    : possuiInadimplencia
                    ? 'Atenção: Pendência Financeira Identificada'
                    : 'Limite de Crédito Disponível para Liberação Imediata'}
                </span>
                <span>
                  {excedeuLimite
                    ? `O pedido de ${formatCurrencyBRL(
                        valorTotal
                      )} excede seu saldo disponível de ${formatCurrencyBRL(
                        limiteDisponivel
                      )}. O pedido entrará com status "bloqueado" para liberação manual da gerência.`
                    : possuiInadimplencia
                    ? `Identificamos 1 título vencido. O pedido entrará como "bloqueado" aguardando conciliação bancária.`
                    : `Saldo disponível: ${formatCurrencyBRL(
                        limiteDisponivel
                      )}. O pedido entrará diretamente como "fechado" para faturamento rápido.`}
                </span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[11px] text-stone-500 block">Saldo Restante Após Compra</span>
              <span className="font-mono font-bold text-sm">
                {formatCurrencyBRL(limiteDisponivel - valorTotal)}
              </span>
            </div>
          </div>

          {/* Lista de Itens do Carrinho */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-stone-800 dark:text-stone-200">
                Itens no Pedido ({cartItems.length})
              </h3>
              {cartItems.length > 0 && (
                <button
                  onClick={onClearCart}
                  className="text-xs text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Esvaziar Carrinho
                </button>
              )}
            </div>

            {cartItems.length > 0 ? (
              <div className="border border-stone-200 dark:border-stone-800 rounded-xl divide-y divide-stone-100 dark:divide-stone-800 overflow-hidden text-xs">
                {cartItems.map((item) => (
                  <div
                    key={item.produto.id}
                    className="p-3.5 bg-white dark:bg-stone-900 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                          {item.produto.sku}
                        </span>
                        <span className="text-[10px] bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 rounded text-stone-600">
                          {item.produto.unidade_medida}
                        </span>
                        {item.desconto_volume_pct > 0 && (
                          <span className="text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold px-1.5 py-0.5 rounded">
                            -{item.desconto_volume_pct}% Volume
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-stone-800 dark:text-stone-200 mt-0.5 truncate">
                        {item.produto.descricao}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      {/* Quantidade */}
                      <div className="flex items-center border border-stone-300 dark:border-stone-700 rounded-lg overflow-hidden">
                        <button
                          onClick={() =>
                            onUpdateQuantity(
                              item.produto.id,
                              Math.max(
                                item.produto.multiplo_venda,
                                item.quantidade - item.produto.multiplo_venda
                              )
                            )
                          }
                          className="px-2 py-1 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2.5 font-bold font-mono text-xs">
                          {item.quantidade}
                        </span>
                        <button
                          onClick={() =>
                            onUpdateQuantity(
                              item.produto.id,
                              item.quantidade + item.produto.multiplo_venda
                            )
                          }
                          className="px-2 py-1 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      {/* Preço Unitário & Subtotal */}
                      <div className="text-right min-w-24">
                        <span className="text-[10px] text-stone-400 block">
                          Unit: {formatCurrencyBRL(item.preco_unitario_liquido)}
                        </span>
                        <span className="font-bold text-blue-700 dark:text-blue-400 text-sm">
                          {formatCurrencyBRL(item.subtotal)}
                        </span>
                      </div>

                      <button
                        onClick={() => onRemoveItem(item.produto.id)}
                        className="text-stone-400 hover:text-rose-600 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-stone-400 border border-dashed border-stone-300 dark:border-stone-700 rounded-xl text-xs">
                Seu carrinho está vazio. Adicione produtos no catálogo ou na tela de digitação rápida.
              </div>
            )}
          </div>

          {/* Opções Comerciais: Pagamento e Frete */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-stone-50 dark:bg-stone-800/40 p-4 rounded-xl border border-stone-200 dark:border-stone-800 text-xs">
            {/* Condição de Pagamento */}
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1.5 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-blue-600" />
                Condição de Pagamento Aprovada:
              </label>
              <select
                id="select-cart-pagamento"
                value={condicaoPagamento}
                onChange={(e) => setCondicaoPagamento(e.target.value)}
                className="w-full bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-2 text-stone-800 dark:text-stone-200 focus:outline-hidden"
              >
                {cliente.condicoes_pagamento_habilitadas.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-stone-500 mt-1 block">
                Faturamento via boleto escritural com envio do DDA automático.
              </span>
            </div>

            {/* Modalidade de Frete / Transportadora */}
            <div>
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1.5 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-blue-600" />
                Modalidade de Frete & Logística:
              </label>
              <select
                id="select-cart-frete"
                value={tipoFrete}
                onChange={(e) => setTipoFrete(e.target.value as any)}
                className="w-full bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-2 text-stone-800 dark:text-stone-200 focus:outline-hidden mb-2"
              >
                <option value="CIF">CIF — Frete Fechado pela Fábrica (Grátis acima de R$ 15k)</option>
                <option value="FOB_REDESPACHO">FOB Redespacho — Transportadora do Cliente</option>
                <option value="RETIRADA_FABRICA">Retirada na Fábrica (Sem Frete / Imediato)</option>
              </select>

              {tipoFrete !== 'RETIRADA_FABRICA' && (
                <input
                  type="text"
                  value={transportadora}
                  onChange={(e) => setTransportadora(e.target.value)}
                  placeholder="Nome da transportadora contratada"
                  className="w-full bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-1.5 text-stone-800 dark:text-stone-200 focus:outline-hidden"
                />
              )}
            </div>

            {/* Observações do Pedido / Doca / Horários */}
            <div className="md:col-span-2">
              <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                Instruções de Faturamento / Entrega (Opcional):
              </label>
              <input
                type="text"
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Ex: Entregar na Doca 2 com agendamento prévio. Mencionar OC 84920 na NF-e."
                className="w-full bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-1.5 text-stone-800 dark:text-stone-200 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Resumo Financeiro do Fechamento */}
          <div className="bg-stone-50 dark:bg-stone-800/40 p-4 rounded-xl border border-stone-200 dark:border-stone-800 text-xs space-y-2">
            <div className="flex justify-between text-stone-600 dark:text-stone-400">
              <span>Valor dos Produtos:</span>
              <span className="font-semibold text-stone-900 dark:text-stone-100">
                {formatCurrencyBRL(valorProdutos)}
              </span>
            </div>

            {valorDescontos > 0 && (
              <div className="flex justify-between text-emerald-600 font-semibold">
                <span>Descontos Obtidos (Tabela + Volume):</span>
                <span>-{formatCurrencyBRL(valorDescontos)}</span>
              </div>
            )}

            <div className="flex justify-between text-stone-600 dark:text-stone-400">
              <span>Frete Estimado ({tipoFrete}):</span>
              <span className="font-semibold text-stone-900 dark:text-stone-100">
                {valorFrete === 0 ? 'Grátis / CIF Bonificado' : formatCurrencyBRL(valorFrete)}
              </span>
            </div>

            <div className="flex justify-between text-stone-600 dark:text-stone-400">
              <span>Previsão Estimada de Entrega:</span>
              <span className="font-bold text-blue-700 dark:text-blue-400 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {formatDateBR(dataPrevisaoStr)} ({diasPrevisao} dias úteis)
              </span>
            </div>

            <div className="pt-2 border-t border-stone-200 dark:border-stone-700 flex justify-between items-baseline">
              <span className="text-sm font-bold text-stone-900 dark:text-stone-100">
                Valor Total do Pedido:
              </span>
              <span className="text-xl font-black text-blue-700 dark:text-blue-400">
                {formatCurrencyBRL(valorTotal)}
              </span>
            </div>
          </div>
        </div>

        {/* Modal Footer / Ações da Máquina de Estados */}
        <div className="bg-stone-100 dark:bg-stone-800 p-4 border-t border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            onClick={() => handleEmitir('salvar_rascunho')}
            disabled={cartItems.length === 0}
            className="text-xs font-semibold text-stone-700 dark:text-stone-300 hover:text-stone-900 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-600 hover:bg-white dark:hover:bg-stone-700 transition-colors cursor-pointer"
          >
            Salvar como Rascunho (Status: Aberto)
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="text-xs font-semibold text-stone-500 hover:text-stone-700 px-3 py-2 cursor-pointer"
            >
              Continuar Comprando
            </button>

            <button
              id="btn-finalizar-pedido"
              onClick={() => handleEmitir('fechar')}
              disabled={cartItems.length === 0}
              className={`text-xs font-bold px-5 py-2.5 rounded-xl shadow-xs transition-all flex items-center gap-2 cursor-pointer ${
                cartItems.length > 0
                  ? 'bg-blue-700 hover:bg-blue-800 text-white'
                  : 'bg-stone-300 text-stone-500 cursor-not-allowed'
              }`}
            >
              <FileCheck className="w-4 h-4" />
              <span>
                {excedeuLimite || possuiInadimplencia
                  ? 'Transmitir Pedido (Aguardará Aprovação de Crédito)'
                  : 'Transmitir Pedido para Faturamento'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
