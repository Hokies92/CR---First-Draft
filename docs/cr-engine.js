/*
 * Commercial Ratio calculation engine.
 *
 * Pure functions, no DOM. Loaded by the browser (window.CREngine) and by
 * Node tests (require). Every derived number on the page comes from here.
 *
 * Units: currency values in $M, shares in M, price in $ per share.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CREngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MIN_CR = 0.05; // guards against divide-by-zero on the target slider

  var DEFAULTS = {
    revenue: 426.96,
    revenuePrev: 340.38,
    costOfRevenue: 109.38,
    salesMarketing: 169.19,
    researchDev: 80.79,
    generalAdmin: 65.31,
    taxRate: 0.21,
    shares: 100,
    price: 26.9,
    psMultiple: 6.31,
    peMultiple: 25,
    zoneLow: 0.75,
    zoneHigh: 1.25,
    targetCR: 1.0,
    lever: 'revenue', // 'revenue' | 'cost'
    lens: 'sales' // 'sales' | 'earnings'
  };

  // Illustrative scenarios only. Not real companies.
  var PRESETS = {
    sample: {
      label: 'Sample SaaS company',
      note: 'The original illustrative company: 25% growth, thin profit, heavy S&M.',
      values: {}
    },
    hypergrowth: {
      label: 'Cash-burning hypergrowth',
      note: 'Illustrative: fast growth bought with very heavy S&M spend and operating losses.',
      values: {
        revenue: 250, revenuePrev: 175, costOfRevenue: 70, salesMarketing: 160,
        researchDev: 70, generalAdmin: 40, shares: 120, price: 18, psMultiple: 8.6,
        peMultiple: 30, lens: 'sales'
      }
    },
    mature: {
      label: 'Mature, profitable',
      note: 'Illustrative: slower growth, solid margins, valued on earnings.',
      values: {
        revenue: 1200, revenuePrev: 1110, costOfRevenue: 420, salesMarketing: 260,
        researchDev: 150, generalAdmin: 110, shares: 300, price: 42, psMultiple: 10.5,
        peMultiple: 22, lens: 'earnings'
      }
    }
  };

  function num(x, fallback) {
    var n = typeof x === 'number' ? x : parseFloat(x);
    return isFinite(n) ? n : fallback;
  }

  function safeDiv(a, b) {
    return b === 0 || !isFinite(b) ? null : a / b;
  }

  function normalize(input) {
    var o = {};
    var src = input || {};
    Object.keys(DEFAULTS).forEach(function (k) {
      var d = DEFAULTS[k];
      o[k] = typeof d === 'number' ? num(src[k], d) : (src[k] != null ? String(src[k]) : d);
    });
    if (o.lever !== 'revenue' && o.lever !== 'cost') o.lever = DEFAULTS.lever;
    if (o.lens !== 'sales' && o.lens !== 'earnings') o.lens = DEFAULTS.lens;
    o.targetCR = Math.max(MIN_CR, o.targetCR);
    o.taxRate = Math.min(Math.max(o.taxRate, 0), 0.6);
    if (o.zoneHigh <= o.zoneLow) o.zoneHigh = o.zoneLow + 0.05;
    return o;
  }

  function zoneFor(cr, low, high) {
    if (cr == null) return 'unknown';
    if (cr < low) return 'leaking';
    if (cr > high) return 'underinvesting';
    return 'balanced';
  }

  // Tax applies only to positive pre-tax profit (no tax credit modelled on losses).
  function afterTax(preTax, t) {
    return preTax > 0 ? preTax * (1 - t) : preTax;
  }

  // Tax on an increment, given the starting pre-tax base. Handles crossing zero.
  function incrementalAfterTax(base, delta, t) {
    return afterTax(base + delta, t) - afterTax(base, t);
  }

  /**
   * Baseline: where the company stands today.
   */
  function baseline(inp) {
    var i = normalize(inp);
    var growth = i.revenue - i.revenuePrev;
    var grossProfit = i.revenue - i.costOfRevenue;
    var grossMargin = safeDiv(grossProfit, i.revenue);
    var opex = i.salesMarketing + i.researchDev + i.generalAdmin;
    var operatingIncome = grossProfit - opex;
    var netIncome = afterTax(operatingIncome, i.taxRate);
    var eps = safeDiv(netIncome, i.shares);
    var marketCap = i.price * i.shares;
    var cr = safeDiv(growth, i.salesMarketing);
    var gpCR = grossMargin == null ? null : safeDiv(growth * grossMargin, i.salesMarketing);
    return {
      inputs: i,
      growth: growth,
      growthPct: safeDiv(growth, i.revenuePrev),
      grossProfit: grossProfit,
      grossMargin: grossMargin,
      opex: opex,
      operatingIncome: operatingIncome,
      operatingMargin: safeDiv(operatingIncome, i.revenue),
      netIncome: netIncome,
      eps: eps,
      marketCap: marketCap,
      cr: cr,
      gpCR: gpCR,
      smShareOfRevenue: safeDiv(i.salesMarketing, i.revenue),
      impliedPS: safeDiv(marketCap, i.revenue),
      impliedPE: netIncome > 0 ? marketCap / netIncome : null,
      zone: zoneFor(cr, i.zoneLow, i.zoneHigh)
    };
  }

  /**
   * Commercial waste: S&M spend above what the target CR says the current
   * growth should have cost. Zero when the company already beats the target.
   */
  function waste(inp) {
    var b = baseline(inp);
    var i = b.inputs;
    var requiredSpend = b.growth > 0 ? b.growth / i.targetCR : 0;
    var wasted = Math.max(0, i.salesMarketing - requiredSpend);
    return {
      requiredSpend: requiredSpend,
      wasted: wasted,
      wastedShareOfSpend: safeDiv(wasted, i.salesMarketing),
      // cents of every S&M dollar that did not convert, relative to target
      productiveShare: i.salesMarketing > 0 ? Math.min(1, requiredSpend / i.salesMarketing) : null
    };
  }

  /**
   * Scenario at the target CR, using one lever and one valuation lens.
   *  revenue lever: same S&M spend, growth rises to target CR x S&M.
   *                 Only gross profit on the new revenue reaches operating income.
   *  cost lever:    same growth, S&M falls to growth / target CR.
   *                 Savings reach operating income in full.
   *  sales lens:    market cap moves by delta revenue x P/S (cost savings: no revenue, so no move).
   *  earnings lens: market cap moves by delta net income x P/E (both levers, after tax).
   */
  function scenario(inp) {
    var b = baseline(inp);
    var i = b.inputs;
    var gm = b.grossMargin == null ? 0 : b.grossMargin;
    var newGrowth, newSM, deltaRevenue, deltaOpIncome;

    if (i.lever === 'revenue') {
      newSM = i.salesMarketing;
      newGrowth = i.targetCR * i.salesMarketing;
      deltaRevenue = newGrowth - b.growth;
      deltaOpIncome = deltaRevenue * gm;
    } else {
      newGrowth = b.growth;
      newSM = b.growth > 0 ? b.growth / i.targetCR : i.salesMarketing;
      deltaRevenue = 0;
      deltaOpIncome = i.salesMarketing - newSM;
    }

    var deltaNetIncome = incrementalAfterTax(b.operatingIncome, deltaOpIncome, i.taxRate);
    var deltaMarketCap;
    var lensApplies = true;
    if (i.lens === 'sales') {
      deltaMarketCap = deltaRevenue * i.psMultiple;
      if (i.lever === 'cost') lensApplies = false;
    } else {
      deltaMarketCap = deltaNetIncome * i.peMultiple;
    }

    var newRevenue = i.revenue + deltaRevenue;
    var newOpIncome = b.operatingIncome + deltaOpIncome;
    var newNetIncome = b.netIncome + deltaNetIncome;
    var deltaEPS = safeDiv(deltaNetIncome, i.shares);
    var newMarketCap = b.marketCap + deltaMarketCap;

    return {
      baseline: b,
      lever: i.lever,
      lens: i.lens,
      lensApplies: lensApplies,
      targetCR: i.targetCR,
      targetZone: zoneFor(i.targetCR, i.zoneLow, i.zoneHigh),
      newGrowth: newGrowth,
      newSM: newSM,
      deltaRevenue: deltaRevenue,
      deltaGrossProfit: deltaRevenue * gm,
      deltaSM: newSM - i.salesMarketing,
      deltaOpIncome: deltaOpIncome,
      deltaNetIncome: deltaNetIncome,
      deltaEPS: deltaEPS,
      // % change only meaningful against a positive base
      deltaEPSPct: b.eps != null && b.eps > 0 ? deltaEPS / b.eps : null,
      deltaOpIncomePct: b.operatingIncome > 0 ? deltaOpIncome / b.operatingIncome : null,
      deltaMarketCap: deltaMarketCap,
      deltaMarketCapPct: safeDiv(deltaMarketCap, b.marketCap),
      newRevenue: newRevenue,
      newOpIncome: newOpIncome,
      newNetIncome: newNetIncome,
      newMarketCap: newMarketCap,
      newPrice: safeDiv(newMarketCap, i.shares),
      newOperatingMargin: safeDiv(newOpIncome, newRevenue)
    };
  }

  /** Income statement rows: [label, current, projected]. */
  function incomeStatement(inp) {
    var s = scenario(inp);
    var b = s.baseline;
    var i = b.inputs;
    var gm = b.grossMargin == null ? 0 : b.grossMargin;
    var newCOGS = s.newRevenue * (1 - gm);
    var rows = [
      ['Revenue', i.revenue, s.newRevenue],
      ['Cost of revenue', i.costOfRevenue, newCOGS],
      ['Gross profit', b.grossProfit, s.newRevenue - newCOGS],
      ['Sales & marketing', i.salesMarketing, s.newSM],
      ['Research & development', i.researchDev, i.researchDev],
      ['General & administrative', i.generalAdmin, i.generalAdmin],
      ['Operating income', b.operatingIncome, s.newOpIncome],
      ['Net income (after tax)', b.netIncome, s.newNetIncome]
    ];
    return rows;
  }

  /** Sensitivity: value created across a range of target CRs (for the curve). */
  function sensitivity(inp, from, to, steps) {
    var base = normalize(inp);
    var out = [];
    for (var k = 0; k <= steps; k++) {
      var cr = from + (to - from) * (k / steps);
      var s = scenario(Object.assign({}, base, { targetCR: cr }));
      out.push({ cr: s.targetCR, deltaMarketCap: s.deltaMarketCap, deltaNetIncome: s.deltaNetIncome });
    }
    return out;
  }

  var URL_KEYS = {
    r: 'revenue', rp: 'revenuePrev', c: 'costOfRevenue', sm: 'salesMarketing', rd: 'researchDev',
    ga: 'generalAdmin', tx: 'taxRate', sh: 'shares', p: 'price', ps: 'psMultiple', pe: 'peMultiple',
    zl: 'zoneLow', zh: 'zoneHigh', t: 'targetCR', lv: 'lever', ln: 'lens'
  };

  function toQuery(inp) {
    var i = normalize(inp);
    return Object.keys(URL_KEYS).map(function (short) {
      var v = i[URL_KEYS[short]];
      return short + '=' + encodeURIComponent(typeof v === 'number' ? +v.toFixed(4) : v);
    }).join('&');
  }

  function fromQuery(qs) {
    var out = {};
    String(qs || '').replace(/^\?/, '').split('&').forEach(function (pair) {
      if (!pair) return;
      var kv = pair.split('=');
      var key = URL_KEYS[kv[0]];
      if (key) out[key] = decodeURIComponent(kv[1] || '');
    });
    return Object.keys(out).length ? normalize(out) : null;
  }

  return {
    DEFAULTS: DEFAULTS,
    PRESETS: PRESETS,
    MIN_CR: MIN_CR,
    normalize: normalize,
    zoneFor: zoneFor,
    baseline: baseline,
    waste: waste,
    scenario: scenario,
    incomeStatement: incomeStatement,
    sensitivity: sensitivity,
    toQuery: toQuery,
    fromQuery: fromQuery
  };
});
