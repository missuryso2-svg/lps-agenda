# Política comercial e de privacidade · rascunho

4 de dezembro de 2026 · Brasil

## Identificação e canais

- Nome comercial **LPS Agenda**, site **lpsagenda.com.br** e idioma português do Brasil.
- O responsável e a rua informados constam da folha de identificação privada do operador. O endereço ainda está incompleto. CNPJ, enquadramento jurídico e identificação contratual definitiva estão em definição. Validar os campos e obter autorização expressa para divulgação do endereço antes da publicação.
- O proprietário confirmou o WhatsApp comercial, a caixa monitorada e a página de contato para suporte, atendimento comercial, cancelamento, reembolso e direitos dos titulares. O site usa a configuração central de atendimento. [Configuração de atendimento](../src/lib/support.ts) · [Página de contato](../src/app/contato/page.tsx)
- O horário proposto é de segunda a sexta das 8h às 18h e sábado das 8h às 12h, no horário de Brasília. Domingos e feriados ficam fora do atendimento regular. Primeira resposta em até um dia útil. Confirmar equipe e horário antes de oferecer esse prazo.
- O remetente transacional é LPS Agenda, `contato@mail.lpsagenda.com.br`. Os templates indicam a caixa oficial e o WhatsApp, e avisam que o remetente não recebe respostas. O recebimento no Resend permanece desativado. A estratégia preferencial é SMTP direto após homologação hospedada.

## Condições aprovadas para orientar o piloto

O proprietário aprovou as diretrizes abaixo em 4 de dezembro de 2026. A redação contratual e a abertura comercial dependem da revisão jurídica e contábil e da aprovação final do piloto.

| Tema | Condição |
| --- | --- |
| Trial Premium | Sete dias grátis para a primeira barbearia elegível, uma única vez, com até dez profissionais ativos. Sem cartão obrigatório, cobrança automática ou conversão automática. |
| Contratação | Aceitação expressa da oferta com plano, valor, vigência e vencimento. Pagamento por Pix com conferência manual. As assinaturas legadas seguem seus próprios contratos. |
| Cancelamento e reativação | Solicitação pelos canais oficiais, sem multa de fidelidade. Em regra, preservar acesso até o vencimento pago, com interrupção de novas cobranças após o cancelamento. A reativação depende de nova contratação. |
| Reembolso | Integral para direito de arrependimento quando aplicável e restituição de cobranças indevidas ou pagamentos duplicados. O período gratuito preserva o direito legal de arrependimento. Outros pedidos seguem o contrato e os direitos legais aplicáveis. |
| Expiração | Bloqueia novas reservas online. Preserva as reservas existentes e o acesso ao histórico conforme permissões e retenção. Encerramento definitivo e exclusão de conta têm fluxo distinto. |
| Exportação | O canal de suporte recebe solicitações de acesso ou exportação, sujeitas a verificação de identidade e escopo. O fluxo de exportação, o canal seguro de entrega, os prazos e o responsável ainda precisam ser definidos. |

[Minuta de Termos](../src/app/termos/page.tsx) · [Código de Defesa do Consumidor](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)

## Tratamento de dados e fornecedores

A operação do LPS Agenda responde como controladora pelas finalidades de conta, suporte, segurança e relação comercial. A barbearia decide as finalidades da agenda e do cadastro dos próprios clientes. Nessa finalidade, a plataforma presta o serviço sob instruções legítimas da barbearia. Confirmar a base legal por finalidade e manter o canal de direitos do titular. A rotina deve prever verificação proporcional de identidade, registro do pedido, correção, exportação, bloqueio ou exclusão quando cabíveis e tratamento de obrigações de conservação.

| Fornecedor | Finalidade ou escopo |
| --- | --- |
| Cloudflare | Workers, entrega e segurança, Access para QA, DNS e processamento de imagens. Turnstile sujeito a ativação por ambiente. |
| Supabase | Banco, autenticação e armazenamento. |
| Resend | Entrega transacional. |
| Google e WhatsApp | E-mail de suporte e privacidade, e conversa comercial iniciada pelo usuário. |
| Asaas | Contratos legados, se aplicável. Fluxo Pix novo segue conferência manual. |
| Vercel | Implantação legada. Candidata hospedada bloqueada. |
| GitHub | Controle de versão e entrega técnica. Dados de clientes e credenciais devem permanecer fora do repositório. |

Inventariar países e regiões efetivas de processamento, acesso por suporte, suboperadores e transferências subsequentes. Revisar contratos, mecanismo de transferência internacional aplicável e redação pública antes do lançamento. Em incidente, conter, preservar evidências com acesso restrito, avaliar exposição e risco, avisar a barbearia quando ela for controladora e observar comunicações legalmente aplicáveis a titulares e ANPD. Definir responsáveis e prazos no roteiro de incidentes. A minuta aguarda revisão jurídica.

[Minuta de Privacidade](../src/app/privacidade/page.tsx) · [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm) · [ANPD sobre transferência internacional](https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados)

## Retenção proposta

| Dado | Prazo ou critério |
| --- | --- |
| Conta e perfil | Durante a utilização e até 90 dias após encerramento definitivo. |
| Clientes e agendamentos | Durante a contratação e até 90 dias após encerramento definitivo. Para cadastros de clientes, observar instruções legítimas da barbearia. |
| Fotos e logos | Até 30 dias após exclusão definitiva. |
| Suporte | Até 12 meses. |
| Diagnóstico técnico | Até 30 dias. |
| Registros legais de acesso | Seis meses quando aplicável. |
| Auditoria de segurança | Até 12 meses conforme necessidade. |
| Fiscal e financeiro | Prazo legal aplicável. Cinco anos como referência preliminar para revisão contábil e jurídica. |
| Backups cifrados | Até 90 dias, sujeito à política definitiva. Bloquear uso fora de recuperação, reaplicar exclusões válidas após restauração e harmonizar com a proposta anterior de retenção do backup. |
| Dados sintéticos | Excluir após homologação pelo procedimento autorizado. |

O proprietário aprovou preliminarmente os prazos em 4 de dezembro de 2026. A definição final depende das obrigações de conservação e dos direitos dos titulares por categoria. A política de execução, as exceções, os responsáveis e a trilha aguardam revisão jurídica e operacional. Os backups permanecem manuais, cifrados com AES-256-GCM e chave operacional protegida por DPAPI. A recuperação independente do computador segue sem comprovação.

[Marco Civil da Internet](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm) · [Runbook de backup](backup-and-restore.md)
