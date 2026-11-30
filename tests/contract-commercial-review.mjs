import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const extensions = readFileSync(new URL('../extensions.js', import.meta.url), 'utf8');

function section(source, start, end) {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, start);
  return source.slice(a, b);
}

const pricingStart = '/* ---------------------------------------------------------------- Contract pricing evidence */';
const pricingEnd = '/* ---------------------------------------------------------------- deep extraction';
const pricing = section(html, pricingStart, pricingEnd);
assert.equal(pricing, section(extensions, pricingStart, pricingEnd));

const ctx = { state: { settings: { currency: 'USD' } } };
runInNewContext(section(html, '// -------- contract extractor --------', 'function extractTermLength') + pricing, ctx);
const value = (name, text) => {
  ctx.text = text;
  return runInNewContext(`${name}(text)`, ctx);
};

runInNewContext(section(html, 'function extractContractValue(text)', '/* Pull the practical deal facts'), ctx);
assert.equal(value('extractContractValue', 'Total: USD 175,998.00'), 175998);
assert.equal(value('extractContractValue', 'Total: USD 100.00\nTotal: USD 200.00'), null);
assert.equal(value('extractContractValue', 'Total: EUR 175,998.00'), null);

const pricingRestriction = 'Renewals are ineligible for this pricing schedule unless expressly agreed in writing.';
assert.equal(value('assessContractIngestion', pricingRestriction).renewalPricing, pricingRestriction);
assert.equal(value('extractRenewalType', pricingRestriction), null);
assert.equal(value('extractNoticePeriod', pricingRestriction), null);

const ramp = `SKU Year Currency Quantity Extended total
CORE Year 1 USD 100 24000
CORE Year 2 USD 125 30000

CORE Year 3 USD 150 36000
SUP Year 2 EUR 1 4000
Grand Total: USD 90000 plus EUR 4000`;
const review = value('assessContractIngestion', ramp);
assert.deepEqual(JSON.parse(JSON.stringify(review.pricing.rows.map(row => [row.sku, row.period, row.currency, row.quantity, row.amount]))), [
  ['CORE', 'Year 1', 'USD', 100, 24000],
  ['CORE', 'Year 2', 'USD', 125, 30000],
  ['CORE', 'Year 3', 'USD', 150, 36000],
  ['SUP', 'Year 2', 'EUR', 1, 4000],
]);
const image = value('assessContractIngestion', 'SKU: SCAN\nCurrency: EUR\nQuantity: 85 seats\nGrand Total: EUR 10.200,50');
assert.equal(image.pricing.rows[0].amount, 10200.5);
assert.equal(image.pricing.rows[0].currency, 'EUR');
assert.equal(value('assessContractIngestion', 'Total: USD 24,000'), null);
assert.equal(value('assessContractIngestion', 'Total: GBP 24,000').pricing.currencies[0], 'GBP');

const order = `Services | Order Start Date* | Order End Date* | Order Term (months)* | Monthly/Unit Price** | Quantity | Total Price
Core plan | 10/19/2022 | 10/18/2025 | 36 | USD 1.83 | 85 | USD 5,610.00
Sales plan 10/19/2022 10/18/2025 36 USD 19.19 150 USD 103,608.00
Marketing plan
Additional contacts 10/19/2022 10/18/2025 36 USD 45.00 19 USD 30,780.00
Marketing base 10/19/2022 10/18/2025 36 USD 750.00 1 USD 27,000.00
Custom roles 10/19/2022 10/18/2025 36 USD 125.00 1 USD 4,500.00
Community logins 10/19/2022 10/18/2025 36 USD 0.02 6,000 USD 4,500.00
Total: USD 175,998.00`;
const orderReview = value('assessContractIngestion', order).pricing;
assert.equal(orderReview.rows.length, 6);
assert.equal(orderReview.rows[2].product, 'Marketing plan Additional contacts');
assert.equal(orderReview.rows[5].quantity, 6000);
assert.equal(orderReview.rows[5].unitPrice, 0.02);
assert.equal(orderReview.reconciled.total, 175998);
assert.equal(orderReview.reconciled.annualized, 58666);
assert.equal(orderReview.reconciled.termMonths, 36);
assert.equal(orderReview.reconciled.currency, 'USD');
assert.equal(value('assessContractIngestion', order.replace('175,998', '175,999')).pricing.reconciled, undefined);
assert.equal(value('assessContractIngestion', order.replace('USD 19.19', 'EUR 19.19')).pricing.reconciled, undefined);
assert.equal(value('assessContractIngestion', order.replace('36 USD 19.19', '35 USD 19.19')).pricing.reconciled, undefined);

// A PDF may emit complete columns before any text in the next column.
runInNewContext(section(html, 'function pdfTextLines(items)', 'function hasReadableContractText'), ctx);
const point = (str, x, y) => ({ str, transform: [1, 0, 0, 1, x, y], width: str.length * 4, height: 8, hasEOL: true });
const columns = [
  ['Services'], ['Order', 'Start Date*'], ['Order', 'End Date*'], ['Order Term', '(months)*'],
  ['Monthly/', 'Unit Price**'], ['Quantity'], ['Total Price'],
];
const xPositions = [25, 234, 286, 336, 390, 452, 498];
const pdfItems = [point('Order Form', 25, 720)];
const cells = order.split('\n').slice(1, -1);
const groups = [
  cells[0].split(' | '),
  ['Sales plan', '10/19/2022', '10/18/2025', '36', 'USD 19.19', '150', 'USD 103,608.00'],
  ['Marketing plan', '10/19/2022', '10/18/2025', '36', 'USD 45.00', '19', 'USD 30,780.00'],
  ['Marketing base', '10/19/2022', '10/18/2025', '36', 'USD 750.00', '1', 'USD 27,000.00'],
  ['Custom roles', '10/19/2022', '10/18/2025', '36', 'USD 125.00', '1', 'USD 4,500.00'],
  ['Community logins', '10/19/2022', '10/18/2025', '36', 'USD 0.02', '6,000', 'USD 4,500.00'],
];
for (const [i, x] of xPositions.entries()) {
  columns[i].forEach((part, index, parts) => pdfItems.push(point(part, x, 658 + (parts.length - index - 1) * 8)));
  groups.forEach((row, index) => pdfItems.push(point(row[i], x, 640 - index * 22 - (i === 0 ? 1 : 0))));
  if (i === 0) pdfItems.push(point('Additional contacts (10,000)', x, 588));
}
pdfItems.push(point('Total:', 459, 503), point('USD 175,998.00', 498, 503), point(pricingRestriction, 25, 480));
ctx.pdfItems = pdfItems;
const rebuilt = runInNewContext('pdfOrderTableText(pdfItems)', ctx);
assert.ok(rebuilt);
assert.match(rebuilt, /Order Form/);
assert.match(rebuilt, /unless expressly agreed in writing/);
assert.doesNotMatch(rebuilt, /\nUSD 19\.19\n/);
const rebuiltPricing = value('assessContractIngestion', rebuilt).pricing;
assert.equal(rebuiltPricing.rows.length, 6);
assert.equal(rebuiltPricing.rows[2].product, 'Marketing plan Additional contacts (10,000)');
assert.equal(rebuiltPricing.reconciled.annualized, 58666);
ctx.pdfItems = pdfItems.filter(item => item.str !== 'USD 103,608.00');
assert.equal(runInNewContext('pdfOrderTableText(pdfItems)', ctx), null);

runInNewContext(section(html, 'function documentProfileVendor', '/* ---------------------------------------------------------------- RENDER: Contracts v2 */')
  + section(html, 'function contractDocumentProfile(', 'function bindDocumentProfiles('), ctx);
ctx.CLAUSE_LIBRARY = [{ id: 'notice' }, { id: 'renewal' }];
ctx.contractClauseKey = id => ({ notice: 'noticeDays', renewal: 'renewalType' })[id];
const profile = runInNewContext("contractDocumentProfile('Vendor: Sample Vendor\\nOrder Form', 'Sample Vendor', 'positioned-order-table', { noticeDays: 60 })", ctx);
assert.equal(profile.type, 'order-form');
assert.equal(profile.vendor, 'sample vendor');
assert.equal(profile.confirmed, false);
assert.equal(profile.clauses.join(','), 'noticeDays');
assert.equal(JSON.stringify(profile).includes('60'), false);
assert.equal(runInNewContext("contractDocumentProfile('Amendment to Order Form', 'Sample Vendor', 'positioned-order-table', {}).type", ctx), 'amendment');

ctx.extractVendorName = text => text.includes('Other Vendor') ? 'Other Vendor' : 'Sample Vendor';
ctx.classifyContractDocument = () => 'contract';
ctx.state.subscriptions = [{ contract: { documentProfile: profile } }];
ctx.readContractUpload = async (_, __, ___, useVerifiedLayout) => ({
  text: 'test', hint: useVerifiedLayout('Sample Vendor Order Form'),
  wrongVendor: useVerifiedLayout('Other Vendor Order Form'), wrongType: useVerifiedLayout('Sample Vendor Invoice'),
});
assert.equal((await ctx.readAdmittedContractUpload({})).hint, false);
profile.confirmed = true;
const learned = await ctx.readAdmittedContractUpload({});
assert.equal(learned.hint, true);
assert.equal(learned.wrongVendor, false);
assert.equal(learned.wrongType, false);
ctx.state.subscriptions[0].fromPreset = true;
assert.equal((await ctx.readAdmittedContractUpload({})).hint, false);
ctx.state.subscriptions = [];
assert.equal((await ctx.readAdmittedContractUpload({})).hint, false);

const malformed = value('assessContractIngestion', 'SKU | Currency | Quantity | Line total\nCORE | EUR | 100');
assert.equal(malformed.pricing.rows[0].amount, null);
assert.equal(malformed.pricing.rows[0].evidence, 'CORE | EUR | 100');

const automatic = 'This Agreement automatically renews unless either party gives sixty (60) days prior written notice.';
assert.equal(value('extractRenewalType', automatic).value, 'Auto-renew');
assert.match(value('extractRenewalType', automatic).snippet, /automatically renews/);
assert.equal(value('extractNoticePeriod', automatic).days, 60);
assert.equal(value('extractRenewalType', 'Any renewal term is subject to the published rates.'), null);
assert.equal(value('extractRenewalType', 'This Agreement shall not automatically renew.').value, 'Manual renewal');
assert.equal(value('extractRenewalType', 'Auto-renew: No').value, 'Manual renewal');
const conflict = 'The MSA requires 90 days prior written notice. An amendment requires notice of non-renewal at least 30 days prior to expiry.';
assert.equal(value('extractNoticePeriod', conflict), null);
assert.equal(value('assessContractIngestion', conflict).notice.confirmedDays, null);
assert.equal(value('assessContractIngestion', conflict).notice.candidates.map(item => item.days).sort().join(','), '30,90');

console.log('PASS: contract pricing preserves periods and currencies, and renewal review preserves evidence and conflicts');
