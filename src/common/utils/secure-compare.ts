import { createHash, timingSafeEqual } from 'node:crypto';

export function secureCompare(received: string, expected: string): boolean {
  return timingSafeEqual(sha256(received), sha256(expected));
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}
