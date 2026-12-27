/** Types of draw.mjs, for the tests that import it. */

/** A closed outline as points in original pixels. */
export type Outline = number[][];

/** The outlines filled white on black, softened by `blur`. */
export function draw(outlines: Outline[], size: number[], blur: number): Promise<Buffer>;

/** The band just inside roll `n`, leaving out what another roll covers. */
export function rim(outlines: Outline[], n: number, size: number[]): Promise<Buffer>;
