import { ShopError } from './shop-error';

export function respond<T>(result: T | ShopError): T {
  if (result instanceof ShopError) {
    throw result;
  }
  return result;
}
