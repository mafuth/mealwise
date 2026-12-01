import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const node = process.execPath;
const commands = [
	{ script: 'export-meals.ts', args: [] },
	{ script: 'export-lonumedhu-recipes.ts', args: ['--refresh-details'] },
	{ script: 'build-recipe-datasets.ts', args: [] }
];

	for (const { script, args } of commands) {
	console.log(`\nRunning ${script}...`);
	const code = await new Promise<number>((done) => {
		const child = spawn(node, ['--experimental-strip-types', resolve(projectRoot, 'scripts', script), ...args], {
			cwd: projectRoot,
			stdio: 'inherit',
			shell: false
		});
		child.once('error', (error) => {
			console.error(`Could not start ${script}: ${error.message}`);
			done(1);
		});
		child.once('exit', (exitCode) => done(exitCode ?? 1));
	});
	if (code !== 0) {
		process.exitCode = code;
		break;
	}
}
