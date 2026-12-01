export type PriceAvailability = 'in_stock' | 'out_of_stock' | 'unknown';
export type ProductLinkType = 'product' | 'search' | 'storefront';

export interface IngredientStoreProduct {
	source: string;
	storeProductId: string | null;
	name: string;
	productUrl: string;
	productLinkType: ProductLinkType;
	imageUrl: string | null;
	price: number | null;
	currency: 'MVR';
	availability: PriceAvailability;
	sellingUnit: string | null;
	checkedAt: string;
}
