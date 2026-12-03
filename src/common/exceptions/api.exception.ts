import { HttpException, HttpStatus } from '@nestjs/common';

export class ApiException extends HttpException {
  constructor(
    readonly details: string | string[],
    status: HttpStatus,
  ) {
    super(Array.isArray(details) ? details.join(' ') : details, status);
  }
}
