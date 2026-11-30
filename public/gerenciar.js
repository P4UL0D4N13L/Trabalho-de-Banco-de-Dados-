// Gerenciamento de vínculos e status. Todo dado do banco é inserido como texto.
const parametros = new URLSearchParams(location.search);
const tipo = parametros.get('tipo'), id = parametros.get('id');
const conteudo = document.getElementById('conteudo'), mensagem = document.getElementById('mensagem');
const titulo = document.getElementById('titulo'), contexto = document.getElementById('contexto');
const categorias = { equipe:'projetos', ativos:'participantes', financiamento:'financiamentos', status:'solicitacoes' };
const titulos = { equipe:'Gerenciar integrantes', ativos:'Projetos ativos do participante', financiamento:'Vincular financiamento a projetos', status:'Atualizar status da solicitação' };
let ocupado = false;
function mostrar(texto, erro=false) { mensagem.textContent=texto; mensagem.classList.toggle('erro',erro); }
async function api(url, metodo='GET', dados) {
    const r = await fetch(url,{method:metodo,cache:'no-store',...(dados===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(dados)})});
    const d=await r.json(); if(!r.ok) throw new Error(d.mensagem || 'Erro na operação.'); return d;
}
function el(tag, texto, pai) { const e=document.createElement(tag); if(texto!==null) e.textContent=texto; if(pai) pai.append(e); return e; }
function campo(form, nome, rotulo, tag='input', valor='', obrigatorio=true) {
    const label=el('label',rotulo,form), e=el(tag,null,form);
    e.id=nome; e.name=nome; e.required=obrigatorio; label.htmlFor=nome;
    if(tag==='input') e.type=nome.startsWith('data')?'date':'text';
    e.value=valor??''; return e;
}
function botao(pai,texto,fn,classe='') { const b=el('button',texto,pai); b.type='button'; b.className=classe; b.addEventListener('click',fn); return b; }
function formulario() { const f=el('form',null,conteudo); return f; }
function salvar(f,texto,fn) {
    const b=el('button',texto,f); b.type='submit';
    f.addEventListener('submit',e=>{e.preventDefault(); executar(fn);});
}
function dia(d) {return d?d.split('-').reverse().join('/'):'Em aberto';}
function cartao(t,campos) {
    const a=el('article',null,conteudo);a.className='registro';el('h2',t,a);
    const dl=el('dl',null,a);for(const [k,v] of Object.entries(campos)){el('dt',k,dl);el('dd',String(v??'Não informado'),dl);}return a;
}
async function executar(fn) {
    if(ocupado)return; ocupado=true;
    const controles=[...conteudo.querySelectorAll('button,input,select')]; const estados=controles.map(c=>c.disabled);
    controles.forEach(c=>c.disabled=true);
    try { const r=await fn(); try { await carregar(); mostrar(r.mensagem); } catch(e) { mostrar(r.mensagem+' Atualize a página para recarregar os dados.',true); } }
    catch(e){mostrar(e.message,true);}
    finally{controles.forEach((c,i)=>c.disabled=estados[i]);ocupado=false;}
}
function montarVinculo(pessoas, projeto, existente=null) {
    const f=formulario(); el('h2',existente?'Editar vínculo':'Adicionar integrante',f);
    const pessoa=campo(f,'participante','Participante','select');
    pessoa.add(new Option('Selecione',''));
    for(const p of pessoas)pessoa.add(new Option(`${p.nome} — ${p.tipo}`,p.id));
    if(existente){pessoa.value=existente.participante_id;pessoa.disabled=true;}
    const funcao=campo(f,'funcao','Função','input',existente?.funcao||'Integrante');funcao.maxLength=100;
    const entrada=campo(f,'dataEntrada','Data de entrada','input',existente?.data_entrada||projeto.inicio);
    const saida=campo(f,'dataSaida','Data de saída (opcional)','input',existente?.data_saida,false);
    salvar(f,existente?'Salvar vínculo':'Adicionar à equipe',()=>api(`/api/projetos/${id}/equipe${existente?`/${existente.participante_id}/${existente.data_entrada}`:''}`,existente?'PUT':'POST',{participante:pessoa.value,funcao:funcao.value,dataEntrada:entrada.value,dataSaida:saida.value}));
    if(existente)botao(f,'Cancelar edição',()=>carregar().catch(e=>mostrar(e.message,true)));
    return f;
}
async function carregar() {
    if(!/^\d+$/.test(id||'')||!Object.hasOwn(categorias,tipo))throw new Error('Operação inválida. Volte à consulta.');
    titulo.textContent=titulos[tipo];document.getElementById('voltar').href=`consultas.html?tipo=${categorias[tipo]}`;
    const base=`/api/${categorias[tipo]}/${id}`;
    // Obtenha os dados antes de substituir a tela; uma falha não destrói o formulário atual.
    if(tipo==='equipe'){
        const [projeto,pessoas,equipe]=await Promise.all([api(base),api('/api/participantes'),api(base+'/equipe')]);
        conteudo.replaceChildren();contexto.textContent=projeto.titulo;
        el('p','Informe a função e o período. Para encerrar um vínculo, edite e preencha a data de saída. Para excluir o projeto, será necessário remover todos os vínculos.',conteudo);
        let f=montarVinculo(pessoas,projeto);
        el('h2','Vínculos cadastrados',conteudo);
        if(!equipe.length)el('p','Nenhum integrante cadastrado.',conteudo);
        for(const r of equipe){
            const a=cartao(r.nome,{'Tipo':r.tipo,'Função':r.funcao,'Entrada':dia(r.data_entrada),'Saída':dia(r.data_saida)});
            botao(a,'Editar / encerrar vínculo',()=>{f.remove();f=montarVinculo(pessoas,projeto,r);conteudo.prepend(f);f.scrollIntoView({block:'start'});});
            botao(a,'Remover vínculo definitivamente',()=>{if(confirm('Remover este vínculo e seu histórico? O participante não será excluído.'))executar(()=>api(`${base}/equipe/${r.participante_id}/${r.data_entrada}`,'DELETE'));},'excluir');
        }
    }else if(tipo==='ativos'){
        const [p,projetos]=await Promise.all([api(base),api(base+'/projetos-ativos')]);
        conteudo.replaceChildren();contexto.textContent=p.nome;
        if(!projetos.length)el('p','Nenhum projeto ativo encontrado.',conteudo);
        for(const r of projetos)cartao(r.titulo,{'Código':r.id,'Papel':r.papel,'Área':r.area,'Início':dia(r.inicio),'Término':dia(r.termino),'Status':r.status});
    }else if(tipo==='financiamento'){
        const [todos,atuais,fin]=await Promise.all([api('/api/projetos'),api(base+'/projetos'),api('/api/consulta/financiamentos')]);
        const registro=fin.find(x=>String(x.id)===id); if(!registro)throw new Error('Financiamento não encontrado.');
        conteudo.replaceChildren();contexto.textContent=`${registro.origem} — código ${id}`;
        el('p','Selecione os projetos beneficiados. Segure Ctrl para selecionar vários. Desmarcar um projeto remove apenas o vínculo.',conteudo);
        const f=formulario(), s=campo(f,'projetos','Projetos beneficiados','select','',false);s.multiple=true;s.size=6;
        const ids=new Set(atuais.map(x=>String(x.id)));
        for(const p of todos){const o=new Option(p.titulo,p.id);o.selected=ids.has(String(p.id));s.add(o);}
        salvar(f,'Salvar vinculações',()=>api(base+'/projetos','PUT',{projetos:[...s.selectedOptions].map(o=>o.value)}));
    }else if(tipo==='status'){
        const todos=await api('/api/consulta/solicitacoes');const r=todos.find(x=>String(x.id)===id);if(!r)throw new Error('Solicitação não encontrada.');
        conteudo.replaceChildren();contexto.textContent=`${r.orgao_solicitado} — ${r.projeto}`;
        const f=formulario(),s=campo(f,'status','Status','select');for(const v of ['PENDENTE','APROVADA','REJEITADA'])s.add(new Option(v,v));s.value=r.status;
        salvar(f,'Salvar status',()=>api(base+'/status','PATCH',{status:s.value}));
    }
}
carregar().catch(e=>mostrar(e.message,true));
