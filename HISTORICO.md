# Histórico de versões

Mais recente primeiro. PATCH a cada envio ao GitHub; MAJOR/MINOR só quando pedido.

## 0.0.2 — 2026-12-08

- Catálogo: o material em poder de terceiros (localização do tipo `terceiros`, do erp-producao) fica fora do saldo disponível.
- Títulos, vencidos e limite de crédito passam a vir das tabelas atuais do financeiro (`fin_receber_titulos` e `fin_receber_parcelas`), pelo saldo em aberto.

## 0.0.1 — 2026-11-30

- Portal sobre o ERP BMsoft (`bmerp_000000`): login por CNPJ do cliente + e-mail + senha do comprador (`b2b_usuarios`), só nos clientes vinculados a ele e liberados no B2B (`cad_pessoas.b2b_liberado`); sessão em cookie (iron-session, exige `SESSION_SECRET`), e o servidor ignora empresa e usuário vindos do navegador. Novo `/api/logout`.
- Produtos de `cad_produtos` + `b2b_produtos`, com fotos do erp-estoque; preço pela lista de preço do erp-estoque e desconto por volume, com o mesmo cálculo no front e no servidor (`src/lib/precoB2B.ts`, conferência em `precoB2B.teste.ts`). O servidor recalcula preço, frete e totais ao fechar o pedido; limite excedido, títulos vencidos ou crédito bloqueado deixam o pedido bloqueado.
- Condições de pagamento do pedido vêm dos planos de pagamento do erp-vendas (`ven_planos_pagamento`); sem cadastro, a lista padrão do portal.
- Removidos o seeder de demonstração (`/api/db/seed`), a rota `/api/empresas/:identifier`, o script de colunas de foto e as variáveis do AI Studio.
- Visual BMsoft: tooltips `Dica`, campos com moldura e barra lateral, seleção do conteúdo ao focar.
