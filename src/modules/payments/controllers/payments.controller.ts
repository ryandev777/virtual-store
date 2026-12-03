import { Controller, Get, HttpStatus, Param, Query } from '@nestjs/common';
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
} from '../../../common/swagger/api-error-response.decorator';
import { Page, toPage } from '../../../common/views/page.view';
import { SwaggerTag } from '../../../config/swagger.config';
import { ListPaymentsQueryDto } from '../dtos/list-payments-query.dto';
import { PaymentQueryService } from '../services/payment-query.service';
import { PaymentDetailView } from '../views/payment-detail.view';
import { PaymentPageView, PaymentView } from '../views/payment.view';

const PAYMENT_ID_EXAMPLE = 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f';

@ApiTags(SwaggerTag.Payments)
@ApiKeyAuth()
@ApiCommonErrorResponses()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentQueries: PaymentQueryService) {}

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
  @ApiParam({
    name: 'id',
    description: 'Identificador (UUID) do pagamento.',
    example: PAYMENT_ID_EXAMPLE,
  })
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
}
