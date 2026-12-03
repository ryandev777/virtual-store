import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../../../common/auth/public.decorator';
import {
  ApiCommonErrorResponses,
  ApiErrorResponses,
} from '../../../common/swagger/api-error-response.decorator';
import { SwaggerTag } from '../../../config/swagger.config';
import { PaymentWebhookDto } from '../dtos/payment-webhook.dto';
import {
  WEBHOOK_SIGNATURE_HEADER,
  WEBHOOK_SIGNATURE_PREFIX,
} from '../guards/webhook-signature';
import {
  INVALID_WEBHOOK_SIGNATURE_MESSAGE,
  WebhookSignatureGuard,
} from '../guards/webhook-signature.guard';
import { WebhooksService } from '../services/webhooks.service';
import { WebhookResultView } from '../views/webhook-result.view';

const ROUTE_EXAMPLE = '/api/v1/webhooks/payments';

@ApiTags(SwaggerTag.Webhooks)
@ApiCommonErrorResponses()
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Post('payments')
  @Public()
  @UseGuards(WebhookSignatureGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Recebe notificações de status do gateway',
    description: [
      'Endpoint chamado pelo gateway quando o status de um pagamento muda. Não usa API key: a autenticidade é garantida pela assinatura.',
      '',
      `**Assinatura:** header \`${WEBHOOK_SIGNATURE_HEADER}: ${WEBHOOK_SIGNATURE_PREFIX}<hex>\`, com o HMAC-SHA256 do **corpo bruto** da requisição usando o segredo \`WEBHOOK_SECRET\`. Para testar localmente, use \`npm run webhook:send\` (ver README), que assina o corpo automaticamente.`,
      '',
      '**Idempotência:** cada eventId é processado uma única vez. Reenvios do mesmo evento respondem 200 com status duplicate, sem reaplicar nada.',
      '',
      '**Regras:** o novo status só é aplicado se for uma transição válida (ex.: um webhook "approved" atrasado não reabre um pagamento cancelado). O evento é registrado mesmo quando ignorado.',
    ].join('\n'),
  })
  @ApiHeader({
    name: WEBHOOK_SIGNATURE_HEADER,
    required: true,
    description: 'HMAC-SHA256 do corpo bruto, em hexadecimal, com prefixo.',
    example: `${WEBHOOK_SIGNATURE_PREFIX}3f1c9a0e5b7d2c4f6e8a1b3d5f7092c4e6a8b0d2f4163857a9cbedf0123456789`,
  })
  @ApiOkResponse({
    description: 'Evento recebido (primeira vez ou duplicado).',
    type: WebhookResultView,
  })
  @ApiErrorResponses(
    {
      status: HttpStatus.BAD_REQUEST,
      description: 'Corpo inválido.',
      message: [
        "O campo 'status' deve ser um destes valores: pending, approved, captured, confirmed, declined, failed, cancelled, canceled, refunded, expired.",
      ],
      path: ROUTE_EXAMPLE,
    },
    {
      status: HttpStatus.UNAUTHORIZED,
      description: 'Assinatura ausente ou inválida.',
      message: INVALID_WEBHOOK_SIGNATURE_MESSAGE,
      path: ROUTE_EXAMPLE,
    },
    {
      status: HttpStatus.NOT_FOUND,
      description:
        'Nenhum pagamento com esse identificador do gateway. Nada é registrado, então o gateway pode reenviar depois.',
      message:
        'Nenhum pagamento com o identificador do gateway payments_b6b9acf89e72e2ef foi encontrado.',
      path: ROUTE_EXAMPLE,
    },
    {
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      description:
        'Aprovação recebida, mas um produto do pedido ficou sem estoque. Nada é registrado.',
      message: [
        "Estoque insuficiente para 'Teclado Mecânico' no momento da aprovação do pagamento.",
      ],
      path: ROUTE_EXAMPLE,
    },
  )
  handlePaymentEvent(
    @Body() dto: PaymentWebhookDto,
  ): Promise<WebhookResultView> {
    return this.webhooksService.handlePaymentEvent(dto);
  }
}
