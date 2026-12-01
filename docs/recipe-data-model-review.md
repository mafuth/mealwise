# Recipe Data Model: Schema Review Target

## Purpose

Decide which fields from the current MealDB and CocktailDB JSON exports should be represented in the relational recipe and ingredient tables. This is a schema review target, not a finalized migration.

## Proposed recipe record

The initial proposal is a recipe table with an auto-incrementing primary key and: title, top-level category (`drink` or `meal`), subcategory (a kind of drink or meal), country, instructions, tags, thumbnail, tutorial video, haram boolean, and glass type (nullable for meals).

The initial proposal is an ingredient table linked to a recipe, with ingredient name, measure, and unit. Each ingredient row belongs to one recipe; a recipe can have multiple ingredient rows.

## Source datasets to inspect

Reviewers must inspect both complete raw files, not only this summary:

- `static/data/themealdb-meals.json` — 793 meal records in this export.
- `static/data/thecocktaildb-drinks.json` — 628 drink records in this export.

Both are collection envelopes containing source and coverage metadata plus the records array (`meals` or `drinks`). Recipe IDs from those sources are external source identifiers, not the proposed local auto-increment key.

### Meal record fields

- Identity and naming: `idMeal`, `strMeal`, `strMealAlternate`
- Classification and place: `strCategory`, `strArea`, `strCountry`
- Content and media: `strInstructions`, `strMealThumb`, `strYoutube`, `strSource`, `strImageSource`
- Metadata: `strTags`, `strCreativeCommonsConfirmed`, `dateModified`
- Ingredients: `strIngredient1` through `strIngredient20`, paired by slot with `strMeasure1` through `strMeasure20`

### Drink record fields

- Identity and naming: `idDrink`, `strDrink`, `strDrinkAlternate`
- Classification and serving: `strCategory`, `strAlcoholic`, `strIBA`, `strGlass`
- Content and media: `strInstructions`, `strVideo`, `strDrinkThumb`, `strImageSource`, `strImageAttribution`
- Metadata: `strTags`, `strCreativeCommonsConfirmed`, `dateModified`
- Localized instructions: `strInstructionsDE`, `strInstructionsES`, `strInstructionsFR`, `strInstructionsIT`, `strInstructionsZH-HANS`, `strInstructionsZH-HANT`
- Ingredients: `strIngredient1` through `strIngredient15`, paired by slot with `strMeasure1` through `strMeasure15`

## Review questions

1. Which source fields are important to preserve for display, search, attribution, updates, or provenance, and which can be omitted?
2. Should source IDs and source/provider identity be stored alongside the local auto-increment ID to support re-imports and deduplication?
3. How should the model distinguish top-level `drink`/`meal` from source `strCategory`, and preserve `strArea` separately from `strCountry`?
4. Are tags, alternate names, and localized instructions better represented as related rows or structured fields?
5. Source measures are free-form strings, not reliably split into amount and unit (examples include `1 3/4 shot`, `400g`, and `1 finely sliced`). What raw and parsed representation should be kept?
6. What should happen when an ingredient name is present but its measure is blank, or vice versa? Preserve ingredient ordering from numbered source slots.
7. The source exports do not contain halal/haram assessments. Should the requested `haram` property allow an unknown value, and should the assessment include reviewer/source and status metadata?
8. Are recipe timestamps, source URLs, image credits/license confirmation, and other provenance needed?
9. Which additional recipe fields are important enough to include now (for example servings, preparation/cook time, description, or difficulty), given whether the source data actually supplies them?
10. Identify any data quality, nullability, enum, or relational constraints that the proposed schema should specify.

## Known interpretation constraints

- `strCategory` differs in meaning by dataset. In the current sample export, the meal category is `Pork`, while the drink category is `Cocktail`; do not assume it is the same taxonomy as the app's top-level `meal`/`drink` discriminator.
- Meal records contain both `strArea` and `strCountry`; preserve their distinct source semantics unless evidence supports consolidation.
- Ingredients and measures occupy parallel numbered slots. Empty strings and nulls are used for unused slots, and measures are not consistently decomposable into a numeric amount and a unit.
- No field in either dataset provides a halal/haram assessment.
- The exports are described by their collection envelopes as discoverable records from free API routes, not necessarily complete provider catalogs.
