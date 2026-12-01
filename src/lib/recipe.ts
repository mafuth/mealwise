export type RecipeCategory = 'meal' | 'drink';

export interface Recipe {
	id: number;
	title: string;
	category: RecipeCategory;
	subcategory: string | null;
	country: string | null;
	instructions: string;
	steps?: string[];
	tags: string | null;
	thumbnail: string | null;
	tutorial_video: string | null;
	haram: boolean;
	glass_type: string | null;
}

export interface Ingredient {
	id: number;
	recipe_id: number;
	position: number;
	name: string;
	measure: string | null;
}

export interface RecipeDataset {
	recipes: Recipe[];
	ingredients: Ingredient[];
}

export interface RecipeCatalog extends RecipeDataset {}

export interface RecipeFilters {
	search?: string;
	category?: RecipeCategory;
	subcategory?: string;
	country?: string;
	tag?: string;
	ingredient?: string;
	haram?: boolean;
}

export interface RecipeIngredientSuggestion extends Recipe {
	matchedIngredients: Ingredient[];
	missingIngredients: Ingredient[];
	matchCount: number;
	totalIngredientCount: number;
	matchRatio: number;
}

export interface IngredientSuggestionOptions extends Omit<RecipeFilters, 'search' | 'ingredient'> {
	minMatches?: number;
	limit?: number;
}

/** Recipes must be explicitly marked as not haram before they can be shown. */
export function isRecipeAllowed(recipe: Pick<Recipe, 'haram'>): boolean {
	return recipe.haram === false;
}

export function parseRecipeSearchTerms(search?: string): string[] {
	return (search ?? '')
		.toLocaleLowerCase()
		.split(/[,;\n+&|]|\s+\band\b\s+/u)
		.flatMap((group) => group.trim().split(/\s+/u))
		.filter(Boolean);
}

export function getRecipeHref(recipe: Pick<Recipe, 'id' | 'title' | 'category'>): string {
	return `/recipe/${recipe.category}/${getRecipeSlug(recipe)}`;
}

export function getMakeHref(recipe: Pick<Recipe, 'id' | 'title' | 'category'>): string {
	return `/make/${recipe.category}/${getRecipeSlug(recipe)}`;
}

/** Convert the catalog's varied instruction formatting into shared, ordered method steps. */
export function normalizeRecipeSteps(instructions: string | null | undefined): string[] {
	const normalized = (instructions ?? '')
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/p\s*>/gi, '\n\n')
		.replace(/<li\b[^>]*>/gi, '\n')
		.replace(/<\/li\s*>/gi, '\n')
		.replace(/<\/?(?:ul|ol|div)\b[^>]*>/gi, '\n')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&nbsp;/gi, ' ')
		.replace(/&amp;/gi, '&')
		.replace(/&quot;/gi, '"')
		.replace(/&#39;|&apos;/gi, "'")
		.replace(/\r\n?/g, '\n')
		.replace(/[▢☐□◻⬜]\s*/gu, '\n\n')
		.trim();
	if (!normalized) return [];

	const lines = normalized.split('\n');
	const stepHeading = /^\s*step\s*\d+\b\s*[:.)–-]?\s*(.*)$/i;
	const numberedStep = /^\s*\d{1,2}[.)](?:\s+(.*))?\s*$/;
	if (lines.some((line) => stepHeading.test(line) || numberedStep.test(line))) {
		const steps: string[] = [];
		let current: string[] = [];
		let foundHeading = false;

		for (const line of lines) {
			const heading = line.match(stepHeading) ?? line.match(numberedStep);
			if (heading) {
				if (foundHeading && current.length) steps.push(current.join(' ').trim());
				const body = (heading[1] ?? '').trim();
				current = foundHeading ? (body ? [body] : []) : [...current, ...(body ? [body] : [])];
				foundHeading = true;
			} else if (line.trim()) {
				current.push(line.trim());
			}
		}

		if (current.length) steps.push(current.join(' ').trim());
		if (steps.length) return steps;
	}

	const nonEmptyLines = lines.map((line) => line.trim()).filter(Boolean);
	const bulletItems = nonEmptyLines.map((line) => line.match(/^[-*•]\s+(.+)$/u)?.[1]);
	if (bulletItems.length && bulletItems.every(Boolean)) return bulletItems as string[];

	const paragraphs = normalized
		.split(/\n\s*\n+/u)
		.map((paragraph) => paragraph.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim())
		.filter(Boolean);

	if (paragraphs.length > 1) {
		const steps: string[] = [];
		for (let index = 0; index < paragraphs.length; index += 1) {
			const paragraph = paragraphs[index];
			if (/^[^.!?]{1,80}:$/u.test(paragraph) && paragraphs[index + 1]) {
				steps.push(`${paragraph} ${paragraphs[index + 1]}`);
				index += 1;
			} else {
				steps.push(paragraph);
			}
		}
		return steps;
	}

	const paragraph = paragraphs[0] ?? normalized.replace(/\s+/g, ' ');
	return paragraph
		.split(/(?<=[.!?])\s+(?=[\p{Lu}"“])/u)
		.map((sentence) => sentence.trim())
		.filter(Boolean);
}

function getRecipeSlug(recipe: Pick<Recipe, 'id' | 'title'>): string {
	const slug = recipe.title
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLocaleLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

	return `${slug || 'recipe'}-${recipe.id}`;
}

type SupplementalIngredient = { name: string; measure: string | null };

function getOptionalInstructionIngredients(instructions: string): SupplementalIngredient[] {
	const lines = instructions
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<li\b[^>]*>/gi, '\n')
		.replace(/<\/li\s*>/gi, '\n')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&nbsp;/gi, ' ')
		.replace(/&amp;/gi, '&')
		.replace(/&quot;/gi, '"')
		.replace(/&#39;|&apos;/gi, "'")
		.replace(/\r\n?/g, '\n')
		.split('\n');
	const additions: SupplementalIngredient[] = [];
	let collecting = false;

	for (const rawLine of lines) {
		const line = rawLine.trim().replace(/^#{1,6}\s*/, '').replace(/\*\*|__/g, '').trim();
		if (!line) continue;

		const optionalHeading = line.match(/^(?:for\s+)?[\p{L}\s-]{1,48}?\s*\(optional\)\s*(?::|[-–—])?\s*(.*)$/iu);
		const namedOptionalHeading = line.match(
			/^optional\s+(?:toppings?|garnishes?|extras?|additions?|add-ins?|to serve|for serving)\s*(?::|[-–—])?\s*(.*)$/i
		);
		if (optionalHeading || namedOptionalHeading) {
			collecting = true;
			const inlineItem = (optionalHeading?.[1] ?? namedOptionalHeading?.[1] ?? '')
				.replace(/^[-–—:\s]+/, '')
				.trim();
			const parsed = parseOptionalIngredientLine(inlineItem, false);
			if (parsed) additions.push(parsed);
			continue;
		}

		if (!collecting) continue;
		if (/^(?:variations?|notes?|method|instructions?|step\s*\d+|\d+[.)])\b/i.test(line)) {
			collecting = false;
			continue;
		}

		const parsed = parseOptionalIngredientLine(line, true);
		if (parsed) additions.push(parsed);
		else collecting = false;
	}

	return additions;
}

function parseOptionalIngredientLine(line: string, allowSimpleBullet: boolean): SupplementalIngredient | null {
	if (!line) return null;
	const bullet = line.match(/^[-*•]\s+(.+)$/u);
	const content = (bullet?.[1] ?? line).replace(/\*\*|__/g, '').trim();
	const amount = content.match(
		/^((?:\d+(?:\s+(?:\d+\/\d+|[¼½⅓⅔¾⅛⅜⅝⅞]))?|\d+\/\d+|[¼½⅓⅔¾⅛⅜⅝⅞])(?:\s*[-–]\s*(?:\d+(?:\s+\d+\/\d+)?|\d+\/\d+))?(?:\s+(?:tsp|teaspoons?|tbsp|tablespoons?|cups?|g|kg|mg|ml|l|oz|ounces?|lb|lbs|pounds?|cloves?|sprigs?|bunch(?:es)?|pinches?|slices?|pieces?|small|medium|large))?)\s+(?:of\s+)?(.+)$/i
	);
	let measure = amount?.[1]?.trim() ?? null;
	let name = amount?.[2]?.trim() ?? (bullet ? content : '');
	if (!name && !measure) return null;
	if (!name && measure) return null;

	if (!measure && /(?:^|[,;])\s*(?:to taste|as needed|for garnish)$/i.test(name)) {
		measure = name.match(/(?:to taste|as needed|for garnish)$/i)?.[0] ?? null;
		name = name.replace(/(?:[,;])?\s*(?:to taste|as needed|for garnish)$/i, '').trim();
	}

	name = name
		.replace(/[,;]?\s*(?:(?:roughly|finely|coarsely|thinly|thickly|lightly)\s+)?(?:chopped|minced|sliced|diced|grated|crushed|torn|shredded|peeled|zested|juiced)$/i, '')
		.replace(/^(?:(?:roughly|finely|coarsely|thinly|thickly|lightly|freshly)\s+)*(?:chopped|minced|sliced|diced|grated|crushed|torn|shredded|peeled|zested|juiced)\s+/i, '')
		.replace(/\s+(?:leaves?|sprigs?|to garnish|for garnish|to serve)$/i, '')
		.replace(/^[,;:\s]+|[,;:.\s]+$/g, '')
		.trim();
	if (!name || (!amount && !bullet && !allowSimpleBullet)) return null;

	return { name: name[0].toLocaleUpperCase() + name.slice(1), measure };
}

export function getRecipeById(catalog: RecipeCatalog, id: number): Recipe | null {
	return catalog.recipes.find((recipe) => recipe.id === id && isRecipeAllowed(recipe)) ?? null;
}

export function getIngredientsForRecipe(catalog: RecipeCatalog, recipeId: number): Ingredient[] {
	const storedIngredients = catalog.ingredients
		.filter((ingredient) => ingredient.recipe_id === recipeId)
		.sort((a, b) => a.position - b.position);
	const recipe = catalog.recipes.find((item) => item.id === recipeId);
	return recipe ? appendOptionalIngredients(recipe, storedIngredients) : storedIngredients;
}

function appendOptionalIngredients(recipe: Recipe, ingredients: Ingredient[]): Ingredient[] {
	const result = ingredients.map((ingredient) => ({ ...ingredient }));
	let position = result.reduce((max, ingredient) => Math.max(max, ingredient.position), 0);
	let addedIndex = 0;

	for (const extra of getOptionalInstructionIngredients(recipe.instructions)) {
		const existing = result.find(
			(ingredient) => normalizeIngredientName(ingredient.name) === normalizeIngredientName(extra.name)
		);
		if (existing) {
			if (extra.measure && extra.measure !== existing.measure) {
				const measures = (existing.measure ?? '').split(' + ').filter(Boolean);
				if (!measures.includes(extra.measure)) {
					existing.measure = [...measures, extra.measure].join(' + ');
				}
			}
			continue;
		}

		addedIndex += 1;
		position += 1;
		result.push({
			id: -(recipe.id * 1000 + addedIndex),
			recipe_id: recipe.id,
			position,
			name: extra.name,
			measure: extra.measure
		});
	}

	return result.sort((a, b) => a.position - b.position);
}

function getIngredientsByRecipe(catalog: RecipeCatalog): Map<number, Ingredient[]> {
	const ingredientsByRecipe = new Map<number, Ingredient[]>();
	for (const ingredient of catalog.ingredients) {
		const list = ingredientsByRecipe.get(ingredient.recipe_id) ?? [];
		list.push(ingredient);
		ingredientsByRecipe.set(ingredient.recipe_id, list);
	}
	for (const recipe of catalog.recipes) {
		const ingredients = (ingredientsByRecipe.get(recipe.id) ?? []).sort((a, b) => a.position - b.position);
		ingredientsByRecipe.set(recipe.id, appendOptionalIngredients(recipe, ingredients));
	}
	return ingredientsByRecipe;
}

export function getRecipeWithIngredients(
	catalog: RecipeCatalog,
	id: number
): (Recipe & { ingredients: Ingredient[] }) | null {
	const recipe = getRecipeById(catalog, id);
	return recipe ? { ...recipe, ingredients: getIngredientsForRecipe(catalog, id) } : null;
}

export function queryRecipes(catalog: RecipeCatalog, filters: RecipeFilters = {}): Recipe[] {
	const searchTerms = parseRecipeSearchTerms(filters.search);
	const subcategory = filters.subcategory?.trim().toLocaleLowerCase();
	const country = filters.country?.trim().toLocaleLowerCase();
	const tag = filters.tag?.trim().toLocaleLowerCase();
	const ingredient = filters.ingredient?.trim().toLocaleLowerCase();
	const ingredientsByRecipe = getIngredientsByRecipe(catalog);

	return catalog.recipes.filter((recipe) => {
		if (!isRecipeAllowed(recipe)) return false;
		if (filters.category && recipe.category !== filters.category) return false;
		if (filters.haram !== undefined && recipe.haram !== filters.haram) return false;
		if (subcategory && recipe.subcategory?.toLocaleLowerCase() !== subcategory) return false;
		if (country && recipe.country?.toLocaleLowerCase() !== country) return false;
		if (tag && !recipe.tags?.split(',').some((value) => value.trim().toLocaleLowerCase() === tag)) return false;

		const recipeIngredients = ingredientsByRecipe.get(recipe.id) ?? [];
		if (ingredient && !recipeIngredients.some((item) => item.name.toLocaleLowerCase().includes(ingredient))) {
			return false;
		}

		if (searchTerms.length) {
			const recipeText = [
				recipe.title,
				recipe.subcategory,
				recipe.country,
				recipe.tags,
				...recipeIngredients.map((item) => item.name)
			]
				.filter(Boolean)
				.join(' ')
				.toLocaleLowerCase();
			if (!searchTerms.every((term) => recipeText.includes(term))) return false;
		}

		return true;
	});
}

/**
 * Rank recipes by how many distinct ingredients they share with the supplied list.
 * Exact/case-insensitive names and whole ingredient phrases match, so `garlic`
 * matches `garlic clove` without matching unrelated words such as `chamomile`.
 */
export function suggestRecipesByIngredients(
	catalog: RecipeCatalog,
	availableIngredients: readonly string[],
	options: IngredientSuggestionOptions = {}
): RecipeIngredientSuggestion[] {
	const available = availableIngredients.map(normalizeIngredientName).filter(Boolean);
	if (!available.length) return [];

	const minMatches = Math.max(1, options.minMatches ?? 1);
	const ingredientsByRecipe = getIngredientsByRecipe(catalog);

	const suggestions = queryRecipes(catalog, options).flatMap((recipe) => {
		const recipeIngredients = ingredientsByRecipe.get(recipe.id) ?? [];
		const distinctIngredients = new Map<string, Ingredient>();
		for (const ingredient of recipeIngredients) {
			const normalizedName = normalizeIngredientName(ingredient.name);
			if (normalizedName && !distinctIngredients.has(normalizedName)) {
				distinctIngredients.set(normalizedName, ingredient);
			}
		}

		const matchedIngredients: Ingredient[] = [];
		const missingIngredients: Ingredient[] = [];
		for (const [normalizedName, ingredient] of distinctIngredients) {
			if (available.some((availableName) => ingredientNamesMatch(availableName, normalizedName))) {
				matchedIngredients.push(ingredient);
			} else {
				missingIngredients.push(ingredient);
			}
		}

		if (matchedIngredients.length < minMatches) return [];

		return [{
			...recipe,
			matchedIngredients,
			missingIngredients,
			matchCount: matchedIngredients.length,
			totalIngredientCount: distinctIngredients.size,
			matchRatio: distinctIngredients.size ? matchedIngredients.length / distinctIngredients.size : 0
		}];
	});

	suggestions.sort((a, b) =>
		b.matchCount - a.matchCount ||
		b.matchRatio - a.matchRatio ||
		a.title.localeCompare(b.title)
	);

	return options.limit === undefined ? suggestions : suggestions.slice(0, Math.max(0, options.limit));
}

function normalizeIngredientName(value: string): string {
	return value
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLocaleLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim()
		.replace(/\s+/g, ' ');
}

function ingredientNamesMatch(availableName: string, recipeName: string): boolean {
	return availableName === recipeName ||
		new RegExp(`(?:^| )${escapeRegExp(availableName)}(?:$| )`, 'u').test(recipeName) ||
		new RegExp(`(?:^| )${escapeRegExp(recipeName)}(?:$| )`, 'u').test(availableName);
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
