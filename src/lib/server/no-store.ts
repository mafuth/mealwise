export function jsonNoStore(data: unknown, init: ResponseInit = {}): Response {
	const headers = new Headers(init.headers);
	headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
	headers.set('Pragma', 'no-cache');
	headers.set('Expires', '0');

	return Response.json(data, { ...init, headers });
}
