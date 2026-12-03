import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import {
  API_KEY_HEADER,
  API_KEY_SECURITY_NAME,
} from '../common/auth/api-key.constants';

export const SWAGGER_PATH = 'docs';

const API_DESCRIPTION = [
  'API HTTP de uma loja virtual com pagamentos integrados ao ambiente de **staging** do gateway Juntos se Faz.',
  '',
  '**Fluxo:** consulte os produtos → crie um pedido → crie o pagamento do pedido → acompanhe o status.',
  '',
  'Esta API é a **fonte da verdade** do estado dos pagamentos: o staging do gateway é simulado e não persiste dados, por isso toda transição de status é validada aqui antes de chamar o gateway.',
  '',
  'Todos os erros seguem o formato `{ statusCode, error, message, path, timestamp }`.',
].join('\n');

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
    .addTag(SwaggerTag.Products, 'Catálogo de produtos da loja.')
    .addTag(
      SwaggerTag.Orders,
      'Pedidos com itens e total calculado no servidor.',
    )
    .addTag(
      SwaggerTag.Payments,
      'Pagamentos dos pedidos, integrados ao gateway.',
    )
    .addTag(
      SwaggerTag.Webhooks,
      'Recebimento de notificações de status assinadas com HMAC.',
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
    },
  });
}
