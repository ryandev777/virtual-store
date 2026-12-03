import { HttpStatus } from '@nestjs/common';
import { Product } from '../../products/models/product.entity';
import { ItemsUnavailableException } from '../exceptions/items-unavailable.exception';
import { resolveAvailableItems } from './item-availability';

function product(overrides: Partial<Product>): Product {
  return Object.assign(new Product(), {
    id: 'product-id',
    name: 'Produto',
    description: 'Descrição',
    priceCents: 1000,
    stock: 10,
    active: true,
    ...overrides,
  });
}

function captureError(action: () => unknown): ItemsUnavailableException {
  try {
    action();
  } catch (error) {
    if (error instanceof ItemsUnavailableException) {
      return error;
    }
    throw error;
  }
  throw new Error('Expected ItemsUnavailableException to be thrown');
}

describe('resolveAvailableItems', () => {
  const keyboard = product({ id: 'keyboard', name: 'Teclado', stock: 2 });
  const mouse = product({ id: 'mouse', name: 'Mouse', stock: 5 });

  it('returns each requested item with its product', () => {
    const items = resolveAvailableItems(
      [
        { productId: 'keyboard', quantity: 2 },
        { productId: 'mouse', quantity: 1 },
      ],
      [keyboard, mouse],
    );

    expect(items).toEqual([
      { productId: 'keyboard', quantity: 2, product: keyboard },
      { productId: 'mouse', quantity: 1, product: mouse },
    ]);
  });

  it('accepts a quantity equal to the available stock', () => {
    expect(() =>
      resolveAvailableItems(
        [{ productId: 'keyboard', quantity: 2 }],
        [keyboard],
      ),
    ).not.toThrow();
  });

  it('reports every unavailable item at once with 422', () => {
    const inactive = product({ id: 'watch', name: 'Relógio', active: false });

    const error = captureError(() =>
      resolveAvailableItems(
        [
          { productId: 'missing', quantity: 1 },
          { productId: 'watch', quantity: 1 },
          { productId: 'keyboard', quantity: 3 },
          { productId: 'mouse', quantity: 1 },
        ],
        [keyboard, mouse, inactive],
      ),
    );

    expect(error.getStatus()).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
    expect(error.details).toEqual([
      'Produto missing não encontrado.',
      "O produto 'Relógio' está inativo.",
      "Estoque insuficiente para 'Teclado': disponível 2, solicitado 3.",
    ]);
  });
});
