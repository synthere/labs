import { loadProductMarketInitial } from './load-product-market-initial';
import ProductMarketPageClient from './product-market-page-client';

export default async function ProductMarketPage() {
  const initialData = await loadProductMarketInitial();
  return <ProductMarketPageClient initialData={initialData} />;
}
