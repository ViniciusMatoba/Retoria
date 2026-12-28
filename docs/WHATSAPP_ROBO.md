# Robô de agendamento pelo WhatsApp

Conta: só Michele (`roboAgendamento` em `src/lib/accountFeatures.ts`). Iniciado em 27/12/2026.
Usa o mesmo número e a mesma conexão dos lembretes automáticos (ver `docs/WHATSAPP_LEMBRETES.md`).

## Como funciona

1. A cliente manda uma mensagem para o WhatsApp do negócio. O robô entra com cumprimentos no começo de mensagem curta (oi, olá, bom dia, boa tarde, boa noite, Mi, Michele; letras repetidas valem, ex.: "oiii", "miii") e com as palavras agendar, agenda, marcar, horário, vaga, remarcar, desmarcar, cancelar, menu. Perguntas de preço (preço, valor, tabela, quanto custa/fica/sai/é) abrem a lista de serviços com valores. Qualquer outra mensagem fica só para a profissional.
2. Menu: Agendar, Remarcar, Cancelar, Falar com a profissional. Toda tela aceita toque na lista/botão ou resposta com o número.
3. Agendar: confere a taxa de não comparecimento pendente (mostra valor e chave Pix e não agenda); lista os serviços ativos (sem adicionais, 9 por página); mostra 3 dias com os 3 primeiros horários livres de cada, mais "Ver outros dias"; pede o nome completo só de cliente nova; confirma e cria o pedido pelo mesmo `/api/bookings/create` da página (status **Novo**, aviso no celular da profissional).
4. Remarcar e Cancelar: lista os próximos agendamentos do número (mesmas regras da página: ativos e com 12 h ou mais de antecedência). Remarcar cria o novo pedido e libera o horário antigo; Cancelar pede confirmação.
5. Falar com a profissional: avisa no celular dela e o robô fica quieto 12 h naquela conversa.
6. Quando a profissional responde pelo app do celular, o robô fica quieto 12 h naquela conversa.
7. Conversa parada há 30 min recomeça do zero. "sair" encerra.

A conversa fica em `professionals/{pid}/whatsappBot/{telefone}` (passo atual, opções mostradas, pausa). Não guarda o texto das mensagens.

## Configuração

* Painel → Lembretes → **Atendimento automático no WhatsApp**: ligar, "Só para o celular de teste" e o celular de teste. Começa desligado e em modo de teste.
* Meta for Developers → app **Retoria lembretes** → WhatsApp → Configuração → Campos do webhook: assinar **messages** (já assinado) e **smb_message_echoes** (necessário para o robô saber que a profissional respondeu pelo celular).
* Nenhuma variável nova no Vercel. Usa `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` e `WHATSAPP_APP_SECRET`.

## Custo

Conversa iniciada pela cliente: as respostas nas 24 h seguintes (texto, listas e botões) não são cobradas pela Meta.

## Textos (28/12/2026)

* Ajustados a pedido do usuário: boas-vindas "Seja bem-vindo(a) à …"; lista de serviços só com os nomes (valor e duração aparecem na conferência); "pedido" trocado por "agendamento"/"remarcação"; o robô ensina *opções* e *recomeçar* (no lugar de "menu"), que também reabrem as opções.
