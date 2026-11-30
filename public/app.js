// JavaScript do navegador: envia os formulários para a API do Node.js.
const formulario = document.querySelector('form');
const mensagem = document.getElementById('mensagem');
const botao = formulario.querySelector('button[type="submit"]');

const rotas = {
    formularioParticipante: 'participantes',
    formularioProjeto: 'projetos',
    formularioProducao: 'producoes',
    formularioFinanciamento: 'financiamentos',
    formularioSolicitacao: 'solicitacoes'
};
const rota = rotas[formulario.id];
const codigo = new URLSearchParams(location.search).get('editar');
const editando = codigo !== null && ['participantes','projetos'].includes(rota);
if (editando) {
    document.querySelector('h1').textContent = rota === 'projetos' ? 'Editar projeto' : 'Editar participante';
    botao.textContent = 'Salvar alterações';
    if (rota === 'projetos') {
        document.getElementById('status').disabled = false;
        const equipe = document.getElementById('equipe');
        equipe.disabled = true;
        equipe.hidden = true;
        document.querySelector('label[for="equipe"]').hidden = true;
        const ajuda = document.getElementById('ajudaEquipe');
        ajuda.replaceChildren();
        const a = document.createElement('a');
        a.href = `gerenciar.html?tipo=equipe&id=${encodeURIComponent(codigo)}`;
        a.textContent = 'Gerenciar integrantes deste projeto';
        ajuda.append(a);
    }
}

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

function preencher(id, dados, rotulo, textoInicial) {
    const campo = document.getElementById(id);
    if (!campo) return;
    campo.replaceChildren();
    if (!campo.multiple) campo.add(new Option(textoInicial, ''));
    for (const item of dados) campo.add(new Option(rotulo(item), item.id));
}

async function carregarOpcoes() {
    if (rota === 'participantes') return true;
    if (rota === 'projetos' || rota === 'producoes') {
        const pessoas = await requisicao('/api/participantes');
        const rotulo = p => `${p.nome} — ${p.tipo === 'tecnico' ? 'técnico' : p.tipo}`;
        if (rota === 'projetos') {
            const docentes = pessoas.filter(p => p.tipo === 'docente');
            preencher('coordenador', docentes, rotulo, 'Selecione um docente');
            preencher('equipe', pessoas, rotulo);
            if (!docentes.length) {
                mostrar('Cadastre pelo menos um participante do tipo Docente antes de criar um projeto.', true);
                return false;
            }
        } else {
            preencher('autores', pessoas, rotulo);
            if (!pessoas.length) {
                mostrar('Cadastre os autores antes de registrar uma produção.', true);
                return false;
            }
        }
    }
    if (['producoes', 'financiamentos', 'solicitacoes'].includes(rota)) {
        const projetos = await requisicao('/api/projetos');
        preencher('projeto', projetos, p => p.titulo, 'Selecione um projeto');
        preencher('projetos', projetos, p => p.titulo);
        if (!projetos.length && rota !== 'financiamentos') {
            mostrar('Cadastre pelo menos um projeto antes de continuar.', true);
            return false;
        }
    }
    return true;
}

function validarDatas() {
    const inicio = document.getElementById('inicio') || document.getElementById('inicioVigencia');
    const fim = document.getElementById('termino') || document.getElementById('fimVigencia');
    if (!inicio || !fim) return;
    fim.setCustomValidity(inicio.value && fim.value && fim.value < inicio.value
        ? 'A data final não pode ser anterior à data inicial.' : '');
}
function validarCPF() {
    const campo = document.getElementById('cpf');
    if (!campo) return;
    const cpf = campo.value;
    campo.setCustomValidity(cpf && (cpf.length !== 11 || /[^0-9]/.test(cpf)) ? 'O CPF deve ter 11 números.' : '');
}
formulario.addEventListener('input', () => { validarDatas(); validarCPF(); });

formulario.addEventListener('submit', async evento => {
    evento.preventDefault();
    validarDatas();
    validarCPF();
    if (!formulario.reportValidity() || botao.disabled) return;
    const dados = Object.fromEntries(new FormData(formulario));
    // FormData sozinho não preserva todos os valores de um select múltiplo.
    for (const campo of formulario.querySelectorAll('select[multiple]')) {
        dados[campo.name] = Array.from(campo.selectedOptions, opcao => opcao.value);
    }
    botao.disabled = true;
    mostrar('Salvando no banco de dados...');
    try {
        const resultado = await requisicao(editando ? `/api/${rota}/${encodeURIComponent(codigo)}` : `/api/${rota}`, {
            method: editando ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dados)
        });
        if (!editando) formulario.reset();
        validarDatas();
        validarCPF();
        mostrar(`${resultado.mensagem} Código: ${resultado.id}.`);
    } catch (e) {
        mostrar(`Não foi possível salvar: ${e.message}`, true);
    } finally {
        botao.disabled = false;
    }
});

(async () => {
    botao.disabled = true;
    try {
        if (!(await carregarOpcoes())) return;
        if (editando) {
            const dados = await requisicao(`/api/${rota}/${encodeURIComponent(codigo)}`);
            for (const campo of formulario.elements) {
                if (campo.name && Object.hasOwn(dados,campo.name)) campo.value = dados[campo.name] ?? '';
            }
            validarDatas();
            validarCPF();
        }
        botao.disabled = false;
    } catch (e) {
        mostrar('Não foi possível carregar os dados: ' + e.message, true);
    }
})();
