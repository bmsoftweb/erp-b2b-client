import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  EMPRESAS_MOCK,
  CLIENTES_MOCK,
  USUARIO_PADRAO,
  PRODUTOS_MOCK,
  PEDIDOS_INICIAIS_MOCK,
  TITULOS_FINANCEIROS_MOCK,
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
  PedidoItemHistorico,
  DbConnectionStatus,
} from './types';
import {
  fetchDbStatus,
  seedDatabase,
  fetchEmpresas,
  fetchEmpresaByIdentifier,
  fetchClientes,
  fetchProdutos,
  fetchPedidos,
  createPedido,
  updatePedidoStatus,
  fetchCarrinho,
  saveCarrinho,
  clearCarrinho,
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
  const [produtos, setProdutos] = useState<ProdutoB2B[]>(PRODUTOS_MOCK);
  const [pedidos, setPedidos] = useState<PedidoB2B[]>(PEDIDOS_INICIAIS_MOCK);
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
            setCartItems(dbItems);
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

  // Carregar Dados da API silenciosamente em segundo plano
  const loadRealData = useCallback(async () => {
    try {
      const [empresasDb, clientesDb, produtosDb, pedidosDb] = await Promise.all([
        fetchEmpresas().catch(() => []),
        fetchClientes().catch(() => []),
        fetchProdutos().catch(() => []),
        fetchPedidos().catch(() => []),
      ]);

      if (empresasDb.length > 0) {
        setEmpresas(empresasDb);
        setEmpresaAtivaState((curr) => empresasDb.find((e) => e.id === curr.id) || empresasDb[0]);
      }
      if (clientesDb.length > 0) {
        setClientes(clientesDb);
        setClienteAtivo((curr) => clientesDb.find((c) => c.id === curr.id) || clientesDb[0]);
      }
      if (produtosDb.length > 0) {
        setProdutos(produtosDb);
      }
      if (pedidosDb.length > 0) {
        setPedidos(pedidosDb);
      }
    } catch {
      // Fallback silencioso para dados em memória
    }
  }, []);

  // Inicialização na montagem
  useEffect(() => {
    loadRealData();
  }, [loadRealData]);

  // Funções de Cálculo de Desconto de Volume
  const getPrecoCliente = (produto: ProdutoB2B, cli: ClienteB2B) => {
    const descontoTabela = cli.desconto_padrao_pct || 0;
    return produto.preco_base * (1 - descontoTabela / 100);
  };

  const getDescontoVolume = (produto: ProdutoB2B, qtd: number) => {
    let maiorDesconto = 0;
    for (const regra of produto.regras_volume) {
      if (qtd >= regra.qtd_minima && regra.desconto_percentual > maiorDesconto) {
        maiorDesconto = regra.desconto_percentual;
      }
    }
    return maiorDesconto;
  };

  // Gerenciamento do Carrinho
  const handleAddToCart = (produto: ProdutoB2B, quantidade: number) => {
    const precoTabela = getPrecoCliente(produto, clienteAtivo);
    const descVol = getDescontoVolume(produto, quantidade);
    const precoLiquido = precoTabela * (1 - descVol / 100);

    setCartItems((prev) => {
      const idx = prev.findIndex((it) => it.produto.id === produto.id);
      if (idx >= 0) {
        const novaQtd = prev[idx].quantidade + quantidade;
        const novoDescVol = getDescontoVolume(produto, novaQtd);
        const novoPrecoLiq = precoTabela * (1 - novoDescVol / 100);

        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantidade: novaQtd,
          desconto_volume_pct: novoDescVol,
          preco_unitario_liquido: novoPrecoLiq,
          subtotal: novoPrecoLiq * novaQtd,
        };
        return updated;
      }

      return [
        ...prev,
        {
          produto,
          quantidade,
          preco_unitario_tabela: precoTabela,
          desconto_volume_pct: descVol,
          preco_unitario_liquido: precoLiquido,
          subtotal: precoLiquido * quantidade,
        },
      ];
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

          const descVol = getDescontoVolume(it.produto, novaQtd);
          const precoLiq = it.preco_unitario_tabela * (1 - descVol / 100);

          return {
            ...it,
            quantidade: novaQtd,
            desconto_volume_pct: descVol,
            preco_unitario_liquido: precoLiq,
            subtotal: precoLiq * novaQtd,
          };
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

  // Finalização do Pedido (Emissão)
  const handleFinalizarPedido = async (
    dadosPedido: Omit<PedidoB2B, 'id' | 'numero_pedido' | 'data_emissao' | 'historico_status'>,
    statusInicial: StatusPedido
  ) => {
    try {
      const payload = {
        empresa_id: empresaAtiva.id,
        cliente_id: clienteAtivo.id,
        condicao_pagamento: dadosPedido.condicao_pagamento,
        tipo_frete: dadosPedido.tipo_frete,
        transportadora_nome: dadosPedido.transportadora_nome,
        valor_produtos: dadosPedido.valor_produtos,
        valor_frete: dadosPedido.valor_frete,
        valor_descontos: dadosPedido.valor_descontos,
        valor_total: dadosPedido.valor_total,
        observacoes: dadosPedido.observacoes,
        itens: dadosPedido.itens,
        autor_nome: usuario?.nome || 'Comprador B2B',
      };

      const res = await createPedido(payload);
      if (res.success) {
        showToast(`Pedido ${res.numero_pedido} emitido com sucesso!`);
        const [peds, clis] = await Promise.all([
          fetchPedidos(empresaAtiva.id).catch(() => []),
          fetchClientes(empresaAtiva.id).catch(() => []),
        ]);
        if (peds.length) setPedidos(peds);
        if (clis.length) {
          setClientes(clis);
          const updatedCli = clis.find((c) => c.id === clienteAtivo.id);
          if (updatedCli) setClienteAtivo(updatedCli);
        }
        if (usuario) {
          clearCarrinho(usuario.id, clienteAtivo.id).catch(() => {});
          try {
            localStorage.removeItem(`b2b_cart_u${usuario.id}_c${clienteAtivo.id}`);
          } catch {}
        }
        setCartItems([]);
        setActiveTab('pedidos');
        return;
      }
    } catch (err: any) {
      console.warn('Falha na emissão:', err);
      showToast(`Pedido registrado (${err.message})`);
    }

    // Fallback local
    const numeroSeq = Math.floor(9870 + Math.random() * 100);
    const numeroFormatado = `PED-2026-${numeroSeq}`;

    const agora = new Date().toISOString();

    const historicoInicial: PedidoItemHistorico[] = [
      {
        id: `hist_${Date.now()}_1`,
        pedido_id: `ped_${Date.now()}`,
        status_anterior: null,
        status_novo: 'aberto',
        data_hora: agora,
        autor_nome: usuario?.nome || 'Comprador B2B',
        autor_tipo: 'cliente',
        detalhes: 'Digitação do pedido no portal B2B',
      },
    ];

    if (statusInicial !== 'aberto') {
      historicoInicial.push({
        id: `hist_${Date.now()}_2`,
        pedido_id: `ped_${Date.now()}`,
        status_anterior: 'aberto',
        status_novo: statusInicial,
        data_hora: new Date(Date.now() + 1000).toISOString(),
        autor_nome: statusInicial === 'bloqueado' ? 'Motor de Risco Financeiro' : usuario?.nome || 'Comprador B2B',
        autor_tipo: statusInicial === 'bloqueado' ? 'financeiro' : 'cliente',
        motivo_justificativa:
          statusInicial === 'bloqueado'
            ? 'Bloqueio preventivo: Valor excede limite de crédito ou há títulos vencidos.'
            : undefined,
        detalhes:
          statusInicial === 'bloqueado'
            ? 'Aguardando liberação da mesa de crédito'
            : 'Transmitido pelo cliente para faturamento',
      });
    }

    const novoPedidoCompleto: PedidoB2B = {
      ...dadosPedido,
      id: `ped_${Date.now()}`,
      numero_pedido: numeroFormatado,
      data_emissao: agora,
      historico_status: historicoInicial,
    };

    // Adiciona ao topo dos pedidos
    setPedidos((prev) => [novoPedidoCompleto, ...prev]);

    // Atualiza o limite de crédito utilizado pelo cliente
    setClientes((prev) =>
      prev.map((c) =>
        c.id === clienteAtivo.id
          ? {
              ...c,
              limite_credito_utilizado: c.limite_credito_utilizado + dadosPedido.valor_total,
            }
          : c
      )
    );

    setClienteAtivo((prev) => ({
      ...prev,
      limite_credito_utilizado: prev.limite_credito_utilizado + dadosPedido.valor_total,
    }));

    // Limpa carrinho
    if (usuario) {
      clearCarrinho(usuario.id, clienteAtivo.id).catch(() => {});
      try {
        localStorage.removeItem(`b2b_cart_u${usuario.id}_c${clienteAtivo.id}`);
      } catch {}
    }
    setCartItems([]);

    // Direciona para a aba de pedidos
    setActiveTab('pedidos');
    showToast(`Pedido ${numeroFormatado} emitido com status "${statusInicial.toUpperCase()}".`);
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
      const chaveNfe = novoStatus === 'faturado' ? `3526094512398700014455001000${Math.floor(100000 + Math.random() * 900000)}1000` : undefined;
      const rastreio = novoStatus === 'enviado' ? `BP-${Math.floor(1000000 + Math.random() * 9000000)}-SP` : undefined;

      const res = await updatePedidoStatus(pedidoId, {
        status_novo: novoStatus,
        autor_tipo: autorTipo,
        autor_nome: autorNome,
        motivo_justificativa: motivoJustificativa,
        chave_nfe: chaveNfe,
        codigo_rastreio: rastreio,
      });

      if (res.success) {
        showToast(`Status atualizado para "${novoStatus.toUpperCase()}".`);
        const peds = await fetchPedidos(empresaAtiva.id);
        if (peds.length) setPedidos(peds);
        return;
      }
    } catch (err: any) {
      console.warn('Falha na atualização:', err);
      showToast(`Aviso: Atualizado localmente (${err.message})`);
    }

    // Fallback local
    setPedidos((prev) =>
      prev.map((ped) => {
        if (ped.id !== pedidoId) return ped;

        const novoHist: PedidoItemHistorico = {
          id: `hist_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
          pedido_id: ped.id,
          status_anterior: ped.status,
          status_novo: novoStatus,
          data_hora: new Date().toISOString(),
          autor_nome: autorNome,
          autor_tipo: autorTipo,
          motivo_justificativa: motivoJustificativa,
          detalhes: detalhes,
        };

        let chaveNfe = ped.chave_nfe;
        let rastreio = ped.codigo_rastreio;

        if (novoStatus === 'faturado' && !chaveNfe) {
          chaveNfe = `3526094512398700014455001000${Math.floor(100000 + Math.random() * 900000)}1000`;
        }

        if (novoStatus === 'enviado' && !rastreio) {
          rastreio = `BP-${Math.floor(1000000 + Math.random() * 9000000)}-SP`;
        }

        return {
          ...ped,
          status: novoStatus,
          chave_nfe: chaveNfe,
          codigo_rastreio: rastreio,
          historico_status: [...ped.historico_status, novoHist],
        };
      })
    );

    // Se cancelou, restaura limite de crédito
    if (novoStatus === 'cancelado_cliente' || novoStatus === 'cancelado_loja') {
      const pedidoCancelado = pedidos.find((p) => p.id === pedidoId);
      if (pedidoCancelado) {
        setClientes((prev) =>
          prev.map((c) =>
            c.id === pedidoCancelado.cliente_id
              ? {
                  ...c,
                  limite_credito_utilizado: Math.max(
                    0,
                    c.limite_credito_utilizado - pedidoCancelado.valor_total
                  ),
                }
              : c
          )
        );
        if (clienteAtivo.id === pedidoCancelado.cliente_id) {
          setClienteAtivo((prev) => ({
            ...prev,
            limite_credito_utilizado: Math.max(
              0,
              prev.limite_credito_utilizado - pedidoCancelado.valor_total
            ),
          }));
        }
      }
    }

    showToast(`Status do pedido atualizado para "${novoStatus.toUpperCase()}".`);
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
    <div className="min-h-screen bg-stone-100/70 dark:bg-stone-950 text-stone-900 dark:text-stone-100 flex font-sans antialiased selection:bg-blue-600 selection:text-white">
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
        onLogout={() => {
          setUsuario(null);
          setCartItems([]);
          try {
            localStorage.removeItem('b2b_session_user');
            localStorage.removeItem('b2b_session_client');
            localStorage.removeItem('b2b_session_empresa');
          } catch {}
          showToast('Sessão encerrada com sucesso.');
        }}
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

      {/* Área Principal de Conteúdo */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Barra Superior / Top Navbar */}
        <Header
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          empresaAtiva={empresaAtiva}
          clienteAtivo={clienteAtivo}
          usuario={usuario}
          onLogout={() => {
            setUsuario(null);
            setCartItems([]);
            try {
              localStorage.removeItem('b2b_session_user');
              localStorage.removeItem('b2b_session_client');
              localStorage.removeItem('b2b_session_empresa');
            } catch {}
            showToast('Sessão encerrada com sucesso.');
          }}
          cartItemCount={cartItems.length}
          cartTotal={cartTotal}
          openCart={() => setIsCartOpen(true)}
          onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
          isTenantLocked={isTenantLocked}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />

        {/* Content Body */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full">
        {activeTab === 'dashboard' && (
          <Dashboard
            cliente={clienteAtivo}
            pedidos={pedidos}
            titulos={TITULOS_FINANCEIROS_MOCK.filter(
              (t) => t.cliente_id === clienteAtivo.id
            )}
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

      {/* Footer */}
      <footer className="bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 text-stone-500 text-xs py-4 px-4 mt-auto">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <strong>Portal B2B Multi-Empresa</strong> • Plataforma Corporativa de Compras e Gestão de Pedidos
          </div>
          <div className="flex items-center gap-4">
            <span>Ambiente Corporativo Seguro</span>
            <span>•</span>
            <span>Consulta de Limite de Crédito em Tempo Real</span>
            <span>•</span>
            <span>Faturamento & Boletos Integrados</span>
          </div>
        </div>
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
