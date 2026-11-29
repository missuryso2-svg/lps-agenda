# K3-B.1 final — Ensaio Paid, fallback Node e SMTP

29/11/2026 · Base `76dda84` · `codex/staging-k2`

**NO-GO para executar a K3-B.2 e para o lançamento comercial.** Esta etapa preserva Workers Paid (US$ 5/mês antes de impostos), Supabase Free nos dois projetos, Resend Free, Images Free, Access, 1.000 ms de CPU no Worker de staging e a política de contenção de excedentes de US$ 0,01. Backup real, restauração isolada e MFA dos gestores continuam sendo condições antes de qualquer migration.

## Ensaio hospedado

Executado somente em staging protegido, com a versão `fa3b49f0-b6d9-4584-b5ec-cc498fb11c4a`, CPU de 1.000 ms, previews desligadas, Images Binding e Supabase de staging. Foram **92** requisições, incluindo calibração e Access, em **1 min 57,5 s**. O runner manteve intervalo mínimo de 550 ms entre inícios, gastou **29 ações de fixture/limpeza**, reservou 3.456 subrequests máximas pelo orçamento conservador do teste e submeteu **2 uploads**. O anônimo foi redirecionado ao Access. Login, renovação AAL2, agenda dia/semana, disponibilidade, QR, páginas financeiras e leitura autenticada passaram. Houve uma única gravação em duas solicitações concorrentes pelo mesmo horário. PNG inválido retornou 400 e o válido foi persistido como WebP transparente. A limpeza passou. [Execução](qa-k3-b1-final/hosted.jsonl)

| VUs | Requisições | Vazão | p50 / p95 / p99 |
| ---: | ---: | ---: | ---: |
| 1 | 21 | 1,07 req/s | 972 / 1.292 / 1.298 ms |
| 3 | 21 | 1,75 req/s | 1.020 / 1.493 / 1.495 ms |
| 5 | 21 | 1,66 req/s | 999 / 1.471 / 1.716 ms |

Nenhum 429, 5xx, 1102, 1103, erro de autorização ou duplicidade. A Cloudflare agregou 69 invocações, com CPU p50 de **37,19 ms**, p99 de **323,44 ms**, memória p99 de **71,04 MB** e wall p99 de **2,71 s**. A janela agregou trabalho dinâmico e não coincide com o total HTTP, que inclui Access e assets. As 69 invocações consumiriam até 69.000 ms mesmo se todas atingissem o limite, cerca de 0,23% da franquia de CPU. O ensaio usou a franquia contratada sem novo serviço ou aumento de orçamento. US$ 5/mês de base antes de impostos, sujeitos à reconciliação da fatura. [Métricas](qa-k3-b1-final/worker.json) · [Preço Workers Paid](https://developers.cloudflare.com/workers/platform/pricing/)

O gateway do Supabase registrou **836 chamadas** na janela (109 Auth, 569 REST, 155 RPC e 3 Storage, incluindo fixture e controles). Houve 0 respostas 5xx no recorte. Apenas 230 respostas declararam tamanho, somando 11.183 B; o subtotal não permite inferir bytes totais. O p95 do tempo upstream registrado foi **82,4 ms Auth**, **28 ms REST** e **18 ms RPC**. O PostgreSQL registrava uma sessão ativa e zero esperas por lock nas duas amostras de borda da janela. Essas amostras não medem saturação sustentada, CPU, I/O ou waits durante cada requisição. Os tempos internos curtos e a CPU menor que o tempo de parede indicam que a jornada acumula tempo entre chamadas. O ensaio não isola a contribuição da rede, do tempo de aplicação e de filas transitórias. Não usar como estimativa de capacidade máxima. [Subrequests](qa-k3-b1-final/upstream.json)

## Fallback Node compatível com a Vercel

**GO técnico local para o runtime Node da revisão testada.** Next.js 16.4.5 em build Turbopack e 37 migrations no Supabase local. Passaram Server Action de login e cookie SameSite, sessão financeira renovada com AAL2, negativa ao owner sem concessão, nonce diferente por resposta e CSP estrita, agenda diária e semanal, página financeira, agendamento, foco e 16 combinações de navegador. O TLS e o cookie Secure do domínio definitivo pertencem ao smoke hospedado futuro.

Sharp converteu logo para WebP 600×520 e foto para WebP 480×480, preservando transparência. PNG inválido foi rejeitado nas duas rotas, a foto foi persistida no bucket privado e a leitura de outro usuário foi negada. A primeira sonda usou imagem menor que 480 px e a expectativa incorreta de ampliação; a correção da fixture preservou a política de não ampliar imagens. A suíte transacional do trial rodou no banco de loopback e passou em cinco fases, incluindo concessão única, expiração, limites, Pix sintético idempotente e AAL2. O guard de fixture foi adaptado em memória para a base local já populada com contas sintéticas. Nenhum arquivo de migration mudou. [Node e Storage](qa-k3-b1-final/node-fallback.jsonl) · [Trial](qa-k3-b1-final/postgres-trial.log)

A prova é local, em Node, com a build atual e o Supabase descartável em loopback. Uma versão futura da Vercel deve ser gerada do commit homologado, com o mesmo contrato de variáveis, CSP, callbacks HTTPS, SMTP, acesso ao Storage, flags e versão de schema. O ambiente anterior da Vercel fica disponível. Antes de usar fallback após a janela, verificar o artefato aprovado e rodar smoke com acesso restrito. Rollback de tráfego não desfaz alterações de dados.

## SMTP direto e Supabase Auth

**SMTP real ainda pendente de habilitar entrega autenticada.** `smtp.resend.com:587` anunciou STARTTLS e negociou **TLS 1.3** com certificado e hostname validados. GoTrue local enviou confirmação e recuperação a Mailpit, e os testes confirmaram callback em loopback, uso único, troca de senha e expiração com fixture controlada. O processo não enviou e-mail externo. A chave de staging segue protegida no hook. A credencial temporária ou seu fornecimento por via local segura ainda requer a decisão solicitada ao proprietário. SPF, DKIM e DMARC de uma mensagem real enviada via SMTP e evidência da caixa de entrada/spam seguem pendentes. A comprovação anterior de SPF, DKIM e DMARC via hook HTTPS é evidência distinta.

O [verificador de transporte](../scripts/ops/resend-smtp-qa.py) permite handshake sem credencial. O [ensaio local](../tests/integration/k3b1-smtp-mailpit.mjs) tem opção `--resend` para encaminhar, após aprovação, uma confirmação e uma recuperação do GoTrue local via SMTP autenticado. Fornecer `LPS_SMTP_QA_RECIPIENT` com o destinatário já aprovado e `LPS_QA_RESEND_SMTP_KEY` ao processo por meio local seguro. O script verifica o destinatário do MIME e restringe o envelope a ele, recusando cópias e assuntos divergentes. O ensaio de expiração extra fica no Mailpit. [STARTTLS](qa-k3-b1-final/smtp-transport.jsonl) · [Prova Mailpit](qa-k3-b1-final/mailpit.log)

O ensaio real exige credencial **Sending access** limitada a `mail.lpsagenda.com.br`, guardada fora do Git, e o destinatário único já aprovado. Os links precisam ser emitidos pela instância GoTrue descartável e apontar a ela e ao callback local. Usar templates atuais, tracking desligado, uma confirmação e uma recuperação, e expiração controlada sem aumentar a franquia autorizada. Se a estação usar Mailpit como captura, encaminhar as mensagens capturadas ao SMTP do Resend só após validar o envelope e o destinatário, e registrar que a captura é local. A verificação deve registrar recebimento na caixa de entrada ou spam e somente os resultados de SPF/DKIM/DMARC e do TLS. A aceitação pelo SMTP não comprova entrega. Nunca copiar os links, códigos, cabeçalhos individuais ou segredos para os logs.

Plano de proteção de Auth para a aprovação futura:

1. Configurar Turnstile no próprio Supabase Auth para cadastro e recuperação. Guardar secret no provedor e servidor, permitir o hostname aprovado e encaminhar `options.captchaToken` nas chamadas de Auth. Manter renovação e uso único do desafio, mensagens neutras de recuperação e bloqueio do cadastro enquanto o piloto aguarda.
2. Usar chave pública de widget e CSP restrita para `challenges.cloudflare.com`. Conferir nonce e dependências em `script-src` e `frame-src`. Cobrir token ausente, inválido, repetido e válido em teste positivo isolado, inclusive chamada **direta** a GoTrue. A regra da zona ou do Worker não governa `*.supabase.co`.
3. Antes de abrir um piloto por convite, o hook Before User Created deve conferir lista ou convite válido e identidade, com reserva da concessão no banco. Isso cobre Auth direto na criação. A recuperação precisa de CAPTCHA, rate limit e controle do caminho de envio, pois usa contas existentes. Manter a regra de uma concessão de trial e conter envio por IP e destinatário, com mensagens e códigos de resposta que não revelem existência de conta.
4. Manter limite inicial de quatro mensagens/hora, monitorar totais Free do Resend e interromper antes da franquia. Homologar Reply-To em caixa monitorada, autenticação do remetente, bounce, spam e entrega real. Em falha, fechar envios de QA e revogar a credencial temporária. O hook restritivo de staging fica intacto.

[SMTP Resend](https://resend.com/docs/send-with-smtp) · [SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp) · [CAPTCHA no Auth](https://supabase.com/docs/guides/auth/auth-captcha) · [Rate limits](https://supabase.com/docs/guides/auth/rate-limits) · [Hook de criação](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook)

## Backup, MFA, acessibilidade e migrações

- O executor cifrado da K3-B.1 permanece preparado. O destino e a máquina ainda dependem do proprietário. Depois de aprovados, gerar e restaurar a cópia real em um ambiente isolado e comprovar RPO de 24 h e RTO de quatro horas. Os dados reais ficam fora do staging cotidiano. Fazer backup adicional verificado antes da janela.
- Sessão mantida em **terça-feira, 01/12/2026, 19h–19h45 BRT**. De 19h a 19h30 confirmar os dois gestores em canal privado, cadastrar TOTP no dispositivo de cada pessoa, efetuar o desafio e confirmar AAL2. Registrar só a evidência de sucesso e o papel. De 19h30 a 19h45, executar o roteiro em loopback com owner e gestor sintéticos no NVDA ou Narrador, registrando nomes, ordem, mensagem de erro e foco nos modais. O teste audível e a validação dos gestores reais aguardam essa sessão.
- Janela proposta **quarta-feira, 02/12/2026, 22h–00h BRT**. Ela depende de backup real restaurado, validação dos gestores reais, fallback compatível e aprovação explícita. Manter gates fechados e repetir check de ledger, RLS, roles, Storage, agenda e financeiro antes de cada grupo de migrations. Reagendar se alguma condição falhar. Nenhuma migration foi aplicada nesta etapa.

[Backup e recuperação](backup-and-restore.md#rotina-própria-supabase-free) · [Roteiro MFA e acessibilidade](production-infrastructure-k3-b1.md#sessão-de-gestores-e-acessibilidade)

## Consolidação jurídica para o proprietário

| Decisão ou informação | Aplicação |
| --- | --- |
| Razão social, CNPJ se aplicável, endereço oficial e identificação da operação | Identificar a parte contratante e o controlador nos Termos e na Política. |
| Caixa de suporte monitorada e canal de solicitações de titulares | Publicar os contatos, definir responsáveis e prazos. Se o domínio transacional continuar sem recebimento, fornecer outro endereço funcional para Reply-To. |
| Cancelamento, reembolso, prazos, efeitos e histórico de cobranças legadas | Aprovar comunicação, tratamento dos acordos manuais Pix e exceções legais. |
| Público elegível para o Premium e regras de expiração | Preservar sete dias grátis e ausência de conversão ou cobrança automática. Documentar corte de novas reservas e preservação de histórico. |
| Retenção por tipo de dado, exceções, descarte e restauração | Abranger conta, clientes, agenda, mídia, trilha, comprovantes e backups. Definir como reaplicar exclusões após restauração. |
| Operadores e transferências, responsabilidade por incidentes e atendimento da barbearia | Atribuir papéis por finalidade, documentar contratos com fornecedores e revisar com jurídico. |

[Termos revisados na K3-B.1](../src/app/termos/page.tsx) · [Privacidade](../src/app/privacidade/page.tsx) · [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)

## Regressões e entrega

- Vitest: **856/856 em 44 arquivos**, com `--maxWorkers=2`. A primeira execução em paralelo com a QA excedeu o timeout de 5 s no teste de referências a segredos. Na repetição, esse teste passou em menos de 1 s e toda a suíte concluiu sem mudanças nos timeouts.
- Typecheck, lint, build Next.js, `git diff --check` e Gitleaks passaram. As regressões de execução foram o ensaio Paid, o fallback Node em loopback, PostgreSQL em rollback, Mailpit e STARTTLS Resend. Nenhum e-mail externo foi disparado.
- Sem deploy da aplicação nesta etapa. O trabalho fica em `codex/staging-k2`. Os únicos dados hospedados escritos e removidos foram as fixtures sintéticas de staging. O backup diário e o Auth de produção permaneceram fora da execução. [Evidências](qa-k3-b1-final/)

[Relatório K3-B.1](production-infrastructure-k3-b1.md) · [Checklist pré-lançamento](pre-launch-checklist.md)
