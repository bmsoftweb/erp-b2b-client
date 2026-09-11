import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Trash2,
  Upload,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Sparkles,
  HelpCircle,
  PackagePlus,
} from 'lucide-react';
import { ProdutoB2B, ClienteB2B } from '../types';
import { formatCurrencyBRL } from '../utils/formatters';

interface QuickOrderProps {
  produtos: ProdutoB2B[];
  cliente: ClienteB2B;
  onAddMultipleToCart: (itens: { produto: ProdutoB2B; quantidade: number }[]) => void;
  openCart: () => void;
}

export const QuickOrder: React.FC<QuickOrderProps> = ({
  produtos,
  cliente,
  onAddMultipleToCart,
  openCart,
}) => {
  // Estado para inserção linha a linha rápida
  const [skuInput, setSkuInput] = useState('');
  const [qtdInput, setQtdInput] = useState('10');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Lista temporária de digitação
  const [listaDigitada, setListaDigitada] = useState<
    { produto: ProdutoB2B; quantidade: number }[]
  >([]);

  // Estado para importação CSV
  const [csvText, setCsvText] = useState(
    `ROL-SKF-6205-2RS, 50\nVAL-SOL-PNE-24V, 10\nAC-PAR-HEX-M12-80, 25`
  );
  const [csvReport, setCsvReport] = useState<{
    sucesso: number;
    erros: string[];
  } | null>(null);

  // Preço com tabela do cliente
  const getPrecoCliente = (produto: ProdutoB2B) => {
    const descontoTabela = cliente.desconto_padrao_pct || 0;
    return produto.preco_base * (1 - descontoTabela / 100);
  };

  const handleAddSingleItem = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const skuNormalizado = skuInput.trim().toUpperCase();
    const quantidade = parseInt(qtdInput, 10);

    if (!skuNormalizado) {
      setErrorMsg('Informe o código SKU do produto.');
      return;
    }
    if (isNaN(quantidade) || quantidade <= 0) {
      setErrorMsg('A quantidade deve ser um número positivo.');
      return;
    }

    const produto = produtos.find(
      (p) =>
        p.sku.toUpperCase() === skuNormalizado ||
        p.ean === skuNormalizado ||
        p.sku.toUpperCase().includes(skuNormalizado)
    );

    if (!produto) {
      setErrorMsg(`SKU ou EAN "${skuNormalizado}" não encontrado no catálogo da indústria.`);
      return;
    }

    // Adiciona na lista temporária
    setListaDigitada((prev) => {
      const existing = prev.find((item) => item.produto.id === produto.id);
      if (existing) {
        return prev.map((item) =>
          item.produto.id === produto.id
            ? { ...item, quantidade: item.quantidade + quantidade }
            : item
        );
      }
      return [...prev, { produto, quantidade }];
    });

    setSuccessMsg(`"${produto.sku}" adicionado com sucesso!`);
    setSkuInput('');
    setQtdInput('10');
  };

  const handleProcessCsv = () => {
    setErrorMsg(null);
    setCsvReport(null);

    const lines = csvText.split('\n').map((l) => l.trim()).filter(Boolean);
    const erros: string[] = [];
    const novosItens: { produto: ProdutoB2B; quantidade: number }[] = [];

    lines.forEach((linha, idx) => {
      // Aceita separador por vírgula, ponto e vírgula ou tabulação
      const parts = linha.split(/[,;\t]/).map((p) => p.trim());
      if (parts.length < 2) {
        erros.push(`Linha ${idx + 1}: Formato inválido. Use "SKU, QUANTIDADE"`);
        return;
      }

      const sku = parts[0].toUpperCase();
      const qtd = parseInt(parts[1], 10);

      if (isNaN(qtd) || qtd <= 0) {
        erros.push(`Linha ${idx + 1} (${sku}): Quantidade "${parts[1]}" inválida.`);
        return;
      }

      const prod = produtos.find(
        (p) => p.sku.toUpperCase() === sku || p.ean === sku
      );

      if (!prod) {
        erros.push(`Linha ${idx + 1}: SKU "${sku}" não cadastrado.`);
        return;
      }

      novosItens.push({ produto: prod, quantidade: qtd });
    });

    if (novosItens.length > 0) {
      setListaDigitada((prev) => {
        const merged = [...prev];
        novosItens.forEach((novo) => {
          const idx = merged.findIndex((m) => m.produto.id === novo.produto.id);
          if (idx >= 0) {
            merged[idx] = {
              ...merged[idx],
              quantidade: merged[idx].quantidade + novo.quantidade,
            };
          } else {
            merged.push(novo);
          }
        });
        return merged;
      });
    }

    setCsvReport({
      sucesso: novosItens.length,
      erros,
    });
  };

  const handleRemoveFromList = (prodId: string) => {
    setListaDigitada((prev) => prev.filter((it) => it.produto.id !== prodId));
  };

  const handleEnviarParaCarrinho = () => {
    if (listaDigitada.length === 0) return;
    onAddMultipleToCart(listaDigitada);
    setListaDigitada([]);
    openCart();
  };

  const totalDigitado = listaDigitada.reduce((acc, item) => {
    const preco = getPrecoCliente(item.produto);
    return acc + preco * item.quantidade;
  }, 0);

  return (
    <div className="space-y-6 pb-12">
      {/* Header explicativo */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                Módulo Comprador B2B
              </span>
              <span className="text-[10px] bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 font-bold px-2 py-0.5 rounded">
                Alta Produtividade
              </span>
            </div>
            <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100 mt-1">
              Digitação Rápida de Itens & Importação em Lote
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Insira dezenas de itens em segundos informando apenas o código SKU ou colando os dados da sua planilha de compras.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Painel 1: Entrada Rápida por SKU + Quantidade */}
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-stone-800 mb-4">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <PackagePlus className="w-4 h-4 text-blue-600" />
                Entrada Unitária por SKU
              </h3>
              <span className="text-[11px] text-stone-400">Atalho: Pressione Enter</span>
            </div>

            <form onSubmit={handleAddSingleItem} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Código SKU / EAN:
                  </label>
                  <input
                    id="input-quick-sku"
                    type="text"
                    value={skuInput}
                    onChange={(e) => setSkuInput(e.target.value)}
                    placeholder="Ex: ROL-SKF-6205-2RS"
                    className="w-full font-mono text-sm bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-2 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Quantidade:
                  </label>
                  <input
                    id="input-quick-qtd"
                    type="number"
                    value={qtdInput}
                    onChange={(e) => setQtdInput(e.target.value)}
                    min="1"
                    className="w-full font-mono text-sm bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-2 text-stone-900 dark:text-stone-100 text-center focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* SKUs Sugeridos para Teste */}
              <div>
                <span className="text-[11px] text-stone-500 block mb-1.5 font-medium">
                  SKUs frequentes para teste rápido:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {produtos.slice(0, 5).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSkuInput(p.sku)}
                      className="text-[11px] font-mono bg-stone-100 hover:bg-blue-50 dark:bg-stone-800 dark:hover:bg-blue-950/60 text-stone-700 dark:text-stone-300 px-2 py-1 rounded border border-stone-200 dark:border-stone-700 transition-colors cursor-pointer"
                    >
                      {p.sku}
                    </button>
                  ))}
                </div>
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/60 p-2.5 rounded-lg border border-rose-200 dark:border-rose-900">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="flex items-center gap-2 text-xs text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="submit"
                id="btn-adicionar-sku"
                className="w-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold py-2.5 px-4 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                Adicionar à Lista de Digitação
              </button>
            </form>
          </div>
        </div>

        {/* Painel 2: Importação Rápida via Planilha / CSV / Ctrl+V */}
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-stone-800 mb-4">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                Importar CSV / Colar Colunas
              </h3>
              <span className="text-[11px] text-stone-400">Padrão: SKU, Quantidade</span>
            </div>

            <div className="space-y-3">
              <textarea
                id="textarea-csv"
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                rows={5}
                placeholder="Cole linhas no formato: SKU, QUANTIDADE&#10;Exemplo:&#10;ROL-SKF-6205-2RS, 50&#10;VAL-SOL-PNE-24V, 10"
                className="w-full font-mono text-xs bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg p-3 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-emerald-600 focus:outline-hidden"
              />

              {csvReport && (
                <div className="text-xs space-y-1 bg-stone-50 dark:bg-stone-800/60 p-3 rounded-lg border border-stone-200 dark:border-stone-700">
                  <div className="font-bold text-emerald-600 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    {csvReport.sucesso} itens válidos processados!
                  </div>
                  {csvReport.erros.map((err, i) => (
                    <div key={i} className="text-rose-600 text-[11px] flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{err}</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                id="btn-processar-csv"
                onClick={handleProcessCsv}
                className="w-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold py-2.5 px-4 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <Upload className="w-4 h-4" />
                Validar e Carregar Itens do CSV
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Lista de Itens Digitados / Prontos para o Carrinho */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-100 dark:border-stone-800">
          <div>
            <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              Itens Digitados ({listaDigitada.length})
            </h3>
            <span className="text-xs text-stone-500">
              Revise os itens antes de transferir para a emissão formal do pedido B2B.
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <span className="text-xs text-stone-500 block">Subtotal Estimado:</span>
              <span className="text-lg font-black text-blue-700 dark:text-blue-400">
                {formatCurrencyBRL(totalDigitado)}
              </span>
            </div>

            <button
              id="btn-transferir-carrinho"
              onClick={handleEnviarParaCarrinho}
              disabled={listaDigitada.length === 0}
              className={`py-2.5 px-5 rounded-xl font-bold text-xs shadow-xs transition-all flex items-center gap-2 cursor-pointer ${
                listaDigitada.length > 0
                  ? 'bg-blue-700 hover:bg-blue-800 text-white'
                  : 'bg-stone-200 text-stone-400 cursor-not-allowed'
              }`}
            >
              <span>Transferir para o Carrinho</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {listaDigitada.length > 0 ? (
          <div className="mt-4 divide-y divide-stone-100 dark:divide-stone-800 border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden text-xs">
            {listaDigitada.map(({ produto, quantidade }) => {
              const preco = getPrecoCliente(produto);
              const subtotal = preco * quantidade;

              return (
                <div
                  key={produto.id}
                  className="p-3.5 bg-white dark:bg-stone-900 flex items-center justify-between gap-3 hover:bg-stone-50 dark:hover:bg-stone-800/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {produto.sku}
                      </span>
                      <span className="text-[10px] bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 rounded text-stone-600">
                        {produto.categoria}
                      </span>
                    </div>
                    <p className="text-stone-800 dark:text-stone-200 font-semibold truncate mt-0.5">
                      {produto.descricao}
                    </p>
                  </div>

                  <div className="flex items-center gap-6 shrink-0 text-right">
                    <div>
                      <span className="text-stone-500 block">Qtd:</span>
                      <span className="font-bold text-stone-900 dark:text-stone-100">
                        {quantidade} {produto.unidade_medida}
                      </span>
                    </div>

                    <div>
                      <span className="text-stone-500 block">Unitário:</span>
                      <span className="font-semibold text-stone-800 dark:text-stone-200">
                        {formatCurrencyBRL(preco)}
                      </span>
                    </div>

                    <div>
                      <span className="text-stone-500 block">Subtotal:</span>
                      <span className="font-bold text-blue-700 dark:text-blue-400">
                        {formatCurrencyBRL(subtotal)}
                      </span>
                    </div>

                    <button
                      onClick={() => handleRemoveFromList(produto.id)}
                      title="Remover da lista"
                      className="p-1.5 text-stone-400 hover:text-rose-600 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-10 text-stone-400 text-xs">
            Nenhum item adicionado à lista de digitação ainda. Digite um SKU ou importe uma lista acima.
          </div>
        )}
      </div>
    </div>
  );
};
