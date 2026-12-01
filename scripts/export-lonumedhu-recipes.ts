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

const quantityPattern = /^(?<amount>(?:\d+\s*[⅛¼⅓½⅔¾⅜⅝⅞]|\d+\s+\d+\s*\/\s*\d+|\d+\s*[-–]\s*\d+|\d+\s*\/\s*\d+|[⅛¼⅓½⅔¾⅜⅝⅞]|\d+(?:\.\d+)?|one|two|three|four|five|a|an))(?<unit>\s*(?:cups?|tbsp\.?|tablespoons?|tsp\.?|teaspoons?|kg|g|ml|l|oz|ounces?|lb|pounds?|cloves?|cans?|packets?|pieces?|slices?|sprigs?|bunch(?:es)?|pinch(?:es)?))?(?=\s|$)\s*(?<name>.*)$/i;

function normalizeIngredient(raw: string): { raw: string; name: string; measure: string | null } {
	const cleaned = raw.replace(/\s+/g, ' ').replace(/^[•*-]\s*/, '').trim();
	const match = cleaned.match(quantityPattern);
	const amount = match?.groups?.amount?.trim();
	const unit = match?.groups?.unit?.trim();
	const name = (match?.groups?.name || cleaned).replace(/\s+/g, ' ').trim();
	const measure = [amount, unit?.trim()].filter(Boolean).join('').replace(/(\d)([A-Za-z])/g, '$1 $2') || null;
	return { raw: cleaned, name: name || cleaned, measure };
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
		if (/^ingredients\s*:?$/i.test(label)) { section = 'ingredients'; return; }
		if (/^instructions\s*:?$/i.test(label)) { section = 'instructions'; return; }
		if (/^recipe categories\s*:?$/i.test(label)) { section = null; return; }
		if (/^for\s+.+$/i.test(label) && section === 'ingredients') return;
		// Optional component headings (for example "Topping (optional)") belong to
		// the ingredient section; their following lists are ingredients too.
		if (section === 'ingredients' && /^(?:for\s+)?(?:topping|garnish|to serve|decoration)(?:\s*\([^)]*\))?\s*:?$/i.test(label)) return;
		if (node.is('ul, ol')) {
			const items = node.find('> li').map((__, li) => $(li).text().replace(/\s+/g, ' ').trim()).get().filter(Boolean);
			if (section === 'ingredients') ingredients.push(...items);
			if (section === 'instructions') instructions.push(...items);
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
	const recovered = recoverInstructionsFromIngredients(ingredients, instructions);
	return {
		title,
		url,
		image: image ? absoluteUrl(image, url) : null,
		description,
		servingSize,
		ingredients: [...new Set(recovered.ingredients)].map(normalizeIngredient),
		instructions: filterLonumedhuInstructions([...new Set(recovered.instructions)]),
		categories: [...new Set(categories.filter(Boolean))]
	};
}

const existingExport = process.argv.includes('--refresh-details')
	? JSON.parse(await (await import('node:fs/promises')).readFile(outputPath, 'utf8')) as { recipes?: RecipeRecord[] }
	: null;
const urls = existingExport?.recipes?.map((recipe) => recipe.url) ?? await discoverRecipes();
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
await writeFile(outputPath, `${JSON.stringify({ source: archiveUrl, extractedAt: new Date().toISOString(), totalDiscovered: urls.length, recipes, failures }, null, 2)}\n`, 'utf8');
console.log(`Saved ${recipes.length}/${urls.length} recipes to ${outputPath}`);
if (failures.length) console.warn(`${failures.length} recipe pages failed; details are in the output JSON.`);
