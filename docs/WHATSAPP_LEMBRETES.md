# Lembretes automáticos pelo WhatsApp: como conectar

O código já está no app. Para os lembretes saírem sozinhos, falta conectar a **API oficial do WhatsApp (WhatsApp Cloud API, da Meta)**. Os passos abaixo são feitos por quem administra o Retoria, uma única vez. Todos os profissionais usam o mesmo número do Retoria; cada um liga ou desliga o envio (e escolhe serviços sem lembrete) em **Lembretes → Envio automático**.

## Como funciona

1. O **Vercel Cron** (`vercel.json`) chama `https://retoria.vercel.app/api/cron/reminders` duas vezes por dia: **11:00** e **06:00** (Brasília), dentro da hora marcada. O GitHub Actions chama a mesma rota nos mesmos horários como reserva.
2. **11:00:** envia o lembrete de todos os agendamentos com situação **Agendado** do dia seguinte, de quem ligou o envio automático.
3. **06:00:** envia para quem é atendido no dia e não recebeu na véspera (confirmado depois das 11:00 ou envio da véspera recusado). Atendimentos antes das 6h30 ficam sem esse lembrete. Quem já recebeu o lembrete manual na véspera ou no dia não recebe o automático.
   A mensagem é o modelo aprovado pela Meta, com os botões **Confirmar presença** e **Preciso remarcar**.
4. A resposta da cliente chega no webhook `https://retoria.vercel.app/api/whatsapp/webhook`. O agendamento fica marcado como confirmado ou "pediu para remarcar", e a cliente recebe uma resposta automática. Quem pede para remarcar recebe o link da página de agendamento do profissional (onde remarca em "Meus agendamentos"); sem página, o link do WhatsApp dele.
5. Os lembretes automáticos só funcionam nas contas autorizadas em `src/lib/accountFeatures.ts` (chave `lembretesAutomaticos`; hoje só a Michele). Nas outras contas o cartão "Envio automático" não aparece.

Os agendadores podem atrasar (Vercel: até 1 hora; GitHub: de 1 a 3 horas); a rota aceita o atraso (o envio da véspera vale até o fim do dia e o da manhã até 11:00). Horários antecipados de 12:00/07:00 para 11:00/06:00 em 28/12/2026 justamente para o atraso cair no horário combinado.

## Passo a passo na Meta

### 1. Conta e app
1. Em **business.facebook.com**, crie (ou use) o portfólio empresarial do Retoria. Faça a **verificação da empresa**: sem ela a Meta limita os envios por dia.
2. Em **developers.facebook.com → Meus apps → Criar app**, escolha o tipo **Empresa** e ligue o app ao portfólio.
3. No app, adicione o produto **WhatsApp**.

### 2. Número que envia
1. Em **WhatsApp → Configuração da API**, adicione o número de telefone do Retoria e confirme pelo código SMS ou ligação.
   - Pode ser um número novo ou o número de um WhatsApp Business já em uso (a Meta permite usar o app e a API juntos).
2. Copie o **Identificação do número de telefone** (Phone number ID). Ele vai em `WHATSAPP_PHONE_NUMBER_ID`.
3. No **Gerenciador do WhatsApp → Configurações de pagamento**, cadastre o cartão. A Meta cobra por mensagem de lembrete enviada (categoria Utilidade). Confira o valor atual para o Brasil na tabela de preços da Meta antes de ligar.

### 3. Token permanente
1. Em **Configurações do negócio → Usuários → Usuários do sistema**, crie um usuário do sistema **Administrador**.
2. Em **Atribuir ativos**, dê a ele controle total do app e da conta do WhatsApp.
3. Clique em **Gerar token**: escolha o app, validade **Nunca** e as permissões `whatsapp_business_messaging` e `whatsapp_business_management`.
4. Guarde o token: ele vai em `WHATSAPP_TOKEN`. Não mande por chat nem e-mail.

### 4. Modelo da mensagem
No **Gerenciador do WhatsApp → Modelos de mensagem → Criar modelo**:

- **Categoria:** Utilidade
- **Nome:** `lembrete_agendamento`
- **Idioma:** Português (BR)
- **Corpo** (copie exatamente, com as variáveis na ordem):

  ```
  Olá, {{1}}! 👋 Passando para lembrar do seu agendamento de {{2}} para {{3}}, às {{4}}. Você confirma sua presença?
  ```

  Exemplos pedidos pela Meta: `Maria`, `Design de sobrancelha`, `quinta, 12/11`, `14:00`, `Studio Bela`.
- **Rodapé (opcional):** `Lembrete automático`
- **Botões → Resposta rápida**, nesta ordem:
  1. `Confirmar presença`
  2. `Preciso remarcar`

Envie para análise. A aprovação costuma levar de alguns minutos a 1 dia. Se usar outro nome ou idioma, ajuste `WHATSAPP_TEMPLATE_NAME` / `WHATSAPP_TEMPLATE_LANG`.

### 5. Variáveis no Vercel
Em **Vercel → projeto Retoria → Settings → Environment Variables** (ambiente Production):

| Variável | Valor |
| --- | --- |
| `WHATSAPP_TOKEN` | token permanente do passo 3 |
| `WHATSAPP_PHONE_NUMBER_ID` | ID do número do passo 2 |
| `WHATSAPP_APP_SECRET` | app da Meta → Configurações do app → Básico → **Chave secreta do app** |
| `WHATSAPP_VERIFY_TOKEN` | um texto qualquer inventado por vocês (ex.: 30 letras e números) |
| `CRON_SECRET` | outra senha longa inventada por vocês (mínimo 16 caracteres) |
| `WHATSAPP_TEMPLATE_NAME` | opcional; padrão `lembrete_agendamento` |
| `WHATSAPP_TEMPLATE_LANG` | opcional; padrão `pt_BR` |

Depois de salvar, faça **Redeploy** do último deploy de produção para as variáveis valerem.

### 6. Webhook (respostas das clientes)
No app da Meta, **WhatsApp → Configuração → Webhook → Editar**:
- **URL de retorno:** `https://retoria.vercel.app/api/whatsapp/webhook`
- **Token de verificação:** o mesmo valor de `WHATSAPP_VERIFY_TOKEN`
- Clique em **Verificar e salvar** e depois **assine o campo `messages`**.

Coloque o app da Meta no modo **Publicado** (Live); no modo de desenvolvimento a Meta não entrega os eventos de clientes reais.

### 7. Agendador (GitHub)
Em **GitHub → ViniciusMatoba/Retoria → Settings → Secrets and variables → Actions → New repository secret**:
- `CRON_SECRET`: o mesmo valor do Vercel
- `APP_URL`: `https://retoria.vercel.app`

Para testar na hora: **Actions → Lembretes WhatsApp → Run workflow**. O GitHub pausa agendamentos de repositórios sem nenhum commit por 60 dias; se isso acontecer, é só reativar em Actions.

### 8. Conferir
1. No painel, **Lembretes → Envio automático**: o aviso "ainda não foi conectado" deve sumir.
2. Em **Celular para receber o teste**, digite um celular diferente do WhatsApp do negócio e toque em **Enviar teste**. Os botões do teste não alteram agendamentos.
3. Ligue o envio e salve. Com um agendamento de teste confirmado para amanhã, depois das 11:00 (ou rodando o agendador em Actions → Run workflow) o lembrete aparece como enviado na lista; toque nos botões pelo celular da cliente e confira a confirmação na tela.

## Limites conhecidos
- O texto automático é o modelo aprovado; mudar o texto exige um novo modelo na Meta e ajuste no código.
- Mensagens de texto livre (a resposta depois do botão) só são aceitas pela Meta até 24 h depois da mensagem da cliente.
- Respostas digitadas pela cliente (fora dos botões) chegam ao número que enviou o lembrete.

## Coexistência (conta da Michele, 15/12/2026)
O número da Michele foi conectado pela **coexistência**: o mesmo número fica no WhatsApp Business do celular e na API. Consequências:
- A cliente recebe o lembrete do número que já conhece; lembretes e respostas automáticas aparecem na conversa no celular dela; respostas digitadas chegam no app dela.
- O WhatsApp Business precisa ser aberto no celular **pelo menos a cada 14 dias**, senão a Meta pode desligar a conexão com a API (os lembretes param).
- Desinstalar o app ou trocar de aparelho derruba a conexão; refazer pela Meta.
- Aparelhos conectados (WhatsApp Web/computador) são desconectados ao ligar a coexistência e podem ser conectados de novo.
- O "Enviar teste" não pode ir para o próprio número do negócio (a Meta não entrega mensagem de um número para ele mesmo): por isso o campo do celular do teste.
