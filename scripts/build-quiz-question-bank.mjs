import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const [meals, drinks] = await Promise.all([readJson('static/data/meals.json'), readJson('static/data/drinks.json')]);
const eligibleIds = new Set([...meals.recipes, ...drinks.recipes].filter((r) => r.haram === false).map((r) => r.id));

const descriptions = {
	intent:'Meal, drink, both, or open choice.', hunger:'Desired meal size and fullness.', time:'Available time and willingness to prep or shop.', effort:'Energy, complexity, and cleanup tolerance.', craving:'Ingredient, flavor, texture, cuisine, and dish cravings.', pantry:'Ingredients already available for X of Y coverage.', shopping:'Tolerance for missing ingredients and shopping.', meal_style:'Meal format, temperature, and serving style.', drink_style:'Drink format and flavor preferences.', diet:'Dietary preferences and exclusions.', occasion:'Meal context, servings, sharing, or leftovers.', novelty:'Familiarity versus exploring something new.'
};
const categories = Object.fromEntries(Object.entries(descriptions).map(([id, description]) => [id, {
	description,
	scoring:{ percentageMeaning:'0–100 category compatibility over answered applicable questions.', answerScoreRule:'Weighted average of answer categoryPoints (0–100).', missingAnswerRule:'Null or skipped answers are excluded from denominator and are neutral.' },
	questions:[]
}]));

function funnyCopy(text) {
 const replacements = {
  'What are we rescuing from the “what do we eat” void?':'What sounds good?',
  'Choose tonight’s main-character arc:':'What are you making?',
  'Which decision are we outsourcing to the vibes?':'What should I pick?',
  'Pick your tiny dinner adventure:':'Meal, drink, or both?',
  'What flavor lane are we entering?':'What flavor sounds good?',
  'Pick a texture. This is your red-carpet moment.':'What texture are you craving?',
  'Temperature mood: cozy socks or iced-drink energy?':'Hot or cold?',
  'Pick your comfort-food cinematic universe:':'What kind of comfort food?',
  'What should the glass be giving, aesthetically?':'What kind of drink sounds good?',
  'Choose tonight’s main-character mission:':'What are you in the mood for?'
 };
 if (replacements[text]) return replacements[text];
 const cringe = /\b(?:main.character|cinematic universe|lore|plot|side quest|bestie|manifesting|arc|group chat|vibes|era|iconic|legend|red.carpet|emotional support|gods|CEO|director|situationship)\b/i;
 if (!cringe.test(text)) return text;
 return text.replace(/main.character /gi,'').replace(/ cinematic universe/gi,'').replace(/ side quest/gi,'').replace(/,? bestie/gi,'').replace(/,? CEO/gi,'').replace(/,? director/gi,'').replace(/ group chat/gi,'').replace(/ plot/gi,'').replace(/ lore/gi,'').replace(/ arc/gi,'').replace(/ era/gi,'').replace(/ iconic/gi,'').replace(/ legend/gi,'').replace(/ vibes/gi,'mood').replace(/ emotional support /gi,' ').replace(/ situationship/gi,'pick');
}

function add(category,type,id,question,answers,extra={}) {
	question = funnyCopy(question);
	if (Array.isArray(answers)) answers = answers.map((answer) => ({...answer,label:funnyCopy(answer.label)}));
	categories[category].questions.push({id,type,question,answers,
		...(extra.slider ? {slider:extra.slider}:{}), ...(extra.suggestor?{suggestor:extra.suggestor}:{}),
		...(extra.when?{when:extra.when}:{}), ...(extra.randomGroup?{randomGroup:extra.randomGroup}:{}),
		...(extra.tags?{tags:extra.tags}:{}), ...(extra.branch?{branch:extra.branch}:{}), weight:extra.weight??1});
}
function mcq(category,id,question,options,extra={}) {
	add(category,'mcq',id,question,options.map(([label,categoryPoints,tags={}])=>({
		label,categoryPoints,tags
	})),extra);
}
function slider(category,id,question,lowLabel,highLabel,valueToTags,extra={}) {
	add(category,'slider',id,question,null,{...extra,slider:{min:1,max:10,step:1,lowLabel,highLabel,displayValue:true,
		valueToCategoryPoints:'value * 10',valueToTags}});
}
const options=(labels,tags={})=>labels.map((label,i)=>[label,[100,95,85,55][i]??50,tags[i]??{}]);

const intents=[
	['What are we rescuing from the “what do we eat” void?',['Dinner, please','A drink side quest','The full meal deal','Surprise me, algorithm'],[{meal:100,drink:0},{meal:0,drink:100},{meal:100,drink:100},{meal:50,drink:50}]],
	['Choose tonight’s main-character arc:',['Feed me','Hydrate my plot','Dinner plus a little treat','Dealer’s choice, bestie'],[{meal:100,drink:0},{meal:0,drink:100},{meal:100,drink:100},{meal:50,drink:50}]],
	['Which decision are we outsourcing to the vibes?',['A meal','A drink','Both. We contain multitudes.','Everything. I’m off duty.'],[{meal:100,drink:0},{meal:0,drink:100},{meal:100,drink:100},{meal:50,drink:50}]],
	['Pick your tiny dinner adventure:',['Something to chew','Something to sip','A meal and its emotional support drink','Spin the wheel'],[{meal:100,drink:0},{meal:0,drink:100},{meal:100,drink:100},{meal:50,drink:50}]]
];
intents.forEach(([q,labels,tags],i)=>mcq('intent',`intent_${i+1}`,q,labels.map((label,index)=>[label,100,tags[index]]),{randomGroup:'opening_intent',weight:3,branch:{setsCategoriesFromAnswer:true}}));

const sliderSets={
	hunger:{questions:['How hungry are we talking?','Rate the stomach situation.','How loud is your tummy being?','What is your hunger level?','How much dinner does this mood need?','Quick tummy poll: how hungry?','How much food would hit the spot?','Rate your hunger-o-meter.','Is this snack hunger or dinner hunger?','How big should the portion feel?','How urgently is food needed?','What size appetite are we serving?','How hungry are you, honestly?','Would a snack or a feast hit the spot?','How much fuel do we need?','How serious is the dinner situation?'],low:'Just a nibble',high:'I could eat the table',tags:{mealPortion:'value'}},
	time:{questions:['How long can dinner take?','What’s the time budget looking like?','How many minutes can we donate to dinner?','How much clock do you have for this?','Tonight’s cooking window?','What’s the dinner deadline?','Fast track or slow lane?','How much time can cooking borrow?','What’s the patience timer?','How soon should food happen?','Can dinner take its sweet time?','How many minutes feel realistic?','How long until the first bite?','Speed-run dinner or slow simmer?','Is there time for a quick shop?','How roomy is tonight’s schedule?'],low:'Blink-and-it’s-ready',high:'I can take my time',tags:{maxPrepMinutes:'10 + value * 9',willingnessToShop:'value'}},
	effort:{questions:['How much kitchen are you willing to kitchen?','What’s the energy budget?','How many steps can tonight handle?','Cleanup tolerance check:','Choose your cooking alter ego:','What’s your effort setting?','How many cooking moves feel okay?','How much cleanup can we tolerate?','What’s the energy meter say?','Should the recipe do most of the work?','How hands-on should dinner be?','Is chopping allowed tonight?','What is the maximum kitchen fuss?','One pan or full chef mode?','How much prep sounds fair?','How many dishes may future-you see?'],low:'One pan, please',high:'Apron on, chef',tags:{maxEffort:'value',cleanupTolerance:'value'}}
};
for(const [cat,set] of Object.entries(sliderSets)) set.questions.forEach((q,i)=>slider(cat,`${cat}_${String(i+1).padStart(2,'0')}`,q,set.low,set.high,set.tags,{randomGroup:`${cat}_wording`,weight:i<5?1.5:.8}));

const mcqSets={
	craving:[
	['What flavor lane are we entering?',['Savory, my beloved','Sweet little treat','Tangy plot twist','The vibes may choose'],[{savory:100},{sweet:100},{tangy:100},{}]],
	['Pick a texture. This is your red-carpet moment.',['Crunchy icon','Creamy comfort','Juicy legend','Surprise texture, we trust you'],[{crispy:100},{creamy:100},{juicy:100},{}]],
	['Temperature mood: cozy socks or iced-drink energy?',['Warm and cozy','Cool and refreshing','I contain both temperatures'],[{warm:100},{cold:100},{}]],
	['How bold should the flavor be?',['Soft launch','A little plot','Full flavor season finale','Dealer’s choice'],[{mild:100},{bold:65},{bold:100},{}]],
	['Pick your comfort-food cinematic universe:',['Cozy bowl arc','Fresh and bright era','Crispy treat behavior','No thoughts, surprise me'],[{comfort:100},{fresh:100},{crispy:100},{}]],
	['Which flavor duo has the best chemistry?',['Sweet + tangy','Savory + spicy','Fresh + creamy','Blind date combo'],[{sweet:60,tangy:60},{savory:60,spicy:60},{fresh:60,creamy:60},{}]],
	['Choose a sauce mood:',['Creamy','Tomato-y','Herby','No preference'],[{creamy:100},{tomato:100},{herby:100},{}]],
	['How spicy should this plot get?',['Zero drama','Mild subplot','A proper kick','Fireworks, but edible'],[{spice:0},{spice:35},{spice:75},{spice:100}]],
	['What sounds better right now?',['Crunch in every bite','Soft and comforting','A little of both','Show me options'],[{crispy:100},{soft:100},{mixedTexture:100},{}]],
	['Choose a flavor adventure:',['Citrusy','Smoky','Garlicky','Surprise me'],[{citrus:100},{smoky:100},{garlic:100},{}]],
	['Which ingredient gets the lead role tonight?',['A fruit with range','Chicken, the dependable bestie','Noodles doing noodle things','Cast it later'],[{ingredientGroup:'fruit'},{ingredient:'chicken'},{ingredient:'noodles'},{}]],
	['What sounds delicious enough to end the scrolling?',['Cheese pull, obviously','Tomato-y goodness','Chocolate has entered the chat','Surprise me'],[{ingredient:'cheese'},{ingredient:'tomato'},{ingredient:'chocolate'},{}]],
	['Pick the main-character ingredient:',['Strawberries, iconic','Chicken, reliable legend','Mushrooms, earthy bestie','Let the cards cook'],[{ingredient:'strawberry'},{ingredient:'chicken'},{ingredient:'mushroom'},{}]],
	['What ingredient would make you say “say less”?',['Garlic','Lemon','Coconut','Anything with good vibes'],[{ingredient:'garlic'},{ingredient:'lemon'},{ingredient:'coconut'},{}]],
	['Pick a snackable craving. The pantry is listening.',['Potatoes','Cheese','Chocolate','I plead the fifth'],[{ingredient:'potato'},{ingredient:'cheese'},{ingredient:'chocolate'},{}]],
	['Which ingredient has your attention span?',['Eggs','Rice','Banana','Surprise me, chef'],[{ingredient:'egg'},{ingredient:'rice'},{ingredient:'banana'},{}]],
	['Which produce aisle is calling your name?',['Berry good choices','Citrus with main-character energy','Leafy greens redemption arc','Dealer’s choice'],[{ingredientGroup:'berries'},{ingredientGroup:'citrus'},{ingredientGroup:'greens'},{}]],
	['Choose your savory situationship:',['Chicken','Beef','Fish','Plants understood the assignment'],[{ingredient:'chicken'},{ingredient:'beef'},{ingredient:'fish'},{ingredientGroup:'plant'}]],
	['Pick a sweet little craving:',['Strawberries','Mango','Chocolate','Sweetness is not the plot'],[{ingredient:'strawberry'},{ingredient:'mango'},{ingredient:'chocolate'},{sweet:0}]],
	['What should we build the dinner lore around?',['Pasta','Rice','Bread','A wildcard ingredient'],[{ingredientGroup:'pasta'},{ingredient:'rice'},{ingredientGroup:'bread'},{}]]
	],
	shopping:[
	['How many missing bits are worth a quick shop?',['None, use what’s here','One or two','A small basket is okay','I’ll shop for the right thing'],[{maxMissing:0},{maxMissing:2},{maxMissing:5},{maxMissing:99}]],
	['Would a tiny ingredient mission be okay?',['No shop quest','One quick stop','Sure, if it’s worth it','Anything for the craving'],[{maxMissing:0},{maxMissing:3},{maxMissing:8},{maxMissing:99}]],
	['Missing ingredients: dealbreaker or side quest?',['Dealbreaker','One side quest is fine','A couple are fine','I’m flexible'],[{maxMissing:0},{maxMissing:1},{maxMissing:3},{maxMissing:99}]],
	['How many ingredients can we chase down?',['None','Just one','A couple','I can shop'],[{maxMissing:0},{maxMissing:1},{maxMissing:2},{maxMissing:99}]]
	],
	meal_style:[
	['What shape should dinner take?',['A bowl','A sandwich or wrap','A plate of comfort','No strong opinion'],[{format:'bowl'},{format:'handheld'},{format:'plate'},{}]],
	['Pick a main-character dish:',['Noodles or pasta','Rice situation','Soup or stew','Surprise format'],[{format:'noodles'},{format:'rice'},{format:'soup'},{}]],
	['Fork, spoon, or hands?',['Fork territory','Spoon cozy','Hands-free handheld','Whatever works'],[{utensil:'fork'},{utensil:'spoon'},{utensil:'hands'},{}]],
	['What sounds like a satisfying meal?',['Something hearty','Something light','A snack plate','Show me options'],[{filling:90},{filling:35},{filling:20},{}]],
	['Pick a cooking route:',['One-pan wonder','Oven does the work','Stovetop quickie','No preference'],[{method:'one_pan'},{method:'baked'},{method:'stovetop'},{}]],
	['Would you rather eat it hot or cold?',['Hot meal','Chilled or room-temp','Either is good'],[{temperature:'hot'},{temperature:'cold'},{}]],
	['Choose your dinner delivery system:',['Bowl','Wrap','Fork-and-plate','Surprise me'],[{format:'bowl'},{format:'handheld'},{format:'plate'},{}]],
	['Which cozy classic shape wins?',['Soup','Pasta','Rice bowl','Wildcard'],[{format:'soup'},{format:'noodles'},{format:'rice'},{}]]
	],
	drink_style:[
	['What should the glass be giving?',['Refreshing','Fruity','Creamy treat','Surprise sip'],[{refreshing:100},{fruity:100},{creamy:100},{}]],
	['Bubbles or no bubbles?',['Bubbly','Still and smooth','No preference'],[{carbonated:100},{carbonated:0},{}]],
	['How sweet should the sip be?',['Barely sweet','A little sweet','Dessert in a glass','Dealer’s choice'],[{sweetness:20},{sweetness:50},{sweetness:95},{}]],
	['What kind of drink moment?',['Cold and refreshing','Warm and soothing','Fun and fancy','Keep it simple'],[{cold:100},{warm:100},{fancy:100},{simple:100}]],
	['Pick your drink base vibe:',['Fruit-forward','Tea or coffee-ish','Citrus splash','Anything tasty'],[{fruit:100},{teaCoffee:100},{citrus:100},{}]],
	['How much mixing are we up for?',['Pour and done','A quick stir','Shake it up','Make it fancy'],[{drinkEffort:10},{drinkEffort:40},{drinkEffort:70},{drinkEffort:100}]],
	['Choose your refreshment:',['Lemony','Berry-ish','Minty','Dealer’s choice'],[{citrus:100},{berry:100},{mint:100},{}]],
	['What kind of glass mood?',['Bright and fizzy','Smooth and cozy','Fruity and fun','Surprise me'],[{carbonated:80},{warm:80},{fruity:100},{}]]
	],
	occasion:[
	['Who’s joining the dinner mission?',['Just me','Two-person team','A few hungry people','Make extra for later'],[{servings:1},{servings:2},{servings:4},{leftovers:true}]],
	['What does tonight need most?',['Comfort','A little celebration','Easy fuel','A pleasant surprise'],[{comfort:100},{celebration:100},{practical:100},{novelty:80}]],
	['Set the scene:',['Comfy clothes dinner','Cute little date night','Family-style sharing','Solo treat'],[{casual:100},{dateNight:100},{sharing:100},{selfTreat:100}]],
	['What’s the post-dinner plan?',['Back to relaxing','Movie or show','Long chat at the table','No plan, just vibes'],[{fastCleanup:100},{snackable:70},{shareable:60},{}]]
	],
	novelty:[
	['How adventurous should the pick be?',['Known favorite energy','A familiar twist','Try something new','Surprise me properly'],[{novelty:10},{novelty:40},{novelty:75},{novelty:100}]],
	['Pick your discovery level:',['Comfort zone','One toe outside it','Show me somewhere new','Take the wheel'],[{novelty:10},{novelty:35},{novelty:80},{novelty:100}]],
	['Would you try a new cuisine tonight?',['Keep it familiar','Maybe a little twist','Absolutely','Dealer’s choice'],[{novelty:10},{novelty:45},{novelty:90},{novelty:60}]],
	['Should we play it safe or spin the flavor wheel?',['Play it safe','A gentle spin','Spin it!','Full chaos, please'],[{novelty:5},{novelty:40},{novelty:85},{novelty:100}]]
	],
	diet:[
	['Any food rules for tonight?',['No extra filters','Vegetarian only','Vegan only','Show dietary choices later'],[{dietaryFilter:null},{dietaryFilter:'vegetarian'},{dietaryFilter:'vegan'},{dietaryFilter:'ask_later'}]],
	['Anything you want to avoid?',['Nothing specific','Dairy','Gluten','I’ll use the ingredient search'],[{avoid:[]},{avoid:['dairy']},{avoid:['gluten']},{avoid:'custom'}]],
	['Choose your protein direction:',['Chicken','Fish or seafood','Plant-based','No preference'],[{protein:'chicken'},{protein:'seafood'},{protein:'plant'},{protein:null}]],
	['Any extra guardrails?',['No thanks','Keep it vegetarian','Skip very spicy picks','I’ll decide on the cards'],[{guardrails:[]},{dietaryFilter:'vegetarian'},{spiceLimit:30},{defer:true}]]
	]
};
for(const [cat,rows] of Object.entries(mcqSets)) rows.forEach(([q,labels,tags],i)=>mcq(cat,`${cat}_${String(i+1).padStart(2,'0')}`,q,options(labels,tags),{randomGroup:`${cat}_pool`,weight:cat==='craving'?1.1:1}));

// Always available. Craving steers ranking; pantry determines coverage; neither is the same answer.
const ingredientSuggestor=(mode,maxSelections,scoreRule,nullMeans)=>({mode,searchable:true,allowCustomValue:true,answerMayBeNull:true,
	suggestionSources:[
		{dataset:'/data/meals.json',recipeCategory:'meal',recipePath:'recipes',ingredientPath:'ingredients',recipeIdField:'id',ingredientRecipeIdField:'recipe_id',ingredientNameField:'name',eligibleRecipeFilter:{field:'haram',equals:false}},
		{dataset:'/data/drinks.json',recipeCategory:'drink',recipePath:'recipes',ingredientPath:'ingredients',recipeIdField:'id',ingredientRecipeIdField:'recipe_id',ingredientNameField:'name',eligibleRecipeFilter:{field:'haram',equals:false}}
	],deduplicateBy:'normalizedIngredientName',maxSelections,
	matchMode:'normalizedIngredientName',answerScoring:scoreRule,nullMeans});
add('craving','suggestor','craving_ingredient','What ingredient is living rent-free in your head?',null,{weight:2,tags:['ingredient_craving'],suggestor:ingredientSuggestor('multi-select',5,
	'For each recipe, score selected craving ingredients by distinct normalized matches: 100 for a match, 0 otherwise; normalize across selected ingredients.',
	'No ingredient craving or skipped.')});
for(const [id,q] of [['pantry_01','What ingredients do you have?']]) {
	add('pantry','suggestor',id,q,null,{weight:2,randomGroup:'pantry_wording',tags:['ingredient_availability'],suggestor:ingredientSuggestor('multi-select',30,
		'For each recipe, categoryPoints = 100 * matched distinct ingredients / total distinct ingredients. Return availableCount and totalCount as X of Y.',
		'Pantry not specified; do not penalize coverage.')});
}

// Add many small MCQ variations. The pool can supply adaptive follow-ups after a deck runs out.
const micro=[
	['effort','Would you rather chop or stir?','Chop a little','Mostly stir'],['craving','What’s the ideal first bite?','Something crispy','Something saucy'],['time','Pick the kitchen soundtrack:','Quick montage','Slow simmer'],['effort','How many pans may enter the chat?','One only','A couple are fine'],['hunger','Dinner should feel…','Light and bright','Deeply satisfying'],['craving','Pick a color for your plate:','Green and fresh','Golden and cozy'],['pantry','What should the recipe do?','Use the fridge bits','Give me a new craving'],['shopping','What’s the shopping mood?','No errands','A tiny detour is okay'],['occasion','Which sounds better?','Make once, eat twice','Just enough for now'],['novelty','How much surprise can tonight handle?','Keep it predictable','A fun curveball'],['drink_style','What would you sip alongside it?','Water or something simple','A proper fun drink'],['meal_style','How should the plate feel?','Fresh and colorful','Warm and comforting'],['craving','Would you like a little kick?','Keep it mild','Add some heat'],['meal_style','What’s the vibe: spoon or fingers?','Spoon-friendly','Handheld'],['occasion','Do we want leftovers?','No, just tonight','Yes, future-me says thanks'],['novelty','Should the recipe be familiar?','A reliable favorite','Something I haven’t tried'],['effort','How much cleanup can future-you handle?','Almost none','A few dishes'],['time','What should the meal prioritize?','Fast finish','Big flavor'],['craving','Choose a sauce destiny:','Dip it','Pour it over'],['shopping','Would you shop for one special ingredient?','Rather not','If it makes the dish'],['craving','What kind of comfort?','Crispy comfort','Soft and cozy'],['intent','What’s more appealing?','A full meal','A drink and a snack'],['effort','How much prep sounds okay?','Open and assemble','Some chopping is fine'],['novelty','A good dinner tonight is…','Simple and dependable','A little adventure'],['hunger','How hungry will you be after cooking?','Small appetite','Ready for a feast'],['drink_style','Should the drink match the meal?','Keep them separate','Pair the flavors'],['craving','What texture should win?','Silky','Crunchy'],['meal_style','Pick a dinner temperature:','Hot from the pan','Cool and refreshing'],['occasion','Are we cooking for now or later?','Eat right away','Make extra'],['shopping','Would a recipe with a few missing ingredients still work?','No missing items','A couple are okay'],
	['craving','Strawberries, chicken, or something else?','Strawberries','Chicken'],['craving','Noodles or potatoes?','Noodles','Potatoes'],['craving','Chocolate or citrus?','Chocolate','Citrus'],['craving','Mushrooms or tomatoes?','Mushrooms','Tomatoes'],['craving','Eggs or cheese?','Eggs','Cheese'],['craving','Mango or banana?','Mango','Banana'],['craving','Garlic or ginger?','Garlic','Ginger'],['craving','Rice or pasta?','Rice','Pasta'],['craving','Berries or stone fruit?','Berries','Stone fruit'],['craving','Avocado or cucumber?','Avocado','Cucumber']
];
micro.forEach(([cat,q,a,b],i)=>{ if (cat !== 'pantry') mcq(cat,`micro_${String(i+1).padStart(2,'0')}`,q,[[a,100,{preference:a}],[b,100,{preference:b}],['No preference',50,{}]],{randomGroup:`micro_${cat}`,weight:.6}); });

// Fresh optional prompts are dealt after a swipe deck needs more signal.
const extraPrompts = {
 craving:[['What are you actually craving?',['Chicken','Strawberries','Cheese','No idea'],[{ingredient:'chicken'},{ingredient:'strawberry'},{ingredient:'cheese'},{}]],['Sweet or salty?',['Sweet','Salty','Both','Neither'],[{sweet:100},{savory:100},{sweet:60,savory:60},{}]],['What would you eat right now?',['Noodles','Potatoes','Fruit','Anything'],[{ingredient:'noodles'},{ingredient:'potato'},{ingredientGroup:'fruit'},{}]],['Pick a flavor. No overthinking.',['Garlicky','Lemony','Spicy','Mild'],[{ingredient:'garlic'},{ingredient:'lemon'},{spice:80},{spice:0}]],['Which bite wins?',['Crunchy','Saucy','Soft','Cold'],[{crispy:100},{saucy:100},{soft:100},{cold:100}]],['One ingredient gets the spotlight.',['Mushrooms','Tomatoes','Eggs','Rice'],[{ingredient:'mushroom'},{ingredient:'tomato'},{ingredient:'egg'},{ingredient:'rice'}]]],
 shopping:[['Be honest: are we going to the store?',['Absolutely not','For one thing','Maybe','Sure'],[{maxMissing:0},{maxMissing:1},{maxMissing:3},{maxMissing:99}]],['The recipe needs two things. What now?',['Next card','Quick shop','Check substitutions','Maybe later'],[{maxMissing:0},{maxMissing:2},{substitutions:true},{defer:true}]]],
 meal_style:[['What sounds like dinner?',['Soup','Pasta','Rice','Something handheld'],[{format:'soup'},{format:'noodles'},{format:'rice'},{format:'handheld'}]],['How should we eat this?',['In a bowl','On a plate','In my hands','Surprise me'],[{format:'bowl'},{format:'plate'},{format:'handheld'},{}]]],
 drink_style:[['What are we sipping?',['Something fruity','Something fizzy','Something creamy','Water is fine'],[{fruity:100},{carbonated:100},{creamy:100},{simple:100}]],['Cold drink mood?',['Ice cold','Room temp','Warm instead','Either'],[{cold:100},{temperature:'ambient'},{warm:100},{}]]],
 effort:[['How much work is too much?',['Any work','A little chopping','A few steps','I can cook'],[{maxEffort:10},{maxEffort:35},{maxEffort:65},{maxEffort:100}]],['How many dishes can we handle?',['One','Two','A few','Ask future me'],[{cleanup:1},{cleanup:2},{cleanup:4},{cleanup:99}]]],
 time:[['When do you want to eat?',['Now-ish','Within 30 minutes','Within an hour','No rush'],[{maxPrepMinutes:15},{maxPrepMinutes:30},{maxPrepMinutes:60},{maxPrepMinutes:120}]],['Is there time to wait for the oven?',['Nope','Maybe','Yep','I have all evening'],[{maxPrepMinutes:15},{maxPrepMinutes:30},{maxPrepMinutes:60},{maxPrepMinutes:120}]]],
 hunger:[['What size meal are we talking?',['Tiny','Normal','Big','Absolutely enormous'],[{filling:20},{filling:50},{filling:80},{filling:100}]],['Would a snack solve this?',['Yes','Maybe','No, actual dinner','I am the snack'],[{filling:20},{filling:40},{filling:85},{filling:50}]]],
 novelty:[['Same old or something new?',['Comfort pick','Small twist','New recipe','Surprise me'],[{novelty:10},{novelty:40},{novelty:80},{novelty:100}]]],
 occasion:[['Who is eating?',['Just me','Two of us','The whole crew','Tomorrow me too'],[{servings:1},{servings:2},{servings:4},{leftovers:true}]]]
};
for(const [category,rows] of Object.entries(extraPrompts)) rows.forEach(([question,labels,tags],index)=>mcq(category,`fresh_${category}_${index+1}`,question,labels.map((label,i)=>[label,100,tags[i]]),{randomGroup:`fresh_${category}`,weight:1}));
const quickPairs = [
 ['craving','Chicken or fish?','Chicken','Fish'],['craving','Strawberries or mango?','Strawberries','Mango'],['craving','Cheese or chocolate?','Cheese','Chocolate'],['craving','Garlic or ginger in dinner?','Garlic','Ginger'],['craving','Rice or noodles?','Rice','Noodles'],['craving','Creamy or crispy?','Creamy','Crispy'],['craving','Fresh or cozy?','Fresh','Cozy'],['craving','Sweet or spicy?','Sweet','Spicy'],
 ['meal_style','Soup or sandwich?','Soup','Sandwich'],['meal_style','Pasta or rice?','Pasta','Rice'],['meal_style','Hot or chilled?','Hot','Chilled'],['meal_style','One big plate or little bites?','Big plate','Little bites'],
 ['drink_style','Bubbles or berries?','Bubbles','Berries'],['drink_style','Citrus or creamy?','Citrus','Creamy'],['drink_style','Tea or fruit?','Tea','Fruit'],['drink_style','Simple or fancy?','Simple','Fancy'],
 ['shopping','No shopping or one quick stop?','No shopping','Quick stop'],['shopping','Missing one item: shop or swipe?','Shop','Swipe'],['effort','Chop or skip?','Chop','Skip'],['effort','Pan or oven?','Pan','Oven'],['occasion','Leftovers or finish it tonight?','Leftovers','Tonight'],['novelty','Reliable or random?','Reliable','Random']
];
for(let round=1;round<=4;round++) quickPairs.forEach(([category,question,a,b],i)=>mcq(category,`quick_${round}_${i+1}`,round===1?question:`${question} ${['Pick one.','Gut answer.','No thinking.'][round-2]}`,[[a,100,{preference:a}],[b,100,{preference:b}],['Either',50,{}]],{randomGroup:`quick_${category}_${i}`,weight:.5}));

// More specific prompts create variety without repeating the same binary question.
const ingredientDuels = [
 ['Chicken','Turkey'],['Chicken','Tofu'],['Chicken','Lentils'],['Beef','Mushrooms'],['Fish','Shrimp'],['Eggs','Beans'],['Cheese','Avocado'],['Tomatoes','Peppers'],['Potatoes','Sweet potatoes'],['Rice','Couscous'],['Pasta','Bread'],['Noodles','Dumplings'],['Spinach','Broccoli'],['Carrots','Pumpkin'],['Corn','Peas'],['Cucumber','Lettuce'],['Onion','Garlic'],['Ginger','Chili'],['Lemon','Lime'],['Coconut','Vanilla'],['Chocolate','Caramel'],['Strawberries','Blueberries'],['Raspberries','Mango'],['Banana','Pineapple'],['Apple','Pear'],['Peach','Watermelon'],['Orange','Grapefruit'],['Mint','Basil'],['Cinnamon','Cardamom'],['Honey','Maple syrup'],['Yogurt','Milk'],['Cream','Coconut milk'],['Peanut butter','Almonds'],['Chickpeas','Black beans'],['Salmon','Tuna'],['Mushrooms','Eggplant'],['Zucchini','Cauliflower'],['Avocado','Hummus'],['Oats','Granola'],['Dates','Figs'],['Pomegranate','Cherries'],['Passion fruit','Kiwi'],['Papaya','Guava'],['Lamb','Chicken'],['Crab','Prawns'],['Paneer','Tofu'],['Feta','Mozzarella'],['Tomato','Coconut'],['Saffron','Turmeric'],['Peanuts','Cashews'],['Sesame','Sunflower seeds'],['Rice noodles','Egg noodles'],['Pita','Tortilla'],['Black pepper','Chili flakes'],['Coriander','Parsley'],['Pineapple','Coconut'],['Coffee','Chocolate'],['Tea','Lemon'],['Strawberries','Cream'],['Mango','Lime']
];
const duelOpeners = ['Which ingredient sounds better?','Which one would you pick?','What would you eat first?','Which belongs in tonight’s recipe?'];
ingredientDuels.forEach(([a,b],i)=>mcq('craving',`ingredient_duel_${i+1}`,`${duelOpeners[i%duelOpeners.length]} ${a} or ${b}?`,[[a,100,{ingredient:a.toLowerCase()}],[b,100,{ingredient:b.toLowerCase()}],['Neither',50,{}]],{randomGroup:`ingredient_duel_${i}`,weight:1}));
const scenarioPrompts = {
 hunger:[['Would a side dish be enough?','Yes, tiny appetite','No, full meal',{filling:20},{filling:85}],['Would you still want dessert after dinner?','Probably','Not a chance',{filling:45},{filling:90}],['How much food feels right?','One small plate','Seconds, please',{filling:35},{filling:90}],['Do you need food before anything else?','Immediately','I can wait',{urgency:100},{urgency:20}],['Would a drink and snack satisfy you?','Yep','I need a meal',{filling:25},{filling:85}]],
 time:[['Can dinner spend time in the oven?','No waiting','That works',{maxPrepMinutes:20},{maxPrepMinutes:60}],['Would you prep something ahead?','Absolutely not','Sure',{maxPrepMinutes:20},{maxPrepMinutes:90}],['Can a recipe simmer?','Keep it quick','Let it simmer',{maxPrepMinutes:20},{maxPrepMinutes:90}],['Is chopping time available?','Barely','A bit',{maxPrepMinutes:20},{maxPrepMinutes:50}],['Could you wait for rice to cook?','Nope','Yep',{maxPrepMinutes:15},{maxPrepMinutes:40}]],
 effort:[['Would you turn on the oven?','Too much','Sure',{maxEffort:15},{maxEffort:60}],['Can you handle a cutting board?','Not today','Yes',{maxEffort:15},{maxEffort:55}],['Would you wash a blender?','Hard pass','Fine',{cleanup:10},{cleanup:60}],['Can a recipe have multiple steps?','Three max','I can follow along',{maxEffort:20},{maxEffort:75}],['How do you feel about peeling?','Please no','I can peel',{maxEffort:20},{maxEffort:55}]],
 shopping:[['What if the perfect recipe needs three things?','Keep scrolling','I’ll shop',{maxMissing:0},{maxMissing:3}],['Would one missing spice stop you?','Yes','No',{maxMissing:0},{maxMissing:1}],['Would you buy fresh produce for this?','No trip','Worth it',{maxMissing:0},{maxMissing:4}],['Do you want pantry-only cards first?','Yes','Mix them up',{maxMissing:0},{maxMissing:5}],['Would you shop tomorrow for a great idea?','No','Save it',{maxMissing:0},{defer:true}]],
 meal_style:[['What sounds easier to eat?','A bowl','A wrap',{format:'bowl'},{format:'handheld'}],['What belongs on the plate?','Something saucy','Something crisp',{saucy:100},{crispy:100}],['Would a soup make sense tonight?','Yes','Not feeling soup',{format:'soup'},{avoidFormat:'soup'}],['Should dinner be shareable?','Yes','Individual plates',{sharing:true},{sharing:false}],['How do you feel about leftovers?','Love them','No leftovers',{leftovers:true},{leftovers:false}]],
 drink_style:[['Would a smoothie hit the spot?','Yes','Not today',{format:'smoothie'},{avoidFormat:'smoothie'}],['Does the drink need ice?','Lots','None',{cold:100},{cold:0}],['Would you squeeze citrus?','Sure','Skip it',{citrus:100},{citrus:0}],['Is a hot drink welcome?','Yes','Cold only',{warm:100},{cold:100}],['Should the drink feel like dessert?','Yes','Keep it light',{sweetness:90},{sweetness:25}]],
 occasion:[['Are we sharing one dish?','Yes','Separate plates',{sharing:true},{sharing:false}],['Should this feel special?','A little','Keep it casual',{celebration:70},{casual:100}],['Would tomorrow-you want leftovers?','Absolutely','No thanks',{leftovers:true},{leftovers:false}],['Is this for a movie night?','Yes','Just dinner',{snackable:100},{snackable:20}],['Who gets first pick?','Me','Everyone',{servings:1},{servings:4}]],
 novelty:[['Would you try an unfamiliar ingredient?','Yes','Keep it familiar',{novelty:85},{novelty:10}],['Do you want a safe bet?','Please','Surprise me',{novelty:10},{novelty:90}],['Should the next card surprise you?','Yes','Stay close',{novelty:90},{novelty:30}],['Want a cuisine you rarely cook?','Yes','Maybe later',{novelty:85},{novelty:20}],['Would you repeat a favorite?','Happily','Something new',{novelty:10},{novelty:85}]],

 diet:[['Should meat be on the menu?','Yes','No',{meatAllowed:true},{meatAllowed:false}],['Are dairy ingredients okay?','Yes','Skip dairy',{dairyAllowed:true},{avoid:['dairy']}],['Should we avoid seafood?','Yes','No',{avoid:['seafood']},{seafoodAllowed:true}],['Do you want a plant-based pick?','Yes','No preference',{dietaryFilter:'plant'},{dietaryFilter:null}],['Any nut ingredients to avoid?','Yes','No',{avoid:['nuts']},{nutsAllowed:true}]]
};
for(const [category,rows] of Object.entries(scenarioPrompts)) rows.forEach(([question,a,b,aTags,bTags],i)=>mcq(category,`scenario_${category}_${i+1}`,question,[[a,100,aTags],[b,100,bTags],['Skip this',50,{}]],{randomGroup:`scenario_${category}_${i}`,weight:1}));
const flavorSets = [
 ['What should stand out?',['Herbs','Citrus','Garlic','Chili'],[{herby:100},{citrus:100},{ingredient:'garlic'},{spice:80}]],
 ['Pick a sweet flavor.',['Berry','Chocolate','Vanilla','Caramel'],[{berry:100},{ingredient:'chocolate'},{ingredient:'vanilla'},{ingredient:'caramel'}]],
 ['Which fresh flavor wins?',['Mint','Lemon','Cucumber','Basil'],[{ingredient:'mint'},{ingredient:'lemon'},{ingredient:'cucumber'},{ingredient:'basil'}]],
 ['Pick your comfort base.',['Pasta','Rice','Potatoes','Bread'],[{ingredient:'pasta'},{ingredient:'rice'},{ingredient:'potato'},{ingredient:'bread'}]],
 ['Which fruit sounds best?',['Strawberries','Mango','Pineapple','Banana'],[{ingredient:'strawberry'},{ingredient:'mango'},{ingredient:'pineapple'},{ingredient:'banana'}]],
 ['What should be creamy?',['Sauce','Soup','Drink','Nothing'],[{creamySauce:true},{creamySoup:true},{creamyDrink:true},{creamy:0}]],
 ['Pick a little crunch.',['Nuts','Croutons','Crispy potatoes','Fresh veg'],[{ingredientGroup:'nuts'},{ingredient:'crouton'},{ingredient:'potato'},{ingredientGroup:'vegetable'}]],
 ['Which sauce sounds right?',['Tomato','Yogurt','Chili','Herb'],[{ingredient:'tomato'},{ingredient:'yogurt'},{ingredient:'chili'},{herby:100}]],
 ['Pick a warm spice.',['Cinnamon','Cumin','Ginger','Cardamom'],[{ingredient:'cinnamon'},{ingredient:'cumin'},{ingredient:'ginger'},{ingredient:'cardamom'}]],
 ['What should the first sip taste like?',['Citrus','Berry','Tea','Coffee'],[{citrus:100},{berry:100},{ingredient:'tea'},{ingredient:'coffee'}]]
];
flavorSets.forEach(([question,labels,tags],i)=>mcq(i===9?'drink_style':'craving',`flavor_set_${i+1}`,question,labels.map((label,index)=>[label,100,tags[index]]),{randomGroup:`flavor_set_${i}`,weight:1}));

const choicePrompts = {
 craving:[
 ['What sounds better on toast?','Avocado','Eggs'],['Which would you add to a bowl?','Chickpeas','Chicken'],['Pick a soup ingredient.','Tomato','Pumpkin'],['What belongs in a smoothie?','Strawberries','Banana'],['What goes with rice?','Curry','Grilled vegetables'],['Pick a pasta mood.','Tomato sauce','Cream sauce'],['Which topping wins?','Fresh herbs','Crispy onions'],['What should dessert feature?','Chocolate','Fruit'],['Which flavor feels brighter?','Lime','Mint'],['What sounds richer?','Coconut','Cream'],['Pick a savory bite.','Garlic bread','Roasted potatoes'],['What would you snack on?','Cheese','Nuts'],['What belongs in a salad?','Cucumber','Avocado'],['Which sounds better roasted?','Cauliflower','Carrots'],['Pick a sweet topping.','Honey','Berries'],['Which fruit would you buy?','Peaches','Cherries'],['What should be spicy?','Noodles','Soup'],['What needs crunch?','Salad','Sandwich'],['Pick a breakfast-for-dinner idea.','Eggs','Pancakes'],['What would you put in a wrap?','Chicken','Falafel'],['Which herb sounds good?','Basil','Coriander'],['Which vegetable sounds less boring?','Broccoli','Zucchini'],['What is calling you?','Dumplings','Pasta'],['Which citrus wins?','Orange','Lemon'],['Pick a cold treat.','Fruit','Yogurt'],['Which sounds more filling?','Beans','Potatoes'],['What would you dip?','Bread','Vegetables'],['Pick a comfort ingredient.','Cheese','Rice'],['What belongs in a curry?','Chickpeas','Chicken'],['Which sweetness feels right?','Caramel','Chocolate']
 ],
 meal_style:[['Tonight’s format?','Big bowl','Small plates'],['Which feels easier?','Sheet pan','Stovetop'],['What should be the base?','Rice','Greens'],['Would you eat soup tonight?','Absolutely','Next card'],['Which dinner is more fun?','Build-your-own','One finished plate'],['Pick the utensil.','Spoon','Fork'],['Would you eat a cold meal?','Yes','Warm only'],['Which feels more filling?','Stew','Salad'],['What should dinner look like?','Colorful','Cozy'],['Which meal takes less thought?','Wrap','Bowl'],['Would you share a platter?','Yes','My own plate'],['What sounds better?','One pot','A few small dishes'],['Pick the bite size.','Handheld','Forkful'],['Should this have sauce?','Lots','A little'],['Do you want something baked?','Yes','No'],['How about breakfast for dinner?','Yes','Not tonight'],['Would you make a sandwich?','Yes','Next idea'],['Pick a starch.','Pasta','Potatoes'],['What should dinner include?','Vegetables','Protein'],['Which serving style wins?','Straight from the pan','Plated nicely']],
 drink_style:[['What sounds better over ice?','Citrus','Berry'],['Would you use a blender?','Sure','No thanks'],['Pick a drink texture.','Smooth','Fizzy'],['What goes in the glass?','Fruit','Tea'],['Should the drink be sweet?','A little','Very'],['Do you want something creamy?','Yes','No'],['Would a mocktail be fun?','Yes','Keep it simple'],['What sounds more refreshing?','Mint','Lemon'],['Pick a drink temperature.','Ice cold','Warm'],['Could this be dessert?','Yes','Just a drink'],['Which drink sounds easier?','Pour and stir','Blend it'],['Pick a garnish.','Fruit','Herbs'],['Which glass sounds right?','Tall glass','Mug'],['What sounds brighter?','Lime','Pineapple'],['Do you want bubbles?','Yes','No'],['Would you brew something?','Sure','Too much effort'],['What sounds cozier?','Tea','Cocoa'],['Which is more fun?','Smoothie','Spritzer'],['Should it match dinner?','Yes','No pressure'],['One more drink clue?','Fruity','Creamy']],
 shopping:[['Would you buy a fresh herb?','Yes','Skip it'],['One missing sauce: worth it?','Yes','No'],['Would you stop for fruit?','Yes','Not tonight'],['Do pantry ingredients come first?','Always','Not necessarily'],['Could a substitute work?','Yes','I want the real thing'],['Missing three ingredients?','Shop','Swipe'],['Would you buy a protein?','Yes','Use what we have'],['Can we save a shopping idea?','Yes','Only cook now'],['Would a quick store trip be okay?','Yes','No'],['What matters more?','No shopping','Best match']],
 effort:[['Would you mince garlic?','Fine','Too much'],['Would you peel potatoes?','Sure','Please no'],['Can you wash a pan?','One pan','Avoid pans'],['Would you follow five steps?','Yes','Three max'],['Would you grate cheese?','Yes','Pre-shredded, please'],['Can you wait by the stove?','Sure','Let the oven work'],['How about assembly only?','Perfect','I can cook'],['Would you chop an onion?','Okay','Absolutely not'],['Can you marinate something?','Yes','No waiting'],['Could you stir a sauce?','Yes','Keep it simple']],
 time:[['Can dinner take 20 minutes?','Yes','Less'],['Can dinner take 45 minutes?','Yes','Too long'],['Do you have time to preheat?','Yes','No'],['Would you wait for a pot to boil?','Sure','Need food now'],['Can something chill first?','Yes','Skip waiting'],['Are leftovers already ready?','Yes','No'],['Would you shop before cooking?','Maybe','No time'],['Is tonight a slow-cook night?','Yes','Definitely not'],['How soon do we eat?','Very soon','Whenever'],['Can prep happen while something cooks?','Yes','Keep it simple']],
 hunger:[['Would a small bowl do it?','Yes','No'],['Would you eat two servings?','Maybe','One is enough'],['Do you need a proper main?','Yes','A snack works'],['Is this snack o’clock?','Yes','Dinner o’clock'],['Would a drink fill the gap?','Yes','I need food']],
 occasion:[['Do we need enough for two?','Yes','Just me'],['Should this reheat well?','Yes','Not important'],['Would you eat this tomorrow?','Yes','Probably not'],['Is tonight a date night?','Yes','Regular dinner'],['Are we feeding guests?','Yes','No']],
 novelty:[['Would you try a new spice?','Yes','Familiar flavors'],['Want a recipe you can improvise?','Yes','Follow the steps'],['Should the next card be unexpected?','Yes','Keep it safe'],['Would you try a new drink?','Yes','Known favorite'],['How about a cuisine you rarely make?','Yes','Maybe later']]
};
for(const [category,rows] of Object.entries(choicePrompts)) rows.forEach(([question,a,b],index)=>mcq(category,`choice_${category}_${index+1}`,question,[[a,100,{preference:a}],[b,100,{preference:b}],['Neither',50,{}]],{randomGroup:`choice_${category}_${index}`,weight:.75}));
const finalEight = [
 ['craving','What would you happily eat twice?','Curry','Pasta'],
 ['craving','Pick the better midnight snack.','Toast','Fruit'],
 ['meal_style','Would you rather assemble or cook?','Assemble','Cook'],
 ['drink_style','What sounds better after dinner?','Tea','Smoothie'],
 ['shopping','Would you buy one fancy topping?','Sure','Keep it simple'],
 ['effort','Could you make a dressing?','Yes','Bottled is fine'],
 ['occasion','Should dinner feel like a treat?','Yes','Everyday food'],
 ['novelty','Would you try a new recipe tonight?','Yes','Save it for later']
];
finalEight.forEach(([category,question,a,b],i)=>mcq(category,`final_${i+1}`,question,[[a,100,{preference:a}],[b,100,{preference:b}],['Either',50,{}]],{randomGroup:`final_${category}_${i}`,weight:.75}));

// Variants share one question ID, answers, and scoring. The UI may display any one wording.
for (const [category, group] of Object.entries(categories)) {
	for (const question of group.questions) {
		const base = question.question.replace(/[?.:]$/, '');
		const variants = category === 'intent'
			? ['What do you feel like making?', 'Food, drink, or both?', 'What sounds good right now?']
			: category === 'pantry'
				? ['What ingredients do you have?', 'What’s in the kitchen?', 'What can we use without shopping?']
				: category === 'craving' && question.type === 'suggestor'
					? ['Any ingredient you’re craving?', 'What ingredient sounds good?', 'Is there something you really want to eat?']
					: [base + '?', `Quick one: ${base.charAt(0).toLowerCase()}${base.slice(1)}?`, `Gut feeling: ${base.charAt(0).toLowerCase()}${base.slice(1)}?`];
		question.variations = [...new Set([question.question, ...variants])];
	}
}

const result={
	questionSelection:{mode:'adaptive-random',defaultQuestionsPerRound:{min:3,max:7},avoidRepeatingWithinRound:true,avoidRecentlySeenAcrossRounds:true,
		selectAtMostOnePerRandomGroup:true,alwaysAskCategories:['intent'],alwaysOfferCategories:['craving','pantry'],
		conditionalCategories:{meal_style:'meal intent score > 0',drink_style:'drink intent score > 0'},
		branching:'When Yay/Nay deck is exhausted, ask unanswered high-information questions for weak or tied category scores, then re-rank unseen eligible recipes.'},
	scoring:{categoryScorePercent:'Round(100 * sum(answer.categoryPoints * question.weight) / sum(100 * question.weight)) over answered applicable questions.',
		questionScoreRange:[0,100],unansweredOrNull:'Exclude from category denominator; neutral, not dislike.',
		recipeFitPercent:'Weighted compatibility across applicable category scores, plus per-recipe ingredient and attribute match.',
		ingredientAvailability:{availableCount:'distinct normalized recipe ingredients matched by pantry',totalCount:'distinct normalized ingredients for recipe',display:'X of Y ingredients available',percentage:'100 * availableCount / totalCount'},
		swipeSignal:{yay:'Boost this recipe and similar attributes for this round; do not alter global category score.',nay:'Suppress this recipe and near-duplicates for this round; do not penalize unrelated category scores.',skip:'No score change.'},
		categoryScoreKeys:Object.keys(categories),answerValueMayBeNull:true},
	resultDeck:{cardActions:['yay','nay','skip'],showIngredientCoverage:true,showMissingIngredientCount:true,showMatchReasons:true,
		whenDeckEmpty:'Ask an adaptive follow-up from a low-confidence category and deal a fresh set of unseen eligible recipes.'},
	categories
};
await writeFile(new URL('static/data/quiz-question-bank.json',root),JSON.stringify(result,null,2)+'\n');
console.log(`Wrote ${Object.values(categories).reduce((n,c)=>n+c.questions.length,0)} questions.`);
