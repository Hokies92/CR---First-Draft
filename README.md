# Commercial Ratio Analyzer

An interactive, animated page that answers one question: **how much of your sales & marketing spend actually becomes growth, and what is closing the gap worth?**

```
CR = Revenue growth ÷ Sales & marketing expense
```

The page tells the story in six steps:

1. **The leak.** A headline that shows how much new revenue each S&M dollar bought, how much spend didn't convert against a target CR, and what closing the gap is worth. A particle flow animates the conversion rate.
2. **The measure.** CR from first principles, the gross-profit variant, and the performance zones.
3. **Your engine.** You enter your own figures or pick a preset. CR is drawn as a slope on equal-scale axes, so a 45° line is CR 1.0, with zone wedges, a target ray and the gap segment.
4. **The prize.** A target CR slider, two levers (grow more on the same spend, or keep the same growth on less spend) and two valuation lenses (revenue or earnings). The page shows metric cards and a curve of value created across target CRs.
5. **The ripple.** Financial, market, operational and strategic effects of the change.
6. **Financials and method.** An income statement comparing current figures with the target, a CSV export, every formula, adjustable zone thresholds, and the model's limits stated plainly.

The scenario link captures every input, so a specific case can be shared.

## Run it

It is a static site with no build step.

```bash
open docs/index.html          # or: npm start  (serves docs/ locally)
npm test                      # calculation engine tests (Node 18+)
```

**GitHub Pages:** go to *Settings → Pages → Deploy from a branch → `main` / `/docs`*.

## Layout

| Path | What it is |
|---|---|
| `docs/cr-engine.js` | Pure calculation engine (UMD). Every number on the page comes from here. |
| `docs/app.js` | Page controller: inputs, SVG geometry, sensitivity curve, particle flow, share links. |
| `docs/index.html`, `docs/styles.css` | Narrative page and styling. |
| `tests/cr-engine.test.js` | Engine tests: hand-checked figures, edge cases, tie-outs. |
| `commercial-ratio-analyzer.tsx` | The original v1 React component, kept for reference. |

## Calculation notes (v2 fixes over v1)

- **Revenue lever:** only the *gross profit* on new revenue reaches operating income. v1 dropped 100% of new revenue to EBITDA.
- **Taxes:** net income is after tax, applied only to positive profit. v1 put a P/E on pre-tax savings.
- **Valuation:** one lens is applied consistently to both levers. On the revenue lens, cost savings are shown as unpriced, not as zero by accident.
- **EPS:** changes are measured against EPS. v1 divided by EBITDA per share. Percentages are suppressed near break-even, where they mislead.
- **Target CR:** floored at 0.05, which removes v1's divide-by-zero at CR 0.
- **Multiples:** the page shows the implied P/S and P/E from share price, and warns when the entered multiple is far off.

Zone thresholds (0.75 / 1.25 by default) are illustrative and can be adjusted. The model is annual and unlagged and treats all growth as commercially driven. The page states these limits.

## License

GPL-3.0. See `LICENSE`.
