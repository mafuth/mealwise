import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectAccessibleMeals } from '../src/lib/mealdb.ts';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = resolve(projectRoot, 'raw/themealdb-meals.json');

const collection = await collectAccessibleMeals({
	delayMs: 100,
	onProgress(progress) {
		const suffix = progress.total ? ` ${progress.completed}/${progress.total}` : '';
		process.stdout.write(`\r${progress.phase === 'discover' ? 'Searching letters' : 'Fetching recipes'}${suffix}   `);
		if (progress.phase === 'fetch' && progress.completed === progress.total) process.stdout.write('\n');
	}
});

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(collection, null, 2)}\n`, 'utf8');

console.log(`Saved ${collection.coverage.fetched}/${collection.coverage.discovered} recipes to ${outputPath}`);
if (collection.coverage.failedLookups.length) {
	console.warn(`${collection.coverage.failedLookups.length} recipe lookups failed. Rerun the export to retry them.`);
}
