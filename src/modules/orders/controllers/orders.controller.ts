import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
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
import { CreateOrderDto } from '../dtos/create-order.dto';
import { ListOrdersQueryDto } from '../dtos/list-orders-query.dto';
import { OrdersService } from '../services/orders.service';
import { OrderPageView, OrderView } from '../views/order.view';

const ORDER_ID_EXAMPLE = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';

@ApiTags(SwaggerTag.Orders)
@ApiKeyAuth()
@ApiCommonErrorResponses()
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @ApiOperation({
    summary: 'Cria um pedido',
    description:
      'Cria um pedido com status pending_payment. O total é calculado pelo servidor a partir dos preços do catálogo; o estoque é validado aqui e baixado somente quando o pagamento for aprovado.',
  })
  @ApiCreatedResponse({ description: 'Pedido criado.', type: OrderView })
  @ApiErrorResponses(
    {
      status: HttpStatus.BAD_REQUEST,
      description: 'Dados do pedido inválidos.',
      message: [
        "O campo 'customerEmail' deve ser um e-mail válido.",
        "O campo 'items.0.quantity' deve ser maior ou igual a 1.",
      ],
      path: '/api/v1/orders',
    },
    {
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      description:
        'Produto inexistente, inativo, sem estoque suficiente ou total acima do limite.',
      message: [
        "O produto 'Relógio Clássico (descontinuado)' está inativo.",
        "Estoque insuficiente para 'Moletom Edição Limitada': disponível 0, solicitado 1.",
      ],
      path: '/api/v1/orders',
    },
  )
  async create(@Body() dto: CreateOrderDto): Promise<OrderView> {
    return OrderView.fromEntity(await this.ordersService.create(dto));
  }

  @Get()
  @ApiOperation({
    summary: 'Lista os pedidos',
    description:
      'Retorna os pedidos paginados, do mais recente para o mais antigo, com filtro opcional por status.',
  })
  @ApiOkResponse({ description: 'Página de pedidos.', type: OrderPageView })
  @ApiErrorResponses({
    status: HttpStatus.BAD_REQUEST,
    description: 'Parâmetros de consulta inválidos.',
    message: [
      "O campo 'status' deve ser um destes valores: pending_payment, paid, canceled, refunded.",
    ],
    path: '/api/v1/orders',
  })
  async findAll(@Query() query: ListOrdersQueryDto): Promise<Page<OrderView>> {
    const [orders, total] = await this.ordersService.findAll(query);
    return toPage(
      orders.map((order) => OrderView.fromEntity(order)),
      total,
      query,
    );
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Detalha um pedido',
    description: 'Retorna o pedido com seus itens.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador (UUID) do pedido.',
    example: ORDER_ID_EXAMPLE,
  })
  @ApiOkResponse({ description: 'Pedido encontrado.', type: OrderView })
  @ApiErrorResponses(
    {
      status: HttpStatus.BAD_REQUEST,
      description: 'O identificador não é um UUID válido.',
      message: 'O identificador informado deve ser um UUID válido.',
      path: '/api/v1/orders/abc',
    },
    {
      status: HttpStatus.NOT_FOUND,
      description: 'Pedido não encontrado.',
      message: `Pedido ${ORDER_ID_EXAMPLE} não encontrado.`,
      path: `/api/v1/orders/${ORDER_ID_EXAMPLE}`,
    },
  )
  async findOne(@Param('id', ParseUuidPipe) id: string): Promise<OrderView> {
    return OrderView.fromEntity(await this.ordersService.findById(id));
  }
}
