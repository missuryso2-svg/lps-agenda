# K3-A — Preparação de infraestrutura de produção

**28/11/2026 · GO para a preparação concluída. NO-GO para iniciar a K3-B e para lançamento comercial.** A zona Cloudflare Free está pronta para conferência, o Resend está pendente de DNS e o ensaio de recuperação local passou. O staging permanece privado e ambos os gates do trial estão fechados. O custo contratado continua em **US$ 0/mês**.

Base de trabalho `7604190` em `codex/staging-k2`. A main local ficou em `a160096` e a main remota em `8d1e18b`. A K3-A não alterou código do Worker, migrations, configuração da Vercel nem serviços de produção. [K2-C.1](staging-k2-c1.md) · [Plano K3](production-infrastructure-k3.md)

## DNS e Cloudflare Free

O painel autenticado do Registro.br mostra DNS próprio em **modo básico** e campos de site e servidor de e-mail sem destino configurado. A consulta pública autenticada por DNSSEC confirmou a delegação. O painel da Cloudflare mostrou a zona Free pendente e os três registros copiados manualmente e conferidos. A credencial do Wrangler retornou HTTP 403 para leitura da API DNS da conta, por isso a verificação administrativa foi feita pelo painel. [Sondas DNS](qa-k3-a/dns.jsonl) · [Inventário anterior](qa-k2-c1/dns-sanitized.jsonl)

| Item | Autoridade atual e cópia na zona pendente |
| --- | --- |
| NS e SOA atuais | `a.auto.dns.br`, `b.auto.dns.br`. SOA em `a.auto.dns.br`, serial `2026332860`. |
| DNSSEC atual | DS com key tag 33150, algoritmo 13, tipo de digest 2, TTL 3.600 s. |
| NS atribuídos pela Cloudflare | `kyree.ns.cloudflare.com` e `sreeni.ns.cloudflare.com`. |
| Apex e www | Sem A, AAAA ou CAA no apex nas consultas. www retornou NXDOMAIN para A e CNAME. Nenhum destino configurado na zona pendente. |
| MX apex | Null MX `0 .`. Cópia com prioridade 0 e TTL 900 s. |
| TXT apex | `v=spf1 -all`. Cópia com TTL 900 s. |
| TXT em `_dmarc` | `v=DMARC1; p=reject;`. Cópia com TTL 900 s. |

A Vercel retornou três vínculos verificados no projeto: apex, `www` com redirecionamento 308 para o apex e `lps-agenda.vercel.app`. A configuração DNS do apex e do `www` aparece pendente na Vercel e não há destino DNS ativo para esses nomes. Os vínculos foram preservados. Antes do cutover, validar TLS, restrição de acesso direto e um build de fallback compatível com a base final. [Domínios Vercel](https://vercel.com/docs/domains/working-with-domains)

A consulta pública cobre os nomes consultados. Ela não enumera SRV, TXT de verificação ou delegações em nomes arbitrários. Antes da transferência, cruzar o inventário completo disponível no provedor com os serviços vinculados. Preservar todos os registros existentes e usar DNS-only para autenticação de e-mail e validações que o exijam.

Para homologar e-mail primeiro, a opção preferida é publicar os três registros no DNS do Registro.br, se o modo autorizado permitir TXT e CNAME personalizados. O painel atual só permite informar site e servidor de e-mail. A autorização deve cobrir a publicação dos registros e, se for necessária e puder preservar delegação e DNSSEC, a transição ao modo avançado. Verificar o efeito do modo no painel antes de qualquer alteração. Se exigir mudança de NS ou DNSSEC, pausar para autorização separada. [Edição de DNS no Registro.br](https://registro.br/tecnologia/caracteristicas-tecnicas/) · [DNSSEC no Registro.br](https://registro.br/tecnologia/dnssec/dns-e-dnssec/)

Na janela futura de cutover, comparar a zona preparada com o inventário completo, inclusive eventual Resend já validado. Conferir a autoridade dos servidores atribuídos e coordenar a retirada do DS antigo com o Registro.br. Aguardar a expiração observada do DS e verificar a delegação sem DS em resolvedores validadores antes da troca, conforme o procedimento suportado pelo Registro.br. Após a nova delegação e HTTPS validados, publicar o DS fornecido pela Cloudflare e verificar DNSKEY, cadeia e ausência de SERVFAIL. Preservar o destino Vercel compatível com o banco. Se a aplicação precisar voltar, redirecionar a rota ou a origem para o fallback validado. Se precisar reverter a delegação, coordenar DS e TTL primeiro e conferir a zona antiga antes de restaurar NS. O Registro.br documenta uma carência para reativar seu serviço autoritativo após desativação. [Setup completo Cloudflare](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/) · [DNSSEC Cloudflare](https://developers.cloudflare.com/dns/dnssec/) · [Tempos do Registro.br](https://registro.br/tecnologia/caracteristicas-tecnicas/)

## Resend e SMTP de staging

A conta oficial exibiu **Transactional Free**, com **100 envios/dia, 3.000/mês** e uso de zero no momento da consulta. Foi preparado o domínio dedicado **`mail.lpsagenda.com.br`** para envio, com recebimento desabilitado. Remetente escolhido **LPS Agenda <contato@mail.lpsagenda.com.br>**. O domínio aguarda DNS e verificação. [Preços Resend](https://resend.com/pricing) · [Domínios Resend](https://resend.com/docs/dashboard/domains/introduction)

| Tipo | Nome | Destino fornecido pelo Resend |
| --- | --- | --- |
| TXT | `resend._domainkey.mail.lpsagenda.com.br` | Chave pública DKIM integral no [arquivo para aprovação](qa-k3-a/resend-dns-proposto.json). |
| CNAME | `rsend.mail.lpsagenda.com.br` | `rsend-sae1.forge.rmta.net` |
| CNAME | `send.mail.lpsagenda.com.br` | `send.forge.rmta.net` |

O painel forneceu TTL **Auto** e os dois CNAMEs na etapa de SPF. A proposta não acrescenta MX nem TXT SPF ao apex. Preservar o Null MX, SPF e DMARC atuais e verificar o alinhamento do DKIM e do envelope SPF com o From sob o DMARC herdado. Verificar respostas dos NS autoritativos e de um resolvedor validador, depois solicitar verificação no Resend.

Após aprovação, publicação e verificação dos registros, confirmar novamente o projeto **de staging** `kffhoimijhsddodqxezs`. Criar credencial Resend **Sending access** restrita ao domínio já verificado e cadastrar o segredo diretamente nas configurações seguras do Supabase staging. Usar `smtp.resend.com:587` com TLS, remetente e nome aprovados, tracking de links desativado, callbacks HTTPS exatos da origem protegida e limitar inicialmente o Supabase Auth a **4 envios/hora** com monitoramento do consumo agregado da conta. A taxa equivale a no máximo 96/dia por esse projeto. Preservar recuperação neutra e testar callback válido, sessão HTTPS, expiração, reutilização e headers recebidos SPF/DKIM/DMARC. Sanitizar os registros de erro. [SMTP Resend](https://resend.com/docs/send-with-smtp) · [SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp) · [Rastreamento Resend](https://resend.com/blog/open-and-click-tracking)

Os [templates de confirmação](../supabase/templates/confirmation.html) e [de recuperação](../supabase/templates/recovery.html) seguem a identidade escura com dourado, trazem uma única chamada para ação com `{{ .ConfirmationURL }}`, idioma pt-BR e layout de e-mail responsivo. A confirmação usa “sete dias grátis” após a primeira configuração elegível. O Mailpit recebeu ambos com os assuntos definidos. O GoTrue confirmou o cadastro, trocou a senha e rejeitou reuso e recuperação expirada. A prova foi local, com endereços sintéticos. Ela não mede entregabilidade, renderização em clientes de e-mail externos ou a sessão do navegador hospedado. [Evidência local](qa-k3-a/restore.log) · [Templates Supabase](https://supabase.com/docs/guides/auth/auth-email-templates)

Depois de homologar SMTP com destinatários autorizados, usar staging privado para validar cadastro, confirmação, onboarding, liberação única de sete dias, modal, contagem em dias, serviços, profissionais, reserva sintética, expiração controlada e conversão manual. Testar nova tentativa da mesma identidade e ausência de cobrança automática. Registrar estado anterior e, mesmo se a jornada falhar, fechar signup e os dois gates, confirmar por leitura e limpar apenas as fixtures autorizadas pelo procedimento existente. **Entrega externa e jornada integral do trial continuam pendentes.** O staging foi consultado com 37 migrations, gate manual falso e gate automático falso.

## Restauração e recuperação administrativa

O ensaio usou origem e destino PostgreSQL/Supabase distintos, com imagens gerenciadas pelo Docker Desktop local, 37 migrations em ambos e as portas publicadas verificadas em `127.0.0.1` antes de manipular as fixtures. Após a restauração e validação as duas stacks de ensaio ficaram paradas. Foram comparados ledger e fingerprint lógico dos schemas `public` e `private`, incluindo políticas e funções. A cópia autenticável incluiu Auth users e identities e as tabelas de aplicação usadas no cenário. Sessões não foram copiadas. A restauração em transação reimportou relacionamentos e confirmou preço e autoria históricos, re-login, RLS para owner, usuário de outro escopo e anônimo, recusa na RPC financeira e gate de trial inativo.

Os bytes do logo e da foto privada foram exportados separadamente e reintroduzidos pela API Storage com as chaves originais. O ensaio conferiu tamanho, SHA-256 por objeto, referências, acesso ao logo público e negativa da foto privada a anônimo e usuário sem vínculo. Foram usados os mesmos bytes WebP de fixture nos dois objetos. Dump de dados 277 ms, restauração SQL 214 ms na máquina de QA, excluindo provisionamento, cópia de imagens e validações. Isso não mede o RTO hospedado. [Log sanitizado](qa-k3-a/restore.log) · [Ensaio reproduzível](../tests/integration/k3a-restore-local.mjs)

Para reproduzir, criar diretórios descartáveis `source` e `restore` em `%TEMP%/lps-qa-k3a-7604190`, copiar para cada um apenas `supabase/config.toml`, `supabase/migrations` e `supabase/templates` e definir `K3A_LOCAL_ROOT` para esse diretório. Usar os IDs locais `lps-k3a-source-7604190` e `lps-k3a-restore-7604190`, API/DB/Mailpit `59901/59902/59904` e `59911/59912/59914`, callback autorizado `http://127.0.0.1:59930/auth/callback`. No Docker Desktop Windows, inibir ingresso externo durante o provisionamento vazio. Iniciar cada projeto local por vez com `supabase start --workdir <clone> -x realtime,studio,edge-runtime,logflare,vector,supavisor,imgproxy,postgres-meta`, sem link com projeto hospedado. Para esta CLI, usar o [ajuste de loopback](../tests/integration/k3a-restore-loopback.mjs) com o argumento `source` ou `restore`. Se houve recriação de portas, reiniciar os serviços locais Auth, REST e Storage do clone após Kong e banco estarem disponíveis. O primeiro envio deve aguardar o carregamento dos templates pelo GoTrue. Deixar o destino vazio e parado, iniciar a origem e rodar `node tests/integration/k3a-restore-local.mjs`. Antes de repetir, usar destino sintético vazio. O script valida portas, nomes e destinatários locais e grava somente o resultado sanitizado em stdout. Os dumps e blobs de QA ficam fora do Git.

O recorte restaurado cobre migrações, Auth e fluxos essenciais selecionados com dados sintéticos. Para recuperação real, fazer ensaio incremental com snapshot autorizado e minimizado da base na migration 29, preservar configuração Auth, ACLs, backups e manifesto Storage separado, nunca reativar sessões ou copiar segredos para QA e validar volume representativo. Adotar RPO de 24 h e RTO de 4 h como alvos a medir. Conferir dump e chaves da mídia, cópia cifrada separada, procedimento de recuperação e compatibilidade com a Vercel antes de abrir a janela. [Procedimento de backup](backup-and-restore.md) · [Backups Supabase](https://supabase.com/docs/guides/platform/backups)

O staging já demonstrou perda de fator, revogação e retorno com novo TOTP em fixture da K2-C.1. A leitura prévia de produção revelou pendência de TOTP no quadro de gestores e de um substituto habilitado. Antes da migration 37, conferir a autorização do gestor fora do canal da conta, usar sessão legítima HTTPS e fluxo oficial de `enroll`, `challenge` e `verify` no dispositivo dele, com QR e segredo restritos ao usuário. Confirmar contagem de fatores verificados e operação financeira com AAL2. Repetir com o gestor substituto autorizado. Em perda de dispositivo, retirar a concessão financeira e revogar sessões, confirmar identidade por canal independente, registrar aprovação, remover o fator perdido em fluxo administrativo e restabelecer o papel só após novo TOTP verificável. Se for o último gestor, manter operações financeiras suspensas até concluir a recuperação supervisionada. Nunca dispensar a política AAL2 em banco para recuperar acesso. [Ensaio K2-C.1](staging-k2-c1.md) · [MFA Supabase](https://supabase.com/docs/guides/auth/auth-mfa)

## Atualização de 29 para 37

O inventário efetivo de produção foi executado em transação somente leitura. Confirma PostgreSQL **17.11**, 29 versões e privilégios básicos esperados do executor sobre roles, schema e catálogos Auth/Storage. O diagnóstico checou contratos, trials, estados de atendimentos, vínculos Storage e a prontidão de operadores com TOTP. Repetir na janela e revisar ownership e grants específicos de cada DDL. A publicação deve parar diante de drift do ledger, contratos incompatíveis, referências sem bytes, estados não previstos ou gestores sem AAL2. O staging já passou pelas versões até 37. [Inventário DBA](supabase-migration-inventory-k1-c.md)

| Nº | Alteração | Verificação de janela |
| --- | --- | --- |
| 30 | Acordos manuais e logos | Separação entre acordo e Pix, bucket, policies, role e troca concorrente da logo. |
| 31 | Capacidade do contrato e reconciliação | Equipe acima do limite recusada sob o mesmo lock e referências preservadas. |
| 32 | Preço e autoria do atendimento | Owner e staff usam catálogo na criação, preços históricos e autoria permanecem protegidos. |
| 33 | Trial Premium automático | Idempotência, elegibilidade e gates fechados por padrão. |
| 34 | Ciclo de vida dos atendimentos | Estados antigos preservados e transições só pelos caminhos autorizados. |
| 35 | Fotos privadas e reconciliação | Isolamento e reserva durável para objetos, com remoção pela API. |
| 36 | Diretório financeiro de trial | Autorização, cursor, filtro e histórico sem regressão. |
| 37 | MFA financeiro | Manager e operator legítimos em AAL2 autorizados. AAL1 e conta revogada recusadas, inclusive pela Data API. |

Antes da janela, validar incrementalmente em cópia isolada na versão 29, preservar os checksums das oito migrations e provar backup/restauração lógica e Storage. Aprovar a janela, domínio, orçamento e gestor de plantão. Executar no ref exato, sem seeds ou Vault, com timeout e supervisão de locks. Conferir ledger, schema cache, RLS, RPCs, contrato e agenda, Pix manual, AAL2, mídia e gates antes de reabrir tráfego. Em falha, interromper aplicação, suspender operações afetadas e manter Vercel em build compatível. Se alguma migration já tiver sido confirmada, corrigir com migration incremental sempre que possível. Restauração de produção exige decisão explícita sobre perda de escritas e reconciliação financeira. Nenhuma versão foi aplicada à produção na K3-A.

## Homologação da borda e carga

| Controle | Configuração a validar quando a zona estiver ativa |
| --- | --- |
| WAF, brute force e agendamentos | Conferir cotas efetivas do plano. Limitar login, reset, signup e reserva na borda e preservar quotas do app e banco por tenant e telefone. Ensaiar ação gerenciada, falsos positivos sob NAT, fluxo de leitura e bloqueio de mutações em falha do limitador. |
| Turnstile e trial | Widget por ambiente, host e ação previstos, validação Siteverify no servidor e bloqueio de reuso. A mesma política tem de cobrir a rota Supabase Auth aplicável. Preservar ledger do trial, limite por identidade e chave de pausa. |
| Data API | Manter schemas e grants mínimos, RLS e AAL2 nas RPCs. Testar owner, staff, anônimo e tenant divergente diretamente contra o ambiente de QA. A Cloudflare protege a origem do app e não controla o host do Supabase. |
| Ingresso e headers | Restringir hosts alternativos, desativar previews, conservar Access em staging e validar rotas administrativas. Confirmar origem canônica nas mutações, cookie Secure/SameSite e tratamento de headers encaminhados. |
| CSP e cache | Aplicar nonce em CSP estrita, conferir as rotas autenticadas e páginas de erro. Respeitar `private, no-store` para dados privados e páginas com sessão, com cache compartilhado limitado a estáticos seguros. |
| Alertas | Medir 1102, memória, 5xx, 429, p95/p99, uso de Images, erros de Auth e Storage, e-mails e atraso de backup. Usar classe de rota e IDs opacos nos eventos. Designar plantonista e critério de rollback. |

Primeiro ensaio sujeito a autorização, em staging privado e somente com fixtures. Teto de **600 requisições HTTP ao Worker**, **6 minutos** no total, patamares de **1, 3 e 5 usuários virtuais**, até **2 requisições por segundo**, incluindo ativos carregados pela sonda. Medir pedidos ao Supabase e consumo de Images separadamente e aceitar somente caminhos de teste previstos. Distribuir agenda e disponibilidade, login e renovação, QR, reserva sintética e leituras financeiras AAL2. Qualquer mutação financeira do ensaio fica restrita a fixture, sem cobrança. Manter intervalo entre patamares, medir CPU, latência, duração de I/O e o que a telemetria expuser de memória. Interromper em 1102, estouro de memória, falha de autorização, duplicidade ou saturação, 1% de 5xx inesperado, p95 de leitura acima de 2 s em dois intervalos ou 70% da franquia relevante. Patamares maiores requerem nova autorização. Nenhuma carga significativa foi executada.

A amostra de K2-C.1 registrou CPU mediana geral de 19,41 ms e QR otimizado de cerca de 181 para 121 ms de mediana. Isso excede os 10 ms nominais do Workers Free nessas amostras e não demonstra capacidade sustentada. Manter staging Free e aprovar Workers Paid apenas após medir custo e capacidade de produção. Não confundir tempo aguardando o Supabase com CPU faturável. [Evidência K2-C.1](staging-k2-c1.md) · [Limites Workers](https://developers.cloudflare.com/workers/platform/limits/) · [WAF](https://developers.cloudflare.com/waf/) · [Turnstile](https://developers.cloudflare.com/turnstile/get-started/)

| Recurso | Recomendação e custo previsto |
| --- | --- |
| Staging privado | Manter Free, Access e Supabase próprios, com **US$ 0/mês** dentro das franquias. |
| Workers Paid de produção | Estimativa de entrada **US$ 5/mês**, com validação de CPU, alertas e orçamento antes da contratação. |
| Supabase Pro | Estimativa **US$ 25/mês** com um Micro coberto pelo crédito. Dois Micro na mesma organização Pro podem elevar o total combinado com Workers a cerca de **US$ 40/mês**, contra **US$ 30/mês** com um Micro de produção. Confirmar no painel. |
| Resend | Free, com limites, tracking desligado e monitoramento de rejeições quando ativado. |
| Images Binding | Preservar a integração homologada e verificar a franquia Free de 5.000 transformações únicas por mês antes de dimensionar. Monitorar uso, rejeições e 503. |

Estimativas antes de tributos, sobreuso, domínio, PITR, cópia externa ou outros extras. Supabase SDK por HTTPS e RPCs segue como acesso padrão. [Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [Supabase](https://supabase.com/pricing) · [Compute](https://supabase.com/docs/guides/platform/compute-add-ons) · [Cloudflare Images](https://developers.cloudflare.com/images/pricing/)

## Privacidade, suporte e critérios de saída

Termos e privacidade ainda precisam de revisão antes da publicação. Substituir a identificação provisória do operador, fornecer canal monitorado para suporte e direitos do titular e ajustar a descrição do papel financeiro, da senha e do fluxo de trial. Validar que “sete dias” descreve a primeira barbearia elegível e a ausência de renovação ou cobrança automática, e explicar a expiração, o efeito nas reservas e a contratação manual. Documentar finalidades, base legal, fornecedores e transferências, retenção por categoria, execução de acesso/correção/exclusão e tratamento das retenções obrigatórias e cópias de backup. Revisar com responsável jurídico e ensaiar um pedido sintético. A verificação audível do cadastro, alertas e onboarding com NVDA ou Narrador segue pendente. [Termos](../src/app/termos/page.tsx) · [Privacidade](../src/app/privacidade/page.tsx) · [Lei 13.709/2018](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm) · [Roteiro de acessibilidade](accessibility-validation.md)

**Validação K3-A.** 838 testes Vitest em 43 arquivos, typecheck, lint e integração local de Auth, PostgreSQL e Storage aprovados. Evidências sanitizadas em [QA K3-A](qa-k3-a/). A verificação técnica encerra a preparação autorizada. Para avançar à K3-B, aprovar os três registros e destinatários de QA, definir o procedimento autorizado no Registro.br, validar SMTP real e concluir a jornada privada do trial. Para produção, seguem os bloqueios de MFA e restauração incremental, carga, janela, orçamento, ingressos, jurídico e acessibilidade. A autorização comercial é independente.
