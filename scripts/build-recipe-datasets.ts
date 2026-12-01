import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Ingredient, Recipe, RecipeDataset, RecipeCategory } from '../src/lib/recipe.ts';
import { filterLonumedhuInstructions } from './filter-lonumedhu-instructions.ts';

type SourceRecord = Record<string, string | null>;
type SourceEnvelope = {
	meals?: SourceRecord[];
	drinks?: SourceRecord[];
};
type LonumedhuIngredient = string | { raw: string; name: string; measure: string | null };
type LonumedhuRecipe = {
	title: string;
	url: string;
	image: string | null;
	instructions: string[];
	ingredients: LonumedhuIngredient[];
	categories: string[];
};
type LonumedhuEnvelope = { recipes?: LonumedhuRecipe[] };

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rawDir = resolve(projectRoot, 'raw');
const outputDir = resolve(projectRoot, 'static/data');

function value(record: SourceRecord, key: string): string | null {
	const raw = record[key];
	return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

function normalizeIngredientName(name: string): string {
	return name
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLocaleLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim()
		.replace(/\s+/g, ' ');
}

const unitAliases: Record<string, string> = {
	c: 'cup', cups: 'cup',
	tbsp: 'tbsp', tbs: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
	tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
	g: 'g', gram: 'g', grams: 'g', kg: 'kg', kilogram: 'kg', kilograms: 'kg',
	ml: 'ml', milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml',
	l: 'l', liter: 'l', liters: 'l', litre: 'l', litres: 'l',
	oz: 'oz', ounce: 'oz', ounces: 'oz', lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
	clove: 'clove', cloves: 'clove', slice: 'slice', slices: 'slice',
	inch: 'inch', inches: 'inch', cm: 'cm', centimeter: 'cm', centimeters: 'cm', centimetre: 'cm', centimetres: 'cm',
	piece: 'piece', pieces: 'piece', pinch: 'pinch', pinches: 'pinch',
	bunch: 'bunch', bunches: 'bunch', sprig: 'sprig', sprigs: 'sprig',
	can: 'can', cans: 'can', packet: 'packet', packets: 'packet',
	drop: 'drop', drops: 'drop', bottle: 'bottle', bottles: 'bottle'
};

function parseQuantity(value: string): number | null {
	const mixed = value.trim().match(/^(\d+)\s*([\d]+\/[\d]+|[¼½¾⅓⅔⅛⅜⅝⅞⅙⅚])$/u);
	const fraction = (part: string): number | null => {
		const vulgar: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875, '⅙': 1 / 6, '⅚': 5 / 6 };
		if (part in vulgar) return vulgar[part];
		const pieces = part.split('/').map(Number);
		if (pieces.length === 2 && pieces[1] !== 0 && pieces.every(Number.isFinite)) return pieces[0] / pieces[1];
		const decimal = Number(part);
		return Number.isFinite(decimal) ? decimal : null;
	};
	if (mixed) {
		const part = fraction(mixed[2]);
		return part === null ? null : Number(mixed[1]) + part;
	}
	return fraction(value.trim());
}

function formatQuantity(value: number): string {
	const rounded = Math.round(value * 1000) / 1000;
	const whole = Math.floor(rounded + 1e-9);
	const fraction = Math.round((rounded - whole) * 1000) / 1000;
	if (fraction < 0.001) return String(whole);
	const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;
	for (let denominator = 2; denominator <= 96; denominator += 1) {
		const numerator = Math.round(fraction * denominator);
		if (!numerator || numerator >= denominator || Math.abs(fraction - numerator / denominator) >= 0.001) continue;
		const divisor = gcd(numerator, denominator);
		const reducedNumerator = numerator / divisor;
		const reducedDenominator = denominator / divisor;
		const vulgarFractions: Record<string, string> = {
			'1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞',
			'1/6': '⅙', '5/6': '⅚', '1/4': '¼', '3/4': '¾',
			'1/3': '⅓', '2/3': '⅔', '1/2': '½'
		};
		const fractionText = vulgarFractions[`${reducedNumerator}/${reducedDenominator}`] ?? `${reducedNumerator}/${reducedDenominator}`;
		return `${whole || ''}${whole ? ' ' : ''}${fractionText}`;
	}
	return String(rounded);
}

function normalizeMeasureUnitInflection(measure: string | null): string | null {
	if (!measure?.trim()) return measure;
	const fraction = '[¼½¾⅓⅔⅛⅜⅝⅞⅙⅚]';
	const amount = `(?:\\d+\\s*(?:\\d+\\s*\\/\\s*\\d+|${fraction})|\\d+\\s*\\/\\s*\\d+|${fraction}|\\d+(?:\\.\\d+)?)(?:\\s*[-–]\\s*(?:\\d+(?:\\.\\d+)?|${fraction}))?`;
	const forms: Record<string, string> = { cup: 'cups', clove: 'cloves', slice: 'slices', piece: 'pieces', pinch: 'pinches', bunch: 'bunches', sprig: 'sprigs', can: 'cans', packet: 'packets', drop: 'drops', bottle: 'bottles', inch: 'inches' };
	const singular = new Set(Object.keys(forms));
	return measure.split(/\s+\+\s+/).map((part) => {
		const match = part.match(new RegExp(`^(\\s*)(?<amount>${amount})(\\s+)(?<unit>[\\p{L}]+)(?<suffix>.*)$`, 'u'));
		if (!match?.groups?.amount || !match.groups.unit) return part;
		const unitLower = match.groups.unit.toLocaleLowerCase();
		const baseUnit = Object.entries(forms).find(([singularUnit, pluralUnit]) => unitLower === singularUnit || unitLower === pluralUnit)?.[0];
		if (!baseUnit || !singular.has(baseUnit)) return part;
		const range = match.groups.amount.match(/^(.+?)\s*[-–]\s*(.+)$/);
		const quantity = range
			? Math.max(parseQuantity(range[1]) ?? Number(range[1]), parseQuantity(range[2]) ?? Number(range[2]))
			: parseQuantity(match.groups.amount);
		if (quantity === null || !Number.isFinite(quantity)) return part;
		const desired = quantity > 1 + 1e-9 ? forms[baseUnit] : baseUnit;
		const displayUnit = /^[A-Z]/.test(match.groups.unit) ? desired[0].toLocaleUpperCase() + desired.slice(1) : desired;
		return `${match[1]}${match.groups.amount}${match[3]}${displayUnit}${match.groups.suffix}`;
	}).join(' + ');
}

function addCompatibleMeasures(left: string, right: string): string | null {
	const measurePattern = /^\s*(\d+\s*(?:\d+\/\d+|[¼½¾⅓⅔⅛⅜⅝⅞⅙⅚])|\d+\/\d+|[¼½¾⅓⅔⅛⅜⅝⅞⅙⅚]|\d+(?:\.\d+)?)\s*(.*?)\s*$/u;
	const parse = (measure: string) => {
		const match = measure.match(measurePattern);
		if (!match) return null;
		const quantity = parseQuantity(match[1]);
		if (quantity === null) return null;
		const unitText = match[2].trim().toLocaleLowerCase().replace(/[.]$/g, '').replace(/\s+/g, ' ');
		if (!unitText) return { quantity, unit: '', suffix: '' };
		const [rawUnit, ...suffixWords] = unitText.split(' ');
		const unit = unitAliases[rawUnit] ?? rawUnit;
		return { quantity, unit, suffix: suffixWords.join(' ') };
	};
	const a = parse(left);
	const b = parse(right);
	if (!a || !b || a.unit !== b.unit || a.suffix !== b.suffix) return null;

	const quantity = a.quantity + b.quantity;
	const displayUnits: Record<string, string> = { cup: 'cup', tbsp: 'tbsp', tsp: 'tsp', g: 'g', kg: 'kg', ml: 'ml', l: 'l', oz: 'oz', lb: 'lb', clove: 'clove', slice: 'slice', piece: 'piece', pinch: 'pinch', bunch: 'bunch', sprig: 'sprig', can: 'can', packet: 'packet', drop: 'drop', bottle: 'bottle', inch: 'inch' };
	let unit = displayUnits[a.unit] ?? a.unit;
	if (['cup', 'clove', 'slice', 'piece', 'pinch', 'bunch', 'sprig', 'can', 'packet', 'drop', 'bottle'].includes(a.unit) && quantity > 1 + 1e-9) unit += 's';
	return [formatQuantity(quantity), unit, a.suffix].filter(Boolean).join(' ');
}

function combineMeasures(measures: Array<string | null>): string | null {
	const combined: string[] = [];
	for (const raw of measures) {
		const measure = raw?.trim();
		if (!measure) continue;
		const parts = measure.split(/\s+\+\s+/).map((part) => part.trim()).filter(Boolean);
		// Sources sometimes abbreviate a mixed amount as "1 + ½ tsp". When a
		// compound measure has one explicit unit, apply it to its unitless terms.
		const explicitUnit = parts.map((part) => part.match(/^\s*(?:\d+\s*(?:\d+\/\d+|[¼½¾⅓⅔⅛⅜⅝⅞⅙⅚])|\d+\/\d+|[¼½¾⅓⅔⅛⅜⅝⅞⅙⅚]|\d+(?:\.\d+)?)\s+(.+?)\s*$/u)?.[1]).find(Boolean);
		const normalizedParts = parts.map((part) => {
			if (!explicitUnit) return part;
			const match = part.match(/^\s*(?:\d+\s*(?:\d+\/\d+|[¼½¾⅓⅔⅛⅜⅝⅞⅙⅚])|\d+\/\d+|[¼½¾⅓⅔⅛⅝⅞⅙⅚]|\d+(?:\.\d+)?)\s*$/u);
			return match ? `${part} ${explicitUnit}` : part;
		});
		for (const part of normalizedParts) {
			let merged = false;
			for (let index = 0; index < combined.length; index += 1) {
				const sum = addCompatibleMeasures(combined[index], part);
				if (sum) {
					combined[index] = sum;
					merged = true;
					break;
				}
			}
			if (!merged && !combined.some((existing) => existing.toLocaleLowerCase() === part.toLocaleLowerCase())) {
				combined.push(part);
			}
		}
	}
	return combined.length ? combined.join(' + ') : null;
}

function mergeDuplicateIngredients(ingredients: Ingredient[]): { ingredients: Ingredient[]; merged: number } {
	const byName = new Map<string, Ingredient>();
	const measuresByName = new Map<string, Array<string | null>>();
	let merged = 0;

	for (const ingredient of ingredients) {
		const key = `${ingredient.recipe_id}:${normalizeIngredientName(ingredient.name)}`;
		if (!key) continue;

		const existing = byName.get(key);
		if (!existing) {
			byName.set(key, { ...ingredient });
			measuresByName.set(key, [ingredient.measure]);
			continue;
		}

		if (!existing.measure?.trim() && !ingredient.measure?.trim()) {
			const separateKey = `${key}:${ingredient.position}`;
			byName.set(separateKey, { ...ingredient });
			measuresByName.set(separateKey, [ingredient.measure]);
			continue;
		}

		merged += 1;
		measuresByName.get(key)?.push(ingredient.measure);
	}
	for (const [key, ingredient] of byName) ingredient.measure = combineMeasures(measuresByName.get(key) ?? [ingredient.measure]);

	return { ingredients: [...byName.values()], merged };
}

function hasHaramSignal(record: SourceRecord, category: RecipeCategory, ingredientCount: number): boolean {
	if (category === 'drink' && value(record, 'strAlcoholic')?.toLocaleLowerCase() === 'alcoholic') return true;

	const sourceCategory = value(record, 'strCategory') ?? '';
	const ingredientNames = Array.from({ length: ingredientCount }, (_, index) => value(record, `strIngredient${index + 1}`) ?? '');
	const allSourceText = [sourceCategory, ...ingredientNames].join(' ').toLocaleLowerCase();
	const porkSignal = /\b(pork|bacon|ham|lard|pancetta|prosciutto)\b/.test(allSourceText);
	const alcoholSignal = /\b(alcohol|beer|wine|rum|vodka|gin|whisky|whiskey|bourbon|brandy|cognac|liqueur|tequila|sake|sherry|vermouth)\b/.test(allSourceText);

	return porkSignal || alcoholSignal;
}

function separateEmbeddedMeasurement(name: string, measure: string | null): { name: string; measure: string | null } {
	const numericMeasure = measure?.trim().match(/^((?:\d+(?:\.\d+)?|\d+\s+\d+\/\d+|\d+\/\d+|[¼½¾⅓⅔⅛⅜⅝⅞⅙⅚])(?:\s*[-–]\s*(?:\d+(?:\.\d+)?|[¼½¾⅓⅔⅛⅜⅝⅞⅙⅚]))?)$/u);
	const unitLeadingName = name.trim().match(/^(?<unit>inch(?:es)?|grams?)\s+(?<name>.+)$/i);
	if (numericMeasure && unitLeadingName?.groups?.unit && unitLeadingName.groups.name) {
		const unit = /^gram/i.test(unitLeadingName.groups.unit) ? 'g' : 'inch';
		const amount = numericMeasure[1].replace(/\s+/g, '');
		const value = parseQuantity(amount);
		const rangeOrPlural = /[-–]/.test(amount) || (value !== null && value > 1);
		return {
			name: unitLeadingName.groups.name.replace(/^of\s+/i, '').trim(),
			measure: `${amount} ${unit}${unit === 'inch' && rangeOrPlural ? 'es' : ''}`
		};
	}
	if (measure?.trim()) return { name, measure };
	const amount = '(?:\\d+\\s*(?:\\d+\\s*\\/\\s*\\d+|[¼½¾⅓⅔⅛⅜⅝⅞⅙⅚])|\\d+\\s*\\/\\s*\\d+|[¼½¾⅓⅔⅛⅜⅝⅞⅙⅚]|\\d+(?:\\.\\d+)?(?:\\s*[-–]\\s*\\d+(?:\\.\\d+)?)?)';
	const match = name.trim().match(new RegExp(`^(?<amount>${amount})(?:\\s*[-–]\\s*|\\s+)(?<unit>inch(?:es)?|grams?)\\s+(?<name>.+)$`, 'i'));
	if (!match?.groups?.amount || !match.groups.unit || !match.groups.name) return { name, measure };
	const rawAmount = match.groups.amount.trim();
	const unit = match.groups.unit.toLocaleLowerCase();
	const isRange = /[-–]/.test(rawAmount);
	const numericAmount = Number(rawAmount);
	const displayUnit = /^gram/i.test(unit) ? 'g' : 'inch';
	const displayAmount = rawAmount.replace(/\s+/g, '');
	const normalizedMeasure = `${displayAmount} ${displayUnit}${displayUnit === 'inch' && (isRange || numericAmount > 1) ? 'es' : ''}`;
	return { name: match.groups.name.trim(), measure: normalizedMeasure };
}

function makeDataset(
	rows: SourceRecord[],
	category: RecipeCategory,
	ingredientCount: number,
	firstRecipeId: number,
	firstIngredientId: number
): { dataset: RecipeDataset; nextRecipeId: number; nextIngredientId: number } {
	let recipeId = firstRecipeId;
	let ingredientId = firstIngredientId;
	const recipes: Recipe[] = [];
	const ingredients: Ingredient[] = [];

	for (const row of rows) {
		const id = recipeId++;
		const title = value(row, category === 'meal' ? 'strMeal' : 'strDrink');
		if (!title) continue;

		recipes.push({
			id,
			title,
			category,
			subcategory: value(row, 'strCategory'),
			country: value(row, 'strCountry'),
			instructions: value(row, 'strInstructions') ?? '',
			tags: value(row, 'strTags'),
			thumbnail: value(row, category === 'meal' ? 'strMealThumb' : 'strDrinkThumb'),
			tutorial_video: value(row, category === 'meal' ? 'strYoutube' : 'strVideo'),
			haram: hasHaramSignal(row, category, ingredientCount),
			glass_type: category === 'drink' ? value(row, 'strGlass') : null
		});

		for (let slot = 1; slot <= ingredientCount; slot++) {
			const sourceName = value(row, `strIngredient${slot}`);
			if (!sourceName) continue;
			const sourceMeasure = value(row, `strMeasure${slot}`);
			// TheMealDB duplicates a second 4-cup Water line in this record, while
			// its instructions call for 4 cups once (in addition to 1 cup for soaking).
			if (title === 'Authentic Laos Tapioca Pudding with Bananas' && slot === 7 && sourceName.toLocaleLowerCase() === 'water' && sourceMeasure?.trim().toLocaleLowerCase() === '4 cups') continue;
			const { name, measure } = separateEmbeddedMeasurement(sourceName, sourceMeasure);
			ingredients.push({
				id: ingredientId++,
				recipe_id: id,
				position: slot,
				name,
				measure
			});
		}
	}

	return {
		dataset: { recipes, ingredients },
		nextRecipeId: recipeId,
		nextIngredientId: ingredientId
	};
}

async function readSource(path: string, collectionKey: 'meals' | 'drinks'): Promise<SourceRecord[]> {
	const envelope = JSON.parse(await readFile(path, 'utf8')) as SourceEnvelope;
	const rows = envelope[collectionKey];
	if (!Array.isArray(rows)) throw new Error(`Expected ${collectionKey} array in ${path}`);
	return rows;
}

async function readLonumedhu(): Promise<LonumedhuRecipe[]> {
	try {
		const envelope = JSON.parse(await readFile(resolve(rawDir, 'lonumedhu-recipes.json'), 'utf8')) as LonumedhuEnvelope;
		return Array.isArray(envelope.recipes) ? envelope.recipes : [];
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
		throw error;
	}
}

async function readExistingIngredientIds(): Promise<{ ids: Map<string, number>; nextId: number }> {
	const ids = new Map<string, number>();
	for (const filename of ['meals.json', 'drinks.json']) {
		try {
			const dataset = JSON.parse(await readFile(resolve(outputDir, filename), 'utf8')) as RecipeDataset;
			for (const ingredient of dataset.ingredients) ids.set(`${ingredient.recipe_id}:${ingredient.position}`, ingredient.id);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		}
	}
	return { ids, nextId: Math.max(0, ...ids.values()) + 1 };
}

function isLonumedhuDrink(recipe: LonumedhuRecipe): boolean {
	return recipe.categories.some((category) => /\b(drinks?|beverages?)\b/i.test(category));
}

function appendLonumedhu(
	base: { dataset: RecipeDataset; nextRecipeId: number; nextIngredientId: number },
	rows: LonumedhuRecipe[],
	category: RecipeCategory
): void {
	for (const row of rows) {
		const id = base.nextRecipeId++;
	base.dataset.recipes.push({
			id,
			title: row.title,
			category,
			subcategory: row.categories[0] ?? null,
			country: null,
			instructions: filterLonumedhuInstructions(row.instructions).join('\n\n'),
			tags: row.categories.join(','),
			thumbnail: row.image,
			tutorial_video: null,
			haram: false,
			glass_type: null
		});
		for (const [index, ingredient] of row.ingredients.entries()) {
			const normalized = typeof ingredient === 'string'
				? { name: ingredient, measure: null }
				: ingredient;
			if (!normalized.name.trim() || /^to cook\b/i.test(normalized.name.trim())) continue;
			const { name, measure } = separateEmbeddedMeasurement(normalized.name, normalized.measure);
			base.dataset.ingredients.push({
				id: base.nextIngredientId++,
				recipe_id: id,
				position: index + 1,
				name,
				measure
			});
		}
	}
}

const [mealRows, drinkRows, lonumedhuRows] = await Promise.all([
	readSource(resolve(rawDir, 'themealdb-meals.json'), 'meals'),
	readSource(resolve(rawDir, 'thecocktaildb-drinks.json'), 'drinks'),
	readLonumedhu()
]);
const existingIngredients = await readExistingIngredientIds();

const meals = makeDataset(mealRows, 'meal', 20, 1, 1);
const mealDbMerge = mergeDuplicateIngredients(meals.dataset.ingredients);
meals.dataset.ingredients = mealDbMerge.ingredients;
const lonumedhuDrinks = lonumedhuRows.filter(isLonumedhuDrink);
const lonumedhuMeals = lonumedhuRows.filter((recipe) => !isLonumedhuDrink(recipe));
appendLonumedhu(meals, lonumedhuMeals, 'meal');
const drinks = makeDataset(drinkRows, 'drink', 15, meals.nextRecipeId, meals.nextIngredientId);
const cocktailDbMerge = mergeDuplicateIngredients(drinks.dataset.ingredients);
drinks.dataset.ingredients = cocktailDbMerge.ingredients;
appendLonumedhu(drinks, lonumedhuDrinks, 'drink');
const lonumedhuMealMerge = mergeDuplicateIngredients(meals.dataset.ingredients);
meals.dataset.ingredients = lonumedhuMealMerge.ingredients;
const lonumedhuDrinkMerge = mergeDuplicateIngredients(drinks.dataset.ingredients);
drinks.dataset.ingredients = lonumedhuDrinkMerge.ingredients;
let nextIngredientId = existingIngredients.nextId;
for (const ingredient of [...meals.dataset.ingredients, ...drinks.dataset.ingredients]) {
	ingredient.measure = normalizeMeasureUnitInflection(ingredient.measure);
	ingredient.id = existingIngredients.ids.get(`${ingredient.recipe_id}:${ingredient.position}`) ?? nextIngredientId++;
}
const backgroundImages = [...meals.dataset.recipes, ...drinks.dataset.recipes]
	.filter((recipe) => recipe.haram === false && recipe.thumbnail)
	.map(({ id, category, thumbnail }) => ({ id, category, thumbnail }));

await mkdir(outputDir, { recursive: true });
await Promise.all([
	writeFile(resolve(outputDir, 'meals.json'), `${JSON.stringify(meals.dataset, null, 2)}\n`, 'utf8'),
	writeFile(resolve(outputDir, 'drinks.json'), `${JSON.stringify(drinks.dataset, null, 2)}\n`, 'utf8'),
	writeFile(resolve(outputDir, 'home-background.json'), `${JSON.stringify(backgroundImages)}\n`, 'utf8')
]);

console.log(
	`Built ${meals.dataset.recipes.length} meal recipes and ${drinks.dataset.recipes.length} drink recipes (including ${lonumedhuMeals.length + lonumedhuDrinks.length} Lonumedhu recipes) with ${meals.dataset.ingredients.length + drinks.dataset.ingredients.length} ingredient rows. Merged duplicate names from TheMealDB: ${mealDbMerge.merged}, TheCocktailDB: ${cocktailDbMerge.merged}, and Lonumedhu: ${lonumedhuMealMerge.merged + lonumedhuDrinkMerge.merged}.`
);
