import { ApiProperty } from '@nestjs/swagger';

export class HealthView {
  @ApiProperty({
    description: 'Situação geral da API.',
    example: 'ok',
  })
  status!: 'ok';

  @ApiProperty({
    description: 'Situação da conexão com o banco de dados.',
    example: 'up',
  })
  database!: 'up';

  @ApiProperty({
    description: 'Tempo, em segundos, desde que o processo iniciou.',
    example: 3600,
  })
  uptimeSeconds!: number;

  @ApiProperty({
    description: 'Data e hora da verificação.',
    example: '2026-12-04T15:30:00.000Z',
  })
  timestamp!: string;
}
