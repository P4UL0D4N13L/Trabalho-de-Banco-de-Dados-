// Teste opcional das restrições físicas. Nunca roda no banco de trabalho.
// Configure DB_NAME=sigpesq_teste no ambiente (veja README.txt).
const assert=require('node:assert/strict');
const pool=require('../db');
(async()=>{
    let c;
    try {
        c=await pool.getConnection();
        const [[db]]=await c.query('SELECT DATABASE() AS nome');
        if(db.nome!=='sigpesq_teste') throw new Error('Por segurança, este teste exige o banco separado sigpesq_teste.');
        await c.beginTransaction();
        const [[val]]=await c.query("SELECT sigpesq_cpf_valido('12345678901') AS valido,sigpesq_cpf_valido('1234567890') AS invalido");
        assert.equal(Number(val.valido),1);assert.equal(Number(val.invalido),0);
        const inserir=async(nome,cpf,tipo)=>{
            const [r]=await c.execute('INSERT INTO participante(nome,cpf,email,matricula,tipo) VALUES (?,?,?,?,?)',[nome,cpf,cpf+'@exemplo.test',cpf,tipo]);return r.insertId;
        };
        await assert.rejects(inserir('Inválido','1234567890','discente'),{code:'ER_SIGNAL_EXCEPTION'});
        const docente=await inserir('Docente Teste','52998224725','docente');
        await assert.rejects(inserir('Duplicado','52998224725','discente'),{code:'ER_DUP_ENTRY'});
        const aluno=await inserir('Discente Teste','11144477735','discente');
        const [[d]]=await c.execute('SELECT participante_id FROM docente WHERE participante_id=?',[docente]);assert.equal(d.participante_id,docente);
        const [[a]]=await c.execute('SELECT participante_id FROM discente WHERE participante_id=?',[aluno]);assert.equal(a.participante_id,aluno);
        const sql="INSERT INTO projeto(titulo,descricao,inicio,area,coordenador_id) VALUES ('Teste','Teste','2026-01-01','Computação',?)";
        await assert.rejects(c.execute(sql,[aluno]),{code:'ER_NO_REFERENCED_ROW_2'});
        const [p]=await c.execute(sql,[docente]);const id=p.insertId;
        await assert.rejects(c.execute("UPDATE participante SET tipo='discente' WHERE id=?",[docente]),{code:'ER_SIGNAL_EXCEPTION'});
        await c.execute("INSERT INTO projeto_participante(projeto_id,participante_id,data_entrada) VALUES (?,?,'2026-01-01')",[id,aluno]);
        await assert.rejects(c.execute("INSERT INTO projeto_participante(projeto_id,participante_id,data_entrada) VALUES (?,?,'2026-01-02')",[id,aluno]),{code:'ER_DUP_ENTRY'});
        await assert.rejects(c.execute('DELETE FROM projeto WHERE id=?',[id]),{code:'ER_ROW_IS_REFERENCED_2'});
        await c.execute("UPDATE projeto_participante SET data_saida='2026-02-01' WHERE projeto_id=? AND participante_id=?",[id,aluno]);
        await c.execute("INSERT INTO projeto_participante(projeto_id,participante_id,data_entrada) VALUES (?,?,'2026-02-02')",[id,aluno]);
        await assert.rejects(c.execute('DELETE FROM projeto WHERE id=?',[id]),{code:'ER_ROW_IS_REFERENCED_2'});
        await c.execute('DELETE FROM projeto_participante WHERE projeto_id=?',[id]);
        await c.execute('DELETE FROM projeto WHERE id=?',[id]);
        console.log('Teste físico MySQL concluído: CPF, especialização, FK de docente, mudança de tipo, vínculo único e exclusão restrita OK.');
    }catch(e){console.error(e.message);process.exitCode=1;}
    finally{if(c){await c.rollback();c.release();}await pool.end();}
})();
