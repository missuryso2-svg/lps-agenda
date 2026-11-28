# K3-A.1 — SMTP e homologação do trial

**28/11/2026 · homologação pendente. NO-GO para avançar à K3-B e para lançamento comercial.** Base `40c3253` em `codex/staging-k2`. O destinatário único foi reconfirmado em canal privado. O mantenedor autorizou a transição interna do Registro.br, inclusive se o registrador precisar mudar os NS do próprio serviço ou o DS. A delegação para a Cloudflare segue fora do escopo. A publicação sem gravar o Null MX expressamente também foi autorizada após o Registro.br rejeitar o valor padrão `0 .`.

## Retomada após o checkpoint `93e1814`

O painel do Registro.br confirmou em leitura que a transição interna seguia ativa. Os cinco registros salvos continuam no painel. Nenhuma configuração foi modificada nem houve nova gravação.

| Consulta | Resultado da retomada |
| --- | --- |
| Delegação | `a.dns.br` e `b.dns.br`, autoritativos de `com.br`, devolveram o referral para `a.auto.dns.br` e `b.auto.dns.br`. Google e Cloudflare confirmaram os mesmos NS. |
| SOA | Os dois autoritativos da zona e os dois resolvedores reportaram serial `2026332880` e primário `a.auto.dns.br`. |
| DNSSEC | DNSKEY algoritmo 13 no filho, com RRSIG usando key tag 33150. O pai retornou NOERROR sem DS e com prova de ausência na seção de autoridade. A assinatura da zona existe, mas a cadeia de confiança até o filho ainda não está estabelecida. A presença isolada de AD em resposta do cache do Google não substitui o DS do pai. |
| SPF, DMARC e Null MX | Ambos os autoritativos devolveram `v=spf1 -all`, `v=DMARC1; p=reject;` e MX `0 .`. Google e Cloudflare devolveram os mesmos valores. O Null MX está presente na zona publicada atual. Seu estado após o fim da transição permanece a confirmar. |
| Registros do Resend | TXT `resend._domainkey.mail` e CNAMEs `rsend.mail` e `send.mail` coincidem no painel com a [proposta aprovada](qa-k3-a/resend-dns-proposto.json). Ambos os autoritativos e os dois resolvedores retornaram NXDOMAIN para os três nomes. A divergência está entre o painel e a zona servida, também sem usar cache recursivo. |
| Saúde da resolução | Nenhuma consulta da matriz retornou SERVFAIL. |

As consultas diretas usaram TCP, sem recursão e com DNSSEC solicitado. A confirmação do Resend depende de os três valores aparecerem nos dois autoritativos e a cadeia validar nos resolvedores públicos. Não houve solicitação de verificação, criação de credencial, ativação SMTP, envio de e-mail, abertura de signup ou teste de trial hospedado nesta retomada. O custo adicional continuou em **US$ 0**. [Consultas autoritativas](qa-k3-a1/dns-retomada-autoritativos.jsonl) · [Google e Cloudflare](qa-k3-a1/dns-retomada-resolvedores.jsonl)

## Restrição de destinatário antes da abertura

O Worker protegido e a validação do formulário não constituem uma restrição no Supabase Auth. O hook `Before User Created` pode vetar novas contas, mas não intercepta envios para contas existentes, como recuperação de senha ou mudança de e-mail. A credencial do Resend restrita ao domínio limita o remetente. A configuração direta de SMTP discutida aqui não demonstrou uma lista de destinatários. Cadastro público e os gates manual e automático foram confirmados fechados.

Uma solução de QA é um **Send Email Hook** exclusivo de staging, com verificação da assinatura, segredo local do projeto, lista de um único endereço exato e política que recusa por padrão ações fora de confirmação de cadastro e recuperação. O handler só envia após validar destinatário e callback, reutiliza os templates profissionais, limita o fluxo a quatro envios por hora e não registra tokens ou endereços. O hook nativo substitui o transporte direto do Supabase. Enviar pelo Resend via HTTPS mudaria o método expressamente solicitado. Para manter STARTTLS com o Resend como destino, usar um relay SMTP controlado que rejeite todo RCPT fora da lista antes de retransmitir. O endpoint Supabase nesse caso seria o relay, e sua disponibilidade e custo de US$ 0 precisam ser confirmados. Nenhuma dessas alternativas foi implantada nesta retomada. [Before User Created Hook](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook) · [Send Email Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook)

Antes de abrir o cadastro, provar a recusa de destinatário não autorizado com uma sonda sintética em ambiente descartável e zero tentativas SMTP externas, cobrindo signup, recuperação de conta existente, reenvio e mudança de e-mail diretamente pela API. Provar também rejeição de requisição sem assinatura válida na alternativa com hook. A aceitação e entrega para o único destinatário aprovado precisam ser verificadas em staging antes de habilitar o gate automático. Encerrar o teste com `disable_signup=true` e os dois gates falsos, inclusive em falha. Sem essa prova, manter o cadastro fechado.

**Verificações da retomada.** Vitest **838/838**, 43 arquivos. A leitura do endpoint Auth confirmou `disable_signup=true`, provedor de e-mail ativo e confirmação automática desativada. A leitura do banco confirmou 37 migrations e ambos os gates falsos. A sonda anônima do Worker retornou HTTP 302 para o Access. A verificação de consistência dos logs confirmou seis NXDOMAIN autoritativos dos nomes Resend, SOA idêntico e ausência de DS e SERVFAIL.

**Parecer atual: NO-GO para K3-B.** Dependências independentes: publicação e DNSSEC verificados, restrição de destinatário demonstrada, entrega SMTP e jornada de trial protegida com evidências visuais. Nenhuma alteração aguardando revisão foi aplicada.

## Conferência DNS e Resend

O painel do Registro.br mostrou o modo básico com os campos de site e servidor de e-mail vazios. O aviso do modo avançado condiciona o retorno ao básico a uma espera de duas horas. A ajuda oficial diz que o retorno envolve troca de servidores. O painel não identificou antecipadamente os NS e DS do avanço. O modo avançado foi ativado após a autorização adicional. O painel entrou em transição e bloqueou a edição da zona, exibindo um aviso para tentar novamente em alguns minutos e um prazo de aproximadamente duas horas para eventual delegação externa. Nenhuma delegação externa foi solicitada. A zona avançada abriu sem registros editáveis. O Registro.br rejeitou a reentrada explícita de `0 .`. O lote aceito preservou SPF e DMARC com os valores originais e adicionou os três registros Resend. O painel exibiu sucesso e os cinco registros reapareceram em leitura após salvar. [Características técnicas](https://registro.br/tecnologia/caracteristicas-tecnicas/) · [Ajuda do Registro.br](https://registro.br/ajuda/gerenciamento-de-conta/)

A [sonda DNSSEC anterior à mudança](qa-k3-a1/dns-preflight.jsonl) retornou respostas autenticadas. A delegação observada era `a.auto.dns.br` e `b.auto.dns.br`, DS 33150/13/2, SOA serial 2026332870. O apex preservava Null MX `0 .` e SPF `v=spf1 -all`. O DMARC seguia `v=DMARC1; p=reject;`. Os três nomes a adicionar retornaram NXDOMAIN, sem colisão visível. O inventário cobre os nomes consultados e não enumera a zona inteira. A primeira sonda durante a transição ainda confirmou os mesmos NS, DS, MX, SPF e DMARC. Sondas posteriores de dois resolvedores observaram os mesmos NS e ausência do DS no pai. A cadeia DNSSEC não estava validada nessa fase. A consulta direta aos autoritativos sofreu timeout no host de QA. O [checkpoint posterior à gravação](qa-k3-a1/dns-pos-gravacao.jsonl) ainda mostrou NXDOMAIN para os três nomes nos dois resolvedores consultados. O Null MX ainda apareceu nas respostas e será reconferido após a propagação. Os dois resolvedores continuavam sem resposta DS.

O painel do Resend mostrou os três valores idênticos aos [aprovados](qa-k3-a/resend-dns-proposto.json), incluindo a chave DKIM pública completa, `rsend-sae1.forge.rmta.net` e `send.forge.rmta.net`. Domínio `mail.lpsagenda.com.br` em `not started`, recebimento desativado e plano Transactional Free. O painel mostrou 0 envios dos 100/dia e 3.000/mês. Custo adicional efetivo nesta execução de **US$ 0**. Remetente aprovado **LPS Agenda <contato@mail.lpsagenda.com.br>**.

Acompanhar os registros gravados no painel e verificar o resultado em cada NS efetivamente delegado, incluindo Null MX, SPF e DMARC. Comparar NS, DS e DNSKEY com a linha de base e validar a cadeia em resolvedor DNSSEC, sem transferir para a Cloudflare. Solicitar a verificação do Resend depois de confirmar TXT e CNAMEs publicados.

## Estado da homologação

| Verificação | Estado observado |
| --- | --- |
| Publicação dos três registros | Os três registros foram gravados no painel. A propagação, a presença do Null MX implícito e a recuperação da cadeia DNSSEC ainda aguardam verificação. A transição interna do Registro.br continua ativa. |
| Verificação do domínio e cabeçalhos SPF, DKIM e DMARC | Pendente de DNS e entrega real. |
| SMTP e tracking de links | SMTP pendente. Nenhuma credencial criada e nenhum SMTP configurado nesta etapa. O painel Resend oferecia configurar tracking, sem subdomínio de rastreamento ativo. |
| Staging `kffhoimijhsddodqxezs` | 37 migrations. Consulta SQL somente leitura confirmou gates manual e automático em `false`. |
| Supabase Auth de staging | API de configurações confirmou `disable_signup=true`, provedor de e-mail ativo e confirmação automática desativada. A Site URL foi atualizada de localhost para a origem HTTPS do Worker de staging. O painel confirmou o callback exato e as variantes de cadastro e recuperação com `next`. |
| Ingresso do Worker | Sonda HTTPS anônima recebeu HTTP 302 do Cloudflare Access. |
| Entrega, inbox/spam, confirmação, recuperação, callbacks e cookies | Pendente no ambiente hospedado. Nenhuma mensagem enviada nesta etapa. |
| Jornada do trial e screenshots | Pendente da validação SMTP. O ensaio local da K3-A continua disponível como evidência separada. |

Após a verificação do domínio, usar somente o projeto de staging para credencial de envio restrita ao domínio, `smtp.resend.com:587` com STARTTLS, usuário `resend`, quatro e-mails por hora, templates da K3-A e tracking de links desativado. A configuração HTTPS de callbacks foi salva. Validar seu funcionamento durante a jornada real de cadastro e recuperação. O Access protege o Worker. Antes de abrir signup, verificar também a restrição de destinatários no fluxo que chama o Auth, pois o hostname do Supabase está fora do Access. Monitorar o consumo agregado do Resend e limitar o teste ao destinatário aprovado.

Durante o ensaio, manter o gate manual fechado e ativar apenas o automático durante a janela do teste, pois a condição da migration 33 exige gate manual desligado. Após entrega validada, registrar a jornada com screenshots sanitizadas de onboarding, modal, dias restantes, equipe, reserva sintética, expiração e conversão manual sem cobrança. Usar fixtures com identificação inequívoca, garantir concessão única e, mesmo com erro, fechar signup e ambos os gates e validar os três estados por leitura. Produção, Vercel e a zona da Cloudflare ficaram sem mudanças nesta execução.

**Verificação local nesta etapa.** Vitest 838/838 em 43 arquivos. A suíte local não substitui a prova de entrega real. Sonda SMTP local negociou STARTTLS com TLS 1.3 e certificado válido no endpoint Resend, sem autenticação ou envio.

[Relatório K3-A](production-infrastructure-k3-a.md) · [SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp) · [SMTP Resend](https://resend.com/docs/send-with-smtp)
