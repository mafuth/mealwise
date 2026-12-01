import type { RequestHandler } from './$types';
import { getStoreIngredientPrices, isPriceStoreId } from '../../../../../lib/ingredients-stores';
import { jsonNoStore } from '../../../../../lib/server/no-store';

export const GET: RequestHandler = async ({ params, url }) => {
	const store = params.store;
	if (!isPriceStoreId(store)) {
		return jsonNoStore({ error: `Unknown store '${store}'.` }, { status: 404 });
	}

	const ingredient = url.searchParams.get('ingredient')?.trim() ?? '';
	if (!ingredient) {
		return jsonNoStore({ error: 'Pass an ingredient query.' }, { status: 400 });
	}
	if (ingredient.length > 120) {
		return jsonNoStore({ error: 'Ingredient name must be 120 characters or fewer.' }, { status: 400 });
	}

	try {
		const products = await getStoreIngredientPrices(store, ingredient);
		return jsonNoStore(products);
	} catch (cause) {
		const message = cause instanceof Error ? cause.message : 'Unknown price lookup error';
		return jsonNoStore({ error: message }, { status: 502 });
	}
};
