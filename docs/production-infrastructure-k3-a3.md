# K3-A.3 — Correções finais e plano de entrada em produção

29/11/2026 · Base `881e6cb` · `codex/staging-k2`

**NO-GO para executar a K3-B e para o lançamento comercial.** A janela de produção, o orçamento, os responsáveis, a documentação jurídica e a avaliação audível ainda exigem aprovação ou homologação. A K3-A.3 trabalha exclusivamente com staging protegido, QA local e dados sintéticos. Custo incremental da etapa **US$ 0/mês**.

## Login mobile e QA

Em Chromium a 375 px, o build Webpack isolado da K3-A.2 tinha `scrollWidth=511` em **ambos** os temas. As classes utilitárias do Tailwind não haviam sido processadas pelo caminho Webpack usado na QA. O `span` da marca perdeu o layout flex e as duas imagens foram renderizadas pelas dimensões intrínsecas. A marca ocupava 339 px, as ações 144 px e o grupo terminava em x=511 px. O build Turbopack, configurado no projeto e usado por OpenNext, já resultava em `scrollWidth=375` na mesma base. O problema reproduzido foi de geometria de cabeçalho no build de QA. A cor e as animações não explicaram a diferença.

O CSS do cabeçalho agora define diretamente a proporção, a dimensão responsiva e o alinhamento das imagens. O grupo pode quebrar linha quando a largura estiver realmente limitada e o e-mail pode encolher. Os controles mantêm 44 px de área mínima. Não foi aplicado recorte horizontal global. A matriz atual usa Turbopack e o teste verifica também se os controles cabem no próprio cabeçalho.

| Captura a 375 px | Claro | Escuro |
| --- | --- | --- |
| Antes, Webpack usado na QA anterior | [Claro](qa-k3-a3/light-375-before.png) | [Escuro](qa-k3-a3/dark-375-before.png) |
| Depois, Webpack da QA: 375 px nos dois temas | [Claro](qa-k3-a3/light-375-webpack-after.png) | [Escuro](qa-k3-a3/dark-375-webpack-after.png) |
| Antes, Turbopack da mesma revisão | [Claro](qa-k3-a3/light-375-native-before.png) | [Escuro](qa-k3-a3/dark-375-native-before.png) |
| Depois, Turbopack | [Claro](qa-k3-a3/light-375-after.png) | [Escuro](qa-k3-a3/dark-375-after.png) |

A regressão verifica 320/360/375/390/414/768/1024/1440 px nos temas claro e escuro, o foco e a ordem de Tab no cabeçalho, preenchimento e atributos de autocomplete, botão pendente, erro real com fixture local e reflow equivalente a 320 CSS px com escala CSS de 200%. Autocomplete do gerenciador de senhas, zoom nativo, teclado virtual e leitura audível exigem teste manual. Skills aplicadas à investigação visual e de movimento: `mobile-native` e `animation-performance`. [Regressão](../tests/integration/k3a3-login-layout.mjs) · [Resultados](qa-k3-a3/login.jsonl)

## Agenda e capacidade

O servidor continua usando Supabase HTTPS e RPCs. A agenda carrega dez colunas da tabela de atendimentos. O histórico usa preço do atendimento, preserva autoria no banco e resolve nomes de profissionais inativos. Leituras similares de equipe têm finalidades diferentes. A memoização avaliada na K3-A.2 não diminuiu chamadas com a mesma fixture. Mantive os filtros, a cobertura de reservas e o isolamento e não adicionei cache privado compartilhado. [K3-A.2](production-infrastructure-k3-a2.md#ensaio-hospedado-e-capacidade)

Versão anterior `fde7ea0a-03b2-410e-bf44-34fcf3df5cdf` e versão candidata `26232e89-fc8b-491f-bb78-9985d1ef61ab` foram comparadas com a **mesma** barbearia, conta e linha sintéticas. O teste fez 48 requisições ao hostname do Worker, incluindo calibragem e controles, em aproximadamente um minuto. Os inícios respeitaram pelo menos 550 ms de intervalo, com ondas de 1, 3 e 5 VUs. Cada versão respondeu às 18 requisições de agenda (9 dia e 9 semana), com zero 429, 5xx ou 1102. As duas versões exibiram o cliente e o profissional agora inativo e mantiveram cache privado. A Data API provou isolamento de outro usuário, preço histórico de R$ 65,00 após o catálogo mudar para R$ 78,00, autoria original e cobertura de agendamento preservada. Fixtures removidas. [Resultados hospedados](qa-k3-a3/hosted-agenda.jsonl)

| Medida | Antes | Depois |
| --- | ---: | ---: |
| Latência total p50 / p95 / p99 | 1.148 / 2.760 / 2.760 ms | 1.247 / 1.983 / 1.983 ms |
| TTFB p50 / p95 / p99 | 212 / 1.135 / 1.135 ms | 210 / 734 / 734 ms |
| CPU por agenda no tail p50 / p95 / p99 | 41 / 301 / 301 ms (13 amostras) | 49 / 323 / 323 ms (16 amostras) |
| Tempo de parede da agenda no tail p50 / p95 / p99 | 1.132 / 2.286 / 2.286 ms | 1.203 / 1.925 / 1.925 ms |
| Memória p99, janela agregada do Worker | 41.978.130 B (19 invocações) | 42.624.344 B (19 invocações) |
| Corpo HTTP descomprimido da agenda diária | 59.069 B | 59.069 B |
| Corpo HTTP descomprimido da agenda semanal | 62.500 B | 61.198–62.500 B |
| Chamadas Supabase nos logs de staging | 324 (36 Auth, 234 REST, 54 RPC) | 324 (36 Auth, 234 REST, 54 RPC) |
| Consultas aos atendimentos / com projeção | 18 / 0 | 18 / 18 |
| JSON de uma linha da mesma fixture na Data API | 640 B | 383 B (−40,2%) |

A contagem hospedada usa as janelas da agenda nos logs de borda do Supabase, somando o primeiro `GET /auth/v1/user` que começou antes da janela principal. Exclui montagem da fixture e calibração. A instrumentação local confirma 20 chamadas em dia e 16 em semana, coerentes com a média de 18 e a amostra balanceada. Os logs têm `Content-Length` em 99 respostas de cada fase, com subtotal de 5.643 B. Esse subtotal cobre somente respostas com cabeçalho presente e não representa o tráfego total ou os bytes compactados. O volume do HTML é o corpo decodificado. A amostra não isola FCP/LCP ou tempo de renderização do navegador. TTFB e wall time incluem trabalho além do render. A redução confirmada é de carga útil na consulta, sem redução de chamadas ou ganho demonstrado de CPU e latência típicas. O p95 e p99 coincidem pelo tamanho da amostra. [Métricas Cloudflare](qa-k3-a3/worker-analytics.json) · [Contagem Supabase](qa-k3-a3/upstream-counts.json)

**Capacidade.** Recomendo Workers Paid antes de servir produção. Na K3-A.2, a janela hospedada do Free apresentou CPU p50 de 41,09 ms e p99 de 278,99 ms, com memória p99 de 61,68 MB. A CPU superou o limite nominal publicado de 10 ms do Free, mesmo com respostas bem-sucedidas. Nenhum dos ensaios de QA valida capacidade comercial. Depois da contratação autorizada, montar uma conta de carga em ambiente equivalente, com cardinalidades baixa, mediana e alta extraídas de contagens autorizadas e fixtures sintéticas. Cobrir agenda dia/semana, horários concorrentes, autenticação/renovação, QR e meia dúzia de uploads válidos. Aprovar previamente a meta de tráfego, VUs, teto de transformações, janela e orçamento. Medir baseline de baixa carga, degraus separados e duração estável no patamar alvo. Pausar com 1102, memória, 429, 5xx, autorização incorreta, duplicidade ou duas ondas consecutivas com p95 acima de 2 s. Conferir vazão, p50/p95/p99, CPU/wall, memória, contagem e bytes upstream, e tempos no navegador. Avaliar custo por 1.000 jornadas usando medidas reais antes da decisão comercial. [Limites do Workers](https://developers.cloudflare.com/workers/platform/limits/)

## Envio transacional de produção

**Escolha recomendada.** Começar com SMTP direto do Resend, com o GoTrue dono dos templates, tokens e callbacks. Isso reduz código, segredos, funções e estado operacional. A decisão exige homologação SMTP de verdade em projeto autorizado, com TLS, credencial de envio limitada, tracking desligado, Reply-To monitorado e verificação de entrega. A entrega HTTPS da K3-A.2 valida apenas o hook de staging, cuja restrição por destinatário deve permanecer.

| Critério | Send Email Hook HTTPS específico de produção | SMTP direto do Resend |
| --- | --- | --- |
| Manutenção | Edge Function, assinatura e replay, teste de cada tipo de desafio, idempotência e alertas da função, quota de invocação e envio. | Configuração no painel e templates nativos. Menor esforço de implantação, troubleshooting e rotação. |
| Segurança | Segredo HMAC, verificação de assinatura e temporalidade, autorização de destinatários/tipos, política de reenvio após resposta ambígua. Pode impor teto agregado no caminho de envio. | STARTTLS na porta 587, credencial exclusiva e rotação. Políticas de cadastro e proteção contra abuso permanecem no Auth e no app. |
| Entregabilidade | Mesmo domínio/DKIM/infraestrutura Resend. A API permite controle explícito de cabeçalhos e idempotência. | Mesmo domínio/DKIM/infraestrutura Resend. Conferir Reply-To efetivo e suporte de templates no ambiente. Provar com cabeçalhos da mensagem recebida. |
| Duplicatas | Chave de idempotência Resend e ledger transacional próprio se operar com entrega ambígua. | Resend documenta o cabeçalho `Resend-Idempotency-Key` para SMTP. O SMTP nativo do Supabase não teve esse cabeçalho demonstrado neste projeto. Testar duplicidade com o fluxo real e adotar o hook se deduplicação estrita for necessária. |
| Confirmação e recuperação | Templates e callbacks próprios devem preservar token, destino autorizado, expiração e uso único. Considerar mudança de e-mail e demais ações antes de produção. | Supabase Auth mantém o ciclo de vida dos tokens. Validar confirmação, recuperação, uso único, expiração, link reescrito por scanners e troca de senha. |

[Send Email Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook) · [SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp) · [SMTP Resend](https://resend.com/docs/send-with-smtp) · [Idempotência Resend](https://resend.com/docs/dashboard/emails/idempotency-keys)

- Manter cadastro fechado até autorizar a abertura. Se o piloto usar convites, o *Before User Created Hook* deve conferir convite e e-mail verificados no servidor. O hook governa criação de usuário, enquanto recuperação de contas existentes exige proteção no próprio Auth. Cloudflare Access e WAF do app não protegem a API direta do Supabase. [Before User Created Hook](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook)
- Habilitar Turnstile no Supabase Auth e integrar o token no app. Em homologação, comprovar recusa sem token, token inválido/reusado e funcionamento para cadastro, login e recuperação. Aplicar limites independentes por IP, conta e destino, com mensagens neutras para pedido de recuperação e cadastro. Conferir também status e diferenças observáveis da API direta com os controles finais. Monitorar recuperação abusiva sem registrar endereço ou token em logs. [CAPTCHA no Auth](https://supabase.com/docs/guides/auth/auth-captcha) · [Rate limits no Auth](https://supabase.com/docs/guides/auth/rate-limits)
- Começar com quatro envios/hora no Supabase e vigiar o agregado Resend com folga para recuperação. Registrar entrega, bounce e reclamações e definir interrupção antes do teto. Confirmar remetente e Reply-To no Gmail e em outro cliente aprovado antes de abrir o cadastro. Nomear uma caixa real monitorada para suporte e privacidade. Um endereço no domínio de envio sem recebimento habilitado não serve como canal de resposta. [Preços e quotas do Resend](https://resend.com/pricing)

## Acessibilidade e sessão com o proprietário

**16/16 combinações da matriz de oito telas em dois temas passaram** no Chrome. Todas apresentaram zero overflow e zero controles sem nome na amostra, os cinco pontos iniciais de foco tiveram indicador visível e `prefers-reduced-motion` foi confirmado. Serviços e equipe passaram abertura por teclado, foco contido e retorno após Escape nos dois temas. A primeira sonda consultava o foco antes do `requestAnimationFrame` de devolução. A repetição sincroniza com o foco e verifica o elemento exato. O login passou também nos 16 pares tema/largura e a amostra de contraste do título/texto foi 15,13/6,32 no claro e 16,09/9,11 no escuro. As amostras de contraste não certificam todos os elementos do aplicativo. [Matriz](qa-k3-a3/matrix.jsonl) · [Login](qa-k3-a3/login.jsonl)

**Validação audível pendente.** Duas janelas de Chrome foram abertas na QA descartável em loopback, com owner e gestor AAL2 sintéticos. Nenhuma senha ou token precisa ser compartilhado. A sessão expira em 45 minutos. Para reabrir, preparar o Supabase descartável com TOTP, preencher os parâmetros de loopback do [roteiro de QA](../tests/integration/k3a2-accessibility-local.mjs), usar a build Turbopack local e executar com `K3A3_USE_CURRENT_BUILD=1` e `K3A3_MANUAL_A11Y=1`. [Prova de disponibilidade](qa-k3-a3/manual-session.jsonl)

Reservar 45 minutos. A fixture local descartável usa um owner com agenda e um gestor financeiro de QA com TOTP verificado. A suíte injeta sessões sintéticas no navegador e remove a fixture ao sair. Os fluxos do roteiro podem começar em `http://127.0.0.1:59932/login`, `/dashboard/agenda`, `/dashboard/servicos`, `/dashboard/equipe` e `/admin/assinaturas`. Antes da sessão, iniciar a mesma stack em loopback e manter a fixture ativa apenas na janela da avaliação. Usar Narrador com `Win+Ctrl+Enter` ou NVDA. Conferir títulos, landmarks, rótulos, erro anunciado uma vez, ordem, foco de retorno e ações de diálogo, nos dois temas. Repetir autofill de uma entrada sintética e 200% com zoom real do navegador. Registrar trecho anunciado e etapa sem copiar credenciais ou códigos. [Roteiro](accessibility-validation.md) · [Narrador](https://support.microsoft.com/en-us/accessibility/windows/narrator/chapter-3-using-scan-mode)

## MFA e recuperação administrativa

A migration 37 exige concessão atual em `private.financial_operators`, JWT AAL2, sessão ainda válida e fator TOTP realmente verificado para o mesmo usuário. A leitura da concessão usa `FOR SHARE`. Uma operação já em andamento pode concluir antes do commit da revogação. Depois do commit, a próxima operação protegida deve falhar com o mesmo JWT antigo, independentemente de sua expiração. Revogar concessão, revogar sessão e remover fator são três efeitos distintos.

A prova PostgreSQL em rollback confirmou negativa de leitura e de confirmação Pix (`42501`) após o gestor revogar o papel, usando o mesmo JWT ainda AAL2 e com sessão/fator ativos. Depois, testou separadamente sessão vencida ou removida e fator sem verificação (`LP037`). O teste hospedado fixou explicitamente o token antigo e repetiu ambas as negativas na Data API de staging. Também passou restauração de acesso com novo fator, cookie Secure e SameSite=Lax, logout e origem externa rejeitada. Nenhum Pix válido foi confirmado e nenhuma conta real foi alterada. [Teste PostgreSQL](qa-k3-a3/postgres-mfa.log) · [Teste hospedado](qa-k3-a3/hosted-auth.log)

Antes da migration 37 em produção, o proprietário indica titular e substituto. Cada um usa dispositivo próprio, conclui TOTP e confirma sessão AAL2 sem expor QR ou segredo. DBA confere contas, nível mínimo e identificadores em canal restrito. Ensaiar recuperação supervisionada e validar leitura autorizada imediatamente após a migration. Se perder acesso, o gestor substituto registra incidente, verifica identidade fora da sessão suspeita, revoga o papel, revoga sessões, remove o fator perdido, valida novo TOTP e só então reatribui a permissão. Se nenhum gestor estiver disponível, congelar ações financeiras e executar o procedimento de acesso à infraestrutura com dois responsáveis e auditoria. [MFA K3-A.2](production-infrastructure-k3-a2.md#recuperação-operacional-de-mfa-financeiro) · [Sessões do Supabase](https://supabase.com/docs/guides/auth/sessions)

## Pendências jurídicas e de atendimento

Os [Termos](../src/app/termos/page.tsx) descrevem a versão de desenvolvimento, acordo manual e conferência Pix, mas não descrevem o ciclo do trial Premium de sete dias, seus limites, expiração, interrupção de reservas, acesso ao histórico, contratação explícita sem cobrança automática, cancelamento, reembolso quando aplicável e data de efeito. A operação deve aprovar esses termos, o fluxo de suporte e o tratamento dos contratos Asaas legados separadamente.

A [Política de Privacidade](../src/app/privacidade/page.tsx) distingue dados de conta e clientes das barbearias. Ainda precisa refletir que a LPS decide sobre tratamentos próprios de conta, suporte, segurança e cobrança, enquanto a barbearia decide sobre a agenda dos seus clientes. Identificar papéis e instruções por finalidade, operadores/suboperadores reais, locais de tratamento e transferências. Corrigir a descrição de senha para hash, revisar o trecho de papel administrativo conforme a migration 37 e trocar a promessa futura de contato por canal operacional.

O proprietário deve fornecer razão social, CNPJ se aplicável, endereço legal, canal de suporte e privacidade, política comercial, responsáveis e prazo de retenção por classe. A matriz deve cobrir conta, agenda, clientes, mídia, auditoria, Pix, notificações e backups. Para pedidos de titular, registrar verificação de identidade, operação autorizada, preservação exigida, descarte de objetos e efeito de uma restauração. Validar os papéis e a comunicação de incidentes com jurídico antes da publicação. Esta revisão aponta lacunas de documentação e processo. [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm) · [ANPD sobre incidentes](https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis)

## Checkpoints executáveis para K3-B

| Ordem | Checkpoint e condição para avançar | Retorno seguro |
| --- | --- | --- |
| 1 | Autorizar teto mensal, conta/organização e responsáveis. Ativar Workers Paid e Supabase Pro somente depois de aprovar orçamento, isolamento de staging e produção e alerta de consumo. | Custos já consumidos podem permanecer. Confirmar baixa de plano e impacto em backups, franquias e outros recursos da conta. |
| 2 | Exportar dados, Auth, grants, ledger, configuração, chaves em cofre e Storage por API com manifesto/hash. Restaurar uma cópia isolada. Registrar contagens, RLS, preços, mídia, autorização, tempo e ponto recuperável. | Preservar origem e descartar somente fixtures/cópias autorizadas. Definir RPO/RTO e congelar escritas quando necessário para obter corte consistente. |
| 3 | Preparar TOTP dos dois gestores no projeto correto, validar AAL2 e plano de emergência. Debrief da prova de revogação com JWT antigo. | Revogação e remoção de fator exigem nova concessão e novo fator verificado. |
| 4 | Conferir ledger de produção em 29 e diffs SQL da sequência 30–37: acordos/logos, concorrência, preço/autoria, trial, ciclo de atendimento, fotos, filtros e MFA. Ensaiar incremental sobre restauração representativa, com gates fechados. Aplicar por janela e conferir versão, permissões, índices, checks e smoke após cada grupo. | Migrações com dados exigem reconciliação ou correção incremental. Restauração usa projeto isolado e reconcilia reservas e Pix após o ponto recuperável. |
| 5 | Publicar Worker exclusivo, secrets/refs de produção validados, sem previews, CSP estrita, Images Binding, callbacks HTTPS e cache privado. Antes do DNS, aprovar smoke com acesso privado e validar build Vercel do mesmo candidato contra o schema atualizado. | Voltar à versão Worker anterior ou à Vercel compatível. Preservar sessões/callbacks e os mesmos dados. Nunca redirecionar tráfego real ao staging. |
| 6 | Configurar SMTP, validar remetente, Reply-To, DNS de e-mail, proteção Supabase Auth e prova real de confirmação/recuperação em projeto isolado. Cadastro e trial seguem fechados até autorização comercial. | Desligar envios e cadastro ao detectar abuso ou perda de integridade. Invalidar links indevidos e reconciliar tentativas pelo provedor. |
| 7 | Exportar a zona efetiva e TTLs. Copiar apex e subdomínios, validações, TXT DKIM `resend._domainkey.mail`, CNAMEs `rsend.mail` e `send.mail`, SPF, DMARC e MX reais. Restaurar Null MX `0 .` no domínio que permanecer sem recebimento, após validar o escopo e o canal Reply-To. Homologar no autoritativo alvo antes da mudança. Só exigir DNSSEC contínuo se os dois provedores suportarem e testarem multi-signer. Sem isso, preparar e aprovar explicitamente a janela sem DS: retirar DS primeiro mantendo NS, esperar caches, trocar NS, testar, publicar DS novo somente com DNSKEY correto e validar nos autoritativos, Google e Cloudflare. | Reverter NS sem publicar DS incompatível. Esperar TTLs e validar DNSSEC, Resend e HTTPS. Não remover a zona anterior até estabilizar. |
| 8 | Validar HTTPS e certificados, origem confiável no proxy, WAF/Turnstile/rate limit na zona e no Auth, proteção de admin e rotas alternativas. Aprovar limites, orçamento, responsáveis e critérios de parada. Repetir prova de carga representativa. | Reverter configuração de entrada ou Worker. Manter bloqueio de cadastro e mutações se sob investigação. |
| 9 | Aprovar marca/tag de release e plano de branch. Sincronizar `origin/main` somente por procedimento revisado, com CI verificada e gatilhos de deploy controlados. Confirmar alerta, responsável, logs sanitizados, backups e fallback coerente. A decisão comercial é checkpoint separado. | Usar revert auditável para código. Preservar histórico. Rollback de tráfego não desfaz escritas nem envios já efetuados. |

[Backup do projeto](backup-and-restore.md) · [Inventário de migrations](supabase-migration-inventory-k1-c.md) · [DNSSEC Cloudflare](https://developers.cloudflare.com/dns/dnssec/) · [RFC 7505 Null MX](https://www.rfc-editor.org/rfc/rfc7505)

## Orçamento e autorizações

| Item | Custo base anunciado e dependência |
| --- | --- |
| Workers Paid | **US$ 5/mês por conta**, com 10 milhões de requisições e 30 milhões de milissegundos de CPU por mês incluídos na cobrança padrão. Além da franquia, US$ 0,30/milhão de requisições e US$ 0,02/milhão de ms de CPU. Memória permanece em 128 MB. Verificar limite de gasto e impacto de bloqueio na conta. [Preços](https://developers.cloudflare.com/workers/platform/pricing/) |
| Supabase Pro | **A partir de US$ 25/mês** com primeiro projeto e backups diários retidos por sete dias. Projeto adicional na mesma organização a partir de US$ 10/mês, hipótese a confirmar antes de mudar o staging. PITR e cópia de Storage separados. [Preços](https://supabase.com/pricing) · [Backup](https://supabase.com/docs/guides/platform/backups) |
| Resend, DNS e imagens | **US$ 0/mês** inicialmente com Resend Free, 3.000/mês e 100/dia, e Images Free com 5.000 transformações mensais na franquia inicial. Usar Storage Supabase para binários. Conferir transformações e regras que o plano de zona oferece, sem pressupor funções WAF de outros planos. Turnstile Free pode atender o piloto. [Resend](https://resend.com/pricing) · [Images](https://developers.cloudflare.com/images/pricing/) · [WAF](https://developers.cloudflare.com/waf/) · [Turnstile](https://developers.cloudflare.com/turnstile/plans/) |

**Piso proposto de produção US$ 30/mês**, condicionado a um projeto no Pro e uso nas franquias. Câmbio, tributos, projeto adicional, PITR, excedentes, renovação do domínio, caixa de suporte e eventual serviço pago de fallback dependem da decisão e do inventário. A K3-A.3 mantém o custo mensal de US$ 0.

Autorizações requeridas do proprietário, por ordem:

1. Teto de gasto, contas de cobrança e tratamento de excedentes, incluindo escolha de manter staging em organização separada se aplicável.
2. Identidade dos dois gestores e indicação de operador de backup, DBA, responsável pelo DNS, monitoramento e privacidade. Aprovar objetivos de recuperação e acesso à cópia de produção.
3. Aprovação dos textos legais, suporte/Reply-To monitorado e regras de cancelamento, retenção e elegibilidade do trial.
4. Janela de migrations e Worker, transporte de e-mail e destinatários de homologação, carga representativa e janela de DNS. Aprovar qualquer período sem DNSSEC separadamente.
5. Aprovação explícita para sincronizar `origin/main`, publicar o domínio final e, em etapa separada, abrir cadastro ou liberar trial comercial.

## Evidência e escopo

| Ensaio | Resultado |
| --- | --- |
| Vitest | 854/854 em 44 arquivos. A regressão de layout roda separadamente em Chromium. |
| Typecheck e lint | Passaram. |
| Next.js | Turbopack passou no checkout que contém as dependências. O build Webpack isolado foi usado para reproduzir o achado anterior. |
| OpenNext | Build Linux em Docker passou com Next 16.4.5, OpenNext 1.20.19 e Node 24.22.3. O alerta conhecido de middleware Node experimental continua aplicável. |
| PostgreSQL | MFA passou localmente. As cinco verificações da suíte de trial/financeiro compatível com a migration 37 passaram em staging, em rollback. A suíte hospedada exigiu staging vazio e recusou a cópia local pré-populada. A antiga suíte unitária da migration 33, ao rodar sobre a 37, também recusou o fixture financeiro AAL1. Ambos são pré-requisitos já expressos nos testes. |
| Navegador | Login 16/16, matriz das oito telas 16/16 e quatro verificações de modais passaram. O leitor de tela fica pendente de evidência audível. |
| Regressão hospedada | Agenda 36/36, Access e CSP estrita em rotas e assets, MFA financeiro e sessões passaram. O binding Images foi confirmado no manifesto ativo, com validação de transformação da [K2-C](staging-k2-c.md). A carga desta etapa não repetiu a bateria de processamento de Imagens. |
| Integridade | `git diff --check` e verificação de segredos com Gitleaks. |

A versão candidata está ativa apenas no [staging protegido](https://lps-agenda-staging.lpsagenda-qa.workers.dev). As duas versões ficaram na mesma política de entrada, com visitantes anônimos redirecionados ao Access inclusive em assets e no endpoint amostrado. Previews permanecem desativadas. A política Access de e-mail único foi preservada. A leitura do OAuth do Wrangler não deu acesso à política para reauditar a lista, que foi documentada na K2-B. Nenhum e-mail foi disparado neste ensaio. [Estado final e evidências](qa-k3-a3/)

Nenhuma alteração em DNS, Registro.br, Supabase de produção, Vercel ou `origin/main`. Nenhum plano pago, cobrança, cron, anúncio ou campanha foi habilitado.
