import React, { useLayoutEffect, useState } from 'react';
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
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  type LucideIcon,
} from 'lucide-react';
import { EmpresaTenant, ClienteB2B, UsuarioAutenticado } from '../types';
import { formatCNPJ, formatCurrencyBRL } from '../utils/formatters';
import { ThemeMode } from '../utils/theme';

const CHAVE_RECOLHIDO = 'b2b_menu_recolhido';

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

type Item = { id: string; label: string; icon: LucideIcon; badge?: number };

/** Menu lateral no desenho do erp-compras: grupos com título, recolhível (só ícones), usuário/tema/sair no pé */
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
  theme = 'light',
  onToggleTheme,
}) => {
  // Desktop: recolhido (só os ícones), lembrado neste navegador
  const [recolhido, setRecolhido] = useState(() => {
    try {
      return localStorage.getItem(CHAVE_RECOLHIDO) === '1';
    } catch {
      return false;
    }
  });

  // A área de trabalho usa --larg-menu como margem esquerda
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--larg-menu', recolhido ? '4rem' : '16rem');
  }, [recolhido]);

  const alternar = () =>
    setRecolhido((r) => {
      try {
        localStorage.setItem(CHAVE_RECOLHIDO, r ? '0' : '1');
      } catch {
        // sem storage: vale só até recarregar
      }
      return !r;
    });

  const grupos: { titulo: string; itens: Item[] }[] = [
    {
      titulo: 'Compras',
      itens: [
        { id: 'catalogo', label: 'Catálogo de produtos', icon: Package },
        { id: 'digitacao', label: 'Digitação rápida', icon: FileSpreadsheet },
        { id: 'pedidos', label: 'Pedidos e rastreio', icon: Clock, badge: pedidosCount || undefined },
      ],
    },
    {
      titulo: 'Acompanhamento',
      itens: [{ id: 'dashboard', label: 'Painel', icon: LayoutDashboard }],
    },
  ];

  const navegar = (id: string) => {
    setActiveTab(id);
    onCloseMobile();
  };

  const linha = (ativo: boolean, rec: boolean) =>
    `relative w-full flex items-center ${rec ? 'justify-center' : 'pl-4 pr-3 justify-between'} py-[11px] text-left transition-colors group border-l-2 cursor-pointer ${
      ativo
        ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-300'
        : 'border-transparent text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:text-stone-300 dark:hover:bg-stone-800/70 dark:hover:text-white'
    }`;

  const contador = (n: number, cor: string, rec: boolean) =>
    rec ? (
      <span className={`absolute top-1.5 right-3 min-w-4 h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center ${cor}`}>{n}</span>
    ) : (
      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${cor}`}>{n}</span>
    );

  const conteudo = (rec: boolean) => (
    <div className="flex flex-col h-full bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border-r border-stone-200 dark:border-stone-800 select-none">
      {/* Marca: mesma altura do header da área de trabalho */}
      <div className={`h-[var(--altura-topo)] shrink-0 ${rec ? 'justify-center' : 'px-4 justify-between'} border-b border-stone-200 dark:border-stone-800/80 flex items-center gap-3 bg-stone-50/50 dark:bg-transparent`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shrink-0">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div className={rec ? 'hidden' : 'min-w-0'}>
            <h1 className="text-sm font-bold text-stone-900 dark:text-white leading-tight truncate">Portal B2B</h1>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">Pedidos ao fornecedor</p>
          </div>
        </div>
        <button
          onClick={onCloseMobile}
          title="Fechar menu lateral"
          className="lg:hidden p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Unidade compradora (some com o menu recolhido) */}
      {!rec && (
        <div className="p-3 border-b border-stone-200 dark:border-stone-800/80 bg-stone-50 dark:bg-stone-950/40">
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="sidebar-select-filial"
              className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1"
            >
              <GitBranch className="w-3 h-3 text-amber-500 dark:text-amber-400" />
              <span>Unidade compradora</span>
            </label>
            {clientesDoGrupo.length > 1 && (
              <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">{clientesDoGrupo.length} unidades</span>
            )}
          </div>
          <select
            id="sidebar-select-filial"
            value={clienteAtivo.id}
            onChange={(e) => {
              const sel = clientesDoGrupo.find((c) => c.id === e.target.value);
              if (sel) setClienteAtivo(sel);
            }}
            required
            className="w-full bg-white dark:bg-stone-800/90 p-2 px-3 text-xs font-medium text-amber-700 dark:text-amber-300 cursor-pointer transition-all"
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
      )}

      {/* Navegação */}
      <div className="flex-1 overflow-y-auto py-4">
        {grupos.map((g, i) => (
          <div key={g.titulo} className={i ? 'pt-3' : ''}>
            {rec ? (
              i ? <div className="mx-4 mb-2 border-t border-stone-200 dark:border-stone-800" /> : null
            ) : (
              <div className="px-4 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-blue-500 dark:text-blue-400">{g.titulo}</div>
            )}
            {g.itens.map(({ id, label, icon: Icon, badge }) => {
              const ativo = activeTab === id;
              return (
                <button key={id} onClick={() => navegar(id)} title={rec ? label : undefined} className={linha(ativo, rec)}>
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                        ativo ? 'text-blue-600 dark:text-blue-300' : 'text-stone-400 group-hover:text-blue-600 dark:group-hover:text-blue-400'
                      }`}
                    />
                    {!rec && <div className="text-xs truncate">{label}</div>}
                  </div>
                  {badge !== undefined &&
                    contador(
                      badge,
                      ativo ? 'bg-blue-200 text-blue-800 dark:bg-blue-900 dark:text-blue-200' : 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300',
                      rec
                    )}
                </button>
              );
            })}
            {/* Carrinho no fim do grupo de compras */}
            {i === 0 && (
              <button
                onClick={() => {
                  openCart();
                  onCloseMobile();
                }}
                title={rec ? `Carrinho: ${cartItemCount ? `${cartItemCount} item(ns) • ${formatCurrencyBRL(cartTotal)}` : 'vazio'}` : undefined}
                className={linha(false, rec)}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ShoppingCart
                    className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                      cartItemCount ? 'text-amber-600 dark:text-amber-400' : 'text-stone-400 group-hover:text-blue-600 dark:group-hover:text-blue-400'
                    }`}
                  />
                  {!rec && (
                    <div className="min-w-0">
                      <div className="text-xs truncate">Carrinho</div>
                      {cartItemCount > 0 && (
                        <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate font-mono">{formatCurrencyBRL(cartTotal)}</div>
                      )}
                    </div>
                  )}
                </div>
                {cartItemCount > 0 && contador(cartItemCount, 'bg-amber-500 text-white dark:bg-amber-400 dark:text-stone-950', rec)}
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Usuário, tema e sair */}
      <div className={`p-3 border-t border-stone-200 dark:border-stone-800/80 flex ${rec ? 'flex-col' : ''} items-center justify-between gap-2 bg-stone-50 dark:bg-stone-950/60`}>
        <div className="flex items-center gap-2.5 min-w-0" title={rec ? usuario?.nome : undefined}>
          <div className="w-8 h-8 rounded-lg bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 flex items-center justify-center font-semibold text-xs shrink-0">
            {usuario?.nome ? usuario.nome.charAt(0).toUpperCase() : <User className="w-4 h-4" />}
          </div>
          <div className={rec ? 'hidden' : 'min-w-0'}>
            <div className="text-xs font-semibold text-stone-900 dark:text-white truncate leading-tight">{usuario?.nome || 'Comprador B2B'}</div>
            <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate mt-0.5">{usuario?.email || 'Conectado'}</div>
          </div>
        </div>
        <div className={`flex ${rec ? 'flex-col' : ''} items-center gap-1 shrink-0`}>
          {onToggleTheme && (
            <button
              onClick={onToggleTheme}
              title={theme === 'light' ? 'Ativar modo escuro' : 'Ativar modo claro'}
              className="p-1.5 rounded-lg text-stone-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/50 transition-colors cursor-pointer shrink-0"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          )}
          <button
            onClick={onLogout}
            title="Encerrar sessão"
            className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/50 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Sidebar fixa no desktop */}
      <aside className={`hidden lg:flex flex-col ${recolhido ? 'w-16' : 'w-64'} fixed top-0 left-0 h-screen z-30 transition-[width] duration-200`}>
        {conteudo(recolhido)}
        <button
          type="button"
          onClick={alternar}
          title={recolhido ? 'Abrir o menu' : 'Esconder o menu'}
          className="absolute -right-1 top-1/2 -translate-y-1/2 w-2 h-14 rounded-full flex items-center justify-center bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-500 hover:text-blue-600 dark:text-stone-400 dark:hover:text-blue-400 shadow-sm cursor-pointer"
        >
          {recolhido ? <ChevronRight className="w-2.5 h-2.5 shrink-0" strokeWidth={3} /> : <ChevronLeft className="w-2.5 h-2.5 shrink-0" strokeWidth={3} />}
        </button>
      </aside>

      {/* Drawer no mobile */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-stone-950/70 backdrop-blur-xs" onClick={onCloseMobile} aria-hidden="true" />
          <div className="relative flex-1 flex flex-col max-w-xs w-full h-full shadow-2xl z-10">{conteudo(false)}</div>
        </div>
      )}
    </>
  );
};
