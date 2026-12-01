import type { RequestHandler } from './$types';
import { getIngredientStores } from '../../../../lib/ingredients-stores';
import { jsonNoStore } from '../../../../lib/server/no-store';

export const GET: RequestHandler = async ({ url }) => {
	const ingredient = url.searchParams.get('ingredient')?.trim() ?? '';
	if (!ingredient) {
		return jsonNoStore({ error: 'Pass an ingredient query.' }, { status: 400 });
	}
	if (ingredient.length > 120) {
		return jsonNoStore({ error: 'Ingredient name must be 120 characters or fewer.' }, { status: 400 });
	}

	try {
		const products = await getIngredientStores(ingredient);
		return jsonNoStore(products);
	} catch (cause) {
		const message = cause instanceof Error ? cause.message : 'Unknown price lookup error';
		return jsonNoStore({ error: message }, { status: 502 });
	}
};
