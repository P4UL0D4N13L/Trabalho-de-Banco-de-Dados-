# SIGPesq — compatibilização do modelo lógico

Base: páginas 17–22 do relatório, particularmente a figura da seção 4 (11 tabelas) e as regras RF01–RF16/RN01–RN06. 

## Correspondência física

| Relatório (modelo lógico) | MySQL | Chaves e observações |
|---|---|---|
| Participante | `participante` | PK `id`; CPF, matrícula e e-mail únicos; `tipo` mantido como discriminador |
| Docente | `docente` | PK/FK `participante_id` |
| Discente | `discente` | PK/FK `participante_id` |
| Tecnico | `tecnico` | PK/FK `participante_id` |
| Projeto | `projeto` | PK `id`; `coordenador_id` FK para docente e participante |
| Participacao | `projeto_participante` | PK (`projeto_id`, `participante_id`, `data_entrada`); `funcao`, `data_saida`; unicidade de vínculo aberto |
| Producao | `producao` | PK `id`; FK obrigatória `projeto_id` |
| Autoria | `producao_autor` | PK composta (`producao_id`, `participante_id`) |
| Financiamento | `financiamento` | PK `id` |
| ProjetoFinanciamento | `financiamento_projeto` | PK composta (`financiamento_id`, `projeto_id`) |
| SolicitacaoFinanciamento | `solicitacao` | PK `id`; FK obrigatória `projeto_id` |

As especializações são preenchidas por gatilhos quando o participante é cadastrado ou muda de tipo. O coordenador não pode deixar de ser docente enquanto coordena qualquer projeto. A coordenação é independente da participação na equipe. Um autor não precisa pertencer à equipe do projeto de origem (seção 2.3.6).

## Modelo físico — cardinalidades

```mermaid
erDiagram
    participante ||--o| docente : especializa
    participante ||--o| discente : especializa
    participante ||--o| tecnico : especializa
    docente ||--o{ projeto : coordena
    projeto ||--o{ projeto_participante : equipe
    participante ||--o{ projeto_participante : integra
    projeto ||--o{ producao : origina
    producao ||--|{ producao_autor : autoria
    participante ||--o{ producao_autor : autor
    financiamento ||--o{ financiamento_projeto : financia
    projeto ||--o{ financiamento_projeto : recebe
    projeto ||--o{ solicitacao : possui
```

A cardinalidade mínima da autoria é uma regra da aplicação (transação); a FK sozinha não impede criação manual de produção sem autores. Cada participante possui exatamente uma especialização no fluxo normal da aplicação. A manipulação direta das tabelas de especialização por SQL não é uma operação suportada pelo sistema.

## Decisões de implementação

- IDs utilizam `INT UNSIGNED AUTO_INCREMENT` nas entidades principais, em vez de `CHAR(10)` da figura. Não é uma cópia literal do diagrama; o grupo deve atualizar a figura física ou documentar esta correspondência no relatório.
- A figura da seção 4 define função e datas de participação, embora o texto 2.3.7.2 descreva somente vínculos atuais. A aplicação admite encerramento com data e remoção explícita, adotando os campos da figura. Qualquer vínculo existente impede excluir o projeto (2.3.7.3), inclusive encerrado.
- CPF: o formato de 11 números e a unicidade são obrigatórios; não se calculam os dígitos verificadores. Não se consulta a Receita Federal nem se valida a titularidade.
- Novos projetos e solicitações recebem status inicial ATIVO/PENDENTE pela API. Alterações posteriores podem ser feitas pelos controles de edição.
- Não foi acrescentado login ou autorização, fora do escopo de implementação local descrito anteriormente. Não se afirma controle de acesso por ator.
- O e-mail é validado por formato e unicidade; não foi imposta lista de domínios institucionais, pois o domínio da universidade fictícia não foi definido.
- O valor total do financiamento é do recurso, não de cada vínculo. Não foi inventado um rateio por projeto. A alteração de status de solicitação não cria financiamento nem histórico de transições, conforme modelo de estado atual.

## Rastreabilidade dos requisitos

| RF | Implementação |
|---|---|
| RF01 | POST /api/projetos e formulário |
| RF02 | PUT /api/projetos/:id e edição |
| RF03 | Consulta e pesquisa por texto nos dados do projeto |
| RF04 | Exclusão restrita por FK e mensagem de orientação |
| RF05 | POST /api/participantes |
| RF06 | Consulta e pesquisa por dados pessoais/institucionais |
| RF07 | PUT /api/participantes/:id |
| RF08 | GET /api/participantes/:id/projetos-ativos |
| RF09 | POST /api/financiamentos |
| RF10 | Cadastro ou PUT /api/financiamentos/:id/projetos |
| RF11 | POST /api/solicitacoes; PATCH para status |
| RF12 | Consulta de financiamentos e solicitações |
| RF13 | POST /api/producoes |
| RF14 | Projeto obrigatório no cadastro de produção |
| RF15 | Um ou mais autores obrigatórios na transação de cadastro |
| RF16 | Consulta e pesquisa de produções por dados, projeto ou autor |

A pesquisa da interface é textual, não apresenta todos os filtros como campos independentes. A cobertura acima é baseada no código e ainda requer testes manuais no MySQL real e na interface.
