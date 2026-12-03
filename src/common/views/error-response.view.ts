import { ApiProperty } from '@nestjs/swagger';

export class ErrorResponseView {
  @ApiProperty({ description: 'Código de status HTTP.', example: 400 })
  statusCode!: number;

  @ApiProperty({
    description: 'Descrição curta do tipo de erro.',
    example: 'Requisição inválida',
  })
  error!: string;

  @ApiProperty({
    description:
      'Mensagem do erro. Em erros de validação, é uma lista com uma mensagem por campo.',
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: ["O campo 'quantity' deve ser maior ou igual a 1."],
  })
  message!: string | string[];

  @ApiProperty({
    description: 'Rota que originou o erro.',
    example: '/api/v1/orders',
  })
  path!: string;

  @ApiProperty({
    description: 'Data e hora do erro (ISO 8601).',
    example: '2026-12-04T15:30:00.000Z',
  })
  timestamp!: string;
}
