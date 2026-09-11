import React, { useState } from 'react';
import {
  GitMerge,
  ArrowRight,
  ShieldCheck,
  AlertOctagon,
  FileCheck,
  Truck,
  CheckCircle2,
  Ban,
  HelpCircle,
  Lock,
  Layers,
} from 'lucide-react';
import { StatusPedido } from '../types';
import { STATUS_META, getAvailableTransitions } from '../utils/formatters';

export const StateDiagramView: React.FC = () => {
  const [selectedNode, setSelectedNode] = useState<StatusPedido>('aberto');

  const nodes: {
    id: StatusPedido;
    title: string;
    subtitle: string;
    actor: string;
    terminal?: boolean;
    colorClasses: string;
  }[] = [
    {
      id: 'aberto',
      title: 'Aberto',
      subtitle: 'Em digitação / Rascunho no carrinho',
      actor: 'Cliente (Comprador)',
      colorClasses: 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200',
    },
    {
      id: 'fechado',
      title: 'Fechado',
      subtitle: 'Enviado pelo cliente, aguarda aprovação',
      actor: 'Cliente (Comprador)',
      colorClasses: 'border-blue-400 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200',
    },
    {
      id: 'bloqueado',
      title: 'Bloqueado',
      subtitle: 'Aguardando liberação de crédito ou estoque',
      actor: 'Sistema / Motor de Risco Financeiro',
      colorClasses: 'border-red-400 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200',
    },
    {
      id: 'faturado',
      title: 'Faturado',
      subtitle: 'NF-e emitida e autorizada pela SEFAZ',
      actor: 'Financeiro / Faturamento ERP',
      colorClasses: 'border-purple-400 bg-purple-50 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200',
    },
    {
      id: 'enviado',
      title: 'Enviado',
      subtitle: 'Em trânsito / Entregue à transportadora',
      actor: 'Logística / Expedição',
      colorClasses: 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200',
    },
    {
      id: 'entregue',
      title: 'Entregue',
      subtitle: 'Confirmado pelo cliente / Canhoto assinado',
      actor: 'Cliente / Transportadora',
      terminal: true,
      colorClasses: 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200',
    },
    {
      id: 'cancelado_cliente',
      title: 'Cancelado Cliente',
      subtitle: 'Permitido APENAS se status = fechado ou bloqueado',
      actor: 'Cliente (Comprador)',
      terminal: true,
      colorClasses: 'border-stone-400 bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-200',
    },
    {
      id: 'cancelado_loja',
      title: 'Cancelado Loja',
      subtitle: 'Com justificativa obrigatória registrada em log',
      actor: 'Gestor da Indústria / Fábrica',
      terminal: true,
      colorClasses: 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200',
    },
  ];

  const allowedNext = getAvailableTransitions(selectedNode);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                Especificação de Engenharia de Software
              </span>
              <span className="text-[10px] bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded">
                Requisito 1.E & 3
              </span>
            </div>
            <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100 mt-1">
              Fluxograma & DFD da Máquina de Estados dos Pedidos
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Diagrama formal com atores, condições de guarda (guards), transições estritas e controle de auditoria por tenant.
            </p>
          </div>
        </div>
      </div>

      {/* Simulador Interativo de Nós */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-xs space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100 dark:border-stone-800">
          <span className="text-xs font-bold text-stone-700 dark:text-stone-300">
            Selecione um estado para inspecionar as transições válidas e regras de guarda:
          </span>
          <span className="text-xs text-blue-600 dark:text-blue-400 font-mono">
            Estado Atual Inspecionado: <strong>{selectedNode.toUpperCase()}</strong>
          </span>
        </div>

        {/* Grade de Estados */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {nodes.map((node) => {
            const isCurrent = selectedNode === node.id;
            const isAllowedNext = allowedNext.includes(node.id);

            return (
              <button
                key={node.id}
                onClick={() => setSelectedNode(node.id)}
                className={`p-4 rounded-xl border-2 text-left transition-all relative cursor-pointer ${
                  node.colorClasses
                } ${
                  isCurrent
                    ? 'ring-4 ring-blue-500/30 scale-[1.02] shadow-md'
                    : isAllowedNext
                    ? 'border-dashed border-emerald-500 animate-pulse'
                    : 'opacity-85 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-sm tracking-tight">{node.title}</span>
                  {node.terminal ? (
                    <span className="text-[10px] uppercase font-black px-1.5 py-0.5 rounded bg-stone-900 text-white dark:bg-white dark:text-stone-900">
                      Terminal
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-stone-500">
                      Passo Ativo
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed opacity-90">{node.subtitle}</p>
                <div className="mt-2.5 pt-2 border-t border-black/10 dark:border-white/10 text-[11px] font-medium opacity-75">
                  Ator: {node.actor}
                </div>

                {isAllowedNext && (
                  <div className="absolute -top-2 -right-2 bg-emerald-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-xs">
                    Transição Permitida ➔
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Detalhe da Transição Selecionada */}
        <div className="bg-stone-50 dark:bg-stone-800/60 p-4 rounded-xl border border-stone-200 dark:border-stone-700 text-xs space-y-2">
          <div className="flex items-center gap-2 font-bold text-stone-800 dark:text-stone-200">
            <GitMerge className="w-4 h-4 text-blue-600" />
            <span>Transições Permitidas a partir de "{selectedNode}":</span>
          </div>

          {allowedNext.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {allowedNext.map((dest) => (
                <span
                  key={dest}
                  className="bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 px-3 py-1 rounded-lg font-mono font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5 shadow-xs"
                >
                  <span>{selectedNode}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
                  <span className="text-emerald-600 dark:text-emerald-400">{dest}</span>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-stone-500 italic">
              Este é um estado terminal. Nenhuma nova transição pode ser efetuada a partir daqui.
            </p>
          )}
        </div>
      </div>

      {/* Tabela de Regras Estritas de Transição e Guarda */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-xs">
        <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 mb-4 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          Matriz de Transição e Condições de Guarda (Guards)
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-semibold border-b border-stone-200 dark:border-stone-700 uppercase">
              <tr>
                <th className="p-3">Estado Origem</th>
                <th className="p-3">Estado Destino</th>
                <th className="p-3">Ator Responsável</th>
                <th className="p-3">Condição de Guarda (Guard Condition)</th>
                <th className="p-3">Ação do Sistema</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
              <tr>
                <td className="p-3 font-mono font-bold text-amber-700">aberto</td>
                <td className="p-3 font-mono font-bold text-blue-700">fechado</td>
                <td className="p-3">Cliente (Comprador)</td>
                <td className="p-3">Itens válidos & Valor &gt; 0 & Limite de crédito suficiente</td>
                <td className="p-3 text-stone-600 dark:text-stone-400">Congela tabela de preços e registra data de emissão</td>
              </tr>
              <tr>
                <td className="p-3 font-mono font-bold text-amber-700">aberto</td>
                <td className="p-3 font-mono font-bold text-red-700">bloqueado</td>
                <td className="p-3">Motor de Crédito</td>
                <td className="p-3">Valor total estoura limite OU cliente possui títulos vencidos</td>
                <td className="p-3 text-stone-600 dark:text-stone-400">Notifica mesa de crédito e gera alerta operacional</td>
              </tr>
              <tr>
                <td className="p-3 font-mono font-bold text-blue-700">fechado</td>
                <td className="p-3 font-mono font-bold text-purple-700">faturado</td>
                <td className="p-3">ERP / SEFAZ</td>
                <td className="p-3">Estoque alocado e autorização da SEFAZ transmitida</td>
                <td className="p-3 text-stone-600 dark:text-stone-400">Gera chave NF-e (44 dígitos) e debita estoque fiscal</td>
              </tr>
              <tr>
                <td className="p-3 font-mono font-bold text-red-700">bloqueado</td>
                <td className="p-3 font-mono font-bold text-purple-700">faturado</td>
                <td className="p-3">Gerente Financeiro</td>
                <td className="p-3">Liberação manual com aval de crédito registrado</td>
                <td className="p-3 text-stone-600 dark:text-stone-400">Desbloqueia fila de produção e transmite para SEFAZ</td>
              </tr>
              <tr>
                <td className="p-3 font-mono font-bold text-purple-700">faturado</td>
                <td className="p-3 font-mono font-bold text-indigo-700">enviado</td>
                <td className="p-3">Logística / Fábrica</td>
                <td className="p-3">Coleta da carga confirmada pela transportadora</td>
                <td className="p-3 text-stone-600 dark:text-stone-400">Atribui código de rastreio e inicia contagem de previsão</td>
              </tr>
              <tr>
                <td className="p-3 font-mono font-bold text-indigo-700">enviado</td>
                <td className="p-3 font-mono font-bold text-emerald-700">entregue</td>
                <td className="p-3">Cliente / Motorista</td>
                <td className="p-3">Canhoto físico ou digital assinado sem ressalvas</td>
                <td className="p-3 text-stone-600 dark:text-stone-400">Estado terminal de sucesso; finaliza pedido no ERP</td>
              </tr>
              <tr className="bg-rose-50/40 dark:bg-rose-950/20">
                <td className="p-3 font-mono font-bold text-stone-700">fechado | bloqueado</td>
                <td className="p-3 font-mono font-bold text-stone-700">cancelado_cliente</td>
                <td className="p-3 font-semibold text-rose-700">Cliente (Comprador)</td>
                <td className="p-3 text-rose-800 dark:text-rose-300 font-medium">
                  Estritamente restrito a pedidos AINDA NÃO faturados
                </td>
                <td className="p-3 text-stone-600 dark:text-stone-400">Estorna reserva de estoque e restaura saldo de crédito</td>
              </tr>
              <tr className="bg-rose-50/40 dark:bg-rose-950/20">
                <td className="p-3 font-mono font-bold text-stone-700">Qualquer estado não terminal</td>
                <td className="p-3 font-mono font-bold text-rose-700">cancelado_loja</td>
                <td className="p-3 font-semibold text-rose-700">Gestor da Fábrica</td>
                <td className="p-3 text-rose-800 dark:text-rose-300 font-medium">
                  Justificativa textual OBRIGATÓRIA registrada no log
                </td>
                <td className="p-3 text-stone-600 dark:text-stone-400">Grava trilha em `pedido_historico_status` e notifica cliente</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
