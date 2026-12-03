import { HttpStatus } from '@nestjs/common';

const ERROR_TITLES: Partial<Record<HttpStatus, string>> = {
  [HttpStatus.BAD_REQUEST]: 'Requisição inválida',
  [HttpStatus.UNAUTHORIZED]: 'Não autenticado',
  [HttpStatus.FORBIDDEN]: 'Acesso negado',
  [HttpStatus.NOT_FOUND]: 'Não encontrado',
  [HttpStatus.METHOD_NOT_ALLOWED]: 'Método não permitido',
  [HttpStatus.CONFLICT]: 'Conflito',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'Corpo da requisição muito grande',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'Tipo de conteúdo não suportado',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'Regra de negócio violada',
  [HttpStatus.TOO_MANY_REQUESTS]: 'Muitas requisições',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'Erro interno do servidor',
  [HttpStatus.BAD_GATEWAY]: 'Falha no gateway de pagamento',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'Serviço indisponível',
  [HttpStatus.GATEWAY_TIMEOUT]: 'Tempo de resposta esgotado',
};

const DEFAULT_MESSAGES: Partial<Record<HttpStatus, string>> = {
  [HttpStatus.BAD_REQUEST]:
    'A requisição é inválida. Verifique o corpo, os parâmetros e os headers enviados.',
  [HttpStatus.UNAUTHORIZED]: 'Credenciais ausentes ou inválidas.',
  [HttpStatus.FORBIDDEN]: 'Você não tem permissão para acessar este recurso.',
  [HttpStatus.NOT_FOUND]: 'O recurso ou a rota solicitada não existe.',
  [HttpStatus.METHOD_NOT_ALLOWED]: 'Método HTTP não permitido para esta rota.',
  [HttpStatus.PAYLOAD_TOO_LARGE]:
    'O corpo da requisição excede o tamanho máximo permitido.',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]:
    'Envie o corpo da requisição como application/json.',
  [HttpStatus.TOO_MANY_REQUESTS]:
    'Limite de requisições excedido. Tente novamente em instantes.',
};

const FALLBACK_TITLE = 'Erro';
const FALLBACK_MESSAGE =
  'Ocorreu um erro inesperado. Tente novamente mais tarde.';

export function errorTitleFor(status: number): string {
  return ERROR_TITLES[status as HttpStatus] ?? FALLBACK_TITLE;
}

export function defaultErrorMessageFor(status: number): string {
  return DEFAULT_MESSAGES[status as HttpStatus] ?? FALLBACK_MESSAGE;
}
