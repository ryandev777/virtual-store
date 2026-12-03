# loja-virtual

API HTTP de uma loja virtual que cria e consulta **transações de pagamento** integradas ao ambiente de **staging** do gateway Juntos se Faz. O fluxo é **produto → pedido → pagamento**, com foco em **consistência dos dados**: transações no banco, transições de status validadas, idempotência e nenhum pagamento duplicado ou inválido.

> 🔗 **API hospedada:** https://virtualstore-api.devdigital.dev/docs
>
> 📘 **Documentação interativa (Swagger):** `http://localhost:3000/docs` depois de subir o projeto

## Sumário

- [Stack](#stack)
- [Como rodar](#como-rodar)
- [Testando o fluxo completo](#testando-o-fluxo-completo)
- [Endpoints](#endpoints)
- [Arquitetura](#arquitetura)
- [Modelo de dados](#modelo-de-dados)
- [Ciclo de vida do pagamento e do pedido](#ciclo-de-vida-do-pagamento-e-do-pedido)
- [Criação do pagamento](#criação-do-pagamento)
- [Idempotência](#idempotência)
- [Integração com o gateway](#integração-com-o-gateway)
- [Webhooks](#webhooks)
- [Consistência e concorrência](#consistência-e-concorrência)
- [Segurança](#segurança)
- [Observabilidade](#observabilidade)
- [Testes](#testes)
- [Banco de dados e DBeaver](#banco-de-dados-e-dbeaver)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Decisões técnicas](#decisões-técnicas)
- [Limitações conhecidas e próximos passos](#limitações-conhecidas-e-próximos-passos)
- [Uso de IA](#uso-de-ia)

## Stack

| Camada | Tecnologia |
| --- | --- |
| Linguagem e framework | TypeScript, NestJS 11 |
| Banco de dados | PostgreSQL 16, TypeORM com **migrations** (sem `synchronize`) |
| Validação | class-validator com `ValidationPipe` global (whitelist e rejeição de campos extras) |
| Configuração | @nestjs/config com validação das variáveis por Joi |
| Integração HTTP | @nestjs/axios com timeout, retry e backoff exponencial |
| Documentação | Swagger (OpenAPI 3) em `/docs` |
| Logs | nestjs-pino (JSON estruturado, com mascaramento de segredos) |
| Segurança | helmet, CORS configurável, @nestjs/throttler, API key, HMAC nos webhooks |
| Testes | Jest, Supertest, nock (gateway mockado) e Postgres real nos e2e |
| Infra | Docker multi-stage e docker compose |

## Como rodar

### Pré-requisitos

- **Docker** com Docker Compose.
- **Node.js 22+**, apenas para rodar fora do Docker ou executar os testes.
- Um **token de staging** do gateway Juntos se Faz.

### 1. Configure o `.env`

```bash
cp .env.example .env
```

Preencha no `.env`:

| Variável | O que colocar |
| --- | --- |
| `GATEWAY_TOKEN` | Token de staging do gateway |
| `API_KEY` | Chave de acesso à API (mínimo de 32 caracteres) |
| `WEBHOOK_SECRET` | Segredo para assinar os webhooks (mínimo de 32 caracteres) |
| `DB_PASSWORD` | Senha do Postgres |

Para gerar valores aleatórios:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> O `.env` está no `.gitignore` e nunca deve ser commitado.

### 2a. Rodar tudo com Docker (recomendado)

```bash
docker compose up -d --build
```

Na subida, o container da API **aplica as migrations**, **insere os produtos de exemplo** (só se a tabela estiver vazia) e inicia a aplicação. Ele só sobe depois que o banco estiver saudável.

- Swagger: <http://localhost:3000/docs>
- Health: <http://localhost:3000/api/v1/health>

> Se a porta 3000 já estiver em uso, defina `API_HOST_PORT` (por exemplo, `API_HOST_PORT=3010 docker compose up -d`).

### 2b. Rodar a API localmente (banco no Docker)

```bash
docker compose up -d postgres
npm ci
npm run migration:run
npm run seed
npm run start:dev
```

### Comandos úteis

| Comando | Para quê |
| --- | --- |
| `npm run start:dev` | API com recarga automática |
| `npm test` | Testes unitários |
| `npm run test:e2e` | Testes e2e (requer o Postgres do compose no ar) |
| `npm run test:cov` | Cobertura dos testes unitários |
| `npm run lint` / `npm run typecheck` | ESLint e verificação de tipos |
| `npm run migration:generate -- src/database/migrations/<Nome>` | Gera uma migration a partir das entidades |
| `npm run migration:run` / `migration:revert` | Aplica ou desfaz migrations |
| `npm run seed` | Insere os produtos de exemplo, se não houver produtos |
| `npm run webhook:send -- <externalId> <status>` | Envia um webhook assinado para a API local |

## Testando o fluxo completo

O jeito mais simples é pelo **Swagger** (`/docs`), que tem um guia de 5 passos na página inicial. O mesmo fluxo com `curl`:

```bash
API=http://localhost:3000/api/v1
KEY=<valor de API_KEY>

# 1. Produtos (público)
curl -s "$API/products"

# 2. Pedido: o total é calculado no servidor
curl -s -X POST "$API/orders" -H "x-api-key: $KEY" -H "Content-Type: application/json" \
  -d '{"customerName":"Ana Souza","customerEmail":"ana@example.com","items":[{"productId":"<id do produto>","quantity":2}]}'

# 3. Pagamento: Idempotency-Key obrigatória; simulateStatus pede o resultado ao staging
curl -s -X POST "$API/orders/<id do pedido>/payments" -H "x-api-key: $KEY" -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(node -e "console.log(crypto.randomUUID())")" \
  -d '{"method":"card","simulateStatus":"approved"}'

# 4. Pedido pago, pagamento atual e histórico
curl -s "$API/orders/<id do pedido>" -H "x-api-key: $KEY"
curl -s "$API/payments/<id do pagamento>" -H "x-api-key: $KEY"
```

> **Use uma `Idempotency-Key` nova a cada pagamento.** No Swagger o campo vem com um UUID de exemplo. Repetir uma chave já usada em outro pedido, ou com outro corpo, retorna **409** de propósito: é a proteção contra cobrança duplicada, não um bug (veja [Idempotência](#idempotência)). Repetir a chave com o mesmo pedido e o mesmo corpo devolve o mesmo pagamento com **200**, sem nova cobrança.

O seed inclui produtos para testar os casos de erro: **"Moletom Edição Limitada"** (sem estoque) e **"Relógio Clássico (descontinuado)"** (inativo).

## Endpoints

Prefixo: `/api/v1`. 🔒 = exige o header `x-api-key`.

| Método | Rota | Descrição |
| --- | --- | --- |
| GET | `/products` | Lista produtos (paginado, filtro `active`) |
| GET | `/products/:id` | Detalha um produto |
| POST 🔒 | `/products` | Cadastra um produto |
| POST 🔒 | `/orders` | Cria um pedido (total calculado no servidor) |
| GET 🔒 | `/orders` | Lista pedidos (paginado, filtro `status`) |
| GET 🔒 | `/orders/:id` | Detalha um pedido, com itens e pagamento atual |
| POST 🔒 | `/orders/:orderId/payments` | Cria o pagamento do pedido (header `Idempotency-Key`) |
| GET 🔒 | `/payments` | Lista pagamentos: `status`, `method`, `orderId`, `createdFrom`, `createdTo`, `page`, `limit` |
| GET 🔒 | `/payments/:id` | Detalha um pagamento, com o histórico de status |
| POST 🔒 | `/payments/:id/cancel` | Cancela um pagamento `pending` |
| POST 🔒 | `/payments/:id/refund` | Reembolsa um pagamento `approved` |
| POST 🔒 | `/payments/:id/sync` | Reconcilia o status com o gateway |
| POST 🔒 | `/payments/:id/retry` | Reenvia um pagamento `failed` |
| POST | `/webhooks/payments` | Recebe notificações do gateway (assinatura HMAC) |
| GET | `/health` | Saúde da API e do banco |

Listas retornam `{ data, meta: { page, limit, total, totalPages } }`. Todos os erros seguem `{ statusCode, error, message, path, timestamp }`, com mensagens em português:

| Status | Quando |
| --- | --- |
| 400 | Dados, parâmetros ou headers inválidos |
| 401 | API key ou assinatura do webhook ausente ou inválida |
| 404 | Recurso não encontrado |
| 409 | Conflito de estado: transição inválida, pagamento ativo, `Idempotency-Key` reutilizada |
| 422 | Regra de negócio: estoque insuficiente, produto inativo |
| 429 | Limite de requisições excedido |
| 502 / 503 / 504 | Gateway recusou, está indisponível ou não respondeu a tempo |

## Arquitetura

```mermaid
flowchart LR
    Client["Cliente ou Swagger"] -->|"HTTP + x-api-key"| MW
    GW["Gateway Juntos se Faz<br/>staging"] -->|"Webhook assinado com HMAC"| MW

    subgraph API["API NestJS"]
        direction TB
        MW["helmet, CORS e rate limit"] --> AUTH["Guard: API key ou assinatura"]
        AUTH --> PIPE["ValidationPipe e DTOs"]
        PIPE --> CTRL["Controllers"]
        CTRL --> SVC["Services: regras de negócio"]
        SVC --> VIEW["Views: formato das respostas"]
        SVC --> PORT["Interface PaymentGateway"]
        PORT --> ADAPTER["Cliente HTTP do gateway<br/>timeout, retry e mapeamento de erros"]
        FILTER["Filtro global de erros"]
    end

    SVC -->|"TypeORM, transações e locks"| DB[("PostgreSQL")]
    ADAPTER -->|"HTTPS + Bearer token"| GW
```

O código segue **MVC por módulo** (`products`, `orders`, `payments`, `webhooks`, `health`):

```text
src/
├── common/            # guards, filtro de erros, validação, paginação, utilitários
├── config/            # variáveis de ambiente, Swagger, logs, segurança HTTP, rate limit
├── database/          # data source, naming strategy, migrations e seed
├── integrations/
│   └── payment-gateway/   # interface + cliente HTTP do gateway (camada anticorrupção)
└── modules/
    └── <módulo>/
        ├── models/        # entidades e enums (M)
        ├── views/         # formato das respostas; entidades nunca são expostas (V)
        ├── controllers/   # rotas HTTP e documentação Swagger (C)
        ├── services/      # regras de negócio e transações
        ├── dtos/          # entrada validada
        └── exceptions/    # erros de domínio com mensagem e status
```

- **Controllers** só traduzem HTTP: recebem DTOs validados e devolvem views.
- **Services** concentram as regras. No módulo de pagamentos, cada um tem uma responsabilidade:
  - `PaymentsService`: comandos (criar, cancelar, reembolsar, sincronizar, reenviar);
  - `PaymentQueryService`: consultas;
  - `PaymentRegistrationService`: registro transacional;
  - `PaymentTransitionService`: **o único lugar que muda status**.
- **O gateway fica atrás de uma interface** (`PaymentGateway`). As regras de negócio não conhecem HTTP, e os testes trocam a implementação por um mock.

## Modelo de dados

```mermaid
erDiagram
    products ||--o{ order_items : "vendido em"
    orders ||--|{ order_items : "contém"
    orders ||--o{ payments : "pago por"
    payments ||--o{ payment_events : "histórico de status"
    payments ||--o{ webhook_events : "notificações recebidas"

    products {
        uuid id PK
        varchar name
        varchar description
        int price_cents "CHECK maior que 0"
        int stock "CHECK maior ou igual a 0"
        boolean active
        timestamptz created_at
        timestamptz updated_at
    }
    orders {
        uuid id PK
        varchar customer_name
        varchar customer_email
        int total_cents "CHECK maior que 0"
        order_status status "enum"
        timestamptz created_at
        timestamptz updated_at
    }
    order_items {
        uuid id PK
        uuid order_id FK "CASCADE"
        uuid product_id FK "RESTRICT"
        int quantity "CHECK maior que 0"
        int unit_price_cents "preço no momento da compra"
    }
    payments {
        uuid id PK
        uuid order_id FK
        varchar external_id "id no gateway"
        int amount_cents "CHECK maior que 0"
        char currency "BRL"
        payment_method method "pix ou card"
        payment_status status "enum"
        text pix_code
        varchar idempotency_key UK
        char request_hash "SHA-256 do pedido"
        varchar failure_reason
        timestamptz created_at
        timestamptz updated_at
    }
    payment_events {
        uuid id PK
        uuid payment_id FK
        payment_status from_status "nulo na criação"
        payment_status to_status
        payment_event_source source "api, gateway ou webhook"
        jsonb payload
        timestamptz created_at
    }
    webhook_events {
        uuid id PK
        varchar event_id UK
        webhook_event_type event_type
        uuid payment_id FK
        webhook_event_outcome outcome "applied, unchanged ou ignored"
        jsonb payload
        timestamptz received_at
    }
```

Garantias aplicadas **pelo próprio banco**, não só pelo código:

- **Um pagamento ativo por pedido:** índice único parcial `uq_payments_order_id_active ON payments(order_id) WHERE status IN ('pending', 'approved')`.
- **Idempotência:** `UNIQUE(payments.idempotency_key)` e `UNIQUE(webhook_events.event_id)`.
- **Valores válidos:** `CHECK` em preço, estoque, quantidade e valores, e **enums do Postgres** para status, método e origem.
- **Integridade:** chaves estrangeiras reais. `RESTRICT` impede apagar um produto que já foi vendido.
- **Consultas rápidas:** índices em `payments(status)`, `payments(order_id)`, `payments(created_at)` e `payment_events(payment_id, created_at)`.
- **Datas** em `timestamptz` e **dinheiro em centavos inteiros**.

## Ciclo de vida do pagamento e do pedido

### Pagamento

```mermaid
stateDiagram-v2
    [*] --> pending: pagamento criado
    pending --> approved: gateway aprovou
    pending --> declined: gateway recusou
    pending --> failed: erro técnico
    pending --> canceled: POST cancel
    pending --> expired: gateway expirou
    approved --> refunded: POST refund
    failed --> pending: POST retry
    declined --> [*]
    canceled --> [*]
    expired --> [*]
    refunded --> [*]
```

As transições estão numa **tabela única** (`payment-state-machine.ts`). Qualquer mudança fora dela é rejeitada com **409**, venha da API, da resposta do gateway ou de um webhook.

- `failed` não é final: foi um problema técnico, e o pagamento pode ser reenviado.
- `declined` é final: foi uma decisão do emissor. Para tentar de novo, cria-se outro pagamento.

### Pedido

```mermaid
stateDiagram-v2
    [*] --> pending_payment: pedido criado
    pending_payment --> paid: pagamento approved, baixa o estoque
    pending_payment --> canceled: pagamento canceled
    paid --> refunded: pagamento refunded, devolve o estoque
```

O pedido muda **na mesma transação** que o pagamento. O estoque só é baixado na **aprovação**, nunca na criação do pedido, porque um pedido não pago não reserva produto.

## Criação do pagamento

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente
    participant API as API
    participant DB as PostgreSQL
    participant GW as Gateway

    C->>API: POST /orders/:orderId/payments com Idempotency-Key
    API->>DB: Procura pagamento com essa chave
    alt Chave já usada
        API-->>C: 200 Idempotent-Replayed, ou 409 se o corpo for outro
    end

    Note over API,DB: Transação 1, curta
    API->>DB: SELECT pedido FOR UPDATE
    API->>DB: Valida status do pedido, pagamento ativo e estoque
    API->>DB: INSERT pagamento pending e evento de criação
    Note over API,DB: Commit, nenhum lock fica aberto

    API->>GW: POST /payments com valor em reais e referência
    alt Gateway respondeu
        Note over API,DB: Transação 2
        API->>DB: SELECT pagamento FOR UPDATE
        API->>DB: Aplica status, pedido, estoque e histórico
        API-->>C: 201 com o pagamento
    else 401, 500, 503 ou timeout
        API->>DB: pending para failed, com motivo e evento
        API-->>C: 502, 503 ou 504, pagamento registrado como failed
    end
```

Por que **duas transações com a chamada ao gateway entre elas**:

- **Nenhum lock do banco fica aberto durante a chamada de rede**, que pode levar até 5 s. Segurar um lock nesse tempo travaria outras requisições e esgotaria o pool de conexões.
- **Nenhum pagamento se perde.** O registro `pending` já existe antes de chamar o gateway, então qualquer falha vira `failed`, com o motivo e o histórico, e pode ser reenviada com `POST /payments/:id/retry`.

## Idempotência

```mermaid
flowchart TD
    A["POST com Idempotency-Key"] --> B{"A chave já existe?"}
    B -- "Sim" --> C{"Mesmo pedido e mesmo corpo?<br/>compara o SHA-256 da requisição"}
    C -- "Sim" --> D["200 e Idempotent-Replayed: true<br/>mesmo pagamento, sem nova cobrança"]
    C -- "Não" --> E["409: chave reutilizada com outros dados"]
    B -- "Não" --> F["Trava o pedido com FOR UPDATE"]
    F --> G{"Outra requisição com a mesma chave<br/>gravou enquanto esta esperava o lock?"}
    G -- "Sim" --> C
    G -- "Não" --> H["INSERT do pagamento"]
    H --> I{"Violou UNIQUE idempotency_key?<br/>corrida rara entre pedidos diferentes"}
    I -- "Sim" --> C
    I -- "Não" --> J["Envia ao gateway e responde 201"]
```

São **três camadas**: a checagem rápida, a checagem de novo sob o lock e a restrição `UNIQUE` como última barreira. Nos testes e2e, **5 requisições simultâneas com a mesma chave** geram **1 pagamento** e **1 chamada ao gateway**.

## Integração com o gateway

O cliente HTTP (`juntos-se-faz-payment.gateway.ts`) é uma **camada anticorrupção**:

- converte centavos em reais na ida e na volta;
- traduz o vocabulário do gateway (`cancelled` → `canceled`, `captured` → `approved`);
- valida o formato da resposta;
- confere se o valor confirmado é o valor cobrado;
- transforma qualquer falha em um erro do domínio.

```mermaid
flowchart TD
    A["Falha na chamada ao gateway"] --> B{"Tipo de operação"}
    B -- "GET: consulta, sem efeito colateral" --> C{"429, 5xx, timeout ou erro de rede?"}
    C -- "Sim" --> R["Nova tentativa com backoff exponencial<br/>300 ms e 600 ms, até 2 vezes"]
    C -- "Não" --> F["Falha imediata"]
    B -- "POST: cria, cancela, reembolsa ou reenvia" --> D{"429 ou 503?<br/>o gateway não processou"}
    D -- "Sim" --> R
    D -- "Não: 500, timeout etc." --> N["Não repete: a cobrança pode ter acontecido<br/>repetir poderia cobrar duas vezes"]
```

| Falha do gateway | Resposta da API |
| --- | --- |
| Recusa (401, 422, 500), resposta inválida ou valor divergente | **502** |
| Indisponível ou limitando (429, 503) ou erro de conexão | **503** |
| Sem resposta no tempo limite (`GATEWAY_TIMEOUT_MS`) | **504** |

O motivo técnico (por exemplo, `Gateway respondeu HTTP 401 (invalid_token).`) fica no `failureReason` do pagamento e nos logs. **O token nunca é registrado.**

## Webhooks

`POST /api/v1/webhooks/payments` recebe as mudanças de status enviadas pelo gateway. O contrato está documentado no Swagger:

```json
{ "eventId": "evt_123", "type": "payment.status_changed", "paymentId": "payments_abc", "status": "approved" }
```

Header obrigatório: `x-webhook-signature: sha256=<HMAC-SHA256 do corpo bruto com WEBHOOK_SECRET, em hexadecimal>`.

```mermaid
flowchart TD
    A["Webhook recebido"] --> B{"A assinatura HMAC do corpo bruto confere?"}
    B -- "Não" --> X["401, nada é gravado"]
    B -- "Sim" --> V{"Corpo válido?"}
    V -- "Não" --> X2["400"]
    V -- "Sim" --> T["Abre a transação"]
    T --> P{"Existe pagamento com esse externalId?<br/>trava com FOR UPDATE"}
    P -- "Não" --> NF["404 e rollback: o gateway reenvia depois"]
    P -- "Sim" --> I["INSERT em webhook_events<br/>ON CONFLICT event_id DO NOTHING"]
    I --> D{"A linha foi inserida?"}
    D -- "Não" --> DUP["200 duplicate: nada é reprocessado"]
    D -- "Sim" --> S{"Transição a partir do status atual"}
    S -- "Mesmo status" --> U["200 unchanged"]
    S -- "Inválida" --> IG["200 ignored, fica registrado"]
    S -- "Válida" --> AP["Aplica status, pedido, estoque e histórico<br/>200 applied"]
```

- **Exatamente uma vez:** a deduplicação é feita pelo `UNIQUE(event_id)` do banco, não por um `SELECT` antes. Nos testes, **5 entregas simultâneas do mesmo evento** são processadas uma única vez.
- **Tudo ou nada:** se a aplicação falhar, o registro do evento também é desfeito e o gateway pode reenviar. O evento nunca fica marcado como processado sem ter sido aplicado.
- **Transição inválida responde 200 `ignored`**, não um erro, para o gateway não reenviar para sempre. Exemplo: um `approved` atrasado não reabre um pagamento cancelado.

Para testar localmente, o script assina o corpo e envia o webhook:

```bash
npm run webhook:send -- <externalId do pagamento> approved
```

## Consistência e concorrência

| Risco | Proteção |
| --- | --- |
| Dois pagamentos ativos para o mesmo pedido | Lock pessimista no pedido + índice único parcial no banco |
| Cobrança duplicada por reenvio do cliente | `Idempotency-Key` com hash da requisição + `UNIQUE` |
| Cobrança duplicada por retry automático | POST só é repetido quando o gateway garante que não processou (429/503) |
| Estoque negativo em aprovações simultâneas | `UPDATE products SET stock = stock - n WHERE stock >= n`, atômico |
| Deadlock entre aprovações de pedidos com os mesmos produtos | Itens sempre travados na mesma ordem (`product_id`) |
| Status inconsistente entre pagamento, pedido e estoque | Tudo muda na mesma transação, num único serviço de transição |
| Webhook processado duas vezes | `UNIQUE(event_id)` + `ON CONFLICT DO NOTHING` na mesma transação |
| Pagamento perdido em falha do gateway | Registro `pending` antes da chamada; a falha vira `failed` com histórico |
| Total do pedido manipulado pelo cliente | Total calculado no servidor; campos de preço no corpo são rejeitados |
| Ação inválida chegando ao gateway | Máquina de estados validada **antes** de chamar o gateway |

## Segurança

- **API key** (`x-api-key`) em todas as rotas, exceto a leitura do catálogo, o health e o webhook. O guard é global, então uma rota nova nasce protegida. A comparação é em **tempo constante**.
- **Webhooks autenticados por HMAC-SHA256** do corpo bruto, também comparado em tempo constante.
- **Rate limit** (100 requisições/min por IP, configurável) **antes** da checagem da API key, o que contém tentativas de força bruta. Atrás de um proxy, `TRUST_PROXY=true` faz o limite usar o IP real.
- **helmet** (headers de segurança e CSP), **CORS** restrito por `CORS_ORIGINS` e `X-Powered-By` removido.
- **Validação estrita:** campos desconhecidos são rejeitados, e tipos, limites e formatos são verificados.
- **Erros sem vazamento:** o cliente nunca recebe stack trace nem detalhes internos; erros inesperados viram uma mensagem genérica.
- **Segredos apenas no `.env`:** validados na inicialização, nunca registrados em log, fora da imagem Docker (`.dockerignore`) e fora do git.
- **Container sem root** (`USER node`).

## Observabilidade

- **Logs JSON estruturados** (pino). Em desenvolvimento, `LOG_FORMAT=pretty` deixa uma linha legível por evento. Os logs registram só método, URL, status e tempo: headers e corpo nunca entram, e a API key, o token e a assinatura são mascarados por segurança extra.
- **`x-request-id`:** cada requisição recebe um id (ou reaproveita o enviado pelo cliente), devolvido no header e presente em **todas** as linhas de log daquela requisição.
- **`GET /api/v1/health`:** executa `SELECT 1` no banco com tempo limite de 3 s e responde **503** se ele não responder. É usado pelo healthcheck do Docker.
- **Histórico de pagamentos:** `GET /payments/:id` mostra cada mudança de status com origem e dados, e o motivo de cada falha fica no `failureReason`.

## Testes

```bash
npm test             # unitários: 177 testes, sem banco nem rede
npm run test:e2e     # e2e: 58 testes, com Postgres real e gateway mockado (requer docker compose up -d postgres)
npm run test:cov     # cobertura dos unitários
```

**Unitários** cobrem:
- as 49 combinações da máquina de estados;
- cálculo do total e conversão de centavos (ida e volta exata até R$ 1.000,00);
- disponibilidade de itens;
- política de retry e mapeamento de erros do gateway;
- cliente HTTP, contando o **número real de tentativas**;
- assinatura de webhook;
- o `PaymentsService` com o gateway mockado.

**E2E** sobem a aplicação real contra o banco `virtual_store_test`, com as migrations aplicadas e as tabelas limpas a cada teste. O gateway é simulado na camada HTTP com **nock**, que também confere o header `Authorization` e bloqueia qualquer acesso à internet. Os cenários exigidos estão cobertos:

| Cenário | Resultado verificado |
| --- | --- |
| Pedido: sucesso, produto inexistente, sem estoque | 201 com total do servidor / 422 / 422 listando todos os itens |
| Pagamento com sucesso | 201; pedido `paid`; estoque baixado; histórico |
| Validação | 400 sem chamar o gateway |
| Idempotência | replay 200 com o gateway chamado uma vez; outro corpo 409; 5 requisições simultâneas geram 1 pagamento |
| Segundo pagamento ativo | 409; 5 requisições simultâneas geram 1×201 e 4×409 |
| Gateway 401 / 500 / timeout | 502 / 502 / 504, pagamento `failed`, número de tentativas verificado |
| Transição inválida | 409 sem chamar o gateway |
| Webhook com assinatura inválida | 401, nada gravado |
| Webhook duplicado | 200 `duplicate`, estoque baixado uma única vez |

Para conferir que os testes detectam erros de verdade, bugs foram introduzidos de propósito (por exemplo, repetir POST após erro 500, aceitar qualquer assinatura de webhook, não baixar o estoque). Em todos os casos, a suíte falhou.

## Banco de dados e DBeaver

O Postgres do compose fica exposto em `localhost:5433`, para não conflitar com uma instalação local na 5432.

| Campo | Valor |
| --- | --- |
| Host | `localhost` |
| Porta | `5433` (`DB_HOST_PORT`) |
| Banco | `virtual_store` (testes e2e: `virtual_store_test`) |
| Usuário | `virtual_store` (`DB_USER`) |
| Senha | valor de `DB_PASSWORD` no `.env` |

No DBeaver: **Nova conexão → PostgreSQL**, preencha os campos acima e teste a conexão. O banco de testes é criado automaticamente pelo script de inicialização do container.

As migrations ficam em `src/database/migrations` e são **sempre geradas pela CLI** a partir das entidades (`npm run migration:generate`), nunca escritas à mão. `synchronize` fica desligado.

## Variáveis de ambiente

Todas são validadas na inicialização; se alguma estiver ausente ou inválida, a API não sobe.

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test` ou `production`. Em `production`, `simulateStatus` é recusado |
| `APP_PORT` | `3000` | Porta da API |
| `API_HOST_PORT` | `3000` | Porta no host para o container da API (compose) |
| `LOG_LEVEL` | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace` ou `silent` |
| `LOG_FORMAT` | `json` | `json` ou `pretty` (este último só em desenvolvimento) |
| `CORS_ORIGINS` | `*` | Origens permitidas, separadas por vírgula |
| `TRUST_PROXY` | `false` | `true` quando a API estiver atrás de um proxy reverso |
| `THROTTLE_TTL_MS` / `THROTTLE_LIMIT` | `60000` / `100` | Janela e limite do rate limit por IP |
| `API_KEY` | — | Chave de acesso às rotas protegidas (mínimo de 32 caracteres) |
| `WEBHOOK_SECRET` | — | Segredo do HMAC dos webhooks (mínimo de 32 caracteres) |
| `DB_HOST` / `DB_PORT` | — / `5432` | Endereço do Postgres (`localhost` / `5433` fora do Docker) |
| `DB_HOST_PORT` | `5433` | Porta do Postgres no host (compose) |
| `DB_USER` / `DB_PASSWORD` / `DB_NAME` | — | Credenciais e nome do banco |
| `GATEWAY_BASE_URL` | URL de staging | Endereço da API do gateway |
| `GATEWAY_TOKEN` | — | Token Bearer de staging |
| `GATEWAY_TIMEOUT_MS` | `5000` | Tempo limite por chamada ao gateway |
| `GATEWAY_MAX_RETRIES` | `2` | Novas tentativas, quando permitidas |
| `GATEWAY_RETRY_DELAY_MS` | `300` | Atraso base do backoff exponencial |

## Decisões técnicas

| Decisão | Por quê |
| --- | --- |
| A API é a **fonte da verdade** do status | O staging não valida transições (por exemplo, aceita reembolsar um pagamento cancelado) e sempre informa `pending` na consulta. Validar aqui impede estados impossíveis |
| Dinheiro em **centavos inteiros** | Evita erros de ponto flutuante; a conversão para reais acontece só na borda com o gateway |
| **Locks pessimistas** (`FOR UPDATE`) | Conflitos no mesmo pedido são esperados (cliques duplos, reenvios), e o lock os serializa de forma simples e previsível |
| Restrições também **no banco** | O código pode ter bugs; o índice único parcial e os `CHECK`s garantem as regras mesmo assim |
| Gateway atrás de uma **interface** | Isola o domínio do HTTP, permite testar sem rede e facilita trocar de gateway |
| Webhook com **contrato próprio**, documentado | O staging não documenta um formato de webhook; o vocabulário de status do gateway é aceito e traduzido |
| **Autenticação por API key**, sem cadastro de clientes | O escopo é a integração de pagamentos; o pedido guarda nome e e-mail do comprador (*guest checkout*). Login de clientes com JWT é o próximo passo natural |
| **Views** em vez de devolver entidades | O contrato da API não muda quando o banco muda, e nenhum campo interno vaza |
| **Migrations geradas pela CLI** | O schema é versionado e revisável, sem `synchronize` |

## Limitações conhecidas e próximos passos

- **Estoque na aprovação:** o estoque é verificado na criação do pagamento, mas só é baixado na aprovação. Se duas compras disputarem as últimas unidades e ambas forem aprovadas pelo gateway, a segunda aprovação falha com 422 e o pagamento fica `pending` localmente. **Próximo passo:** reservar o estoque na criação do pagamento, com liberação em caso de falha ou expiração.
- **Expiração de pix:** não há rotina que expire pagamentos pendentes; o status `expired` chega por webhook ou sync. **Próximo passo:** um job agendado para pagamentos pendentes antigos.
- **Chamada ao gateway síncrona:** a criação do pagamento espera a resposta do gateway. Em produção, um *transactional outbox* com uma fila desacoplaria a requisição da chamada externa.
- **Webhook sem timestamp na assinatura:** reenvios são neutralizados pelo `eventId`. Incluir um timestamp no HMAC, com janela de tolerância, reforçaria a proteção contra *replay*.
- **Simulação ligada ao `NODE_ENV`:** uma flag dedicada (por exemplo, `GATEWAY_SIMULATION_ENABLED`) seria mais explícita.
- **Dependências:** o `npm audit` aponta 3 alertas moderados no `glob`/`minimatch` usados internamente pela TypeORM 0.3, apenas com caminhos fixos do projeto (sem entrada de usuário). A correção exige a TypeORM 1.x, com mudanças incompatíveis.
- **Testes de contrato automáticos:** a conformidade entre as respostas e o OpenAPI foi verificada manualmente com chamadas reais. Ferramentas como Schemathesis poderiam fazer isso no CI.
- **Clientes e autenticação de usuários** (JWT), CI/CD e métricas (Prometheus) ficam como evolução.

## Uso de IA

Este projeto foi desenvolvido com o apoio de IA, como par de programação. Descrevo abaixo como ela foi usada e como o resultado foi verificado.

### Ferramentas utilizadas

- **Claude Code** (Anthropic), com o modelo Claude Opus 5.5, usado no terminal durante todo o desenvolvimento: implementação, testes, documentação e verificação.

### Como a IA foi utilizada

O trabalho foi dividido em **etapas pequenas**, cada uma terminando em um commit: configuração, módulos de produtos e pedidos, integração com o gateway, pagamentos, webhooks, logs, segurança, testes unitários, testes e2e, Docker, Swagger e README.

Em cada etapa, a IA:
- propôs e implementou o código seguindo as regras que eu defini;
- executou o código contra o staging real do gateway e contra o banco, para verificar o comportamento;
- explicou as decisões, para que eu entendesse o que estava sendo feito.

Ela também me ajudou a investigar o comportamento do staging. Foi assim que descobrimos que ele não valida transições de status e responde sempre `pending` na consulta, o que levou à decisão de tornar a API a fonte da verdade.

### O que foi revisado e validado

- **Revisei cada etapa antes de commitar.** Fiz todos os commits eu mesmo, um por etapa.
- **Perguntei sobre o que não entendi antes de seguir**, por exemplo, para que serve a tabela `webhook_events` e o que é o teste de contrato da API.
- **Nada foi aceito sem execução:** cada etapa foi verificada com testes automatizados e com chamadas reais à API, ao banco e ao staging do gateway.
- **A verificação encontrou erros no código gerado,** que foram corrigidos antes do commit:
  - um teste de concorrência mostrou que duas requisições simultâneas com a mesma `Idempotency-Key` criavam dois pagamentos. A correção foi checar a chave de novo depois de travar o pedido;
  - o health check ficava travado quando o banco não respondia. Foram adicionados tempos limite;
  - o tradutor de status do gateway aceitaria valores como `constructor`, herdados do objeto. Foi corrigido com `Object.hasOwn`;
  - o teste de contrato mostrou quatro rotas que devolviam 400 sem documentar no Swagger.
- **Bugs foram inseridos de propósito** para confirmar que os testes os detectam.

### Aprendizados

- Integrar com um serviço externo exige **não confiar cegamente nele**: validar as respostas e decidir, para cada tipo de falha, se é seguro tentar de novo.
- **Concorrência é testável:** disparar várias requisições ao mesmo tempo revelou um bug que testes sequenciais não mostrariam.
- A consistência fica mais segura quando as regras estão **também no banco** (índices únicos e `CHECK`s), e não só no código.
- Usar IA bem exige **revisar, executar e questionar**: os erros encontrados só apareceram porque cada etapa foi verificada.
