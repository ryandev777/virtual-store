import { HttpStatus, ValidationError, ValidationPipe } from '@nestjs/common';
import { ApiException } from '../exceptions/api.exception';
import { ValidationMessage } from './validation-messages';

const WHITELIST_CONSTRAINT = 'whitelistValidation';

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    stopAtFirstError: true,
    exceptionFactory: (errors) =>
      new ApiException(collectMessages(errors), HttpStatus.BAD_REQUEST),
  });
}

function collectMessages(
  errors: ValidationError[],
  parentPath?: string,
): string[] {
  return errors.flatMap((error) => {
    const path = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;
    const ownMessages = Object.entries(error.constraints ?? {}).map(
      ([constraint, message]) =>
        `O campo '${path}' ${constraint === WHITELIST_CONSTRAINT ? ValidationMessage.NOT_ALLOWED : message}`,
    );
    return [...ownMessages, ...collectMessages(error.children ?? [], path)];
  });
}
