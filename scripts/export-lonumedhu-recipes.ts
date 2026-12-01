import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';
import { filterLonumedhuInstructions } from './filter-lonumedhu-instructions.ts';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = resolve(projectRoot, 'raw/lonumedhu-recipes.json');
const archiveUrl = 'https://lonumedhu.com/recipes';
const delayMs = 250;

type RecipeRecord = {
	title: string;
	url: string;
	image: string | null;
	description: string | null;
	servingSize: string | null;
	ingredients: { raw: string; name: string; measure: string | null }[];
	instructions: string[];
	categories: string[];
};

const amountPattern = '(?:\\d+\\s*[⅛¼⅓½⅔¾⅜⅝⅞⅙⅚]|\\d+\\s+\\d+\\s*\\/\\s*\\d+|\\d+\\s*[-–]\\s*\\d+|\\d+\\s*\\/\\s*\\d+|[⅛¼⅓½⅔¾⅜⅝⅞⅙⅚]|\\d+(?:\\.\\d+)?|one|two|three|four|five|a|an)';
const unitPattern = '(?:cups?|tbsp\\.?|tablespoons?|tsp\\.?|teaspoons?|kg|grams?|g|ml|l|oz|ounces?|lb|pounds?|inch(?:es)?|cloves?|cans?|packets?|pieces?|slices?|sprigs?|bunch(?:es)?|pinch(?:es)?)';
const quantityPattern = new RegExp(`^(?<amount>${amountPattern})(?<unit>(?:\\s+|[-–])?${unitPattern})?(?=\\s|$)\\s*(?<name>.*)$`, 'i');

function amountValue(value: string): number | null {
	const vulgar: Record<string, number> = { '⅛': 1 / 8, '⅙': 1 / 6, '¼': 1 / 4, '⅓': 1 / 3, '⅜': 3 / 8, '½': 1 / 2, '⅝': 5 / 8, '⅔': 2 / 3, '¾': 3 / 4, '⅚': 5 / 6, '⅞': 7 / 8 };
	const text = value.trim().toLocaleLowerCase();
	if (text in vulgar) return vulgar[text];
	const wordNumbers: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5 };
	if (text in wordNumbers) return wordNumbers[text];
	const mixed = text.match(/^(\d+)\s+([\d]+)\s*\/\s*(\d+)$/);
	if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
	const fraction = text.match(/^(\d+)\s*\/\s*(\d+)$/);
	if (fraction) return Number(fraction[1]) / Number(fraction[2]);
	const number = Number(text);
	return Number.isFinite(number) ? number : null;
}

function formatAmount(value: number): string {
	const fractions: Array<[number, string]> = [[1 / 8, '⅛'], [1 / 6, '⅙'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [1 / 2, '½'], [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [5 / 6, '⅚'], [7 / 8, '⅞']];
	const whole = Math.floor(value + 1e-8);
	const fraction = value - whole;
	const found = fractions.find(([number]) => Math.abs(number - fraction) < 0.005);
	return found ? `${whole || ''}${whole ? ' ' : ''}${found[1]}` : String(Math.round(value * 1000) / 1000);
}

function normalizeIngredient(raw: string): { raw: string; name: string; measure: string | null } {
	const cleaned = raw.replace(/\u2044/g, '/').replace(/\s+/g, ' ').replace(/^[•*-]\s*/, '').trim();
	const match = cleaned.match(quantityPattern);
	const amount = match?.groups?.amount?.trim();
	const unit = match?.groups?.unit?.replace(/^[-–]/, '').trim();
	let remainder = (match?.groups?.name || cleaned).replace(/\s+/g, ' ').trim();
	let combinedAmount = amount;
	let combinedUnit = unit?.trim();
	// Some source entries encode a split quantity in one line ("2 tbsp + 1 tbsp").
	// Sum same-unit terms here; preserve unlike units as separate measures.
	const nextQuantity = new RegExp(`^\\s*\\+\\s*(?<amount>${amountPattern})(?<unit>\\s*${unitPattern})?(?=\\s|$)\\s*`, 'i');
	const terms: Array<{ amount: number; unit: string }> = [];
	const firstValue = amount ? amountValue(amount) : null;
	if (firstValue !== null) terms.push({ amount: firstValue, unit: (combinedUnit ?? '').trim().toLocaleLowerCase() });
	while (firstValue !== null && nextQuantity.test(remainder)) {
		const next = remainder.match(nextQuantity)!;
		const nextAmount = next.groups?.amount?.trim();
		const nextValue = nextAmount ? amountValue(nextAmount) : null;
		if (nextValue === null) break;
		terms.push({ amount: nextValue, unit: (next.groups?.unit ?? '').trim().toLocaleLowerCase() });
		remainder = remainder.slice(next[0].length).trim();
	}
	if (terms.length > 1) {
		const grouped = new Map<string, number>();
		for (const term of terms) grouped.set(term.unit, (grouped.get(term.unit) ?? 0) + term.amount);
		const unitDisplay = new Map<string, string>();
		if (unit) unitDisplay.set(unit.trim().toLocaleLowerCase(), unit.trim());
		for (const match of cleaned.matchAll(new RegExp(`\\+\\s*${amountPattern}(?<unit>\\s*${unitPattern})?`, 'gi'))) {
			if (match.groups?.unit) unitDisplay.set(match.groups.unit.trim().toLocaleLowerCase(), match.groups.unit.trim());
		}
		combinedAmount = [...grouped].map(([measureUnit, total]) => `${formatAmount(total)}${measureUnit ? ` ${unitDisplay.get(measureUnit) ?? measureUnit}` : ''}`).join(' + ');
		combinedUnit = undefined;
	}
	const name = remainder
		.replace(/\s*\((?=[^)]*\b(?:cups?|tbsp|tsp|tablespoons?|teaspoons?)\b)(?=[^)]*\b(?:for|to)\b)[^)]*\)/gi, '')
		.replace(/^of\s+/i, '').replace(/\s+/g, ' ').trim();
	const orphanedCloveUnit = !name && /^cloves?$/i.test(unit ?? '');
	const measure = orphanedCloveUnit
		? combinedAmount
		: combinedUnit === undefined ? combinedAmount : [combinedAmount, combinedUnit].filter(Boolean).join('').replace(/(\d|[⅛¼⅓½⅔⅜⅝⅞])(?=[A-Za-z])/g, '$1 ');
	const ingredientName = name || (orphanedCloveUnit ? (amountValue(amount ?? '') === 1 ? 'clove' : 'cloves') : cleaned);
	return { raw: cleaned, name: ingredientName, measure: measure || null };
}

function recoverInstructionsFromIngredients(
	ingredients: Array<string | RecipeRecord['ingredients'][number]>,
	instructions: string[]
): { ingredients: string[]; instructions: string[] } {
	const firstInstruction = ingredients.findIndex((ingredient) => {
		const text = typeof ingredient === 'string' ? ingredient.trim() : `${ingredient.raw} ${ingredient.name}`.trim();
		return /^(?:instruction|instructions)\s*:?$/i.test(text) ||
			(text.length <= 80 && /^[\p{L}\s(),'-]+:\s*$/u.test(text)) ||
			(text.length > 20 && /^(?:first(?:ly)?|then|next|lastly|finally|add|heat|put|using|cut|chop|place|prepare|preheat|pre-heat|rub|dice|slice|coat|take|into\s+a|to\s+a|in\s+a|once|after|for\s+the|crush|make|marinate|blend|cook|fry|bring|combine|stir|pour|mix|drain|wash|remove|set|break|spread|cover|turn|serve|transfer|whisk|beat|sift|bake|line|let|melt|grease|sprinkle|season|press)\b/i.test(text));
	});
	if (firstInstruction < 0) return { ingredients, instructions };

	const recovered = ingredients.slice(firstInstruction).map((ingredient) =>
		typeof ingredient === 'string' ? ingredient.trim() : (ingredient.raw || ingredient.name).trim()
	);
	const headings = /^(?:instruction|instructions)\s*:?$|^[\p{L}\s]+:\s*$/iu;
	return {
		ingredients: ingredients.slice(0, firstInstruction).map((ingredient) =>
			typeof ingredient === 'string' ? ingredient : ingredient.raw
		),
		instructions: filterLonumedhuInstructions([
			...new Set([...instructions, ...recovered.filter((step) => !headings.test(step))])
		])
	};
}

function recoverIngredientsFromInstructions(instructions: string[]): { ingredients: string[]; instructions: string[] } {
	if (!instructions.length) return { ingredients: [], instructions };
	const isIngredientLine = (line: string): boolean => {
		const text = line.trim();
		if (!text || /^(?:add|heat|put|place|mix|stir|pour|combine|bring|cook|bake|preheat|pre-heat|when|then|next|finally|once|remove|serve|drain|slice|chop|cut|grind|beat|whisk|rub|sift|cover|let|allow|prepare|transfer|sprinkle|season|fry|boil|melt)\b/i.test(text)) return false;
		return /^(?:\d|[⅛¼⅓½⅔¾⅜⅝⅞⅙⅚])(?:\s|[./-]|$)/u.test(text) || /^(?:pinch|dash|some|a little)\s+(?:of\s+)?\w+/i.test(text);
	};
	let prefixCount = 0;
	while (prefixCount < instructions.length && isIngredientLine(instructions[prefixCount])) prefixCount += 1;
	let suffixStart = instructions.length;
	while (suffixStart > 0 && isIngredientLine(instructions[suffixStart - 1])) suffixStart -= 1;
	// Require a substantial uninterrupted list to avoid reclassifying procedural prose.
	if (prefixCount >= 3) return { ingredients: instructions.slice(0, prefixCount), instructions: instructions.slice(prefixCount) };
	if (instructions.length - suffixStart >= 3) return { ingredients: instructions.slice(suffixStart), instructions: instructions.slice(0, suffixStart) };
	return { ingredients: [], instructions };
}

const sleep = (ms: number) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

async function fetchPage(url: string): Promise<string> {
	const response = await fetch(url, {
		headers: { 'user-agent': 'Mealwise recipe archive exporter (personal research)' }
	});
	if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
	return response.text();
}

function absoluteUrl(href: string, base: string): string {
	return new URL(href, base).href;
}

function textWithoutNoise($: ReturnType<typeof load>, selector: string): string {
	const node = $(selector).first().clone();
	node.find('script, style, noscript').remove();
	return node.text().replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

async function discoverRecipes(): Promise<string[]> {
	const pages = new Set<string>([archiveUrl]);
	const visited = new Set<string>();
	const recipes = new Set<string>();
	const queue = [archiveUrl];

	while (queue.length) {
		const pageUrl = queue.shift()!;
		if (visited.has(pageUrl)) continue;
		visited.add(pageUrl);
		const $ = load(await fetchPage(pageUrl));

		$('a[href]').each((_, anchor) => {
			const href = $(anchor).attr('href');
			if (!href) return;
			const url = absoluteUrl(href, pageUrl).split('#')[0];
			const parsed = new URL(url);
			if (parsed.hostname !== 'lonumedhu.com' && parsed.hostname !== 'www.lonumedhu.com') return;
			parsed.hash = '';
			const normalized = parsed.href.replace(/\/$/, '');
			if (/\/content\/[^/]+$/i.test(parsed.pathname)) recipes.add(normalized);
			const isArchivePage = /\/recipes\/?$/i.test(parsed.pathname) &&
				(!parsed.search || /[?&]page=\d+/i.test(parsed.search)) &&
				$(anchor).closest('.pager-item, .pager-next, .pager-last').length > 0;
			if (isArchivePage && !visited.has(normalized) && !pages.has(normalized)) {
				pages.add(normalized);
				queue.push(normalized);
			}
		});
		console.log(`Scanned archive ${visited.size}; found ${recipes.size} recipe links`);
		if (queue.length) await sleep(delayMs);
	}
	return [...recipes];
}

async function extractRecipe(url: string): Promise<RecipeRecord> {
	const $ = load(await fetchPage(url));
	const title = textWithoutNoise($, 'h1.page-header, article h1, h1');
	const article = $('.field-name-body').first().length ? $('.field-name-body').first() : ($('article').first().length ? $('article').first() : $('main').first());
	const content = article.length ? article : $('body');
	const imageCandidates = content.find('img').toArray();
	const node = $('.node-recipes').first();
	const canonicalImages = node.find('img[typeof="foaf:Image"]').toArray();
	const nodeImages = node.find('img').toArray();
	const recipeImage = (images: typeof imageCandidates) => images
		.map((img) => $(img).attr('src') ?? $(img).attr('data-src') ?? $(img).attr('data-original'))
		.find((src) => src && !/lonumedhu(?:%20|\s)+new/i.test(src));
	const image = recipeImage(canonicalImages) ?? recipeImage(imageCandidates) ?? recipeImage(nodeImages);
	const description = content.find('p').map((_, p) => $(p).text().replace(/\s+/g, ' ').trim()).get()
		.find((paragraph) => paragraph.length > 30 && !/^serving size:/i.test(paragraph)) ?? null;
	let servingSize: string | null = null;
	let ingredients: string[] = [];
	let instructions: string[] = [];
	let section: 'ingredients' | 'instructions' | null = null;
	const categories: string[] = [];

	content.find('p, h2, h3, h4, ul, ol').each((_, element) => {
		const node = $(element);
		if (node.closest('footer, nav, .region-footer').length) { section = null; return; }
		const label = node.text().replace(/\s+/g, ' ').trim();
		if (/^serving size\s*:/i.test(label)) servingSize = label.replace(/^serving size\s*:\s*/i, '').trim() || null;
		const inlineIngredientList = label.match(/^ingredients\s*:\s*(.+)$/i);
		if (inlineIngredientList) {
			section = 'ingredients';
			ingredients.push(...inlineIngredientList[1].split(/\s*•\s*/).map((item) => item.trim()).filter(Boolean));
			return;
		}
		if (/^ingredients(?:\s+(?:for|under)\b.*)?\s*:?$/i.test(label)) { section = 'ingredients'; return; }
		if (/^instructions\s*:?$/i.test(label)) { section = 'instructions'; return; }
		if (/^recipe categories\s*:?$/i.test(label)) { section = null; return; }
		if (/^for\s+.+$/i.test(label) && section === 'ingredients') return;
		if (section === 'ingredients' && (/^[\p{L}\s(),'-]+:\s*$/u.test(label) || /^to cook\b/i.test(label))) return;
		// Optional component headings (for example "Topping (optional)") belong to
		// the ingredient section; their following lists are ingredients too.
		if (section === 'ingredients' && /^(?:for\s+)?(?:topping|garnish|to serve|decoration)(?:\s*\([^)]*\))?\s*:?$/i.test(label)) return;
		if (node.is('ul, ol')) {
			const items = node.find('> li').map((__, li) => $(li).text().replace(/\s+/g, ' ').trim()).get().filter(Boolean);
			if (section === 'ingredients') ingredients.push(...items);
			if (section === 'instructions') instructions.push(...items);
			// Older Lonumedhu pages often omit an Ingredients heading and place a
			// quantity-led list between the serving size and Instructions heading.
			if (section === null && !ingredients.length && items.length >= 3 && items.every((item) =>
				/^(?:\d|[⅛¼⅓½⅔⅜⅝⅞]|pinch\b|dash\b)/u.test(item.trim())
			)) ingredients.push(...items);
			return;
		}
		if (/^Recipe Categories:/i.test(label)) {
			section = null;
			return;
		}
		if (section === 'ingredients' && label) ingredients.push(label);
		else if (section === 'instructions' && label) instructions.push(label.replace(/^\d+[.)]\s*/, ''));
	});

	// Recipe category links appear after the method; infer them from the page's category block.
	$('a[href^="/recipe-categories/"]').each((_, anchor) => categories.push($(anchor).text().trim()));

	if (!title) throw new Error(`No title found at ${url}`);
	if (!ingredients.length) {
		const recoveredList = recoverIngredientsFromInstructions(instructions);
		ingredients = recoveredList.ingredients;
		instructions = recoveredList.instructions;
	}
	const recovered = recoverInstructionsFromIngredients(ingredients, instructions);
	const cleanedIngredients = recovered.ingredients.filter((ingredient, index, list) => {
		const current = typeof ingredient === 'string' ? ingredient : ingredient.raw;
		const next = list[index + 1];
		const nextText = typeof next === 'string' ? next : next?.raw ?? '';
		// Subsection labels such as "Vanilla Juice Petty" precede a Makes: line;
		// both are layout metadata, not ingredients.
		return !/^makes?\s*:/i.test(current) && !(/^[\p{Lu}][\p{L}\s]+$/u.test(current) && /^makes?\s*:/i.test(nextText));
	});
	return {
		title,
		url,
		image: image ? absoluteUrl(image, url) : null,
		description,
		servingSize,
		ingredients: cleanedIngredients.map(normalizeIngredient),
		instructions: filterLonumedhuInstructions([...new Set(recovered.instructions)]),
		categories: [...new Set(categories.filter(Boolean))]
	};
}

const onlyArg = process.argv.find((argument) => argument.startsWith('--only='));
const onlyTitles = onlyArg ? onlyArg.slice('--only='.length).split('|').map((title) => title.trim()).filter(Boolean) : null;
const existingExport = process.argv.includes('--refresh-details') || onlyTitles
	? JSON.parse(await (await import('node:fs/promises')).readFile(outputPath, 'utf8')) as { recipes?: RecipeRecord[] }
	: null;
const selectedRecipes = existingExport?.recipes?.filter((recipe) => !onlyTitles || onlyTitles.includes(recipe.title)) ?? [];
const urls = existingExport?.recipes
	? (onlyTitles ? selectedRecipes.map((recipe) => recipe.url) : existingExport.recipes.map((recipe) => recipe.url))
	: await discoverRecipes();
const recipes: RecipeRecord[] = [];
const failures: { url: string; error: string }[] = [];
for (const [index, url] of urls.entries()) {
	try {
		recipes.push(await extractRecipe(url));
	} catch (error) {
		failures.push({ url, error: error instanceof Error ? error.message : String(error) });
	}
	console.log(`Fetched ${index + 1}/${urls.length}: ${url}`);
	if (index + 1 < urls.length) await sleep(delayMs);
}

await mkdir(dirname(outputPath), { recursive: true });
const finalRecipes = existingExport?.recipes && onlyTitles
	? existingExport.recipes.map((existing) => recipes.find((recipe) => recipe.url === existing.url) ?? existing)
	: recipes;
await writeFile(outputPath, `${JSON.stringify({ source: archiveUrl, extractedAt: new Date().toISOString(), totalDiscovered: existingExport?.recipes?.length ?? urls.length, recipes: finalRecipes, failures }, null, 2)}\n`, 'utf8');
console.log(`Saved ${recipes.length}/${urls.length} refreshed recipes (${finalRecipes.length} total) to ${outputPath}`);
if (failures.length) console.warn(`${failures.length} recipe pages failed; details are in the output JSON.`);
