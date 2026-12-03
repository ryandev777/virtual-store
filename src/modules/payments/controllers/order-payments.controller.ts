import { Body, Controller, HttpStatus, Param, Post, Res } from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ApiKeyAuth } from '../../../common/auth/api-key-auth.decorator';
import {
  IDEMPOTENCY_KEY_HEADER,
  IDEMPOTENT_REPLAYED_HEADER,
  IdempotencyKey,
} from '../../../common/http/idempotency-key.decorator';
import { ParseUuidPipe } from '../../../common/pipes/parse-uuid.pipe';
import {
  ApiCommonErrorResponses,
  ApiErrorResponses,
} from '../../../common/swagger/api-error-response.decorator';
import { SwaggerTag } from '../../../config/swagger.config';
import { SimulatedPaymentStatus } from '../../../integrations/payment-gateway/payment-gateway.interface';
import { CreatePaymentDto } from '../dtos/create-payment.dto';
import { PaymentMethod } from '../models/payment-method.enum';
import { PaymentsService } from '../services/payments.service';
import { PaymentView } from '../views/payment.view';

const ORDER_ID_EXAMPLE = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';
const PAYMENT_ID_EXAMPLE = 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f';
const ROUTE_EXAMPLE = `/api/v1/orders/${ORDER_ID_EXAMPLE}/payments`;

@ApiTags(SwaggerTag.Payments)
@ApiKeyAuth()
@ApiCommonErrorResponses()
@Controller('orders/:orderId/payments')
export class OrderPaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  @ApiOperation({
    summary: 'Cria o pagamento de um pedido',
    description: [
      'Registra o pagamento como **pending**, envia ao gateway e atualiza o status com a resposta.',
      '',
      `**Idempotência:** o header \`${IDEMPOTENCY_KEY_HEADER}\` é obrigatório. Repetir a mesma chave com o mesmo corpo devolve o mesmo pagamento (200 e header \`${IDEMPOTENT_REPLAYED_HEADER}: true\`), sem nova cobrança. A mesma chave com outro corpo retorna 409.`,
      '',
      '**Regras:** o pedido precisa estar em pending_payment e não pode ter outro pagamento ativo (pending ou approved). O valor é sempre o total do pedido.',
      '',
      '**Falha no gateway:** o pagamento é salvo como failed (com o motivo e o histórico) e a API responde 502, 503 ou 504.',
      '',
      '**Simulação (fora de produção):** envie `simulateStatus` para o staging retornar approved, declined, failed ou pending.',
    ].join('\n'),
  })
  @ApiParam({
    name: 'orderId',
    description: 'Identificador (UUID) do pedido.',
    example: ORDER_ID_EXAMPLE,
  })
  @ApiHeader({
    name: IDEMPOTENCY_KEY_HEADER,
    required: true,
    description:
      'Chave única por tentativa de pagamento (8 a 255 caracteres). Recomenda-se um UUID gerado pelo cliente.',
    example: '5f0c6c2e-7a8b-4e2f-9d61-3b2f1a0c9e77',
  })
  @ApiBody({
    type: CreatePaymentDto,
    examples: {
      pix: {
        summary: 'Pix (fica pending)',
        value: { method: PaymentMethod.Pix },
      },
      cardApproved: {
        summary: 'Cartão simulando aprovação',
        value: {
          method: PaymentMethod.Card,
          simulateStatus: SimulatedPaymentStatus.Approved,
        },
      },
      cardDeclined: {
        summary: 'Cartão simulando recusa',
        value: {
          method: PaymentMethod.Card,
          simulateStatus: SimulatedPaymentStatus.Declined,
        },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'Pagamento criado e processado pelo gateway.',
    type: PaymentView,
  })
  @ApiOkResponse({
    description:
      'Requisição repetida com a mesma Idempotency-Key e o mesmo corpo: devolve o pagamento já existente.',
    type: PaymentView,
    headers: {
      [IDEMPOTENT_REPLAYED_HEADER]: {
        description: 'Indica que a resposta é de uma requisição já processada.',
        schema: { type: 'string', example: 'true' },
      },
    },
  })
  @ApiErrorResponses(
    {
      status: HttpStatus.BAD_REQUEST,
      description:
        'Corpo inválido, header Idempotency-Key ausente/inválido ou simulateStatus em produção.',
      message: `O header '${IDEMPOTENCY_KEY_HEADER}' é obrigatório.`,
      path: ROUTE_EXAMPLE,
    },
    {
      status: HttpStatus.NOT_FOUND,
      description: 'Pedido não encontrado.',
      message: `Pedido ${ORDER_ID_EXAMPLE} não encontrado.`,
      path: ROUTE_EXAMPLE,
    },
    {
      status: HttpStatus.CONFLICT,
      description:
        'Pedido já tem pagamento ativo, não está aguardando pagamento, ou a Idempotency-Key foi usada com outro corpo.',
      message: `O pedido ${ORDER_ID_EXAMPLE} já possui um pagamento ativo (pending ou approved). Uma nova tentativa só é permitida depois que o pagamento anterior falhar, for recusado ou expirar.`,
      path: ROUTE_EXAMPLE,
    },
    {
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      description: 'Algum produto do pedido ficou sem estoque ou inativo.',
      message: [
        "Estoque insuficiente para 'Teclado Mecânico': disponível 0, solicitado 1.",
      ],
      path: ROUTE_EXAMPLE,
    },
    {
      status: HttpStatus.BAD_GATEWAY,
      description:
        'O gateway recusou a requisição (ex.: credencial inválida, erro interno) ou respondeu algo inesperado. O pagamento fica failed.',
      message: `O gateway de pagamento recusou ou não conseguiu processar a operação. O pagamento ${PAYMENT_ID_EXAMPLE} foi registrado com status 'failed' e pode ser reenviado.`,
      path: ROUTE_EXAMPLE,
    },
    {
      status: HttpStatus.SERVICE_UNAVAILABLE,
      description:
        'Gateway indisponível ou limitando requisições, mesmo após novas tentativas. O pagamento fica failed.',
      message: `O gateway de pagamento está indisponível no momento. Tente novamente em instantes. O pagamento ${PAYMENT_ID_EXAMPLE} foi registrado com status 'failed' e pode ser reenviado.`,
      path: ROUTE_EXAMPLE,
    },
    {
      status: HttpStatus.GATEWAY_TIMEOUT,
      description:
        'O gateway não respondeu dentro do tempo limite. O pagamento fica failed.',
      message: `O gateway de pagamento não respondeu dentro do tempo limite. O pagamento ${PAYMENT_ID_EXAMPLE} foi registrado com status 'failed' e pode ser reenviado.`,
      path: ROUTE_EXAMPLE,
    },
  )
  async create(
    @Param('orderId', ParseUuidPipe) orderId: string,
    @IdempotencyKey() idempotencyKey: string,
    @Body() dto: CreatePaymentDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PaymentView> {
    const { payment, replayed } = await this.paymentsService.createForOrder(
      orderId,
      dto,
      idempotencyKey,
    );
    if (replayed) {
      response
        .status(HttpStatus.OK)
        .setHeader(IDEMPOTENT_REPLAYED_HEADER, 'true');
    }
    return PaymentView.fromEntity(payment);
  }
}
