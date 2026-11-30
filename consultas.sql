-- Consultas numeradas conforme a seção 5 do relatório SIGPesq.
USE projetos_universitarios;
-- 01: Projetos coordenados por cada docente (inclusive docentes sem projetos).
SELECT a.id AS docente_id, a.nome AS docente, p.id AS projeto_id, p.titulo, p.area, p.status, p.inicio, p.termino
FROM docente d JOIN participante a ON a.id=d.participante_id
LEFT JOIN projeto p ON p.coordenador_id=a.id ORDER BY a.nome,p.titulo;
-- 02: Equipe, funções e situação de participação (inclui vínculos encerrados).
SELECT p.id AS projeto_id,p.titulo AS projeto,a.nome AS participante,a.tipo,pp.funcao,pp.data_entrada,pp.data_saida,
CASE WHEN pp.data_saida IS NULL THEN 'ABERTO' ELSE 'ENCERRADO' END AS situacao
FROM projeto_participante pp JOIN projeto p ON p.id=pp.projeto_id JOIN participante a ON a.id=pp.participante_id
ORDER BY p.titulo,a.nome,pp.data_entrada;
-- 03: Produções por projeto e autor (uma linha por autor).
SELECT p.titulo AS projeto,pr.id AS producao_id,pr.titulo AS producao,pr.tipo_material,pr.ano_publicacao,pr.meio_divulgacao,a.nome AS autor
FROM producao pr JOIN projeto p ON p.id=pr.projeto_id JOIN producao_autor pa ON pa.producao_id=pr.id JOIN participante a ON a.id=pa.participante_id
ORDER BY p.titulo,pr.titulo,a.nome;
-- 04: Financiamentos por agência e projeto, inclusive ainda não vinculados.
SELECT f.id AS financiamento_id,f.origem,f.tipo_fomento,f.valor_total,f.inicio_vigencia,f.fim_vigencia,p.titulo AS projeto
FROM financiamento f LEFT JOIN financiamento_projeto fp ON fp.financiamento_id=f.id LEFT JOIN projeto p ON p.id=fp.projeto_id
ORDER BY f.origem,f.id,p.titulo;
-- O valor total é do financiamento; não somar as linhas acima (pode repetir por projeto).
-- 05: Histórico de pedidos registrados e situação atual.
SELECT p.titulo AS projeto,s.id AS solicitacao_id,s.orgao_solicitado,s.valor_solicitado,s.data_pedido,s.status
FROM solicitacao s JOIN projeto p ON p.id=s.projeto_id ORDER BY p.titulo,s.data_pedido,s.id;
-- 06a: Projetos ativos por participante, incluindo coordenação e equipe aberta.
SELECT a.id AS participante_id,a.nome,p.id AS projeto_id,p.titulo,p.inicio,p.termino,
CONCAT_WS(' / ',IF(p.coordenador_id=a.id,'Coordenador',NULL),pp.funcao) AS papel
FROM participante a JOIN projeto p ON p.status='ATIVO'
LEFT JOIN projeto_participante pp ON pp.projeto_id=p.id AND pp.participante_id=a.id AND pp.data_saida IS NULL
WHERE p.coordenador_id=a.id OR pp.participante_id IS NOT NULL ORDER BY a.nome,p.titulo;
-- 06b: Totalizadores de cadastros, sem multiplicar vínculos.
SELECT (SELECT COUNT(*) FROM participante) AS participantes,(SELECT COUNT(*) FROM projeto) AS projetos,
(SELECT COUNT(*) FROM projeto WHERE status='ATIVO') AS projetos_ativos,(SELECT COUNT(*) FROM producao) AS producoes,
(SELECT COUNT(*) FROM financiamento) AS financiamentos,(SELECT COUNT(*) FROM solicitacao) AS solicitacoes,
(SELECT COALESCE(SUM(valor_total),0) FROM financiamento) AS total_recursos;
-- 06c: Auditoria de integridade. Esperado: zero linhas.
SELECT 'CPF inválido' AS problema,id FROM participante WHERE sigpesq_cpf_valido(cpf)=0
UNION ALL SELECT 'Produção sem autor',pr.id FROM producao pr WHERE NOT EXISTS (SELECT 1 FROM producao_autor pa WHERE pa.producao_id=pr.id)
UNION ALL SELECT 'Especialização inconsistente',a.id FROM participante a
LEFT JOIN docente d ON d.participante_id=a.id LEFT JOIN discente di ON di.participante_id=a.id LEFT JOIN tecnico t ON t.participante_id=a.id
WHERE (d.participante_id IS NOT NULL)+(di.participante_id IS NOT NULL)+(t.participante_id IS NOT NULL)<>1
OR (a.tipo='docente' AND d.participante_id IS NULL) OR (a.tipo='discente' AND di.participante_id IS NULL) OR (a.tipo='tecnico' AND t.participante_id IS NULL);
