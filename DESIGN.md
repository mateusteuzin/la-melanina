# La Melanina

## Direção

Preservar o estúdio em vinho, marrom e superfícies claras. O painel prioriza agenda, recebimentos e catálogo. A decoração de fim de ano acrescenta verde de pinheiro e dourado, sem substituir a marca.

## Sistema herdado e extensões

- O painel usa DM Sans e Newsreader, as mesmas famílias do site público. Os ajustes em app.css usam vinho #591b2b, marfim #faf7f4 e controles com área mínima de toque de 44px.
- Texto principal `--adm-ink: #3b302b`; secundário legível `--adm-readable: #65584f`; ação `--adm-brand: #653c35`; superfície `--adm-surface: #fffdfb`; borda `--adm-border: #eee8e2`.
- Novas listas: título 16px/600, valor 18px, corpo e metadados 14px/1.5. Indicadores móveis: valor 22px, rótulo 14px. Títulos de catálogo 18px.
- Espaço: 4, 8, 12, 16 (`--adm-space`), 20, 22px; controles com raio 7px (`--adm-radius`) e toque mínimo 44px (`--adm-touch`). Linhas com padding 16px e separador de 1px.
- Ícones Lucide 16, 18, 20px; alinhamento central em controles. Valores monetários tabulares e formato BRL, datas pt-BR.
- Natal: `--holiday-green: #234c3b`, `--holiday-gold: #f0d6a0`, texto #fffaf3; faixa com 14px/1.5. Neve decorativa branca, sem capturar eventos.
- Movimento: controles 150ms (`--adm-motion`), pressão .98; neve 12–18s linear, 24 partículas (12 no celular), desativada com preferência por movimento reduzido, ao ocultar a página ou pelo botão Pausar neve.

## Layout e comportamento

Enfeites natalinos: faixa compacta de 64px, limitada a 1200px; no celular 52px com tres enfeites. Lampadas CSS 6x10px, bolas acetinadas 26x28px (22x24px no celular), estrela vetorial 28px (24px no celular). Materiais dourados #a77b52/#c6984f/#926c36 e vinho #945a4b/#653c35/#3f211d. Gradientes de material preservam nitidez sem imagens raster. Faixa de texto em grid ate 600px: 20px/minmax(0,1fr)/auto, corpo e botao 14px, toque 44px. Ate 360px o botao passa para a segunda linha. Sem novas animacoes.

Financeiro vira uma coluna até 950px. Recebimentos em lista até 950px substituem a tabela. Valores a receber em lista com ação Receber. Até 700px os indicadores usam duas colunas e filtros/quebras não escondem conteúdo. Testar 320/390/768/1440/1920px e zoom 75/100/150%.

Cadastro de serviços preserva o identificador na edição; categoria é escolhida na criação e fica bloqueada depois, seguindo o banco. Serviços podem ser pausados. Adicionais são criados/editados sem apagar registros antigos. Salvar usa a conexão e autorização atuais. Não recriar ou popular tabelas existentes.

## Limites herdados

O CSS anterior usa vários textos entre 8 e 13px e cores secundárias claras. Melhorar as regiões afetadas, sem redesenhar telas alheias ao pedido. Nenhuma imagem ou fonte nova é necessária.

## Agenda do painel

O painel abre na agenda diária, no fuso de Fortaleza. O seletor mostra uma semana de domingo a sábado. Um ponto indica que há atendimento ativo. A busca aceita nome, telefone e serviço. O filtro permite consultar todas as reservas do mês ou apenas as que ainda têm saldo. Os valores e o histórico ficam na ficha de cada agendamento.

No celular, o menu inferior reúne Agenda, Clientes, Novo, Caixa e Mais. Em Mais ficam bloqueios, horários semanais, serviços, visão geral e saída. Toque na reserva para editar os dados, remarcar, receber ou consultar o histórico. O botão de salvar permanece acessível durante a rolagem. Alterações de situação que liberam a vaga pedem confirmação.

## Disponibilidade mensal no painel

A aba Ver mês consulta as vagas por serviço a partir de hoje. Selecionar uma data abre as vagas desse dia. Bloqueios de cabine e de bronze natural aparecem apenas na categoria correspondente. Desktop amplo: sete colunas; tablet: quatro; até 700px: duas colunas com data completa, estado e contagem. Os filtros são Todos, Com vagas, Quase cheios e Esgotados. Quase cheio significa 1 ou 2 opções livres. Contagem da cabine representa inícios possíveis, não capacidade de clientes. Cada dia é consultado pela RPC administrativa existente, até quatro pedidos simultâneos. Falhas nunca viram esgotamento. Consultas são refeitas quando mês, serviço, agenda, bloqueios ou horários mudam; atualizar manual permite tentar novamente. Nenhuma alteração no banco.
Tokens mensais: disponível #26583c sobre #f0f7f2, quase cheio #805116 sobre #fff6e9, esgotado #9c352b sobre #fff0ee. Tipos 14px corpo, 16px data/campo, 20px título (18px celular). Espaços 8/12/16/20/22px; raio 7px; controle mínimo 44px; células 100px (110px celular). Mesmos controles, foco e movimento do painel. Verificar 320/390/768/1440/1920px.
