import { test, assert } from './harness.mjs';
import { normalizeText, editDistance, countryNames, searchCountries } from '../js/search.js';

const countries = [
  { iso3: 'MAR', iso2: 'MA', name: 'Morocco' },
  { iso3: 'ARE', iso2: 'AE', name: 'United Arab Emirates' },
  { iso3: 'NGA', iso2: 'NG', name: 'Nigeria' },
  { iso3: 'NER', iso2: 'NE', name: 'Niger' },
  { iso3: 'BRA', iso2: 'BR', name: 'Brazil' },
  { iso3: 'USA', iso2: 'US', name: 'United States' },
].map((c) => ({ ...c, names: countryNames(c) }));
const first = (q) => searchCountries(q, countries)[0]?.iso3 ?? null;

test('normalising removes accents and unifies Arabic letter variants', () => {
  assert.equal(normalizeText('Émirats'), 'emirats');
  assert.equal(normalizeText('الإمارات'), normalizeText('الامارات'));
  assert.equal(normalizeText('أَلْمَغْرِب'), normalizeText('المغرب'));
  assert.equal(normalizeText('Côte-d’Ivoire'), 'cote d ivoire');
});

test('edit distance counts swaps as one typo', () => {
  assert.equal(editDistance('maroc', 'maroc'), 0);
  assert.equal(editDistance('marocco', 'morocco'), 1);
  assert.equal(editDistance('nigeira', 'nigeria'), 1);
});

test('finds a country by its name in English, French or Arabic', () => {
  assert.equal(first('Morocco'), 'MAR');
  assert.equal(first('Maroc'), 'MAR');
  assert.equal(first('المغرب'), 'MAR');
  assert.equal(first('Brésil'), 'BRA');
});

test('forgives missing hamza and common misspellings', () => {
  assert.equal(first('الامارات'), 'ARE');
  assert.equal(first('marocco'), 'MAR');
  assert.equal(first('Morroco'), 'MAR');
  assert.equal(first('nigerya'), 'NGA');
});

test('understands common abbreviations', () => {
  assert.equal(first('usa'), 'USA');
  assert.equal(first('uae'), 'ARE');
});

test('exact matches rank before typo matches; nonsense finds nothing', () => {
  assert.equal(searchCountries('niger', countries)[0].score, 0);
  assert.equal(first('xyzqw'), null);
  assert.equal(first(''), null);
});
