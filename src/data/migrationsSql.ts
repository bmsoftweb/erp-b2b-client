export const MYSQL_MIGRATIONS_SQL = `--
-- Set character set the client will use to send SQL statements to the server
--
SET NAMES 'utf8';

--
-- Set default database
--
USE b2bweb;

--
-- Create table \`empresas\`
--
CREATE TABLE empresas (
  id bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid char(36) NOT NULL,
  razao_social varchar(255) NOT NULL,
  nome_fantasia varchar(255) NOT NULL,
  cnpj char(14) NOT NULL COMMENT 'CNPJ sem formatação (14 dígitos)',
  inscricao_estadual varchar(30) DEFAULT NULL,
  segmento varchar(100) NOT NULL,
  email_contato varchar(150) NOT NULL,
  telefone varchar(20) DEFAULT NULL,
  cidade varchar(100) NOT NULL,
  uf char(2) NOT NULL,
  ativo tinyint(1) NOT NULL DEFAULT 1,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
)
ENGINE = INNODB,
CHARACTER SET utf8mb4,
COLLATE utf8mb4_unicode_ci,
COMMENT = 'Empresas/Indústrias provedoras do sistema (Tenants)',
ROW_FORMAT = DYNAMIC;

--
-- Create index \`cnpj\` on table \`empresas\`
--
ALTER TABLE empresas
ADD UNIQUE INDEX cnpj (cnpj);

--
-- Create index \`idx_empresas_ativo\` on table \`empresas\`
--
ALTER TABLE empresas
ADD INDEX idx_empresas_ativo (ativo);

--
-- Create index \`idx_empresas_cnpj\` on table \`empresas\`
--
ALTER TABLE empresas
ADD INDEX idx_empresas_cnpj (cnpj);

--
-- Create index \`uuid\` on table \`empresas\`
--
ALTER TABLE empresas
ADD UNIQUE INDEX uuid (uuid);

--
-- Create table \`usuarios\`
--
CREATE TABLE usuarios (
  id bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  empresa_id bigint UNSIGNED NOT NULL,
  nome varchar(150) NOT NULL,
  email varchar(150) NOT NULL,
  senha_hash varchar(255) NOT NULL COMMENT 'Senha criptografada bcrypt/argon2',
  cargo varchar(80) DEFAULT NULL,
  ativo tinyint(1) NOT NULL DEFAULT 1,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
)
ENGINE = INNODB,
CHARACTER SET utf8mb4,
COLLATE utf8mb4_unicode_ci,
ROW_FORMAT = DYNAMIC;

--
-- Create index \`uk_empresa_email\` on table \`usuarios\`
--
ALTER TABLE usuarios
ADD UNIQUE INDEX uk_empresa_email (empresa_id, email);

--
-- Create foreign key
--
ALTER TABLE usuarios
ADD CONSTRAINT fk_usuarios_empresa FOREIGN KEY (empresa_id)
REFERENCES empresas (id) ON DELETE CASCADE;

--
-- Create table \`tabelas_preco\`
--
CREATE TABLE tabelas_preco (
  id bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  empresa_id bigint UNSIGNED NOT NULL,
  codigo varchar(50) NOT NULL,
  nome varchar(150) NOT NULL,
  descricao text DEFAULT NULL,
  fator_multiplicador decimal(6, 4) NOT NULL DEFAULT 1.0000 COMMENT 'Ex: 0.8500 para 15% de desconto padrão',
  ativo tinyint(1) NOT NULL DEFAULT 1,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
)
ENGINE = INNODB,
CHARACTER SET utf8mb4,
COLLATE utf8mb4_unicode_ci,
COMMENT = 'Tabelas de preço comercial vinculadas aos clientes',
ROW_FORMAT = DYNAMIC;

--
-- Create index \`uk_empresa_codigo_tabela\` on table \`tabelas_preco\`
--
ALTER TABLE tabelas_preco
ADD UNIQUE INDEX uk_empresa_codigo_tabela (empresa_id, codigo);

--
-- Create foreign key
--
ALTER TABLE tabelas_preco
ADD CONSTRAINT fk_tabelas_preco_empresa FOREIGN KEY (empresa_id)
REFERENCES empresas (id) ON DELETE CASCADE;

--
-- Create table \`produtos\`
--
CREATE TABLE produtos (
  id bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  empresa_id bigint UNSIGNED NOT NULL,
  sku varchar(60) NOT NULL,
  ean varchar(14) DEFAULT NULL,
  descricao varchar(255) NOT NULL,
  categoria varchar(100) NOT NULL,
  aplicacao varchar(150) NOT NULL,
  ncm char(8) NOT NULL,
  unidade_medida varchar(6) NOT NULL DEFAULT 'UN',
  multiplo_venda int UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Ex: caixas com 10 un',
  preco_base decimal(12, 2) NOT NULL,
  estoque_disponivel int NOT NULL DEFAULT 0,
  estoque_minimo int NOT NULL DEFAULT 0,
  status_estoque enum ('pronta_entrega', 'sob_encomenda', 'baixo_estoque') NOT NULL DEFAULT 'pronta_entrega',
  ativo tinyint(1) NOT NULL DEFAULT 1,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
)
ENGINE = INNODB,
CHARACTER SET utf8mb4,
COLLATE utf8mb4_unicode_ci,
COMMENT = 'Catálogo industrial de produtos',
ROW_FORMAT = DYNAMIC;

--
-- Create index \`idx_produtos_tenant_aplicacao\` on table \`produtos\`
--
ALTER TABLE produtos
ADD INDEX idx_produtos_tenant_aplicacao (empresa_id, aplicacao);

--
-- Create index \`idx_produtos_tenant_categoria\` on table \`produtos\`
--
ALTER TABLE produtos
ADD INDEX idx_produtos_tenant_categoria (empresa_id, categoria);

--
-- Create index \`idx_produtos_tenant_ean\` on table \`produtos\`
--
ALTER TABLE produtos
ADD INDEX idx_produtos_tenant_ean (empresa_id, ean);

--
-- Create index \`idx_produtos_tenant_sku\` on table \`produtos\`
--
ALTER TABLE produtos
ADD INDEX idx_produtos_tenant_sku (empresa_id, sku);

--
-- Create index \`uk_empresa_sku\` on table \`produtos\`
--
ALTER TABLE produtos
ADD UNIQUE INDEX uk_empresa_sku (empresa_id, sku);

--
-- Create foreign key
--
ALTER TABLE produtos
ADD CONSTRAINT fk_produtos_empresa FOREIGN KEY (empresa_id)
REFERENCES empresas (id) ON DELETE CASCADE;

--
-- Create table \`regras_desconto_volume\`
--
CREATE TABLE regras_desconto_volume (
  id bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  empresa_id bigint UNSIGNED NOT NULL,
  produto_id bigint UNSIGNED NOT NULL,
  qtd_minima int UNSIGNED NOT NULL,
  desconto_percentual decimal(5, 2) NOT NULL COMMENT 'Ex: 10.00 para 10%',
  PRIMARY KEY (id)
)
ENGINE = INNODB,
CHARACTER SET utf8mb4,
COLLATE utf8mb4_unicode_ci,
COMMENT = 'Descontos progressivos B2B por escala de compra',
ROW_FORMAT = DYNAMIC;

--
-- Create index \`idx_rdv_empresa_prod\` on table \`regras_desconto_volume\`
--
ALTER TABLE regras_desconto_volume
ADD INDEX idx_rdv_empresa_prod (empresa_id, produto_id);

--
-- Create index \`uk_produto_qtd_minima\` on table \`regras_desconto_volume\`
--
ALTER TABLE regras_desconto_volume
ADD UNIQUE INDEX uk_produto_qtd_minima (produto_id, qtd_minima);

--
-- Create foreign key
--
ALTER TABLE regras_desconto_volume
ADD CONSTRAINT fk_rdv_empresa FOREIGN KEY (empresa_id)
REFERENCES empresas (id) ON DELETE CASCADE;

--
-- Create foreign key
--
ALTER TABLE regras_desconto_volume
ADD CONSTRAINT fk_rdv_produto FOREIGN KEY (produto_id)
REFERENCES produtos (id) ON DELETE CASCADE;

--
-- Create table \`grupos_economicos\`
--
CREATE TABLE grupos_economicos (
  id bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  empresa_id bigint UNSIGNED NOT NULL COMMENT 'Tenant fornecedor',
  codigo_grupo varchar(50) NOT NULL,
  nome_grupo varchar(255) NOT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_at timestamp NULL DEFAULT (CURTIME()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
)
ENGINE = INNODB,
CHARACTER SET utf8mb4,
COLLATE utf8mb4_unicode_ci,
COMMENT = 'Grupos Econômicos agrupadores de Matriz e Filiais',
ROW_FORMAT = DYNAMIC;

--
-- Create index \`uk_empresa_codigo_grupo\` on table \`grupos_economicos\`
--
ALTER TABLE grupos_economicos
ADD UNIQUE INDEX uk_empresa_codigo_grupo (empresa_id, codigo_grupo);

--
-- Create foreign key
--
ALTER TABLE grupos_economicos
ADD CONSTRAINT fk_grupos_empresa FOREIGN KEY (empresa_id)
REFERENCES empresas (id) ON DELETE CASCADE;

--
-- Create table \`clientes\`
--
CREATE TABLE clientes (
  id bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  empresa_id bigint UNSIGNED NOT NULL COMMENT 'Tenant isolador',
  grupo_economico_id bigint UNSIGNED DEFAULT NULL COMMENT 'Vínculo Matriz/Filiais',
  tabela_preco_id bigint UNSIGNED NOT NULL,
  tipo_unidade enum ('matriz', 'filial') NOT NULL DEFAULT 'matriz',
  cnpj char(14) NOT NULL COMMENT 'CNPJ sem pontuação',
  razao_social varchar(255) NOT NULL,
  nome_fantasia varchar(255) NOT NULL,
  inscricao_estadual varchar(30) DEFAULT NULL,
  endereco_logradouro varchar(255) NOT NULL,
  endereco_numero varchar(20) NOT NULL,
  endereco_bairro varchar(100) NOT NULL,
  endereco_cidade varchar(100) NOT NULL,
  endereco_uf char(2) NOT NULL,
  endereco_cep char(8) NOT NULL,
  limite_credito_total decimal(14, 2) NOT NULL DEFAULT 0.00 COMMENT 'Limite concedido pelo financeiro',
  limite_credito_utilizado decimal(14, 2) NOT NULL DEFAULT 0.00 COMMENT 'Saldo comprometido em pedidos em aberto + títulos pendentes',
  status_credito enum ('aprovado', 'em_analise', 'suspenso', 'bloqueado') NOT NULL DEFAULT 'aprovado',
  ativo tinyint(1) NOT NULL DEFAULT 1,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
)
ENGINE = INNODB,
CHARACTER SET utf8mb4,
COLLATE utf8mb4_unicode_ci,
COMMENT = 'Clientes compradores B2B com CNPJ e política de crédito',
ROW_FORMAT = DYNAMIC;

--
-- Create index \`idx_clientes_status_credito\` on table \`clientes\`
--
ALTER TABLE clientes
ADD INDEX idx_clientes_status_credito (empresa_id, status_credito);

--
-- Create index \`idx_clientes_tenant_cnpj\` on table \`clientes\`
--
ALTER TABLE clientes
ADD INDEX idx_clientes_tenant_cnpj (empresa_id, cnpj);

--
-- Create index \`idx_clientes_tenant_grupo\` on table \`clientes\`
--
ALTER TABLE clientes
ADD INDEX idx_clientes_tenant_grupo (empresa_id, grupo_economico_id);

--
-- Create index \`uk_empresa_cnpj\` on table \`clientes\`
--
ALTER TABLE clientes
ADD UNIQUE INDEX uk_empresa_cnpj (empresa_id, cnpj);

--
-- Create foreign key
--
ALTER TABLE clientes
ADD CONSTRAINT fk_clientes_empresa FOREIGN KEY (empresa_id)
REFERENCES empresas (id) ON DELETE CASCADE;

--
-- Create foreign key
--
ALTER TABLE clientes
ADD CONSTRAINT fk_clientes_grupo FOREIGN KEY (grupo_economico_id)
REFERENCES grupos_economicos (id) ON DELETE SET NULL;

--
-- Create foreign key
--
ALTER TABLE clientes
ADD CONSTRAINT fk_clientes_tabela FOREIGN KEY (tabela_preco_id)
REFERENCES tabelas_preco (id);

--
-- Create table \`usuarios_clientes_acesso\`
--
CREATE TABLE usuarios_clientes_acesso (
  usuario_id bigint UNSIGNED NOT NULL,
  cliente_id bigint UNSIGNED NOT NULL,
  pode_emitir_pedido tinyint(1) NOT NULL DEFAULT 1,
  pode_aprovar_orcamento tinyint(1) NOT NULL DEFAULT 0,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (usuario_id, cliente_id)
)
ENGINE = INNODB,
CHARACTER SET utf8mb4,
COLLATE utf8mb4_unicode_ci,
COMMENT = 'Mapeamento N:N de usuários para múltiplos CNPJs autorizados',
ROW_FORMAT = DYNAMIC;

--
-- Create index \`idx_uca_cliente\` on table \`usuarios_clientes_acesso\`
--
ALTER TABLE usuarios_clientes_acesso
ADD INDEX idx_uca_cliente (cliente_id);

--
-- Create foreign key
--
ALTER TABLE usuarios_clientes_acesso
ADD CONSTRAINT fk_uca_cliente FOREIGN KEY (cliente_id)
REFERENCES clientes (id) ON DELETE CASCADE;

--
-- Create foreign key
--
ALTER TABLE usuarios_clientes_acesso
ADD CONSTRAINT fk_uca_usuario FOREIGN KEY (usuario_id)
REFERENCES usuarios (id) ON DELETE CASCADE;

--
-- Create table \`pedidos\`
--
CREATE TABLE pedidos (
  id bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  empresa_id bigint UNSIGNED NOT NULL COMMENT 'Tenant isolador',
  cliente_id bigint UNSIGNED NOT NULL COMMENT 'CNPJ faturado',
  numero_pedido varchar(40) NOT NULL,
  status enum ('aberto', 'fechado', 'bloqueado', 'faturado', 'enviado', 'entregue', 'cancelado_cliente', 'cancelado_loja') NOT NULL DEFAULT 'aberto' COMMENT 'Estado estrito do pedido',
  condicao_pagamento varchar(100) NOT NULL COMMENT 'Ex: Boleto 30/60/90 dias',
  tipo_frete enum ('CIF', 'FOB_REDESPACHO', 'RETIRADA_FABRICA') NOT NULL DEFAULT 'CIF',
  transportadora_nome varchar(150) NOT NULL,
  valor_produtos decimal(14, 2) NOT NULL DEFAULT 0.00,
  valor_frete decimal(14, 2) NOT NULL DEFAULT 0.00,
  valor_descontos decimal(14, 2) NOT NULL DEFAULT 0.00,
  valor_total decimal(14, 2) NOT NULL DEFAULT 0.00,
  limite_credito_momento decimal(14, 2) NOT NULL COMMENT 'Limite disponível na data da emissão',
  excedeu_limite tinyint(1) NOT NULL DEFAULT 0,
  chave_nfe char(44) DEFAULT NULL COMMENT 'Chave de 44 dígitos da NF-e SEFAZ',
  codigo_rastreio varchar(60) DEFAULT NULL,
  observacoes text DEFAULT NULL,
  data_emissao timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  data_previsao_entrega date DEFAULT NULL,
  create_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
)
ENGINE = INNODB,
CHARACTER SET utf8mb4,
COLLATE utf8mb4_unicode_ci,
COMMENT = 'Cabeçalho de pedidos com máquina de estados rigorosa',
ROW_FORMAT = DYNAMIC;

--
-- Create index \`idx_pedidos_tenant_cliente_data\` on table \`pedidos\`
--
ALTER TABLE pedidos
ADD INDEX idx_pedidos_tenant_cliente_data (empresa_id, cliente_id, data_emissao);

--
-- Create index \`idx_pedidos_tenant_nfe\` on table \`pedidos\`
--
ALTER TABLE pedidos
ADD INDEX idx_pedidos_tenant_nfe (empresa_id, chave_nfe);

--
-- Create index \`idx_pedidos_tenant_status\` on table \`pedidos\`
--
ALTER TABLE pedidos
ADD INDEX idx_pedidos_tenant_status (empresa_id, status);

--
-- Create index \`uk_empresa_numero_pedido\` on table \`pedidos\`
--
ALTER TABLE pedidos
ADD UNIQUE INDEX uk_empresa_numero_pedido (empresa_id, numero_pedido);

--
-- Create foreign key
--
ALTER TABLE pedidos
ADD CONSTRAINT fk_pedidos_cliente FOREIGN KEY (cliente_id)
REFERENCES clientes (id);

--
-- Create foreign key
--
ALTER TABLE pedidos
ADD CONSTRAINT fk_pedidos_empresa FOREIGN KEY (empresa_id)
REFERENCES empresas (id) ON DELETE CASCADE;

--
-- Create table \`titulos_financeiros\`
--
CREATE TABLE titulos_financeiros (
  id bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  empresa_id bigint UNSIGNED NOT NULL,
  cliente_id bigint UNSIGNED NOT NULL,
  pedido_id bigint UNSIGNED DEFAULT NULL,
  numero_documento varchar(60) NOT NULL,
  parcela varchar(10) NOT NULL DEFAULT '1/1',
  valor decimal(14, 2) NOT NULL,
  data_emissao date NOT NULL,
  data_vencimento date NOT NULL,
  data_pagamento date DEFAULT NULL,
  status enum ('aberto', 'vencido', 'liquidado') NOT NULL DEFAULT 'aberto',
  linha_digitavel varchar(60) DEFAULT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
)
ENGINE = INNODB,
CHARACTER SET utf8mb4,
COLLATE utf8mb4_unicode_ci,
COMMENT = 'Títulos a receber e controle de inadimplência',
ROW_FORMAT = DYNAMIC;

--
-- Create index \`idx_titulos_tenant_cliente_vencimento\` on table \`titulos_financeiros\`
--
ALTER TABLE titulos_financeiros
ADD INDEX idx_titulos_tenant_cliente_vencimento (empresa_id, cliente_id, data_vencimento);

--
-- Create index \`idx_titulos_tenant_status\` on table \`titulos_financeiros\`
--
ALTER TABLE titulos_financeiros
ADD INDEX idx_titulos_tenant_status (empresa_id, status);

--
-- Create foreign key
--
ALTER TABLE titulos_financeiros
ADD CONSTRAINT fk_titulos_cliente FOREIGN KEY (cliente_id)
REFERENCES clientes (id);

--
-- Create foreign key
--
ALTER TABLE titulos_financeiros
ADD CONSTRAINT fk_titulos_empresa FOREIGN KEY (empresa_id)
REFERENCES empresas (id) ON DELETE CASCADE;

--
-- Create foreign key
--
ALTER TABLE titulos_financeiros
ADD CONSTRAINT fk_titulos_pedido FOREIGN KEY (pedido_id)
REFERENCES pedidos (id) ON DELETE SET NULL;

--
-- Create table \`pedido_itens\`
--
CREATE TABLE pedido_itens (
  id bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  pedido_id bigint UNSIGNED NOT NULL,
  produto_id bigint UNSIGNED NOT NULL,
  sku varchar(60) NOT NULL,
  descricao varchar(255) NOT NULL,
  unidade varchar(6) NOT NULL,
  quantidade int UNSIGNED NOT NULL,
  preco_tabela decimal(12, 2) NOT NULL,
  desconto_aplicado_pct decimal(5, 2) NOT NULL DEFAULT 0.00,
  preco_praticado decimal(12, 2) NOT NULL,
  valor_total decimal(14, 2) NOT NULL,
  PRIMARY KEY (id)
)
ENGINE = INNODB,
CHARACTER SET utf8mb4,
COLLATE utf8mb4_unicode_ci,
COMMENT = 'Itens do pedido com precificação efetiva congelada',
ROW_FORMAT = DYNAMIC;

--
-- Create index \`idx_pi_pedido_id\` on table \`pedido_itens\`
--
ALTER TABLE pedido_itens
ADD INDEX idx_pi_pedido_id (pedido_id);

--
-- Create index \`idx_pi_produto_id\` on table \`pedido_itens\`
--
ALTER TABLE pedido_itens
ADD INDEX idx_pi_produto_id (produto_id);

--
-- Create foreign key
--
ALTER TABLE pedido_itens
ADD CONSTRAINT fk_pi_pedido FOREIGN KEY (pedido_id)
REFERENCES pedidos (id) ON DELETE CASCADE;

--
-- Create foreign key
--
ALTER TABLE pedido_itens
ADD CONSTRAINT fk_pi_produto FOREIGN KEY (produto_id)
REFERENCES produtos (id);

--
-- Create table \`pedido_historico_status\`
--
CREATE TABLE pedido_historico_status (
  id bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  pedido_id bigint UNSIGNED NOT NULL,
  status_anterior enum ('aberto', 'fechado', 'bloqueado', 'faturado', 'enviado', 'entregue', 'cancelado_cliente', 'cancelado_loja') DEFAULT NULL,
  status_novo enum ('aberto', 'fechado', 'bloqueado', 'faturado', 'enviado', 'entregue', 'cancelado_cliente', 'cancelado_loja') NOT NULL,
  autor_tipo enum ('cliente', 'sistema', 'financeiro', 'logistica', 'gestor_loja') NOT NULL,
  autor_nome varchar(150) NOT NULL,
  motivo_justificativa text DEFAULT NULL COMMENT 'Obrigatório para cancelado_loja ou bloqueado',
  detalhes json DEFAULT NULL COMMENT 'Metadados adicionais da transição (ex: NFe, Rastreio)',
  data_hora timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
)
ENGINE = INNODB,
CHARACTER SET utf8mb4,
COLLATE utf8mb4_unicode_ci,
COMMENT = 'Trilha de auditoria das transições da máquina de estados',
ROW_FORMAT = DYNAMIC;

--
-- Create index \`idx_phs_pedido_data\` on table \`pedido_historico_status\`
--
ALTER TABLE pedido_historico_status
ADD INDEX idx_phs_pedido_data (pedido_id, data_hora);

--
-- Create foreign key
--
ALTER TABLE pedido_historico_status
ADD CONSTRAINT fk_phs_pedido FOREIGN KEY (pedido_id)
REFERENCES pedidos (id) ON DELETE CASCADE;
`;
