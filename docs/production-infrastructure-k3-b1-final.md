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

### Pré-verificação da Vercel hospedada

**NO-GO para o smoke hospedado.** A API confirma Vercel Authentication ativa com escopo `all` no projeto existente. Sua implantação mais recente é `production` e corresponde a `8d1e18b`, anterior à candidata. A consulta de billing de Rolling Releases retornou `plan_not_supported` e a consulta de ambientes customizados retornou lista vazia. As respostas são compatíveis com Hobby, mas a API disponível não expôs o nome do plano nem confirmou o custo marginal de uma prévia. A Vercel limita Hobby a uso pessoal e não comercial. As leituras também não comprovaram o isolamento das variáveis Preview para o projeto Supabase de staging. Nenhum deployment foi criado.

Quando o plano, o escopo autorizado e o custo forem comprovados, usar uma prévia sem alias e sem promoção, fixar o commit candidato e validar antes da build que `NEXT_PUBLIC_SUPABASE_URL`, a chave pública e qualquer credencial de servidor pertencem a `kffhoimijhsddodqxezs`. Configurar callbacks HTTPS exclusivamente na prévia de staging e conferir a versão 37 do ledger. Antes do login, verificar com cliente anônimo que página, assets e API passam pela proteção. Com sessão autorizada, rodar a matriz já validada em Node e complementar cookie Secure e callbacks HTTPS. A matriz cobre login, CSP com nonce, Sharp por imagem válida e inválida, Storage privado com isolamento, MFA AAL2 financeiro, agenda com conflito e trial com fixtures descartáveis ou rollback. Registrar a revisão e o destino consultado, sem valores de credenciais.

[Plano Hobby](https://vercel.com/docs/plans/hobby) · [Regras de uso](https://vercel.com/docs/limits/fair-use-guidelines) · [Proteção de deployments](https://vercel.com/docs/deployment-protection)

## SMTP direto, entrega e revogação

**GO para entrega SMTP externa a partir da QA local.** Em 29/11/2026, GoTrue v2.197.0 em loopback e Mailpit geraram as mensagens com os templates profissionais. O verificador encaminhou o MIME de confirmação e o de recuperação a `smtp.resend.com:587`. Usou STARTTLS com validação de certificado e hostname, usuário `resend` e remetente LPS Agenda, `contato@mail.lpsagenda.com.br`. O Resend marcou as duas mensagens como entregues. O Gmail mostrou uma mensagem nova de cada assunto às 17h05 BRT, ambas na caixa de entrada da conta de QA. As conversas agrupavam também mensagens de etapas anteriores.

- A chave temporária tinha **Sending access** exclusivo para `mail.lpsagenda.com.br`. Foi inserida em prompt mascarado, usada apenas no processo local e revogada após os envios. A lista recarregada confirmou a ausência da chave temporária e a presença da chave do hook existente.
- O wrapper encaminhou duas mensagens, sem reenvio, com um único destinatário aprovado no envelope SMTP. Validou To e recusou cópias e assuntos divergentes. A regressão anterior de recusa de destinatários permanece registrada. GoTrue local confirmou callback em loopback, uso único, troca de senha e expiração. O terceiro e-mail, usado para simular expiração, ficou no Mailpit. Os links das mensagens entregues foram consumidos no ensaio.
- SPF, DKIM e DMARC passaram para a recuperação SMTP, conforme o resumo do Gmail fornecido pelo destinatário. O Windows encerrou o Computer Use ao abrir **Mostrar original** porque perdeu a identificação confiável da URL. A confirmação SMTP chegou à caixa de entrada e ainda aguarda leitura dos três resultados. A instalação em Auth hospedado e seus callbacks HTTPS permanecem pendentes.
- O hook restritivo de staging e o Auth de produção ficaram fora da operação. Dois envios no Resend Free, com US$ 0 de custo incremental previsto. Quatro envios por hora continuam como ponto de partida para futura instalação. A franquia do provedor e a cota agregada de Auth ficaram fora do ensaio.

[Execução sanitizada](qa-k3-b1-final/smtp-real.log) · [Guarda de destinatários](qa-k3-b1-final/smtp-guard.log) · [SMTP Resend](https://resend.com/docs/send-with-smtp) · [Cotas do Resend](https://resend.com/docs/knowledge-base/account-quotas-and-limits) · [SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp)

## Turnstile no Supabase Auth

**GO para a prova local do controle nativo.** A suíte inicia uma réplica temporária de GoTrue v2.197.0 com porta publicada exclusivamente no loopback. Usa banco sintético, Mailpit e as chaves públicas de teste do Cloudflare Siteverify. Cadastro, login e recuperação diretamente na API passaram com desafio aceito. Os três endpoints responderam 400 e `captcha_failed` sem token, com resposta de teste inválida e com resposta de teste `timeout-or-duplicate`. A última resposta é produzida pela chave de teste oficial. O replay de um token real no navegador continua pendente. Um e-mail conhecido e um inexistente tiveram resposta HTTP 200 com corpo idêntico. Só a conta existente gerou mensagem. O intervalo por destinatário foi testado com 1h, retornou 429 na solicitação seguinte e suprimiu a mensagem adicional. O usuário de teste e as réplicas foram removidos.

### Ativação futura no ambiente autorizado

1. Criar widget específico do staging com a lista de hostnames autorizados. Configurar o secret exclusivamente em **Auth → Bot and Abuse Protection** no projeto de staging. Publicar apenas a sitekey no aplicativo. Manter o Send Email Hook e os gates fechados. Ensaiar cadastro inicialmente em instância descartável com destinatários restritos.
2. Carregar o widget explicitamente em login, cadastro e recuperação, com script de `https://challenges.cloudflare.com` e origem permitida somente em `script-src` e `frame-src`, preservando o nonce e a política restante. Validar a entrada e encaminhar `options.captchaToken` para `signInWithPassword`, `signUp` e `resetPasswordForEmail`. Reiniciar o widget após tentativa, expiração ou erro e manter respostas neutras na aplicação.
3. Homologar antes de abrir cadastro comercial. Enviar o mesmo token real válido duas vezes e comprovar a rejeição do segundo pedido. Repetir a matriz na aplicação e diretamente na API Auth, incluindo limites e ausência de e-mail para abortos. Conferir a cota agregada por configuração e em QA descartável. Cloudflare Access e WAF do aplicativo ficam fora do caminho de `*.supabase.co`.
4. Antes do piloto por convite, validar o hook **Before User Created** com a política de elegibilidade aprovada, além da restrição do caminho de envio. Preservar a concessão única do trial. O widget no aplicativo e a ativação hospedada seguem pendentes.

[Ensaio reproduzível](../tests/integration/k3b1-turnstile-local.mjs) · [Resultados](qa-k3-b1-final/turnstile-local.log) · [Antiabuso Supabase](https://supabase.com/docs/guides/auth/auth-captcha) · [Limites de Auth](https://supabase.com/docs/guides/auth/rate-limits) · [Chaves de teste Cloudflare](https://developers.cloudflare.com/turnstile/troubleshooting/testing/)


## Backup, MFA, acessibilidade e migrações

- O executor cifrado da K3-B.1 permanece preparado. O destino e a máquina ainda dependem do proprietário. Depois de aprovados, gerar e restaurar a cópia real em um ambiente isolado e comprovar RPO de 24 h e RTO de quatro horas. Os dados reais ficam fora do staging cotidiano. Fazer backup adicional verificado antes da janela.
- Sessão mantida em **terça-feira, 01/12/2026, 19h–19h45 BRT**. De 19h a 19h30 confirmar os dois gestores em canal privado, cadastrar TOTP no dispositivo de cada pessoa, efetuar o desafio e confirmar AAL2. Registrar só a evidência de sucesso e o papel. De 19h30 a 19h45, executar o roteiro em loopback com owner e gestor sintéticos no NVDA ou Narrador, registrando nomes, ordem, mensagem de erro e foco nos modais. O teste audível e a validação dos gestores reais aguardam essa sessão.
- Janela proposta **quarta-feira, 02/12/2026, 22h–00h BRT**. Ela depende de backup real restaurado, validação dos gestores reais, fallback compatível e aprovação explícita. Manter gates fechados e repetir check de ledger, RLS, roles, Storage, agenda e financeiro antes de cada grupo de migrations. Reagendar se alguma condição falhar. Nenhuma migration foi aplicada nesta etapa.

[Backup e recuperação](backup-and-restore.md#rotina-própria-supabase-free) · [Roteiro MFA e acessibilidade](production-infrastructure-k3-b1.md#sessão-de-gestores-e-acessibilidade)

### Comandos do backup após aprovação

No executor aprovado, iniciar uma sessão PowerShell com o cofre de segredos e os parâmetros documentados no runbook. Usar os caminhos reais aprovados em `LPS_BACKUP_REPOSITORY`, `LPS_BACKUP_DESTINATION` e `LPS_BACKUP_RECOVERY_CONFIG`. Somente então definir `LPS_BACKUP_DESTINATION_APPROVED=1`. O backup usa TLS `verify-full` e PostgreSQL na porta 5432. Para restaurar, obter `LPS_BACKUP_SET` do conjunto verificado e `LPS_BACKUP_RESTORE_DIR` de um volume cifrado e isolado.

```powershell
$runner = Join-Path $env:LPS_BACKUP_REPOSITORY 'scripts/ops/supabase-free-backup.mjs'
node $runner backup $env:LPS_BACKUP_DESTINATION $env:LPS_BACKUP_RECOVERY_CONFIG
if ($LASTEXITCODE -ne 0) { throw "Falha no backup" }
node $runner verify $env:LPS_BACKUP_SET
if ($LASTEXITCODE -ne 0) { throw "Falha na verificação autenticada" }
foreach ($item in 'manifest.json', 'roles.sql', 'database.dump', 'recovery.json') {
    node $runner extract $env:LPS_BACKUP_SET $item (Join-Path $env:LPS_BACKUP_RESTORE_DIR $item)
    if ($LASTEXITCODE -ne 0) { throw 'Falha na extração autenticada' }
}
pg_restore --list (Join-Path $env:LPS_BACKUP_RESTORE_DIR 'database.dump')
```

Antes de executar `pg_restore` no destino, revisar o TOC, roles e schemas gerenciados. Confirmar que o alvo isolado está fora dos projetos hospedados, sem SMTP ativo e sem tráfego externo de clientes. Restaurar banco e mídia seguindo o runbook. Conferir hashes, ledger, contagens, RLS, login, Storage, agenda e financeiro. Registrar tempo desde o início da recuperação e reconciliar exclusões e alterações posteriores ao snapshot. Sem executor e destino aprovados, o backup real e a ativação diária permanecem pendentes.

Na sessão de 01/12, para a parte audível, usar a instância restaurada de QA em loopback, atores sintéticos e `K3A3_MANUAL_A11Y=1` no roteiro `tests/integration/k3a2-accessibility-local.mjs`. Verificar que o leitor anuncia labels, erros e estados, que o foco entra e retorna nos diálogos e que as ações de agenda e financeiro são navegáveis nos dois temas. Registrar leitor/versão, tela, sequência e resultado sem registrar códigos MFA. Para os gestores reais, confirmar papel e AAL2 em canal privado e deixar cada pessoa operar o próprio dispositivo. A sessão ainda não ocorreu.


## Consolidação jurídica para o proprietário

| Decisão ou informação | Aplicação |
| --- | --- |
| Razão social, CNPJ se aplicável, endereço oficial e identificação da operação | Identificar a parte contratante e o controlador nos Termos e na Política. |
| Caixa de suporte monitorada e canal de solicitações de titulares | Publicar os contatos, definir responsáveis e prazos. Se o domínio transacional continuar sem recebimento, fornecer outro endereço funcional para Reply-To. |
| Cancelamento, reembolso, prazos, efeitos e histórico de cobranças legadas | Aprovar comunicação, tratamento dos acordos manuais Pix e exceções legais. |
| Público elegível para o Premium e regras de expiração | Preservar sete dias grátis e ausência de conversão ou cobrança automática. Documentar corte de novas reservas e preservação de histórico. |
| Retenção por tipo de dado, exceções, descarte e restauração | Abranger conta, clientes, agenda, mídia, trilha, comprovantes e backups. Definir como reaplicar exclusões após restauração. |
| Operadores e transferências, responsabilidade por incidentes e atendimento da barbearia | Atribuir papéis por finalidade, documentar contratos com fornecedores e revisar com jurídico. |

O proprietário confirmou o nome comercial e o site. WhatsApp já configurado, horários e primeira resposta em até um dia útil foram informados como propostas. Razão social, CNPJ, endereço, Reply-To, canal de privacidade, cancelamento, reembolso e retenção ainda aguardam definição final.

[Termos revisados na K3-B.1](../src/app/termos/page.tsx) · [Privacidade](../src/app/privacidade/page.tsx) · [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)

## Regressões e entrega

- Vitest: **856/856 em 44 arquivos**, com `--maxWorkers=2`. A primeira execução em paralelo com a QA excedeu o timeout de 5 s no teste de referências a segredos. Na repetição, esse teste passou em menos de 1 s e toda a suíte concluiu sem mudanças nos timeouts.
- Typecheck, lint, build Next.js, `git diff --check` e Gitleaks passaram. As regressões de execução foram o ensaio Paid, o fallback Node em loopback, PostgreSQL em rollback, Mailpit e STARTTLS Resend. O checkpoint d39c981 não disparou e-mail externo.
- As duas mensagens SMTP externas e a prova de Turnstile são do fechamento posterior a d39c981. Vitest foi reexecutado com 856/856 em 44 arquivos. Typecheck e lint também passaram no fechamento. Os resultados de carga, build e fallback Node local são do checkpoint original.
- Sem deploy da aplicação. O trabalho fica em `codex/staging-k2`. Os únicos dados hospedados escritos e removidos foram as fixtures sintéticas de staging. O backup diário e o Auth de produção permaneceram fora da execução. [Evidências](qa-k3-b1-final/)

[Relatório K3-B.1](production-infrastructure-k3-b1.md) · [Checklist pré-lançamento](pre-launch-checklist.md)

## Continuidade após ee22292

### Suporte, política comercial e privacidade

Os rascunhos de Termos e Privacidade, e a página `/contato`, usam os canais oficiais da [configuração central](../src/lib/support.ts). O dashboard e suas configurações apontam para a mesma página. Os templates mantêm o botão original e indicam a caixa de suporte e o WhatsApp. Os dados de identificação do responsável e o endereço incompleto foram guardados em rascunho local fora do Git. CNPJ, natureza jurídica, endereço completo, autorização para divulgar o endereço, horários, política comercial e retenção ainda exigem aprovação. Detalhes e governança estão na [minuta jurídica](commercial-and-privacy-policy.md).

### Reply-To e SMTP

O formulário e a API de configuração do SMTP nativo do Supabase documentam remetente, nome, host, porta, usuário, senha e frequência. A API hospedada não documenta Reply-To ou smtp_headers por projeto. O GoTrue autogerenciado documenta GOTRUE_SMTP_HEADERS, uma opção do servidor que não está exposta na API hospedada. Uma opção técnica já identificada é o Send Email Hook com `reply_to` no servidor. A decisão vigente mantém SMTP direto como estratégia preferencial de produção, condicionado à homologação hospedada. A K3-B.1 não adota infraestrutura adicional para Reply-To. Os templates indicam a caixa de suporte, WhatsApp e que o endereço de envio não recebe respostas. O hook hospedado existente foi preservado, o recebimento no Resend continua desativado e a prova SMTP anterior não foi repetida. Cabeçalhos SMTP da confirmação continuam pendentes.

[SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp) · [API de configuração](https://supabase.com/docs/reference/api/v1-update-auth-service-config) · [Send Email Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook) · [Resend Send Email](https://resend.com/docs/api-reference/emails/send-email)

### Turnstile na aplicação

A variável opcional `LPS_AUTH_TURNSTILE_SITE_KEY` habilita o widget em cadastro, login e recuperação. A sitekey é pública, e o secret fica exclusivamente na configuração do Supabase Auth. A CSP só permite o iframe Turnstile nessas rotas. O script usa o nonce do documento. Entrar na área Auth a partir de uma página pública pela navegação cliente gera um novo documento com a política adequada. O botão aguarda o token, a tentativa descarta o token anterior e as Server Actions exigem formato válido antes de chamar o Supabase com `captchaToken`. Recuperação preserva mensagem neutra após a tentativa. Se o widget ficar indisponível, o formulário não despacha sem token. A validação efetiva permanece no Auth, inclusive para chamadas diretas.

A homologação com chave real exige parear sitekey e secret de um widget próprio no domínio protegido e confirmar o readback de CAPTCHA em staging antes da ativação simultânea. Testar desafio real, consumo e reutilização, Siteverify indisponível sem emissão de sessão ou e-mail, cadastros fechados fora da janela, rate limiting agregado e resposta neutra. O hook restritivo e as credenciais hospedadas permanecem fora da execução.

### Fallback de baixo custo

Na Vercel, a leitura voltou a confirmar Vercel Authentication com escopo `all` no projeto legado. O endpoint de custos retornou `costs_not_found`. Com o resultado anterior `plan_not_supported`, o cenário é compatível com Hobby, sem confirmação do nome do plano ou de custo marginal pela API. A tabela oficial restringe Hobby ao uso não comercial. O Computer Use encerrou a consulta visual de billing ao perder a identificação confiável da URL. A implantação existente é anterior à candidata. A proteção efetiva de uma prévia nova, seu isolamento em `kffhoimijhsddodqxezs` e as 37 migrations permanecem sem prova. Sem essas condições o deploy está bloqueado.

O procedimento para o **mesmo Worker** exige registrar a revisão anterior, os bindings e o contrato com o schema. Em staging protegido, conferir a versão ativa e a anterior, verificar migrações, RPCs, RLS e Auth, e ensaiar restauração da versão de aplicação contra o schema atual. Executar smoke de sessão, Storage, agenda e financeiro, além de dupla checagem de Access, CSP, limites e gates. Aprovar o identificador de rollback e os critérios de acionamento antes de qualquer tráfego comercial. Rollback de versão só troca código e configuração de versão. Banco, dados e efeitos externos exigem o próprio plano de recuperação. Se a versão anterior exigir schema incompatível, manter bloqueios e usar a recuperação autorizada. O ensaio hospedado em staging consta na seção abaixo.

[Preços e termos Vercel](https://vercel.com/pricing) · [Rollbacks de Workers](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

### Decisão de janela e custos

O custo-base segue US$ 5 por mês antes de impostos para Workers Paid. Permanecem Supabase Free nos dois projetos, Resend Free, Images Free, Access Free, DNS Free e GitHub Free. A contenção de excedentes continua. A sessão de 01/12 permanece marcada para 19h–19h45 BRT. A janela de 02/12, 22h à meia-noite BRT, deve ser reagendada se o backup real restaurado, os dois gestores com AAL2, o fallback homologado ou a aprovação explícita faltarem. **K3-B.2 e lançamento comercial continuam em NO-GO.**

### Evidências desta continuidade

- Chrome em loopback renderizou o widget real do provedor com a sitekey pública de teste em login, cadastro e recuperação. Confirmou iframe, nonce, CSP estrita, botão habilitado após identificação do token de teste, navegação pela página de contato e bloqueio diante de falha de carregamento do script. Os links de suporte foram verificados sem enviar mensagem.
- Typecheck, lint, build Next.js e bundle OpenNext em Linux com Node 24.22.3 passaram. A tentativa OpenNext no Windows encontrou EPERM ao criar um link simbólico do Sharp. O bundle Linux foi gerado em contêiner local sem deploy.
- Vitest 863 em 46 arquivos, incluindo a suíte anterior de 856 e sete regressões de contato, Server Actions e CSP. Os testes verificaram o encaminhamento de captchaToken, recusa de token ausente ou malformado e a resposta neutra do app durante falha do provedor simulada. A revisão automática do executor bloqueou o comando do ensaio de falha de conexão entre GoTrue e Siteverify. A indisponibilidade desse validador não foi reproduzida. A prova de token real de uso único e os limites agregados permanecem na homologação protegida.
- A auditoria Gitleaks do histórico base analisou 75 commits e sinalizou oito literais em testes e o nome da suíte operations-f3 em um log de QA. A revisão classificou os nove alertas como falsos positivos. A busca do nome completo e da rua informada no histórico base retornou zero. O escopo da mudança para push contém somente os canais autorizados, e não a folha de identificação privada.
- Na sessão de 01/12, registrar separadamente titular e substituto, pedir que cada gestor configure TOTP no próprio dispositivo e conferir AAL2 e os papéis em sessão própria. Ensaiar recuperação administrativa com a outra conta ainda ativa em QA. Na validação audível, registrar leitor, sequência de foco, anúncios de erro e diálogos com perfis sintéticos. Nenhuma validação de gestor ou leitura audível foi registrada como concluída.

[QA de navegador](../tests/integration/k3b1-turnstile-browser.mjs) · [Regressões Auth](../tests/auth-turnstile.test.ts) · [Regressão de links](../tests/support-links.test.ts)

## Ensaio efetivo de recuperação do Worker em staging

Em 29/11/2026, o staging protegido executou a sequência a 100% **fa3b49f0 → 26232e89 → fa3b49f0**. A versão anterior tinha evidência de homologação da K3-A.3. A leitura prévia mostrou 37 migrations, dois gates fechados, zero contas e zero barbearias. As duas versões apontavam para o mesmo Supabase de staging e continham os mesmos tipos e nomes de bindings de secrets, Assets, Images e autorreferência, com CSP aplicada e AdSense desativado.

| Mudança | Tempo até terminar o primeiro smoke completo |
| --- | ---: |
| Retorno à versão 26232e89 | 29,356 s |
| Recuperação da versão original fa3b49f0 | 32,328 s |

A medição começa no comando Wrangler e inclui a confirmação de 100% de tráfego na API e a última verificação do smoke. Ela representa a origem da sonda. As três passagens fizeram 56 requisições HTTP ao Worker, com espaçamento mínimo de 550 ms entre inícios. Foi confirmada a negativa de Access para visita anônima, HTML autenticado com CSP estrita e nonce, redirecionamento para login sem sessão da aplicação, emissão de cookie Secure e SameSite=Lax, acesso à agenda, papel financeiro com TOTP e AAL2, preservação de preço e autor da mesma reserva sintética, negação de leitura por outro tenant e transformação WebP pelo Images Binding. Removidos os objetos e as fixtures de conta e barbearia. A Cloudflare voltou a informar versão original em 100%. O Supabase confirmou cadastro desativado e ambos os gates fechados.

### Execução e limites

1. Confirmar projeto de staging, versão ativa a 100%, UUID anterior homologado, 37 entradas no ledger, identidade Access válida e cadastro e gates fechados. Conferir os tipos de bindings e variáveis não secretas das duas versões. Preservar secrets dentro do processo, sem registrar valores.
2. Com fixtures sintéticas, rodar o smoke antes da mudança. O roteiro usa Wrangler rollback para publicar a versão anterior já existente, confirma o UUID servido e executa a mesma matriz de verificação. O roteiro limita o tráfego e restaura a versão original se a tentativa falhar. Confirmar o estado pelo histórico e pelas sondas autenticadas e anônimas.
3. Preservar o histórico de deploy e repetir a verificação do banco antes e depois. O retorno troca código e configuração de versão. Dados, migrations, efeitos externos e possíveis assets de sessões antigas exigem verificação própria. Não usar o ensaio como medição global de convergência, nem como teste de recuperação do banco.
4. Se o CAPTCHA do Auth for ativado, exigir que a versão-alvo também suporte Turnstile com a sitekey de staging. O ensaio acima ocorreu com o controle hospedado ainda não ativado. A versão antiga não deve ser promovida durante a homologação real de CAPTCHA. Antes de aprovar a K3-B.2, verificar compatibilidade com a versão efetivamente candidata e o schema de produção.

O ensaio preservou Vercel, aliases e DNS. O custo-base permanece US$ 5 antes de impostos, sem contratação adicional. A janela de 02/12 é uma proposta a reagendar quando backup real restaurado, gestores, migrações incrementais, plano de recuperação e aprovação estiverem disponíveis. Nenhuma nova data foi definida.

[Roteiro reproduzível](../tests/integration/k3b1-worker-rollback.mjs) · [Limites e comportamento oficial](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

### Turnstile no hostname protegido

Foi criado um widget gratuito e gerenciado exclusivo de staging, com um único hostname permitido e pré-liberação desligada. A versão temporária 846ebe83 da revisão 9057b21 foi testada sob Access no mesmo Worker. O Chrome carregou o iframe real e confirmou a sitekey de staging e a CSP estrita em login, cadastro e recuperação. O visitante anônimo continuou recebendo redirecionamento ao Access. A sonda não recebeu token real no instante da inspeção e não enviou formulários. Ao final, o Worker retornou a fa3b49f0 a 100%.

O controle do navegador perdeu a capacidade de verificar a URL ao trocar para o painel do Supabase. A vinculação da chave secreta ao Auth de staging ficou pendente de intervenção direta no painel, sem compartilhar a chave. Nenhuma configuração Auth foi alterada pela execução. Cadastro fechado, gates desativados, 37 migrations, zero contas, zero barbearias e Send Email Hook habilitado no destino esperado foram conferidos por leitura. Token real, replay, expiração, chamadas diretas, limites e falha de Siteverify continuam pendentes na configuração definitiva. O teste de formulário e CSP local do checkpoint anterior e o teste de renderização hospedada são evidências distintas.

### Regressões e decisões pendentes

Passaram 865 testes Vitest em 46 arquivos, incluindo os 863 anteriores e duas verificações de paridade entre os canais oficiais e os templates transacionais. Typecheck e lint passaram. O build OpenNext Linux da versão temporária de Turnstile passou. O ensaio de recuperação do Worker foi executado em staging com fixtures descartáveis.

Dependem do proprietário a indicação do destino seguro e do executor da cópia real, a participação dos dois gestores e do revisor na sessão de 01/12, o preenchimento direto do segredo Turnstile em staging, a aprovação jurídica e comercial dos rascunhos e a autorização explícita de uma nova janela. Backup real, restauração e ensaio incremental das migrations 30–37 permanecem critérios de liberação. A rotina diária permanece desativada.

### Backup externo em preparação

Google Drive Free é o destino aprovado. Rclone 1.76.0 foi instalado com configuração local protegida e OAuth restrito a drive.file. O procedimento mantém AES-256-GCM e verificação de download. A pasta de produção está restrita ao proprietário. Upload e download cifrados, SHA-256 e repetição passaram em QA. O Windows e 03h BRT foram confirmados, e o Bitwarden Free foi aprovado. A produção aguarda verificação em duas etapas, guarda e recuperação da chave e credenciais de leitura. O agendamento também depende de cliente OAuth durável. A preparação preserva o rollback do Worker e a sessão de 01/12. A validação do Turnstile hospedado continua pendente de vincular o segredo no painel de staging. [Procedimento](backup-and-restore.md#destino-externo-no-google-drive-free)

### Checkpoint de 30/11

PostgreSQL 17.12 disponível no Windows, com SHA-256 e os três executáveis conferidos. O console Google Cloud exigiu verificação em duas etapas para criar o projeto OAuth dedicado. A recuperação da chave pelo Bitwarden ainda requer concluir o fluxo local. A tarefa segue desativada. O formulário do Turnstile existente foi preparado no Auth de staging com o provedor Cloudflare selecionado e sem salvar. Coordenar a chave com a versão do Worker antes de aplicar o formulário. Produção, backup real, restauração e migrations 30–37 ficaram fora da execução.

## Preparação operacional da K3-B.2 e K3-B.3

### Ensaio incremental

Conferidos 37 arquivos de migration e ausência de alterações desde 7b9bb75. A ordem e os prefixos SHA-256 da faixa foram conferidos no checkout Windows:

| Grupo | Versões | Pós-verificação |
| --- | --- | --- |
| Acordos, capacidade e preços | 30 20261123120000, 31 20261125005128, 32 20261125085435 | Acordos legados e Pix preservados, capacidade, CAS da logo, preço histórico e autoria |
| Trial, agenda e mídia | 33 20261126095208, 34 20261127093958, 35 20261127094648 | Gates fechados, concessão única, transições, reserva concorrente e isolamento da foto |
| Diretório financeiro e MFA | 36 20261127094922, 37 20261128082411 | Paginação por papel, AAL1 negado, AAL2 sintético e revogação |

Antes do replay, confirmar base restaurada com ledger e preservar snapshot offline. No ambiente isolado, computar hash dos arquivos exatos do commit e aplicar os grupos acima em ordem com encerramento em erro e ledger integrado à ferramenta. Comparar contagens, chaves, preços, autoria e dados de reserva antes e após cada grupo. Exercitar sessão via Auth local, RLS com atores de tenants diferentes, finance_capability com e sem MFA e leitura dos mesmos objetos do Storage. Observar locks e falhas e guardar somente medições sanitizadas. O ensaio em cópia real depende do backup manual restaurado. A janela definitiva exige validação dos gestores e autorização explícita.

### Worker e domínio

A configuração candidata está em wrangler.k3-production.jsonc, com nome separado do staging, URL canônica de produção, API do Supabase de produção, limite de CPU de 1.000 ms, Images e Assets, CSP estrita e ingressos desativados. Foi validada localmente por invariantes. Antes de publicar, gerar artefato com as variáveis públicas de produção e validar revisão, ausência de refs de staging e origem esperada. Carregar os secrets de produção no Worker correto por entrada segura. Service role fica só no servidor. Não copiar chaves de staging, habilitar cron, AdSense, trial ou Asaas. Exigir duas versões verificadas para o schema vigente e as mesmas dependências de Auth. O rollback de versão reverte o app, enquanto a recuperação de banco segue seu próprio procedimento.

SMTP direto Resend é a estratégia candidata. Após aprovação, configurar Supabase Auth de produção com TLS, porta 587, credencial restrita ao domínio, templates e limite inicial de quatro envios por hora. Conferir callbacks canônicos e cabeçalhos sem expor mensagens. Os ensaios anteriores de entrega em QA continuam válidos no seu escopo. O hook restritivo de staging fica intacto.

O WAF Free oferece uma regra de rate limiting por IP com expressão por caminho. Priorizar caminhos de autenticação da aplicação, calibrar com QA sob NAT compartilhado e usar as proteções do próprio Supabase Auth para chamadas diretas. Manter limitação de reservas por barbearia e telefone no aplicativo. Revisar alertas de 5xx, 429, 1102, latência, Images e Auth antes da abertura. Logs devem conter somente rota normalizada, contagem, duração e resultado. Preservar a política de contenção existente.

Em leitura DNS de hoje, a delegação respondeu com a.sec.dns.br e b.sec.dns.br. Antes da migração, reconciliar inventário do Registro.br, inclusive DKIM, CNAMEs do Resend, SPF, DMARC, outros TXT/MX, CAA, NS, DS e TTLs. Comparar zona de destino e assinaturas, aprovar estratégia de transição e rollback do DNSSEC separadamente, aguardar a zona ativa e só então ativar o domínio do Worker com certificado válido. Custom Domains criam registros DNS e aguardam autorização específica. Preservar a Vercel e seus aliases. Conferir resolvers validadores, callbacks, proteção das rotas administrativas e gates após cada alteração permitida.

A sessão de 01/12, das 19h às 19h45 BRT, permanece reservada para cadastro individual TOTP dos dois gestores, prova AAL2, recuperação administrativa e leitura audível com dados sintéticos. Preparar a recuperação com a conta de contingência ainda ativa e registrar resultados por papel, sem códigos. A validação efetiva permanece pendente.

[WAF Free](https://developers.cloudflare.com/waf/rate-limiting-rules/) · [Domínio de Worker](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) · [DNSSEC](https://developers.cloudflare.com/dns/dnssec/) · [SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

### Turnstile alinhado e ativado no staging

Após renovar a sessão Access, a versão 846ebe83 foi promovida a 100% no Worker de staging. A primeira prova de CSP não confirmou a política candidata e acionou a restauração da versão anterior. Nova promoção com janela curta de propagação confirmou CSP estrita e Turnstile em login, cadastro e recuperação. O anônimo foi redirecionado ao Access. Só após essas leituras o segredo do widget existente foi transferido diretamente ao painel do Supabase staging e a configuração salva.

A API Auth retornou 400 captcha_failed em seis casos no projeto de staging, com ausência ou valor inválido de CAPTCHA em login, cadastro e recuperação. Cadastro público fechado, os gates manual e automático desligados e o hook restritivo habilitado foram conferidos por leitura. Nenhum novo widget ou regra ampla de acesso foi criado. O rollback anterior permanece documentado. Para retornar a um Worker sem widget, a configuração Auth precisa ser coordenada, pois o CAPTCHA agora é exigido também pela API direta. A produção permaneceu intacta.

A sonda com Chrome real aguardou o token do widget e terminou por timeout antes de usar uma conta sintética. Login válido, recuperação com desafio válido, expiração e reuso permanecem sem prova hospedada. A leitura posterior confirmou zero contas de QA, ambos os gates fechados e o hook habilitado. O ensaio 30–37 e o backup real continuam pendentes. Nesta continuidade, os 865 testes Vitest em 46 arquivos passaram.
