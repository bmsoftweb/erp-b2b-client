import { StatusPedido } from '../types';

export function formatCNPJ(cnpj: string): string {
  const digits = cnpj.replace(/\D/g, '');
  if (digits.length !== 14) return cnpj;
  return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

export function cleanCNPJ(cnpj: string): string {
  return cnpj.replace(/\D/g, '');
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
  }).format(value);
}

export function formatNumberBR(value: number): string {
  return new Intl.NumberFormat('pt-BR').format(value);
}

export function formatDateBR(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

export function formatDateTimeBR(dateStr: string): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const STATUS_META: Record<
  StatusPedido,
  { label: string; color: string; bg: string; border: string; desc: string }
> = {
  aberto: {
    label: 'Aberto',
    color: 'text-amber-800 dark:text-amber-200',
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    border: 'border-amber-200 dark:border-amber-800',
    desc: 'Em digitação / Rascunho',
  },
  fechado: {
    label: 'Fechado',
    color: 'text-blue-800 dark:text-blue-200',
    bg: 'bg-blue-50 dark:bg-blue-950/40',
    border: 'border-blue-200 dark:border-blue-800',
    desc: 'Enviado pelo cliente, aguardando aprovação',
  },
  bloqueado: {
    label: 'Bloqueado',
    color: 'text-red-800 dark:text-red-200',
    bg: 'bg-red-50 dark:bg-red-950/40',
    border: 'border-red-200 dark:border-red-800',
    desc: 'Aguardando liberação financeira/crédito ou estoque',
  },
  faturado: {
    label: 'Faturado',
    color: 'text-purple-800 dark:text-purple-200',
    bg: 'bg-purple-50 dark:bg-purple-950/40',
    border: 'border-purple-200 dark:border-purple-800',
    desc: 'Nota Fiscal emitida',
  },
  enviado: {
    label: 'Enviado',
    color: 'text-indigo-800 dark:text-indigo-200',
    bg: 'bg-indigo-50 dark:bg-indigo-950/40',
    border: 'border-indigo-200 dark:border-indigo-800',
    desc: 'Em trânsito / Entregue à transportadora',
  },
  entregue: {
    label: 'Entregue',
    color: 'text-emerald-800 dark:text-emerald-200',
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    border: 'border-emerald-200 dark:border-emerald-800',
    desc: 'Confirmado pelo cliente / Canhoto assinado',
  },
  cancelado_cliente: {
    label: 'Cancelado pelo Cliente',
    color: 'text-stone-700 dark:text-stone-300',
    bg: 'bg-stone-100 dark:bg-stone-800',
    border: 'border-stone-300 dark:border-stone-700',
    desc: 'Cancelamento solicitado pelo comprador',
  },
  cancelado_loja: {
    label: 'Cancelado pela Loja',
    color: 'text-rose-900 dark:text-rose-200',
    bg: 'bg-rose-50 dark:bg-rose-950/40',
    border: 'border-rose-300 dark:border-rose-800',
    desc: 'Cancelado com justificativa obrigatória registrada',
  },
};

/**
 * Regras estritas da Máquina de Estados:
 * aberto -> fechado
 * fechado -> bloqueado | faturado | cancelado_cliente | cancelado_loja
 * bloqueado -> faturado | cancelado_cliente | cancelado_loja
 * faturado -> enviado | cancelado_loja
 * enviado -> entregue | cancelado_loja
 * entregue -> estado terminal
 * cancelado_cliente -> estado terminal
 * cancelado_loja -> estado terminal
 */
export function getAvailableTransitions(currentStatus: StatusPedido): StatusPedido[] {
  switch (currentStatus) {
    case 'aberto':
      return ['fechado'];
    case 'fechado':
      return ['bloqueado', 'faturado', 'cancelado_cliente', 'cancelado_loja'];
    case 'bloqueado':
      return ['faturado', 'cancelado_cliente', 'cancelado_loja'];
    case 'faturado':
      return ['enviado', 'cancelado_loja'];
    case 'enviado':
      return ['entregue', 'cancelado_loja'];
    case 'entregue':
    case 'cancelado_cliente':
    case 'cancelado_loja':
      return [];
  }
}

export function canClientCancel(status: StatusPedido): boolean {
  return status === 'fechado' || status === 'bloqueado';
}
