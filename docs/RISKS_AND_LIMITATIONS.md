# Riscos e Limitações - Retoria

Este documento apresenta a análise de riscos técnicos e limitações funcionais do escopo atual da aplicação.

## Limitações do MVP (Escopo 1.0)
* **Sem Integração Automatizada**: Não há serviços de disparo de mensagens em segundo plano. Todo o agendamento requer que o cliente realize o fluxo de confirmação manual, clicando no botão para abrir o WhatsApp Web/App.
* **Agendamento não vinculativo**: Como não há barreira de pagamento integrado ou confirmação instantânea via API de calendário (ex: Google Calendar), os horários são reservados no Firestore, mas a confirmação oficial depende da conversa no WhatsApp.

## Riscos Técnicos Mapeados
* **Risco de Imagens de Hosts Proibidos**: No passado, presets de temas usavam links diretos de fotos de serviços de bancos de imagens como Unsplash ou Pexels. Se essas imagens fossem removidas ou o host alterasse as permissões, a página pública do profissional ficaria sem fundo ou quebraria visualmente.
  * **Mitigação**: Implementação de regra rígida de validação que remove imagens que não estejam hospedadas no próprio Firebase Storage do Retoria ou pasta `/` local.
* **Bloqueio de Execução de Testes de Regras**: O emulador do Firebase necessita de um ambiente JDK 21+ instalado na máquina de desenvolvimento para validação automatizada de regras locais. A ausência de Java compatível no ambiente local atrasa a homologação de segurança em tempo de desenvolvimento.
  * **Mitigação**: Planejar a migração ou instalação do JDK 21+ ou delegar a execução de `npm run test:rules` a uma esteira de integração contínua (CI).

## Riscos adicionados em 2026-10-21
* **Regras e app precisam subir juntos**: as notas do cliente dependem da regra `customerNotes`; sem publicar as regras, salvar notas falha com permissão negada.
* **Google Agenda**: eventos criados direto no Google bloqueiam a página pública, mas não aparecem no painel; refresh token de app OAuth em modo Teste expira e exige reconexão.
* **Cache local do painel**: o Firestore guarda no aparelho os dados do profissional (IndexedDB) e os mostra por instantes antes da resposta do servidor. Ações continuam validadas no servidor. Em aparelho compartilhado, os dados ficam salvos no navegador mesmo após sair da conta.
* **Região das funções**: rotas de API rodam em `iad1` (EUA). Avaliar `gru1` somente após confirmar o local do Firestore no console do Firebase.
* **Consulta de agendamentos sem senha**: na página pública, quem digitar o WhatsApp de um cliente vê data, horário, serviço e situação dos agendamentos dele com aquele profissional (LGPD). Mitigações: sem nome, telefone, valor ou observações; 10 consultas por IP a cada 10 minutos (limite em memória, por instância, ver SEC-010). Reforço possível: código de confirmação pelo WhatsApp.
* **Rotas novas sem teste automatizado**: editar, criar manual, cancelar e bloquear horário só têm verificação por build e leitura; exigem homologação manual.
* **Lembretes automáticos (F47)**: dependem da conta Meta do Retoria (token, pagamento, modelo aprovado). Token revogado, cartão recusado ou modelo pausado por baixa qualidade param os envios; a tela mostra "não foi entregue" por agendamento. O agendador do GitHub (07:00 e 12:00) pode atrasar minutos e é pausado após 60 dias sem commits no repositório. Telefones de clientes são enviados à Meta (LGPD: informar na política de privacidade).
* **Cancelar e remarcar sem senha (F48)**: na página pública, quem souber o WhatsApp de uma cliente pode cancelar ou remarcar o agendamento dela (ativo e a 12 h ou mais). Mitigações: o profissional recebe aviso e vê "Cancelado/Remarcado pela cliente" em Leads; 5 tentativas de cancelamento por IP a cada 10 minutos (limite em memória, por instância); nada é apagado. Reforço possível: código de confirmação pelo WhatsApp (depende da API da Meta).
* **Avisos push (F50)**: dependem de permissão por aparelho e do Firebase Cloud Messaging; no iPhone só funcionam com o app instalado na tela de início (iOS 16.4+). Não homologado em aparelho real.
* **Brindes (F51)**: a cliente é identificada pelo WhatsApp do agendamento. Se ela agendar com dois números diferentes no período, aparece duas vezes; agendamento sem telefone é agrupado pelo nome. O selo nos agendamentos é carregado uma vez por sessão do painel: uma entrega feita em outro aparelho só aparece ao reabrir a tela (a tentativa de entregar de novo é recusada pelo servidor).
* **Taxa de não comparecimento (F53)**: quem digitar o WhatsApp de uma cliente na página pública vê o primeiro nome e que existe taxa pendente (valor). A cliente fica bloqueada até a baixa manual; se o profissional esquecer de dar baixa, ela não consegue agendar pela página. Um mesmo número com cadastro em dois profissionais da equipe só é bloqueado no profissional onde faltou.
* **Cancelados na agenda (F53)**: cancelados de horário passado aparecem apagados na agenda e podem dividir o espaço com outro agendamento do mesmo horário (lado a lado).
* **Foto da arte sem login (F55, só Natália)**: qualquer visitante da página dela pode enviar uma imagem (até 5 MB, JPG/PNG/WEBP conferidos pela assinatura do arquivo) para o Storage. Mitigações: rota só funciona na conta com a novidade ligada; 6 envios por IP a cada 10 minutos e 60 por hora por profissional (limite em memória, por instância); nome aleatório de 32 caracteres. Fotos de agendamentos que não foram concluídos ficam no Storage (sem limpeza automática). Quem tiver o link vê a foto.
* **Quantidade por serviço (F55)**: o valor é recalculado no servidor (preço × quantidade, máximo do cadastro). Editar o agendamento no painel recalcula pelo preço do serviço sem a quantidade; conferir o valor depois de editar. "Agendar de novo" volta a quantidade para 1.
* **Cota diária do Firestore (19/12/2026)**: o projeto está no plano gratuito (Spark), com cerca de 50 mil leituras por dia. Em 18/12 a cota acabou (erro 429 "Quota exceeded") e a página pública e o painel ficaram fora nas duas contas até a virada da cota (~5h de Brasília). Correção F61 reduziu as leituras; a proteção definitiva é o plano Blaze (pago pelo uso, com a mesma cota grátis), a ser ativado pelo usuário. Ainda leem o histórico inteiro: Clientes, Faturamento e a lista de clientes da Agenda.

## Robô de agendamento pelo WhatsApp (27/12/2026)

* Usa o mesmo número da Michele (coexistência). Sem o campo `smb_message_echoes` assinado, o robô não sabe que ela respondeu pelo celular e pode responder às palavras-chave no meio da conversa.
* Cumprimentos curtos ("oi", "bom dia") chamam o menu, por decisão do usuário; quem só queria conversar precisa tocar em "Falar com a Michele".
* O pedido criado pelo robô passa pelas mesmas validações da página pública (antecedência de 2 h, horário livre, taxa pendente). Cada passo lê horários e agendamentos de até 30 dias, como a página.

## Faturamento do Firebase encerrado (28/12/2026)

* O Storage (`retoria-app.firebasestorage.app`) exige faturamento ativo. Com a conta de faturamento encerrada, nenhuma foto carrega (logo, capa, serviços). Firestore segue nos limites do plano grátis (risco de cota, ver 18/12).
