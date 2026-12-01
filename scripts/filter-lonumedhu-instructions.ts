/** Remove site navigation and promotions that Lonumedhu places after recipe methods. */
export function filterLonumedhuInstructions(instructions: string[]): string[] {
	const relatedLinks = /^you might also (?:be interested in|like)\s*:/i;
	const promotion = /^(?:\*?\s*silver quest\b|hulhumale'? outlet\b|contact number\s*:|click here to watch the video recipe\.?$|looking for more .+recipes\?|\*?we have a newer .+ recipe .+ click here|note:\s*(?:how about making|enjoy\b|want more\b|looking for\b|speaking about\b|if you (?:are looking for|can['’]t find)\b|you might want to check out))/i;
	const linkPrompt = /\b(?:click here|have a look at our (?:collection|recipe)|check out our recipe|try our .+ recipe)\b/i;
	const cleaned: string[] = [];

	for (const raw of instructions) {
		const instruction = raw.trim();
		if (relatedLinks.test(instruction)) break;
		if (!instruction || promotion.test(instruction) || linkPrompt.test(instruction)) continue;
		cleaned.push(instruction);
	}

	return cleaned;
}
