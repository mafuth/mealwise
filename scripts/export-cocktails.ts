import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectAccessibleCocktails } from '../src/lib/cocktaildb.ts';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = resolve(projectRoot, 'raw/thecocktaildb-drinks.json');

const collection = await collectAccessibleCocktails({
	delayMs: 250,
	onProgress(progress) {
		const phase = progress.phase === 'discover' ? 'Discovering drinks' : 'Fetching full recipes';
		process.stdout.write(`\r${phase} ${progress.completed}/${progress.total}   `);
		if (progress.phase === 'fetch' && progress.completed === progress.total) process.stdout.write('\n');
	}
});

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(collection, null, 2)}\n`, 'utf8');

console.log(
	`Saved ${collection.coverage.fetched}/${collection.coverage.discovered} drinks to ${outputPath}; ${collection.coverage.filterErrors.length} filter errors, ${collection.coverage.failedLookups.length} lookup errors.`
);
