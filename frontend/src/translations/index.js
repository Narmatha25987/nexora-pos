// Builds the lookup tables from the rows files. Each row is [English, Arabic, Hindi].
import rows1 from './rows1.js';
import rows2 from './rows2.js';
import rows3 from './rows3.js';
import rows4 from './rows4.js';
import rows5 from './rows5.js';
import rows6 from './rows6.js';
import rows7 from './rows7.js';
import rows8 from './rows8.js';
import rows9 from './rows9.js';
import rows10 from './rows10.js';
import rows11 from './rows11.js';
import rows12 from './rows12.js';
import rows13 from './rows13.js';

const LANG_COLUMNS = { ar: 1, hi: 2 };
export const DICT = { ar: {}, hi: {} };
for (const row of [...rows1, ...rows2, ...rows3, ...rows4, ...rows5, ...rows6, ...rows7, ...rows8, ...rows9, ...rows10, ...rows11, ...rows12, ...rows13]) {
  for (const [lang, col] of Object.entries(LANG_COLUMNS)) if (row[col]) DICT[lang][row[0]] = row[col];
}
