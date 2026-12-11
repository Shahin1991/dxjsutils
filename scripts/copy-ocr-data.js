// Copies the text-recognition language files from node_modules into public/ocr, so the app serves
// them from its own folder. Runs before `npm start` and `npm run build`.
// The Document Reader cannot take the data from the bundler: the OCR library needs to fetch
// "<folder>/<language>.traineddata.gz" by name, and bundled files get hashed names.
const fs = require('fs');
const path = require('path');

const LANGUAGES = ['eng', 'ara'];
const FROM = (lang) => path.join(__dirname, '..', 'node_modules', '@tesseract.js-data', lang, '4.0.0_best_int', `${lang}.traineddata.gz`);
const TO = path.join(__dirname, '..', 'public', 'ocr');

fs.mkdirSync(TO, { recursive: true });
for (const lang of LANGUAGES) {
  const from = FROM(lang);
  if (!fs.existsSync(from)) {
    console.error(`Missing ${from}. Run "npm install" first.`);
    process.exit(1);
  }
  fs.copyFileSync(from, path.join(TO, `${lang}.traineddata.gz`));
}
console.log(`Copied OCR language data (${LANGUAGES.join(', ')}) to public/ocr`);
