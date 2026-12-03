import nock from 'nock';
import {
  TEST_GATEWAY_BASE_PATH,
  TEST_GATEWAY_ORIGIN,
  TEST_GATEWAY_TOKEN,
} from './test-env';

export interface GatewayReply {
  status: number;
  body?: Record<string, unknown>;
  delayMs?: number;
}

export interface GatewayCall {
  path: string;
  body: Record<string, unknown>;
}

export interface GatewayMock {
  calls: GatewayCall[];
}

const MAX_REPEATED_REPLIES = 10;

export function resetGatewayMocks(): void {
  nock.cleanAll();
}

export function mockGateway(
  method: 'GET' | 'POST',
  path: string,
  ...replies: GatewayReply[]
): GatewayMock {
  const mock: GatewayMock = { calls: [] };
  const scope = nock(TEST_GATEWAY_ORIGIN, {
    reqheaders: { authorization: `Bearer ${TEST_GATEWAY_TOKEN}` },
  });

  replies.forEach((reply, index) => {
    const isLast = index === replies.length - 1;
    scope
      .intercept(`${TEST_GATEWAY_BASE_PATH}${path}`, method)
      .times(isLast ? MAX_REPEATED_REPLIES : 1)
      .delay(reply.delayMs ?? 0)
      .reply((uri, requestBody) => {
        mock.calls.push({ path: uri, body: toRecord(requestBody) });
        return [reply.status, reply.body ?? {}];
      });
  });
  return mock;
}

export function gatewayPayment(
  id: string,
  status: string,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return { id, type: 'payments', status, simulated: true, ...extra };
}

function toRecord(body: nock.Body): Record<string, unknown> {
  if (typeof body === 'object' && body !== null && !Array.isArray(body)) {
    return body as Record<string, unknown>;
  }
  return {};
}
