import React, { useState } from 'react';
import {
  Clock,
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Truck,
  FileText,
  RotateCcw,
  ShieldAlert,
  ChevronRight,
  Info,
  Calendar,
  ExternalLink,
  Ban,
  Send,
  Sparkles,
} from 'lucide-react';
import { PedidoB2B, StatusPedido, PedidoItemHistorico } from '../types';
import {
  STATUS_META,
  formatCurrencyBRL,
  formatDateBR,
  formatDateTimeBR,
  canClientCancel,
  getAvailableTransitions,
} from '../utils/formatters';

interface OrdersListProps {
  pedidos: PedidoB2B[];
  onUpdateStatus: (
    pedidoId: string,
    novoStatus: StatusPedido,
    autorTipo: 'cliente' | 'financeiro' | 'logistica' | 'gestor_loja',
    autorNome: string,
    motivoJustificativa?: string,
    detalhes?: string
  ) => void;
  onRepetirPedido: (pedido: PedidoB2B) => void;
}

export const OrdersList: React.FC<OrdersListProps> = ({
  pedidos,
  onUpdateStatus,
  onRepetirPedido,
}) => {
  const [filterStatus, setFilterStatus] = useState<string>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPedido, setSelectedPedido] = useState<PedidoB2B | null>(null);

  // Estado para modal de cancelamento
  const [cancelModal, setCancelModal] = useState<{
    isOpen: boolean;
    tipo: 'cliente' | 'loja';
    pedido: PedidoB2B | null;
  }>({ isOpen: false, tipo: 'cliente', pedido: null });
  const [justificativaTexto, setJustificativaTexto] = useState('');
  const [justificativaErro, setJustificativaErro] = useState<string | null>(null);

  // Filtragem
  const pedidosFiltrados = pedidos.filter((p) => {
    const matchStatus =
      filterStatus === 'todos'
        ? true
        : filterStatus === 'cancelado'
        ? p.status === 'cancelado_cliente' || p.status === 'cancelado_loja'
        : p.status === filterStatus;

    const matchSearch =
      p.numero_pedido.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.chave_nfe && p.chave_nfe.includes(searchQuery)) ||
      (p.codigo_rastreio && p.codigo_rastreio.toLowerCase().includes(searchQuery.toLowerCase()));

    return matchStatus && matchSearch;
  });

  const handleOpenCancelModal = (pedido: PedidoB2B, tipo: 'cliente' | 'loja') => {
    setJustificativaTexto('');
    setJustificativaErro(null);
    setCancelModal({ isOpen: true, tipo, pedido });
  };

  const handleConfirmCancel = () => {
    if (!cancelModal.pedido) return;

    if (cancelModal.tipo === 'loja' && !justificativaTexto.trim()) {
      setJustificativaErro('A justificativa é obrigatória para o cancelamento pela loja/indústria.');
      return;
    }

    if (cancelModal.tipo === 'cliente') {
      onUpdateStatus(
        cancelModal.pedido.id,
        'cancelado_cliente',
        'cliente',
        'Comprador Autorizado',
        justificativaTexto.trim() || 'Cancelamento solicitado pelo cliente via portal B2B',
        'Pedido cancelado antes do faturamento'
      );
    } else {
      onUpdateStatus(
        cancelModal.pedido.id,
        'cancelado_loja',
        'gestor_loja',
        'Gerência de Operações da Fábrica',
        justificativaTexto.trim(),
        'Cancelamento administrativo registrado em log de auditoria'
      );
    }

    setCancelModal({ isOpen: false, tipo: 'cliente', pedido: null });
    // Se o pedido selecionado for este, atualiza estado
    if (selectedPedido && selectedPedido.id === cancelModal.pedido.id) {
      setSelectedPedido(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner Informativo da Máquina de Estados */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                Lifecycle & Rastreabilidade B2B
              </span>
              <span className="text-[10px] bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded font-mono text-stone-500">
                Máquina de Estados Rigorosa (8 Status)
              </span>
            </div>
            <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100 mt-1">
              Gestão de Pedidos & Trilha de Auditoria
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Consulte pedidos, emita 2ª via de Notas Fiscais, rastreie transporte e simule transições de estado com respeito estrito às regras de negócio.
            </p>
          </div>
        </div>
      </div>

      {/* Barra de Filtros por Status e Busca */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Busca por Número do Pedido / NFe / Rastreio */}
          <div className="relative flex-1 min-w-[280px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3 pointer-events-none" />
            <input
              id="input-busca-pedidos"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por Número de Pedido, Chave NF-e ou Código de Rastreio..."
              className="w-full text-sm bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl pl-10 pr-4 py-2 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
            />
          </div>

          <span className="text-xs text-stone-400">
            {pedidosFiltrados.length} pedidos encontrados
          </span>
        </div>

        {/* Status Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto py-1 scrollbar-none text-xs font-semibold">
          {[
            { id: 'todos', label: 'Todos os Status' },
            { id: 'aberto', label: 'Abertos (Rascunho)' },
            { id: 'fechado', label: 'Fechados (Aguard. Aprovação)' },
            { id: 'bloqueado', label: 'Bloqueados (Crédito/Estoque)' },
            { id: 'faturado', label: 'Faturados (NF-e Emitida)' },
            { id: 'enviado', label: 'Enviados (Em Trânsito)' },
            { id: 'entregue', label: 'Entregues' },
            { id: 'cancelado', label: 'Cancelados' },
          ].map((st) => (
            <button
              key={st.id}
              onClick={() => setFilterStatus(st.id)}
              className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                filterStatus === st.id
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid de Pedidos */}
      <div className="space-y-3">
        {pedidosFiltrados.map((pedido) => {
          const statusInfo = STATUS_META[pedido.status];
          const podeCancelarCliente = canClientCancel(pedido.status);

          return (
            <div
              key={pedido.id}
              className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 shadow-xs hover:border-blue-400 dark:hover:border-blue-700 transition-all space-y-4"
            >
              {/* Top Line do Pedido */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-100 dark:border-stone-800">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-base text-stone-900 dark:text-stone-100">
                    {pedido.numero_pedido}
                  </span>
                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-full border ${statusInfo.bg} ${statusInfo.color} ${statusInfo.border}`}
                  >
                    {statusInfo.label}
                  </span>
                  {pedido.excedeu_limite && (
                    <span className="text-[10px] bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 font-bold px-2 py-0.5 rounded">
                      Excedeu Limite
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4 text-xs text-stone-500">
                  <span>
                    Emissão: <strong className="text-stone-800 dark:text-stone-200">{formatDateBR(pedido.data_emissao)}</strong>
                  </span>
                  <span>
                    Previsão: <strong className="text-stone-800 dark:text-stone-200">{formatDateBR(pedido.data_previsao_entrega)}</strong>
                  </span>
                  <div className="text-right pl-2 border-l border-stone-200 dark:border-stone-700">
                    <span className="text-[10px] text-stone-400 block">Valor Total</span>
                    <span className="font-bold text-blue-700 dark:text-blue-400 text-sm">
                      {formatCurrencyBRL(pedido.valor_total)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Informações de Frete e NF-e */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-stone-50 dark:bg-stone-800/40 p-3 rounded-xl text-xs">
                <div>
                  <span className="text-stone-400 block">Condição de Pagamento:</span>
                  <span className="font-semibold text-stone-800 dark:text-stone-200">
                    {pedido.condicao_pagamento}
                  </span>
                </div>
                <div>
                  <span className="text-stone-400 block">Logística / Transportadora:</span>
                  <span className="font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1">
                    <Truck className="w-3.5 h-3.5 text-stone-400" />
                    {pedido.transportadora_nome} ({pedido.tipo_frete})
                  </span>
                </div>
                <div>
                  <span className="text-stone-400 block">Rastreio / Documento Fiscal:</span>
                  <span className="font-mono text-stone-700 dark:text-stone-300">
                    {pedido.codigo_rastreio
                      ? `Rastreio: ${pedido.codigo_rastreio}`
                      : pedido.chave_nfe
                      ? `NF-e emitida: ${pedido.chave_nfe.slice(25, 34)}`
                      : 'Aguardando faturamento'}
                  </span>
                </div>
              </div>

              {/* Lista compacta de Itens */}
              <div className="text-xs">
                <span className="text-stone-500 font-semibold mb-1 block">
                  Itens Faturados ({pedido.itens.length}):
                </span>
                <div className="flex flex-wrap gap-2">
                  {pedido.itens.map((it) => (
                    <span
                      key={it.id}
                      className="bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 px-2.5 py-1 rounded-lg font-mono text-[11px] border border-stone-200 dark:border-stone-700"
                    >
                      {it.sku} ({it.quantidade} {it.unidade})
                    </span>
                  ))}
                </div>
              </div>

              {/* Botões de Ações e Simulação da Máquina de Estados */}
              <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Botão Cancelar Comprador (Permitido estritamente para fechado ou bloqueado) */}
                  {podeCancelarCliente ? (
                    <button
                      onClick={() => handleOpenCancelModal(pedido, 'cliente')}
                      className="text-xs text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900 border border-rose-200 dark:border-rose-900 font-semibold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Cancelar Pedido (Comprador)
                    </button>
                  ) : (
                    <span
                      title="Cancelamento pelo cliente só é permitido nas etapas 'fechado' ou 'bloqueado' antes da emissão da NF-e."
                      className="text-[11px] text-stone-400 italic"
                    >
                      Cancelamento bloqueado (Pedido já faturado/entregue ou finalizado)
                    </span>
                  )}

                  {/* Cancelamento Loja (Justificativa Obrigatória) */}
                  {!['entregue', 'cancelado_cliente', 'cancelado_loja'].includes(pedido.status) && (
                    <button
                      onClick={() => handleOpenCancelModal(pedido, 'loja')}
                      className="text-xs text-stone-600 hover:text-stone-900 dark:text-stone-400 border border-stone-300 dark:border-stone-700 px-3 py-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5 text-stone-500" />
                      Cancelar pela Indústria (Justificativa Obrigatória)
                    </button>
                  )}
                </div>

                {/* Ações de Avanço da Máquina de Estados (Simulação Operacional da Fábrica) */}
                <div className="flex flex-wrap items-center gap-2">
                  {/* aberto -> fechado */}
                  {pedido.status === 'aberto' && (
                    <button
                      onClick={() =>
                        onUpdateStatus(
                          pedido.id,
                          'fechado',
                          'cliente',
                          'Comprador Autorizado',
                          undefined,
                          'Pedido transmitido após conferência de rascunho'
                        )
                      }
                      className="text-xs bg-blue-700 hover:bg-blue-800 text-white font-bold px-3 py-1.5 rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Transmitir Pedido (Aberto ➔ Fechado)
                    </button>
                  )}

                  {/* fechado ou bloqueado -> faturado */}
                  {(pedido.status === 'fechado' || pedido.status === 'bloqueado') && (
                    <button
                      onClick={() =>
                        onUpdateStatus(
                          pedido.id,
                          'faturado',
                          'financeiro',
                          'Financeiro / SEFAZ Fábrica',
                          'Aprovação comercial e limite de crédito validado',
                          `Chave NF-e: 3526094512398700014455001000${Math.floor(
                            100000 + Math.random() * 900000
                          )}1000`
                        )
                      }
                      className="text-xs bg-purple-700 hover:bg-purple-800 text-white font-bold px-3 py-1.5 rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Simular Faturamento (Emitir NF-e)
                    </button>
                  )}

                  {/* faturado -> enviado */}
                  {pedido.status === 'faturado' && (
                    <button
                      onClick={() =>
                        onUpdateStatus(
                          pedido.id,
                          'enviado',
                          'logistica',
                          'Expedição Industrial',
                          'Mercadoria coletada pela transportadora',
                          `Rastreio: BR-${Math.floor(1000000 + Math.random() * 9000000)}-EXP`
                        )
                      }
                      className="text-xs bg-indigo-700 hover:bg-indigo-800 text-white font-bold px-3 py-1.5 rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      Simular Despacho (Faturado ➔ Enviado)
                    </button>
                  )}

                  {/* enviado -> entregue */}
                  {pedido.status === 'enviado' && (
                    <button
                      onClick={() =>
                        onUpdateStatus(
                          pedido.id,
                          'entregue',
                          'cliente',
                          'Recebimento / Almoxarifado',
                          'Canhoto de entrega assinado digitalmente',
                          'Mercadoria recebida sem avarias'
                        )
                      }
                      className="text-xs bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-3 py-1.5 rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Confirmar Entrega (Assinar Canhoto)
                    </button>
                  )}

                  <button
                    onClick={() => setSelectedPedido(pedido)}
                    className="text-xs text-blue-700 dark:text-blue-400 font-bold hover:underline flex items-center gap-1 px-2 py-1 cursor-pointer"
                  >
                    <span>Trilha de Auditoria</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {pedidosFiltrados.length === 0 && (
          <div className="text-center py-12 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl text-stone-400 text-xs">
            Nenhum pedido encontrado com os filtros selecionados.
          </div>
        )}
      </div>

      {/* Modal Detalhado de Trilha de Auditoria do Pedido */}
      {selectedPedido && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/80 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-2xl max-w-2xl w-full my-6 overflow-hidden">
            <div className="bg-stone-900 text-white p-5 flex items-center justify-between border-b border-stone-800">
              <div>
                <span className="text-xs text-blue-400 font-mono font-bold block">
                  Trilha de Auditoria & Histórico de Transições
                </span>
                <h3 className="text-lg font-bold">{selectedPedido.numero_pedido}</h3>
              </div>
              <button
                onClick={() => setSelectedPedido(null)}
                className="text-stone-400 hover:text-white p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              <div className="flex items-center justify-between bg-stone-50 dark:bg-stone-800/60 p-3.5 rounded-xl text-xs">
                <div>
                  <span className="text-stone-500 block">Status Atual:</span>
                  <span
                    className={`font-bold px-2 py-0.5 rounded text-xs border ${
                      STATUS_META[selectedPedido.status].bg
                    } ${STATUS_META[selectedPedido.status].color} ${
                      STATUS_META[selectedPedido.status].border
                    }`}
                  >
                    {STATUS_META[selectedPedido.status].label}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-stone-500 block">Valor do Pedido:</span>
                  <span className="font-bold text-blue-700 dark:text-blue-400 text-sm">
                    {formatCurrencyBRL(selectedPedido.valor_total)}
                  </span>
                </div>
              </div>

              {/* Timeline de Histórico */}
              <div>
                <h4 className="text-xs font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider mb-3">
                  Linha do Tempo e Histórico do Pedido:
                </h4>

                <div className="space-y-3 relative before:absolute before:left-3.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-stone-200 dark:before:bg-stone-700">
                  {selectedPedido.historico_status.map((hist, idx) => (
                    <div key={hist.id} className="relative flex items-start gap-3 pl-2 text-xs">
                      <div className="w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white dark:border-stone-900 mt-1 shrink-0 z-10" />
                      <div className="flex-1 bg-stone-50 dark:bg-stone-800/40 p-3 rounded-xl border border-stone-200 dark:border-stone-800">
                        <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                          <span className="font-bold text-stone-900 dark:text-stone-100">
                            {hist.status_anterior ? `${hist.status_anterior} ➔ ` : 'Criação: '}
                            <span className="uppercase text-blue-600">{hist.status_novo}</span>
                          </span>
                          <span className="text-[11px] text-stone-400">
                            {formatDateTimeBR(hist.data_hora)}
                          </span>
                        </div>
                        <div className="text-stone-600 dark:text-stone-400">
                          Responsável: <strong>{hist.autor_nome}</strong> ({hist.autor_tipo})
                        </div>
                        {hist.motivo_justificativa && (
                          <div className="mt-1.5 p-2 rounded bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-[11px]">
                            <strong>Justificativa:</strong> {hist.motivo_justificativa}
                          </div>
                        )}
                        {hist.detalhes && (
                          <div className="text-[11px] text-stone-500 mt-1">
                            Info: {hist.detalhes}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

              <div className="bg-stone-100 dark:bg-stone-800 p-4 text-right border-t border-stone-200 dark:border-stone-700">
                <button
                  onClick={() => setSelectedPedido(null)}
                  className="text-xs font-semibold bg-stone-900 text-white px-4 py-2 rounded-lg cursor-pointer"
                >
                  Fechar
                </button>
              </div>
          </div>
        </div>
      )}

      {/* Modal de Cancelamento com Justificativa Obrigatória */}
      {cancelModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/80 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
                  {cancelModal.tipo === 'cliente'
                    ? 'Confirmar Cancelamento pelo Cliente'
                    : 'Cancelamento pela Indústria / Loja'}
                </h3>
                <span className="text-xs font-mono text-stone-500">
                  Pedido: {cancelModal.pedido?.numero_pedido}
                </span>
              </div>
            </div>

            <p className="text-xs text-stone-600 dark:text-stone-400">
              {cancelModal.tipo === 'cliente'
                ? 'Você pode cancelar este pedido porque ele ainda se encontra nas etapas preliminares (fechado ou bloqueado). Deseja prosseguir?'
                : 'Conforme a regra da Máquina de Estados, todo cancelamento operacional pela loja requer justificativa detalhada para o log de auditoria.'}
            </p>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                {cancelModal.tipo === 'loja' ? 'Justificativa Obrigatória:' : 'Motivo do Cancelamento (Opcional):'}
              </label>
              <textarea
                value={justificativaTexto}
                onChange={(e) => setJustificativaTexto(e.target.value)}
                rows={3}
                placeholder={
                  cancelModal.tipo === 'loja'
                    ? 'Ex: Reprovação definitiva de crédito / Item descontinuado pelo fabricante...'
                    : 'Ex: Alteração na ordem de compra da matriz...'
                }
                className="w-full text-xs bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-stone-100 focus:outline-hidden"
              />
              {justificativaErro && (
                <span className="text-xs text-rose-600 font-semibold mt-1 block">
                  {justificativaErro}
                </span>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setCancelModal({ isOpen: false, tipo: 'cliente', pedido: null })}
                className="px-4 py-2 text-xs font-semibold text-stone-600 hover:text-stone-900 rounded-lg cursor-pointer"
              >
                Voltar
              </button>
              <button
                onClick={handleConfirmCancel}
                className="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow-xs cursor-pointer"
              >
                Confirmar Cancelamento
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
