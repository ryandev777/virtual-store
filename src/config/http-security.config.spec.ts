import { parseCorsOrigins } from './http-security.config';

describe('parseCorsOrigins', () => {
  it('allows any origin with *', () => {
    expect(parseCorsOrigins('*')).toBe('*');
  });

  it('splits and trims a comma separated list', () => {
    expect(
      parseCorsOrigins(' http://localhost:5173 ,https://loja.example.com,'),
    ).toEqual(['http://localhost:5173', 'https://loja.example.com']);
  });

  it('treats * anywhere in the list as any origin', () => {
    expect(parseCorsOrigins('https://loja.example.com,*')).toBe('*');
  });
});
