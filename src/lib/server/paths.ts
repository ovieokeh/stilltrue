import { join } from 'node:path';

/** Where the server keeps its data: STILLTRUE_DATA_DIR, or ./data (the image sets /app/data, on a volume). */
export const dataDir = () => process.env.STILLTRUE_DATA_DIR || join(/* turbopackIgnore: true */ process.cwd(), 'data');
