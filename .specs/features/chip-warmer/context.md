# Aquecedor de Chip — decisões do dono

**Colhido em**: 2026-12-03 · **Spec**: `spec.md` · **Status**: pronto para design
Termo de produto: **sessão** (nunca instância); cada sessão habilitada no módulo é um **número**.

## Fronteira

Produto independente `WARMER` (como o Saver): os números dos assinantes trocam mensagens automáticas **só entre
si**, com ritmo humano, para criar histórico de uso em chips novos. O cliente só escolhe quais sessões entram.
Toda configuração do motor e todo detalhe de envio/recebimento é do super admin.

## Fechadas

| # | Tema | Decisão |
| --- | --- | --- |
| D1 | Planos | `WARMER_LITE` 1 número · `WARMER_PRO` 5 · `WARMER_MAX` 15 |
| D1 | Preço (só vitrine, nunca no banco) | Mensal: R$ 29,90 / 119,00 / 299,00. Anual, pelo checkout da Cakto: 12x de R$ 19,90 / 89,90 / 223,50 no cartão, ou à vista R$ 192,67 / 870,40 / 2.163,90. Os totais passados antes (R$ 238,90 / 1.074,00 / 2.682,00) eram o parcelado em 12x; no PRO o checkout está em 89,90, não 89,50 |
| D1 | Ofertas da Cakto | lite-mensal `3smabkn` · lite-anual `337bmv9` · pro-mensal `jqth5za` · pro-anual `dc5npkr` · max-mensal `o7ztfta` · max-anual `qaik7b7` |
| D1 | Número extra | R$ 24,90/mês por número, em qualquer plano |
| D2 | Vaga | Sessão conectada **só para aquecer** (perfil leve) tem vaga própria: conta em `warmer_numbers`, fora de `whatsapp_sessions`. Sessão que o cliente já usa em Afiliados também pode ser habilitada: segue contando em Afiliados e ocupa 1 vaga do Aquecedor |
| D3 | Visão do cliente | Por número: liga/desliga, vagas usadas, estado (aquecendo, pausado + motivo, desconectado), dia e fase. **Sem** contadores, **sem** parceiros, **sem** nota de saúde |
| D4 | Extras na v1 | Health Score interno (super admin, alimenta o motor), texto gerado por IA, mídia e figurinhas, e-mail ao cliente quando o número pausa ou cai |
| D5 | Audiência inicial | Módulo e todos os recursos nascem **só para super admin**, com flags: audiência (`WARMER_AUDIENCE` → flag "Só super admin" em `/admin/plan-entitlements`), job do motor desligado por padrão, chave geral nas configurações do motor |
| D6 | Painel de detalhes | Envios, recebimentos, pares, saúde, configurações e conteúdo: só super admin |
| D7 | Leveza | O módulo usa do Baileys só o necessário (texto, presença, lido, mídia de saída). Sessão dedicada não sincroniza histórico, grupos, contatos nem baixa mídia |
| D8 | Todos os workers | O motor usa **todos** os números habilitados, de todos os workers: o conjunto disponível é um só, compartilhado entre os processos |
| D9 | Mapa de trocas | Na área do Aquecedor do super admin: mapa visual de quem envia para quem e quem recebe de quem, fácil de ler |
| D10 | Detector de restrição | Dispositivo próprio que identifica sinais de restrição do número, **pausa o envio** e avisa por e-mail o cliente **e** o super admin |
| D11 | Central (hub) | Seed de permissões, planos e templates de e-mail na `pulsosocial_api`, rodável por shell, dentro do plano: o produto tem de funcionar de ponta a ponta |

## Regras derivadas para o código

- Chave `warmer_*` ausente = **zero** (nunca ilimitado). Vagas efetivas = `warmer_numbers` (preset do plano) +
  `warmer_extra_numbers` (por tenant).
- Presets `WARMER_*` trazem `whatsapp_sessions: 0` e `telegram_sessions: 0` explícitos (ausente = ilimitado no resto
  do projeto). O merge de chaves compartilhadas fica com o maior valor, então quem tem Afiliados não perde sessão.
- Só WhatsApp (`engine = baileys`). Sessão Telegram não entra.
- Telefone é único no conjunto de números ativos (o mesmo número não entra por dois tenants).
- Conversa do aquecedor nunca aparece no chat do painel, nem do remetente nem do destinatário.
- Texto do motor nunca leva link, telefone, oferta ou nome de marca.

## A critério do agente

Nomes técnicos (`WARMER`, `warmer_*`, `/warmer`), valores padrão do motor (faixas de delay, rampa, limiares do
disjuntor, pesos da nota), desenho das tabelas, ordem das tarefas.

## Referências

- ProtectZap (`protectzap.com.br`): planos por quantidade de números (1/5/10), "número extra", aquecimento em ~2 semanas.
- RevProtect (`revprotect.revzap.com.br`): mensal × anual com "12x de" e selo de economia.
- Ideias coladas pelo dono: Health Score, motor adaptativo, Circuit Breaker, monitoramento de sessão.

## Ideias adiadas (fora da v1)

| Ideia | Onde fica |
| --- | --- |
| Nota de saúde e totais para o cliente | P2 |
| Número extra cobrado pela central (quantidade no evento de billing) | P2 — a central não manda quantidade hoje; v1 = super admin grava `warmer_extra_numbers` |
| Promover sessão dedicada a sessão completa | P2 |
| Arquivar/silenciar no celular a conversa do aquecedor | P2 |
| Diagnóstico gratuito de um número (isca comercial) | P2 |
| Status, grupos de aquecimento, salvar contato nos dois lados | P3 (pesquisa: API do Baileys não verificada) |
| Cloud API, API REST/webhooks/MCP, testes A/B, análise de campanhas, gestão de consentimento, White Label, Enterprise | Fora: são outro produto (saúde de operação), não aquecimento |

## Pendências que não bloqueiam a v1 (bloqueiam venda)

- Central de billing: **rodar** o seed (permissões `WARMER_{LITE|PRO|MAX}`, planos `copysync-warmer-*`, templates de e-mail) e pôr as seis ofertas, já criadas, no webhook; o seed está no plano (T48, T49), a execução em produção é do dono. Só abrir a audiência depois disso.
- Termo de uso revisado por jurídico (o número do cliente fica visível para outros assinantes; sem garantia contra bloqueio).
- Vender só com `PRODUCT_ACCESS_GATE_MODE=enforce` (`docs/acesso-por-produto.md`).
