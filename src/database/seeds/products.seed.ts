import { Product } from '../../modules/products/models/product.entity';

type ProductSeed = Pick<
  Product,
  'name' | 'description' | 'priceCents' | 'stock' | 'active'
>;

export const PRODUCTS_SEED: ProductSeed[] = [
  {
    name: 'Camiseta Básica de Algodão',
    description: 'Camiseta 100% algodão, cor preta, tamanho M.',
    priceCents: 4990,
    stock: 50,
    active: true,
  },
  {
    name: 'Caneca Térmica 350 ml',
    description: 'Caneca de inox com tampa, mantém a temperatura por 6 horas.',
    priceCents: 7990,
    stock: 30,
    active: true,
  },
  {
    name: 'Fone de Ouvido Bluetooth',
    description: 'Fone sem fio com cancelamento de ruído e 20 h de bateria.',
    priceCents: 19990,
    stock: 15,
    active: true,
  },
  {
    name: 'Mochila para Notebook 15"',
    description: 'Mochila impermeável com compartimento acolchoado.',
    priceCents: 15990,
    stock: 20,
    active: true,
  },
  {
    name: 'Mouse sem Fio',
    description: 'Mouse óptico de 1600 DPI com receptor USB.',
    priceCents: 8990,
    stock: 25,
    active: true,
  },
  {
    name: 'Teclado Mecânico',
    description: 'Teclado mecânico ABNT2 com switches marrons.',
    priceCents: 34990,
    stock: 10,
    active: true,
  },
  {
    name: 'E-book: Introdução ao TypeScript',
    description: 'Produto digital em PDF com 180 páginas.',
    priceCents: 2990,
    stock: 1000,
    active: true,
  },
  {
    name: 'Moletom Edição Limitada',
    description: 'Produto esgotado, útil para testar a regra de estoque.',
    priceCents: 22990,
    stock: 0,
    active: true,
  },
  {
    name: 'Relógio Clássico (descontinuado)',
    description:
      'Produto inativo, útil para testar a regra de produto inativo.',
    priceCents: 29990,
    stock: 5,
    active: false,
  },
];
