import { AxiosError, AxiosHeaders, AxiosResponse } from 'axios';

export function axiosResponse<T>(status: number, data: T): AxiosResponse<T> {
  const config = { headers: new AxiosHeaders() };
  return { status, statusText: '', data, headers: {}, config };
}

export function httpError(status: number, data: unknown = {}): AxiosError {
  const response = axiosResponse(status, data);
  return new AxiosError(
    `Request failed with status code ${status}`,
    AxiosError.ERR_BAD_RESPONSE,
    response.config,
    {},
    response,
  );
}

export function networkError(code: string): AxiosError {
  return new AxiosError('Network failure', code, {
    headers: new AxiosHeaders(),
  });
}
