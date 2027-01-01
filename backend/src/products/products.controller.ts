import { Controller, Get, Param, Query } from '@nestjs/common';
import { respond } from '../common/respond';
import { SearchProductsDto } from './dto/search-products.dto';
import { ProductsService } from './products.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  search(@Query() query: SearchProductsDto) {
    return this.productsService.searchProducts(query.query ?? '', query.category ?? '');
  }

  @Get(':productId')
  getOne(@Param('productId') productId: string) {
    return this.productsService.getProduct(productId).then(respond);
  }

  @Get(':productId/stock')
  stock(@Param('productId') productId: string, @Query('option') option = '') {
    return this.productsService.checkStock(productId, option).then(respond);
  }

  @Get(':productId/reviews')
  reviews(@Param('productId') productId: string) {
    return this.productsService.getReviews(productId).then(respond);
  }
}
