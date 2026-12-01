import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  EMPRESAS_MOCK,
  CLIENTES_MOCK,
  USUARIO_PADRAO,
  CURVA_ABC_MOCK,
} from './data/mockData';
import {
  EmpresaTenant,
  ClienteB2B,
  UsuarioAutenticado,
  ProdutoB2B,
  PedidoB2B,
  ItemCarrinho,
  StatusPedido,
  TituloFinanceiro,
} from './types';
import {
  fetchEmpresas,
  fetchClientes,
  fetchProdutos,
  fetchPedidos,
  createPedido,
  updatePedidoStatus,
  fetchCarrinho,
  saveCarrinho,
  clearCarrinho,
  fetchTitulos,
  sair,
} from './services/api';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { Catalog } from './components/Catalog';
import { QuickOrder } from './components/QuickOrder';
import { OrdersList } from './components/OrdersList';
import { OrderCartModal } from './components/OrderCartModal';
import { LoginView } from './components/LoginView';
import { formatCurrencyBRL } from './utils/formatters';
import { precoB2B } from './lib/precoB2B';
import { ThemeMode, getInitialTheme, applyTheme } from './utils/theme';

export default function App() {
  // Controle de Modo Claro / Escuro (Light / Dark)
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      return next;
    });
  }, []);

  // Tenancy & Usuário State (Carrega sessão persistida se existir)
  const [empresas, setEmpresas] = useState<EmpresaTenant[]>(EMPRESAS_MOCK);
  const [empresaAtiva, setEmpresaAtivaState] = useState<EmpresaTenant>(() => {
    try {
      const saved = localStorage.getItem('b2b_session_empresa');
      return saved ? JSON.parse(saved) : EMPRESAS_MOCK[0];
    } catch {
      return EMPRESAS_MOCK[0];
    }
  });
  const [clientes, setClientes] = useState<ClienteB2B[]>(CLIENTES_MOCK);
  const [clienteAtivo, setClienteAtivo] = useState<ClienteB2B>(() => {
    try {
      const saved = localStorage.getItem('b2b_session_client');
      return saved ? JSON.parse(saved) : CLIENTES_MOCK[0];
    } catch {
      return CLIENTES_MOCK[0];
    }
  });
  const [usuario, setUsuario] = useState<UsuarioAutenticado | null>(() => {
    try {
      const saved = localStorage.getItem('b2b_session_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Flag que previne sobrescrita do carrinho antes da carga inicial do usuário
  const [isCartLoaded, setIsCartLoaded] = useState<boolean>(false);

  // O fornecedor fica travado de acordo com o usuário autenticado
  const isTenantLocked = Boolean(usuario);

  const setEmpresaAtiva = useCallback(
    (emp: EmpresaTenant) => {
      if (isTenantLocked) {
        console.warn('Troca de fornecedor desabilitada: fornecedor travado para o usuário autenticado.');
        return;
      }
      setEmpresaAtivaState(emp);
    },
    [isTenantLocked]
  );

  // Tab & Sidebar Navigation State (Padrão: Catálogo de Produtos)
  const [activeTab, setActiveTab] = useState<string>('catalogo');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);

  // Business Data State
  const [produtos, setProdutos] = useState<ProdutoB2B[]>([]);
  const [pedidos, setPedidos] = useState<PedidoB2B[]>([]);
  const [titulos, setTitulos] = useState<TituloFinanceiro[]>([]);
  const [cartItems, setCartItems] = useState<ItemCarrinho[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);

  // Toast Feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  }, []);

  // 1. Carregamento do Carrinho Persistido do Usuário (MySQL + Cache Local)
  useEffect(() => {
    if (!usuario) {
      setCartItems([]);
      setIsCartLoaded(false);
      return;
    }

    let isMounted = true;
    setIsCartLoaded(false);

    const loadUserCart = async () => {
      const storageKey = `b2b_cart_u${usuario.id}_c${clienteAtivo.id}`;
      // A. Carregamento imediato do cache local para resposta visual sem atraso
      try {
        const cached = localStorage.getItem(storageKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0 && isMounted) {
            setCartItems(parsed);
          }
        }
      } catch {
        // Ignora
      }

      // B. Busca autoritativa no MySQL
      try {
        const dbItems = await fetchCarrinho(usuario.id, clienteAtivo.id);
        if (isMounted) {
          if (Array.isArray(dbItems) && dbItems.length > 0) {
            // Preço de hoje: a lista de preço pode ter mudado desde que o item foi guardado
            setCartItems(dbItems.map((it) => itemCarrinho(it.produto, it.quantidade)));
            try {
              localStorage.setItem(storageKey, JSON.stringify(dbItems));
            } catch {}
            showToast(`Carrinho recuperado com ${dbItems.length} ${dbItems.length === 1 ? 'item' : 'itens'}.`);
          }
          setIsCartLoaded(true);
        }
      } catch (err) {
        console.warn('Falha ao carregar carrinho do MySQL:', err);
        if (isMounted) {
          setIsCartLoaded(true);
        }
      }
    };

    loadUserCart();

    return () => {
      isMounted = false;
    };
  }, [usuario?.id, clienteAtivo?.id]);

  // 2. Sincronização Automática com MySQL e LocalStorage (Debounce)
  useEffect(() => {
    if (!usuario || !isCartLoaded) return;

    const storageKey = `b2b_cart_u${usuario.id}_c${clienteAtivo.id}`;

    // Atualiza cache local imediatamente
    try {
      localStorage.setItem(storageKey, JSON.stringify(cartItems));
    } catch {}

    // Sincroniza com o MySQL após 400ms sem alterações
    const timer = setTimeout(() => {
      saveCarrinho(usuario.id, clienteAtivo.id, empresaAtiva.id, cartItems).catch((err) => {
        console.warn('Erro ao sincronizar carrinho com MySQL:', err);
      });
    }, 400);

    return () => clearTimeout(timer);
  }, [cartItems, usuario?.id, clienteAtivo?.id, empresaAtiva?.id, isCartLoaded]);

  // Dados da sessão no servidor (empresa, clientes liberados, catálogo, pedidos e títulos)
  const loadRealData = useCallback(async () => {
    const [empresasDb, clientesDb, produtosDb, pedidosDb, titulosDb] = await Promise.all([
      fetchEmpresas().catch(() => []),
      fetchClientes().catch(() => []),
      fetchProdutos().catch(() => []),
      fetchPedidos().catch(() => []),
      fetchTitulos().catch(() => []),
    ]);
    if (empresasDb.length > 0) {
      setEmpresas(empresasDb);
      setEmpresaAtivaState(empresasDb[0]);
    }
    if (clientesDb.length > 0) {
      setClientes(clientesDb);
      setClienteAtivo((curr) => clientesDb.find((c) => c.id === curr.id) || clientesDb[0]);
    }
    setProdutos(produtosDb);
    setPedidos(pedidosDb);
    setTitulos(titulosDb);
  }, []);

  // Carrega ao entrar (e ao reabrir com a sessão ainda válida)
  useEffect(() => {
    if (usuario) loadRealData();
  }, [usuario?.id, loadRealData]);

  const handleLogout = () => {
    sair();
    setUsuario(null);
    setCartItems([]);
    try {
      localStorage.removeItem('b2b_session_user');
      localStorage.removeItem('b2b_session_client');
      localStorage.removeItem('b2b_session_empresa');
    } catch {}
    showToast('Sessão encerrada com sucesso.');
  };

  // Preço do item: lista de preço do erp-estoque (pode depender da quantidade) + desconto por volume; o servidor recalcula ao fechar
  const itemCarrinho = (produto: ProdutoB2B, quantidade: number): ItemCarrinho => {
    const p = precoB2B(clienteAtivo, produto, quantidade);
    return {
      produto,
      quantidade,
      preco_unitario_tabela: p.precoTabela,
      desconto_volume_pct: p.desconto,
      preco_unitario_liquido: p.precoPraticado,
      subtotal: p.precoPraticado * quantidade,
    };
  };

  // Gerenciamento do Carrinho
  const handleAddToCart = (produto: ProdutoB2B, quantidade: number) => {
    setCartItems((prev) => {
      const idx = prev.findIndex((it) => it.produto.id === produto.id);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = itemCarrinho(produto, prev[idx].quantidade + quantidade);
        return updated;
      }
      return [...prev, itemCarrinho(produto, quantidade)];
    });

    showToast(`${quantidade}x ${produto.sku} adicionado ao carrinho.`);
  };

  const handleAddMultipleToCart = (itens: { produto: ProdutoB2B; quantidade: number }[]) => {
    itens.forEach(({ produto, quantidade }) => {
      handleAddToCart(produto, quantidade);
    });
    showToast(`${itens.length} itens adicionados ao carrinho.`);
  };

  const handleUpdateCartQuantity = (produtoId: string, novaQtd: number) => {
    setCartItems((prev) =>
      prev
        .map((it) => {
          if (it.produto.id !== produtoId) return it;
          if (novaQtd <= 0) return null;
          return itemCarrinho(it.produto, novaQtd);
        })
        .filter(Boolean) as ItemCarrinho[]
    );
  };

  const handleRemoveFromCart = (produtoId: string) => {
    setCartItems((prev) => prev.filter((it) => it.produto.id !== produtoId));
  };

  const handleClearCart = () => {
    setCartItems([]);
    if (usuario) {
      clearCarrinho(usuario.id, clienteAtivo.id).catch(() => {});
      try {
        localStorage.removeItem(`b2b_cart_u${usuario.id}_c${clienteAtivo.id}`);
      } catch {}
    }
    showToast('Carrinho esvaziado.');
  };

  // Reordenar Rápido ("Repetir Pedido")
  const handleRepetirPedidoItens = (
    itensParaAdicionar: { produto: ProdutoB2B; quantidade: number }[]
  ) => {
    setCartItems([]);
    itensParaAdicionar.forEach(({ produto, quantidade }) => {
      handleAddToCart(produto, quantidade);
    });
    setIsCartOpen(true);
    showToast('Itens do último pedido carregados no carrinho com sucesso!');
  };

  // Finalização do Pedido (Emissão): preços, frete e crédito são recalculados no servidor
  const handleFinalizarPedido = async (
    dadosPedido: Omit<PedidoB2B, 'id' | 'numero_pedido' | 'data_emissao' | 'historico_status'>,
    statusInicial: StatusPedido
  ) => {
    try {
      const res = await createPedido({
        cliente_id: clienteAtivo.id,
        status: statusInicial === 'aberto' ? 'aberto' : 'fechado',
        condicao_pagamento: dadosPedido.condicao_pagamento,
        tipo_frete: dadosPedido.tipo_frete,
        transportadora_nome: dadosPedido.transportadora_nome,
        observacoes: dadosPedido.observacoes,
        itens: dadosPedido.itens.map((it) => ({ produto_id: it.produto_id, quantidade: it.quantidade })),
      });
      showToast(`Pedido ${res.numero_pedido} emitido com status "${String((res as any).status || statusInicial).toUpperCase()}".`);
      setCartItems([]);
      if (usuario) {
        try {
          localStorage.removeItem(`b2b_cart_u${usuario.id}_c${clienteAtivo.id}`);
        } catch {}
      }
      await loadRealData();
      setActiveTab('pedidos');
    } catch (err: any) {
      showToast(`Pedido não emitido: ${err.message}`);
    }
  };

  // Atualização de Status da Máquina de Estados
  const handleUpdateStatus = async (
    pedidoId: string,
    novoStatus: StatusPedido,
    autorTipo: 'cliente' | 'financeiro' | 'logistica' | 'gestor_loja',
    autorNome: string,
    motivoJustificativa?: string,
    detalhes?: string
  ) => {
    try {
      const res = await updatePedidoStatus(pedidoId, {
        status_novo: novoStatus,
        autor_tipo: autorTipo,
        autor_nome: autorNome,
        motivo_justificativa: motivoJustificativa,
      });
      showToast(`Status atualizado para "${res.status_novo.toUpperCase()}".`);
      await loadRealData();
    } catch (err: any) {
      showToast(`Status não alterado: ${err.message}`);
    }
  };

  const cartTotal = cartItems.reduce((acc, it) => acc + it.subtotal, 0);

  // 1. Tela de Login Exclusiva quando deslogado (CNPJ, Usuário e Senha)
  if (!usuario) {
    return (
      <LoginView
        clientes={clientes}
        empresas={empresas}
        empresaAtiva={empresaAtiva}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onLoginSuccess={(novoUsuario, novoCliente, novaEmpresa, clientesDoGrupo) => {
          setUsuario(novoUsuario);
          setClienteAtivo(novoCliente);
          if (novaEmpresa) {
            setEmpresaAtivaState(novaEmpresa);
          }
          if (clientesDoGrupo && clientesDoGrupo.length > 0) {
            setClientes(clientesDoGrupo);
          }
          try {
            localStorage.setItem('b2b_session_user', JSON.stringify(novoUsuario));
            localStorage.setItem('b2b_session_client', JSON.stringify(novoCliente));
            if (novaEmpresa) {
              localStorage.setItem('b2b_session_empresa', JSON.stringify(novaEmpresa));
            }
          } catch {}
          setActiveTab('catalogo');
          showToast(`Bem-vindo, ${novoCliente.nome_fantasia}!`);
        }}
      />
    );
  }

  // 2. Tela Principal do Usuário Final B2B
  return (
    <div className="min-h-screen bg-stone-100/70 dark:bg-stone-950 text-stone-900 dark:text-stone-100 font-sans antialiased selection:bg-blue-600 selection:text-white">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-stone-900 text-white text-xs font-semibold py-3 px-4 rounded-xl shadow-2xl border border-stone-800 flex items-center gap-2.5 animate-bounce">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Menu Lateral / Sidebar Padrão */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        empresaAtiva={empresaAtiva}
        empresas={empresas}
        setEmpresaAtiva={setEmpresaAtiva}
        clienteAtivo={clienteAtivo}
        clientesDoGrupo={clientes.filter(
          (c) => c.grupo_economico_id === clienteAtivo.grupo_economico_id
        )}
        setClienteAtivo={setClienteAtivo}
        usuario={usuario}
        onLogout={handleLogout}
        cartItemCount={cartItems.length}
        cartTotal={cartTotal}
        openCart={() => setIsCartOpen(true)}
        pedidosCount={pedidos.filter((p) => p.cliente_id === clienteAtivo.id && p.status !== 'entregue' && p.status !== 'cancelado_cliente' && p.status !== 'cancelado_loja').length}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        isTenantLocked={isTenantLocked}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      {/* Área de trabalho (como no erp-compras): cabeçalho e rodapé fixos, só o conteúdo rola */}
      <div className="lg:ml-[var(--larg-menu)] h-screen flex flex-col min-w-0 overflow-hidden transition-[margin] duration-200">
        {/* Barra Superior / Top Navbar */}
        <Header
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          empresaAtiva={empresaAtiva}
          clienteAtivo={clienteAtivo}
          usuario={usuario}
          onLogout={handleLogout}
          cartItemCount={cartItems.length}
          cartTotal={cartTotal}
          openCart={() => setIsCartOpen(true)}
          onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
          isTenantLocked={isTenantLocked}
        />

        <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 w-full">
        {activeTab === 'dashboard' && (
          <Dashboard
            cliente={clienteAtivo}
            pedidos={pedidos}
            titulos={titulos.filter((t) => t.cliente_id === clienteAtivo.id)}
            curvaABC={CURVA_ABC_MOCK}
            produtos={produtos}
            onRepetirPedido={handleRepetirPedidoItens}
            onVerPedidos={() => setActiveTab('pedidos')}
            onVerCatalogo={() => setActiveTab('catalogo')}
          />
        )}

        {activeTab === 'catalogo' && (
          <Catalog
            produtos={produtos.filter((p) => p.empresa_id === empresaAtiva.id)}
            cliente={clienteAtivo}
            onAddToCart={handleAddToCart}
            carrinho={cartItems}
          />
        )}

        {activeTab === 'digitacao' && (
          <QuickOrder
            produtos={produtos.filter((p) => p.empresa_id === empresaAtiva.id)}
            cliente={clienteAtivo}
            onAddMultipleToCart={handleAddMultipleToCart}
            openCart={() => setIsCartOpen(true)}
          />
        )}

        {activeTab === 'pedidos' && (
          <OrdersList
            pedidos={pedidos.filter((p) => p.cliente_id === clienteAtivo.id)}
            onUpdateStatus={handleUpdateStatus}
            onRepetirPedido={(ped) => {
              const itens = ped.itens.map((it) => {
                const prod = produtos.find((p) => p.id === it.produto_id) || {
                  id: it.produto_id,
                  empresa_id: ped.empresa_id,
                  sku: it.sku,
                  ean: '',
                  descricao: it.descricao,
                  categoria: 'Geral',
                  aplicacao: '',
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
                return { produto: prod, quantidade: it.quantidade };
              });
              handleRepetirPedidoItens(itens);
            }}
          />
        )}
      </main>

      {/* Barra de status do pé, como a do erp-compras */}
      <footer className="h-6 shrink-0 px-4 flex items-center gap-4 overflow-hidden whitespace-nowrap border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-[10px] text-stone-500 dark:text-stone-400">
        <span>Versão {__APP_VERSION__}</span>
        <span className="truncate">Fornecedor: {empresaAtiva.nome_fantasia}</span>
        <span className="truncate">Unidade: {clienteAtivo.nome_fantasia}</span>
        <span className="truncate">Usuário: {usuario.nome}</span>
      </footer>
      </div>

      {/* Modal Carrinho B2B */}
      <OrderCartModal
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cartItems={cartItems}
        cliente={clienteAtivo}
        usuario={usuario}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveFromCart}
        onClearCart={handleClearCart}
        onFinalizarPedido={handleFinalizarPedido}
      />
    </div>
  );
}
