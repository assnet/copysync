# Proxy HTTP para leitura de marketplaces

Prefixo: **PXY**

## Contexto

A API roda na Render (Oregon, US). Requisições a lojas brasileiras (Kabum catálogo, Magalu vitrine,
Amazon página, ML página) recebem 403/captcha por IP de datacenter americano. Proxy residencial
brasileiro resolve o bloqueio sem contornar proteção anti-bot (a requisição é legítima, só o IP é estrangeiro).

## Problema

| Cliente HTTP | Destino | Bloqueio observado |
|---|---|---|
| `KabumCatalogClient` | `servicespub.prod.api.aws.grupokabum.com.br` | Nenhum (API pública) — preventivo |
| `HttpProductPageReader` | `mercadolivre.com.br`, `amazon.com.br` | Captcha Amazon, challenge ML |
| `HttpProductPageReader` | `magazineluiza.com.br` (futuro) | 403 Akamai |
| `HttpOfferImageFetcher` | `images.kabum.com.br`, CDNs | Nenhum — preventivo |
| `SheinAffiliateClient` | `br.shein.com` | WAF/IP 403 |
| `HttpShortLinkExpander` | encurtadores | Nenhum — preventivo |
| `MercadoLivreAffiliateClient` | `mercadolivre.com.br` (linkbuilder) | Captcha/challenge |

## Requisitos

### PXY-01 · Configuração global por super admin

O super admin configura o proxy em `platform_settings` via rota admin dedicada. Campos:

- `proxy.enabled` (boolean): liga/desliga global
- `proxy.url` (string): URL do proxy (`http://`, `https://` ou `socks5://`)
- `proxy.username` (string, opcional): usuário
- `proxy.password` (string cifrada, opcional): senha — cifrada com `ISecretCipher` (mesma chave
  `CREDENTIALS_ENCRYPTION_KEY`), AAD = `platform:proxy`
- `proxy.marketplaces` (string[], opcional): lista de providers que usam proxy (`KABUM`, `MAGALU`,
  `AMAZON`, `MERCADO_LIVRE`, `SHEIN`). Vazio ou ausente = todos passam pelo proxy quando
  `enabled = true`. **Shopee fica de fora** do conjunto padrão: usa API oficial que não bloqueia
  IP de datacenter; incluí-la seria overhead sem ganho (o super admin ainda pode marcá-la à mão)

### PXY-02 · Fallback direto

Se o proxy falhar (timeout, conexão recusada, 407, 502, 503), o cliente HTTP **tenta novamente sem
proxy** (fetch direto). Log `warn` com motivo. Nunca bloqueia a operação por falha de proxy.

### PXY-03 · Injeção transparente nos clientes HTTP

Os clientes HTTP existentes recebem o proxy via `fetch` com `dispatcher` (undici `ProxyAgent`).
Nenhum cliente importa proxy diretamente: recebe uma factory de `fetch` ou `dispatcher` injetada
na construção.

### PXY-04 · Sem credencial exposta

- Senha nunca em log, resposta HTTP, evento ou `platform_settings.value` em texto claro
- `GET` da rota admin devolve `passwordSet: true/false`, nunca o valor
- `PUT` aceita `password: null` (remove) ou string (recifra)
- Teste de conectividade (`POST .../test`) não devolve headers do proxy

### PXY-05 · Rota admin

```
GET  /admin/proxy-settings → { enabled, url, username, passwordSet, marketplaces }
PUT  /admin/proxy-settings → body acima + password (string | null)
POST /admin/proxy-settings/test → { ok, latencyMs, ip, error? }
```

Só super admin (`superAdminHook`). `PUT` valida só o formato da URL (protocolo aceito) e grava com
`expectedUpdatedAt` (409 em conflito, como worker scaling). **Não testa conectividade no PUT**: o
teste é explícito pelo `POST .../test`, que pode rodar a config do corpo antes de salvar. Salvar
não pode depender de serviço externo estar no ar.

### PXY-06 · Sem dependência pesada

Usar `undici.ProxyAgent` para HTTP/HTTPS proxy. **`undici` precisa ser dependência explícita** em
`api/package.json` (`dependencies`): não é importável só por rodar Node 22, embora o `fetch` global
(que é o undici por baixo) aceite `{ dispatcher }`. Versão undici 6.x (compatível com o fetch do
Node 22). SOCKS5 adiado (sem dep agora). Nenhum framework de proxy.

### PXY-07 · Configuração por marketplace

O campo `marketplaces` permite restringir o proxy a lojas específicas. Exemplo: proxy só para
`MAGALU` e `AMAZON` (onde o bloqueio é certo), enquanto `KABUM` segue direto.

### PXY-08 · Cache da configuração em memória

Ler `platform_settings` a cada requisição HTTP é caro. Cache de 60 s (como `workerScalingSettings`)
com refresh assíncrono. `PUT` invalida o cache.

### PXY-09 · Painel admin (app/)

Tela `/admin/proxy` (super admin) com:
- Switch liga/desliga
- Campo URL com validação de protocolo
- Campos usuário/senha (senha mascarada, "Alterar" para editar)
- Checkboxes de marketplaces (todos = global)
- Botão "Testar conexão" com feedback de latência e IP
- i18n em `pt-BR` e `en`

### PXY-10 · Compatibilidade com fetch nativo e Baileys

O proxy **só** se aplica aos clientes de marketplace listados (PXY-01). Baileys, SSE, WebSocket,
e qualquer outro fetch da API **não passam** pelo proxy. Isolamento total.

### PXY-11 · Resolver a contradição com `marketplaces-pesquisa.md`

`docs/marketplaces-pesquisa.md` (linha 59) lista **"proxy"** em "O que não fazer: contornar
proteção". Essa feature **não** é contornar proteção: proxy residencial BR só troca o IP de
datacenter estrangeiro por um IP legítimo do país da loja; a requisição continua honesta (sem
stealth header, sem forjar captcha, sem User-Agent de crawler, sem resolver desafio anti-bot).
O doc precisa ser atualizado com essa distinção explícita, senão o próximo dev lê "proxy proibido"
e reverte a feature. **Continua proibido:** usar proxy para furar captcha/WAF/desafio ativo —
se a loja apresenta desafio, a resposta segue sendo "loja indisponível", com ou sem proxy.

## Alternativas avaliadas

| Alternativa | Veredito | Por quê |
|---|---|---|
| Variável de ambiente `HTTP_PROXY` global | Descartada | Afeta todo o processo (Baileys, SSE, healthcheck); não dá pra escolher por loja |
| Proxy fixo em env por marketplace | Descartada | Exige redeploy para mudar; não suporta credencial cifrada |
| Cloudflare Workers como proxy | Descartada | Mesmo datacenter US; complexidade extra; custo por requisição |
| Proxy via `platform_settings` (escolhida) | ✅ | Dinâmico, por loja, cifrado, sem redeploy, padrão já usado no projeto |
| Proxy sidecar (container separado) | Descartada | Complexidade de infra na Render; latência extra; manutenção |

## O que não fazer

- Não usar `HTTP_PROXY`/`HTTPS_PROXY` globais do processo
- Não expor senha do proxy em log, resposta ou banco em texto claro
- Não aplicar proxy a Baileys, SSE, WebSocket ou healthcheck
- Não tornar proxy obrigatório: fallback direto sempre
- Não contornar proteção anti-bot (captcha, stealth headers, User-Agent de crawler)
- Não instalar lib de proxy pesada (> 100 KB)
- Não ler `platform_settings` a cada fetch (cache 60 s)
