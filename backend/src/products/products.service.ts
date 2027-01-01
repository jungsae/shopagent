import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { fail, ok, ShopError } from '../common/shop-error';
import { Product } from './entities/product.entity';

@Injectable()
export class ProductsService {
  constructor(@InjectRepository(Product) private readonly products: Repository<Product>) {}

  private asPublic(product: Product): Record<string, unknown> {
    return {
      product_id: product.productId,
      name: product.name,
      price: product.price,
      category: product.category,
      options: product.options,
      hygiene: product.hygiene,
      reviews: product.reviews,
    };
  }

  async searchProducts(query: string, category = ''): Promise<Record<string, unknown>[]> {
    const all = await this.products.find({ order: { productId: 'ASC' } });
    const needle = query.toLocaleLowerCase();
    return all
      .map((product) => this.asPublic(product))
      .filter((product) => {
        const hay = JSON.stringify(product).toLocaleLowerCase();
        const categoryOk = !category || product.category === category;
        return hay.includes(needle) && categoryOk;
      });
  }

  async getProduct(productId: string): Promise<Record<string, unknown> | ShopError> {
    const product = await this.products.findOne({ where: { productId } });
    if (!product) {
      return fail('NOT_FOUND', '상품을 찾을 수 없습니다.', { product_id: productId });
    }
    return ok(this.asPublic(product));
  }

  async checkStock(productId: string, option: string): Promise<Record<string, unknown> | ShopError> {
    const product = await this.products.findOne({ where: { productId } });
    if (!product) {
      return fail('NOT_FOUND', '상품을 찾을 수 없습니다.', { product_id: productId });
    }
    return ok({
      product_id: productId,
      option,
      stock: product.options[option] ?? 0,
    });
  }

  async getReviews(productId: string): Promise<unknown[] | ShopError> {
    const product = await this.products.findOne({ where: { productId } });
    if (!product) {
      return fail('NOT_FOUND', '상품을 찾을 수 없습니다.', { product_id: productId });
    }
    return product.reviews.map((review) => ({ ...review }));
  }
}
