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
import { Public } from '../../../common/auth/public.decorator';
import { ParseUuidPipe } from '../../../common/pipes/parse-uuid.pipe';
import {
  ApiCommonErrorResponses,
  ApiErrorResponses,
} from '../../../common/swagger/api-error-response.decorator';
import { Page, toPage } from '../../../common/views/page.view';
import { SwaggerTag } from '../../../config/swagger.config';
import { CreateProductDto } from '../dtos/create-product.dto';
import { ListProductsQueryDto } from '../dtos/list-products-query.dto';
import { ProductsService } from '../services/products.service';
import { ProductPageView, ProductView } from '../views/product.view';

const PRODUCT_ID_EXAMPLE = '3f6c2a8e-9b1d-4c5e-8f7a-1b2c3d4e5f60';

@ApiTags(SwaggerTag.Products)
@ApiCommonErrorResponses()
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Lista os produtos',
    description:
      'Rota pública. Retorna os produtos paginados, ordenados por nome, com filtro opcional por status (ativo/inativo).',
  })
  @ApiOkResponse({ description: 'Página de produtos.', type: ProductPageView })
  @ApiErrorResponses({
    status: HttpStatus.BAD_REQUEST,
    description: 'Parâmetros de consulta inválidos.',
    message: ["O campo 'limit' deve ser menor ou igual a 100."],
    path: '/api/v1/products',
  })
  async findAll(
    @Query() query: ListProductsQueryDto,
  ): Promise<Page<ProductView>> {
    const [products, total] = await this.productsService.findAll(query);
    return toPage(
      products.map((product) => ProductView.fromEntity(product)),
      total,
      query,
    );
  }

  @Public()
  @Get(':id')
  @ApiOperation({
    summary: 'Detalha um produto',
    description: 'Rota pública. Retorna um produto pelo seu identificador.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador (UUID) do produto.',
    example: PRODUCT_ID_EXAMPLE,
  })
  @ApiOkResponse({ description: 'Produto encontrado.', type: ProductView })
  @ApiErrorResponses(
    {
      status: HttpStatus.BAD_REQUEST,
      description: 'O identificador não é um UUID válido.',
      message: 'O identificador informado deve ser um UUID válido.',
      path: '/api/v1/products/abc',
    },
    {
      status: HttpStatus.NOT_FOUND,
      description: 'Produto não encontrado.',
      message: `Produto ${PRODUCT_ID_EXAMPLE} não encontrado.`,
      path: `/api/v1/products/${PRODUCT_ID_EXAMPLE}`,
    },
  )
  async findOne(@Param('id', ParseUuidPipe) id: string): Promise<ProductView> {
    return ProductView.fromEntity(await this.productsService.findById(id));
  }

  @Post()
  @ApiKeyAuth()
  @ApiOperation({
    summary: 'Cadastra um produto',
    description:
      'Rota protegida por API key. O preço é informado em centavos (inteiro).',
  })
  @ApiCreatedResponse({ description: 'Produto criado.', type: ProductView })
  @ApiErrorResponses({
    status: HttpStatus.BAD_REQUEST,
    description: 'Dados do produto inválidos.',
    message: [
      "O campo 'name' deve ter entre 2 e 120 caracteres.",
      "O campo 'priceCents' deve ser um número inteiro.",
    ],
    path: '/api/v1/products',
  })
  async create(@Body() dto: CreateProductDto): Promise<ProductView> {
    return ProductView.fromEntity(await this.productsService.create(dto));
  }
}
