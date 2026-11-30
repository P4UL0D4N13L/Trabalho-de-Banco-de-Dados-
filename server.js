const express = require('express');
const path = require('path');
const pool = require('./db');
const v = require('./validacao');
const app = express();

app.use(express.json({ limit: '256kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Encaminha erros de rotas assíncronas para o tratamento de erros.
const rota = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

// Transações: o cadastro e seus relacionamentos são salvos juntos.
async function transacao(fn) {
    const conexao = await pool.getConnection();
    try {
        await conexao.beginTransaction();
        const resultado = await fn(conexao);
        await conexao.commit();
        return resultado;
    } catch (e) {
        await conexao.rollback();
        throw e;
    } finally {
        conexao.release();
    }
}

app.get('/api/saude', rota(async (req, res) => {
    await pool.query('SELECT 1');
    res.json({ mensagem: 'Conexão com MySQL funcionando.' });
}));

// Listas reais para preencher os campos de seleção dos formulários.
app.get('/api/participantes', rota(async (req, res) => {
    const [dados] = await pool.execute('SELECT id, nome, tipo FROM participante ORDER BY nome');
    res.json(dados);
}));
app.get('/api/projetos', rota(async (req, res) => {
    const [dados] = await pool.execute('SELECT id, titulo FROM projeto ORDER BY titulo');
    res.json(dados);
}));

// 1. Cadastro de participante.
app.post('/api/participantes', rota(async (req, res) => {
    const d = req.body;
    if (!d || typeof d !== 'object' || Array.isArray(d)) v.erro('Envie os dados em formato JSON.');
    const [r] = await pool.execute(
        'INSERT INTO participante (nome, cpf, email, matricula, tipo) VALUES (?, ?, ?, ?, ?)',
        [v.nome(d.nome), v.cpf(d.cpf), v.email(d.email),
         v.texto(d.matricula, 'Matrícula', 50), v.escolha(d.tipo, ['docente', 'discente', 'tecnico'], 'Tipo')]
    );
    res.status(201).json({ id: r.insertId, mensagem: 'Participante cadastrado com sucesso!' });
}));

// 2. Cadastro de projeto e equipe.
app.post('/api/projetos', rota(async (req, res) => {
    const d = req.body;
    if (!d || typeof d !== 'object' || Array.isArray(d)) v.erro('Envie os dados em formato JSON.');
    const inicio = v.data(d.inicio, 'Início');
    const termino = v.data(d.termino, 'Término', true);
    v.ordemDatas(inicio, termino);
    const coordenador = v.inteiro(d.coordenador, 'Coordenador');
    const equipe = v.listaIds(d.equipe ?? [], 'Equipe');
    const valores = [v.texto(d.titulo, 'Título', 255), v.texto(d.descricao, 'Descrição', 16000),
        inicio, termino, v.texto(d.area, 'Área', 150),
        'ATIVO', coordenador];
    const id = await transacao(async c => {
        const [docentes] = await c.execute('SELECT id FROM participante WHERE id = ? AND tipo = ?', [coordenador, 'docente']);
        if (!docentes.length) v.erro('O coordenador precisa ser um docente cadastrado.');
        const [r] = await c.execute('INSERT INTO projeto (titulo, descricao, inicio, termino, area, status, coordenador_id) VALUES (?, ?, ?, ?, ?, ?, ?)', valores);
        for (const participante of equipe) {
            await c.execute('INSERT INTO projeto_participante (projeto_id, participante_id, data_entrada) VALUES (?, ?, ?)', [r.insertId, participante, inicio]);
        }
        return r.insertId;
    });
    res.status(201).json({ id, mensagem: 'Projeto cadastrado com sucesso!' });
}));

// 3. Cadastro de produção acadêmica e seus autores.
app.post('/api/producoes', rota(async (req, res) => {
    const d = req.body;
    if (!d || typeof d !== 'object' || Array.isArray(d)) v.erro('Envie os dados em formato JSON.');
    const autores = v.listaIds(d.autores, 'Autores', true);
    const valores = [v.texto(d.titulo, 'Título', 255), v.texto(d.tipoMaterial, 'Tipo de material', 100),
        v.inteiro(d.anoPublicacao, 'Ano de publicação', 9999), v.texto(d.meioDivulgacao, 'Meio de divulgação', 200),
        v.inteiro(d.projeto, 'Projeto')];
    const id = await transacao(async c => {
        const [r] = await c.execute('INSERT INTO producao (titulo, tipo_material, ano_publicacao, meio_divulgacao, projeto_id) VALUES (?, ?, ?, ?, ?)', valores);
        for (const autor of autores) {
            await c.execute('INSERT INTO producao_autor (producao_id, participante_id) VALUES (?, ?)', [r.insertId, autor]);
        }
        return r.insertId;
    });
    res.status(201).json({ id, mensagem: 'Produção cadastrada com sucesso!' });
}));

// 4. Cadastro de financiamento e projetos beneficiados.
app.post('/api/financiamentos', rota(async (req, res) => {
    const d = req.body;
    if (!d || typeof d !== 'object' || Array.isArray(d)) v.erro('Envie os dados em formato JSON.');
    const inicio = v.data(d.inicioVigencia, 'Início da vigência');
    const fim = v.data(d.fimVigencia, 'Fim da vigência');
    v.ordemDatas(inicio, fim);
    const projetos = v.listaIds(d.projetos ?? [], 'Projetos');
    const valores = [v.texto(d.origem, 'Origem', 200), v.texto(d.tipoFomento, 'Tipo de fomento', 150),
        v.dinheiro(d.valorTotal, 'Valor total'), inicio, fim];
    const id = await transacao(async c => {
        const [r] = await c.execute('INSERT INTO financiamento (origem, tipo_fomento, valor_total, inicio_vigencia, fim_vigencia) VALUES (?, ?, ?, ?, ?)', valores);
        for (const projeto of projetos) {
            await c.execute('INSERT INTO financiamento_projeto (financiamento_id, projeto_id) VALUES (?, ?)', [r.insertId, projeto]);
        }
        return r.insertId;
    });
    res.status(201).json({ id, mensagem: 'Financiamento cadastrado com sucesso!' });
}));

// 5. Cadastro de solicitação de financiamento.
app.post('/api/solicitacoes', rota(async (req, res) => {
    const d = req.body;
    if (!d || typeof d !== 'object' || Array.isArray(d)) v.erro('Envie os dados em formato JSON.');
    const [r] = await pool.execute('INSERT INTO solicitacao (projeto_id, orgao_solicitado, valor_solicitado, data_pedido, status) VALUES (?, ?, ?, ?, ?)',
        [v.inteiro(d.projeto, 'Projeto'), v.texto(d.orgaoSolicitado, 'Órgão', 200),
         v.dinheiro(d.valorSolicitado, 'Valor solicitado'), v.data(d.dataPedido, 'Data do pedido'),
         'PENDENTE']);
    res.status(201).json({ id: r.insertId, mensagem: 'Solicitação cadastrada com sucesso!' });
}));

// Consultas completas: as rotas de seleção originais continuam funcionando.
const cadastros = {
    participantes: {
        tabela: 'participante',
        consulta: 'SELECT id, nome, cpf, email, matricula, tipo FROM participante ORDER BY nome, id'
    },
    projetos: {
        tabela: 'projeto',
        consulta: `SELECT p.id, p.titulo, p.descricao, DATE_FORMAT(p.inicio, '%Y-%m-%d') AS inicio,
            DATE_FORMAT(p.termino, '%Y-%m-%d') AS termino, p.area, p.status, p.coordenador_id, c.nome AS coordenador
            FROM projeto p JOIN participante c ON c.id = p.coordenador_id ORDER BY p.titulo, p.id`,
        vinculos: 'SELECT pp.projeto_id AS id, a.nome AS nome FROM projeto_participante pp JOIN participante a ON a.id = pp.participante_id WHERE pp.data_saida IS NULL ORDER BY a.nome, a.id',
        campo: 'equipe'
    },
    producoes: {
        tabela: 'producao',
        consulta: `SELECT pr.id, pr.titulo, pr.tipo_material, pr.ano_publicacao, pr.meio_divulgacao, p.titulo AS projeto
            FROM producao pr JOIN projeto p ON p.id = pr.projeto_id ORDER BY pr.titulo, pr.id`,
        vinculos: 'SELECT pa.producao_id AS id, a.nome AS nome FROM producao_autor pa JOIN participante a ON a.id = pa.participante_id ORDER BY a.nome, a.id',
        campo: 'autores'
    },
    financiamentos: {
        tabela: 'financiamento',
        consulta: `SELECT id, origem, tipo_fomento, valor_total, DATE_FORMAT(inicio_vigencia, '%Y-%m-%d') AS inicio_vigencia,
            DATE_FORMAT(fim_vigencia, '%Y-%m-%d') AS fim_vigencia FROM financiamento ORDER BY id`,
        vinculos: 'SELECT fp.financiamento_id AS id, p.titulo AS nome FROM financiamento_projeto fp JOIN projeto p ON p.id = fp.projeto_id ORDER BY p.titulo, p.id',
        campo: 'projetos'
    },
    solicitacoes: {
        tabela: 'solicitacao',
        consulta: `SELECT s.id, p.titulo AS projeto, s.orgao_solicitado, s.valor_solicitado,
            DATE_FORMAT(s.data_pedido, '%Y-%m-%d') AS data_pedido, s.status
            FROM solicitacao s JOIN projeto p ON p.id = s.projeto_id ORDER BY s.id`
    }
};

// Os nomes de tabela e as consultas são fixos, nunca recebidos do usuário.
for (const [categoria, config] of Object.entries(cadastros)) {
    app.get(`/api/consulta/${categoria}`, rota(async (req, res) => {
        const dados = await transacao(async c => {
            const [registros] = await c.execute(config.consulta);
            if (config.vinculos) {
                const [vinculos] = await c.execute(config.vinculos);
                const mapa = new Map();
                for (const item of vinculos) {
                    if (!mapa.has(item.id)) mapa.set(item.id, []);
                    mapa.get(item.id).push(item.nome);
                }
                for (const item of registros) item[config.campo] = mapa.get(item.id) || [];
            }
            return registros;
        });
        res.json(dados);
    }));
    app.delete(`/api/${categoria}/:id`, rota(async (req, res) => {
        const id = v.inteiro(req.params.id, 'Código');
        // As FKs impedem excluir registros ainda referenciados.
        // ON DELETE CASCADE remove somente os vínculos próprios previstos no banco.sql.
        let r;
        try {
            [r] = await pool.execute(`DELETE FROM ${config.tabela} WHERE id = ?`, [id]);
        } catch (e) {
            if (categoria === 'projetos' && ['ER_ROW_IS_REFERENCED_2','ER_ROW_IS_REFERENCED'].includes(e.code)) {
                return res.status(409).json({ mensagem: 'Projeto possui vínculos de equipe, produção, financiamento ou solicitação. Altere o status para CONCLUIDO ou CANCELADO para preservar os registros.' });
            }
            throw e;
        }
        if (!r.affectedRows) return res.status(404).json({ mensagem: 'Registro não encontrado. Atualize a consulta.' });
        res.json({ mensagem: 'Registro excluído com sucesso!' });
    }));
}

// Leitura individual, edição e manutenção de vínculos.
function corpo(req) {
    const d = req.body;
    if (!d || typeof d !== 'object' || Array.isArray(d)) v.erro('Envie os dados em formato JSON.');
    return d;
}
function naoEncontrado() {
    const e = new Error('Registro não encontrado. Atualize a consulta.');
    e.status = 404; throw e;
}
async function existe(c, tabela, id, bloquear = false) {
    // tabela é sempre uma constante interna, nunca entrada do usuário.
    const [r] = await c.execute(`SELECT id FROM ${tabela} WHERE id = ?${bloquear ? ' FOR UPDATE' : ''}`, [id]);
    if (!r.length) naoEncontrado();
}
app.get('/api/participantes/:id', rota(async (req, res) => {
    const [r] = await pool.execute('SELECT id,nome,cpf,email,matricula,tipo FROM participante WHERE id=?', [v.inteiro(req.params.id,'Código')]);
    if (!r.length) naoEncontrado();
    res.json(r[0]);
}));
app.put('/api/participantes/:id', rota(async (req, res) => {
    const id = v.inteiro(req.params.id, 'Código'), d = corpo(req);
    const tipo = v.escolha(d.tipo, ['docente','discente','tecnico'], 'Tipo');
    const valores = [v.nome(d.nome), v.cpf(d.cpf), v.email(d.email), v.texto(d.matricula,'Matrícula',50), tipo, id];
    await transacao(async c => {
        await existe(c,'participante',id,true);
        if (tipo !== 'docente') {
            const [r] = await c.execute('SELECT id FROM projeto WHERE coordenador_id=? LIMIT 1', [id]);
            if (r.length) v.erro('Este docente coordena projeto(s). Altere a coordenação antes de mudar seu tipo.');
        }
        await c.execute('UPDATE participante SET nome=?,cpf=?,email=?,matricula=?,tipo=? WHERE id=?', valores);
    });
    res.json({ id, mensagem: 'Participante atualizado com sucesso!' });
}));
app.get('/api/projetos/:id', rota(async (req, res) => {
    const [r] = await pool.execute(`SELECT id,titulo,descricao,DATE_FORMAT(inicio,'%Y-%m-%d') AS inicio,DATE_FORMAT(termino,'%Y-%m-%d') AS termino,area,status,coordenador_id AS coordenador FROM projeto WHERE id=?`, [v.inteiro(req.params.id,'Código')]);
    if (!r.length) naoEncontrado();
    res.json(r[0]);
}));
app.put('/api/projetos/:id', rota(async (req, res) => {
    const id = v.inteiro(req.params.id,'Código'), d = corpo(req);
    const inicio = v.data(d.inicio,'Início'), termino = v.data(d.termino,'Término',true);
    v.ordemDatas(inicio,termino);
    const coordenador = v.inteiro(d.coordenador,'Coordenador');
    const valores = [v.texto(d.titulo,'Título',255),v.texto(d.descricao,'Descrição',16000),inicio,termino,v.texto(d.area,'Área',150),v.escolha(d.status,['ATIVO','CONCLUIDO','CANCELADO'],'Status'),coordenador,id];
    await transacao(async c => {
        await existe(c,'projeto',id,true);
        const [docentes] = await c.execute('SELECT id FROM participante WHERE id = ? AND tipo = ?', [coordenador,'docente']);
        if (!docentes.length) v.erro('O coordenador precisa ser um docente cadastrado.');
        await c.execute('UPDATE projeto SET titulo=?,descricao=?,inicio=?,termino=?,area=?,status=?,coordenador_id=? WHERE id=?', valores);
    });
    res.json({ id, mensagem: 'Projeto atualizado com sucesso!' });
}));
app.get('/api/participantes/:id/projetos-ativos', rota(async (req,res) => {
    const id = v.inteiro(req.params.id,'Código');
    await existe(pool,'participante',id);
    const [r] = await pool.execute(`SELECT p.id,p.titulo,p.area,DATE_FORMAT(p.inicio,'%Y-%m-%d') AS inicio,DATE_FORMAT(p.termino,'%Y-%m-%d') AS termino,
        p.status, CONCAT_WS(' / ', IF(p.coordenador_id=?, 'Coordenador', NULL), pp.funcao) AS papel
        FROM projeto p LEFT JOIN projeto_participante pp ON pp.projeto_id=p.id AND pp.participante_id=? AND pp.data_saida IS NULL
        WHERE p.status='ATIVO' AND (p.coordenador_id=? OR pp.participante_id IS NOT NULL) ORDER BY p.titulo,p.id`,[id,id,id]);
    res.json(r);
}));
app.get('/api/projetos/:id/equipe', rota(async (req,res) => {
    const id = v.inteiro(req.params.id,'Código');
    await existe(pool,'projeto',id);
    const [r] = await pool.execute(`SELECT pp.participante_id,a.nome,a.tipo,pp.funcao,DATE_FORMAT(pp.data_entrada,'%Y-%m-%d') AS data_entrada,DATE_FORMAT(pp.data_saida,'%Y-%m-%d') AS data_saida FROM projeto_participante pp JOIN participante a ON a.id=pp.participante_id WHERE pp.projeto_id=? ORDER BY a.nome,pp.data_entrada`,[id]);
    res.json(r);
}));
function dadosVinculo(d) {
    const entrada = v.data(d.dataEntrada,'Data de entrada'), saida = v.data(d.dataSaida,'Data de saída',true);
    v.ordemDatas(entrada,saida);
    return { participante: v.inteiro(d.participante,'Participante'), entrada, saida, funcao:v.texto(d.funcao,'Função',100) };
}
async function verificarPeriodo(c,id,a,excluirEntrada=null) {
    // Serializado pelo bloqueio do projeto: impede períodos sobrepostos pela API.
    const [r] = await c.execute(`SELECT data_entrada FROM projeto_participante WHERE projeto_id=? AND participante_id=? AND (? IS NULL OR data_entrada<>?) AND (data_saida IS NULL OR data_saida>=?) AND (? IS NULL OR data_entrada<=?)`,[id,a.participante,excluirEntrada,excluirEntrada,a.entrada,a.saida,a.saida]);
    if (r.length) v.erro('Já existe um vínculo deste participante em período sobreposto. Encerre ou corrija o vínculo anterior.');
}
app.post('/api/projetos/:id/equipe', rota(async (req,res) => {
    const id = v.inteiro(req.params.id,'Código'), a = dadosVinculo(corpo(req));
    await transacao(async c => {
        await existe(c,'projeto',id,true); await existe(c,'participante',a.participante);
        await verificarPeriodo(c,id,a);
        await c.execute('INSERT INTO projeto_participante (projeto_id,participante_id,funcao,data_entrada,data_saida) VALUES (?,?,?,?,?)',[id,a.participante,a.funcao,a.entrada,a.saida]);
    });
    res.status(201).json({ mensagem:'Integrante vinculado com sucesso!' });
}));
app.put('/api/projetos/:id/equipe/:participante/:entrada', rota(async (req,res) => {
    const id = v.inteiro(req.params.id,'Código'), participante = v.inteiro(req.params.participante,'Participante'), entrada = v.data(req.params.entrada,'Entrada original');
    const d = corpo(req), a = dadosVinculo({...d,participante});
    await transacao(async c => {
        await existe(c,'projeto',id,true);
        const [r] = await c.execute('SELECT participante_id FROM projeto_participante WHERE projeto_id=? AND participante_id=? AND data_entrada=?',[id,participante,entrada]);
        if (!r.length) naoEncontrado();
        await verificarPeriodo(c,id,a,entrada);
        await c.execute('UPDATE projeto_participante SET funcao=?,data_entrada=?,data_saida=? WHERE projeto_id=? AND participante_id=? AND data_entrada=?',[a.funcao,a.entrada,a.saida,id,participante,entrada]);
    });
    res.json({ mensagem:'Vínculo atualizado com sucesso!' });
}));
app.delete('/api/projetos/:id/equipe/:participante/:entrada', rota(async (req,res) => {
    const id = v.inteiro(req.params.id,'Código'), participante = v.inteiro(req.params.participante,'Participante'), entrada = v.data(req.params.entrada,'Entrada');
    await transacao(async c => {
        await existe(c,'projeto',id,true);
        const [r] = await c.execute('DELETE FROM projeto_participante WHERE projeto_id=? AND participante_id=? AND data_entrada=?',[id,participante,entrada]);
        if (!r.affectedRows) naoEncontrado();
    });
    res.json({ mensagem:'Vínculo removido. O participante foi preservado.' });
}));
app.get('/api/financiamentos/:id/projetos', rota(async (req,res) => {
    const id = v.inteiro(req.params.id,'Código'); await existe(pool,'financiamento',id);
    const [r] = await pool.execute('SELECT p.id,p.titulo FROM financiamento_projeto fp JOIN projeto p ON p.id=fp.projeto_id WHERE fp.financiamento_id=? ORDER BY p.titulo',[id]); res.json(r);
}));
app.put('/api/financiamentos/:id/projetos', rota(async (req,res) => {
    const id = v.inteiro(req.params.id,'Código'), projetos = v.listaIds(corpo(req).projetos,'Projetos');
    await transacao(async c => {
        await existe(c,'financiamento',id,true);
        const [atuais] = await c.execute('SELECT projeto_id FROM financiamento_projeto WHERE financiamento_id=?',[id]);
        const anteriores = new Set(atuais.map(r=>Number(r.projeto_id)));
        const novos = new Set(projetos);
        for (const p of anteriores) if (!novos.has(p)) await c.execute('DELETE FROM financiamento_projeto WHERE financiamento_id=? AND projeto_id=?',[id,p]);
        for (const p of novos) if (!anteriores.has(p)) await c.execute('INSERT INTO financiamento_projeto (financiamento_id, projeto_id) VALUES (?, ?)',[id,p]);
    });
    res.json({ mensagem:'Projetos beneficiados atualizados com sucesso!' });
}));
app.patch('/api/solicitacoes/:id/status', rota(async (req,res) => {
    const id = v.inteiro(req.params.id,'Código'), status = v.escolha(corpo(req).status,['PENDENTE','APROVADA','REJEITADA'],'Status');
    await transacao(async c => {
        await existe(c,'solicitacao',id,true);
        await c.execute('UPDATE solicitacao SET status=? WHERE id=?',[status,id]);
    });
    res.json({ mensagem:'Status da solicitação atualizado com sucesso!' });
}));

app.use('/api', (req, res) => res.status(404).json({ mensagem: 'Rota não encontrada.' }));
app.use((e, req, res, next) => {
    if (e.code === 'ER_ROW_IS_REFERENCED_2' || e.code === 'ER_ROW_IS_REFERENCED') return res.status(409).json({ mensagem: 'Não é possível excluir: este registro está vinculado a outros cadastros. Consulte os relacionamentos antes de remover.' });
    if (e.code === 'ER_SIGNAL_EXCEPTION') return res.status(409).json({ mensagem: e.sqlMessage || e.message });
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ mensagem: 'Registro ou vínculo duplicado. Verifique CPF, e-mail, matrícula ou os dados do vínculo.' });
    if (e.code === 'ER_CHECK_CONSTRAINT_VIOLATED') return res.status(400).json({ mensagem: 'Dados violam uma restrição de integridade do banco. Confira valores e datas.' });
    if (e.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ mensagem: 'Participante ou projeto não encontrado. Atualize a página.' });
    if (e.status === 404) return res.status(404).json({ mensagem: e.message });
    if (e.status === 400) return res.status(400).json({ mensagem: e.type === 'entity.parse.failed' ? 'JSON inválido.' : e.message });
    console.error(e.code || e.message);
    res.status(500).json({ mensagem: 'Não foi possível acessar o banco. Verifique o terminal do servidor.' });
});

const porta = Number(process.env.PORT || 3000);
async function iniciar() {
    let etapa = 'Conexão e identificação do banco';
    try {
        console.log('Servidor executado em:', __filename);
        const [identidade] = await pool.query('SELECT DATABASE() AS banco, @@hostname AS servidor, @@port AS porta, VERSION() AS versao');
        console.log('Banco conectado:', identidade[0]);
        etapa = 'Colunas da tabela projeto_participante';
        await pool.query('SELECT data_entrada, data_saida, funcao FROM projeto_participante LIMIT 0');
        etapa = 'Coluna participante_id da tabela docente';
        await pool.query('SELECT participante_id FROM docente LIMIT 0');
        etapa = 'Chaves estrangeiras obrigatórias';
        const [restricoes] = await pool.query("SELECT CONSTRAINT_NAME FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_NAME IN ('fk_projeto_docente','fk_equipe_projeto_restrict')");
        if (restricoes.length !== 2) throw new Error('Estrutura do banco incompleta: confira as chaves estrangeiras em banco.sql.');
        etapa = 'Gatilhos de participante';
        const [gatilhos] = await pool.query("SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME IN ('sigpesq_participante_bi','sigpesq_participante_bu','sigpesq_participante_ai','sigpesq_participante_au')");
        if (gatilhos.length !== 4) throw new Error('Estrutura do banco incompleta: faltam gatilhos de participante.');
        etapa = 'Função de validação do CPF';
        const [[cpfTeste]] = await pool.query("SELECT sigpesq_cpf_valido('12345678901') AS valido, sigpesq_cpf_valido('1234567890') AS invalido");
        if (Number(cpfTeste.valido) !== 1 || Number(cpfTeste.invalido) !== 0) throw new Error('Regra de CPF desatualizada: execute o SQL de correção se o banco já existir.');
        app.listen(porta, '127.0.0.1', () => console.log(`MySQL conectado. Abra http://localhost:${porta}`));
    } catch (e) {
        console.error('Etapa que falhou:', etapa);
        console.error('Código:', e.code || 'N/A');
        console.error('Mensagem:', e.sqlMessage || e.message);
        if (e.sql) console.error('SQL:', e.sql);
        console.error('Verifique se o MySQL está ligado, se banco.sql foi executado em uma base nova e se o .env está correto.');
        await pool.end();
        process.exitCode = 1;
    }
}
if (require.main === module) iniciar();
module.exports = app;
