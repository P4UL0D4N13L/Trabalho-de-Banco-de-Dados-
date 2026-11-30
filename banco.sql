-- SIGPesq | MySQL 8.0.16 ou superior.
-- Instalação inicial em um banco novo. Executar o script completo no Workbench.
-- Não exclui tabelas nem registros existentes; não altera estruturas de bancos já instalados.
CREATE DATABASE IF NOT EXISTS projetos_universitarios
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE projetos_universitarios;

CREATE TABLE IF NOT EXISTS participante (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(150) NOT NULL,
    cpf CHAR(11) NOT NULL UNIQUE,
    email VARCHAR(254) NOT NULL UNIQUE,
    matricula VARCHAR(50) NOT NULL UNIQUE,
    tipo ENUM('docente', 'discente', 'tecnico') NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS docente (
    participante_id INT UNSIGNED PRIMARY KEY,
    FOREIGN KEY (participante_id) REFERENCES participante(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS discente (
    participante_id INT UNSIGNED PRIMARY KEY,
    FOREIGN KEY (participante_id) REFERENCES participante(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS tecnico (
    participante_id INT UNSIGNED PRIMARY KEY,
    FOREIGN KEY (participante_id) REFERENCES participante(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS projeto (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    titulo VARCHAR(255) NOT NULL,
    descricao TEXT NOT NULL,
    inicio DATE NOT NULL,
    termino DATE NULL,
    area VARCHAR(150) NOT NULL,
    status ENUM('ATIVO', 'CONCLUIDO', 'CANCELADO') NOT NULL DEFAULT 'ATIVO',
    coordenador_id INT UNSIGNED NOT NULL,
    FOREIGN KEY (coordenador_id) REFERENCES participante(id),
    CONSTRAINT fk_projeto_docente FOREIGN KEY (coordenador_id) REFERENCES docente(participante_id) ON DELETE RESTRICT,
    CHECK (termino IS NULL OR termino >= inicio)
) ENGINE=InnoDB;

-- Relacionamento N:N entre projeto e participante (equipe).
CREATE TABLE IF NOT EXISTS projeto_participante (
    projeto_id INT UNSIGNED NOT NULL,
    participante_id INT UNSIGNED NOT NULL,
    funcao VARCHAR(100) NOT NULL DEFAULT 'Integrante',
    data_entrada DATE NOT NULL,
    data_saida DATE NULL,
    vinculo_aberto TINYINT GENERATED ALWAYS AS (CASE WHEN data_saida IS NULL THEN 1 ELSE NULL END) STORED,
    PRIMARY KEY (projeto_id, participante_id, data_entrada),
    INDEX idx_equipe_projeto (projeto_id),
    UNIQUE KEY uq_equipe_aberta (projeto_id, participante_id, vinculo_aberto),
    CONSTRAINT fk_equipe_projeto_restrict FOREIGN KEY (projeto_id) REFERENCES projeto(id) ON DELETE RESTRICT,
    FOREIGN KEY (participante_id) REFERENCES participante(id),
    CONSTRAINT ck_equipe_datas CHECK (data_saida IS NULL OR data_saida >= data_entrada)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS producao (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    titulo VARCHAR(255) NOT NULL,
    tipo_material VARCHAR(100) NOT NULL,
    ano_publicacao SMALLINT UNSIGNED NOT NULL,
    meio_divulgacao VARCHAR(200) NOT NULL,
    projeto_id INT UNSIGNED NOT NULL,
    FOREIGN KEY (projeto_id) REFERENCES projeto(id),
    CHECK (ano_publicacao BETWEEN 1 AND 9999)
) ENGINE=InnoDB;

-- Relacionamento N:N entre produção e seus autores.
CREATE TABLE IF NOT EXISTS producao_autor (
    producao_id INT UNSIGNED NOT NULL,
    participante_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (producao_id, participante_id),
    FOREIGN KEY (producao_id) REFERENCES producao(id) ON DELETE CASCADE,
    FOREIGN KEY (participante_id) REFERENCES participante(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS financiamento (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    origem VARCHAR(200) NOT NULL,
    tipo_fomento VARCHAR(150) NOT NULL,
    valor_total DECIMAL(14,2) NOT NULL,
    inicio_vigencia DATE NOT NULL,
    fim_vigencia DATE NOT NULL,
    CHECK (valor_total > 0),
    CHECK (fim_vigencia >= inicio_vigencia)
) ENGINE=InnoDB;

-- Relacionamento N:N entre financiamento e projetos beneficiados.
CREATE TABLE IF NOT EXISTS financiamento_projeto (
    financiamento_id INT UNSIGNED NOT NULL,
    projeto_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (financiamento_id, projeto_id),
    FOREIGN KEY (financiamento_id) REFERENCES financiamento(id) ON DELETE CASCADE,
    FOREIGN KEY (projeto_id) REFERENCES projeto(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS solicitacao (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    projeto_id INT UNSIGNED NOT NULL,
    orgao_solicitado VARCHAR(200) NOT NULL,
    valor_solicitado DECIMAL(14,2) NOT NULL,
    data_pedido DATE NOT NULL,
    status ENUM('PENDENTE', 'APROVADA', 'REJEITADA') NOT NULL DEFAULT 'PENDENTE',
    FOREIGN KEY (projeto_id) REFERENCES projeto(id),
    CHECK (valor_solicitado > 0)
) ENGINE=InnoDB;

-- Validação de CPF e sincronização das especializações dos participantes.
DROP TRIGGER IF EXISTS sigpesq_participante_bi;
DROP TRIGGER IF EXISTS sigpesq_participante_bu;
DROP TRIGGER IF EXISTS sigpesq_participante_ai;
DROP TRIGGER IF EXISTS sigpesq_participante_au;
DROP FUNCTION IF EXISTS sigpesq_cpf_valido;
DELIMITER $$
CREATE FUNCTION sigpesq_cpf_valido(c VARCHAR(20)) RETURNS TINYINT
DETERMINISTIC NO SQL
BEGIN
    RETURN IF(c IS NOT NULL AND CHAR_LENGTH(c)=11 AND c NOT REGEXP '[^0-9]', 1, 0);
END$$
CREATE TRIGGER sigpesq_participante_bi BEFORE INSERT ON participante FOR EACH ROW
BEGIN
    IF sigpesq_cpf_valido(NEW.cpf)=0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='CPF deve ter 11 numeros.'; END IF;
    IF TRIM(NEW.nome)='' OR TRIM(NEW.matricula)='' OR TRIM(NEW.email)='' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Dados obrigatorios do participante.'; END IF;
END$$
CREATE TRIGGER sigpesq_participante_bu BEFORE UPDATE ON participante FOR EACH ROW
BEGIN
    IF NEW.cpf<>OLD.cpf AND sigpesq_cpf_valido(NEW.cpf)=0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='CPF deve ter 11 numeros.'; END IF;
    IF TRIM(NEW.nome)='' OR TRIM(NEW.matricula)='' OR TRIM(NEW.email)='' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Dados obrigatorios do participante.'; END IF;
    IF OLD.tipo='docente' AND NEW.tipo<>'docente' AND EXISTS (SELECT 1 FROM projeto WHERE coordenador_id=OLD.id) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Docente coordena projeto; altere a coordenacao primeiro.'; END IF;
END$$
CREATE TRIGGER sigpesq_participante_ai AFTER INSERT ON participante FOR EACH ROW
BEGIN
    CASE NEW.tipo
      WHEN 'docente' THEN INSERT INTO docente VALUES (NEW.id);
      WHEN 'discente' THEN INSERT INTO discente VALUES (NEW.id);
      WHEN 'tecnico' THEN INSERT INTO tecnico VALUES (NEW.id);
    END CASE;
END$$
CREATE TRIGGER sigpesq_participante_au AFTER UPDATE ON participante FOR EACH ROW
BEGIN
    IF OLD.tipo<>NEW.tipo THEN
        DELETE FROM docente WHERE participante_id=OLD.id;
        DELETE FROM discente WHERE participante_id=OLD.id;
        DELETE FROM tecnico WHERE participante_id=OLD.id;
        CASE NEW.tipo
          WHEN 'docente' THEN INSERT INTO docente VALUES (NEW.id);
          WHEN 'discente' THEN INSERT INTO discente VALUES (NEW.id);
          WHEN 'tecnico' THEN INSERT INTO tecnico VALUES (NEW.id);
        END CASE;
    END IF;
END$$
DELIMITER ;

SELECT 'SIGPesq - banco de dados criado' AS resultado;
