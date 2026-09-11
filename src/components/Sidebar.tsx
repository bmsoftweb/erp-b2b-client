import React from 'react';
import {
  LayoutDashboard,
  Package,
  FileSpreadsheet,
  Clock,
  ShoppingCart,
  GitBranch,
  LogOut,
  X,
  User,
} from 'lucide-react';
import { EmpresaTenant, ClienteB2B, UsuarioAutenticado } from '../types';
import { formatCNPJ, formatCurrencyBRL } from '../utils/formatters';
import { ThemeMode } from '../utils/theme';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  empresaAtiva: EmpresaTenant;
  empresas: EmpresaTenant[];
  setEmpresaAtiva: (empresa: EmpresaTenant) => void;
  clienteAtivo: ClienteB2B;
  clientesDoGrupo: ClienteB2B[];
  setClienteAtivo: (cliente: ClienteB2B) => void;
  usuario: UsuarioAutenticado | null;
  onLogout: () => void;
  cartItemCount: number;
  cartTotal: number;
  openCart: () => void;
  pedidosCount: number;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  isTenantLocked?: boolean;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  clienteAtivo,
  clientesDoGrupo,
  setClienteAtivo,
  usuario,
  onLogout,
  cartItemCount,
  cartTotal,
  openCart,
  pedidosCount,
  isOpenMobile,
  onCloseMobile,
}) => {
  const menuItems = [
    {
      id: 'dashboard',
      label: 'Dashboard B2B',
      description: 'Visão Geral & Métricas',
      icon: LayoutDashboard,
    },
    {
      id: 'catalogo',
      label: 'Catálogo de Produtos',
      description: 'Preços & Descontos por Volume',
      icon: Package,
    },
    {
      id: 'digitacao',
      label: 'Digitação Rápida',
      description: 'Pedido Express por SKU / CSV',
      icon: FileSpreadsheet,
    },
    {
      id: 'pedidos',
      label: 'Pedidos & Rastreio',
      description: 'Histórico, NFe & Status',
      icon: Clock,
      badge: pedidosCount > 0 ? pedidosCount : undefined,
    },
  ];

  const handleNavClick = (tabId: string) => {
    setActiveTab(tabId);
    onCloseMobile();
  };

  const handleOpenCartClick = () => {
    openCart();
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border-r border-stone-200 dark:border-stone-800 select-none">
      {/* Brand Header */}
      <div className="p-4 border-b border-stone-200 dark:border-stone-800/80 flex items-center justify-between gap-3 bg-stone-50/50 dark:bg-transparent">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 px-3 min-w-11 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-sm tracking-widest shadow-md shrink-0">
            B2B
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-stone-900 dark:text-white leading-tight truncate">
              Portal de Compras
            </h1>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
              Plataforma Corporativa
            </p>
          </div>
        </div>

        {/* Mobile close button */}
        <button
          onClick={onCloseMobile}
          id="btn-close-sidebar-mobile"
          title="Fechar menu lateral"
          className="lg:hidden p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Seção Filial / Unidade Compradora */}
      <div className="p-3 border-b border-stone-200 dark:border-stone-800/80 bg-stone-50 dark:bg-stone-950/40">
        {/* Filial / Unidade Compradora (Alternância entre unidades do mesmo grupo econômico) */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="sidebar-select-filial"
              className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1"
            >
              <GitBranch className="w-3 h-3 text-amber-500 dark:text-amber-400" />
              <span>Unidade Compradora</span>
            </label>
            {clientesDoGrupo.length > 1 && (
              <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                {clientesDoGrupo.length} unidades
              </span>
            )}
          </div>
          <select
            id="sidebar-select-filial"
            value={clienteAtivo.id}
            onChange={(e) => {
              const sel = clientesDoGrupo.find((c) => c.id === e.target.value);
              if (sel) setClienteAtivo(sel);
            }}
            className="w-full text-xs bg-white dark:bg-stone-800/90 text-amber-700 dark:text-amber-300 font-medium border border-stone-300 dark:border-stone-700/80 rounded-lg px-2.5 py-1.5 focus:outline-hidden focus:ring-2 focus:ring-amber-500 cursor-pointer transition-colors shadow-2xs"
          >
            {clientesDoGrupo.map((c) => (
              <option key={c.id} value={c.id} className="bg-white dark:bg-stone-900 text-stone-900 dark:text-white">
                {c.tipo_unidade === 'matriz' ? '[MATRIZ]' : '[FILIAL]'} {c.nome_fantasia}
              </option>
            ))}
          </select>
          <div className="mt-1 flex items-center justify-between text-[10px] text-stone-500 dark:text-stone-400 px-0.5">
            <span className="font-mono">{formatCNPJ(clienteAtivo.cnpj)}</span>
            <span className="capitalize">{clienteAtivo.cidade}/{clienteAtivo.uf}</span>
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        <div className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-400">
          Navegação Principal
        </div>

        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              id={`sidebar-nav-${item.id}`}
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer group ${
                isActive
                  ? 'bg-blue-600 text-white font-semibold shadow-xs'
                  : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:text-stone-300 dark:hover:bg-stone-800/70 dark:hover:text-white'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                    isActive
                      ? 'text-white'
                      : 'text-stone-400 group-hover:text-blue-600 dark:text-stone-400 dark:group-hover:text-blue-400'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs leading-none truncate">{item.label}</div>
                  <div
                    className={`text-[10px] mt-0.5 truncate ${
                      isActive ? 'text-blue-100' : 'text-stone-400 dark:text-stone-500'
                    }`}
                  >
                    {item.description}
                  </div>
                </div>
              </div>

              {item.badge !== undefined && (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                    isActive
                      ? 'bg-blue-800 text-white'
                      : 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300 group-hover:bg-stone-300 dark:group-hover:bg-stone-700'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        {/* Carrinho B2B Shortcut Button inside Sidebar */}
        <div className="pt-2">
          <button
            id="sidebar-btn-carrinho"
            onClick={handleOpenCartClick}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer border ${
              cartItemCount > 0
                ? 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20'
                : 'border-stone-200 text-stone-600 hover:bg-stone-100 dark:border-stone-800 dark:text-stone-300 dark:hover:bg-stone-800/70'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <ShoppingCart
                className={`w-4 h-4 shrink-0 ${
                  cartItemCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-stone-400'
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold leading-none truncate">
                  Carrinho de Compras
                </div>
                <div className="text-[10px] text-stone-500 dark:text-stone-400 mt-0.5 truncate">
                  {cartItemCount > 0
                    ? `${cartItemCount} item(ns) • ${formatCurrencyBRL(cartTotal)}`
                    : 'Nenhum item adicionado'}
                </div>
              </div>
            </div>

            {cartItemCount > 0 && (
              <span className="bg-amber-500 text-white dark:bg-amber-400 dark:text-stone-950 font-bold text-[10px] px-1.5 py-0.5 rounded-full">
                {cartItemCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* User Profile & Logout Bottom Bar */}
      <div className="p-3 border-t border-stone-200 dark:border-stone-800/80 flex items-center justify-between gap-2 bg-stone-50 dark:bg-stone-950/60">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 flex items-center justify-center font-semibold text-xs shrink-0">
            {usuario?.nome ? usuario.nome.charAt(0).toUpperCase() : <User className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-stone-900 dark:text-white truncate leading-tight">
              {usuario?.nome || 'Comprador B2B'}
            </div>
            <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
              {usuario?.email || clienteAtivo.cnpj}
            </div>
          </div>
        </div>

        <button
          id="sidebar-btn-logout"
          onClick={onLogout}
          title="Encerrar sessão"
          className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/50 transition-colors cursor-pointer shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 h-screen sticky top-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Backdrop & Off-Canvas Drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-stone-950/70 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          {/* Drawer Menu */}
          <div className="relative flex-1 flex flex-col max-w-xs w-full h-full shadow-2xl z-10 animate-in slide-in-from-left duration-200">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
