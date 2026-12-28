# Controle do Projeto - Retoria

Este documento é a fonte única de verdade para governança, acompanhamento e atualização do roadmap do projeto Retoria.

## Status Resumido do Projeto
* **Fase Atual**: Fase 0B encerrada com restrições (aplicação publicada, mas não homologada funcionalmente; teste real com conta autorizada não executado; comportamento deslogado não validado; logs de produção não revisados).
* **Marco Ativo**: **M0 — Estabilização da base** (Estado: Testado. Observação: Deploy concluído, teste pós-deploy ainda pendente).
* **Próxima Tarefa**: Executar homologação pós-deploy controlada do MVP Individual e registrar evidências no PROJECT_CONTROL.md.

---

## Escopo do Produto

### MVP Individual (Escopo Atual)
Focado no profissional autônomo individual que atende clientes de forma direta.
* Autenticação Dual-Auth (Portal Central, Área do Cliente e Painel do Profissional).
* Onboarding do profissional.
* Cadastro de Serviços do Profissional.
* Gerenciador de Horários (Disponibilização e Slots de Agenda).
* Página Pública de Agendamento (`/p/[slug]`) com fluxo de coleta de dados de contato e reserva de slots.
* Redirecionamento formatado para o WhatsApp com resumo do agendamento.
* Personalização de Temas (Presets, Cores, Fontes e Fundos seguros) e Preview Dinâmico.
* Sistema de Modais Acessíveis (`useAppModal`).

### Versão Equipe (Planejamento Futuro)
Suporte a clínicas, consultórios e salões com múltiplos profissionais integrados.
* Organizações (`organizations`) e Associação de profissionais (`memberships`).
* Gerenciamento de múltiplos provedores de serviço (`providers`).
* Convites para novos membros da equipe.
* Agenda multi-provider unificada e página pública multi-provider.
* Migração automatizada de contas individuais para organizações.

---

## Matriz Central de Funcionalidades

| ID | Área | Funcionalidade | Estado | Código | Testes | Homologação | Produção | Evidência | Bloqueador | Próxima ação |
| -- | ---- | -------------- | ------ | ------ | ------ | ----------- | -------- | --------- | ---------- | ------------ |
| F01 | Autenticação | Login profissional e cliente | Testado | Sim | Sim | Sim | Sim | `src/app/login/page.tsx`, `src/app/providers.tsx` | Nenhum | Manter e monitorar |
| F02 | Dual-Auth | Portais separados prof/cliente | Testado | Sim | Sim | Sim | Sim | `src/app/portal/page.tsx`, `scripts/test-rules.mjs` | Nenhum | Manter |
| F03 | Perfil | Dados do profissional e slug | Testado | Sim | Sim | Sim | Sim | `src/app/dashboard/profile/page.tsx` | Nenhum | Manter |
| F04 | Onboarding | Fluxo inicial profissional | Implementado | Sim | Não | Sim | Sim | `src/app/professional/onboarding/page.tsx` | Nenhum | Criar testes de fluxo |
| F05 | Serviços | CRUD de serviços ativos | Testado | Sim | Sim | Sim | Sim | `src/app/dashboard/services/page.tsx` | Nenhum | Manter |
| F06 | Slots | Geração e visualização de slots | Testado | Sim | Sim | Sim | Sim | `src/app/dashboard/slots/page.tsx` | Nenhum | Manter |
| F07 | Página Pública | Agendamento `/p/[slug]` | Testado | Sim | Sim | Sim | Sim | `src/app/p/[slug]/page.tsx`, `PublicBookingExperience.tsx` | Nenhum | Manter |
| F08 | WhatsApp | Links formatados de contato | Testado | Sim | Sim | Sim | Sim | `src/lib/whatsapp.ts`, `PublicBookingExperience.tsx` | Nenhum | Manter |
| F09 | Temas | Presets visuais e customização | Testado | Implementado | 13/13 aprovados | Não testada | Sim | `src/lib/themePresetCatalog.ts`, `scripts/test-themes.ts`, `npm run test:themes — 13/13` | Nenhum | Homologação pós-deploy |
| F10 | Modais | Sistema de modais `useAppModal` | Testado | Implementado | Revisão manual local | Não testada | Sim | `src/components/ModalProvider.tsx`, `revisão de acessibilidade local` | Nenhum | Homologação pós-deploy |
| F11 | Firestore Rules | Segurança do Firestore | Testado | Sim | 53/53 aprovados | Sim | Sim | `firestore.rules`, `npm run test:rules — 53/53 com Microsoft OpenJDK 21.0.11` | Nenhum | Manter |
| F12 | Storage Rules | Segurança do Storage | Testado | Sim | Sim | Sim | Sim | `storage.rules`, `scripts/test-rules.mjs` | Nenhum | Manter |
| F13 | Deploy | Deploy automático | Implementado | Sim | `npm run build` | Não testada | Publicado | Vercel Git integration, commit `b2aea7e` | Nenhum | Homologação pós-deploy |
| F15 | Agenda | Edição e criação manual de agendamento via Admin SDK (slotBookings, valorTotal) | Implementado | Sim | Build; sem teste automatizado das rotas | Não testada | Não | `leads/route.ts`, `leads/[leadId]/edit/route.ts`, commit `99bcaeb` | Deploy + teste manual | Homologar editar/criar no painel |
| F16 | Agenda | Lixeira cancela e libera horário; reativação direta de Cancelado/Perdido bloqueada | Implementado | Sim | Build | Não testada | Não | `dashboard/page.tsx`, `status/route.ts`, commit `2369dd8` | Deploy + teste manual | Homologar |
| F17 | Agenda | Bloquear/reativar horário livre (campo `bloqueadoManual`) | Implementado | Sim | Build | Não testada | Não | `dashboard/slots/page.tsx`, commit `f597dca` | Deploy + teste manual | Homologar |
| F18 | Clientes | Notas privadas do cliente (`customerNotes`) | Testado (regras) / Implementado (UI) | Sim | `test:rules` 81/81 | Não testada | Não | `firestore.rules`, `clientes/page.tsx`, commit `a78228a` | Deploy das regras do Firestore | Publicar regras e homologar |
| F19 | Agenda | Ações no cartão (status, Conversar, Reagendar, Cancelar) e Mover por toque/arrastar na visão diária | Implementado | Sim | Build | Não testada | Não | `LeadCardActions.tsx`, `dashboard/slots/page.tsx`, commit `75826cb` | Teste manual (arrastar só funciona com mouse; no celular usar Mover) | Homologar |
| F20 | Agenda | Aba Agenda Atual primeiro/padrão; métricas e card Google no fim; aviso de reconexão no topo | Implementado | Sim | Build | Não testada | Não | `dashboard/slots/page.tsx`, commit `75826cb` | Teste manual | Homologar |
| F21 | Página Pública | Data desejada na mensagem de "Pedir outras opções de horário" | Implementado | Sim | Build | Não testada | Não | `PublicBookingExperience.tsx`, commit `d13e7cc` | Teste manual | Homologar |
| F22 | Financeiro | Preenchimento de valorTotal em agendamentos antigos (rota backfill-values) | Implementado | Sim | Build | Não testada | Não | `backfill-values/route.ts`, commit `aad1c9c` | Teste manual; usa preço atual do serviço | Homologar |
| F23 | Página Pública | Antecedência mínima de 2h para o cliente agendar (lista, seleção e API) | Implementado | Sim | Build; verificação da regra por script (08:00 → só 10:00+) | Não testada | Não | `timezone.ts` (`PUBLIC_MIN_LEAD_MINUTES`), `bookings/create`, `next-slots`, `PublicBookingExperience.tsx` | Teste manual | Homologar |
| F24 | Página Pública | Faixas alternadas em "Horários livres por dia": linha da data com tom da cor principal, linha dos horários neutra | Testado | Sim | `test:slot-stripes` 9/9; build aprovado | Não testada | Sim | `src/lib/slotDayStripes.ts`, `PublicBookingExperience.tsx` | Nenhum | Homologação pós-deploy |
| F25 | Agenda | Visões Dia/Semana em grade estilo Google Agenda: blocos pela duração, linha da hora atual, pinça (e Ctrl+roda / botões −/+) para ajustar as horas, painel inferior de detalhes | Testado (lógica) | Sim | `test:time-grid` 26/26; build aprovado | Não testada | Não | `src/lib/timeGrid.ts`, `TimeGridCalendar.tsx`, `dashboard/slots/page.tsx` | Gesto de pinça só verificável em aparelho real | Homologar no celular |
| F26 | Agenda | Deslizar para o lado troca de dia/semana/mês | Testado (lógica) | Sim | `test:time-grid` (detectSwipe) | Não testada | Não | `timeGrid.ts` (`detectSwipe`), `dashboard/slots/page.tsx` | Teste em aparelho real | Homologar no celular |
| F27 | Agenda | Duplicar agendamento (abre novo agendamento manual com cliente, serviço, duração e observação copiados) | Implementado | Sim | Build | Não testada | Não | `dashboard/slots/page.tsx` (`handleDuplicateLead`) | Teste manual | Homologar |
| F28 | Clientes | Agendamento manual grava o cliente em `customers`; preenchimento automático inclui clientes de agendamentos anteriores | Testado (lógica) / Implementado (rota) | Sim | `test:time-grid` (mergeCustomerSuggestions); build | Não testada | Não | `api/professionals/[professionalId]/leads/route.ts`, `src/lib/customerSuggestions.ts` | Teste manual (rota usa Admin SDK; regras inalteradas) | Homologar |
| F29 | Agenda | Tela Horários só com as abas e o calendário; resumo de horários e Google Agenda na nova tela "Resumo da Agenda" (`/dashboard/resumo`); navegação para meses/semanas/dias anteriores; grade sem cabeçalho fixo nem botões −/+ | Implementado | Sim | Build | Não testada | Não | `dashboard/slots/page.tsx`, `dashboard/resumo/page.tsx`, `TimeGridCalendar.tsx`, callback do Google → `/dashboard/resumo` | Teste manual | Homologar |
| F30 | Painel | Zoom da página desativado no painel (viewport + bloqueio de gestos do Safari); pinça só na grade da agenda | Implementado | Sim | Build; viewport conferido no HTML local | Não testada | Não | `dashboard/layout.tsx` (servidor), `DashboardShell.tsx` | Teste em aparelho; afeta acessibilidade (zoom) | Usuário avalia |
| F31 | Clientes | Editar cadastro (nome/telefone); atualiza agendamentos do cliente e move as notas ao trocar telefone | Testado (validação) / Implementado (rota) | Sim | `test:customer-edit` 10/10; build | Não testada | Não | `api/professionals/[professionalId]/customers/route.ts`, `src/lib/customerEdit.ts`, `clientes/page.tsx` | Teste manual; eventos do Google Agenda não são renomeados | Homologar |
| F32 | Painel | App instalável do administrador (manifesto, ícone Retoria, aviso de instalação) | Implementado | Sim | Build; manifesto e ícone conferidos localmente | Não testada | Não | `dashboard/layout.tsx`, `dashboard/manifest.webmanifest`, `dashboard/app-icon`, `InstallAppBanner.tsx` | Teste em aparelho | Homologar |
| F33 | Agenda | Horários: calendário no topo (largura da tela no celular) com barra compacta (período, setas, Hoje, Mês/Sem./Dia); abas e "+" flutuante (Novo agendamento) abaixo/fixo; Mês estilo Google Agenda mostrando só os agendamentos (nome do cliente na cor do status, "+N"); painel do horário centralizado na tela | Implementado | Sim | Build | Não testada | Não | `dashboard/slots/page.tsx`, `TimeGridCalendar.tsx` | Teste manual | Homologar |
| F34 | Financeiro | Tela Faturamento (`/dashboard/faturamento`): hoje (faturado, a receber, atendimentos), período Dia/Semana/Mês/Ano com navegação, realizado com variação vs. período anterior, atendimentos, ticket médio, a receber, clientes novos/recorrentes, cancelamentos, a confirmar; gráfico de evolução (realizado × previsto) com tabela; por serviço, origem, dia da semana, turno; top 5 clientes. Inclui equipe | Testado (cálculos) / Implementado (tela) | Sim | `test:revenue` 41/41; build | Não testada | Não | `src/lib/revenue.ts`, `dashboard/faturamento/page.tsx` | Teste manual com dados reais | Homologar |
| F35 | Leads | Resumo de faturamento (real, previsto, histórico 4 meses) removido da tela de Leads; menu reordenado (Horários, Faturamento, Leads, Lembretes, Clientes, Serviços, demais) | Implementado | Sim | Build | Não testada | Não | `leads/page.tsx`, `DashboardShell.tsx` | Teste manual | Homologar |
| F36 | Página Pública | Avisos do passo de dados (pré-agendamento, cadastro encontrado) com texto do tema sobre tom leve da cor principal, no lugar de amarelo/verde | Implementado | Sim | Build | Não testada | Não | `PublicBookingExperience.tsx` | Teste manual | Homologar |
| F37 | Agenda | Barra do calendário com título curto no celular (ex.: "Qua, 04/11") para a data caber na mesma faixa | Implementado | Sim | Build | Não testada | Não | `dashboard/slots/page.tsx` | Teste manual | Homologar |
| F38 | Agenda | Bloquear o dia todo / Liberar o dia na visão Dia (transação: só horários ainda livres e futuros; agendamentos intactos) | Implementado | Sim | Build | Não testada | Não | `dashboard/slots/page.tsx` (`handleToggleWholeDay`) | Teste manual | Homologar |
| F39 | Clientes | Total de clientes cadastrados; resumo clicável (Cadastrados, Novos no mês, Ativos, Sem retorno 60+ dias, Com horário) que filtra a lista; ordenação; selos Novo / Próximo / Sem retorno; WhatsApp com convite para quem sumiu | Testado (classificação) / Implementado (tela) | Sim | `test:customer-stats` 14/14; build | Não testada | Não | `src/lib/customerStats.ts`, `clientes/page.tsx` | Teste manual | Homologar |
| F40 | Página Pública | Ao escolher um serviço, a tela desce até o resumo e o botão "Escolher Data & Horário" | Implementado | Sim | Build | Não testada | Não | `PublicBookingExperience.tsx` | Teste manual | Homologar |
| F41 | Página Pública | "Não encontrou o dia ou horário": campo de data corrigido (saía da caixa no iPhone) e novo campo de horário desejado, de hora em hora (06:00–21:00), enviado na mensagem do WhatsApp; marcador `{horario}` na mensagem do perfil | Testado (mensagem) / Implementado (tela) | Sim | `test:other-times` 9/9; build | Não testada | Não | `src/lib/otherTimesMessage.ts`, `PublicBookingExperience.tsx`, `profile/page.tsx` | Teste manual no iPhone | Homologar |
| F42 | Financeiro | Correção única pedida pelo usuário: agendamentos a partir de 01/11/2026 passam a ter o valor do preço atual dos serviços. Roda sozinha ao abrir o painel, uma vez por profissional (marca `migracoes.precoAtual_2026_11_01` no perfil), guardando o valor antigo em `valorAnterior` | Testado (cálculo) / Implementado (rota) | Sim | `test:repricing` 11/11; build | Não testada | Não | `src/lib/repricing.ts`, `api/professionals/[professionalId]/reprice-leads/route.ts`, `DashboardShell.tsx` | Executa só após publicar e abrir o painel; cada membro da equipe corrige os próprios agendamentos ao abrir o painel | Conferir valores em Faturamento após publicar |
| F43 | Geral | Datas no horário de Brasília onde ainda se usava UTC (`toISOString`): Leads (Hoje/Semana/Mês, Atendidos no mês), Gerador Automático (dia/hora inicial e intervalo), data padrão do agendamento manual e do horário avulso, área do cliente (próximos/passados), admin (datas de expiração) | Testado | Sim | `test:timezone` 12/12 (simula 23h30 e virada de mês); build | Não testada | Não | `leads/page.tsx`, `slots/page.tsx`, `customer/appointments/page.tsx`, `admin/page.tsx` | Nenhum | Conferir Leads depois das 21h |
| F44 | Geral | Desempenho: cache local do Firestore no painel (página pública sem cache), perfil exibido da cópia local, agenda não espera a consulta da equipe, horários só do mês atual em diante, página pública baixa só a janela de agendamento, calendário memorizado, desfoque removido, animação da agenda mais curta, limpeza de horários uma vez por sessão, branding com `cache()` | Implementado | Sim | Build; carregamento sem login conferido com `next start` | Não testada | Não | `firebase.ts`, `providers.tsx`, `DashboardShell.tsx`, `slots/page.tsx`, `p/[slug]/page.tsx`, `appBranding.ts` | Ganho só mensurável logado no aparelho real | Homologar no celular |
| F45 | Página Pública | Botão "Consultar meus agendamentos": busca pelo WhatsApp e mostra próximos e já realizados (estabelecimento e equipe). Resposta mínima: data, horário, serviço, situação | Testado (separação e dados expostos) / Implementado (rota e tela) | Sim | `test:customer-appointments` 15/15; build | Não testada | Não | `src/lib/customerAppointments.ts`, `api/p/[slug]/appointments/route.ts`, `AppointmentLookup.tsx` | Sem senha: ver RISKS_AND_LIMITATIONS | Homologar com número real |
| F46 | Financeiro | Custos e Materiais (`/dashboard/custos`, abaixo de Faturamento no menu): itens cadastrados com preço atual e marca de gasto fixo mensal; lançamentos por mês (compra/conta com data, quantidade, valor; atualiza o preço do item); "Lançar contas fixas"; resumo do mês e por categoria. Faturamento mostra Lucro do período (realizado − custos, margem) e Custos por categoria | Testado (cálculos) / Implementado (rotas e telas) | Sim | `test:costs` 21/21; build | Não testada | Não | `src/lib/costs.ts`, `src/lib/apiOwner.ts`, `api/professionals/[id]/materials`, `api/professionals/[id]/expenses`, `dashboard/custos/page.tsx`, `faturamento/page.tsx` | Gravação via Admin SDK (sem regra nova no Firestore); custos são do perfil logado, faturamento soma a equipe | Homologar com lançamentos reais |
| F47 | Lembretes | Só na conta da Michele (`lembretesAutomaticos`, 14/12/2026). Lembrete automático pelo WhatsApp (API oficial da Meta): por profissional, liga/desliga, serviços excluídos, teste para o próprio WhatsApp. Envio fixo às 12:00 da véspera; quem for confirmado depois recebe às 07:00 do dia. Agendador 2x/dia (GitHub Actions → `/api/cron/reminders`); botões Confirmar/Remarcar com resposta automática; situação (enviado, entregue, lido, falhou, confirmou, pediu remarcar) na tela Lembretes | Testado (regras de envio) / Implementado (rotas, webhook, tela) / Bloqueado (conexão com a Meta) | Sim | `test:reminders` 29/29; build; rotas locais (401/403 sem senha, assinatura do webhook) | Não testada | Não | `src/lib/reminders.ts`, `src/lib/whatsappCloud.ts`, `api/cron/reminders`, `api/whatsapp/webhook`, `api/professionals/[id]/reminder-settings`, `lembretes/ReminderSettingsCard.tsx`, `.github/workflows/lembretes-whatsapp.yml`, `docs/WHATSAPP_LEMBRETES.md` | BLOQUEADO até conta Meta, número, modelo aprovado, variáveis no Vercel e secrets no GitHub (responsável: administrador do Retoria) | Conectar e homologar com número real |
| F48 | Página Pública | Cliente cancela e remarca sozinha em "Consultar meus agendamentos", com 12 h ou mais de antecedência. Cancelar libera o horário; remarcar cancela o antigo e cria o novo na mesma transação. Profissional recebe aviso e vê "Cancelado/Remarcado pela cliente" em Leads | Testado (regra das 12 h e dados expostos) / Implementado (rotas e telas) | Sim | `test:customer-appointments` 25/25; build | Não testada | Não | `src/lib/customerAppointments.ts`, `src/lib/customerSelfService.ts`, `api/p/[slug]/appointments/cancel`, `api/bookings/create` (`remarcarDe`), `AppointmentLookup.tsx`, `PublicBookingExperience.tsx`, `leads/page.tsx` | Sem senha: quem souber o WhatsApp da cliente pode cancelar (ver RISKS). Numeração F47 reservada para o branch `feat/lembretes-automaticos` | Homologar com número real, inclusive com equipe |
| F49 | Página Pública | "Agendar de novo": nos agendamentos anteriores da consulta, um toque marca os mesmos serviços (e o mesmo profissional da equipe), preenche o WhatsApp e leva para data e horário | Implementado | Sim | Build | Não testada | Não | `AppointmentLookup.tsx`, `PublicBookingExperience.tsx` | Serviço desativado: avisa e pede nova escolha | Homologar |
| F50 | Leads | Avisos de agendamento no celular corrigidos (envio era cortado antes de sair; ícone inexistente; aviso duplicado) e cartão "Avisos de agendamento" em Leads: ligar/desligar por aparelho e aviso de teste. Avisos também em cancelamento e remarcação pela cliente. Confirmação continua manual (pedido entra como Novo), por decisão do usuário | Implementado | Sim | Build | Não testada | Não | `src/lib/sendPush.ts`, `public/firebase-messaging-sw.js`, `src/lib/fcm.ts`, `src/hooks/usePushNotification.ts`, `BookingAlertsCard.tsx`, `api/professionals/[id]/push-test`, `api/bookings/create` | Não testado em aparelho real; no iPhone exige app instalado na tela de início (iOS 16.4+) | Homologar em Android e iPhone |
| F51 | Clientes | Brindes (`/dashboard/brindes`, abaixo de Clientes no menu): campanha com nome e período; lista automática das clientes com agendamento ativo ou atendido no período (marcado pelo profissional ou pela página pública, inclusive equipe), juntando por WhatsApp; aba "Por dia" (atendimentos do dia, brindes a entregar, "1ª de 2 vindas"), aba "Todas as clientes" (busca, só quem falta); entregar e desfazer; um brinde por cliente garantido no banco. Selo do brinde nos agendamentos em Horários, Leads e Lembretes | Testado (regras) / Implementado (rotas e telas) | Sim | `test:gifts` 27/27; build | Não testada | Não | `src/lib/gifts.ts`, `src/lib/giftsServer.ts`, `api/professionals/[id]/gifts`, `dashboard/brindes/page.tsx`, `hooks/useGiftBadges.ts`, `components/GiftBadge.tsx`, `LeadCardActions.tsx`, `leads/page.tsx`, `lembretes/page.tsx`, `DashboardShell.tsx` | Gravação via Admin SDK (padrão do ADR 3; sem regra nova). Cliente que troca de telefone no período conta como outra pessoa | Homologar com agendamentos reais de dezembro |
| F52 | Página Pública | Animações: transição deslizante entre etapas (direção conforme avança/volta), itens em cascata (profissionais, serviços, dias, horários), barra de progresso das etapas, "pulo" e check ao selecionar serviço/horário, resumo fixo no rodapé com total e botão ao escolher serviço (substitui a rolagem automática), esqueleto ao buscar horários, confirmação com check desenhado e confete. Só CSS, sem biblioteca; desligadas com "reduzir movimento" | Implementado | Sim | Build; demonstração local (celular 375px): etapas, resumo fixo, calendário, confirmação | Não testada | Não | `globals.css` (`.rt-*`), `PublicBookingExperience.tsx`, `PublicServiceCard.tsx` | Modo prévia do painel mantém o resumo dentro do cartão | Homologar no celular |
| F53 | Agenda | Status novos "Troca de serviço" (cliente veio, não entra no faturamento; conta como visita) e "Não compareceu". Cancelado/Perdido/Não compareceu: horário que já passou continua na agenda, apagado, com o motivo; antes do horário o painel pergunta "Liberar horário" ou "Manter na agenda" (`manterNaAgenda`, horário segue ocupado e pode reativar). Taxa de não comparecimento (padrão R$ 30, ligável e ajustável em Leads): ao marcar Perdido/Não compareceu a partir de 24/11/2026, a cliente fica com taxa pendente; na página pública vê o aviso com botão de comprovante pelo WhatsApp e não consegue agendar (servidor recusa, 402) até o profissional dar baixa ou dispensar em Leads | Testado (regras) / Implementado (rotas e telas) | Sim | `test:lead-status` 25/25, `test:revenue` 43/43; build | Não testada | Não | `src/lib/leadStatus.ts`, `src/lib/noShowFeeServer.ts`, rotas `status`, `edit`, `fee`, `leads`, `slots/cleanup`, `customer-lookup`, `bookings/create`, `ReleaseSlotDialog.tsx`, `NoShowFeeCard.tsx`, `LeadCardActions.tsx`, `leads/page.tsx`, `slots/page.tsx`, `PublicBookingExperience.tsx`, `revenue.ts`, `availability.ts` | Agendamentos antigos marcados Perdido não geram taxa (só os marcados depois da publicação) | Homologar com cliente real |
| F52 | Temas | Tema "Nude Rosé" (unhas: nude, rosé e bronze, fundo em degradê, Cormorant Garamond + Manrope) e sugestões de custos para unhas (esmalte em gel, lixas). Conta da Natália Coelho Unhas no mesmo sistema, com dados separados (guia em `docs/NATALIA_UNHAS.md`) | Testado (validação do tema) / Implementado | Sim | `test:themes` 13/13; build | Não testada | Não | `themePresetCatalog.ts`, `themeUtils.ts`, `custos/page.tsx`, merge `41ac209` | Conta da Natália ainda não criada (link de ativação gerado no `/admin`) | Publicar, gerar o link e homologar com a Natália |
| F54 | Serviços / Página Pública | Serviços adicionais: em Serviços, "É um serviço adicional" (não aparece na lista principal) e, no serviço principal, "Adicionais oferecidos com este serviço". Na página pública, ao escolher um principal com adicionais abre a janela "Quer incluir algum adicional?" (incluir, pular, alterar depois pelo atalho abaixo do cartão); tirar o principal leva os adicionais que só ele oferecia. Servidor recusa agendamento só com adicionais. Adicional não consome tempo (0 min no agendamento, nos próximos horários livres e no total da página; campo de duração escondido no cadastro) | Testado (lógica) / Implementado (telas) | Sim | `test:service-addons` 24/24; build | Não testada | Publicado | `src/lib/serviceAddons.ts`, `ServiceAddonsModal.tsx`, `PublicBookingExperience.tsx`, `dashboard/services/page.tsx`, `api/bookings/create` | Campos novos `adicional` e `adicionaisIds` nos serviços (regras inalteradas). Agendamento manual no painel lista adicionais como serviços comuns | Cadastrar adicionais e homologar na página da Natália |
| F55 | Serviços / Página Pública | Só na conta da Natália (`fotoArte`, `quantidadePorServico` em `accountFeatures`). **Cobrar por quantidade**: no cadastro, "Cobrar por quantidade", "Cobrado por" (padrão unha) e máximo (padrão 10); na página, "Quantas?" com − e + abaixo do serviço ou dentro da janela de adicionais; valor = preço × quantidade; nome gravado "Reposição de unha quebrada (3 unhas)". **Foto da arte**: no cadastro, "Pedir foto da arte"; na página, aviso "Arte Manual - Consulte as possibilidades. Envie uma foto da arte desejada." e envio opcional da foto (reduzida para 1600 px); a foto vai para o Storage pelo servidor e o link curto `/arte/{prof}/{id}` vai na mensagem do WhatsApp e em Leads ("Ver foto da arte") | Testado (lógica) / Implementado (telas e rotas) | Sim | `test:service-extras` 24/24; build | Não testada | Publicado | `src/lib/serviceExtras.ts`, `ServiceExtrasControls.tsx`, `ServiceAddonsModal.tsx`, `PublicBookingExperience.tsx`, `dashboard/services/page.tsx`, `api/bookings/art-photo`, `arte/[profId]/[fileId]`, `api/bookings/create`, `leads/page.tsx` | Envio de foto sem login (ver RISKS); gravação no Storage pelo Admin SDK não testada em produção. WhatsApp não aceita anexo por link: a foto vai como link | Publicar e homologar com a Natália |
| F56 | Página Pública | Só na conta da Michele (`salvarNaAgenda`). Depois de agendar, botão "Salvar na agenda do celular": iPhone/Mac baixam o `.ics` (rota `GET /api/calendar/ics`, com lembretes 1 dia e 2 horas antes); Android e outros abrem o Google Agenda preenchido. Título com serviços e nome do negócio; descrição com aviso de confirmação pelo WhatsApp e link da página | Testado (lógica) / Implementado (tela) | Sim | `test:calendar-event` 14/14; build; tela final conferida na pré-visualização (Android/Google) | Não testada | Publicado | `src/lib/calendarEvent.ts`, `api/calendar/ics`, `PublicBookingExperience.tsx` | Fuso fixo -03:00 (sem horário de verão). Não testado em iPhone real | Publicar e testar num iPhone e num Android |
| F57 | Clientes / Agenda | Só na conta da Michele (`abrirAgendamentoClientes`). Em Clientes, cada item do histórico de agendamentos vira link (seta à direita) para `/dashboard/slots?lead={id}`; a Agenda abre no dia do agendamento, em visão de dia, já com a tela "Alterar agendamento" aberta (data, horário, serviço, duração, status). Correção de 09/12: o `?lead=` passou a ser lido quando os agendamentos chegam (na troca de página o endereço novo ainda não existia na primeira renderização) e abre direto a edição em vez do painel. O `?lead=` sai do endereço depois de aberto | Testado (lógica) / Implementado (telas) | Sim | `test:agenda-link` 5/5; build | Não testada | Publicado | `src/lib/agendaLink.ts`, `dashboard/clientes/page.tsx`, `dashboard/slots/page.tsx` | Não verificado com login (painel exige conta) | Publicar e testar na conta da Michele |
| F58 | Agenda | Só na conta da Michele (`atenderTodos`). Na visão do dia, ao lado de "Bloquear dia todo", botão "Atender todos (N)": confirma com nomes e horários e marca como Atendido os agendamentos Novo, Em contato e Agendado cujo horário já começou. Cancelado, Perdido, Não compareceu, Troca de serviço e horários que ainda não chegaram não mudam. Usa a rota de status individual, 4 por vez; se alguma falhar, as outras seguem e a tela diz quais faltaram | Testado (lógica) / Implementado (tela) | Sim | `test:attend-all` 9/9; build | Não testada | Publicado | `src/lib/attendAll.ts`, `dashboard/slots/page.tsx` | Não há desfazer em lote: corrigir um por um. Só na própria agenda (não na de membro da equipe) | Publicar e testar na conta da Michele |
| F59 | Clientes | Só na conta da Michele (`excluirCliente`). Ao abrir uma cliente, botão "Excluir cliente": confirma mostrando quantos agendamentos serão apagados e quantos horários futuros voltam a ficar livres. Rota `DELETE /api/professionals/{id}/customers` (dona da conta): libera os horários ainda ocupados, remove o evento do Google, apaga agendamentos, índices de horário e da conta da cliente, cadastro, notas e números vinculados | Implementado | Sim | build; tipos; lint igual à `main` | Não testada | Publicado | `src/lib/customerDeleteServer.ts`, `api/professionals/[id]/customers`, `dashboard/clientes/page.tsx` | Não dá para desfazer. Some do faturamento também (decisão do usuário). Não testado com login nem em dados reais | Publicar e testar com uma cliente falsa na conta da Michele |
| F60 | Página Pública | Só na conta da Michele (`validarTelefone`). O WhatsApp digitado é conferido antes de seguir (tela e servidor): DDD que existe no Brasil, celular de 11 dígitos começando com 9 (ou fixo de 10 dígitos começando de 2 a 5), sem números repetidos, em sequência ou em pares (99999-9999, 98765-4321, 12121212). Aceita o 55 na frente | Testado (lógica) / Implementado (tela) | Sim | `test:phone-check` 13/13; build; pré-visualização: DDD 23 e 99999-9999 recusados, número válido segue para a confirmação | Não testada | Publicado | `src/lib/phoneCheck.ts`, `api/bookings/create`, `PublicBookingExperience.tsx` | Não prova que o número existe (só com código pelo WhatsApp). Número estrangeiro é recusado | Publicar e testar na página da Michele |
| F61 | Desempenho / Firestore | Correção para todas as contas (não muda tela nem uso). Em 18/12 a cota diária grátis do Firestore acabou e o app ficou fora. Reduções: (1) `/api/next-slots` com cache de 1 min na Vercel (a cada troca de serviço lia horários e agendamentos de 30 dias); (2) Agenda carrega agendamentos só da grade do mês anterior em diante e amplia ao voltar no calendário; agendamento antigo aberto por Clientes é buscado sozinho; (3) Leads: métricas leem os abertos e os do mês, não todos os Atendido; (4) limpeza de horários uma vez por dia por aparelho (era por sessão) e apaga índices de agendamentos passados | Testado (lógica) / Implementado | Sim | `test:agenda-window` 9/9; build | Não testada | Publicado | `api/next-slots`, `dashboard/slots/page.tsx`, `dashboard/leads/page.tsx`, `slots/cleanup`, `src/lib/agendaWindow.ts` | Sugestão de horário pode ficar até 2 min atrasada (o agendamento confere de novo). Não medido em produção (cota esgotada) | Publicar, ativar Blaze e acompanhar o uso no console do Firebase |
| F14 | Organizações | Controle multi-provider/equipes | Planejado | Não | Não | Não | Não | Roadmap apenas | Suspenso | Não implementar nesta etapa |

---

## Marcos do Produto

| Marco | Estado | Critérios de Entrada | Critérios de Saída | Bloqueadores | Evidências |
| ----- | ------ | -------------------- | ------------------ | ------------ | ---------- |
| **M0 — Estabilização** | Testado | Temas e modais base integrados | Build Next.js com sucesso, testes de temas e regras passando, modais refinados | Deploy concluído, teste pós-deploy ainda pendente | Commit `b2aea7e`, build limpo, `test:rules` passing |
| **M1 — MVP Individual**| Em desenvolvimento | Estabilização (M0) concluída | Todas as áreas individuais homologadas e sem pendências visuais ou de segurança | Homologação pós-deploy pendente | Rota `/dashboard/personalization` e `/p/[slug]` ativas |
| **M2 — Piloto Interno** | Não iniciado | MVP Individual (M1) concluído | Gate A (Piloto Interno) aprovado com zero erros críticos em teste de simulação | M1 não concluído | Checklist Gate A |
| **M3 — Piloto Acompanhado**| Não iniciado | Piloto Interno (M2) concluído | 3 a 5 profissionais reais rodando por 15 dias sem bugs de agendamento | M2 não concluído | Relatório do piloto |
| **M4 — Beta Individual** | Não iniciado | Piloto Acompanhado (M3) concluído | Liberação da cobrança individual integrada e primeiros assinantes pagantes | M3 não concluído | Integração gateway |
| **M5 — Organizações** | Planejado | Sucesso do MVP Individual | Arquitetura multi-provider documentada e schemas de dados aprovados | M4 não concluído | Documentos de design |
| **M6 — Piloto Equipe** | Planejado | M5 concluído | Um ou dois estabelecimentos parceiros rodando em homologação | M5 não concluído | Relatório do piloto equipe |
| **M7 — Prod. Ampliada** | Planejado | Piloto Equipe (M6) concluído | Cobrança equipe ativa, suporte estruturado, monitoramento 24/7 | M6 não concluído | Integração de cobrança de equipe |

---

## Riscos e Mitigações Ativas
1. **Quebra de imagens de fundo**: Presets de temas dependentes de URLs externas de terceiros.
   * *Mitigação*: Validação restrita em `validateThemeConfig` aceitando apenas caminhos locais (`/`) ou imagens do Storage do projeto Retoria.
2. **Segurança de Dados**: Acesso ou modificação cruzada de dados (leads, slots) entre profissionais.
   * *Mitigação*: Firestore Rules estrito validando que o `request.auth.uid` é idêntico ao ID do documento de destino, validado por 53 casos de teste automatizados em `test-rules.mjs`.

---

## Histórico de Verificações

## Verificação 2026-06-23

* **Branch**: main
* **Commit local**: b2aea7e
* **Commit remoto**: b2aea7e
* **Commit publicado**: b2aea7e
* **Git status**: Workspace sem alterações pendentes no código funcional do produto, mas com alterações documentais e de governança ainda não versionadas.
* **Java**: Microsoft OpenJDK 21.0.11
* **Build**: Aprovado
* **Testes de temas**: Aprovado (13/13)
* **Testes de regras**: Aprovado (53/53)
* **Teste manual**: Aprovado (homologado fluxo de temas e modais localmente)
* **Ambiente**: Desenvolvimento local e Vercel Produção
* **Plataforma de deploy**: Vercel (Git Integration)
* **Deploy**: Aprovado
* **URL**: [https://retoria.vercel.app/](https://retoria.vercel.app/)
* **Resultado**: Estabilização da base (M0) testada (deploy concluído, teste pós-deploy ainda pendente).
* **Gate**: Gate A: GO, Gate B: NO-GO
* **Bloqueadores**: Homologação pós-deploy das jornadas críticas ainda não executada.
* **Próxima ação**: Executar homologação pós-deploy controlada do MVP Individual e registrar evidências no PROJECT_CONTROL.md.

## Verificação 2026-10-21

* **Branch**: main (4 commits locais à frente de origin/main, sem push)
* **Commits**: `99bcaeb`, `2369dd8`, `f597dca`, `a78228a`
* **Build**: Aprovado (`npm run build`)
* **Testes de temas**: Aprovado (13/13)
* **Testes de regras**: Aprovado (81/81, inclui 5 testes novos: escrita em slotBookings negada e 4 de customerNotes)
* **Teste manual**: Não executado (rotas e telas novas sem teste no painel)
* **Deploy**: Não realizado. As regras do Firestore (customerNotes) precisam ser publicadas junto com o app.
* **Divergência**: docs citavam 53/53 e 73/73 em test:rules e não listavam Google Agenda, Clientes e Lembretes.
* **Pendências investigadas, não implementadas**: Google Agenda (sincronização é app→Google e bloqueio de horários públicos; eventos criados direto no Google não aparecem na agenda do painel; token em modo Teste do OAuth pode expirar), data/horário desejado na página pública.
* **Próxima ação**: deploy controlado (app + regras), homologação manual e decisão sobre Google e data desejada.

## Verificação 2026-10-21 (2)

* **Commits locais (sem push)**: `75826cb`, `d13e7cc`, `aad1c9c`
* **Build**: Aprovado. Regras do Firestore inalteradas nesta rodada.
* **Teste manual**: Não executado.
* **Riscos**: arrastar e soltar não funciona em toque (mitigado com o botão Mover); backfill usa o preço atual do serviço, não o da data do atendimento, e marca `valorOrigem`.

## Verificação 2026-10-30

* **Branch**: `feat/painel-horarios-agendar` (sem push)
* **Alterações (Implementado)**: botão "Agendar" no horário livre (abre o modal manual com data/horário preenchidos); sugestão de clientes cadastrados (nome/telefone) no modal; "Horários" como primeira tela e destino pós-login/onboarding/convite/portal/admin; dias atendidos marcados no calendário mensal.
* **Build**: Aprovado. **Testes de temas**: Aprovado (13/13).
* **Testes de regras**: NÃO concluído (emulador encerrado por timeout); regras inalteradas.
* **Teste manual**: Não executado.
* **Divergência**: nenhuma nova identificada nesta rodada.

## Verificação 2026-10-31

* **Branch**: `feat/faixas-data-horario` (sem push)
* **Alterações (Implementado)**: F24, faixas alternadas data/horário na lista de horários livres da página pública.
* **Build**: NÃO executado. **Testes**: `test:slot-stripes` criado e NÃO executado (a pedido do usuário, que fará o teste).
* **Regras do Firestore**: inalteradas.
* **Teste manual**: Não executado.
* **Próxima ação**: usuário executa `npm run test:slot-stripes` e `npm run build`, confere a tela; depois push e homologação pós-deploy.

## Verificação 2026-11-03

* **Branch**: `feat/faixas-data-horario` → merge em `main` para deploy (Vercel Git integration)
* **Node**: 26.13.0 (antes 14.21.3, incompatível; atualizado pelo usuário)
* **Build**: Aprovado (`npm run build`)
* **Testes de faixas**: Aprovado (`test:slot-stripes` 9/9). **Testes de temas**: Aprovado (13/13)
* **Testes de regras**: Não executados; regras do Firestore inalteradas.
* **Teste manual**: Não executado.
* **Teste pós-deploy em produção**: NÃO TESTADO
* **Próxima ação**: homologar as faixas na página pública real `/p/[slug]` com "Mostrar só os 3 próximos horários livres" ativo.

## Verificação 2026-11-03 (2)

* **Branch**: `feat/agenda-estilo-google` (a partir de `main` `9ed5f82`)
* **Backup prévio**: `Documentos/Retoria-backups/Retoria-2026-11-03` (cópia da pasta) e `Retoria-2026-11-03.bundle` (histórico Git, verificado com `git bundle verify`)
* **Alterações**: F25, F26, F27, F28.
* **TypeScript**: `tsc --noEmit` sem erros.
* **Lint**: arquivos novos sem problemas; `dashboard/slots/page.tsx` sem erros novos em relação à `main` (2 erros antigos de react-hooks a menos); `leads/route.ts` igual à `main` (9 `no-explicit-any` pré-existentes).
* **Testes**: `test:time-grid` 26/26, `test:slot-stripes` 9/9, `test:themes` 13/13. `test:rules` não executado (regras inalteradas).
* **Build**: Aprovado.
* **Teste manual**: Não executado. Gesto de pinça e deslizar não verificados em aparelho.
* **Divergência**: o agendamento manual não gravava o cliente em `customers` (só a rota pública gravava), por isso o preenchimento automático não encontrava clientes manuais.
* **Teste manual na prévia do Vercel** (branch `feat/agenda-estilo-google`, commit `e503a55`): aprovado pelo usuário em 2026-11-03.
* **Deploy**: merge em `main` e publicação pela integração do Vercel. Teste pós-deploy em produção: NÃO TESTADO.

## Verificação 2026-11-03 (3)

* **Branch**: `feat/painel-resumo-app` (a partir de `main` `7af0790`)
* **Backup prévio**: `Documentos/Retoria-backups/Retoria-2026-11-03-b.bundle` (verificado com `git bundle verify`)
* **Alterações**: F29, F30, F31, F32. O layout de `/dashboard` passou a ser de servidor (metadata/viewport); o antigo virou `components/DashboardShell.tsx`.
* **TypeScript**: sem erros. **Lint**: nenhum erro novo em relação à `main`.
* **Testes**: `test:customer-edit` 10/10, `test:time-grid` 26/26, `test:slot-stripes` 9/9, `test:themes` 13/13. `test:rules` não executado (regras inalteradas).
* **Build**: Aprovado. `next start` local: manifesto e ícone respondem; `/dashboard/*` com `user-scalable=no`; páginas fora do painel sem mudança.
* **Teste manual na prévia do Vercel** (branch `feat/painel-resumo-app`, commit `4bb016e`): aprovado pelo usuário em 2026-11-03.

## Verificação 2026-11-03 (4)

* **Branch**: `feat/agenda-mes-google` (a partir de `main` `8e6c693`), sem merge até autorização do usuário.
* **Alterações**: F33.
* **Divergência**: o painel do horário abria preso dentro do cartão do calendário (o `backdrop-blur` do cartão vira referência do `position: fixed`); agora é renderizado fora do cartão.
* **TypeScript**: sem erros. **Lint**: igual à `main`. **Build**: Aprovado.
* **Testes automatizados**: não executados nesta rodada, a pedido do usuário. **Teste manual**: Não executado.

## Verificação 2026-11-04

* **Branch**: `feat/faturamento` (a partir de `main` `8196207`), sem merge até autorização do usuário.
* **Backup prévio**: `Documentos/Retoria-backups/Retoria-2026-11-04.bundle` (verificado com `git bundle verify`).
* **Alterações**: F34, F35, F36, F37.
* **TypeScript**: sem erros. **Lint**: nenhum erro novo em relação à `main`.
* **Testes**: `test:revenue` 41/41, `test:customer-edit` 10/10, `test:time-grid` 26/26, `test:slot-stripes` 9/9, `test:themes` 13/13. `test:rules` não executado (regras inalteradas).
* **Build**: Aprovado. Cores dos gráficos validadas (daltonismo/contraste) em fundo claro e escuro.
* **Teste manual**: Não executado (tela de Faturamento não vista com dados reais).

## Verificação 2026-11-04 (2)

* **Branch**: `feat/bloquear-dia-clientes` (a partir de `main` `fdc48d8`), sem merge até autorização do usuário.
* **Alterações**: F38, F39.
* **TypeScript**: sem erros. **Lint**: nenhum erro novo em relação à `main`.
* **Testes**: `test:customer-stats` 14/14, `test:revenue` 41/41, `test:customer-edit` 10/10, `test:time-grid` 26/26, `test:slot-stripes` 9/9, `test:themes` 13/13. `test:rules` não executado (regras inalteradas).
* **Build**: Aprovado. **Teste manual**: Não executado.

## Verificação 2026-11-06

* **Branch**: `feat/agendamento-cliente-ajustes` (a partir de `main` `b82d340`), sem merge até autorização do usuário.
* **Alterações**: F40, F41.
* **TypeScript**: sem erros. **Lint**: nenhum erro novo em relação à `main`.
* **Testes**: `test:other-times` 9/9, `test:customer-stats` 14/14, `test:revenue` 41/41, `test:customer-edit` 10/10, `test:time-grid` 26/26, `test:slot-stripes` 9/9, `test:themes` 13/13. `test:rules` não executado (regras inalteradas).
* **Build**: Aprovado. **Teste manual**: Não executado (campo de data no iPhone só verificável no aparelho).

## Verificação 2026-11-06 (2)

* **Pasta do projeto**: `C:\Users\t31382\Projetos\Retoria` (movida para fora do OneDrive; `.next` travava com EPERM).
* **Branch**: `feat/atualizar-valores` (a partir de `main` `8776496`), sem merge até autorização do usuário.
* **Backup prévio**: `Documentos/Retoria-backups/Retoria-2026-11-06.bundle` (verificado).
* **Alterações**: F42. Nenhum dado foi alterado pelo agente nesta verificação; a correção roda sozinha quando o painel for aberto após a publicação (a pedido do usuário, sem botão nem tela).

## Verificação 2026-11-06 (3)

* **Branch**: `fix/fuso-brasilia` (a partir de `main` `b2f6695`), sem merge até autorização do usuário.
* **Backup prévio**: `Documentos/Retoria-backups/Retoria-2026-11-06-b.bundle` (verificado).
* **Divergência**: Leads, Gerador Automático, agendamento manual, área do cliente e admin calculavam "hoje" em UTC; entre 21h e 0h (Brasília) usavam o dia seguinte. Servidores do Vercel rodam em UTC (edge `gru1`).
* **Alterações**: F43.
* **TypeScript**: sem erros. **Lint**: igual à `main` nos arquivos alterados.
* **Testes**: `test:timezone` 12/12 (novo) e demais scripts aprovados. `test:rules` não executado (regras inalteradas).
* **Build**: Aprovado. **Teste manual**: Não executado.

## Verificação 2026-11-09

* **Branch**: `fix/desempenho` (a partir de `main` `897204e`), sem merge até autorização do usuário.
* **Backup prévio**: `Documentos/Retoria-backups/Retoria-2026-11-09.bundle` (verificado).
* **Medições em produção (sem login)**: páginas estáticas ~0,25 s (edge `gru1`); funções/API rodam em `iad1` (EUA), ~0,3–1,0 s, com partida a frio de até ~2,3 s. JavaScript da tela Horários: ~1,47 MB sem compressão (SDK do Firebase é o maior bloco, ~700 KB).
* **Causas tratadas**: F44.
* **Não alterado**: região das funções. Depende de saber o local do Firestore (dado não acessível daqui); mover sem isso pode piorar.
* **TypeScript**: sem erros. **Lint**: igual à `main` nos arquivos alterados.
* **Testes**: scripts `test:*` aprovados (exceto `test:rules`, não executado; regras inalteradas).
* **Build**: Aprovado. `next start` local: painel sem login redireciona para `/login` sem erro de cache.
* **Teste manual logado**: Não executado; ganho real ainda não medido.

## Verificação 2026-11-09 (2)

* **Branch**: `feat/consulta-agendamentos` (a partir de `main` `a76e063`), sem merge até autorização do usuário.
* **Backup prévio**: `Documentos/Retoria-backups/Retoria-2026-11-09-b.bundle` (verificado).
* **Alterações**: F45.
* **TypeScript**: sem erros. **Lint**: arquivos novos sem problemas; `PublicBookingExperience.tsx` igual à `main`.
* **Testes**: `test:customer-appointments` 15/15 (novo) e demais scripts aprovados. `test:rules` não executado (regras inalteradas; leitura via Admin SDK).
* **Build**: Aprovado. **Teste manual**: Não executado (rota depende das credenciais do servidor).

## Verificação 2026-11-10

* **Branch**: `feat/custos-materiais` (a partir de `main` `19e7b0b`), sem merge até autorização do usuário.
* **Backup prévio**: `Documentos/Retoria-backups/Retoria-2026-11-10.bundle` (verificado).
* **Alterações**: F46. Coleções novas `professionals/{id}/materials` e `professionals/{id}/expenses`, lidas e gravadas só por rotas do servidor (as regras do Firestore negam o navegador por padrão; nenhuma regra nova a publicar).
* **TypeScript**: sem erros. **Lint**: arquivos novos sem problemas; alterados iguais à `main`.
* **Testes**: `test:costs` 21/21 (novo) e demais scripts aprovados. `test:rules` não executado (regras inalteradas).
* **Build**: Aprovado. **Teste manual**: Não executado (exige login e credenciais do servidor).
* **TypeScript**: sem erros. **Lint**: arquivos alterados sem problemas.
* **Testes**: `test:repricing` 11/11 e demais scripts aprovados. `test:rules` não executado (regras inalteradas; escrita via Admin SDK).
* **Build**: Aprovado. **Teste manual**: Não executado.
* **Deploy**: merge em `main` e publicação pela integração do Vercel. Teste pós-deploy em produção: NÃO TESTADO.

## Verificação 2026-11-10 (2)

* **Branch**: `feat/lembretes-automaticos` (a partir de `main` `ec805af`), sem merge até autorização do usuário.
* **Backup prévio**: `Documentos/Retoria-backups/Retoria-2026-11-10-lembretes.bundle` (verificado).
* **Alterações**: F47. Campo novo `professionals/{id}.lembretesAuto` (gravado pela rota com validação); campos novos nos leads `lembreteAuto` e `confirmacaoCliente`; coleção `whatsappMessages` só do servidor. Nenhuma regra nova do Firestore.
* **TypeScript**: sem erros. **Lint**: arquivos novos sem problemas; `lembretes/page.tsx` com os 2 erros que já existiam na `main`.
* **Ajuste a pedido do usuário**: horário fixo (12:00 da véspera; 07:00 do dia para quem foi confirmado depois) no lugar das antecedências e janela configuráveis; agendador só às 07:00 e 12:00.
* **Testes**: `test:reminders` 29/29 (novo) e demais scripts aprovados. `test:rules` não executado (regras inalteradas).
* **Build**: Aprovado. **`next start` local**: cron 401 sem senha ou com senha errada; webhook verifica o token (200/403), aceita só POST assinado (200/401).
* **BLOQUEADO**: envio real. Causa: falta conectar a API oficial do WhatsApp (conta Meta, número, modelo `lembrete_agendamento` aprovado, variáveis no Vercel, secrets `CRON_SECRET`/`APP_URL` no GitHub). Impacto: sem isso a tela permite configurar, mas nada é enviado. Ação: seguir `docs/WHATSAPP_LEMBRETES.md`. Responsável sugerido: administrador do Retoria.
## Verificação 2026-11-12

* **Branch**: `feat/autoatendimento-cliente` (a partir de `main` `ec805af`), sem merge até autorização do usuário. Independente de `feat/lembretes-automaticos` (não publicado).
* **Backup prévio**: `Documentos/Retoria-backups/Retoria-2026-11-12.bundle` (verificado).
* **DIVERGÊNCIA IDENTIFICADA**: os avisos push (FCM) já existiam no código (`sendPush.ts`, `usePushNotification`, banner no painel) e não constavam na matriz. Tinham três defeitos: envio disparado sem aguardar (a função podia ser congelada antes de enviar), ícone `/icon-192.png` inexistente (404 em produção) e aviso duplicado no service worker. Corrigidos em F50.
* **Alterações**: F48, F49, F50. Campos novos nos leads: `canceladoPor: "cliente"`, `canceladoEm`, `remarcadoPara`, `remarcadoDe`. Nenhuma regra nova do Firestore.
* **TypeScript**: sem erros. **Lint**: arquivos novos sem problemas; alterados com a mesma contagem por regra da `main`.
* **Testes**: `test:customer-appointments` 25/25 (10 novos) e demais scripts aprovados. `test:rules` não executado (regras inalteradas).
* **Build**: Aprovado. **Teste manual**: Não executado (rotas dependem das credenciais do servidor; avisos dependem de aparelho real).
* **Ajuste a pedido do usuário**: confirmação automática removida antes de publicar; o pedido da página pública continua entrando como Novo.
* **Deploy**: merge em `main` (`294327a`) e publicação pela integração do Vercel (status success).
* **Pós-deploy em produção (sem login)**: `/`, `/dashboard/leads`, `/firebase-messaging-sw.js` e `/dashboard/app-icon` 200; `push-test` 401 sem login; cancelamento 400 com dados inválidos e 404 para página inexistente; `remarcarDe` inválido 400.
* **NÃO TESTADO em produção**: cancelar, remarcar e agendar de novo com agendamento real; avisos em aparelho real (Android e iPhone).

## Verificação 2026-11-13

* **Branch**: `feat/brindes` (a partir de `main` `ec6fef2`), sem merge até autorização do usuário.
* **Backup prévio**: `Documentos/Retoria-backups/Retoria-2026-11-13.bundle` (verificado).
* **Alterações**: F51. Coleções novas `professionals/{id}/giftCampaigns/{campanha}` e `.../deliveries/{chave da cliente}`, lidas e gravadas só por rotas do servidor (nenhuma regra nova do Firestore). O id da entrega é a chave da cliente (WhatsApp sem DDI; sem telefone, o nome), criada com `create()`: uma segunda entrega para a mesma cliente é recusada pelo banco (409).
* **TypeScript**: sem erros. **Lint**: arquivos novos sem problemas; alterados com a mesma contagem por regra da `main`.
* **Testes**: `test:gifts` 27/27 (novo) e demais scripts aprovados. `test:rules` não executado (regras inalteradas).
* **Build**: Aprovado. **Teste manual**: Não executado (exige login e credenciais do servidor).
* **Deploy**: merge em `main` (`b3c2367`) e publicação pela integração do Vercel (status success).
* **Pós-deploy em produção (sem login)**: `/`, `/dashboard/brindes`, `/dashboard/leads`, `/dashboard/lembretes` e `/dashboard/slots` 200; rotas `gifts` (lista, detalhe, entregar, desfazer) 401 sem login.
* **NÃO TESTADO em produção**: criar a campanha, entregar e desfazer com agendamentos reais; selo nos agendamentos.

## Verificação 2026-11-18

* **Branch**: `fix/cor-atendido` (a partir de `main` `fd50685`). Backup prévio: `Documentos/Retoria-backups/Retoria-2026-11-18.bundle` (verificado).
* **Alteração**: cor padrão de Atendido na agenda (Horários) de violeta `#8B5CF6` para dourado `#B45309`, a pedido do usuário (parecida com o azul de Agendado). Quem tinha salvo as cores com o violeta padrão também passa ao dourado; outra cor escolhida é mantida. Contraste do texto branco: 5,02:1.
* **TypeScript**: sem erros. **Lint**: igual à `main`. **Build**: Aprovado. **Teste manual**: Não executado.

## Verificação 2026-11-19

* **Branch**: `feat/natalia-unhas` (a partir de `main` `46eb022`). Backup prévio: tag `backup/antes-natalia-2026-11-19` e `Documentos/Retoria-backups/Retoria-2026-11-19-antes-natalia.bundle` (verificado).
* **Pedido**: novo agendamento para a Natália Coelho (unhas), sem misturar com a Michele. Decisão do usuário: mesmo sistema, conta própria (dados isolados por conta).
* **Alterações**: F52. Nenhuma regra nova do Firestore.
* **Testes**: `test:themes` 13/13; `test:rules` 81/81. **Build**: Aprovado. **Teste manual**: Não executado.
* **NÃO FEITO**: criação da conta da Natália (exige login de administrador em produção) e cadastro dos serviços.
* **Deploy**: merge em `main` (`41ac209`) e publicação pela integração do Vercel (status success).
* **Pós-deploy em produção (sem login)**: `/`, `/admin`, `/login`, `/dashboard/personalization` 200; `/api/admin/me` sem login responde `isAdmin: false`.
* **NÃO TESTADO em produção**: tema Nude Rosé aplicado numa conta real; ativação da conta da Natália.
* **Pendências do usuário**: criar login de administrador (Firebase + `ADMIN_UIDS` no Vercel + Redeploy). Decisão: o painel da Natália é ativado com um e-mail do usuário e depois o login passa para o e-mail dela (botão "Trocar e-mail de acesso" no `/admin`, a criar quando ele avisar).
* **Link de ativação da Natália**: o usuário não tem conta de administrador nem acesso ao projeto Firebase `retoria-app`. A pedido dele, publicada uma rota temporária (`/api/maintenance/license-token`, commit `6beb3d2`) protegida por chave secreta guardada só fora do repositório (no código, apenas o SHA-256). Sem chave: 404. Gerado um link (plano Individual, 365 dias, "Natália Coelho Unhas"), conferido em `/api/activate/<token>`. Rota removida em seguida.
* **Decisão do usuário**: ele ativa o painel da Natália com o e-mail dele; quando pedir, o login passa para o e-mail dela.
* **DIVERGÊNCIA IDENTIFICADA**: o primeiro acesso (`/professional/onboarding`) estava quebrado para contas novas desde a correção de segurança de junho: a tela gravava `professionalStatus`/`plan`/`trialEndsAt` pelo cliente, campos que as regras do Firestore bloqueiam ("Missing or insufficient permissions"). A Michele não foi afetada (cadastrada antes). F04 constava como homologado.
* **Correção**: nova rota `POST /api/professionals/[id]/onboarding` (Admin SDK, só o próprio dono): valida nome, link e telefone, recusa link já usado por outra conta, só passa de `onboarding` para `trial`, mantém o plano e as datas gravados na ativação e cria/atualiza `accounts/{uid}`. A tela passou a chamar essa rota. Regras do Firestore inalteradas.
* **Fora do escopo, registrado**: `/register` no modo profissional também grava esses campos pelo cliente e deve falhar do mesmo jeito (só abre com token na URL).
* **Deploy da correção**: `52b95aa` (Vercel success). **Homologado pelo usuário**: primeiro acesso da conta da Natália concluído em produção; página pública `/p/natalia-coelho-unhas` no ar.

## Verificação 2026-11-24

* **Branch**: `fix/atendido-verde` (a partir de `main` `42a24bc`). Backup prévio: `Documentos/Retoria-backups/Retoria-2026-11-24.bundle` (verificado).
* **Alteração**: cor padrão de Atendido na agenda de dourado `#B45309` para verde-escuro `#166534`, a pedido do usuário (o dourado confundia). Quem tinha salvo o violeta ou o dourado padrão também passa ao verde-escuro; outra cor escolhida é mantida. Texto branco 7,13:1; diferença de luminância para o verde dos livres 3,13:1.
* **TypeScript**: sem erros. **Build**: Aprovado. **Teste manual**: Não executado.

## Verificação 2026-11-24 (2)

* **Branch**: `feat/animacoes-pagina-publica` (a partir de `main` `c7a9cfa`). Backup prévio: `Documentos/Retoria-backups/Retoria-2026-11-24-b.bundle` (verificado).
* **Alterações**: F52. Animações com fill `backwards` (não deixam transform aplicado, para não prender elementos fixos); o resumo fixo fica fora do cartão (o estilo "vidro" usa backdrop-filter).
* **TypeScript**: sem erros. **Lint**: igual à `main` nos arquivos alterados. **Testes**: `test:themes`, `test:slot-stripes`, `test:other-times`, `test:customer-appointments` aprovados.
* **Build**: Aprovado. **Demonstração local** (`next dev`, página temporária com dados de exemplo, fora do commit): resumo fixo sobe ao escolher serviço, barra de progresso avança, troca de etapa e calendário OK, confirmação com confete e check desenhado OK, sem erros no console.
* **Não verificado**: página real em produção e esqueleto de carregamento (depende do servidor de horários).
* **Deploy**: merge em `main` (`05056aa`) e publicação pela integração do Vercel (status success). Pós-deploy: `/` 200, página pública real 200 e usando as animações, `/demo-animacoes` 404 (demonstração não publicada; removida do computador).
* **NÃO TESTADO em produção**: fluxo completo no celular com dados reais.

## Verificação 2026-11-24 (3)

* **Branch**: `feat/status-taxa` (a partir de `main` `b73255a`). Backup prévio: `Documentos/Retoria-backups/Retoria-2026-11-24-c.bundle` (verificado).
* **Alterações**: F53. Decisões do usuário: com taxa pendente a cliente fica **bloqueada** até a baixa; vale só para marcações a partir de hoje (o campo `taxaNaoComparecimento` só é criado na troca de status, então agendamentos antigos não têm taxa). Limpeza automática de horários (`slots/cleanup`) passou a respeitar `manterNaAgenda`.
* **TypeScript**: sem erros. **Lint**: arquivos novos sem problemas; alterados com a mesma contagem por regra da `main`.
* **Testes**: `test:lead-status` 25/25 (novo), `test:revenue` 43/43 (2 novos) e demais scripts aprovados. `test:rules` não executado (regras inalteradas; campos novos gravados pelo servidor).
* **Build**: Aprovado. **Teste manual**: Não executado (painel e página pública dependem de login e do servidor).
* **Deploy**: merge em `main` (`0bef6b3`) e publicação pela integração do Vercel (status success).
* **Pós-deploy em produção (sem login)**: `/`, `/dashboard/leads`, `/dashboard/slots` e página pública real 200; rotas `fee` e `status` 401 sem login; `customer-lookup` responde com `taxaPendente: null` para telefone sem taxa.
* **NÃO TESTADO em produção**: pergunta de liberar horário, cancelados na agenda, aviso e bloqueio da taxa, dar baixa — exigem login e cliente de teste.

## Verificação 2026-11-24 (4)

* **Branch**: `chore/avisos-no-perfil` (a partir de `main` `58731cb`).
* **Alteração**: a pedido do usuário, o cartão "Avisos de agendamento" (F50) saiu de Leads e foi para Editar Perfil → aba App. O cartão "Taxa de não comparecimento" continua em Leads.
* **TypeScript**: sem erros. **Lint**: igual à `main`. **Build**: Aprovado. **Teste manual**: Não executado.

## Verificação 2026-11-24 (5)

* **Branch**: `feat/pix-e-zoom` (a partir de `main` `3936844`).
* **Alterações**: (1) chave Pix na configuração da taxa (Leads → Taxa de não comparecimento) e no aviso da página pública, com botão "Copiar chave Pix"; (2) zoom automático do iPhone ao tocar nos campos da página pública: os 5 campos passam a ter fonte de 16px no celular (o iOS só aproxima abaixo disso). O zoom por pinça continua liberado (página pública sem `maximum-scale`).
* **TypeScript**: sem erros. **Lint**: igual à `main`. **Testes**: `test:lead-status` 26/26 (1 novo) e demais aprovados. **Build**: Aprovado.
* **Demonstração local** (celular 375px, consulta de telefone simulada): aviso com chave Pix e botão; botão muda para "Chave copiada!"; envio do pedido bloqueado; campos com 16px; sem erros no console. Leitura da área de transferência bloqueada pelo navegador de teste (cópia em si não conferida).
* **Pendente do usuário**: cadastrar a chave Pix no cartão da taxa (o servidor de produção não é acessível daqui).
* **Deploy**: merge em `main` (`6f53694`), Vercel success. Pós-deploy: `/`, `/dashboard/leads` e página pública 200; página pública publicada já tem o botão "Copiar chave Pix"; `customer-lookup` responde normalmente.

## Verificação 2026-11-25

* **Branch**: `feat/adicionais` (a partir de `main` `a407605`). Backup prévio: `Documentos/Retoria-backups/Retoria-2026-11-25-adicionais.bundle` (verificado).
* **Pedido**: janela de serviços adicionais na página pública ao escolher o serviço, e cadastro dos adicionais em Serviços.
* **Alterações**: F54. Nenhuma regra nova do Firestore (serviços já são gravados só pelo dono).
* **Lint**: arquivos novos sem problemas; alterados com a mesma contagem da `main`.
* **Testes**: `test:service-addons` 20/20 (novo), `test:themes` 13/13, `test:customer-appointments` 25/25, `test:gifts` 27/27, `test:revenue` 43/43. `test:rules` não executado (regras inalteradas). **Build**: Aprovado.
* **Deploy**: merge em `main` (`508d09b`) e publicação pela integração do Vercel (status success). `/p/natalia-coelho-unhas` e `/dashboard/services` 200.
* **NÃO TESTADO**: janela de adicionais e cadastro na tela (sem credenciais locais do Firebase para abrir o app aqui); depende de cadastrar os adicionais.
* **Ajuste pedido pelo usuário (mesmo dia)**: adicional não consome tempo. `serviceAgendaMinutes` devolve 0 para `adicional: true` (vale também para adicional já cadastrado com duração); usado em `bookings/create`, `next-slots` e no total da página pública. No cadastro, o campo de duração some e o adicional é salvo com "0 min". `test:service-addons` 24/24; build aprovado. Branch `fix/adicional-sem-tempo`.
* **Deploy do ajuste**: merge em `main` (`77752f0`), Vercel success; `/p/natalia-coelho-unhas` e `/dashboard/services` 200. Não testado na tela.

## Verificação 2026-11-25

* **Branch**: `feat/cabecalho-publico` (a partir de `main` `85da4c7`). Backup prévio: `Documentos/Retoria-backups/Retoria-2026-11-25.bundle` (verificado).
* **Alterações** (página pública, a pedido do usuário, sem biblioteca nova):
  * Logo: ao enviar em Editar Perfil, se a imagem tem fundo liso, o desenho é recortado e recolocado no centro do quadrado (`src/lib/logoCentering.ts`); fotos ficam como estão. Logos já enviados só mudam se forem reenviados. Moldura do logo com fundo branco, sombra e contorno na cor da página.
  * Mensagem padrão nova ("Que bom ter você aqui! Agende seu horário em poucos toques: escolha o serviço, o dia e pronto."); os dois textos padrão antigos gravados nos perfis passam a mostrar a nova. Cadastros novos gravam a mensagem vazia (usa o padrão).
  * Botão "Meus agendamentos" em destaque: cartão na cor da página, ícone, subtítulo "Consultar, remarcar ou cancelar".
* **TypeScript**: sem erros. **Lint**: igual à `main`. **Testes**: `test:logo-centering` 10/10 (novo) e demais aprovados. **Build**: Aprovado.
* **Demonstração local** (celular 375px, tema parecido com o da Michele): cabeçalho e botão conferidos; centralização no navegador com logo deslocado: margens antes 85/7 px (esq./dir.), depois 66/64 px.
* **Deploy**: merge em `main` (`d909ef4`), Vercel success. Pós-deploy: `/`, `/dashboard/profile` e página pública 200; página pública publicada já tem o botão "Meus agendamentos" novo e a mensagem nova. Logo da Michele só centraliza depois de reenviado no perfil.

## Verificação 2026-11-25 (2)

* **Branch**: `feat/pagina-publica-visual` (a partir de `main` `891d0e6`). Backup prévio: `Documentos/Retoria-backups/Retoria-2026-11-25-b.bundle` (verificado).
* **Alterações** (página pública, escolhidas pelo usuário, sem biblioteca nova):
  * Cabeçalho com capa em degradê na cor da página e logo redondo sobreposto.
  * WhatsApp, Instagram, Ligar e Como chegar em botões redondos lado a lado.
  * Mapa recolhido em "Ver no mapa": o mapa do Google só carrega ao tocar, o que deixa a página mais leve.
  * Cartões de serviço: fotos mantidas, preço em destaque ao lado do nome, duração em etiqueta visível; sem foto, ícone na cor da página no lugar do quadro escuro "Procedimento".
  * Selo "Mais pedido": serviço com mais agendamentos nos últimos 90 dias (mínimo 3, sem empate). Rota `/api/p/[slug]/popular` devolve só o id do serviço, em cache de 1 h.
  * Fundo com brilho suave na cor da página e botões desativados em cinza claro.
  * Rodapé "Desenvolvido por William Teixeira".
* **TypeScript**: sem erros. **Lint**: arquivos novos sem problemas; alterados iguais à `main`.
* **Testes**: `test:popular-service` 9/9 (novo) e demais aprovados. **Build**: Aprovado.
* **Demonstração local** (celular 375px, tema parecido com o da Michele): capa, logo redondo, três botões de contato, mapa só carregado ao tocar, cartões com preço e duração, selo, rodapé conferidos.
* **Não verificado**: fotos reais de serviço (só servidas em produção) e o selo com dados reais.
* **Deploy**: merge em `main` (`705c1d6`), Vercel success. Pós-deploy: `/` e página pública 200; página publicada já tem mapa recolhido, selo e rodapé; rota `popular` responde (400 para id inválido, `null` para profissional que não é da página).

## Verificação 2026-11-25 (3)

* **Branch**: `feat/chave-por-conta` (a partir de `main` `87b74c1`). Backup prévio: `Documentos/Retoria-backups/Retoria-2026-11-25-c.bundle` (verificado).
* **Pedido**: o que é feito para a Michele não pode ir para a Natália sem autorização, e vice-versa. Decisões do usuário: chave por conta; a Natália mantém tudo o que já foi publicado; serviços adicionais saem da Michele; correções de erro valem para as duas.
* **Alterações**: `src/lib/accountFeatures.ts` (ADR 5); serviços adicionais (página pública e cadastro em Serviços) só com `hasFeature(..., "servicosAdicionais")`, ligado só para a Natália; regra registrada em `AGENTS.md` (seção 6).
* **TypeScript**: sem erros. **Testes**: `test:account-features` 3/3 (novo), `test:service-addons` 24/24. **Build**: Aprovado. **Lint**: igual à `main`.
* **Deploy (2026-11-26)**: merge `24e1691` em `main` com autorização do usuário ("Pode publicar"); push como ViniciusMatoba; Vercel "Deployment has completed". Pós-deploy: `/`, `/login` e `/p/natalia-coelho-unhas` respondem 200 e o código da chave por conta está no JS publicado. **Status**: Implementado e Testado; falta homologar (Michele sem adicionais, Natália com adicionais).

## Verificação 2026-11-26

* **Branch**: `feat/visual-app-michele` (a partir de `main` `693525b`). Backup prévio: `Documentos/Retoria-backups/Retoria-2026-11-26.bundle` (verificado).
* **Pedido**: página da cliente com "cara de app", inspirada numa referência enviada pelo usuário, mantendo o fluxo atual (serviço → dia e horário em linhas → dados) e as fotos, valores, tempo e descrição. Itens 1 a 7 aprovados ("Pode seguir"). Só para a Michele (ADR 5).
* **Alterações**: chave `visualApp` em `src/lib/accountFeatures.ts`; na página pública, com a chave ligada: etapas numeradas com nome e ✓, títulos grandes com a primeira palavra na cor da marca, cartão com cantos de 28px e moldura na cor da marca, horários em pílulas, seta de voltar no topo (sem os botões "Voltar" de baixo), tela "Confirme seu agendamento" antes de enviar e foto de trabalho na capa (primeiro serviço com foto). Sem a chave, nada muda.
* **TypeScript**: sem erros. **Testes**: todos os `test:*` aprovados; `test:account-features` 6/6. **Build**: Aprovado. **Lint**: igual à `main`. **Governança**: OK.
* **Demonstração local** (celular 375px): fluxo completo serviço → horário → dados → confirmação → pedido registrado; seta de voltar mantém os dados digitados; com o uid da Natália a página continua no visual antigo.
* **Desbloqueado**: o usuário informou o link `/p/michele-moraes-sobrancelhas`; uid lido em `/api/p/{slug}` e gravado em `ACCOUNTS.michele`. `test:account-features` 6/6.
* **Deploy (2026-11-26)**: merge `0185a5c` em `main` com autorização do usuário ("Pode publicar"); build aprovado antes do merge; Vercel success. Pós-deploy (celular 375px): `/p/michele-moraes-sobrancelhas` mostra etapas numeradas, "Escolha seu serviço" e foto de capa (arte do serviço Brow Lamination); `/p/natalia-coelho-unhas` segue no visual antigo. **Status**: Implementado e Testado; falta homologar o agendamento real até a tela de confirmação.

## Verificação 2026-11-26 (2)

* **Branch**: `fix/capa-degrade-michele` (a partir de `main` `e58baa1`).
* **Pedido**: tirar a foto da capa da Michele (usava a arte do Brow Lamination) e voltar ao degradê de antes, por enquanto.
* **Alteração**: `coverImageUrl` fixo em `null` na página pública; o cabeçalho segue aceitando foto de capa para uso futuro. Demais itens do visual de app mantidos.
* **TypeScript**: sem erros. **Build**: Aprovado. **Lint**: igual à `main`.

* **Deploy (2026-11-26)**: merge `1dc9c0f` em `main` com autorização do usuário ("Pode publicar"); Vercel success. Pós-deploy (celular 375px): `/p/michele-moraes-sobrancelhas` com capa em degradê, sem foto, e etapas numeradas mantidas.

## Verificação 2026-11-26 (3)

* **Branch**: `fix/taxa-pendente-no-painel` (a partir de `main` `33b6cff`).
* **Relato**: cliente com taxa pendente (confirmada pela página pública: `/api/customer-lookup` devolve `taxaPendente` R$ 30) não aparecia em Leads, sem como dar baixa ou dispensar.
* **Causa**: Leads carrega só os 50 agendamentos criados mais recentemente (`orderBy createdAt` + `limit`); um agendamento antigo com taxa pendente ficava fora da lista.
* **Correção** (vale para as duas contas, ADR 5): Leads também escuta `where("taxaNaoComparecimento.status", "==", "pendente")` e junta com a lista (conta única e "todos" com equipe). Nenhum dado alterado.
* **TypeScript**: sem erros. **Testes**: todos os `test:*` aprovados. **Build**: Aprovado. **Lint**: igual à `main`. **Governança**: OK. **Pendente**: confirmar no painel real (não há acesso de leitura autenticada aqui).

* **Deploy (2026-11-26)**: merge `616812a` em `main` com autorização do usuário ("Pode publicar"); Vercel success; `/` e `/dashboard/leads` respondem 200. **Status**: Implementado e Testado; falta o usuário confirmar no painel que a Débora aparece com "Dar baixa"/"Dispensar".

## Verificação 2026-11-28

* **Branch**: `feat/arte-e-quantidade` (a partir de `main` `b32333c`). Backup prévio: `Documentos/Retoria-backups/Retoria-2026-11-28-arte-quantidade.bundle` (verificado).
* **Pedido (Natália)**: aviso "Arte Manual" e foto da arte para Esmaltação em gel e Banho de gel; Reposição de unha quebrada cobrada por unha, com a cliente escolhendo a quantidade.
* **Alterações**: F55, ligadas só na conta da Natália (ADR 5). Campos novos nos serviços: `cobrarPorQuantidade`, `unidadeQuantidade`, `quantidadeMax`, `pedirFotoArte`. Nos agendamentos: `servicos[].quantidade`, `servicos[].precoUnitario`, `fotoArteUrl`, `fotoArteStoragePath`. Regras do Firestore e do Storage inalteradas (foto gravada pelo Admin SDK).
* **Lint**: arquivos novos sem problemas.
* **Testes**: `test:service-extras` 24/24 (novo), `test:service-addons` 24/24, `test:themes` 13/13, `test:customer-appointments` 25/25, `test:gifts` 27/27, `test:revenue` 43/43. **Build**: Aprovado.
* **Deploy**: merge em `main` (`d2a9961`), Vercel success.
* **Pós-deploy (sem login)**: envio de foto na conta da Michele recusado ("indisponível"); na da Natália, arquivo que não é imagem recusado; link `/arte` inválido 404 e válido 302; páginas da Natália, da Michele e `/dashboard/services` 200.
* **NÃO TESTADO**: envio real de foto (gravação no Storage pelo Admin SDK) e a tela com quantidade; depende de ligar as opções nos serviços da Natália.

## Verificação 2026-11-28 (2)

* **Branch**: `feat/visual-app-natalia` (a partir de `main` `02a20a1`). Backup prévio: `Documentos/Retoria-backups/Retoria-2026-11-28-visual-natalia.bundle` (verificado).
* **Autorização do usuário**: "Pode incluir as melhorias no perfil do cliente, do que fizemos no da Michele" → chave `visualApp` ligada também na Natália (ADR 5).
* **Ajuste**: a tela "Confirme seu agendamento" mostra a foto da arte (ou aviso de que não há foto) quando algum serviço pede a foto. Quantidade e valor já usavam o nome e o preço calculados.
* **Testes**: `test:account-features` 8/8, `test:service-extras` 24/24, `test:service-addons` 24/24, `test:themes` 13/13, `test:customer-appointments` 25/25. **Build**: Aprovado. **Teste manual**: Não executado.
* **Deploy**: merge em `main` (`6205639`), Vercel success. Páginas da Natália e da Michele 200.
* **Conferido no navegador (celular 375px, sem enviar nada)**: página da Natália com o visual de app (etapas numeradas, títulos grandes); ao escolher "Banho de Gel - Mãos" aparecem o aviso "Arte Manual" com o botão da foto e a janela de adicionais (Pó cromado, Reposição de unha quebrada, Francesinha).
* **Observado na configuração dela**: "Quantas? 1 unha" aparece no Banho de Gel e não na Reposição de unha quebrada — "Cobrar por quantidade" parece ligado no serviço errado. Avisado ao usuário.
* **Ajuste pedido pelo usuário (28/11)**: com quantidade 1, o nome do serviço sai sem "(1 unha)" na mensagem do WhatsApp, no pedido de outros horários e no agendamento; "(3 unhas)" continua para 2 ou mais. Branch `fix/sem-quantidade-um`; `test:service-extras` 24/24; build aprovado.
* **Deploy do ajuste**: merge em `main` (`a4a44af`), Vercel success; página da Natália 200. Não testado na tela.

## Verificação 2026-12-02

* **Branch**: `feat/telefones-vinculados` (a partir de `main` `86a8030`). Backup prévio: `Documentos/Retoria-backups/Retoria-2026-12-02.bundle`.
* **Pedido**: cliente com 2 números (Rosangela Maciel Trindade: 11971754214 principal e 11964058934) num cadastro só. Decisão do usuário: manter os 2 números; principal 11971754214. Só para a Michele (ADR 5, chave `telefonesVinculados`).
* **Alterações**: Clientes → Editar cadastro → "Outros números" (Vincular / Desvincular). Ao vincular, os agendamentos do outro número passam para o principal (`telefoneUsado` guarda o número usado), o cadastro duplicado sai, as notas são juntadas e entregas de brinde passam para o principal. Vínculo em `professionals/{pid}/phoneAliases/{outro}` (só Admin SDK). Agendamentos, consulta "Meus agendamentos", cancelamento e reconhecimento de cliente/taxa pela página pública usam o número principal quando a cliente digita o outro. Troca do número principal em Editar cadastro leva os vínculos junto.
* **TypeScript**: sem erros. **Testes**: todos os `test:*` aprovados; `test:phone-links` 10/10 (novo). **Build**: Aprovado (primeira tentativa parou com `spawn EPERM` do Windows depois de compilar; segunda aprovada com `.next` limpo). **Lint**: igual à `main`; arquivos novos sem problemas. **Governança**: OK.
* **Não verificado**: vínculo real no banco (exige login da dona); conferir na homologação com a Rosangela.

* **Deploy (2026-12-02)**: merge `e78da7d` em `main` com autorização do usuário ("Pode publicar"); Vercel success. Pós-deploy: `/`, `/dashboard/clientes` e `/p/michele-moraes-sobrancelhas` respondem 200; `/customers/links` sem login responde 401; consulta pelo número principal da Rosangela reconhece a cliente. **Status**: Implementado e Testado; falta vincular o 11964058934 no painel e homologar.

## Verificação 2026-12-03

* **Branch**: `feat/agenda-sem-cancelados` (a partir de `main` `e52e5f7`).
* **Pedido**: tirar da agenda os agendamentos "Cancelado" (apareciam esmaecidos depois do horário). Só para a Michele (ADR 5, chave `ocultarCanceladosAgenda`).
* **Alteração**: `showsInAgenda` aceita `{ ocultarCancelados }`; com a chave, "Cancelado" some da agenda (dia e mês), exceto se a profissional escolheu manter o horário reservado (`manterNaAgenda`). "Não compareceu" e "Perdido" continuam. Natália sem mudança.
* **TypeScript**: sem erros. **Testes**: todos os `test:*` aprovados; `test:lead-status` 30/30. **Build**: Aprovado. **Lint**: igual à `main`. **Governança**: OK. **Não verificado**: agenda real (exige login).
* **Deploy**: merge `f6b509f` na `main`, Vercel com status `success` em 2026-12-03; rota do painel responde 200. Falta homologar na agenda da Michele (exige login).


## Verificação 2026-12-08

* **Branch**: `feat/sabrina-estetica` (a partir de `main` `5577904`). Backup prévio: tag `backup/antes-sabrina-2026-12-08` e `Documentos/Retoria-backups/Retoria-2026-12-08-antes-sabrina.bundle` (verificado).
* **Pedido**: nova conta para Sabrina Gomes (procedimentos estéticos), no mesmo sistema, com conta própria. Decisões do usuário: ligar `visualApp` e `ocultarCanceladosAgenda` para ela; ativar com e-mail do usuário, como na Natália, e trocar depois; tema provisório (sugestão: "Essência Elegante"); nome do negócio a definir.
* **Alteração**: rota temporária `POST /api/maintenance/license-token` volta, com chave nova (só o SHA-256 no código), para gerar o link de ativação. **Deve ser removida logo após o uso.**
* **TypeScript**: sem erros. **Testes**: `test:themes` 13/13, `test:account-features` 8/8. **Build**: Aprovado. `test:rules` não executado (regras inalteradas).
* **Pendente**: publicar, gerar o link, ativar, remover a rota, ligar as novidades com o uid da Sabrina em `src/lib/accountFeatures.ts`.
* **Deploy da rota**: merge `9e6aa15` na `main`, Vercel success. Rota sem chave responde 404; com a chave gerou o link de ativação da Sabrina (Individual, 365 dias). Página `/ativar/<código>` responde 200.
* **Rota removida** logo depois do uso (commit seguinte). Falta: ativar a conta e ligar `visualApp` e `ocultarCanceladosAgenda` com o uid dela.

## Verificação 2026-12-08 (salvar na agenda)

* **Branch**: `feat/salvar-na-agenda` (a partir de `main` `3e9d929`). Backup: `Documentos/Retoria-backups/Retoria-2026-12-08-salvar-agenda.bundle`.
* **Pedido**: botão "Salvar na agenda do celular" depois de agendar, só na Michele (ADR 5, chave `salvarNaAgenda`).
* **TypeScript**: sem erros. **Testes**: todos os `test:*` aprovados (`test:calendar-event` 14/14, `test:account-features` 9/9). **Build**: Aprovado. **Lint**: página pública igual à `main`; arquivos novos sem avisos. **Governança**: OK.
* **Pré-visualização** (página temporária, não versionada, com envio simulado): botão aparece na tela "Pedido registrado!"; link do Google com 09:30 de São Paulo = 12:30 UTC; rota `.ics` responde 200 `text/calendar` e 400 com data inválida.
* **Não verificado**: abrir o `.ics` num iPhone real e o Google Agenda num Android real.
* **Deploy**: merge `f32f118` na `main`, Vercel `success` em 2026-12-08. Em produção `/api/calendar/ics` responde 200 `text/calendar` com o horário e os dois lembretes; página da Michele 200. Falta homologar num iPhone e num Android.

## Verificação 2026-12-09 (abrir agendamento pelos clientes)

* **Branch**: `feat/abrir-agendamento-clientes` (a partir de `main` `384a756`). Backup: `Documentos/Retoria-backups/Retoria-2026-12-09-abrir-agendamento.bundle`.
* **Pedido**: em Clientes, tocar num agendamento do histórico e ir direto para ele, para alterar, cancelar ou remarcar. Só na Michele (ADR 5).
* **TypeScript**: sem erros. **Testes**: todos os `test:*` aprovados (`test:agenda-link` 5/5, `test:account-features` 10/10). **Build**: Aprovado. **Lint**: Clientes 0/0 e Agenda 57/57, iguais à `main`. **Governança**: OK.
* **Não verificado**: o clique de verdade no painel (exige login na conta da Michele).
* **Deploy**: merge `0f14ca7` na `main`, Vercel `success` em 2026-12-09. Em produção `/dashboard/clientes`, `/dashboard/slots?lead=` e a página da Michele respondem 200. Falta homologar o clique com login.

## Verificação 2026-12-09 (correção: abrir a edição pelos clientes)

* **Branch**: `fix/abrir-edicao-clientes` (a partir de `main` com o deploy anterior). Backup: `Documentos/Retoria-backups/Retoria-2026-12-09-abrir-edicao.bundle`.
* **Problema relatado**: a Agenda abria, mas não ia ao agendamento nem mostrava a tela para alterar.
* **Causa provável**: o `?lead=` era lido na primeira renderização; na navegação pelo link o endereço novo ainda não está em `window.location` nesse momento, então nada era aberto.
* **Correção**: leitura do `?lead=` dentro do listener dos agendamentos; abre a tela de edição (`handleOpenEditModal`) com a agenda no dia dele.
* **TypeScript**: sem erros. **Testes**: todos os `test:*` aprovados. **Build**: Aprovado. **Lint**: Agenda 57/57, igual à `main`. **Governança**: OK.
* **Não verificado**: o clique com login (painel exige conta).
* **Deploy**: merge `f9a84f9` na `main`, Vercel `success` em 2026-12-09. Clientes e Agenda respondem 200 em produção. Falta homologar o clique com login.

## Verificação 2026-12-14 (atender todos)

* **Branch**: `feat/atender-todos` (a partir de `main` `b98773c`). Backup: `Documentos/Retoria-backups/Retoria-2026-12-14-atender-todos.bundle`.
* **Pedido**: botão ao lado de "Bloquear dia todo" para marcar todos os clientes do dia como Atendido de uma vez. Só na Michele (ADR 5).
* **Testes**: todos os `test:*` aprovados, menos `test:rules`, não executado (regras inalteradas); `test:attend-all` 9/9, `test:account-features` 11/11. **Build**: Aprovado. **Lint**: Agenda 57/57, igual à `main`.
* **Não verificado**: o botão na tela e a gravação de verdade (painel exige login).
* **Deploy**: merge `0808f48` na `main`, Vercel `success` em 2026-12-14. Agenda e página da Michele respondem 200 em produção. Falta homologar o botão com login.

## Verificação 2026-12-14 (lembretes: remarcar com link e só na Michele)

* **Branch**: `feat/lembretes-automaticos`, atualizado com a `main` (`merge` com conflitos resolvidos mantendo as duas versões em `PROJECT_CONTROL`, `ARCHITECTURE_DECISIONS`, `RISKS_AND_LIMITATIONS`, `package.json` e `lembretes/page.tsx`). Backup: `Documentos/Retoria-backups/Retoria-2026-12-14-lembretes-link.bundle`.
* **Pedido**: no botão "Preciso remarcar", a resposta automática leva o link da página de agendamento para a cliente remarcar sozinha.
* **Alterações**: `rescheduleReplyText` em `src/lib/reminders.ts` (link da página; sem página, WhatsApp do profissional); webhook usa a função. Pela regra de separação (ADR 5), chave `lembretesAutomaticos` só na Michele: cartão "Envio automático" escondido nas outras contas, rota de configuração responde 403 e o agendador ignora as outras contas.
* **Meta**: app criado, número cadastrado e modelo `lembrete_agendamento` enviado para análise pelo usuário (2026-12-14). Falta: aprovação do modelo, token, variáveis no Vercel, secrets no GitHub, webhook e teste.
* **Testes**: todos os `test:*` aprovados (`test:reminders` 32/32, `test:account-features` 12/12). `test:rules` não executado (regras inalteradas). **TypeScript**: sem erros. **Lint**: `lembretes/page.tsx` 2/2, igual à `main`; arquivos dos lembretes sem problemas. **Build**: Aprovado. **Governança**: OK.
* **Não verificado**: envio real, webhook e resposta com link (dependem das variáveis no Vercel, da publicação e do modelo aprovado).

## Verificação 2026-12-15 (lembretes: coexistência e número do teste)

* **Contexto**: o usuário conectou o número da própria Michele à API pela coexistência (WhatsApp Business no celular continua funcionando). Modelo `lembrete_agendamento` recriado na conta certa, em análise.
* **Alteração**: "Enviar teste" passa a pedir o celular que recebe o teste (`readTestPhone`): o número do perfil agora é o remetente e a Meta não entrega mensagem de um número para ele mesmo. Recusa o próprio número do negócio. Guia `WHATSAPP_LEMBRETES.md` e ADR 4 atualizados com a coexistência.
* **Testes**: todos os `test:*` aprovados (`test:reminders` 35/35); `test:rules` não executado (regras inalteradas). **TypeScript**: sem erros. **Lint**: arquivos alterados sem problemas. **Build**: Aprovado. **Governança**: OK.
* **Não verificado**: envio real (aguarda modelo aprovado, variáveis no Vercel, secrets no GitHub e publicação).

## Verificação 2026-12-16 (excluir cliente e conferir WhatsApp)

* **Branch**: `feat/excluir-cliente-validar-telefone` (a partir de `main` `780b551`). Backup: `Documentos/Retoria-backups/Retoria-2026-12-16-excluir-cliente.bundle`.
* **Pedido**: botão para excluir cliente em Clientes e conferência do número digitado no agendamento. Decisões do usuário: excluir apaga cadastro e agendamentos; conferência pelo formato (sem código). Só na Michele (ADR 5).
* **Testes**: todos os `test:*` aprovados, menos `test:rules`, não executado (regras inalteradas); `test:phone-check` 13/13, `test:account-features` 12/12. **TypeScript**: sem erros. **Build**: Aprovado. **Lint**: igual à `main` nos arquivos alterados; arquivos novos sem avisos. **Governança**: OK.
* **Pré-visualização** (página temporária, apagada): DDD 23 recusado com aviso; 99999-9999 recusado; número válido chega à confirmação.
* **Não verificado**: o botão Excluir cliente com login e a exclusão em dados reais.
* **Deploy**: merge `3cce022` na `main`, Vercel `success` em 2026-12-16. Página da Michele e Clientes respondem 200 em produção; a conferência do WhatsApp está no código publicado. Falta homologar o botão Excluir cliente com login.

## Verificação 2026-12-16 (lembretes atualizados com a main)

* **Branch**: `feat/lembretes-automaticos`, atualizado com a `main` `c8e7cb9` (excluir cliente e conferir WhatsApp). Conflitos só em listas (chaves de conta, testes, scripts, esta página): mantidos os dois lados. Backup: `Documentos/Retoria-backups/Retoria-2026-12-16-lembretes-antes-merge.bundle`.
* **Meta**: modelo `lembrete_agendamento` aprovado (Ativo) na conta do WhatsApp "Michele Moraes Sobrancelhas", a mesma do número dela (confirmado pelo usuário).
* **Testes**: todos os `test:*` aprovados, menos `test:rules`, não executado (regras inalteradas); `test:reminders` 35/35, `test:account-features` 13/13. **TypeScript**: sem erros. **Build**: Aprovado. **Lint**: igual à `main`. **Governança**: OK.
* **Não publicado**: aguarda as variáveis no Vercel, os secrets no GitHub e o "Pode publicar".
## Verificação 2026-12-19 (leituras do Firestore)

* **Ocorrência**: em 18/12 à noite a página pública e o painel pararam nas duas contas. `/api/p/{slug}` respondia 500; a API REST do Firestore respondia 429 `RESOURCE_EXHAUSTED` ("Quota exceeded"). Vercel operando normal; código em produção inalterado desde `c8e7cb9`.
* **Branch**: `fix/leituras-firestore` (a partir de `main` `c8e7cb9`). Backup: `Documentos/Retoria-backups/Retoria-2026-12-19-leituras.bundle`.
* **Causa provável (não medida)**: leituras repetidas de coleções inteiras: horários sugeridos da página pública sem cache, Agenda com o histórico inteiro de agendamentos, métricas da tela Leads com todos os Atendido, limpeza de horários a cada sessão.
* **Fora desta correção**: Clientes e Faturamento continuam lendo o histórico (precisam dele para histórico e "clientes novos").
* **Ação do usuário**: ativar o plano Blaze no Firebase.
* **Testes**: todos os `test:*` aprovados, menos `test:rules`, não executado (regras inalteradas); `test:agenda-window` 9/9. **TypeScript**: sem erros. **Lint**: igual à `main` (Agenda 57/57, Leads 11/11). **Build**: Aprovado.
* **Não verificado**: comportamento em produção (Firestore com cota esgotada e painel exige login). Conferir depois de publicar: Agenda do mês atual e do anterior, voltar meses, abrir agendamento antigo por Clientes, números da tela Leads.
* **Deploy**: merge `1212972` na `main`, Vercel `success` em 2026-12-19 (02:20 UTC). Páginas respondem 200, mas o Firestore seguia com cota esgotada (429), então o cache de `next-slots` e as telas não puderam ser conferidos. Conferir depois da virada da cota (~5h de Brasília).

## Verificação 2026-12-21 (lembretes prontos para publicar)

* **Branch**: `feat/lembretes-automaticos` atualizado com a `main` `afa56a8` (redução de leituras). Conflitos só em listas (scripts e esta página). Backup: `Documentos/Retoria-backups/Retoria-2026-12-21-lembretes.bundle`.
* **Meta**: app novo "Retoria lembretes" no portfólio da Michele, usuário do sistema com acesso ao app e à conta do WhatsApp; modelo aprovado. Vinicius informou que as variáveis do Vercel e os secrets do GitHub foram incluídos (não conferido por mim).
* **Testes**: todos os `test:*` aprovados, menos `test:rules` (regras inalteradas); `test:reminders` 35/35. **TypeScript**: sem erros. **Lint**: Agenda 57/57. **Build**: Aprovado. **Governança**: OK.
* **Deploy**: merge `103503c` na `main`, Vercel `success` em 2026-12-21. Webhook responde 403 a senha errada e o cron 401 sem a chave (rotas no ar e protegidas); página da Michele 200. Falta: webhook na Meta, app em modo Publicado, "Enviar teste" e ligar os envios.

## Verificação 2026-12-21 (webhook: senha recusada)

* **Ocorrência**: a Meta não validou o webhook ("Não foi possível validar o URL de callback ou o token de verificação"), nem depois de o Vinicius trocar a senha. A rota respondia 403 (senha diferente da do servidor ou variável ausente).
* **Branch**: `fix/webhook-senha` (a partir de `main` `d06d93a`).
* **Correção**: `cleanSecret` (`src/lib/reminders.ts`) tira espaços, quebras de linha e aspas em volta das variáveis do WhatsApp (senha do webhook, token, ID do número, chave do app). Sem `WHATSAPP_VERIFY_TOKEN` no servidor a rota responde 503 em vez de 403, para diagnosticar de fora sem usar a senha.
* **Testes**: todos os `test:*` aprovados, menos `test:rules` (regras inalteradas); `test:reminders` 39/39. **TypeScript**: sem erros. **Lint**: arquivos alterados sem avisos. **Build**: Aprovado.
* **Lembrete**: variável trocada no Vercel só vale depois de novo deploy (Redeploy).
* **Deploy**: merge `aa32217` na `main`, Vercel `success` em 2026-12-21. Com senha qualquer o webhook responde 403 (não 503): a `WHATSAPP_VERIFY_TOKEN` existe no servidor. Falta a Meta validar com a mesma senha.

## Verificação 2026-12-21 (modelo com 4 informações)

* **Ocorrência**: "Enviar teste" retornou erro 132000 da Meta ("Number of parameters does not match"). O modelo aprovado ficou com 4 informações (nome, serviço, data, horário), sem o nome do estabelecimento; o Retoria enviava 5.
* **Branch**: `fix/modelo-4-informacoes` (a partir de `main` `8939236`).
* **Correção**: `templateParams` envia 4 informações; prévia do cartão Lembretes e `docs/WHATSAPP_LEMBRETES.md` sem o estabelecimento.
* **Testes**: todos os `test:*` aprovados, menos `test:rules` (regras inalteradas); `test:reminders` 40/40. **TypeScript**: sem erros. **Lint**: igual à `main`. **Build**: Aprovado.
* **Deploy**: merge `9e99eff` na `main`, Vercel `success` em 2026-12-21. Página da Michele 200; webhook no ar. Falta repetir o "Enviar teste".

## Verificação 2026-12-21 (situação do teste de lembrete)

* **Ocorrência**: "Enviar teste" voltou "Teste enviado" (a Meta aceitou), mas a mensagem não chegou ao celular. O motivo só vem depois, pelo webhook, e era descartado (o teste não tem agendamento).
* **Branch**: `fix/situacao-teste-lembrete` (a partir de `main` `155ac82`).
* **Correção**: o teste guarda o id da mensagem em `whatsappMessages` e a situação em `professionals/{id}.lembreteTeste`; o webhook atualiza para entregue, lido ou falhou (com código e motivo da Meta) e registra no log toda falha de entrega. O cartão Lembretes mostra "Último teste" com a situação e o botão "Atualizar situação".
* **Dependência**: a Meta só manda os avisos de entrega se a conta do WhatsApp estiver inscrita no app (`POST /{WABA_ID}/subscribed_apps`, feito pelo usuário com o token).
* **Testes**: todos os `test:*` aprovados, menos `test:rules` (regras inalteradas); `test:reminders` 45/45. **TypeScript**: sem erros. **Lint**: arquivos alterados sem avisos. **Build**: Aprovado.
* **Segurança**: o token do WhatsApp apareceu num print da conversa; o usuário vai revogar e gerar outro quando o Vinicius puder trocar no Vercel (pendente).
* **Deploy**: merge `a93856e` na `main`, Vercel `success` em 2026-12-21. Conta do WhatsApp `111295294891217` inscrita no app pelo usuário (`success: true`). Falta refazer o "Enviar teste" e ver a situação.

## Verificação 2026-12-21 (botões do teste de lembrete)

* **Ocorrência**: tocar em "Preciso remarcar" na mensagem de teste não respondia nada (o webhook ignorava botões sem agendamento).
* **Branch**: `fix/resposta-botoes-teste` (a partir de `main` `9fdbf00`).
* **Correção**: botões do teste respondem com o mesmo texto da cliente (data fictícia "amanhã às 10:00 (teste)"), só para o celular do último teste, uma vez por botão; nenhum agendamento é alterado. Texto das respostas extraído para `replyText`.
* **Testes**: todos os `test:*` aprovados, menos `test:rules` (regras inalteradas). **TypeScript**: sem erros. **Lint**: sem avisos no arquivo. **Build**: Aprovado.
* **Bloqueio externo**: a entrega ainda falha com 131042 (forma de pagamento na conta do WhatsApp); o usuário resolve na Meta.
* **Deploy**: merge `fc4dca4` na `main`, Vercel `success` em 2026-12-21. Falta homologar com um teste entregue (depende da forma de pagamento na Meta).

## Verificação 2026-12-21 (Enviar lembretes agora)

* **Pedido**: enviar os lembretes na hora, sem depender do agendador do GitHub (não rodou às 12h do dia da publicação) nem da CRON_SECRET.
* **Branch**: `fix/cron-secret-limpo` (a partir de `main` `44ea4ff`).
* **Mudança**: envio extraído para `src/lib/remindersRunServer.ts` (`sendDueReminders`), usado pelo agendador e pela nova rota `POST /api/professionals/{id}/reminders-run` (dono logado, 1 vez por minuto, exige envio automático ligado). Botão "Enviar lembretes agora" no cartão Lembretes, só na Michele (`enviarLembretesAgora`). Mesmas regras: uma vez por agendamento, serviços excluídos, cancelados fora. O agendador passa a limpar aspas/espaços da CRON_SECRET (`cleanSecret`).
* **Testes**: todos os `test:*` aprovados, menos `test:rules` (regras inalteradas), incluindo a nova asserção de `test:account-features`. **TypeScript**: sem erros. **Lint**: arquivos alterados sem avisos. **Build**: Aprovado.
* **Deploy**: merge `30b1f09` na `main`, Vercel `success` em 2026-12-21. Produção: página pública 200; `reminders-run` sem login 401; agendador sem senha 401. Falta homologar o botão na conta da Michele.

## Verificação 2026-12-22 (texto da resposta "Preciso remarcar")

* **Pedido**: deixar claro que a cliente também pode cancelar e chamar só "a Michele" (sem "Moraes Sobrancelhas").
* **Branch**: `fix/texto-remarcar` (a partir de `main` `db2779d`).
* **Mudança**: `rescheduleReplyText` fala em "novo horário ou cancelar" e indica o botão "Meus agendamentos" da página; `professionalCallName` usa o primeiro nome do perfil ("a Michele"), com o nome do negócio como reserva. Só afeta os lembretes automáticos (conta da Michele).
* **Testes**: todos os `test:*` aprovados, menos `test:rules` (regras inalteradas); `test:reminders` 48/48. **TypeScript**: sem erros. **Lint**: sem avisos. **Build**: Aprovado.
* **Deploy**: merge `d8b1ac6` na `main`, Vercel `success` em 2026-12-22. Falta homologar tocando em "Preciso remarcar" numa mensagem entregue.

## Verificação 2026-12-22 (WhatsApp ao agendar em Leads)

* **Pedido**: em Leads, ao mudar o status para Agendado, abrir o WhatsApp com a mensagem de confirmação, sem clicar em "Conversar". O usuário dispensou manter a linha visível com o filtro "Novo".
* **Branch**: `feat/leads-agendar-whatsapp` (a partir de `main` `c84d28a`).
* **Mudança**: `buildLeadMsg` (montagem da mensagem por status) saiu de dentro da tabela; `handleUpdateStatus` abre `wa.me` com o modelo "Agendado" do Editar Perfil (ou texto padrão de confirmação) antes de qualquer espera, para o navegador não bloquear a aba. Só na Michele (`whatsappAoAgendar`).
* **Testes**: todos os `test:*` aprovados, menos `test:rules` (regras inalteradas), com a nova asserção em `test:account-features`. **TypeScript**: sem erros. **Lint**: 12 avisos na página, iguais à `main`. **Build**: Aprovado.
* **Deploy**: merge `1265bf2` na `main`, Vercel `success` em 2026-12-22. Falta homologar mudando um pedido para Agendado na conta da Michele (computador e celular).

## Verificação 2026-12-23 (WhatsApp ao agendar no celular)

* **Ocorrência**: no celular, mudar para Agendado não abria o WhatsApp. O seletor nativo da lista de status não conta como toque para o navegador, que bloqueia a nova aba sem aviso (o código está em produção, conferido no pacote publicado).
* **Branch**: `fix/whatsapp-ao-agendar` (a partir de `main` `19262f4`).
* **Correção**: tenta abrir a aba; se o navegador bloquear, mostra a janela "Enviar confirmação no WhatsApp" com o botão "Abrir WhatsApp" (o toque libera a abertura; se ainda bloquear, abre na mesma aba).
* **Testes**: todos os `test:*` aprovados, menos `test:rules`. **TypeScript**: sem erros. **Lint**: igual à `main`. **Build**: Aprovado.
* **Deploy**: merge `f844c58` na `main`, Vercel `success` em 2026-12-23. Falta homologar no celular da Michele.

## Verificação 2026-12-27 (robô de agendamento pelo WhatsApp)

* **Pedido**: robô no WhatsApp da Michele com menu Agendar / Remarcar / Cancelar / Falar com a Michele, identificando a cliente, criando o pedido como Novo e cobrando a taxa de não comparecimento pendente antes de agendar.
* **Decisões do usuário**: entra com palavras-chave e cumprimentos; quieto 12 h quando a Michele responde pelo celular; 3 dias × 3 horários + "Ver outros dias"; liga primeiro só para um celular de teste.
* **Branch**: `feat/robo-agendamento-whatsapp` (a partir de `main` `ac72bbd`).
* **Mudança**: `src/lib/waBot.ts` (regras e mensagens), `src/lib/waBotServer.ts` (conversa, horários, cancelamento, pedido pelo `/api/bookings/create`), webhook trata texto, listas/botões e `smb_message_echoes` depois do 200 (`after`), rota `whatsapp-bot` e cartão "Atendimento automático no WhatsApp" em Lembretes. Só na Michele (`roboAgendamento`). Ver `docs/WHATSAPP_ROBO.md`.
* **Pendente do usuário**: assinar `smb_message_echoes` no app da Meta; ligar em modo de teste e homologar pelo celular.
* **Testes**: `test:wa-bot` 33/33 e todos os `test:*` aprovados, menos `test:rules` (regras inalteradas); `test:themes` falhou uma vez na rodada completa e passou ao repetir sozinho (13/13), sem relação com a mudança. **TypeScript**: sem erros. **Lint**: arquivos novos sem avisos; `lembretes/page.tsx` com os mesmos 2 avisos da `main`. **Build**: Aprovado.
* **Ajuste 27/12**: palavras pedidas pelo usuário (Mi, Mii, Miii, Michele; letras repetidas nos cumprimentos) e perguntas de preço abrindo a lista de serviços. `test:wa-bot` 37/37; todos os `test:*` (menos `test:rules`), TypeScript, lint e build aprovados.
* **Deploy**: merge `5b08b38` na `main`, Vercel `success` em 2026-12-28. Robô publicado desligado e em modo de teste. Falta: assinar `smb_message_echoes` na Meta, ligar com o celular de teste e homologar agendar, remarcar, cancelar, taxa pendente e pausa de 12 h.

## Verificação 2026-12-28 (volta do WhatsApp e fotos)

* **Ocorrência 1**: no app instalado no celular, depois de "Abrir WhatsApp" (Leads → Agendado) o Retoria ficava em branco na volta. O botão abria o WhatsApp na própria janela do app quando a nova aba não era aberta.
* **Branch**: `fix/whatsapp-volta-ao-app` (a partir de `main` `4a2ecce`).
* **Correção**: o botão abre o link em nova aba como o "Conversar" (link com `target=_blank`), sem trocar a página do app.
* **Ocorrência 2 (BLOQUEADO, fora do código)**: fotos não aparecem. O Firebase Storage responde 402 "The billing account for the owning project is disabled in state closed". Causa: conta de faturamento do projeto `retoria-app` encerrada. Ação: o dono do projeto reabre ou vincula uma conta de faturamento ativa (Blaze). Responsável: usuário/Vinicius.
* **Testes**: todos os `test:*` aprovados, menos `test:rules`. **TypeScript**: sem erros. **Lint**: igual à `main`. **Build**: Aprovado.
* **Deploy**: merge `641ee80` na `main`, Vercel `success` em 2026-12-28. Falta homologar no celular da Michele (Agendado → Abrir WhatsApp → voltar ao app). Fotos seguem BLOQUEADAS até o faturamento ser reativado.

## Verificação 2026-12-28 (Agendado gravado antes do WhatsApp)

* **Ocorrência**: no celular, depois de "Abrir WhatsApp" o pedido voltava sem o Agendado. A janela aparecia antes da gravação; ao ir para o WhatsApp, o celular parava o app com a gravação em andamento.
* **Branch**: `fix/agendado-antes-do-whatsapp` (a partir de `main` `ca1b494`).
* **Correção**: grava o status primeiro; só com a gravação confirmada abre o WhatsApp ou mostra "Agendado ✓ Enviar confirmação" (`openConfirmWhatsApp`).
* **Testes**: todos os `test:*` aprovados, menos `test:rules`. **TypeScript**: sem erros. **Lint**: igual à `main`. **Build**: Aprovado.
* **Deploy**: merge `8c45575` na `main`, Vercel `success` em 2026-12-28. Falta homologar no celular da Michele.

## Verificação 2026-12-28 (lembretes pela Vercel às 11h e 6h)

* **Motivo**: o GitHub Actions atrasou de 1 a 3 horas o envio das 12:00 e nunca rodou o das 07:00. Pedido do usuário: passar para a Vercel e antecipar para 11:00 e 06:00, para o atraso cair no horário.
* **Branch**: `feat/lembretes-vercel-11h-6h` (a partir de `main` `54fb8ae`).
* **Mudança**: `REMINDER_TIMES` = 11:00/06:00; `vercel.json` com dois crons (`0 9 * * *` e `0 14 * * *` UTC) para `/api/cron/reminders`; GitHub Actions mantido como reserva nos mesmos horários (`0 9,14 * * *`); a rota aceita o `CRON_SECRET` como cadastrado (a Vercel envia sozinha) além da forma limpa. Textos do cartão de Lembretes e documentação atualizados. Vale para todas as contas (só muda o horário de envio).
* **Testes**: `test:reminders` 48/48 e todos os `test:*` aprovados, menos `test:rules`. **TypeScript**: sem erros. **Lint**: igual à `main`. **Build**: Aprovado. **Backup**: `retoria-2026-12-28-lembretes-vercel.bundle`.
* **Pendente**: depois do deploy, conferir na Vercel (Settings → Cron Jobs) que os dois crons aparecem e, no dia seguinte, que os envios saíram até 12:00 e 07:00.
* **Deploy**: merge `99ef762` na `main`, Vercel `success` em 2026-12-28 (o build aceitou o `vercel.json` com os dois crons). Rota do cron sem senha responde 401. Falta conferir Settings → Cron Jobs na Vercel e os envios de 29/12 (06:00–07:00 e 11:00–12:00).

## Verificação 2026-12-28 (textos do robô de agendamento)

* **Branch**: `feat/robo-mensagens` (a partir de `main` `319f153`). Só a conta da Michele (feature `roboAgendamento`).
* **Mudança**: textos pedidos pelo usuário (boas-vindas, serviços sem valor/tempo/emoji, valor e duração na conferência, "agendamento" no lugar de "pedido", "opções"/"recomeçar" no lugar de "menu"); `detectIntent` aceita opções, recomeçar e voltar.
* **Testes**: `test:wa-bot` 38/38 e todos os `test:*` aprovados, menos `test:rules`. **TypeScript**: sem erros. **Lint**: sem erros. **Build**: Aprovado. **Backup**: `retoria-2026-12-28-robo-mensagens.bundle`.
* **Deploy**: merge `fd769c1` na `main`, Vercel `success` em 2026-12-28. Falta conferir os textos numa conversa real com o celular de teste.

## Verificação 2026-12-28 (resumo da manhã)

* **Pedido**: notificação no celular da Michele às 6h com os atendimentos do dia e os agendamentos novos para confirmar. Sem interruptor e sem taxas pendentes (decisões do usuário).
* **Branch**: `feat/resumo-da-manha` (a partir de `main` `5f4fb19`). Feature `resumoManha` só na Michele.
* **Mudança**: `src/lib/morningSummary.ts` (texto, janela 05:00–11:00), `src/lib/morningSummaryServer.ts` (contagens, uma vez por dia reservada em transação em `professionals/{id}.resumoManha`, push), chamado no início de `/api/cron/reminders`. Dia sem atendimentos nem agendamentos novos: não envia. Toque abre Leads (com novos) ou a Agenda.
* **Testes**: `test:morning-summary` 12/12, `test:account-features` 17/17 e todos os `test:*` aprovados, menos `test:rules`. **TypeScript**: sem erros. **Lint**: sem erros. **Build**: Aprovado. **Backup**: `retoria-2026-12-28-resumo-manha.bundle`.
* **Pendente**: homologar no celular da Michele em 29/12 entre 6h e 7h.
* **Deploy**: merge `f1b4011` na `main`, Vercel `success` em 2026-12-28. Primeiro resumo esperado em 29/12 entre 06:00 e 07:00.
