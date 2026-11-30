SIGPesq — SISTEMA DE GERENCIAMENTO DE PROJETOS UNIVERSITÁRIOS
Banco de Dados | UFES
============================================================

1. O QUE É O PROJETO

Sistema web local que permite cadastrar, consultar e excluir participantes,
projetos, produções, financiamentos e solicitações. O sistema permite editar
participantes e projetos, gerenciar integrantes, consultar projetos ativos
por pessoa, alterar vínculos financeiros e atualizar o status dos pedidos.

HTML/CSS/JavaScript (navegador) -> fetch / JSON -> Node.js / Express
-> mysql2 (consultas SQL parametrizadas) -> MySQL Server.
O Workbench é uma ferramenta de administração do banco, não o servidor web.

2. INSTALAÇÃO

2.1 Instalar MySQL Server 8.0.16 ou superior e MySQL Workbench:
    https://dev.mysql.com/downloads/mysql/
    https://dev.mysql.com/downloads/workbench/
    No Windows, configurar uma instância local, porta 3306 e senha root.
    Não é necessário abrir a porta no firewall para outros computadores.
    Guardar a senha criada. O serviço MySQL precisa estar em execução.
2.2 Instalar Node.js LTS (versão 18 ou superior): https://nodejs.org/
    Reabrir o VS Code. Verificar no terminal: node -v e npm.cmd -v.
2.3 Extrair o ZIP. Abrir o MySQL Workbench e conectar ao servidor local
    (localhost:3306, usuário root, senha criada na instalação).
2.4 File > Open SQL Script > selecionar banco.sql na pasta extraída.
    Executar o script INTEIRO pelo primeiro raio amarelo (sem selecionar texto).
    O script cria o banco, as 11 tabelas e as restrições e gatilhos.
    Verificar o painel Action Output: não pode haver erros vermelhos.
    Atualizar Schemas e expandir projetos_universitarios > Tables.
    O último resultado mostra "SIGPesq - banco de dados criado".
    Use uma base nova. Se já existir outro banco com esse nome, não o
    apague: faça backup e escolha uma base separada, alterando o nome
    em banco.sql, consultas.sql e DB_NAME no .env.
2.5 No VS Code, File > Open Folder e abrir a pasta SIGPesq
    (a que contém package.json, server.js e banco.sql).
2.6 Copiar .env.example para um NOVO arquivo chamado exatamente .env.
    Preencher com a senha do seu MySQL:

    DB_HOST=localhost
    DB_PORT=3306
    DB_USER=root
    DB_PASSWORD="SUA_SENHA_AQUI"
    DB_NAME=projetos_universitarios
    PORT=3000

    Salvar Ctrl+S. Não compartilhar o .env real.
2.7 Terminal > New Terminal no VS Code e executar:

    npm.cmd install
    npm.cmd start

    No Linux/macOS ou Prompt de Comando, pode usar npm install e npm start.
    npm.cmd evita o bloqueio npm.ps1 do PowerShell, sem alterar a segurança.
2.8 Quando o terminal exibir "MySQL conectado", abrir no navegador:
    http://localhost:3000
    Verificação da conexão: http://localhost:3000/api/saude
    Não usar Live Server nem abrir o HTML diretamente pelo Explorador.
    Manter o terminal com o servidor aberto. Para parar: Ctrl+C.

3. COMO UTILIZAR O SISTEMA

A) PARTICIPANTES: cadastrar docente, discente e técnico. Nome, CPF,
   e-mail, matrícula e tipo são obrigatórios. CPF, e-mail e matrícula
   não podem se repetir. CPF deve ter exatamente 11 números, sem pontos ou traços.
   Não se verificam dígitos de controle nem titularidade. Matrícula é texto (preserva zeros).
B) PROJETOS: selecionar docente coordenador, preencher título,
   descrição, área e datas. Equipe inicial opcional (Ctrl + clique para
   selecionar vários). Status inicial sempre ATIVO; término opcional.
C) PRODUÇÕES: selecionar projeto existente e ao menos um autor cadastrado.
   Autores não precisam pertencer à equipe do projeto, conforme relatório.
D) FINANCIAMENTOS: informar origem, tipo, valor positivo e vigência.
   Vincular um ou mais projetos, ou deixar sem vínculo por enquanto.
E) SOLICITAÇÕES: selecionar projeto, órgão, valor e data. O status
   inicial é sempre PENDENTE. Aprovar não cria financiamento automático.
F) CONSULTAR E GERENCIAR: selecionar a categoria, buscar por texto e
   clicar nos botões disponíveis:
   - Projetos: Editar registro, Gerenciar equipe, Excluir registro.
   - Participantes: Editar registro, Consultar projetos ativos, Excluir.
   - Financiamentos: Vincular projetos, Excluir.
   - Solicitações: Atualizar status, Excluir.
   - Produções: consultar e excluir.

Na edição de projeto, a equipe é gerenciada em uma página separada;
assim, editar título, status ou datas não apaga vínculos da equipe.
Na equipe, é possível cadastrar função e data de entrada, corrigir
um vínculo, encerrá-lo com data de saída, ou removê-lo definitivamente
(com confirmação). Apenas uma participação aberta por pessoa/projeto.
Períodos não podem se sobrepor pela API. Na consulta de ativos, contam
projetos de status ATIVO com coordenação ou vínculo sem data de saída.
A data de saída preenchida indica vínculo encerrado. Coordenador e
integrante são associações distintas; se for ambos, aparecem os papéis.
Em Vincular projetos, marcar/desmarcar e salvar altera somente as
associações do financiamento, sem excluir financiamento ou projeto.

4. REGRAS DE EXCLUSÃO

Projeto: somente pode ser excluído se não possuir participação de equipe
(inclusive encerrada), financiamento, produção ou solicitação. O simples
vínculo de coordenação não bloqueia. Se houver dependência, alterar
status para CONCLUIDO/CANCELADO ou resolver vínculos intencionalmente.
Participante: bloqueado enquanto coordenar, integrar equipe (inclusive
histórico) ou for autor. Se docente coordenar projeto, também não pode
virar discente ou técnico sem trocar a coordenação antes.
Produção: exclui produção e seus vínculos de autoria; preserva pessoas.
Financiamento: exclui financiamento e vínculos; preserva projetos.
Solicitação: exclui apenas o pedido, preservando o projeto.
Todas as exclusões na interface pedem confirmação.

5. TESTE MANUAL DO SISTEMA (USAR DADOS FICTÍCIOS)

Se os dados abaixo já existirem, reutilize os registros existentes ou
use um banco de teste. Não use CPF real de colegas sem autorização.

- Cadastrar Ana Silva, CPF de exemplo 52998224725, e-mail
  ana@exemplo.test, matrícula TESTE01, tipo docente.
- Cadastrar Bruno Santos, CPF de exemplo 11144477735, e-mail
  bruno@exemplo.test, matrícula TESTE02, tipo discente.
- Tentar CPF 1234567890 (10 números): deve rejeitar. Repetir o CPF da Ana: rejeitar.
- Criar projeto "Sistema acadêmico", descrição "Pesquisa", área
  Computação, início 2026-01-01, término 2026-12-31; Ana coordenadora.
  Bruno não deve aparecer como coordenador. Adicionar Bruno à equipe.
- Consultar projeto: status ATIVO. Editar o título e conferir a equipe.
- Consultar Bruno > Consultar projetos ativos: projeto aparece.
- Gerenciar equipe: editar a função, informar data de saída; consultar
  Bruno novamente: o projeto deixa de aparecer para ele.
- Tentar excluir esse projeto: deve bloquear inclusive vínculo encerrado.
- Tentar mudar Ana para discente: deve bloquear se ainda coordenar.
- Criar produção Artigo Teste, ano 2026, divulgação Congresso,
  projeto criado e Bruno autor. Tentar produção sem autor: rejeitar.
- Criar financiamento CAPES, Bolsa, 1500.00, vigência 2026-01-01 a
  2026-12-31, sem projeto. Consultar > Vincular projetos > selecionar.
- Criar solicitação CNPq, 5000.00, data 2026-01-01, projeto criado.
  Confirmar PENDENTE. Consultar > Atualizar status > APROVADA.
- Editar projeto para CONCLUIDO; não deve aparecer na consulta de ativos.
- Reiniciar servidor e conferir que dados continuam salvos.

6. CONSULTAS SQL E RELATÓRIO

Abrir consultas.sql no Workbench e executar o script.
Cada SELECT possui um comentário indicando o número da consulta.
1. Projetos coordenados por docente.
2. Equipe, funções, datas e situação dos vínculos.
3. Produções por projeto e autor.
4. Financiamentos por agência e projetos beneficiados.
5. Solicitações de financiamento por projeto.
6. Complementares: projetos ativos por participante, totalizadores e auditoria.
Use os Result Grids para tirar prints da seção 5 do relatório.
Não some os valores da consulta 04 (um recurso pode aparecer em várias
linhas). Use o totalizador, que conta cada financiamento uma única vez.
A consulta de auditoria deve retornar zero linhas em uma base consistente.

7. TESTES AUTOMATIZADOS

No terminal, na pasta do projeto: npm.cmd test
Os 29 testes unitários/de fluxo simulam Express e MySQL. Verificam
validações, parâmetros SQL, transações, rotas, exclusões e edição.
Não precisam do banco real e não comprovam a execução de DDL no MySQL.

Teste físico opcional (somente num banco SEPARADO):
- Criar cópia temporária de banco.sql e substituir todas as ocorrências
  de projetos_universitarios por sigpesq_teste. Executar no Workbench.
- Usar um banco sigpesq_teste vazio. No PowerShell, executar:
    $env:DB_NAME = 'sigpesq_teste'
    npm.cmd run test:mysql
    Remove-Item Env:DB_NAME
- O teste usa uma transação e rollback, e recusa o banco de trabalho.
  Verifica CPF, especialização, restrição de coordenador, mudança de
  tipo, vínculo aberto único e bloqueio de exclusão. Não reutilize a
  base de teste como banco de trabalho; IDs de teste podem ser consumidos.
- Se já usa uma variável DB_NAME no ambiente, restaure o valor original
  antes de executar npm.cmd start.

8. PRINCIPAIS ARQUIVOS

banco.sql                 Criação completa para instalação nova.
consultas.sql             Consultas numeradas do relatório.
server.js                API REST, regras de negócio, transações.
db.js                    Pool de conexões MySQL (mysql2 + dotenv).
validacao.js             Validação de entrada no servidor.
public/                  HTML, CSS e JavaScript do navegador.
public/app.js            Cadastro e edição de projetos/participantes.
public/consultas.js      Consulta, pesquisa, navegação e exclusões.
public/gerenciar.js      Equipe, ativos por pessoa, financiamento e status.
package.json             Dependências e comandos npm.
.env.example             Modelo sem senha real.
.gitignore               Impede versionar .env e node_modules.
test/cadastro.test.js    Testes simulados.
scripts/teste-mysql.js    Teste físico opcional em banco separado.
MODELO_LOGICO.md       Correspondência com o modelo do relatório.

9. ERROS COMUNS

npm.ps1 bloqueado: use npm.cmd install e npm.cmd start.
Cannot find module: execute npm.cmd install na pasta do package.json.
ENOENT package.json: abra a pasta correta no VS Code.
ECONNREFUSED: serviço MySQL desligado ou endereço/porta incorretos.
ER_ACCESS_DENIED_ERROR: confira usuário e senha no .env.
ER_BAD_DB_ERROR: execute banco.sql no Workbench.
Estrutura do banco incompleta / coluna desconhecida: confira o DB_NAME
e os resultados de banco.sql. Em uma instalação nova, execute o script
completo. Se já houver dados, faça backup antes de alterar a estrutura.
EADDRINUSE: outro servidor usa a porta 3000; feche o anterior ou mude PORT.
Página antiga: Ctrl+F5 e confira se o servidor está na pasta correta.
Se o SQL mostrar erro, pare e investigue antes de prosseguir. Não apague
nem recrie uma base que contenha dados importantes.

10. DECISÕES E LIMITES

As funcionalidades RF01–RF16 possuem implementação na aplicação local,
sujeita à validação final no MySQL real. O modelo físico utiliza IDs
inteiros e inclui as especializações Docente/Discente/Tecnico e os
campos de participação do modelo lógico.
As regras de especialização, formato de CPF e alteração de tipo são reforçadas
no banco. Autoria mínima e ausência de sobreposição de períodos são
validadas na API; comandos SQL manuais podem contornar regras de aplicação.
A consulta de auditoria ajuda a identificar inconsistências. Não há login,
controle de acesso por ator, auditoria de alterações de status nem aplicação
de valor parcial por projeto. O sistema é um protótipo local, não deve
ser publicado ou utilizado com dados pessoais reais sem proteção adequada.
