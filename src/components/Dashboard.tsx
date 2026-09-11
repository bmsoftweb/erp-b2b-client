import React from 'react';
import {
  TrendingUp,
  CreditCard,
  AlertOctagon,
  Clock,
  RotateCw,
  Truck,
  ArrowRight,
  Package,
  Calendar,
  CheckCircle2,
  FileText,
  BadgeAlert,
  Layers,
  ChevronRight,
} from 'lucide-react';
import { ClienteB2B, PedidoB2B, TituloFinanceiro, CurvaABCItem, ItemCarrinho, ProdutoB2B } from '../types';
import { formatCurrencyBRL, formatDateBR, STATUS_META } from '../utils/formatters';

interface DashboardProps {
  cliente: ClienteB2B;
  pedidos: PedidoB2B[];
  titulos: TituloFinanceiro[];
  curvaABC: CurvaABCItem[];
  produtos: ProdutoB2B[];
  onRepetirPedido: (itens: { produto: ProdutoB2B; quantidade: number }[]) => void;
  onVerPedidos: () => void;
  onVerCatalogo: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  cliente,
  pedidos,
  titulos,
  curvaABC,
  produtos,
  onRepetirPedido,
  onVerPedidos,
  onVerCatalogo,
}) => {
  // KPIs Cálculos
  const pedidosCliente = pedidos.filter((p) => p.cliente_id === cliente.id);
  const totalPedidosMes = pedidosCliente.length;
  const valorPedidosMes = pedidosCliente.reduce((acc, p) => acc + p.valor_total, 0);

  const pedidosEmProcesso = pedidosCliente.filter((p) =>
    ['fechado', 'bloqueado', 'faturado'].includes(p.status)
  );
  const valorEmProcesso = pedidosEmProcesso.reduce((acc, p) => acc + p.valor_total, 0);

  const limiteTotal = cliente.limite_credito_total;
  const limiteUtilizado = cliente.limite_credito_utilizado;
  const limiteDisponivel = Math.max(0, limiteTotal - limiteUtilizado);
  const pctUsoLimite = limiteTotal > 0 ? (limiteUtilizado / limiteTotal) * 100 : 0;

  const titulosAberto = titulos.filter((t) => t.status === 'aberto');
  const valorTitulosAberto = titulosAberto.reduce((acc, t) => acc + t.valor, 0);
  const titulosVencidos = titulos.filter((t) => t.status === 'vencido');
  const valorTitulosVencidos = titulosVencidos.reduce((acc, t) => acc + t.valor, 0);

  // Último Pedido Realizado
  const ultimoPedido = pedidosCliente.length > 0 ? pedidosCliente[0] : null;

  // Pedidos em Trânsito / Linha do Tempo
  const pedidosEmTransito = pedidosCliente.filter((p) =>
    ['enviado', 'faturado', 'fechado'].includes(p.status)
  );

  const handleReordenarUltimo = () => {
    if (!ultimoPedido) return;
    const itensParaCarrinho = ultimoPedido.itens.map((it) => {
      const prod = produtos.find((p) => p.id === it.produto_id) || {
        id: it.produto_id,
        empresa_id: ultimoPedido.empresa_id,
        sku: it.sku,
        ean: '',
        descricao: it.descricao,
        categoria: 'Geral',
        aplicacao: 'Reposição B2B',
        unidade_medida: it.unidade as any,
        multiplo_venda: 1,
        estoque_disponivel: 100,
        estoque_minimo: 10,
        preco_base: it.preco_tabela,
        imagem_url: '',
        regras_volume: [],
        status_estoque: 'pronta_entrega' as any,
        ncm: '',
      };
      return {
        produto: prod,
        quantidade: it.quantidade,
      };
    });
    onRepetirPedido(itensParaCarrinho);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Alerta de Inadimplência / Atenção Financeira se houver títulos vencidos */}
      {titulosVencidos.length > 0 && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border-l-4 border-rose-600 p-4 rounded-r-xl shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-900/60 flex items-center justify-center text-rose-700 shrink-0">
              <AlertOctagon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200">
                Alerta Financeiro: {titulosVencidos.length} título(s) vencido(s) no valor de{' '}
                {formatCurrencyBRL(valorTitulosVencidos)}
              </h3>
              <p className="text-xs text-rose-700 dark:text-rose-300">
                Identificamos faturas pendentes. Novos pedidos podem entrar com status{' '}
                <span className="font-semibold underline">"bloqueado"</span> até a quitação ou aval da gerência comercial.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono bg-rose-200/80 dark:bg-rose-900 px-2.5 py-1 rounded text-rose-900 dark:text-rose-100 font-semibold">
              DOC-2026-871 (Venceu em 01/09/2026)
            </span>
          </div>
        </div>
      )}

      {/* Grid de 4 KPIs Vitais do Negócio B2B */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Pedidos Realizados (Mês vs Ano) */}
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
              Pedidos Realizados (Mês / Ano)
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="text-2xl font-bold text-stone-900 dark:text-stone-100">
              {formatCurrencyBRL(valorPedidosMes)}
            </div>
            <div className="text-xs text-stone-500 mt-1 flex items-center gap-1.5">
              <span className="font-semibold text-blue-600 dark:text-blue-400">
                {totalPedidosMes} pedidos no mês
              </span>
              <span>• Acum. Ano: R$ 342.800,00</span>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-stone-100 dark:border-stone-800 text-[11px] text-emerald-600 font-medium flex items-center gap-1">
            <span>+14.8% vs. mesmo mês do ano anterior</span>
          </div>
        </div>

        {/* KPI 2: Pedidos em Faturamento / Produção */}
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
              Em Faturamento / Produção
            </span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="text-2xl font-bold text-purple-900 dark:text-purple-200">
              {formatCurrencyBRL(valorEmProcesso)}
            </div>
            <div className="text-xs text-stone-500 mt-1">
              <span className="font-semibold text-purple-600">
                {pedidosEmProcesso.length} pedidos em andamento
              </span>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-stone-100 dark:border-stone-800 text-[11px] text-stone-500 flex items-center justify-between">
            <span>1 em análise de crédito</span>
            <span className="font-semibold text-stone-700 dark:text-stone-300">Tempo médio: 48h</span>
          </div>
        </div>

        {/* KPI 3: Limite de Crédito B2B Disponível vs Utilizado */}
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
              Limite de Crédito B2B
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              {formatCurrencyBRL(limiteDisponivel)}
            </div>
            <div className="text-xs text-stone-500 mt-1">
              <span>Concedido: {formatCurrencyBRL(limiteTotal)}</span>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-stone-100 dark:border-stone-800">
            <div className="flex justify-between text-[11px] text-stone-500 mb-1">
              <span>Utilizado: {formatCurrencyBRL(limiteUtilizado)}</span>
              <span className="font-bold">{pctUsoLimite.toFixed(0)}%</span>
            </div>
            <div className="w-full bg-stone-100 dark:bg-stone-800 h-2 rounded-full overflow-hidden">
              <div
                className={`h-full ${
                  pctUsoLimite > 80 ? 'bg-rose-500' : pctUsoLimite > 50 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, pctUsoLimite)}%` }}
              />
            </div>
          </div>
        </div>

        {/* KPI 4: Integração Financeira (Títulos a Vencer x Vencidos) */}
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
              Títulos a Vencer / Vencidos
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="text-2xl font-bold text-stone-900 dark:text-stone-100">
              {formatCurrencyBRL(valorTitulosAberto)}
            </div>
            <div className="text-xs text-stone-500 mt-1">
              <span>{titulosAberto.length} títulos vincendos nos próx. 30 dias</span>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-stone-100 dark:border-stone-800 text-[11px] flex items-center justify-between">
            {titulosVencidos.length > 0 ? (
              <span className="font-bold text-rose-600 flex items-center gap-1">
                <BadgeAlert className="w-3.5 h-3.5" />
                {titulosVencidos.length} em atraso ({formatCurrencyBRL(valorTitulosVencidos)})
              </span>
            ) : (
              <span className="text-emerald-600 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> 100% Adimplente
              </span>
            )}
            <span className="text-stone-400">Banco Itaú B2B</span>
          </div>
        </div>
      </div>

      {/* Grid Principal: Último Pedido (Destaque) + Linha do Tempo de Entregas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Card: Último Pedido & Reordenar Rápido ("Repetir Pedido") */}
        <div className="lg:col-span-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-100 dark:border-stone-800">
              <div>
                <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">
                  Agilidade de Compra B2B
                </span>
                <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  Último Pedido Realizado
                  {ultimoPedido && (
                    <span className="font-mono text-sm font-semibold text-stone-500">
                      ({ultimoPedido.numero_pedido})
                    </span>
                  )}
                </h3>
              </div>
              {ultimoPedido && (
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-full border ${
                      STATUS_META[ultimoPedido.status].bg
                    } ${STATUS_META[ultimoPedido.status].color} ${
                      STATUS_META[ultimoPedido.status].border
                    }`}
                  >
                    {STATUS_META[ultimoPedido.status].label}
                  </span>
                </div>
              )}
            </div>

            {ultimoPedido ? (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-stone-50 dark:bg-stone-800/50 p-3.5 rounded-xl text-xs">
                  <div>
                    <span className="text-stone-500 block">Data de Emissão:</span>
                    <span className="font-semibold text-stone-800 dark:text-stone-200">
                      {formatDateBR(ultimoPedido.data_emissao)}
                    </span>
                  </div>
                  <div>
                    <span className="text-stone-500 block">Previsão Entrega:</span>
                    <span className="font-semibold text-stone-800 dark:text-stone-200">
                      {formatDateBR(ultimoPedido.data_previsao_entrega)}
                    </span>
                  </div>
                  <div>
                    <span className="text-stone-500 block">Cond. Pagamento:</span>
                    <span className="font-semibold text-stone-800 dark:text-stone-200">
                      {ultimoPedido.condicao_pagamento}
                    </span>
                  </div>
                  <div>
                    <span className="text-stone-500 block">Valor Total:</span>
                    <span className="font-bold text-sm text-blue-700 dark:text-blue-400">
                      {formatCurrencyBRL(ultimoPedido.valor_total)}
                    </span>
                  </div>
                </div>

                {/* Itens do Último Pedido */}
                <div>
                  <h4 className="text-xs font-bold text-stone-600 dark:text-stone-400 uppercase tracking-wider mb-2">
                    Itens deste Pedido ({ultimoPedido.itens.length}):
                  </h4>
                  <div className="divide-y divide-stone-100 dark:divide-stone-800 border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden text-xs">
                    {ultimoPedido.itens.map((it) => (
                      <div
                        key={it.id}
                        className="p-3 bg-white dark:bg-stone-900 flex items-center justify-between gap-3 hover:bg-stone-50 dark:hover:bg-stone-800/40 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                              {it.sku}
                            </span>
                            <span className="text-[10px] bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 rounded text-stone-600">
                              {it.unidade}
                            </span>
                          </div>
                          <p className="text-stone-700 dark:text-stone-300 truncate mt-0.5">
                            {it.descricao}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-bold text-stone-800 dark:text-stone-200 block">
                            {it.quantidade} {it.unidade} x {formatCurrencyBRL(it.preco_praticado)}
                          </span>
                          <span className="text-[11px] font-semibold text-stone-500">
                            Total: {formatCurrencyBRL(it.valor_total)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-stone-500 py-6 text-center">Nenhum pedido recente localizado.</p>
            )}
          </div>

          {/* Botão de Repetir Pedido Rápido */}
          {ultimoPedido && (
            <div className="mt-6 pt-4 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-stone-500">
                <span>Clique para carregar estes mesmos itens diretamente no carrinho de compras.</span>
              </div>
              <button
                id="btn-repetir-pedido"
                onClick={handleReordenarUltimo}
                className="bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
                Repetir Pedido Agora (Reordenar)
              </button>
            </div>
          )}
        </div>

        {/* Linha do Tempo / Status de Entregas em Trânsito */}
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-stone-800">
              <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Truck className="w-4 h-4 text-blue-600" />
                Status de Entregas
              </h3>
              <span className="text-[11px] font-semibold text-stone-500">
                {pedidosEmTransito.length} em trânsito/processo
              </span>
            </div>

            <div className="mt-4 space-y-4">
              {pedidosEmTransito.length > 0 ? (
                pedidosEmTransito.slice(0, 3).map((ped) => (
                  <div
                    key={ped.id}
                    className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-800/40 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-stone-800 dark:text-stone-200">
                        {ped.numero_pedido}
                      </span>
                      <span
                        className={`font-semibold px-2 py-0.5 rounded text-[10px] border ${
                          STATUS_META[ped.status].bg
                        } ${STATUS_META[ped.status].color} ${STATUS_META[ped.status].border}`}
                      >
                        {STATUS_META[ped.status].label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
                      <Truck className="w-3.5 h-3.5 text-stone-400" />
                      <span className="truncate">{ped.transportadora_nome}</span>
                    </div>

                    {ped.codigo_rastreio && (
                      <div className="font-mono text-[11px] text-blue-600 dark:text-blue-400 font-semibold">
                        Rastreio: {ped.codigo_rastreio}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-stone-500 pt-1 border-t border-stone-200/60 dark:border-stone-700">
                      <span>Previsão:</span>
                      <span className="font-semibold text-stone-700 dark:text-stone-300">
                        {formatDateBR(ped.data_previsao_entrega)}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-xs text-stone-500">
                  Nenhum pedido com expedição pendente no momento.
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-800">
            <button
              onClick={onVerPedidos}
              className="w-full text-xs font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-800 flex items-center justify-center gap-1 py-1 cursor-pointer"
            >
              <span>Ver todos os pedidos e notas fiscais</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Gráfico de Curva ABC de Compras (Últimos 6 Meses) */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-stone-100 dark:border-stone-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                Inteligência Comercial B2B
              </span>
              <span className="text-[10px] bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded font-mono text-stone-500">
                Últimos 6 meses
              </span>
            </div>
            <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100 mt-0.5">
              Curva ABC de Compras por SKU
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Produtos mais adquiridos ordenados por volume financeiro. Classe A concentra ~80% do faturamento total.
            </p>
          </div>

          {/* Legenda ABC */}
          <div className="flex items-center gap-3 text-xs font-semibold">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-blue-600 inline-block" />
              <span>Classe A (Alto Impacto ~80%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" />
              <span>Classe B (Médio ~15%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-stone-400 inline-block" />
              <span>Classe C (Cauda Longa ~5%)</span>
            </div>
          </div>
        </div>

        {/* Visualizador de Barras da Curva ABC */}
        <div className="mt-6 space-y-4">
          {curvaABC.map((item, index) => {
            const maxVal = curvaABC[0].valor_total_faturado;
            const barWidth = Math.max(8, (item.valor_total_faturado / maxVal) * 100);

            return (
              <div key={item.sku} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-6 h-6 rounded-md flex items-center justify-center font-black text-xs text-white ${
                        item.classe === 'A'
                          ? 'bg-blue-600'
                          : item.classe === 'B'
                          ? 'bg-amber-500'
                          : 'bg-stone-500'
                      }`}
                    >
                      {item.classe}
                    </span>
                    <span className="font-mono font-bold text-stone-800 dark:text-stone-200">
                      {item.sku}
                    </span>
                    <span className="text-stone-600 dark:text-stone-400 hidden sm:inline">
                      — {item.descricao}
                    </span>
                    <span className="text-[10px] bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 rounded text-stone-500">
                      {item.categoria}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-right">
                    <span className="text-stone-500 font-medium">
                      {item.quantidade_comprada_6m} un faturadas
                    </span>
                    <span className="font-bold text-stone-900 dark:text-stone-100 min-w-28">
                      {formatCurrencyBRL(item.valor_total_faturado)}
                    </span>
                    <span className="font-mono text-[11px] text-stone-400 w-12 text-right">
                      {item.participacao_acumulada_pct}%
                    </span>
                  </div>
                </div>

                {/* Progress bar visual */}
                <div className="w-full bg-stone-100 dark:bg-stone-800 h-2.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 rounded-full ${
                      item.classe === 'A'
                        ? 'bg-blue-600'
                        : item.classe === 'B'
                        ? 'bg-amber-500'
                        : 'bg-stone-400'
                    }`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Rodapé Curva ABC com CTA para o Catálogo */}
        <div className="mt-6 pt-4 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-stone-500">
            Acompanhe a curva de demanda dos seus insumos prioritários e garanta tabelas especiais por volume.
          </span>
          <button
            onClick={onVerCatalogo}
            className="text-blue-700 dark:text-blue-400 font-bold hover:underline flex items-center gap-1 cursor-pointer"
          >
            Ver produtos com desconto por volume no catálogo
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
