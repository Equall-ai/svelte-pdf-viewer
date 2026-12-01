// Verify top-origin citation geometry independently of PDF rasterization.
import { expect, it } from 'vitest';
import { snippetGeometry } from '$lib/pdf-viewer/snippetGeometry.js';
it('uses the same top-origin crop for PDF translation and the highlight', () => {
	const g = snippetGeometry(
		{ width: 600, height: 800 },
		{ x_min: 10, x_max: 80, y_min: 20, y_max: 30 },
		300,
		24,
		2
	);
	expect(g.top).toBe(136);
	expect(g.height).toBe(64);
	expect(g.pixelWidth).toBe(600);
	expect(g.pixelHeight).toBe(128);
	expect(g.transform).toEqual([1, 0, 0, 1, 0, -136]);
	expect(g.highlight).toEqual({ left: 10, top: 18.75, width: 70, height: 62.5 });
});
it('clamps page-edge padding and scales from measured width, with correct rounding at each DPR', () => {
	const box = { x_min: 0, x_max: 100, y_min: 0, y_max: 5 };
	const a = snippetGeometry({ width: 800, height: 600 }, box, 317, 24, 1);
	const b = snippetGeometry({ width: 800, height: 600 }, box, 317, 24, 2);
	expect(a.top).toBe(0);
	expect(a.height).toBe((54 * 317) / 800);
	expect((a.highlight.height * a.pixelHeight) / 100).toBeCloseTo(30 * a.renderScale);
	expect((b.highlight.height * b.pixelHeight) / 100).toBeCloseTo(30 * b.renderScale);
	expect(b.pixelWidth).toBe(a.pixelWidth * 2);
});
it('rejects reversed and non-finite citation boxes', () => {
	expect(() =>
		snippetGeometry(
			{ width: 600, height: 800 },
			{ x_min: 0, x_max: 100, y_min: 80, y_max: 20 },
			440
		)
	).toThrow();
	expect(() =>
		snippetGeometry(
			{ width: 600, height: 800 },
			{ x_min: 0, x_max: 100, y_min: NaN, y_max: 20 },
			440
		)
	).toThrow();
});
