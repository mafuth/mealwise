export const PRICE_STORES = [
	{ id: 'sto-estore', name: 'STO eStore' },
	{ id: 'villa-mart', name: 'Villa Mart' },
	{ id: 'ihsaan-fihaara', name: 'Ihsaan Fihaara' },
	{ id: 'euro-store', name: 'Euro Store' },
	{ id: 'mu-express', name: 'MuExpress' },
	{ id: 'blackgold-foods', name: 'Black Gold Foods' }
] as const;

export type PriceStoreId = (typeof PRICE_STORES)[number]['id'];

export function isPriceStoreId(value: string): value is PriceStoreId {
	return PRICE_STORES.some((store) => store.id === value);
}
