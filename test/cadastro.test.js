const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const v = require('../validacao');

// Simula Express e MySQL para conferir o fluxo das rotas sem alterar um banco real.
const rotas = new Map();
const eventos = [];
let falharVinculo = false;
let docenteExiste = true;
let linhasExcluidas = 1;
let erroExclusao = false;
let coordena = false;
let sobreposto = false;
let projetosVinculados = [];
const banco = {
    async execute(sql, params) {
        eventos.push({ sql, params });
        if (sql.startsWith('DELETE')) {
            if (erroExclusao) throw Object.assign(new Error('FK'), { code: 'ER_ROW_IS_REFERENCED_2' });
            return [{ affectedRows: linhasExcluidas }];
        }
        if (sql.startsWith('SELECT id FROM projeto WHERE coordenador_id')) return [coordena ? [{id:1}] : []];
        if (sql.startsWith('SELECT data_entrada FROM projeto_participante')) return [sobreposto ? [{data_entrada:'2026-01-01'}] : []];
        if (sql.startsWith('SELECT projeto_id FROM financiamento_projeto')) return [projetosVinculados];
        if (sql.startsWith('SELECT pp.projeto_id AS id')) return [[{ id: 1, nome: 'Ana' }, { id: 1, nome: 'Bruno' }]];
        if (sql.includes('WHERE id = ? AND tipo')) return [docenteExiste ? [{ id: 1 }] : []];
        if (sql.startsWith('SELECT')) return [[{ id: 1 }]];
        if (falharVinculo && sql.startsWith('INSERT INTO projeto_participante')) throw new Error('FK inválida');
        return [{ insertId: 42 }];
    },
    async getConnection() { return this; },
    async beginTransaction() { eventos.push('begin'); },
    async commit() { eventos.push('commit'); },
    async rollback() { eventos.push('rollback'); },
    release() { eventos.push('release'); }
};
function express() {
    return { use() {}, get(p, f) { rotas.set('GET ' + p, f); }, post(p, f) { rotas.set('POST ' + p, f); }, delete(p, f) { rotas.set('DELETE ' + p, f); }, put(p,f) { rotas.set('PUT '+p,f); }, patch(p,f) { rotas.set('PATCH '+p,f); } };
}
express.json = express.static = () => () => {};
const load = Module._load;
try {
    Module._load = function (id, parent, main) {
        if (id === 'express') return express;
        if (id === './db' && parent.filename === require.resolve('../server')) return banco;
        return load.apply(this, arguments);
    };
    require('../server');
} finally { Module._load = load; }
function chamar(rota, body, metodo = 'POST', params = {}) {
    return new Promise((resolve, reject) => {
        let status = 200;
        const res = { status(s) { status = s; return this; }, json(d) { resolve({ status, dados: d }); } };
        rotas.get(`${metodo} /api/${rota}`)({ body, params }, res, reject);
    });
}
const projeto = { titulo: 'Robótica', descricao: 'Pesquisa', inicio: '2026-01-01', termino: '', area: 'Computação', status: 'ATIVO', coordenador: '1', equipe: ['2','3'] };
test('valida dados e preserva CPF com zero inicial', () => {
    assert.equal(v.cpf('01234567890'), '01234567890');
    assert.throws(() => v.cpf('123'));
    assert.throws(() => v.data('2026-02-30', 'Data'));
    assert.throws(() => v.ordemDatas('2026-03-01', '2026-02-01'));
    assert.throws(() => v.dinheiro('-1', 'Valor'));
    assert.throws(() => v.listaIds([], 'Autores', true));
    assert.deepEqual(v.listaIds(['1', '1', '2'], 'Equipe'), [1, 2]);
});
test('participante: INSERT parametrizado', async () => {
    eventos.length = 0;
    const r = await chamar('participantes', { nome: 'Ana', cpf: '01234567890', email: 'ana@exemplo.test', matricula: '001', tipo: 'docente' });
    assert.equal(r.status, 201);
    assert.equal(eventos[0].params[1], '01234567890');
    assert.match(eventos[0].sql, /VALUES \(\?, \?, \?, \?, \?\)/);
});
test('projeto: grava equipe e confirma a transação', async () => {
    eventos.length = 0;
    assert.equal((await chamar('projetos', projeto)).status, 201);
    assert.equal(eventos.filter(e => e.sql?.startsWith('INSERT INTO projeto_participante')).length, 2);
    assert.deepEqual(eventos.slice(-2), ['commit','release']);
});
test('projeto: erro em vínculo desfaz transação', async () => {
    eventos.length = 0; falharVinculo = true;
    try { await assert.rejects(chamar('projetos', projeto)); } finally { falharVinculo = false; }
    assert.deepEqual(eventos.slice(-2), ['rollback','release']);
});
test('projeto: coordenador precisa ser docente', async () => {
    docenteExiste = false;
    try { await assert.rejects(chamar('projetos', projeto), /docente cadastrado/); } finally { docenteExiste = true; }
});
test('produção: salva autores', async () => {
    eventos.length = 0;
    assert.equal((await chamar('producoes', { titulo: 'Artigo', tipoMaterial: 'Artigo', anoPublicacao: '2026', meioDivulgacao: 'Revista', projeto: '42', autores: ['1','2'] })).status, 201);
    assert.equal(eventos.filter(e => e.sql?.startsWith('INSERT INTO producao_autor')).length, 2);
});
test('financiamento: salva vínculo e aceita lista vazia', async () => {
    eventos.length = 0;
    const d = { origem: 'Agência', tipoFomento: 'Bolsa', valorTotal: '1000.50', inicioVigencia: '2026-01-01', fimVigencia: '2026-12-31', projetos: ['42'] };
    assert.equal((await chamar('financiamentos', d)).status, 201);
    assert.ok(eventos.some(e => e.sql?.startsWith('INSERT INTO financiamento_projeto')));
    assert.equal((await chamar('financiamentos', { ...d, projetos: [] })).status, 201);
});
test('solicitação: registra pedido', async () => {
    assert.equal((await chamar('solicitacoes', { projeto: '42', orgaoSolicitado: 'Agência', valorSolicitado: '2000', dataPedido: '2026-01-01', status: 'PENDENTE' })).status, 201);
});
test('rotas de seleção disponíveis', async () => {
    assert.equal((await chamar('participantes', null, 'GET')).status, 200);
    assert.equal((await chamar('projetos', null, 'GET')).status, 200);
});


test('consulta: todas as cinco categorias estão disponíveis', async () => {
    for (const categoria of ['participantes','projetos','producoes','financiamentos','solicitacoes']) {
        const r = await chamar('consulta/' + categoria, null, 'GET');
        assert.equal(r.status, 200);
        assert.ok(Array.isArray(r.dados));
    }
});
test('consulta: projeto retorna nomes da equipe', async () => {
    const r = await chamar('consulta/projetos', null, 'GET');
    assert.deepEqual(r.dados[0].equipe, ['Ana','Bruno']);
});
test('exclusão: cinco categorias usam ID parametrizado', async () => {
    for (const [categoria,tabela] of Object.entries({ participantes:'participante', projetos:'projeto', producoes:'producao', financiamentos:'financiamento', solicitacoes:'solicitacao' })) {
        eventos.length = 0;
        const r = await chamar(categoria + '/:id', null, 'DELETE', { id:'42' });
        assert.equal(r.status, 200);
        assert.deepEqual(eventos[0], { sql:`DELETE FROM ${tabela} WHERE id = ?`, params:[42] });
    }
});
test('exclusão: rejeita ID inválido antes do SQL', async () => {
    eventos.length = 0;
    await assert.rejects(chamar('projetos/:id', null, 'DELETE', { id:'1 OR 1=1' }), /inválido/);
    assert.equal(eventos.length, 0);
});
test('exclusão: retorna 404 se registro não existe', async () => {
    linhasExcluidas = 0;
    try { assert.equal((await chamar('projetos/:id', null, 'DELETE', { id:'42' })).status, 404); }
    finally { linhasExcluidas = 1; }
});
test('exclusão: propaga bloqueio de chave estrangeira', async () => {
    erroExclusao = true;
    try { await assert.rejects(chamar('participantes/:id', null, 'DELETE', { id:'42' }), { code:'ER_ROW_IS_REFERENCED_2' }); }
    finally { erroExclusao = false; }
});

test('CPF: exige 11 números, aceita dados de teste e preserva zero inicial', () => {
    for (const cpf of ['1234567890','123456789012','1234567890a','529.982.247-25','1234567890\n']) assert.throws(()=>v.cpf(cpf));
    assert.equal(v.cpf('12345678901'),'12345678901');
    assert.equal(v.cpf('52998224725'),'52998224725');
    assert.equal(v.cpf('01234567890'),'01234567890');
    assert.throws(()=>v.nome('12345'));
});
test('projeto: status inicial ativo, mesmo se cliente enviar cancelado', async()=>{
    eventos.length=0; await chamar('projetos',{...projeto,status:'CANCELADO'});
    assert.equal(eventos.find(e=>e.sql?.startsWith('INSERT INTO projeto (')).params[5],'ATIVO');
    assert.equal(eventos.find(e=>e.sql?.startsWith('INSERT INTO projeto_participante')).params[2],projeto.inicio);
});
test('solicitação: status inicial pendente mesmo se cliente enviar aprovado', async()=>{
    eventos.length=0;await chamar('solicitacoes',{projeto:1,orgaoSolicitado:'CAPES',valorSolicitado:'10.00',dataPedido:'2026-01-01',status:'APROVADA'});
    assert.equal(eventos[0].params[4],'PENDENTE');
});
test('participante: edição parametrizada e validação de CPF', async()=>{
    eventos.length=0; const d={nome:'Ana Silva',cpf:'52998224725',email:'ana@exemplo.test',matricula:'001',tipo:'docente'};
    assert.equal((await chamar('participantes/:id',d,'PUT',{id:'1'})).status,200);
    assert.equal(eventos.find(e=>e.sql?.startsWith('UPDATE participante')).params.at(-1),1);
    await assert.rejects(chamar('participantes/:id',{...d,cpf:'1234567890'},'PUT',{id:'1'}),/CPF/);
});
test('participante: impede mudança de tipo de coordenador', async()=>{
    coordena=true; eventos.length=0;
    try {await assert.rejects(chamar('participantes/:id',{nome:'Ana',cpf:'52998224725',email:'ana@exemplo.test',matricula:'001',tipo:'discente'},'PUT',{id:'1'}),/coordena/);}finally{coordena=false;}
    assert.ok(!eventos.some(e=>e.sql?.startsWith('UPDATE participante')));
    assert.deepEqual(eventos.slice(-2),['rollback','release']);
});
test('projeto: edição permite status e preserva equipe', async()=>{
    eventos.length=0;assert.equal((await chamar('projetos/:id',{...projeto,status:'CONCLUIDO'},'PUT',{id:'1'})).status,200);
    assert.equal(eventos.find(e=>e.sql?.startsWith('UPDATE projeto SET')).params[5],'CONCLUIDO');
    assert.ok(!eventos.some(e=>e.sql?.includes('projeto_participante')));
});
test('projeto: exclusão bloqueada por FK retorna mensagem específica',async()=>{
    erroExclusao=true;try{const r=await chamar('projetos/:id',null,'DELETE',{id:'1'});assert.equal(r.status,409);assert.match(r.dados.mensagem,/CANCELADO/);}finally{erroExclusao=false;}
});
test('projetos ativos: consulta inclui coordenação e equipe em aberto', async()=>{
    eventos.length=0;await chamar('participantes/:id/projetos-ativos',null,'GET',{id:'1'});
    const q=eventos.find(e=>e.sql?.includes("p.status='ATIVO'"));assert.ok(q);assert.match(q.sql,/coordenador_id/);assert.match(q.sql,/data_saida IS NULL/);assert.deepEqual(q.params,[1,1,1]);
});
const vinculo={participante:2,funcao:'Pesquisador',dataEntrada:'2026-01-01',dataSaida:''};
test('equipe: adiciona função e datas na transação',async()=>{
    eventos.length=0;assert.equal((await chamar('projetos/:id/equipe',vinculo,'POST',{id:'1'})).status,201);
    assert.deepEqual(eventos.find(e=>e.sql?.startsWith('INSERT INTO projeto_participante')).params,[1,2,'Pesquisador','2026-01-01',null]);
});
test('equipe: rejeita datas invertidas e vínculos sobrepostos',async()=>{
    await assert.rejects(chamar('projetos/:id/equipe',{...vinculo,dataSaida:'2025-12-31'},'POST',{id:'1'}),/anterior/);
    sobreposto=true;try{await assert.rejects(chamar('projetos/:id/equipe',vinculo,'POST',{id:'1'}),/sobreposto/);}finally{sobreposto=false;}
});
test('equipe: encerra vínculo sem apagar participante',async()=>{
    eventos.length=0;await chamar('projetos/:id/equipe/:participante/:entrada',{...vinculo,dataSaida:'2026-02-01'},'PUT',{id:'1',participante:'2',entrada:'2026-01-01'});
    assert.deepEqual(eventos.find(e=>e.sql?.startsWith('UPDATE projeto_participante')).params,['Pesquisador','2026-01-01','2026-02-01',1,2,'2026-01-01']);
});
test('equipe: remove somente vínculo identificado pela chave composta',async()=>{
    eventos.length=0;await chamar('projetos/:id/equipe/:participante/:entrada',null,'DELETE',{id:'1',participante:'2',entrada:'2026-01-01'});
    assert.deepEqual(eventos.find(e=>e.sql?.startsWith('DELETE')).params,[1,2,'2026-01-01']);
});
test('financiamento: mantém existentes, remove desmarcados e inclui novos',async()=>{
    eventos.length=0;projetosVinculados=[{projeto_id:1},{projeto_id:2}];
    try{await chamar('financiamentos/:id/projetos',{projetos:['2','3']},'PUT',{id:'1'});}finally{projetosVinculados=[];}
    assert.deepEqual(eventos.find(e=>e.sql?.startsWith('DELETE')).params,[1,1]);
    assert.deepEqual(eventos.find(e=>e.sql?.startsWith('INSERT')).params,[1,3]);
});
test('solicitação: muda status sem criar financiamento',async()=>{
    eventos.length=0;await chamar('solicitacoes/:id/status',{status:'APROVADA'},'PATCH',{id:'1'});
    assert.deepEqual(eventos.find(e=>e.sql?.startsWith('UPDATE')).params,['APROVADA',1]);
    assert.ok(!eventos.some(e=>e.sql?.startsWith('INSERT')));
    await assert.rejects(chamar('solicitacoes/:id/status',{status:'INVALIDO'},'PATCH',{id:'1'}),/inválida/);
});
