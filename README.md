# Portal B2B do comprador

Portal onde o cliente da empresa compra: catálogo, carrinho, pedidos e títulos. Roda sobre o
ERP BMsoft (`bmerp_000000`); a configuração fica no painel `../../admin/code`.

## Login

CNPJ do cliente + e-mail + senha do comprador (`b2b_usuarios`). O comprador só entra pelos
clientes vinculados a ele em `b2b_usuarios_clientes` (cadastro no painel) **e** marcados como liberados
no B2B (`cad_pessoas.b2b_liberado`, no erp-vendas ou no admin). Senha em branco =
primeiro acesso: a senha digitada (mínimo 6 caracteres) passa a valer.

A sessão é um cookie (iron-session). Empresa, comprador e clientes saem dela; o servidor
ignora `empresa_id`/`usuario_id` vindos do navegador.

## Produtos

`cad_produtos` do ERP + `b2b_produtos` (publicação, aplicação, múltiplo, promoção, estoque mínimo) e
`b2b_descontos_volume`, mantidos no erp-estoque (ação "B2B" do produto). Fotos: `cad_produtos_imagens` sem variante, a
principal primeiro (ação "Imagens" do erp-estoque).

## Pedido

Preço = preço base (promoção ou preço de venda) → **lista de preço do erp-estoque** (`pre_listas`,
canal "B2B" ou sem canal; critérios do cliente: tipo, cidade, UF, região, vendedor, clube) → desconto
por volume. O motor é uma cópia do `lib/precos.ts` do erp-estoque (`src/lib/precos.ts`); front e
servidor usam o mesmo cálculo (`src/lib/precoB2B.ts`, conferência em `precoB2B.teste.ts`). Lista com
faixa de valor do pedido ou de prazo médio não vale no portal. O servidor recalcula preço, frete e
totais ao fechar o pedido. Pedido que excede o limite, com títulos vencidos ou cliente com
crédito bloqueado entra **bloqueado**. Limite 0 = sem limite definido.

O pedido **fechado** é recebido no erp-vendas (Requisição Externa `BM-B2B`) e volta como
**faturado** quando a nota é autorizada.

## Como rodar

```bash
npm install
npm run dev
```

Sobe em <http://localhost:3011> (`PORT`). `.env`: `MYSQL_*`, `SESSION_SECRET`,
`BLOB_READ_WRITE_TOKEN`.
