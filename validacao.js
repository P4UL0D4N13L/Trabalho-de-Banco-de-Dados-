function erro(mensagem) {
    const e = new Error(mensagem);
    e.status = 400;
    throw e;
}
function texto(valor, campo, max) {
    if (typeof valor !== 'string' || !valor.trim() || valor.trim().length > max) {
        erro(`${campo}: informe um texto de até ${max} caracteres.`);
    }
    return valor.trim();
}
function escolha(valor, opcoes, campo) {
    if (!opcoes.includes(valor)) erro(`${campo}: opção inválida.`);
    return valor;
}
function inteiro(valor, campo, max = 4294967295) {
    if (!['string', 'number'].includes(typeof valor) || !/^\d+$/.test(String(valor))) erro(`${campo}: número inválido.`);
    const n = Number(valor);
    if (!Number.isSafeInteger(n) || n < 1 || n > max) erro(`${campo}: número inválido.`);
    return n;
}
function listaIds(valor, campo, obrigatorio = false) {
    if (!Array.isArray(valor)) erro(`${campo}: seleção inválida.`);
    const ids = [...new Set(valor.map(v => inteiro(v, campo)))];
    if (obrigatorio && !ids.length) erro(`${campo}: selecione pelo menos uma opção.`);
    return ids;
}
function data(valor, campo, opcional = false) {
    if (opcional && (valor === '' || valor == null)) return null;
    if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor) || valor < '1000-01-01') erro(`${campo}: data inválida.`);
    const d = new Date(valor + 'T00:00:00Z');
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== valor) erro(`${campo}: data inválida.`);
    return valor;
}
function ordemDatas(inicio, fim) {
    if (fim && fim < inicio) erro('A data final não pode ser anterior à inicial.');
}
function dinheiro(valor, campo) {
    if (!['number', 'string'].includes(typeof valor) || !/^\d{1,12}(\.\d{1,2})?$/.test(String(valor)) || Number(valor) <= 0) {
        erro(`${campo}: informe um valor positivo com até duas casas decimais.`);
    }
    return String(valor);
}
function cpf(valor) {
    if (typeof valor !== 'string' || valor.length !== 11 || /[^0-9]/.test(valor)) erro('O CPF deve ter 11 números.');
    return valor;
}
function nome(valor) {
    const n = texto(valor, 'Nome', 150);
    if (!/\p{L}/u.test(n) || /\d/.test(n)) erro('Nome: informe um nome sem números.');
    return n;
}
function email(valor) {
    const v = texto(valor, 'E-mail', 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) erro('E-mail inválido.');
    return v;
}
module.exports = { erro, texto, escolha, inteiro, listaIds, data, ordemDatas, dinheiro, cpf, email, nome };
