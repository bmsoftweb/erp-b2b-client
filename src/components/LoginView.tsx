import React, { useState } from 'react';
import { Building2, Lock, ArrowRight, ShieldCheck, AlertCircle, Eye, EyeOff, CheckCircle, Mail, Sparkles } from 'lucide-react';
import { ClienteB2B, EmpresaTenant, UsuarioAutenticado } from '../types';
import { cleanCNPJ } from '../utils/formatters';
import { ThemeMode } from '../utils/theme';
import { ThemeToggle } from './ThemeToggle';

interface LoginViewProps {
  clientes: ClienteB2B[];
  empresas: EmpresaTenant[];
  empresaAtiva?: EmpresaTenant;
  isTenantLocked?: boolean;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onLoginSuccess: (
    usuario: UsuarioAutenticado,
    cliente: ClienteB2B,
    empresa: EmpresaTenant,
    clientesDoGrupo?: ClienteB2B[]
  ) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  clientes,
  empresas,
  empresaAtiva,
  theme = 'light',
  onToggleTheme,
  onLoginSuccess,
}) => {
  const [cnpj, setCnpj] = useState('');
  const [usuarioEmail, setUsuarioEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Formatação automática do CNPJ ao digitar
  const handleCnpjChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value.replace(/\D/g, '').slice(0, 14);
    let formatted = rawValue;

    if (rawValue.length > 12) {
      formatted = `${rawValue.slice(0, 2)}.${rawValue.slice(2, 5)}.${rawValue.slice(5, 8)}/${rawValue.slice(8, 12)}-${rawValue.slice(12)}`;
    } else if (rawValue.length > 8) {
      formatted = `${rawValue.slice(0, 2)}.${rawValue.slice(2, 5)}.${rawValue.slice(5, 8)}/${rawValue.slice(8)}`;
    } else if (rawValue.length > 5) {
      formatted = `${rawValue.slice(0, 2)}.${rawValue.slice(2, 5)}.${rawValue.slice(5)}`;
    } else if (rawValue.length > 2) {
      formatted = `${rawValue.slice(0, 2)}.${rawValue.slice(2)}`;
    }

    setCnpj(formatted);
    setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanCNPJ(cnpj);
    const emailLimpo = usuarioEmail.trim().toLowerCase();

    if (!cleaned || cleaned.length < 14) {
      setErrorMessage('Por favor, informe o CNPJ completo da empresa (14 dígitos).');
      return;
    }

    if (!emailLimpo) {
      setErrorMessage('Por favor, informe o seu usuário / e-mail cadastrado (usuarios.email).');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      // 1. Autenticação na API do servidor (/api/login)
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cnpj: cleaned,
          usuario: emailLimpo,
          email: emailLimpo,
          senha,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.cliente && data.empresa) {
          const cli: ClienteB2B = data.cliente;
          const emp: EmpresaTenant = data.empresa;
          const clientesDoGrupo: ClienteB2B[] = Array.isArray(data.clientesDoGrupo) && data.clientesDoGrupo.length > 0
            ? data.clientesDoGrupo
            : [cli];

          const usuarioAutenticado: UsuarioAutenticado = {
            id: data.usuario?.id || `usr_${cli.id}`,
            nome: data.usuario?.nome || (cli.razao_social.includes('Atlas') ? 'Carlos Alberto Mendes' : 'Mariana Siqueira'),
            email: data.usuario?.email || emailLimpo,
            cargo: data.usuario?.cargo || 'Gerente de Suprimentos & Compras',
            empresa_id: data.usuario?.empresa_id || emp.id,
            grupo_economico_id: data.usuario?.grupo_economico_id || cli.grupo_economico_id,
            cliente_ativo_id: cli.id,
            clientes_autorizados: clientesDoGrupo,
          };

          if (data.primeiroAcesso) {
            setInfoMessage(data.message || 'Senha cadastrada com sucesso via bcrypt!');
            setTimeout(() => {
              onLoginSuccess(usuarioAutenticado, cli, emp, clientesDoGrupo);
            }, 900);
            return;
          }

          onLoginSuccess(usuarioAutenticado, cli, emp, clientesDoGrupo);
          return;
        }
      } else {
        const errData = await response.json().catch(() => null);
        if (errData?.error) {
          setErrorMessage(errData.error);
          return;
        }
      }

      // 2. Fallback de verificação local caso a API não responda
      const clienteEncontrado = clientes.find((c) => cleanCNPJ(c.cnpj) === cleaned);
      if (clienteEncontrado) {
        const emp = empresas.find((e) => e.id === clienteEncontrado.empresa_id) || empresas[0];
        const clientesDoGrupo = clientes.filter(
          (c) => c.empresa_id === emp.id && (c.grupo_economico_id === clienteEncontrado.grupo_economico_id || c.id === clienteEncontrado.id)
        );
        const usuario: UsuarioAutenticado = {
          id: `usr_${clienteEncontrado.id}`,
          nome: clienteEncontrado.razao_social.includes('Atlas') ? 'Carlos Alberto Mendes' : 'Mariana Siqueira',
          email: emailLimpo,
          cargo: 'Gerente Geral de Suprimentos & Compras',
          empresa_id: emp.id,
          grupo_economico_id: clienteEncontrado.grupo_economico_id,
          cliente_ativo_id: clienteEncontrado.id,
          clientes_autorizados: clientesDoGrupo,
        };
        onLoginSuccess(usuario, clienteEncontrado, emp, clientesDoGrupo);
        return;
      }

      setErrorMessage('CNPJ não cadastrado ou credenciais incorretas.');
    } catch (err: any) {
      // Fallback em caso de falha de conexão com o servidor
      const clienteEncontrado = clientes.find((c) => cleanCNPJ(c.cnpj) === cleaned);
      if (clienteEncontrado) {
        const emp = empresas.find((e) => e.id === clienteEncontrado.empresa_id) || empresas[0];
        const clientesDoGrupo = clientes.filter(
          (c) => c.empresa_id === emp.id && (c.grupo_economico_id === clienteEncontrado.grupo_economico_id || c.id === clienteEncontrado.id)
        );
        const usuario: UsuarioAutenticado = {
          id: `usr_${clienteEncontrado.id}`,
          nome: 'Carlos Alberto Mendes',
          email: emailLimpo || 'carlos.mendes@atlasmaquinas.com.br',
          cargo: 'Gerente de Compras',
          empresa_id: emp.id,
          grupo_economico_id: clienteEncontrado.grupo_economico_id,
          cliente_ativo_id: clienteEncontrado.id,
          clientes_autorizados: clientesDoGrupo,
        };
        onLoginSuccess(usuario, clienteEncontrado, emp, clientesDoGrupo);
        return;
      }
      setErrorMessage('Não foi possível validar o acesso. Tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 dark:bg-stone-950 flex flex-col justify-between items-center p-4 sm:p-6 select-none relative">
      {/* Top Floating Controls */}
      {onToggleTheme && (
        <div className="absolute top-4 right-4 z-20">
          <ThemeToggle
            theme={theme}
            onToggle={onToggleTheme}
            variant="login"
          />
        </div>
      )}

      <div className="w-full max-w-md my-auto">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center h-14 px-6 min-w-20 rounded-2xl bg-blue-700 text-white font-black text-xl tracking-widest shadow-lg shadow-blue-700/20 mb-3 border border-blue-600">
            B2B
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
              Portal B2B de Suprimentos
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-400 mt-1">
              Acesso exclusivo para compras, cotações e pedidos de indústria
            </p>
          </div>
        </div>

        {/* Login Box */}
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-xl p-6 sm:p-8">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              Acesso ao Portal
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Informe o CNPJ da empresa, seu usuário cadastrado e sua senha
            </p>
          </div>

          {errorMessage && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {infoMessage && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 flex items-start gap-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{infoMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* 1. CNPJ Input */}
            <div>
              <label
                htmlFor="input-login-cnpj"
                className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
              >
                1. CNPJ da Empresa (clientes.cnpj)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400">
                  <Building2 className="w-4 h-4" />
                </div>
                <input
                  id="input-login-cnpj"
                  type="text"
                  value={cnpj}
                  onChange={handleCnpjChange}
                  placeholder="00.000.000/0000-00"
                  maxLength={18}
                  autoComplete="username"
                  className="w-full font-mono text-sm pl-10 pr-3 py-2.5 bg-stone-50 dark:bg-stone-800/80 border border-stone-300 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:ring-2 focus:ring-blue-600 focus:border-blue-600 outline-hidden transition-all"
                />
              </div>
            </div>

            {/* 2. Usuário (Email) Input */}
            <div>
              <label
                htmlFor="input-login-usuario"
                className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
              >
                2. Usuário / E-mail (usuarios.email)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="input-login-usuario"
                  type="email"
                  value={usuarioEmail}
                  onChange={(e) => {
                    setUsuarioEmail(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="ex: comprador@suaempresa.com.br"
                  autoComplete="email"
                  className="w-full text-sm pl-10 pr-3 py-2.5 bg-stone-50 dark:bg-stone-800/80 border border-stone-300 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:ring-2 focus:ring-blue-600 focus:border-blue-600 outline-hidden transition-all"
                />
              </div>
            </div>

            {/* 3. Senha Input */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="input-login-senha"
                  className="block text-xs font-semibold text-stone-700 dark:text-stone-300"
                >
                  3. Senha (usuarios.senha_hash)
                </label>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="input-login-senha"
                  type={showPassword ? 'text' : 'password'}
                  value={senha}
                  onChange={(e) => {
                    setSenha(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="Digite sua senha (ou deixe em branco se for primeiro acesso)"
                  autoComplete="current-password"
                  className="w-full text-sm pl-10 pr-10 py-2.5 bg-stone-50 dark:bg-stone-800/80 border border-stone-300 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:ring-2 focus:ring-blue-600 focus:border-blue-600 outline-hidden transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Dica informativa sobre primeiro acesso e gravação automática em bcrypt */}
            <div className="p-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 flex items-start gap-2 text-[11px] text-blue-800 dark:text-blue-300">
              <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
              <span>
                <strong>Primeiro Acesso:</strong> Se o seu usuário estiver com a senha em branco no banco de dados, a senha digitada aqui será criptografada em <strong>bcrypt</strong> e salva automaticamente.
              </span>
            </div>

            {/* Botão Entrar */}
            <button
              id="btn-login-submit"
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 flex items-center justify-center gap-2 bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white font-semibold py-3 px-4 rounded-xl text-sm transition-all shadow-md shadow-blue-700/20 disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <span>Entrar no Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Footer Segurança */}
      <div className="w-full max-w-md text-center py-3 text-xs text-stone-400 flex items-center justify-center gap-2">
        <ShieldCheck className="w-4 h-4 text-emerald-600" />
        <span>Ambiente B2B Criptografado • BCrypt Hash Ativo</span>
      </div>
    </div>
  );
};
