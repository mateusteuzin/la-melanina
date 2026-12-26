# Reservas com sinal via Pix

A cliente escolhe o atendimento, revisa os dados e toca em **Reservar e ver Pix**. A partir desse momento tem três horas para pagar R$ 15 e tocar em **Já paguei**. O mesmo navegador mostra **Voltar ao Pix** se a janela for fechada. O horário do estúdio segue o fuso de Fortaleza.

O código Pix é fixo e continua aceito pelo banco mesmo depois que a vaga vence. Se a cliente pagou e perdeu o prazo, peça o comprovante e verifique a conta e a disponibilidade antes de remarcar. Evite um segundo pagamento.

## Rotina da Mayara

- **Aguardando Pix até…** indica uma reserva temporária. O sistema libera a vaga ao vencer o prazo, mesmo com o site fechado. A verificação automática roda a cada minuto.
- **Pix informado · conferir** indica apenas que a cliente tocou em **Já paguei**. O prazo para. Confira o comprovante e a conta, registre o sinal em **Pagamento** e confirme a reserva. Se o Pix não chegou, cancele manualmente após conferir com a cliente.
- Registrar um pagamento, confirmar ou remarcar encerra o prazo automático. Pedidos anteriores à atualização e os criados no painel não recebem prazo.
- **Agenda → Filtros → Situação → Cancelado** mostra as reservas arquivadas por data ou mês. A ficha oferece **Avisar cancelamento no WhatsApp**. Revise a mensagem e toque em enviar. O site não dispara WhatsApp sozinho.
- Se um sinal foi devolvido, registre a devolução. Um valor que entrou e ficou no caixa permanece identificado como retido, sem gerar saldo a receber.
- A cliente pode ativar o aviso de vencimento no próprio dispositivo em navegadores compatíveis. A entrega depende da permissão e do serviço de notificações do navegador. O aviso automático se refere ao vencimento do prazo.

## Operação

As migrações `pix_reservations`, `pix_expiration_cron` e `pix_expiry_notifications` dependem das regras de agendamento já instaladas. A rotina de expiração usa a mesma trava transacional das operações do painel. Não edite o histórico de agendamentos para testar o prazo. Os testes de `npm test` usam uma base separada em memória.

A função Supabase `pix-expiry` autentica a chamada interna do pg_net com o segredo do Vault validado pela RPC restrita à função de servidor. Ao republicar, preserve a autenticação interna da função e a configuração `verify_jwt = false`. A chave privada de Web Push fica no Vault. O navegador só lê a chave pública. A sessão e o destino da notificação são temporários. As sessões com mais de 24 horas são removidas na rotina horária sem apagar agendamentos. Para instalar em outro projeto, ajuste a URL do worker na migração antes de aplicá-la.

Confira o histórico de execução de `la-melanina-expire-pix` e `la-melanina-pix-push` no Supabase Cron. O envio de notificações é independente do cancelamento. O worker tenta até quatro vezes e utiliza apenas destinos de Web Push permitidos. Nenhum telefone, nome ou dado de pagamento é enviado ao serviço de push.
