import React from 'react';
import {
  Menu,
  ShoppingCart,
  ShieldAlert,
  Building2,
  GitBranch,
  User,
  LogOut,
  Lock,
} from 'lucide-react';
import { EmpresaTenant, ClienteB2B, UsuarioAutenticado } from '../types';
import { formatCNPJ, formatCurrencyBRL } from '../utils/formatters';
import { ThemeMode } from '../utils/theme';
import { ThemeToggle } from './ThemeToggle';

interface HeaderProps {
  activeTab: string;
  setActiveTab?: (tab: string) => void;
  empresaAtiva: EmpresaTenant;
  clienteAtivo: ClienteB2B;
  usuario: UsuarioAutenticado | null;
  onLogout: () => void;
  cartItemCount: number;
  cartTotal: number;
  openCart: () => void;
  onOpenMobileSidebar: () => void;
  isTenantLocked?: boolean;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

const TAB_TITLES: Record<string, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard B2B',
    subtitle: 'Visão geral financeira, curva de compras e limites de crédito',
  },
  catalogo: {
    title: 'Catálogo de Produtos & Preços',
    subtitle: 'Consulte estoque disponível e tabela diferenciada de preços',
  },
  digitacao: {
    title: 'Digitação Rápida de Pedidos',
    subtitle: 'Entrada expressa em lote por SKU ou importação de planilha CSV',
  },
  pedidos: {
    title: 'Gestão de Pedidos & Rastreio',
    subtitle: 'Acompanhe a esteira de faturamento, NF-e e status logístico',
  },
};

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  empresaAtiva,
  clienteAtivo,
  usuario,
  onLogout,
  cartItemCount,
  cartTotal,
  openCart,
  onOpenMobileSidebar,
  isTenantLocked = false,
  theme = 'light',
  onToggleTheme,
}) => {
  const limiteDisponivel = Math.max(
    0,
    clienteAtivo.limite_credito_total - clienteAtivo.limite_credito_utilizado
  );
  const pctUtilizado =
    clienteAtivo.limite_credito_total > 0
      ? (clienteAtivo.limite_credito_utilizado / clienteAtivo.limite_credito_total) * 100
      : 0;

  const currentTabInfo = TAB_TITLES[activeTab] || {
    title: 'Portal B2B',
    subtitle: 'Plataforma Corporativa',
  };

  return (
    <header className="sticky top-0 z-20 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 shadow-xs">
      <div className="px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
        {/* Left Side: Mobile Menu Button & Page Title / Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onOpenMobileSidebar}
            id="btn-open-sidebar-mobile"
            title="Abrir menu de navegação"
            className="lg:hidden p-2 rounded-xl text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-700 transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider hidden sm:inline-flex items-center gap-1">
                {isTenantLocked && <Lock className="w-3 h-3 text-blue-500" />}
                {empresaAtiva.nome_fantasia}
              </span>
              <span className="text-stone-300 dark:text-stone-700 hidden sm:inline">•</span>
              <h2 className="text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100 leading-tight truncate">
                {currentTabInfo.title}
              </h2>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 hidden sm:block truncate mt-0.5">
              {currentTabInfo.subtitle}
            </p>
          </div>
        </div>

        {/* Right Side: Credit Limit Info & Cart CTA */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {/* Active Branch Pill (Desktop) */}
          <div className="hidden xl:flex items-center gap-2 bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700/80 rounded-xl px-3 py-1.5 text-xs">
            <GitBranch className="w-3.5 h-3.5 text-amber-500" />
            <div className="text-left">
              <div className="font-semibold text-stone-800 dark:text-stone-200 truncate max-w-[160px]">
                {clienteAtivo.nome_fantasia}
              </div>
              <div className="text-[10px] text-stone-400 font-mono">
                {formatCNPJ(clienteAtivo.cnpj)}
              </div>
            </div>
          </div>

          {/* Credit Limit KPI (Medium to Large Screens) */}
          <div className="hidden md:flex items-center gap-3 bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700/80 rounded-xl px-3 py-1.5">
            <div className="text-right">
              <div className="text-[10px] text-stone-500 dark:text-stone-400 font-medium">
                Crédito Disponível
              </div>
              <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                {formatCurrencyBRL(limiteDisponivel)}
              </div>
            </div>
            <div className="w-16">
              <div className="w-full bg-stone-200 dark:bg-stone-700 h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full ${
                    pctUtilizado > 85
                      ? 'bg-red-500'
                      : pctUtilizado > 60
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, pctUtilizado)}%` }}
                />
              </div>
            </div>
            {clienteAtivo.titulos_vencidos_count > 0 && (
              <div
                title="Atenção: Há títulos em atraso que podem bloquear faturamento automático!"
                className="flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 rounded border border-rose-200 dark:border-rose-900"
              >
                <ShieldAlert className="w-3 h-3 text-rose-600 animate-pulse" />
                <span>Atraso</span>
              </div>
            )}
          </div>

          {/* Seletor de Modo Claro / Escuro */}
          {onToggleTheme && (
            <ThemeToggle
              theme={theme}
              onToggle={onToggleTheme}
              variant="header"
            />
          )}

          {/* Carrinho B2B CTA Button */}
          <button
            id="btn-abrir-carrinho"
            onClick={openCart}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs cursor-pointer relative"
          >
            <ShoppingCart className="w-4 h-4" />
            <span className="hidden sm:inline">Carrinho</span>
            {cartItemCount > 0 && (
              <span className="bg-amber-400 text-stone-950 font-black text-xs px-1.5 py-0.2 rounded-full">
                {cartItemCount}
              </span>
            )}
            {cartTotal > 0 && (
              <span className="hidden lg:inline font-mono text-xs text-blue-100 border-l border-blue-500 pl-2">
                {formatCurrencyBRL(cartTotal)}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
