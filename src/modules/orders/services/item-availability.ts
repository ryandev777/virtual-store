import { Product } from '../../products/models/product.entity';
import { ItemsUnavailableException } from '../exceptions/items-unavailable.exception';

export interface RequestedItem {
  productId: string;
  quantity: number;
}

export interface AvailableItem extends RequestedItem {
  product: Product;
}

type Availability =
  { available: true; product: Product } | { available: false; reason: string };

export function resolveAvailableItems(
  items: RequestedItem[],
  products: Product[],
): AvailableItem[] {
  const productsById = new Map(
    products.map((product) => [product.id, product]),
  );
  const availableItems: AvailableItem[] = [];
  const violations: string[] = [];

  for (const item of items) {
    const availability = checkAvailability(
      item,
      productsById.get(item.productId),
    );
    if (availability.available) {
      availableItems.push({ ...item, product: availability.product });
    } else {
      violations.push(availability.reason);
    }
  }

  if (violations.length > 0) {
    throw new ItemsUnavailableException(violations);
  }
  return availableItems;
}

function checkAvailability(
  item: RequestedItem,
  product: Product | undefined,
): Availability {
  if (!product) {
    return {
      available: false,
      reason: `Produto ${item.productId} não encontrado.`,
    };
  }
  if (!product.active) {
    return {
      available: false,
      reason: `O produto '${product.name}' está inativo.`,
    };
  }
  if (product.stock < item.quantity) {
    return {
      available: false,
      reason: `Estoque insuficiente para '${product.name}': disponível ${product.stock}, solicitado ${item.quantity}.`,
    };
  }
  return { available: true, product };
}
