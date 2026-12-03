import { QueryFailedError } from 'typeorm';

const UNIQUE_VIOLATION_CODE = '23505';

export function isUniqueViolation(
  error: unknown,
  constraintName: string,
): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const driverError: unknown = error.driverError;
  return (
    typeof driverError === 'object' &&
    driverError !== null &&
    'code' in driverError &&
    driverError.code === UNIQUE_VIOLATION_CODE &&
    'constraint' in driverError &&
    driverError.constraint === constraintName
  );
}
