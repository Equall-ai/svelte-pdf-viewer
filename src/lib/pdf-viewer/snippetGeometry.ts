// Map top-origin visual percentages to one PDF crop and its highlight.
import type { NormalizedBoundingBox } from '$lib/pdf-viewer/BoundingBoxLayer.js';
import type { PageDimensions } from '$lib/pdf-viewer/context.js';
export type PdfSnippetRegion = Pick<
	NormalizedBoundingBox,
	'page' | 'x_min' | 'x_max' | 'y_min' | 'y_max'
>;
export function snippetGeometry(
	page: PageDimensions,
	box: Omit<PdfSnippetRegion, 'page'>,
	width: number,
	padding = 24,
	dpr = 1
) {
	if (
		![
			page.width,
			page.height,
			width,
			padding,
			dpr,
			box.x_min,
			box.x_max,
			box.y_min,
			box.y_max
		].every(Number.isFinite) ||
		page.width <= 0 ||
		page.height <= 0 ||
		width <= 0 ||
		dpr <= 0
	)
		throw new Error('Invalid PDF snippet geometry.');
	const clamp = (n: number) => Math.max(0, Math.min(100, n));
	const left = clamp(box.x_min),
		right = clamp(box.x_max);
	const start = (clamp(box.y_min) * page.height) / 100,
		end = (clamp(box.y_max) * page.height) / 100;
	if (right <= left || end <= start)
		throw new Error('PDF snippet bounds must have a positive area.');
	const top = Math.max(0, start - Math.max(0, padding));
	const bottom = Math.min(page.height, end + Math.max(0, padding));
	const scale = width / page.width;
	const height = (bottom - top) * scale;
	const pixelWidth = Math.ceil(width * dpr),
		pixelHeight = Math.ceil(height * dpr);
	// Size to the rounded bitmap width; percentage overlays follow the same raster when CSS scales it.
	const renderScale = pixelWidth / page.width;
	return {
		top,
		height,
		pixelWidth,
		pixelHeight,
		renderScale,
		transform: [1, 0, 0, 1, 0, -top * renderScale],
		highlight: {
			left,
			width: right - left,
			top: (((start - top) * renderScale) / pixelHeight) * 100,
			height: (((end - start) * renderScale) / pixelHeight) * 100
		}
	};
}
