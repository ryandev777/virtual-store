import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ApiKeyAuth } from '../../../common/auth/api-key-auth.decorator';
import { ParseUuidPipe } from '../../../common/pipes/parse-uuid.pipe';
import {
  ApiCommonErrorResponses,
  ApiErrorResponses,
  type ErrorResponseDoc,
} from '../../../common/swagger/api-error-response.decorator';
import { Page, toPage } from '../../../common/views/page.view';
import { SwaggerTag } from '../../../config/swagger.config';
import { ListPaymentsQueryDto } from '../dtos/list-payments-query.dto';
import { PaymentQueryService } from '../services/payment-query.service';
import { PaymentsService } from '../services/payments.service';
import { PaymentDetailView } from '../views/payment-detail.view';
import { PaymentSyncView } from '../views/payment-sync.view';
import { PaymentPageView, PaymentView } from '../views/payment.view';

const PAYMENT_ID_EXAMPLE = 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f';
const ACTION_PATH_EXAMPLE = `/api/v1/payments/${PAYMENT_ID_EXAMPLE}`;

const PAYMENT_ID_PARAM = {
  name: 'id',
  description: 'Identificador (UUID) do pagamento.',
  example: PAYMENT_ID_EXAMPLE,
};

const NOT_FOUND_DOC = {
  status: HttpStatus.NOT_FOUND,
  description: 'Pagamento não encontrado.',
  message: `Pagamento ${PAYMENT_ID_EXAMPLE} não encontrado.`,
};

const GATEWAY_ERRORS: Omit<ErrorResponseDoc, 'path'>[] = [
  {
    status: HttpStatus.BAD_GATEWAY,
    description: 'O gateway recusou a operação ou respondeu algo inesperado.',
    message:
      'O gateway de pagamento recusou ou não conseguiu processar a operação.',
  },
  {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    description: 'Gateway indisponível.',
    message:
      'O gateway de pagamento está indisponível no momento. Tente novamente em instantes.',
  },
  {
    status: HttpStatus.GATEWAY_TIMEOUT,
    description: 'O gateway não respondeu a tempo.',
    message: 'O gateway de pagamento não respondeu dentro do tempo limite.',
  },
];

function invalidIdDoc(action: string): ErrorResponseDoc {
  return {
    status: HttpStatus.BAD_REQUEST,
    description: 'O identificador não é um UUID válido.',
    message: 'O identificador informado deve ser um UUID válido.',
    path: `/api/v1/payments/abc/${action}`,
  };
}

function gatewayErrorDocs(
  action: string,
  consequence: string,
): ErrorResponseDoc[] {
  return GATEWAY_ERRORS.map((doc) => ({
    ...doc,
    description: `${doc.description} ${consequence}`,
    path: `${ACTION_PATH_EXAMPLE}/${action}`,
  }));
}

@ApiTags(SwaggerTag.Payments)
@ApiKeyAuth()
@ApiCommonErrorResponses()
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly paymentQueries: PaymentQueryService,
    private readonly paymentsService: PaymentsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Lista os pagamentos',
    description:
      'Retorna os pagamentos paginados, do mais recente para o mais antigo. Filtros combináveis: status, method, orderId e período de criação (createdFrom/createdTo, inclusivos).',
  })
  @ApiOkResponse({
    description: 'Página de pagamentos.',
    type: PaymentPageView,
  })
  @ApiErrorResponses({
    status: HttpStatus.BAD_REQUEST,
    description: 'Filtros inválidos ou período com início depois do fim.',
    message: [
      "O campo 'status' deve ser um destes valores: pending, approved, declined, failed, canceled, refunded, expired.",
      "O campo 'createdFrom' deve ser uma data no formato ISO 8601.",
    ],
    path: '/api/v1/payments',
  })
  async findAll(
    @Query() query: ListPaymentsQueryDto,
  ): Promise<Page<PaymentView>> {
    const [payments, total] = await this.paymentQueries.findAll(query);
    return toPage(
      payments.map((payment) => PaymentView.fromEntity(payment)),
      total,
      query,
    );
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Detalha um pagamento',
    description:
      'Retorna o pagamento com o histórico completo de mudanças de status (origem, status anterior, novo status e dados do evento).',
  })
  @ApiParam(PAYMENT_ID_PARAM)
  @ApiOkResponse({
    description: 'Pagamento encontrado.',
    type: PaymentDetailView,
  })
  @ApiErrorResponses(
    {
      status: HttpStatus.BAD_REQUEST,
      description: 'O identificador não é um UUID válido.',
      message: 'O identificador informado deve ser um UUID válido.',
      path: '/api/v1/payments/abc',
    },
    {
      status: HttpStatus.NOT_FOUND,
      description: 'Pagamento não encontrado.',
      message: `Pagamento ${PAYMENT_ID_EXAMPLE} não encontrado.`,
      path: `/api/v1/payments/${PAYMENT_ID_EXAMPLE}`,
    },
  )
  async findOne(
    @Param('id', ParseUuidPipe) id: string,
  ): Promise<PaymentDetailView> {
    return PaymentDetailView.fromEntityWithEvents(
      await this.paymentQueries.findById(id),
    );
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancela um pagamento pendente',
    description:
      'Só pagamentos **pending** podem ser cancelados. A transição é validada antes de chamar o gateway; após a confirmação, o pagamento vira canceled e o pedido também.',
  })
  @ApiParam(PAYMENT_ID_PARAM)
  @ApiOkResponse({ description: 'Pagamento cancelado.', type: PaymentView })
  @ApiErrorResponses(
    invalidIdDoc('cancel'),
    { ...NOT_FOUND_DOC, path: `${ACTION_PATH_EXAMPLE}/cancel` },
    {
      status: HttpStatus.CONFLICT,
      description:
        'Transição inválida (ex.: pagamento já aprovado) ou pagamento ainda não registrado no gateway.',
      message:
        "Não é possível alterar o pagamento de 'approved' para 'canceled'. Transições permitidas a partir de 'approved': refunded.",
      path: `${ACTION_PATH_EXAMPLE}/cancel`,
    },
    ...gatewayErrorDocs(
      'cancel',
      'O status local não muda; use o sync para conferir o resultado.',
    ),
  )
  async cancel(@Param('id', ParseUuidPipe) id: string): Promise<PaymentView> {
    return PaymentView.fromEntity(await this.paymentsService.cancel(id));
  }

  @Post(':id/refund')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reembolsa um pagamento aprovado',
    description:
      'Só pagamentos **approved** podem ser reembolsados. Após a confirmação do gateway, o pagamento vira refunded, o pedido vira refunded e o estoque dos itens é devolvido.',
  })
  @ApiParam(PAYMENT_ID_PARAM)
  @ApiOkResponse({ description: 'Pagamento reembolsado.', type: PaymentView })
  @ApiErrorResponses(
    invalidIdDoc('refund'),
    { ...NOT_FOUND_DOC, path: `${ACTION_PATH_EXAMPLE}/refund` },
    {
      status: HttpStatus.CONFLICT,
      description: 'Transição inválida (ex.: pagamento pendente ou cancelado).',
      message:
        "Não é possível alterar o pagamento de 'pending' para 'refunded'. Transições permitidas a partir de 'pending': approved, declined, failed, canceled, expired.",
      path: `${ACTION_PATH_EXAMPLE}/refund`,
    },
    ...gatewayErrorDocs(
      'refund',
      'O status local não muda; use o sync para conferir o resultado.',
    ),
  )
  async refund(@Param('id', ParseUuidPipe) id: string): Promise<PaymentView> {
    return PaymentView.fromEntity(await this.paymentsService.refund(id));
  }

  @Post(':id/sync')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sincroniza o status com o gateway',
    description:
      'Consulta o pagamento no gateway e aplica o status informado **somente se for uma transição válida**. Útil quando um webhook se perdeu ou após um timeout.',
  })
  @ApiParam(PAYMENT_ID_PARAM)
  @ApiOkResponse({
    description: 'Resultado da reconciliação.',
    type: PaymentSyncView,
  })
  @ApiErrorResponses(
    invalidIdDoc('sync'),
    { ...NOT_FOUND_DOC, path: `${ACTION_PATH_EXAMPLE}/sync` },
    {
      status: HttpStatus.CONFLICT,
      description: 'Pagamento ainda não registrado no gateway.',
      message: `O pagamento ${PAYMENT_ID_EXAMPLE} ainda não foi registrado no gateway. Aguarde a conclusão do processamento.`,
      path: `${ACTION_PATH_EXAMPLE}/sync`,
    },
    ...gatewayErrorDocs('sync', 'Nada foi alterado.'),
  )
  async sync(@Param('id', ParseUuidPipe) id: string): Promise<PaymentSyncView> {
    const result = await this.paymentsService.sync(id);
    return {
      outcome: result.outcome,
      gatewayStatus: result.gatewayStatus,
      payment: PaymentView.fromEntity(result.payment),
    };
  }

  @Post(':id/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reenvia um pagamento que falhou',
    description:
      'Só pagamentos **failed** podem ser reenviados. O pagamento volta para pending e é reenviado ao gateway (retry no gateway se ele já tinha sido registrado lá; nova criação caso contrário). O pedido precisa continuar aguardando pagamento e sem outro pagamento ativo.',
  })
  @ApiParam(PAYMENT_ID_PARAM)
  @ApiOkResponse({
    description: 'Pagamento reenviado e processado.',
    type: PaymentView,
  })
  @ApiErrorResponses(
    invalidIdDoc('retry'),
    { ...NOT_FOUND_DOC, path: `${ACTION_PATH_EXAMPLE}/retry` },
    {
      status: HttpStatus.CONFLICT,
      description:
        'Pagamento não está failed, o pedido não aguarda mais pagamento ou já existe outro pagamento ativo.',
      message:
        "Não é possível alterar o pagamento de 'approved' para 'pending'. Transições permitidas a partir de 'approved': refunded.",
      path: `${ACTION_PATH_EXAMPLE}/retry`,
    },
    {
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      description: 'Algum produto do pedido ficou sem estoque ou inativo.',
      message: [
        "Estoque insuficiente para 'Teclado Mecânico': disponível 0, solicitado 1.",
      ],
      path: `${ACTION_PATH_EXAMPLE}/retry`,
    },
    ...gatewayErrorDocs('retry', 'O pagamento volta a ficar failed.'),
  )
  async retry(@Param('id', ParseUuidPipe) id: string): Promise<PaymentView> {
    return PaymentView.fromEntity(await this.paymentsService.retry(id));
  }
}
