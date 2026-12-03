import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import {
  API_KEY_HEADER,
  API_KEY_SECURITY_NAME,
} from '../common/auth/api-key.constants';

export const SWAGGER_PATH = 'docs';

const API_DESCRIPTION = `
API HTTP de uma loja virtual com pagamentos integrados ao ambiente de **staging** do gateway Juntos se Faz.

Esta API é a **fonte da verdade** do estado dos pagamentos: toda mudança de status é validada aqui antes de chamar o gateway e fica registrada no histórico do pagamento.

### Como testar em 5 passos
1. Clique em **Authorize** e informe a chave de API (variável \`API_KEY\` do \`.env\`).
2. \`GET /products\`: copie o \`id\` de um produto com estoque.
3. \`POST /orders\` com o produto e a quantidade: copie o \`id\` do pedido. O total é calculado no servidor.
4. \`POST /orders/{orderId}/payments\` com o header \`Idempotency-Key\` (qualquer UUID novo) e o corpo \`{ "method": "card", "simulateStatus": "approved" }\`.
5. \`GET /orders/{id}\`: o pedido estará **paid** e o estoque terá sido baixado. O histórico completo está em \`GET /payments/{id}\`.

### Autenticação
As rotas protegidas exigem o header \`${API_KEY_HEADER}\`. São públicas apenas a consulta do catálogo, o \`GET /health\` e o webhook, que é autenticado pela assinatura HMAC do corpo.

### Valores monetários
Todos os valores são **inteiros em centavos** (\`17970\` = R$ 179,70), o que evita erros de arredondamento. A conversão para reais acontece apenas na integração com o gateway.

### Idempotência
\`POST /orders/{orderId}/payments\` exige o header \`Idempotency-Key\`. A mesma chave com o mesmo corpo devolve o mesmo pagamento (**200** e \`Idempotent-Replayed: true\`), sem nova cobrança. A mesma chave com outro corpo retorna **409**.

### Ciclo de vida do pagamento
\`\`\`
pending ──► approved ──► refunded
   ├──────► declined     (final)
   ├──────► canceled     (final)
   ├──────► expired      (final)
   └──────► failed ──► pending   (retry)
\`\`\`
Cada pedido tem no máximo **um pagamento ativo** (pending ou approved). O estoque é baixado na aprovação e devolvido no reembolso. O pedido acompanha o pagamento: approved → **paid**, canceled → **canceled**, refunded → **refunded**.

Fora de produção, o campo \`simulateStatus\` pede ao staging do gateway o resultado desejado (approved, declined, failed ou pending).

### Erros
Formato único \`{ statusCode, error, message, path, timestamp }\`, com mensagens em português.

| Status | Quando |
| --- | --- |
| 400 | Dados, parâmetros ou headers inválidos |
| 401 | API key ou assinatura do webhook ausente ou inválida |
| 404 | Recurso não encontrado |
| 409 | Conflito de estado: transição inválida, pagamento ativo, Idempotency-Key reutilizada |
| 422 | Regra de negócio: estoque insuficiente ou produto inativo |
| 429 | Limite de requisições excedido (veja o header \`Retry-After\`) |
| 502 / 503 / 504 | Gateway recusou, está indisponível ou não respondeu a tempo |

### Headers úteis
- \`x-request-id\`: enviado pelo cliente ou gerado pela API; identifica a requisição em todos os logs.
- \`X-RateLimit-Limit\`, \`X-RateLimit-Remaining\` e \`X-RateLimit-Reset\`: situação do limite de requisições.
`.trim();

export enum SwaggerTag {
  Products = 'Produtos',
  Orders = 'Pedidos',
  Payments = 'Pagamentos',
  Webhooks = 'Webhooks',
  Health = 'Health',
}

export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('loja-virtual API')
    .setDescription(API_DESCRIPTION)
    .setVersion('1.0.0')
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: API_KEY_HEADER,
        description:
          'Chave de API definida na variável API_KEY. Clique em Authorize e informe o valor para testar as rotas protegidas.',
      },
      API_KEY_SECURITY_NAME,
    )
    .addTag(
      SwaggerTag.Products,
      'Catálogo da loja. A consulta é pública; o cadastro exige API key.',
    )
    .addTag(
      SwaggerTag.Orders,
      'Pedidos com itens, total calculado no servidor e o pagamento atual.',
    )
    .addTag(
      SwaggerTag.Payments,
      'Criação, consulta e ações sobre pagamentos, integrados ao gateway.',
    )
    .addTag(
      SwaggerTag.Webhooks,
      'Notificações de status enviadas pelo gateway, assinadas com HMAC-SHA256.',
    )
    .addTag(SwaggerTag.Health, 'Saúde da aplicação e do banco de dados.')
    .build();

  const document = SwaggerModule.createDocument(app, config);

  SwaggerModule.setup(SWAGGER_PATH, app, document, {
    customSiteTitle: 'loja-virtual API',
    jsonDocumentUrl: `${SWAGGER_PATH}/json`,
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      filter: true,
    },
  });
}
