// Consulta e exclusão dos registros reais, por meio da API do servidor.
const categoria = document.getElementById('categoria');
const busca = document.getElementById('busca');
const lista = document.getElementById('registros');
const mensagem = document.getElementById('mensagemConsulta');
const contagem = document.getElementById('contagem');
const atualizar = document.getElementById('atualizar');
const novo = document.getElementById('novo');
const configuracoes = {
    projetos: { titulo: 'titulo', campos: { id: 'Código', descricao: 'Descrição', inicio: 'Início', termino: 'Término', area: 'Área', status: 'Status', coordenador: 'Coordenador', equipe: 'Equipe' }, aviso: 'A exclusão será bloqueada se houver qualquer vínculo de equipe (inclusive encerrado), produção, financiamento ou solicitação. Somente a coordenação não impede a exclusão.' },
    participantes: { titulo: 'nome', campos: { id: 'Código', cpf: 'CPF', email: 'E-mail', matricula: 'Matrícula', tipo: 'Tipo' }, aviso: 'A exclusão será bloqueada se a pessoa estiver vinculada como coordenador, integrante ou autor.' },
    producoes: { titulo: 'titulo', campos: { id: 'Código', tipo_material: 'Tipo de material', ano_publicacao: 'Ano de publicação', meio_divulgacao: 'Meio de divulgação', projeto: 'Projeto de origem', autores: 'Autores' }, aviso: 'Os vínculos de autoria desta produção serão removidos. Os participantes serão preservados.' },
    financiamentos: { titulo: 'origem', campos: { id: 'Código', tipo_fomento: 'Tipo de fomento', valor_total: 'Valor total', inicio_vigencia: 'Início da vigência', fim_vigencia: 'Fim da vigência', projetos: 'Projetos beneficiados' }, aviso: 'Os vínculos deste financiamento serão removidos. Os projetos serão preservados.' },
    solicitacoes: { titulo: 'orgao_solicitado', campos: { id: 'Código', projeto: 'Projeto', valor_solicitado: 'Valor solicitado', data_pedido: 'Data do pedido', status: 'Status' }, aviso: 'O projeto relacionado será preservado.' }
};
let registros = [];
let ocupado = false;
const tipoInicial = new URLSearchParams(location.search).get('tipo');
if (Object.hasOwn(configuracoes, tipoInicial)) categoria.value = tipoInicial;

function mostrar(texto, erro = false) {
    mensagem.textContent = texto;
    mensagem.classList.toggle('erro', erro);
}
async function requisicao(url, opcoes) {
    const resposta = await fetch(url, opcoes);
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.mensagem || 'Erro ao acessar o servidor.');
    return dados;
}
function formatar(valor, campo) {
    if (valor == null || valor === '') return 'Não informado';
    if (Array.isArray(valor)) return valor.join(', ') || 'Nenhum';
    if (campo.startsWith('valor_')) return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    if (['inicio', 'termino', 'inicio_vigencia', 'fim_vigencia', 'data_pedido'].includes(campo)) return String(valor).split('-').reverse().join('/');
    return String(valor);
}
function normalizar(valor) {
    return String(valor).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
function renderizar() {
    lista.replaceChildren();
    const config = configuracoes[categoria.value];
    const termo = normalizar(busca.value.trim());
    const filtrados = registros.filter(r => Object.entries(r).some(([campo, valor]) => normalizar(formatar(valor, campo)).includes(termo)));
    contagem.textContent = `${filtrados.length} de ${registros.length} registro(s)`;
    if (!filtrados.length) {
        const p = document.createElement('p');
        p.textContent = registros.length ? 'Nenhum registro encontrado para essa pesquisa.' : 'Nenhum registro cadastrado.';
        lista.append(p);
    }
    for (const r of filtrados) {
        const artigo = document.createElement('article');
        artigo.className = 'registro';
        const titulo = document.createElement('h2');
        titulo.textContent = r[config.titulo];
        const detalhes = document.createElement('dl');
        for (const [campo, rotulo] of Object.entries(config.campos)) {
            const dt = document.createElement('dt');
            const dd = document.createElement('dd');
            dt.textContent = rotulo;
            dd.textContent = formatar(r[campo], campo);
            detalhes.append(dt, dd);
        }
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'excluir';
        botao.textContent = 'Excluir registro';
        botao.setAttribute('aria-label', `Excluir ${r[config.titulo]} (código ${r.id})`);
        botao.disabled = ocupado;
        botao.addEventListener('click', () => excluir(r));
        artigo.append(titulo, detalhes);
        const tipo = categoria.value;
        const acoes = [];
        if (['projetos','participantes'].includes(tipo)) acoes.push(['Editar registro', `${tipo}.html?editar=${r.id}`]);
        if (tipo === 'projetos') acoes.push(['Gerenciar equipe', `gerenciar.html?tipo=equipe&id=${r.id}`]);
        if (tipo === 'participantes') acoes.push(['Consultar projetos ativos', `gerenciar.html?tipo=ativos&id=${r.id}`]);
        if (tipo === 'financiamentos') acoes.push(['Vincular projetos', `gerenciar.html?tipo=financiamento&id=${r.id}`]);
        if (tipo === 'solicitacoes') acoes.push(['Atualizar status', `gerenciar.html?tipo=status&id=${r.id}&status=${encodeURIComponent(r.status)}`]);
        const grupo = document.createElement('div');
        grupo.className = 'acoes';
        for (const [texto,url] of acoes) {
            const a = document.createElement('a');
            a.className = 'voltar'; a.href = url; a.textContent = texto; grupo.append(a);
        }
        artigo.append(grupo,botao);
        lista.append(artigo);
    }
}
function bloquear(valor) {
    ocupado = valor;
    categoria.disabled = valor;
    atualizar.disabled = valor;
    busca.disabled = valor;
    for (const b of lista.querySelectorAll('button')) b.disabled = valor;
}
async function carregar() {
    if (ocupado) return;
    bloquear(true);
    registros = [];
    lista.replaceChildren();
    contagem.textContent = '';
    novo.href = `${categoria.value}.html`;
    mostrar('Consultando o banco de dados...');
    try {
        registros = await requisicao(`/api/consulta/${categoria.value}`, { cache: 'no-store' });
        mostrar('Consulta atualizada.');
        renderizar();
    } catch (e) {
        mostrar(`Não foi possível consultar: ${e.message}`, true);
    } finally { bloquear(false); }
}
async function excluir(r) {
    if (ocupado) return;
    const tipo = categoria.value;
    const config = configuracoes[tipo];
    if (!confirm(`Excluir definitivamente "${r[config.titulo]}" (código ${r.id})?\n\n${config.aviso}`)) return;
    bloquear(true);
    mostrar('Excluindo registro...');
    try {
        const resposta = await requisicao(`/api/${tipo}/${r.id}`, { method: 'DELETE' });
        registros = registros.filter(item => item.id !== r.id);
        renderizar();
        mostrar(resposta.mensagem);
        try {
            registros = await requisicao(`/api/consulta/${tipo}`, { cache: 'no-store' });
            renderizar();
        } catch (e) { mostrar('Registro excluído, mas não foi possível atualizar a consulta. Clique em Atualizar consulta.', true); }
    } catch (e) {
        mostrar(`Não foi possível excluir: ${e.message}`, true);
    } finally { bloquear(false); }
}
categoria.addEventListener('change', () => { busca.value = ''; carregar(); });
atualizar.addEventListener('click', carregar);
busca.addEventListener('input', renderizar);
carregar();
