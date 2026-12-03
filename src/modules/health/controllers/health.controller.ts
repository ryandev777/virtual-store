import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../../common/auth/public.decorator';
import { ApiErrorResponses } from '../../../common/swagger/api-error-response.decorator';
import { SwaggerTag } from '../../../config/swagger.config';
import { HealthService } from '../services/health.service';
import { HealthView } from '../views/health.view';

@ApiTags(SwaggerTag.Health)
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @Public()
  @SkipThrottle()
  @ApiOperation({
    summary: 'Verifica se a API está saudável',
    description:
      'Público, sem API key e sem limite de requisições. Executa uma consulta simples no banco de dados. Usado pelo healthcheck do Docker e por monitoramentos.',
  })
  @ApiOkResponse({ description: 'API e banco operacionais.', type: HealthView })
  @ApiErrorResponses({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    description: 'O banco de dados não respondeu.',
    message: 'O banco de dados está indisponível no momento.',
    path: '/api/v1/health',
  })
  check(): Promise<HealthView> {
    return this.healthService.check();
  }
}
