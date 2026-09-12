import { pool } from './db.js';

export async function seedDatabaseIfEmpty(force = false) {
  const conn = await pool.getConnection();
  try {
    const [empRows] = await conn.query<any[]>('SELECT COUNT(*) as cnt FROM empresas');
    const existingCount = empRows[0]?.cnt ?? 0;

    if (existingCount > 0 && !force) {
      return { seeded: false, message: 'O banco já possui registros nas tabelas.' };
    }

    await conn.beginTransaction();

    if (force) {
      // Limpeza em cascata reversa para reset completo se solicitado
      await conn.query('DELETE FROM pedido_historico_status');
      await conn.query('DELETE FROM pedido_itens');
      await conn.query('DELETE FROM titulos_financeiros');
      await conn.query('DELETE FROM pedidos');
      await conn.query('DELETE FROM usuarios_clientes_acesso');
      await conn.query('DELETE FROM clientes');
      await conn.query('DELETE FROM grupos_economicos');
      await conn.query('DELETE FROM regras_desconto_volume');
      await conn.query('DELETE FROM produtos');
      await conn.query('DELETE FROM tabelas_preco');
      await conn.query('DELETE FROM usuarios');
      await conn.query('DELETE FROM empresas');
    }

    // 1. Inserir Empresas (Tenants)
    const [emp1Res] = await conn.query<any>(`
      INSERT INTO empresas (uuid, razao_social, nome_fantasia, cnpj, inscricao_estadual, segmento, email_contato, telefone, cidade, uf, ativo)
      VALUES (UUID(), 'Indústrias Metalmecânica Alvorada S/A', 'Alvorada Peças & Equipamentos', '45123987000144', '9012345678', 'Manufatura & Metalmecânica Pesada', 'contato@alvorada.ind.br', '(47) 3451-9900', 'Joinville', 'SC', 1)
    `);
    const emp1Id = emp1Res.insertId;

    const [emp2Res] = await conn.query<any>(`
      INSERT INTO empresas (uuid, razao_social, nome_fantasia, cnpj, inscricao_estadual, segmento, email_contato, telefone, cidade, uf, ativo)
      VALUES (UUID(), 'Vanguard Componentes & Eletro-Pneumática Ltda', 'Vanguard Industrial', '61789432000188', '1129384756', 'Automação & Pneumática', 'vendas@vanguard.ind.br', '(19) 3876-1200', 'Campinas', 'SP', 1)
    `);
    const emp2Id = emp2Res.insertId;

    // 2. Inserir Tabelas de Preço
    const [tabOuroRes] = await conn.query<any>(`
      INSERT INTO tabelas_preco (empresa_id, codigo, nome, descricao, fator_multiplicador, ativo)
      VALUES (?, 'TAB_OURO', 'Tabela Ouro - Distribuidores (-15%)', '15% de desconto direto para distribuidores master', 0.8500, 1)
    `, [emp1Id]);
    const tabOuroId = tabOuroRes.insertId;

    const [tabPrataRes] = await conn.query<any>(`
      INSERT INTO tabelas_preco (empresa_id, codigo, nome, descricao, fator_multiplicador, ativo)
      VALUES (?, 'TAB_PRATA', 'Tabela Prata - Revendas (-10%)', '10% de desconto para faturamentos médios', 0.9000, 1)
    `, [emp1Id]);
    const tabPrataId = tabPrataRes.insertId;

    const [tabBronzeRes] = await conn.query<any>(`
      INSERT INTO tabelas_preco (empresa_id, codigo, nome, descricao, fator_multiplicador, ativo)
      VALUES (?, 'TAB_BRONZE', 'Tabela Bronze - Balcão / Padrão', 'Preço de tabela de lista industrial', 1.0000, 1)
    `, [emp1Id]);
    const tabBronzeId = tabBronzeRes.insertId;

    // Tabelas da Empresa 2
    const [tabVangOuroRes] = await conn.query<any>(`
      INSERT INTO tabelas_preco (empresa_id, codigo, nome, descricao, fator_multiplicador, ativo)
      VALUES (?, 'VANG_INTEGRADOR', 'Tabela Integradores OEM (-12%)', '12% de desconto para integradores mecânicos', 0.8800, 1)
    `, [emp2Id]);
    const tabVangOuroId = tabVangOuroRes.insertId;

    // 3. Usuários Operadores
    const [usrRes] = await conn.query<any>(`
      INSERT INTO usuarios (empresa_id, nome, email, senha_hash, cargo, ativo)
      VALUES 
      (?, 'Carlos Alberto Mendes', 'carlos.mendes@atlasmaquinas.com.br', '$2b$10$hashedpasswordsimulated', 'Gerente de Suprimentos & Compras', 1),
      (?, 'Mariana Siqueira', 'compras@construtorapolaris.com.br', '$2b$10$hashedpasswordsimulated', 'Coordenadora de Compras', 1)
    `, [emp1Id, emp1Id]);
    const user1Id = usrRes.insertId;

    // 4. Grupos Econômicos
    const [grpAtlasRes] = await conn.query<any>(`
      INSERT INTO grupos_economicos (empresa_id, codigo_grupo, nome_grupo)
      VALUES (?, 'GRP_ATLAS', 'Grupo Atlas Engenharia & Máquinas')
    `, [emp1Id]);
    const grpAtlasId = grpAtlasRes.insertId;

    const [grpPolarisRes] = await conn.query<any>(`
      INSERT INTO grupos_economicos (empresa_id, codigo_grupo, nome_grupo)
      VALUES (?, 'GRP_POLARIS', 'Polaris Infraestrutura & Montagens')
    `, [emp1Id]);
    const grpPolarisId = grpPolarisRes.insertId;

    // 5. Clientes
    const [cliAtlasMatrizRes] = await conn.query<any>(`
      INSERT INTO clientes (
        empresa_id, grupo_economico_id, tabela_preco_id, tipo_unidade, 
        cnpj, razao_social, nome_fantasia, inscricao_estadual, 
        endereco_logradouro, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep, 
        limite_credito_total, limite_credito_utilizado, status_credito, ativo
      ) VALUES (
        ?, ?, ?, 'matriz',
        '12345678000190', 'Atlas Engenharia e Máquinas do Brasil Ltda', 'Atlas Brasil - Matriz SP', '114892430118',
        'Av. das Nações Unidas', '14261', 'Morumbi', 'São Paulo', 'SP', '04794000',
        180000.00, 68450.00, 'aprovado', 1
      )
    `, [emp1Id, grpAtlasId, tabOuroId]);
    const cliAtlasMatrizId = cliAtlasMatrizRes.insertId;

    const [cliAtlasFilialRes] = await conn.query<any>(`
      INSERT INTO clientes (
        empresa_id, grupo_economico_id, tabela_preco_id, tipo_unidade, 
        cnpj, razao_social, nome_fantasia, inscricao_estadual, 
        endereco_logradouro, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep, 
        limite_credito_total, limite_credito_utilizado, status_credito, ativo
      ) VALUES (
        ?, ?, ?, 'filial',
        '12345678000271', 'Atlas Engenharia e Máquinas - Filial Macaé', 'Atlas Macaé / Offshore', '86412503',
        'Rodovia Amaral Peixoto', 'Km 178', 'Zona Industrial dos Cavaleiros', 'Macaé', 'RJ', '27970030',
        80000.00, 14200.00, 'aprovado', 1
      )
    `, [emp1Id, grpAtlasId, tabOuroId]);
    const cliAtlasFilialId = cliAtlasFilialRes.insertId;

    const [cliPolarisRes] = await conn.query<any>(`
      INSERT INTO clientes (
        empresa_id, grupo_economico_id, tabela_preco_id, tipo_unidade, 
        cnpj, razao_social, nome_fantasia, inscricao_estadual, 
        endereco_logradouro, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep, 
        limite_credito_total, limite_credito_utilizado, status_credito, ativo
      ) VALUES (
        ?, ?, ?, 'matriz',
        '98765432000115', 'Polaris Construtora e Montagens Industriais S/A', 'Polaris Montagens', '419082736110',
        'Rua Engenheiro Schorstein', '540', 'Distrito Industrial', 'Belo Horizonte', 'MG', '30380380',
        120000.00, 94200.00, 'aprovado', 1
      )
    `, [emp1Id, grpPolarisId, tabPrataId]);
    const cliPolarisId = cliPolarisRes.insertId;

    // 6. Acessos Usuário-Cliente
    await conn.query(`
      INSERT INTO usuarios_clientes_acesso (usuario_id, cliente_id, pode_emitir_pedido, pode_aprovar_orcamento)
      VALUES 
      (?, ?, 1, 1),
      (?, ?, 1, 0)
    `, [user1Id, cliAtlasMatrizId, user1Id, cliAtlasFilialId]);

    // 7. Produtos do Catálogo
    const produtosData = [
      {
        sku: 'MEC-ROL-6205-2RS',
        ean: '7891114001201',
        descricao: 'Rolamento Rígido de Esferas 6205-2RS C3 Blindado',
        categoria: 'Rolamentos & Mancais',
        aplicacao: 'Eixos industriais e redutores pesados',
        ncm: '84821010',
        unidade_medida: 'UN',
        multiplo_venda: 5,
        preco_base: 48.50,
        estoque_disponivel: 1420,
        estoque_minimo: 200,
        status_estoque: 'pronta_entrega',
        regras: [
          { qtd: 20, desc: 4.0 },
          { qtd: 50, desc: 8.5 },
          { qtd: 100, desc: 14.0 },
        ],
      },
      {
        sku: 'VLV-SOL-G12-24V',
        ean: '7891114002458',
        descricao: 'Válvula Solenoide 5/2 Vias G 1/2" 24VDC Industrial',
        categoria: 'Válvulas & Pneumática',
        aplicacao: 'Linhas de envase e automação de prensas',
        ncm: '84812090',
        unidade_medida: 'UN',
        multiplo_venda: 1,
        preco_base: 285.00,
        estoque_disponivel: 185,
        estoque_minimo: 30,
        status_estoque: 'pronta_entrega',
        regras: [
          { qtd: 5, desc: 5.0 },
          { qtd: 15, desc: 10.0 },
          { qtd: 30, desc: 15.0 },
        ],
      },
      {
        sku: 'COR-SIN-HTD-8M',
        ean: '7891114003981',
        descricao: 'Correia Sincronizadora HTD 8M 1040mm Largura 30mm',
        categoria: 'Transmissão Mecânica',
        aplicacao: 'Transmissão sincronizada em esteiras de alta velocidade',
        ncm: '40103500',
        unidade_medida: 'UN',
        multiplo_venda: 2,
        preco_base: 135.20,
        estoque_disponivel: 410,
        estoque_minimo: 50,
        status_estoque: 'pronta_entrega',
        regras: [
          { qtd: 10, desc: 5.0 },
          { qtd: 25, desc: 9.0 },
          { qtd: 50, desc: 13.5 },
        ],
      },
      {
        sku: 'MOT-IND-05CV-4P',
        ean: '7891114004513',
        descricao: 'Motor Trifásico W22 IR3 Premium 5CV 4 Polos B3D',
        categoria: 'Motores & Redutores',
        aplicacao: 'Bombas centrífugas e compressores industriais',
        ncm: '85015210',
        unidade_medida: 'UN',
        multiplo_venda: 1,
        preco_base: 1890.00,
        estoque_disponivel: 42,
        estoque_minimo: 10,
        status_estoque: 'pronta_entrega',
        regras: [
          { qtd: 3, desc: 6.0 },
          { qtd: 6, desc: 11.0 },
        ],
      },
      {
        sku: 'CIL-PNE-ISO-63X200',
        ean: '7891114005671',
        descricao: 'Cilindro Pneumático ISO 15552 Diâmetro 63mm Curso 200mm',
        categoria: 'Válvulas & Pneumática',
        aplicacao: 'Sistemas de fixação e empurradores de carga',
        ncm: '84123110',
        unidade_medida: 'UN',
        multiplo_venda: 1,
        preco_base: 430.00,
        estoque_disponivel: 88,
        estoque_minimo: 15,
        status_estoque: 'pronta_entrega',
        regras: [
          { qtd: 5, desc: 5.0 },
          { qtd: 10, desc: 10.0 },
        ],
      },
      {
        sku: 'RED-COR-NMRV-050',
        ean: '7891114006129',
        descricao: 'Redutor de Velocidade Coroa e Sem-Fim NMRV 050 Redução 1:30',
        categoria: 'Motores & Redutores',
        aplicacao: 'Misturadores e transportadores contínuos',
        ncm: '84834010',
        unidade_medida: 'UN',
        multiplo_venda: 1,
        preco_base: 820.00,
        estoque_disponivel: 28,
        estoque_minimo: 5,
        status_estoque: 'pronta_entrega',
        regras: [
          { qtd: 2, desc: 4.0 },
          { qtd: 5, desc: 8.0 },
        ],
      },
    ];

    const insertedProdutos: any[] = [];
    for (const p of produtosData) {
      const [pRes] = await conn.query<any>(`
        INSERT INTO produtos (
          empresa_id, sku, ean, descricao, categoria, aplicacao, 
          ncm, unidade_medida, multiplo_venda, preco_base, estoque_disponivel, estoque_minimo, status_estoque, ativo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `, [
        emp1Id, p.sku, p.ean, p.descricao, p.categoria, p.aplicacao,
        p.ncm, p.unidade_medida, p.multiplo_venda, p.preco_base, p.estoque_disponivel, p.estoque_minimo, p.status_estoque,
      ]);
      const pId = pRes.insertId;
      insertedProdutos.push({ id: pId, ...p });

      for (const r of p.regras) {
        await conn.query(`
          INSERT INTO regras_desconto_volume (empresa_id, produto_id, qtd_minima, desconto_percentual)
          VALUES (?, ?, ?, ?)
        `, [emp1Id, pId, r.qtd, r.desc]);
      }
    }

    // 8. Inserir Pedidos Históricos com Itens e Auditoria
    // Pedido 1: Faturado
    const [ped1Res] = await conn.query<any>(`
      INSERT INTO pedidos (
        empresa_id, cliente_id, numero_pedido, status, condicao_pagamento, tipo_frete, transportadora_nome,
        valor_produtos, valor_frete, valor_descontos, valor_total, limite_credito_momento, excedeu_limite,
        chave_nfe, codigo_rastreio, observacoes, data_emissao, data_previsao_entrega
      ) VALUES (
        ?, ?, 'PED-2026-0891', 'faturado', 'Boleto 30/60/90 Dias', 'CIF', 'Braspress Transportes Rápidos',
        18540.00, 480.00, 2781.00, 16239.00, 111550.00, 0,
        '35260345123987000144550010000891011234567890', 'BR-SP-992384', 'Entregar nas docas 3 a 5 - Horário comercial',
        NOW() - INTERVAL 4 DAY, CURDATE() + INTERVAL 2 DAY
      )
    `, [emp1Id, cliAtlasMatrizId]);
    const ped1Id = ped1Res.insertId;

    // Itens do Pedido 1
    await conn.query(`
      INSERT INTO pedido_itens (
        pedido_id, produto_id, sku, descricao, unidade, quantidade, 
        preco_tabela, desconto_aplicado_pct, preco_praticado, valor_total
      ) VALUES 
      (?, ?, 'MEC-ROL-6205-2RS', 'Rolamento Rígido de Esferas 6205-2RS C3 Blindado', 'UN', 100, 41.22, 14.00, 35.45, 3545.00),
      (?, ?, 'MOT-IND-05CV-4P', 'Motor Trifásico W22 IR3 Premium 5CV 4 Polos B3D', 'UN', 8, 1606.50, 11.00, 1429.78, 11438.24)
    `, [ped1Id, insertedProdutos[0].id, ped1Id, insertedProdutos[3].id]);

    // Trilha de Auditoria do Pedido 1
    await conn.query(`
      INSERT INTO pedido_historico_status (pedido_id, status_anterior, status_novo, autor_tipo, autor_nome, motivo_justificativa, detalhes, data_hora)
      VALUES 
      (?, NULL, 'aberto', 'cliente', 'Carlos Alberto Mendes', 'Pedido emitido via Catálogo B2B Web', '{"ip": "177.12.84.10"}', NOW() - INTERVAL 4 DAY),
      (?, 'aberto', 'fechado', 'cliente', 'Carlos Alberto Mendes', 'Fechamento do pedido confirmado com condição Boleto 30/60/90', NULL, NOW() - INTERVAL 4 DAY + INTERVAL 2 HOUR),
      (?, 'fechado', 'faturado', 'financeiro', 'Robô SEFAZ / ERP', 'NF-e 891 autorizada pela SEFAZ SP', '{"chave_nfe": "35260345123987000144550010000891011234567890"}', NOW() - INTERVAL 2 DAY)
    `, [ped1Id, ped1Id, ped1Id]);

    // Pedido 2: Fechado (Aguardando Faturamento)
    const [ped2Res] = await conn.query<any>(`
      INSERT INTO pedidos (
        empresa_id, cliente_id, numero_pedido, status, condicao_pagamento, tipo_frete, transportadora_nome,
        valor_produtos, valor_frete, valor_descontos, valor_total, limite_credito_momento, excedeu_limite,
        chave_nfe, codigo_rastreio, observacoes, data_emissao, data_previsao_entrega
      ) VALUES (
        ?, ?, 'PED-2026-0902', 'fechado', 'Boleto 28 DDL', 'CIF', 'Jadlog Express',
        5700.00, 190.00, 855.00, 5035.00, 111550.00, 0,
        NULL, NULL, 'Linha de montagem parada - prioridade',
        NOW() - INTERVAL 1 DAY, CURDATE() + INTERVAL 4 DAY
      )
    `, [emp1Id, cliAtlasMatrizId]);
    const ped2Id = ped2Res.insertId;

    await conn.query(`
      INSERT INTO pedido_itens (
        pedido_id, produto_id, sku, descricao, unidade, quantidade, 
        preco_tabela, desconto_aplicado_pct, preco_praticado, valor_total
      ) VALUES 
      (?, ?, 'VLV-SOL-G12-24V', 'Válvula Solenoide 5/2 Vias G 1/2" 24VDC Industrial', 'UN', 20, 242.25, 15.00, 205.91, 4118.20)
    `, [ped2Id, insertedProdutos[1].id]);

    await conn.query(`
      INSERT INTO pedido_historico_status (pedido_id, status_anterior, status_novo, autor_tipo, autor_nome, motivo_justificativa, detalhes, data_hora)
      VALUES 
      (?, NULL, 'aberto', 'cliente', 'Carlos Alberto Mendes', 'Pedido iniciado no catálogo', NULL, NOW() - INTERVAL 1 DAY),
      (?, 'aberto', 'fechado', 'cliente', 'Carlos Alberto Mendes', 'Crédito aprovado automaticamente', '{"limite_disponivel": 111550}', NOW() - INTERVAL 1 DAY + INTERVAL 30 MINUTE)
    `, [ped2Id, ped2Id]);

    // 9. Títulos Financeiros
    await conn.query(`
      INSERT INTO titulos_financeiros (
        empresa_id, cliente_id, pedido_id, numero_documento, parcela, valor, 
        data_emissao, data_vencimento, status, linha_digitavel
      ) VALUES 
      (?, ?, ?, 'FAT-891-1', '1/3', 5413.00, CURDATE() - INTERVAL 4 DAY, CURDATE() + INTERVAL 26 DAY, 'aberto', '34191.79001 01043.510047 91020.150008 3 99250000541300'),
      (?, ?, ?, 'FAT-891-2', '2/3', 5413.00, CURDATE() - INTERVAL 4 DAY, CURDATE() + INTERVAL 56 DAY, 'aberto', '34191.79001 01043.510047 91020.150008 4 99550000541300'),
      (?, ?, ?, 'FAT-891-3', '3/3', 5413.00, CURDATE() - INTERVAL 4 DAY, CURDATE() + INTERVAL 86 DAY, 'aberto', '34191.79001 01043.510047 91020.150008 5 99850000541300'),
      (?, ?, NULL, 'DUP-7421', '1/1', 4280.00, CURDATE() - INTERVAL 45 DAY, CURDATE() - INTERVAL 15 DAY, 'vencido', '23793.38128 60000.123456 78000.654321 1 97000000428000')
    `, [
      emp1Id, cliAtlasMatrizId, ped1Id,
      emp1Id, cliAtlasMatrizId, ped1Id,
      emp1Id, cliAtlasMatrizId, ped1Id,
      emp1Id, cliAtlasMatrizId,
    ]);

    await conn.commit();

    return {
      seeded: true,
      message: 'Banco de dados b2bweb populado com sucesso!',
      empresaId: emp1Id,
    };
  } catch (err: any) {
    await conn.rollback();
    throw new Error('Falha ao popular banco MySQL: ' + err.message);
  } finally {
    conn.release();
  }
}
