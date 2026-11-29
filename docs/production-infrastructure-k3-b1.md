# K3-B.1 — Workers Paid e Supabase Free

29/11/2026 · Base `e93b284` · `codex/staging-k2`

**NO-GO para executar a K3-B.2 ou lançar comercialmente.** O Workers Paid está ativo. O backup próprio passou com dados sintéticos e a ativação da rotina de produção ficou pendente a pedido do proprietário. A janela real exige backup recuperável, gestores reais com MFA, validação do fallback e aprovação específica.

## Cloudflare e custo

- O checkout e a assinatura confirmaram **US$ 5/mês antes de impostos**, mais o consumo excedente aplicável. O painel registrava **US$ 0,00** de uso faturável de Workers no ciclo de 27/11 a 26/12. A conta contém somente o Worker de staging. Supabase, Resend, Images, Access, DNS e GitHub permanecem no plano gratuito autorizado.
- Configurei o bloqueio de novas invocações com aviso ao e-mail já registrado na conta ao chegar a **US$ 0,01 de excedente** de requisições/CPU. Zero é indisponível. Um alerta adicional precisa ficar abaixo do bloqueio, então o primeiro aviso é o próprio aviso de bloqueio. Produção e staging compartilharão a política. Reconciliação e bloqueio têm latência e o corte pode gerar HTTP 1103. O valor é um gatilho de contenção, com eventual ultrapassagem, e exclui a assinatura e outros produtos. Nenhum excedente adicional foi aprovado. [Controles de custo](https://developers.cloudflare.com/workers/platform/spend-management/) · [Políticas e limiar mínimo](https://developers.cloudflare.com/billing/manage/spend-management/cli/)
- Workers Paid inclui 10 milhões de requisições e 30 milhões de ms de CPU mensais. Os excedentes anunciados são US$ 0,30/milhão de requisições e US$ 0,02/milhão de ms. Fixei **1.000 ms de CPU por invocação** no Worker de staging, cerca de três vezes os 323 ms de p99 da agenda na K3-A.3. Usar o mesmo valor como ponto de partida de um Worker de produção futuro após medir QR, uploads, financeiro e inicialização. A memória permanece limitada a 128 MB por isolate. [Preço](https://developers.cloudflare.com/workers/platform/pricing/) · [Limites](https://developers.cloudflare.com/workers/platform/limits/)
- A edição do limite no painel criou uma versão de configuração em staging. A sonda posterior recebeu 302 para o Access sem credencial e 200 com sessão aprovada, nonce CSP aplicado, previews desligadas, binding real de Images e Supabase de homologação. Mantidos os controles existentes de sessão, limites por IP/telefone no app, CSP e gates. A regra WAF de zona e Turnstile de produção são etapas separadas. [Leitura do Worker](qa-k3-b1/worker.json) · [Evidência base](production-infrastructure-k3-a3.md#agenda-e-capacidade)

**Operação.** Acompanhar diariamente Billing, Observability e métricas por Worker. Usar o consumo agregado para o orçamento e segmentar requisições, CPU, memória, 429, 5xx, erros de CPU e 1103 por hostname e rota. Abrir incidente ao ultrapassar 70% de uma franquia ou crescer fora do padrão. A 85%, suspender ensaios e novas rotas, reduzir carga opcional e preservar reservas, leitura e operação financeira existente. Diante de gasto anormal, interromper o ensaio, registrar janela e rota, restringir o ingresso abusivo disponível, conter o Worker afetado e só retomar após confirmação da causa e autorização de orçamento. Um 1103 exige conferir Billing e a política da conta. Após o lançamento, usar fallback Vercel somente se compatível com o schema e dentro da janela autorizada.

## Supabase Free — consumo e franquias

Organização Free com os dois projetos ativos, em `us-east-1`. Produção está em PostgreSQL 17.11 e 29 migrations. Staging está em PostgreSQL 17.12 e 37 migrations. Ambas têm 60 conexões configuradas. A leitura de 29/11 foi agregada, sem dados individuais. A organização já usa os dois projetos gratuitos.

| Recurso | Produção | Staging | Organização / limite |
| --- | ---: | ---: | --- |
| Banco | 15.259.315 B (3,1%) | 16.578.227 B (3,3%) | 500 MB por projeto |
| Storage | 0 B / 0 objetos | 0 B / 0 objetos | 1 GB compartilhado |
| Conexões no instante da coleta | 7/60 | 7/60 | 60 por Postgres, Supavisor até 200 clientes e pool padrão 15 no Nano |
| Barbearias / profissionais / clientes | 2 / 4 / 6 | 0 / 0 / 0 | Crescimento por projeto |
| Agendamentos / assinaturas / pagamentos | 8 / 0 / 0 | 0 / 0 / 0 | Crescimento por projeto |
| Auditoria / contas Auth | 21 / 3 | 43 / 0 | Contas existentes são um estoque diferente de MAU |
| Fotos privadas / logos | 0 / 0 | 0 / 0 | Medir quantidade e bytes separadamente |
| Egress sem cache no ciclo | 0,009 GB | 0,001 GB | 0,010 / 5 GB |
| Egress em cache no ciclo | 0 GB | 0 GB | 0 / 5 GB |
| MAU no ciclo | 2 | 56 | 58 / 50.000 |
| Invocações Edge no ciclo | 0 | 12 | 12 / 500.000 |
| Ingestão / consulta de logs | 0,011 / 0,143 GB | 0,005 / 0,506 GB | aproximadamente 0,015 / 0,649 GB, com arredondamento por visão |

Ciclo de 10/11 a 10/12/2026 no painel. Os valores de egress, MAU, Edge e logs são do painel de uso. Para banco, a tabela usa a medida instantânea `pg_database_size`. O resumo de faturamento arredondado exibiu 0,031 GB em produção, 0,032 GB em staging e 0,032 GB na visão da organização. A série do painel e a consulta pontual serão mantidas como observações distintas. [Baseline](qa-k3-b1/supabase-baseline.json) · [Consumo do Supabase](https://supabase.com/docs/guides/platform/manage-your-usage)

No Nano, a CPU é compartilhada e a memória chega a 0,5 GB. Para Edge Functions, Free inclui 256 MB, CPU de 2 s por execução e duração de 150 s. Os limites de Auth são por ação, com janela e escopo próprios. O fluxo final exige CAPTCHA, limite de envio e testes próprios de cadastro e recuperação. Egress cached e uncached têm franquias independentes. O Free pode pausar projetos após cerca de sete dias de baixa atividade. Não há backup diário gerenciado disponível para este procedimento nem PITR incluso. [Preços](https://supabase.com/pricing) · [Compute e conexões](https://supabase.com/docs/guides/platform/compute-and-disk) · [Edge Functions](https://supabase.com/docs/guides/functions/limits) · [Egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress) · [Limites do Auth](https://supabase.com/docs/guides/auth/rate-limits) · [Backups](https://supabase.com/docs/guides/platform/backups)

### Monitoramento

O [coletor somente leitura](../scripts/ops/supabase-free-usage.mjs) registra timestamps, tamanho e conexões do banco, estoque por classe e bytes/objetos por projeto, além do total de Storage. Usa os dois refs explícitos e omite linhas individuais. Saída 1 sinaliza medição indisponível e saída 2 um limiar crítico. Painel da organização é a referência para MAU, Edge Functions, egress e quotas compartilhadas. CPU, memória e conexões precisam de séries durante operação real ou ensaio autorizado. A API de métricas retornou 401 nos dois projetos com as credenciais disponíveis. A linha de base separa as conexões pontuais verificadas das séries de CPU, memória e I/O ainda pendentes. Antes do ensaio, confirmar acesso pelo painel de Observability ou aprovar credencial de coleta dedicada. [Metrics API](https://supabase.com/docs/guides/observability/metrics) A leitura única permite estabelecer linha de base, sem inferir a capacidade máxima de barbearias.

| Estado | Banco por projeto | Storage da organização | Ação |
| --- | ---: | ---: | --- |
| Acompanhar (50%) | 250 MB | 500 MB | Comparar com o ciclo anterior e projetar tendência com janela conhecida. |
| Preventivo (70%) | 350 MB | 700 MB | Identificar o maior consumidor, reduzir gasto opcional e preparar revisão de capacidade. |
| Crítico (85%) | 425 MB | 850 MB | Fechar novos onboardings e suspender cargas e uploads não essenciais com autorização operacional. Preservar leituras e escritas dos clientes atuais. |

Aplicar os mesmos percentuais a MAU, egress, invocações e métricas de saturação com limite conhecido. Quando o volume crescer, guardar série privada de contagens e bytes por área, registrar variação de bytes por imagem/objeto e acompanhar consultas e latência. Não apagar dados históricos automaticamente. Reavaliar Pro diante de uso recorrente próximo aos limites, CPU/IO/locks/conexões saturados por carga legítima, requisitos de disponibilidade ou recuperação superiores, ou receita que justifique recursos adicionais. Upgrade depende de autorização explícita.

**Indisponibilidade e pausa.** Usar sinais de chamadas reais, saúde exibida pelo fornecedor e observação do Worker. Uma pausa esperada em pré-lançamento exige consultar o painel e, na janela aprovada, reativar o projeto, esperar Auth, REST, Storage e PostgreSQL e executar smoke somente em fluxos autorizados. Recuperar a partir do backup se a plataforma não oferecer restauração para a pausa ou se houver perda. Evitar sondas geradoras de tráfego destinadas a impedir a pausa. Na aplicação, erros exibem mensagem breve sem detalhes técnicos. Falha no rate limit fecha mutações de reserva. O usuário recebe orientação para verificar uma reserva de resultado incerto antes de repetir. Confirmação só é emitida após a escrita bem-sucedida, e falha de revalidação de interface após uma escrita não muda seu resultado. Financeiro usa identificadores de operação e reconcilia status antes de repetir. Os controles do banco de conflito, isolamento e Pix permanecem.

## Backup próprio e recuperação

**Automação preparada, desativada por decisão do proprietário.** Nenhum executor contínuo ou destino separado foi aprovado para dados reais. Nenhuma cópia de produção foi gerada nesta etapa. A meta inicial é **RPO 24 h e RTO 4 h**, sujeita a ensaio no executor e destino efetivos. Para ativar, seguir o [procedimento de backup Free](backup-and-restore.md#rotina-própria-supabase-free).

O [executor](../scripts/ops/supabase-free-backup.mjs) usa pg_dump custom com schema/dados/grants/RLS/RPCs, export de roles sem senhas, Auth e identities e ledger, exporta os objetos por Storage API e autentica a cópia com AES-256-GCM. Confere versão/estado dos objetos antes e depois e verifica hashes antes de publicar o conjunto. Exclui sessões e fatores, que serão reemitidos/reinscritos no incidente, e metadados de objetos que a própria API recria. Um estado inconsistente fica incompleto e pede nova execução. A credencial operacional é exclusiva, guardada fora do Git, e o destino deve usar controle de acesso e estar disponível independentemente do banco.

Em QA local, exportação e validação cifrada passaram com quatro objetos sintéticos. Um banco separado sem endpoint HTTP recebeu a restauração PostgreSQL e passou verificações de identities, agenda, ledger, RLS, RPCs e grants. O teste rejeitou corrupção, chave errada e origem fora do escopo. A K3-A também comprovou reimportação pela API de Storage, acesso privado, re-login e templates Auth em stack independente. A K3-B.2 exige repetir a restauração do **conjunto de produção**, incluindo Storage e papéis, em destino isolado e verificar o tempo completo. [Prova cifrada](qa-k3-b1/restore.log) · [Prova de Auth/Storage](qa-k3-a/restore.log)

## Sessão de gestores e acessibilidade

**Horário confirmado com o proprietário: terça-feira, 01/12/2026, 19h–19h45, horário de Brasília.** Titular e substituto seguem pendentes de cadastro/validação reais. Nenhuma conta real foi alterada. Na leitura inicial, produção tinha zero fatores TOTP verificados, com inscrição e verificação TOTP já permitidas.

1. De 19h a 19h10, identificar as duas contas em canal privado, conferir o escopo mínimo e preparar o fluxo de recuperação supervisionada. Registrar somente papéis e estado no relatório.
2. De 19h10 a 19h30, cada gestor usa o próprio dispositivo para cadastrar, desafiar e verificar TOTP, com senha, QR, seed, códigos e tokens fora do chat. Verificar a sessão AAL2 e a prontidão para a migration 37. O DBA valida o acesso financeiro no servidor e PostgreSQL após a migration, na janela separada.
3. De 19h30 a 19h45, abrir a QA local das contas sintéticas e usar Narrador (`Win+Ctrl+Enter`) ou NVDA. Registrar o anúncio ouvido de rótulos, erro, foco em modal e retorno, ordem e contraste em temas diferentes. Se não couber, reservar continuação. [Roteiro de acessibilidade](production-infrastructure-k3-a3.md#acessibilidade-e-sessão-com-o-proprietário) · [Recuperação MFA](production-infrastructure-k3-a3.md#mfa-e-recuperação-administrativa)

## SMTP e jurídico

SMTP direto está **preparado para homologação**. O hook HTTPS restritivo permanece no staging. Para testar transporte direto sem substituir esse hook ou abrir cadastro comercial, usar uma janela autorizada para uma instância de Auth isolada com destinatário aprovado e pré-validar o controle de envio. Usar Resend Free, credencial Sending access do domínio, STARTTLS em smtp.resend.com:587 e limite inicial de quatro envios/hora. Comprovar confirmação, recuperação, expiração e uso único, headers SPF/DKIM/DMARC, chegada e Reply-To monitorado. Testar CAPTCHA/Turnstile e limites diretamente no Auth, respostas neutras, orçamento agregado de até 100/dia e 3.000/mês e abuso do trial. A prova anterior de entrega por HTTPS permanece evidência do hook. [SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp) · [Resend](https://resend.com/pricing) · [CAPTCHA Auth](https://supabase.com/docs/guides/auth/auth-captcha)

Termos e Privacidade foram revisados no código, mantendo sete dias grátis, ausência de cobrança automática, expiração de novas reservas e tratamento de Pix manual. As pendências do proprietário são razão social, CNPJ se aplicável, endereço legal, canais de suporte e privacidade, Reply-To, política de cancelamento/reembolso e retenção por classe incluindo backups. Confirmar operadores, transferências e processo de exclusão, com jurídico, antes de publicar. [Termos](../src/app/termos/page.tsx) · [Privacidade](../src/app/privacidade/page.tsx) · [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)

**Cadastro direto de produção.** A inspeção achou `auth.enable_signup=true` anterior à etapa. Com autorização explícita, alterei somente a opção de novas inscrições de `nphxqqbiyudoxntfmiur` para `false`. O diff final convergiu e o gateway Auth confirmou `disable_signup=true`. As configurações de login, recuperação, redirects, MFA e transporte permanecem independentes da mudança. O staging foi revalidado com cadastro fechado, Send Email Hook restritivo ativo e os dois gates desativados. Produção confirmou o gate manual desativado e manteve o ledger em 29. [Readback](qa-k3-b1/auth-state.json)

## Ensaio Paid sujeito à aprovação

Proposta de **240 requisições ao Worker incluindo calibração, até 10 min, 1/3/5 VUs e 2 req/s**, um único ensaio, somente em staging protegido e dados sintéticos. Planejar até 8 uploads (com casos rejeitados antes do binding) e validar consumo de mídia. Medir as chamadas ao Supabase separadamente, com teto de 4.800 subrequests da aplicação e 50 ações de provisionamento/limpeza. Ler saldo do ciclo e interromper antes de iniciar se qualquer franquia aplicável estiver em alerta. Construir fixtures representativas a partir de contagens sem dados privados.

| Bloco | Fluxos | Evidência |
| --- | --- | --- |
| Preparação | Login, renovação, AAL2 e baseline 1 VU | CSP, cookies, latência por passo e negativa entre tenants. |
| Agenda e reservas | Dia, semana, disponibilidade e concorrência pela mesma vaga | Uma reserva efetiva, conflitos esperados e total de RPCs/REST/Auth. |
| QR, imagens, financeiro | QR, uploads válidos/inválidos e consulta financeira sintética | CPU, memória, latência e taxa de bytes deslocados, sem confirmação de Pix real. |
| Controle e comparação | 3 e 5 VUs | p50/p95/p99, fila, I/O, locks, CPU/tempo de parede e bytes por camada. |

Cruzar invocações, rede/TTFB, telemetria por rota e PostgREST, tempo interno das consultas e PostgreSQL. Parar com 1102/1103, limite de memória, 429, 5xx, falha de autorização, duplicidade, CPU perto de 1 s, duas ondas consecutivas com p95 acima de 2 s ou qualquer teto de tempo, requisições, consumo ou custo. O ensaio ampliado ficou pendente de aprovação. Produção fica fora do ensaio.

## Preparação 29 → 37 e janela

Ordem exata das oito versões, preservadas no Git:

| Número | Versão | Verificação |
| --- | --- | --- |
| 30 | 20261123120000 | Acordos manuais e logos, ownership de Storage e funções. |
| 31 | 20261125005128 | Capacidade contratual, trava por tenant e reconciliação. |
| 32 | 20261125085435 | Integridade de preço histórico e autoria. |
| 33 | 20261126095208 | Trial Premium de sete dias e gate fechado. |
| 34 | 20261127093958 | Ciclo de vida do atendimento e compatibilidade do fallback. |
| 35 | 20261127094648 | Reconciliação das fotos privadas e restrição de escrita. |
| 36 | 20261127094922 | Diretório e filtros financeiros, isolamento e permissões. |
| 37 | 20261128082411 | Exigência de TOTP vivo, AAL2 e testes de revogação. |

Staging no mesmo plano já executa as 37 migrations com PostgreSQL 17.x. A leitura confirmou RLS em todas as tabelas públicas e duas buckets com cinco políticas de Storage no staging, versus uma bucket e uma política em produção. O ensaio incremental anterior 29 → 36 preservou a fixture. A migration 37 passou no staging e em QA local. [K2-A](qa-k2-a/migration-upgrade.log) Validação adicional de produção exige ensaio em cópia isolada, confirmar ownership e grants, RLS, Storage, ledgers, Auth/MFA, gates e compatibilidade da Vercel com o schema. A Vercel permanece como fallback aprovado só após smoke e confirmação do contrato de funcionalidades da versão. Os scripts antigos de Vercel serão mantidos disponíveis para rollback de tráfego. Correções de dados exigem reconciliação ou restauração isolada com inventário de escritas posteriores.

**Janela proposta, sujeita à aprovação:** quarta-feira, 02/12/2026, das 22h à meia-noite de Brasília, com corte de escrita apenas se necessário e responsável de plantão. Reagendar se backup, MFA, fallback, ensaio incremental ou gates não estiverem comprovados. Antes de qualquer migration obter backup adicional verificável e registrar versões de origem e destino. Grupo 30–32, smoke de preço/contratos/Storage, grupo 33–36, smoke de agenda, trial fechado e financeiro, e 37 após confirmar readiness dos gestores. Parar em desvio de schema, permissão, referência, preço ou pagamento e reconciliar antes de retomar. Nenhuma migration foi aplicada em produção nesta fase.

## Verificações

- Vitest **856/856 em 44 arquivos**, incluindo 854 existentes e duas regressões novas. Typecheck e lint concluíram com código 0.
- Next.js Turbopack e OpenNext Linux concluíram. A verificação HTTP em loopback confirmou a renderização de Termos e Privacidade. O alerta conhecido de middleware Node experimental do OpenNext permanece.
- A suíte local PostgreSQL de MFA passou e terminou em rollback. As verificações hospedadas foram somente leitura, exceto o fechamento de novas inscrições de produção especificamente autorizado. O smoke do staging pós-ajuste de CPU passou com Access e CSP.
- Backup AES-256-GCM e restauração PostgreSQL sintética passaram. A validação do backup real antes da janela permanece pendente.
- `git diff --check` e Gitleaks passaram. [Logs sanitizados](qa-k3-b1/)

[Relatório K3-A.3](production-infrastructure-k3-a3.md) · [Checklist](pre-launch-checklist.md)
