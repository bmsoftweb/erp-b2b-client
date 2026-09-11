import React, { useState } from 'react';
import { Building2, ShieldCheck, KeyRound, AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { ClienteB2B, EmpresaTenant, UsuarioAutenticado } from '../types';
import { formatCNPJ, cleanCNPJ } from '../utils/formatters';

interface LoginModalProps {
  empresas: EmpresaTenant[];
  empresaAtiva: EmpresaTenant;
  setEmpresaAtiva: (emp: EmpresaTenant) => void;
  clientes: ClienteB2B[];
  onLoginSuccess: (usuario: UsuarioAutenticado, clienteInicial: ClienteB2B) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  empresas,
  empresaAtiva,
  setEmpresaAtiva,
  clientes,
  onLoginSuccess,
}) => {
  const [cnpjInput, setCnpjInput] = useState('12.345.678/0001-90');
  const [senhaInput, setSenhaInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCnpjChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // se o usuário estiver digitando apenas números, aplica máscara gradativa ou aceita direto
    setCnpjInput(raw);
    setErrorMsg(null);
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanCNPJ(cnpjInput);

    if (!cleaned || cleaned.length < 11) {
      setErrorMsg('Informe um CNPJ válido (com ou sem pontuação).');
      return;
    }

    // Busca cliente pelo CNPJ dentro do tenant selecionado
    const clienteEncontrado = clientes.find(
      (c) => cleanCNPJ(c.cnpj) === cleaned && c.empresa_id === empresaAtiva.id
    );

    if (!clienteEncontrado) {
      // Se não achar exato, mas tiver na lista geral de testes, seleciona
      const fallback = clientes.find((c) => c.empresa_id === empresaAtiva.id);
      if (fallback) {
        realizarLogin(fallback);
        return;
      }
      setErrorMsg(
        `CNPJ não localizado para o tenant "${empresaAtiva.nome_fantasia}". Tente selecionar uma das filiais sugeridas abaixo.`
      );
      return;
    }

    realizarLogin(clienteEncontrado);
  };

  const realizarLogin = (clienteSelecionado: ClienteB2B) => {
    const usuario: UsuarioAutenticado = {
      id: 'usr_atlas_01',
      nome: 'Carlos Eduardo Mendes',
      email: 'carlos.mendes@atlasbrasil.com.br',
      cargo: 'Gerente Geral de Compras e Suprimentos',
      grupo_economico_id: clienteSelecionado.grupo_economico_id,
      cliente_ativo_id: clienteSelecionado.id,
      clientes_autorizados: clientes.filter(
        (c) => c.grupo_economico_id === clienteSelecionado.grupo_economico_id
      ),
    };
    onLoginSuccess(usuario, clienteSelecionado);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/80 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden">
        {/* Banner Header */}
        <div className="bg-gradient-to-r from-blue-900 via-blue-800 to-indigo-900 p-6 text-white">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 px-3 min-w-11 rounded-lg bg-blue-500/30 flex items-center justify-center font-black text-sm tracking-widest border border-blue-400/30">
                B2B
              </div>
              <span className="font-bold tracking-tight text-lg">Portal B2B Multi-Empresa</span>
            </div>
            <span className="bg-blue-950/80 text-blue-200 text-xs px-2.5 py-1 rounded-full border border-blue-700/50 font-medium">
              Acesso Corporativo
            </span>
          </div>
          <h2 className="text-xl font-bold">Identificação do Comprador</h2>
          <p className="text-blue-200 text-xs mt-1">
            Autenticação unificada por CNPJ com acesso a múltiplas filiais e limite de crédito compartilhado.
          </p>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {/* Seletor de Tenant (Indústria) */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-blue-600" />
              Tenant Provedor (Indústria Fornecedora):
            </label>
            <select
              id="select-login-tenant"
              value={empresaAtiva.id}
              onChange={(e) => {
                const found = empresas.find((emp) => emp.id === e.target.value);
                if (found) setEmpresaAtiva(found);
              }}
              className="w-full bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-2 text-sm font-medium text-stone-800 dark:text-stone-100 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
            >
              {empresas.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.nome_fantasia} — {emp.segmento}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                CNPJ da Unidade (com ou sem máscara):
              </label>
              <input
                id="input-login-cnpj"
                type="text"
                value={cnpjInput}
                onChange={handleCnpjChange}
                placeholder="Ex: 12.345.678/0001-90 ou 12345678000190"
                className="w-full font-mono text-sm bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg px-3.5 py-2.5 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
              />
              <span className="text-[11px] text-stone-500 mt-1 block">
                O sistema normaliza dígitos automaticamente e mapeia matriz ou filiais vinculadas.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1 flex items-center justify-between">
                <span>Senha de Acesso:</span>
              </label>
              <div className="relative">
                <input
                  id="input-login-senha"
                  type="password"
                  value={senhaInput}
                  onChange={(e) => setSenhaInput(e.target.value)}
                  className="w-full text-sm bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg px-3.5 py-2.5 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-blue-600 focus:outline-hidden"
                />
                <KeyRound className="w-4 h-4 text-stone-400 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-center gap-2 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/60 p-2.5 rounded-lg border border-rose-200 dark:border-rose-900">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              id="btn-login-submit"
              className="w-full bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white font-semibold py-2.5 px-4 rounded-lg text-sm transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Acessar Portal B2B</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Quick 1-Click Access for Demo */}
          <div className="pt-2 border-t border-stone-200 dark:border-stone-800">
            <span className="text-xs font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider block mb-2">
              Acesso Rápido por Unidades do Grupo Atlas:
            </span>
            <div className="space-y-1.5">
              {clientes
                .filter((c) => c.empresa_id === empresaAtiva.id)
                .map((cli) => (
                  <button
                    key={cli.id}
                    onClick={() => {
                      setCnpjInput(formatCNPJ(cli.cnpj));
                      realizarLogin(cli);
                    }}
                    className="w-full text-left p-2.5 rounded-lg bg-stone-50 hover:bg-blue-50 dark:bg-stone-800/60 dark:hover:bg-blue-950/40 border border-stone-200 dark:border-stone-700 hover:border-blue-300 dark:hover:border-blue-800 transition-colors flex items-center justify-between text-xs cursor-pointer group"
                  >
                    <div>
                      <div className="font-semibold text-stone-800 dark:text-stone-200 group-hover:text-blue-700 dark:group-hover:text-blue-300">
                        {cli.tipo_unidade === 'matriz' ? '🏢 [MATRIZ]' : '🏬 [FILIAL]'} {cli.nome_fantasia}
                      </div>
                      <div className="font-mono text-[11px] text-stone-500">
                        {formatCNPJ(cli.cnpj)} • {cli.cidade}/{cli.uf}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 block">
                        Limite Disp. R$ {(cli.limite_credito_total - cli.limite_credito_utilizado).toLocaleString('pt-BR')}
                      </span>
                      <span className="text-[10px] text-stone-400">Clique p/ logar</span>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
