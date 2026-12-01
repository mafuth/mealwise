# Cookbook

Recipe discovery app with read-only ingredient price searches across STO eStore, Villa Mart,
Ihsaan Fihaara, and Euro Store.

## Run locally

```sh
pnpm install
pnpm dev
```

Search all configured store catalogs for an ingredient with:

```text
GET /api/prices/ingredients?ingredient=rice
```

Query one store through the same extractor registry with:

```text
GET /api/prices/stores/villa-mart?ingredient=rice
```

Available store IDs are `sto-estore`, `villa-mart`, `ihsaan-fihaara`, and `euro-store`.

## Recipe API

List and filter recipes with `GET /api/recipes`. Supported query parameters are `search`, `category`, `subcategory`, `country`, `tag`, `ingredient`, `haram`, `limit`, and `offset`. Results include pagination metadata.

Fetch one recipe and its ingredients with `GET /api/recipes/{id}`.

Suggest recipes from available ingredients with `POST /api/recipes/suggest`:

```json
{
  "ingredients": ["rice", "onion", "garlic"],
  "category": "meal",
  "minMatches": 1,
  "limit": 20,
  "offset": 0
}
```

The result is an array ordered from lowest to highest listed MVR price. Each item includes its store, product name, price, stock status, image URL, selling unit, product link, link type, and `checkedAt` time. Products without an item-specific route link to the store's search page or storefront and identify that fallback with `productLinkType`.

Every request reaches the store sources again; the app and API responses do not cache live stock or prices. STO eStore uses its Supermart listing route (`site=S001`) with the AJAX header used by its storefront. That route returns HTML rather than JSON, so its extractor parses product cards. The other extractors use the stores' catalog APIs/feeds. None of the extractors submits cart or order requests.

## Self-host on a home lab

The app uses SvelteKit's Node adapter and can run as a Docker Compose service:

```sh
docker compose up -d --build
```

The app listens on port `3000`. Set `COOKBOOK_PORT` in the shell or a `.env` file to change the host-side port, for example `COOKBOOK_PORT=8080`.

To run without Docker:

```sh
pnpm build
pnpm start
```
