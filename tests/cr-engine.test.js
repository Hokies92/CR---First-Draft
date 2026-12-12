const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../docs/cr-engine.js');

const close = (a, b, tol = 1e-6, msg) =>
  assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b}, got ${a}`);

test('baseline matches hand calculation for the sample company', () => {
  const b = E.baseline({});
  close(b.growth, 86.58, 1e-9);
  close(b.cr, 86.58 / 169.19);
  close(b.grossMargin, 317.58 / 426.96);
  close(b.operatingIncome, 2.29, 1e-9);
  close(b.netIncome, 2.29 * 0.79);
  close(b.marketCap, 2690);
  close(b.gpCR, (86.58 * 317.58 / 426.96) / 169.19);
  assert.equal(b.zone, 'leaking');
});

test('waste is S&M above what target CR says current growth should cost', () => {
  const w = E.waste({ targetCR: 1 });
  close(w.requiredSpend, 86.58);
  close(w.wasted, 169.19 - 86.58);
  // already beating the target -> no waste
  assert.equal(E.waste({ targetCR: 0.4 }).wasted, 0);
});

test('revenue lever flows only gross profit to operating income', () => {
  const s = E.scenario({ targetCR: 1, lever: 'revenue', lens: 'sales' });
  const gm = 317.58 / 426.96;
  close(s.deltaRevenue, 169.19 - 86.58);
  close(s.deltaOpIncome, (169.19 - 86.58) * gm);
  close(s.deltaNetIncome, (169.19 - 86.58) * gm * 0.79);
  close(s.deltaMarketCap, (169.19 - 86.58) * 6.31);
  assert.equal(s.lensApplies, true);
});

test('cost lever is valued on after-tax earnings under the earnings lens', () => {
  const s = E.scenario({ targetCR: 1, lever: 'cost', lens: 'earnings' });
  close(s.newSM, 86.58);
  close(s.deltaOpIncome, 82.61);
  close(s.deltaNetIncome, 82.61 * 0.79);
  close(s.deltaMarketCap, 82.61 * 0.79 * 25);
  close(s.deltaEPS, (82.61 * 0.79) / 100);
  close(s.deltaEPSPct, (82.61 * 0.79) / (2.29 * 0.79));
});

test('sales lens does not price pure cost savings and says so', () => {
  const s = E.scenario({ targetCR: 1, lever: 'cost', lens: 'sales' });
  assert.equal(s.deltaMarketCap, 0);
  assert.equal(s.lensApplies, false);
});

test('both lenses apply one consistent multiple to both levers', () => {
  const rev = E.scenario({ targetCR: 1.2, lever: 'revenue', lens: 'earnings' });
  close(rev.deltaMarketCap, rev.deltaNetIncome * 25);
  const cost = E.scenario({ targetCR: 1.2, lever: 'cost', lens: 'earnings' });
  close(cost.deltaMarketCap, cost.deltaNetIncome * 25);
});

test('tax only applies to the profitable portion when crossing from a loss', () => {
  const s = E.scenario({ revenue: 100, revenuePrev: 80, costOfRevenue: 20, salesMarketing: 60,
    researchDev: 20, generalAdmin: 10, targetCR: 1, lever: 'cost', lens: 'earnings' });
  // op income -10, savings 40 -> new op income 30 -> NI 30*0.79; delta = 23.7 - (-10)
  close(s.deltaNetIncome, 30 * 0.79 + 10);
  assert.equal(s.deltaEPSPct, null, 'no % change against a negative base');
});

test('target CR is floored so the slider never divides by zero', () => {
  const s = E.scenario({ targetCR: 0, lever: 'cost' });
  assert.ok(isFinite(s.newSM));
  assert.equal(s.targetCR, E.MIN_CR);
});

test('zero S&M does not crash and reports CR as unknown', () => {
  const b = E.baseline({ salesMarketing: 0 });
  assert.equal(b.cr, null);
  assert.equal(b.zone, 'unknown');
});

test('lowering the target below current CR produces a negative impact with sign kept', () => {
  const s = E.scenario({ targetCR: 0.3, lever: 'revenue', lens: 'sales' });
  assert.ok(s.deltaRevenue < 0);
  assert.ok(s.deltaMarketCap < 0);
});

test('income statement ties out', () => {
  const rows = E.incomeStatement({ targetCR: 1.1, lever: 'revenue' });
  const get = (label) => rows.find((r) => r[0] === label);
  for (const col of [1, 2]) {
    const gp = get('Revenue')[col] - get('Cost of revenue')[col];
    close(get('Gross profit')[col], gp, 1e-9);
    const op = gp - get('Sales & marketing')[col] - get('Research & development')[col]
      - get('General & administrative')[col];
    close(get('Operating income')[col], op, 1e-9);
  }
});

test('scenario survives a round trip through a share link', () => {
  const inp = { revenue: 500, revenuePrev: 400, salesMarketing: 120, targetCR: 1.3,
    lever: 'cost', lens: 'earnings', zoneLow: 0.6 };
  const back = E.fromQuery('?' + E.toQuery(inp));
  assert.equal(back.revenue, 500);
  assert.equal(back.lever, 'cost');
  assert.equal(back.lens, 'earnings');
  close(back.targetCR, 1.3);
  close(back.zoneLow, 0.6);
  assert.equal(E.fromQuery(''), null);
});

test('sensitivity curve is monotonic in target CR for the revenue lever', () => {
  const pts = E.sensitivity({ lever: 'revenue', lens: 'sales' }, 0.2, 2, 20);
  for (let k = 1; k < pts.length; k++) assert.ok(pts[k].deltaMarketCap > pts[k - 1].deltaMarketCap);
});
