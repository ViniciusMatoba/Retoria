# Decisões de Arquitetura (ADRs) - Retoria

Este documento registra as principais decisões de design de software e escolhas tecnológicas tomadas durante o desenvolvimento do Retoria.

## ADR 1: Renderização Dinâmica na Página Pública (`/p/[slug]`)
* **Contexto**: A página pública do profissional precisa refletir instantaneamente quaisquer mudanças feitas na sua identidade visual, tema ou disponibilidade de horários.
* **Decisão**: Utilizar `export const dynamic = "force-dynamic"` e gerenciar a leitura dos dados e renderização do tema diretamente no cliente (Client Component) utilizando o SDK de leitura direta do Cloud Firestore.
* **Consequências**:
  * Elimina a complexidade de invalidação e revalidação de cache estático no Next.js (como ISR ou SSR com CDN).
  * Menor tempo de latência de atualização para o profissional.
  * O custo de tráfego e leitura de dados no Firestore é gerenciado diretamente no cliente, mantendo o servidor web Next.js leve e apátrida.

## ADR 2: Centralização de Validação e Normalização de Temas
* **Contexto**: Formatos de temas inválidos ou parciais gravados no Firestore podiam corromper a renderização e quebrar a visualização pública.
* **Decisão**: Criar funções utilitárias unificadas (`normalizeThemeConfig`, `validateThemeConfig`) em `themeUtils.ts` que são compartilhadas tanto pela página de personalização do dashboard (preview) quanto pela página pública `/p/[slug]`.
* **Consequências**:
  * Qualquer tema incompleto ou legado que contenha dados faltantes ou inválidos é automaticamente sanetizado em memória durante o carregamento.
  * Segurança aprimorada contra injeção manual de URLs externas proibidas ou formatos de cores errados no banco de dados.

## ADR 3: Custos e Materiais gravados só pelo servidor
* **Contexto**: A tela Custos e Materiais precisa de coleções novas (`materials`, `expenses`). Publicar regras do Firestore exige `firebase deploy`, separado do deploy do app no Vercel.
* **Decisão**: Ler e gravar essas coleções apenas por rotas `/api/professionals/[id]/...` com Admin SDK e verificação do token do dono (`src/lib/apiOwner.ts`), como já ocorre com `customers`. As regras atuais negam o acesso direto do navegador por padrão.
* **Consequências**:
  * A funcionalidade sobe só com o deploy do app, sem passo manual de regras.
  * Cada leitura passa pelo servidor (sem tempo real nem cache local do Firestore); a validação fica em `src/lib/costs.ts`.

## ADR 4: Lembretes automáticos pela API oficial do WhatsApp, com um número do Retoria
* **Contexto**: O lembrete manual abre o WhatsApp do profissional (link wa.me). Envio sem ação humana exige API. Serviços não oficiais (WhatsApp Web) violam os termos e arriscam bloqueio do número.
* **Decisão**: Usar a WhatsApp Cloud API (Meta) com um único número do Retoria e um modelo aprovado (`lembrete_agendamento`, categoria Utilidade). Horário fixo: 12:00 da véspera e 07:00 do dia para quem foi confirmado depois; cada profissional só liga/desliga e exclui serviços (`lembretesAuto`). A decisão de envio é pura (`src/lib/reminders.ts`). Agendador: GitHub Actions às 07:00 e 12:00 chamando `/api/cron/reminders` com `CRON_SECRET` (o cron do Vercel no plano gratuito não garante o horário dentro da hora). Envio reservado em transação para não duplicar. **Atualização 28/12/2026**: o GitHub Actions atrasou de 1 a 3 horas e pulou o horário da manhã; o agendador principal passou a ser o Vercel Cron (`vercel.json`, uma vez por dia cada, precisão de 1 hora no plano gratuito), com horários antecipados para 11:00 e 06:00. O GitHub segue como reserva; a reserva em transação impede envio duplicado.
* **Consequências**:
  * Custo por mensagem cobrado pela Meta na conta do Retoria; texto fixo (mudança exige novo modelo aprovado).
  * Respostas digitadas pela cliente chegam ao número do Retoria, não ao do profissional; os botões são tratados automaticamente.
  * Números próprios por profissional ficam como evolução futura.
* **Atualização 15/12/2026**: na prática, a conexão foi feita com o **número da própria Michele pela coexistência** (WhatsApp Business no celular + API no mesmo número), e os lembretes ficam ligados só na conta dela (`lembretesAutomaticos`, ADR 5). Respostas digitadas chegam ao WhatsApp dela. As variáveis `WHATSAPP_*` são únicas no servidor: ligar lembretes em outra conta exigiria número por profissional (não implementado).
## ADR 5: Novidades ligadas por conta (Michele × Natália)
* **Contexto**: Michele e Natália usam o mesmo sistema e o mesmo site. Toda mudança publicada aparecia nas duas. Em 25/11/2026 o usuário determinou: nada feito para uma conta entra na outra sem a autorização dele, e vice-versa.
* **Decisão**: Um sistema só, com chave por conta em `src/lib/accountFeatures.ts` (lista de contas por novidade, pelo uid do dono). Toda novidade de aparência ou de funcionamento nova nasce ligada só na conta que pediu. Correções de erro e de segurança (sem mudar aparência ou uso) valem para todas.
* **Estado em 25/11/2026**: a Natália mantém tudo o que já tinha sido publicado (visual novo, animações, status e taxa com Pix). Os serviços adicionais (feitos para a Natália) ficam só nela.
* **28/11/2026**: visual de app (`visualApp`) ligado também na Natália, com autorização do usuário.
* **Consequências**:
  * Ligar uma novidade em outra conta = acrescentar o uid na lista e publicar (só com autorização do usuário).
  * A alternativa de duas cópias do sistema (dois projetos no Vercel) foi descartada: exige a conta do Vinicius e manter duas versões.

