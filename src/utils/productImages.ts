import { ProdutoB2B } from '../types';

/**
 * Normaliza uma imagem que pode estar em formato base64 puro,
 * Data URI (data:image/...), URL HTTP/HTTPS ou vazia.
 */
export function normalizeProductImage(rawFoto?: string | null): string | null {
  if (!rawFoto) return null;
  const trimmed = rawFoto.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;

  // Se já tiver prefixo de Data URI ou URL remota
  if (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  // Detectar formato com base na assinatura base64 comum
  let mime = 'image/jpeg';
  if (trimmed.startsWith('/9j/')) {
    mime = 'image/jpeg';
  } else if (trimmed.startsWith('iVBORw0KGgo')) {
    mime = 'image/png';
  } else if (trimmed.startsWith('R0lGO')) {
    mime = 'image/gif';
  } else if (trimmed.startsWith('UklGR')) {
    mime = 'image/webp';
  } else if (trimmed.startsWith('PHN2Zy') || trimmed.startsWith('PD94bWw')) {
    mime = 'image/svg+xml';
  }

  return `data:${mime};base64,${trimmed}`;
}

export interface ProductPhotoSlot {
  index: number; // 1, 2, 3, 4
  label: string; // "Foto 1", "Foto 2", ...
  url: string | null;
  hasPhoto: boolean;
}

/**
 * Retorna os 4 slots de fotos de um produto
 */
export function getProductPhotoSlots(produto: ProdutoB2B): ProductPhotoSlot[] {
  const rawList = [
    produto.foto1,
    produto.foto2,
    produto.foto3,
    produto.foto4,
  ];

  return rawList.map((raw, idx) => {
    const url = normalizeProductImage(raw);
    return {
      index: idx + 1,
      label: `Foto ${idx + 1}`,
      url,
      hasPhoto: Boolean(url),
    };
  });
}

/**
 * Retorna a primeira foto disponível do produto ou a imagem_url como fallback
 */
export function getMainProductPhoto(produto: ProdutoB2B): string | null {
  const f1 = normalizeProductImage(produto.foto1);
  if (f1) return f1;

  const f2 = normalizeProductImage(produto.foto2);
  if (f2) return f2;

  const f3 = normalizeProductImage(produto.foto3);
  if (f3) return f3;

  const f4 = normalizeProductImage(produto.foto4);
  if (f4) return f4;

  if (produto.imagem_url && produto.imagem_url.trim()) {
    return normalizeProductImage(produto.imagem_url);
  }

  return null;
}

/**
 * Conta quantas fotos válidas o produto possui
 */
export function countValidPhotos(produto: ProdutoB2B): number {
  return getProductPhotoSlots(produto).filter((s) => s.hasPhoto).length;
}
