import React, { useState } from 'react';
import {
  Database,
  Copy,
  Check,
  Download,
  ShieldCheck,
  KeyRound,
  Server,
  RefreshCw,
  Activity,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  TableProperties,
} from 'lucide-react';
import { MYSQL_MIGRATIONS_SQL } from '../data/migrationsSql';
import { DbConnectionStatus } from '../types';

interface DatabaseArchitectureViewProps {
  dbStatus: DbConnectionStatus | null;
  onRefreshStatus: () => void;
  onSeedDatabase: (force?: boolean) => void;
  isSeeding?: boolean;
}

export const DatabaseArchitectureView: React.FC<DatabaseArchitectureViewProps> = ({
  dbStatus,
  onRefreshStatus,
  onSeedDatabase,
  isSeeding = false,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(MYSQL_MIGRATIONS_SQL);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([MYSQL_MIGRATIONS_SQL], { type: 'text/sql;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'b2bweb_schema.sql');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const tableDescriptions: Record<string, { label: string; desc: string }> = {
    empresas: { label: 'Empresas / Tenants', desc: 'Isolamento primário multi-indústria' },
    usuarios: { label: 'Usuários do Sistema', desc: 'Compradores, gestores e analistas' },
    tabelas_preco: { label: 'Tabelas de Preço', desc: 'Fatores multiplicadores por cliente' },
    produtos: { label: 'Catálogo de Produtos', desc: 'Itens com estoque e múltiplos' },
    regras_desconto_volume: { label: 'Descontos por Volume', desc: 'Faixas progressivas de quantidade' },
    grupos_economicos: { label: 'Grupos Econômicos', desc: 'Holdings, redes e cooperativas' },
    clientes: { label: 'Clientes (Matriz/Filiais)', desc: 'CNPJs, limites de crédito e saldos' },
    usuarios_clientes_acesso: { label: 'Permissões de Acesso', desc: 'Vínculo N:N usuário x CNPJ filial' },
    pedidos: { label: 'Pedidos B2B', desc: 'Cabeçalhos, crédito e controle' },
    pedido_itens: { label: 'Itens dos Pedidos', desc: 'Linhas com preços praticados e volume' },
    pedido_historico_status: { label: 'Trilha de Auditoria', desc: 'Histórico estrito da máquina de estados' },
    titulos_financeiros: { label: 'Títulos Financeiros', desc: 'Duplicatas, boletos e inadimplência' },
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Live Remote MySQL Status Banner */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-100 dark:border-stone-800 pb-5">
          <div className="flex items-center gap-3">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
              dbStatus?.connected ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400' : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
            }`}>
              <Database className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  dbStatus?.connected
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border-emerald-800'
                    : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/80 dark:text-amber-300 dark:border-amber-800'
                }`}>
                  <span className={`w-2 h-2 rounded-full ${dbStatus?.connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                  {dbStatus?.connected ? 'Conexão Ativa com Banco Real' : 'Aguardando Conexão'}
                </span>
                <span className="text-xs text-stone-500 font-mono">
                  MySQL {dbStatus?.version || '8.0+'}
                </span>
              </div>
              <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100 mt-1">
                Servidor MySQL: <span className="font-mono text-blue-600 dark:text-blue-400">{dbStatus?.host || '—'}:{dbStatus?.port || '—'}</span>
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Schema: <strong className="font-mono text-stone-800 dark:text-stone-200">{dbStatus?.database || '—'}</strong> • Usuário: <strong className="font-mono text-stone-800 dark:text-stone-200">{dbStatus?.user || '—'}</strong> • Latência de Rede: <strong className="font-mono text-emerald-600">{dbStatus?.latencyMs || 0} ms</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={onRefreshStatus}
              id="btn-refresh-db-status"
              className="bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 text-xs font-bold px-3.5 py-2.5 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Atualizar Métricas</span>
            </button>
            <button
              onClick={() => onSeedDatabase(false)}
              disabled={isSeeding}
              id="btn-seed-database"
              className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <HardDrive className="w-4 h-4" />
              <span>{isSeeding ? 'Populando...' : 'Sincronizar Banco (Seed)'}</span>
            </button>
          </div>
        </div>

        {/* Real-time Tables Metric Grid */}
        <div className="mt-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-xs font-bold text-stone-700 dark:text-stone-300">
              <TableProperties className="w-4 h-4 text-blue-600" />
              <span>Contagem de Registros em Tempo Real (12 Tabelas)</span>
            </div>
            <span className="text-[11px] text-stone-500">
              Isolamento por Tenant <code className="font-mono text-blue-600">empresa_id</code>
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {Object.entries(tableDescriptions).map(([tableName, info]) => {
              const count = dbStatus?.tableCounts?.[tableName] ?? 0;
              return (
                <div
                  key={tableName}
                  className="bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/80 rounded-xl p-3 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <code className="text-xs font-mono font-bold text-stone-800 dark:text-stone-200">
                        {tableName}
                      </code>
                      <span className="text-xs font-mono font-black text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/80 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-900">
                        {count} {count === 1 ? 'linha' : 'linhas'}
                      </span>
                    </div>
                    <div className="text-[11px] font-medium text-stone-600 dark:text-stone-300 mt-1">
                      {info.label}
                    </div>
                  </div>
                  <div className="text-[10px] text-stone-400 dark:text-stone-500 mt-1.5 line-clamp-1">
                    {info.desc}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* DDL & Migrations Header */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                Modelagem Relacional Multi-Empresa
              </span>
              <span className="text-[10px] bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 font-bold px-2 py-0.5 rounded">
                Database: b2bweb | MySQL 8.0+ / InnoDB
              </span>
            </div>
            <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100 mt-1">
              Estrutura DDL & Scripts de Migrations do MySQL
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Script DDL completo da base <code className="font-mono text-blue-600 font-semibold">b2bweb</code> com 12 tabelas relacionais, isolamento estrito por tenant (<code className="font-mono text-blue-600 font-semibold">empresa_id</code>), matriz/filiais, trilha de auditoria e índices compostos de alta performance.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 text-xs font-bold px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copiado!' : 'Copiar SQL'}</span>
            </button>
            <button
              onClick={handleDownload}
              className="bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold px-3.5 py-2 rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Baixar .sql</span>
            </button>
          </div>
        </div>
      </div>

      {/* Cards de Resumo da Arquitetura */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center gap-2.5 text-blue-600 font-bold text-sm mb-2">
            <Server className="w-4 h-4" />
            <span>Padrão de Multi-Tenancy</span>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            <strong>Row-Level Tenant Isolation:</strong> Todas as tabelas compartilhadas possuem a coluna <code className="font-mono bg-stone-100 dark:bg-stone-800 px-1 py-0.5 rounded">empresa_id</code> com chave estrangeira e restrição <code className="font-mono bg-stone-100 dark:bg-stone-800 px-1 py-0.5 rounded">ON DELETE CASCADE</code>.
          </p>
        </div>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center gap-2.5 text-emerald-600 font-bold text-sm mb-2">
            <KeyRound className="w-4 h-4" />
            <span>Índices Tenant-Aware</span>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            Índices compostos indexando sempre o tenant primeiro: <code className="font-mono bg-stone-100 dark:bg-stone-800 px-1 py-0.5 rounded">(empresa_id, cnpj)</code>, <code className="font-mono bg-stone-100 dark:bg-stone-800 px-1 py-0.5 rounded">(empresa_id, status)</code> e restrições únicas por tenant.
          </p>
        </div>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center gap-2.5 text-purple-600 font-bold text-sm mb-2">
            <ShieldCheck className="w-4 h-4" />
            <span>Trilha de Auditoria & Logs</span>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            A tabela <code className="font-mono bg-stone-100 dark:bg-stone-800 px-1 py-0.5 rounded">pedido_historico_status</code> audita cada transição de estado da máquina de estados com autor, tipo de agente e justificativa obrigatória.
          </p>
        </div>
      </div>

      {/* Code Viewer */}
      <div className="bg-stone-950 text-stone-200 rounded-2xl overflow-hidden border border-stone-800 shadow-xl">
        <div className="bg-stone-900 px-4 py-2.5 border-b border-stone-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <div className="flex gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80 inline-block" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80 inline-block" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 inline-block" />
            </div>
            <span className="font-mono text-stone-400 ml-2">b2bweb_schema.sql</span>
          </div>
          <span className="text-stone-400 font-mono text-[11px]">MySQL 8.0 DDL Script (12 Tabelas)</span>
        </div>

        <pre className="p-5 font-mono text-xs overflow-x-auto leading-relaxed max-h-[600px] scrollbar-thin text-stone-300">
          <code>{MYSQL_MIGRATIONS_SQL}</code>
        </pre>
      </div>
    </div>
  );
};
