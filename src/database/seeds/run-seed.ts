import { Logger } from '@nestjs/common';
import { Product } from '../../modules/products/models/product.entity';
import dataSource from '../data-source';
import { PRODUCTS_SEED } from './products.seed';

const logger = new Logger('Seed');

async function seedProducts(): Promise<void> {
  await dataSource.initialize();
  try {
    const products = dataSource.getRepository(Product);
    if ((await products.count()) > 0) {
      logger.log('Products table already has data, seed skipped.');
      return;
    }
    await products.insert(PRODUCTS_SEED);
    logger.log(`${PRODUCTS_SEED.length} products inserted.`);
  } finally {
    await dataSource.destroy();
  }
}

seedProducts().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
