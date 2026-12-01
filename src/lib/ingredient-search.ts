const synonymGroups: string[][] = [
	['all purpose flour', 'plain flour'],
	['aubergine', 'eggplant'],
	['courgette', 'zucchini'],
	['beetroot', 'beet'],
	['rocket', 'arugula'],
	['swede', 'rutabaga'],
	['capsicum', 'bell pepper', 'sweet pepper'],
	['spring onion', 'scallion', 'green onion'],
	['garbanzo bean', 'chickpea'],
	['prawn', 'shrimp'],
	['coriander leaves', 'cilantro leaves', 'cilantro'],
	['cilantro leaf', 'coriander leaf'],
	['shallot', 'eschalot', 'challot'],
	['bok choy', 'pak choi', 'bok choi'],
	['icing sugar', 'powdered sugar', 'confectioners sugar'],
	['caster sugar', 'superfine sugar'],
	['bicarbonate of soda', 'baking soda'],
	['cornflour', 'corn starch', 'cornstarch'],
	['double cream', 'heavy cream', 'whipping cream'],
	['single cream', 'light cream'],
	['plain yoghurt', 'plain yogurt', 'natural yoghurt', 'natural yogurt'],
	['soda water', 'club soda', 'carbonated water'],
	['whiskey', 'whisky'],
	['chilli', 'chili'],
	['groundnut oil', 'peanut oil'],
	['ground nut oil', 'peanut oil'],
	['cardomom', 'cardamom'],
	['sultana', 'golden raisin']
];

const namedVariations: Record<string, string[]> = {
	'carbonated soft drink': ['soft drink', 'soda'],
	'absolut citron': ['lemon vodka', 'vodka'],
	'absolut kurant': ['blackcurrant vodka', 'vodka'],
	'absolut peppar': ['pepper vodka', 'vodka'],
	'absolut vodka': ['vodka'],
	'bacardi limon': ['lemon rum', 'rum'],
	'jack daniels': ['tennessee whiskey', 'whiskey', 'whisky'],
	'jim beam': ['bourbon', 'whiskey', 'whisky'],
	'johnnie walker': ['scotch whisky', 'whisky', 'whiskey'],
	'crown royal': ['canadian whisky', 'whisky', 'whiskey'],
	'wild turkey': ['bourbon', 'whiskey', 'whisky'],
	'malibu rum': ['coconut rum', 'rum'],
	'kahlua': ['coffee liqueur'],
	'tia maria': ['coffee liqueur'],
	'grand marnier': ['orange liqueur'],
	'cointreau': ['orange liqueur'],
	'baileys irish cream': ['irish cream', 'cream liqueur'],
	'jagermeister': ['herbal liqueur'],
	'creme de banane': ['banana liqueur'],
	'creme de cacao': ['chocolate liqueur'],
	'creme de cassis': ['blackcurrant liqueur'],
	'creme de mure': ['blackberry liqueur'],
	'blue curacao': ['orange liqueur'],
	'green chartreuse': ['herbal liqueur'],
	'yellow chartreuse': ['herbal liqueur'],
	'green creme de menthe': ['mint liqueur'],
	'white creme de menthe': ['mint liqueur'],
	'black sambuca': ['sambuca', 'anise liqueur'],
	'frangelico': ['hazelnut liqueur'],
	'apfelkorn': ['apple liqueur'],
	'aperol': ['bitter aperitif'],
	'amaro montenegro': ['amaro', 'bitter liqueur'],
	'goldschlager': ['cinnamon schnapps'],
	everclear: ['grain alcohol'],
	'cafe la llave': ['coffee'],
	'benedictine': ['herbal liqueur'],
	galliano: ['vanilla liqueur'],
	'st germain': ['elderflower liqueur'],
	passoa: ['passion fruit liqueur'],
	drambuie: ['honey whisky liqueur', 'whisky'],
	'southern comfort': ['whiskey liqueur', 'whiskey'],
	kirschwasser: ['cherry brandy'],
	anisette: ['anise liqueur'],
	pernod: ['anise liqueur'],
	ricard: ['anise liqueur'],
	pisco: ['grape brandy'],
	'151 proof rum': ['overproof rum', 'rum'],
	'hot chilli powder': ['chilli powder', 'chili powder'],
	'hot smoked flaked salmon': ['smoked salmon'],
	'hot smoked paprika': ['smoked paprika', 'paprika'],
	'hot beef stock': ['beef stock'],
	'anejo rum': ['aged rum', 'rum'],
	'blackstrap rum': ['dark rum', 'rum'],
	'light rum': ['white rum', 'gold rum', 'dark rum', 'rum'],
	'white rum': ['rum'],
	'gold rum': ['rum'],
	'dark rum': ['rum'],
	'spiced rum': ['rum']
};

const removableDescriptors = [
	'room temperature',
	'to taste',
	'as needed',
	'for garnish',
	'for serving',
	'boiling',
	'warm',
	'cold',
	'hot',
	'extra virgin',
	'extra',
	'virgin',
	'all purpose',
	'extra large',
	'large',
	'medium',
	'small',
	'baby',
	'boneless skinless',
	'boneless',
	'skinless',
	'skin on',
	'smoked',
	'flaked',
	'head',
	'heads',
	'flank',
	'brisket',
	'tenderloin',
	'rib',
	'ribs',
	'loin',
	'shoulder',
	'shank',
	'shanks',
	'leg',
	'legs',
	'thigh',
	'thighs',
	'breast',
	'breasts',
	'wing',
	'wings',
	'drumstick',
	'drumsticks',
	'chop',
	'chops',
	'steak',
	'fillet',
	'fillets',
	'cutlet',
	'cutlets',
	'unsalted',
	'salted',
	'unsweetened',
	'sweetened',
	'low fat',
	'full fat',
	'reduced fat',
	'roasted',
	'toasted',
	'pickled',
	'fermented',
	'fresh',
	'dried',
	'frozen',
	'canned',
	'tinned',
	'chopped',
	'sliced',
	'diced',
	'minced',
	'crushed',
	'grated',
	'shredded',
	'peeled',
	'ripe',
	'softened',
	'melted',
	'sifted',
	'ground',
	'black',
	'white',
	'brown',
	'red',
	'green',
	'golden',
	'dark',
	'light',
	'spiced'
];

/**
 * Build practical store-query alternatives from ingredient names across the meal
 * and drink catalogs. The recipe datasets stay canonical; these are search-only
 * forms for regional names, store wording, and preparation notes.
 */
export function getIngredientSearchVariations(value: string): string[] {
	const original = normalize(value);
	if (!original) return [];

	const variations = new Set<string>([original]);
	addSearchForms(variations, original);
	if (original === 'sugar') {
		variations.add('granulated sugar');
		variations.add('white sugar');
	}
	if (original === 'yeast') {
		variations.add('active dry yeast');
		variations.add('instant yeast');
	}
	if (original === 'salt') {
		variations.add('table salt');
		variations.add('fine salt');
	}

	let simplified = original;
	for (const descriptor of removableDescriptors) {
		const phrase = descriptor.trim();
		const next = simplified
			.replace(new RegExp(`\\b${escapeRegExp(phrase)}\\b`, 'g'), ' ')
			.replace(/\s+/g, ' ')
			.trim();
		if (next === simplified) continue;
		simplified = next;
		if (simplified) {
			variations.add(simplified);
			addSearchForms(variations, simplified);
		}
	}

	return [...variations].filter(Boolean);
}

function addSearchForms(variations: Set<string>, value: string): void {
	const singular = singularizeLastWord(value);
	for (const form of new Set([value, singular])) {
		if (!form) continue;
		variations.add(form);
		for (const [phrase, alternatives] of Object.entries(namedVariations)) {
			if (!containsPhrase(form, phrase)) continue;
			for (const alternative of alternatives) variations.add(replacePhrase(form, phrase, alternative));
		}
		for (const group of synonymGroups) {
			const matchingPhrase = group.find((phrase) => containsPhrase(form, phrase));
			if (!matchingPhrase) continue;
			for (const synonym of group) variations.add(replacePhrase(form, matchingPhrase, synonym));
		}
	}
}

function normalize(value: string): string {
	return value
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLocaleLowerCase()
		.replace(/\b(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?|½|⅓|⅔|¼|¾)\b/g, ' ')
		.replace(/\b(?:cups?|tbsp\.?|tablespoons?|tsp\.?|teaspoons?|g|kg|ml|l|oz|ounces?|lb|pounds?|cloves?|cans?|pieces?|slices?|sprigs?|bunch(?:es)?|pinches?)\b/g, ' ')
		.replace(/\([^)]*\)/g, ' ')
		.replace(/&/g, ' and ')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function containsPhrase(value: string, phrase: string): boolean {
	return new RegExp(`(?:^| )${escapeRegExp(phrase)}(?:$| )`, 'u').test(value);
}

function replacePhrase(value: string, from: string, to: string): string {
	return value.replace(new RegExp(`(^| )${escapeRegExp(from)}(?=$| )`, 'u'), `$1${to}`);
}

function singularizeLastWord(value: string): string {
	const words = value.split(' ');
	const last = words.at(-1) ?? '';
	const irregularSingulars: Record<string, string> = {
		leaves: 'leaf',
		loaves: 'loaf',
		knives: 'knife',
		halves: 'half'
	};
	if (irregularSingulars[last]) {
		words[words.length - 1] = irregularSingulars[last];
		return words.join(' ');
	}
	if (['asparagus', 'couscous', 'hummus', 'molasses'].includes(last)) return value;

	let singular = last;
	if (/[^aeiou]ies$/u.test(last)) singular = `${last.slice(0, -3)}y`;
	else if (/(?:ches|shes|xes|zes|oes)$/u.test(last)) singular = last.slice(0, -2);
	else if (/[a-z]{3,}s$/u.test(last) && !/(?:ss|us|is)$/u.test(last)) singular = last.slice(0, -1);
	if (singular === last) return value;
	words[words.length - 1] = singular;
	return words.join(' ');
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
