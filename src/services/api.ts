import {
  EmpresaTenant,
  ClienteB2B,
  ProdutoB2B,
  PedidoB2B,
  TituloFinanceiro,
  DbConnectionStatus,
  ItemCarrinho,
} from '../types';

/** Toda chamada da API passa aqui: 401 = sessão encerrada no servidor, volta ao login */
async function fetch(url: string, init?: RequestInit): Promise<Response> {
  const res = await window.fetch(url, init);
  if (res.status === 401 && localStorage.getItem('b2b_session_user')) {
    ['b2b_session_user', 'b2b_session_client', 'b2b_session_empresa'].forEach((k) => localStorage.removeItem(k));
    window.location.reload();
  }
  return res;
}

export async function sair(): Promise<void> {
  await fetch('/api/logout', { method: 'POST' }).catch(() => {});
}

export async function fetchDbStatus(): Promise<DbConnectionStatus> {
  try {
    const res = await fetch('/api/db/status');
    if (!res.ok) throw new Error('Erro ao consultar status do banco');
    return await res.json();
  } catch (err: any) {
    return {
      connected: false,
      latencyMs: 0,
      error: err.message || 'Falha ao conectar com a API',
    };
  }
}

export async function fetchEmpresas(): Promise<EmpresaTenant[]> {
  const res = await fetch('/api/empresas');
  if (!res.ok) throw new Error('Falha ao carregar empresas');
  return await res.json();
}

export async function fetchEmpresaByIdentifier(identifier: string): Promise<EmpresaTenant | null> {
  try {
    const res = await fetch(`/api/empresas/${encodeURIComponent(identifier)}`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchClientes(empresaId?: string): Promise<ClienteB2B[]> {
  const url = empresaId ? `/api/clientes?empresa_id=${empresaId}` : '/api/clientes';
  const res = await fetch(url);
  if (!res.ok) throw new Error('Falha ao carregar clientes');
  return await res.json();
}

export async function fetchProdutos(empresaId?: string): Promise<ProdutoB2B[]> {
  const url = empresaId ? `/api/produtos?empresa_id=${empresaId}` : '/api/produtos';
  const res = await fetch(url);
  if (!res.ok) throw new Error('Falha ao carregar catálogo de produtos');
  return await res.json();
}

export async function fetchPedidos(empresaId?: string, clienteId?: string): Promise<PedidoB2B[]> {
  let url = '/api/pedidos';
  const params = new URLSearchParams();
  if (empresaId) params.append('empresa_id', empresaId);
  if (clienteId) params.append('cliente_id', clienteId);
  if (params.toString()) url += `?${params.toString()}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error('Falha ao carregar pedidos');
  return await res.json();
}

export async function createPedido(pedidoPayload: any): Promise<{ success: boolean; pedido_id: string; numero_pedido: string; excedeu_limite: boolean }> {
  const res = await fetch('/api/pedidos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(pedidoPayload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Falha ao salvar pedido no banco de dados');
  }
  return await res.json();
}

export async function updatePedidoStatus(
  pedidoId: string,
  payload: {
    status_novo: string;
    autor_tipo?: string;
    autor_nome?: string;
    motivo_justificativa?: string;
    chave_nfe?: string;
    codigo_rastreio?: string;
  }
): Promise<{ success: boolean; status_novo: string }> {
  const res = await fetch(`/api/pedidos/${pedidoId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Falha ao atualizar status do pedido');
  }
  return await res.json();
}

export async function fetchTitulos(empresaId?: string, clienteId?: string): Promise<TituloFinanceiro[]> {
  let url = '/api/titulos';
  const params = new URLSearchParams();
  if (empresaId) params.append('empresa_id', empresaId);
  if (clienteId) params.append('cliente_id', clienteId);
  if (params.toString()) url += `?${params.toString()}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error('Falha ao carregar títulos');
  return await res.json();
}

export async function fetchCarrinho(usuarioId: string, clienteId?: string): Promise<ItemCarrinho[]> {
  try {
    let url = `/api/carrinho?usuario_id=${encodeURIComponent(usuarioId)}`;
    if (clienteId) {
      url += `&cliente_id=${encodeURIComponent(clienteId)}`;
    }
    const res = await fetch(url);
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

export async function saveCarrinho(
  usuarioId: string,
  clienteId: string,
  empresaId: string,
  itens: ItemCarrinho[]
): Promise<{ success: boolean; count?: number }> {
  try {
    const payload = {
      usuario_id: usuarioId,
      cliente_id: clienteId,
      empresa_id: empresaId,
      itens: itens.map((it) => ({
        produto_id: it.produto.id,
        quantidade: it.quantidade,
        preco_unitario_tabela: it.preco_unitario_tabela,
        desconto_volume_pct: it.desconto_volume_pct,
        preco_unitario_liquido: it.preco_unitario_liquido,
        subtotal: it.subtotal,
      })),
    };

    const res = await fetch('/api/carrinho', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) return { success: false };
    return await res.json();
  } catch {
    return { success: false };
  }
}

export async function clearCarrinho(usuarioId: string, clienteId?: string): Promise<{ success: boolean }> {
  try {
    let url = `/api/carrinho?usuario_id=${encodeURIComponent(usuarioId)}`;
    if (clienteId) {
      url += `&cliente_id=${encodeURIComponent(clienteId)}`;
    }
    const res = await fetch(url, { method: 'DELETE' });
    if (!res.ok) return { success: false };
    return await res.json();
  } catch {
    return { success: false };
  }
}
