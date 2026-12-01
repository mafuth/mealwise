# Mealwise

Mealwise helps you find something to cook, compare ingredient prices, and keep track of what you need to buy. Browse meals and drinks, answer a short set of preference questions, explore recipe matches, and build a shopping list from a recipe.

The app is built with SvelteKit, Svelte 5, TypeScript, Tailwind CSS, and shadcn-svelte. It runs on the SvelteKit Node adapter and can be hosted with Docker Compose.

## Features

- Browse meal and drink recipes by category and subcategory.
- Search and filter the local recipe catalog by text, country, tags, ingredients, and dietary status.
- Get recipe suggestions based on ingredients you have.
- Use the guided **Suggest** flow to describe your mood, pantry, and preferences, swipe through ideas, and view ranked matches.
- Review recipe details and preparation steps, start cooking, and build a shopping list.
- Compare ingredient products across supported Maldives retailers.
- Use the responsive interface with light and dark themes and the Mealwise mascot.

## Requirements

- Node.js with support for `--experimental-strip-types` (Node 22.6 or newer is recommended for the data scripts).
- pnpm. The repository declares pnpm `12.9.0` in `package.json`.

## Run locally

```sh
pnpm install
pnpm dev
```

Open the local URL printed by Vite. For a production build:

```sh
pnpm build
pnpm start
```

`pnpm preview` serves the built app using Vite's preview server.

## Docker deployment

Build and start the app with Docker Compose:

```sh
docker compose up -d --build
```

The container listens on port `3000`. Set `COOKBOOK_PORT` to change the host port, for example:

```sh
COOKBOOK_PORT=8080 docker compose up -d --build
```

To stop the service, run `docker compose down`.

## Recipe data

The application reads its catalog from the tracked JSON datasets in `static/data/`:

- `meals.json`
- `drinks.json`
- `quiz-question-bank.json` for the guided suggestion flow

At runtime, the server loads the meal and drink datasets, combines their recipes and ingredients, filters disallowed entries, and normalizes preparation steps when needed. The recipe catalog is loaded once per server process and reused for page loads and API requests. Recipe discovery does not require a live upstream recipe API.

Raw and intermediate source data lives in `raw/`. The `scripts/` directory contains the dataset export and build utilities. Useful commands include:

| Command | Purpose |
| --- | --- |
| `pnpm data:build` | Build the static recipe datasets from the available raw inputs. |
| `pnpm export:meals` | Export the meal dataset. |
| `pnpm export:meals:all` | Export the full meal dataset. |
| `pnpm export:meals:expand` | Expand the meal dataset. |
| `pnpm export:drinks` | Export the drink dataset. |
| `pnpm export:lonumedhu` | Export Lonumedhu recipes. |

The export scripts may access external recipe sources. Review the relevant script before running it if you need to understand its source or network behavior.

## API

All endpoints are served by the Mealwise app.

### List recipes

```http
GET /api/recipes
```

Supported query parameters:

| Parameter | Description |
| --- | --- |
| `search` | Search recipe text. |
| `category` | `meal` or `drink`. |
| `subcategory` | Filter by subcategory. |
| `country` | Filter by recipe country. |
| `tag` | Filter by tag. |
| `ingredient` | Filter by ingredient name. |
| `haram` | `true` or `false`. |
| `limit` | Page size, from 1 to 200 (default 50). |
| `offset` | Number of matching recipes to skip (default 0). |

Example:

```http
GET /api/recipes?category=meal&search=rice&limit=20&offset=0
```

The response contains `items`, `total`, `limit`, and `offset`.

### Get one recipe

```http
GET /api/recipes/{id}
```

Returns the recipe and its ingredient data, or a not-found response when the ID is unknown.

### Suggest recipes by ingredients

```http
POST /api/recipes/suggest
Content-Type: application/json
```

Example body:

```json
{
  "ingredients": ["rice", "onion", "garlic"],
  "category": "meal",
  "minMatches": 1,
  "limit": 20,
  "offset": 0
}
```

`ingredients` is required and accepts 1–100 non-empty strings. Optional filters include `category`, `subcategory`, `country`, `tag`, and `haram`. `minMatches` defaults to 1. The response uses the same pagination fields as the recipe listing endpoint.

### Search ingredient prices

```http
GET /api/prices/ingredients?ingredient=rice
```

Searches all configured store catalogs for the requested ingredient. Each result describes a product, store, price in MVR, stock status, product image, selling unit, product link, and lookup time where available.

### Search one store

```http
GET /api/prices/stores/{store}?ingredient=rice
```

Supported store IDs are `sto-estore`, `villa-mart`, `ihsaan-fihaara`, and `euro-store`.

Price searches query the store sources when requested; the app does not cache live stock or prices. Some store products do not have item-specific links, in which case the result links to a store search page or storefront and marks the fallback link type. The extractors are read-only and do not submit carts or orders. Store sites and APIs can change, and a failed upstream source may limit price results.

## Development commands

```sh
pnpm check         # Sync SvelteKit types and run svelte-check
pnpm check:watch   # Run svelte-check in watch mode
pnpm build         # Create the production build
```

## Project layout

```text
src/routes/       SvelteKit pages and server API routes
src/lib/           Recipe, quiz, price, and reusable UI code
static/data/       Runtime recipe and quiz datasets
static/            Public images, logos, mascot sheets, and web assets
raw/               Raw recipe source data
scripts/           Data export and dataset generation utilities
```

## Branding and mascot assets

Mealwise uses warm cream, herb green, charcoal, soft sage, and restrained coral accents. Logo and favicon variants are in `static/`. The canonical mascot turnaround is `static/mealwise-mascot-reference.png`; animation sheets live in `static/spritesheets/` and are displayed through the reusable `Mascot.svelte` component.

## License

No license file is currently included. Contact the project owner before redistributing this repository or its recipe and image assets.
