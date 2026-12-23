/* Canon F-789SGA — Result Formatter (Maths 2D & Line Mode)
 * Honors all Setup flags: Norm 1/2, Fix 0-9, Sci 0-9, d/c vs a b/c,
 * F⇔D exact↔decimal toggle, ENG/◄ENG exponent shift, ° ' " DMS, Dot/Comma decimal char.
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('../math/decimal.js').Dec;
  const Exact = F789.Exact || require('../math/exact.js').Exact;

  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function applyDecChar(str, settings) {
    if (settings && settings.decimalChar === 'COMMA') {
      return str.replace(/\./g, ',');
    }
    return str;
  }

  // Format a Dec value according to Fix/Sci/Norm1/Norm2 and optional engOffset
  function formatDec(dec, settings, opts) {
    opts = opts || {};
    if (!dec || dec.isZero()) {
      if (settings.numFmt === 'FIX' && !opts.engShift) {
        const dp = settings.numDigits;
        return { text: dp > 0 ? applyDecChar('0.' + '0'.repeat(dp), settings) : '0', html: null, exp: 0 };
      }
      if (settings.numFmt === 'SCI') {
        const sig = settings.numDigits === 0 ? 10 : settings.numDigits;
        const z = sig > 1 ? '0.' + '0'.repeat(sig - 1) : '0';
        const txt = `${applyDecChar(z, settings)}×10^0`;
        return { text: txt, html: `${escHtml(applyDecChar(z, settings))}<span class="r-exp">×10<sup>0</sup></span>`, exp: 0 };
      }
      return { text: '0', html: '0', exp: 0 };
    }

    const neg = dec.isNeg();
    const absD = dec.abs();
    const ord = absD.order();
    const signStr = neg ? '−' : '';

    // Engineering notation shift (ENG / ◄ENG)
    if (typeof opts.engShift === 'number') {
      const targetExp = Math.floor(ord / 3) * 3 + opts.engShift * 3;
      const mant = absD.mul(Dec.fromPow10(-targetExp)).roundToSig(10);
      let mantStr = mant.toPlainString(10);
      mantStr = applyDecChar(mantStr, settings);
      const txt = `${signStr}${mantStr}×10^${targetExp}`;
      const html = `${signStr}${escHtml(mantStr)}<span class="r-exp">×10<sup>${targetExp}</sup></span>`;
      return { text: txt, html, exp: targetExp };
    }

    // Fixed decimal
    if (settings.numFmt === 'FIX') {
      const dp = settings.numDigits;
      // Fall back to SCI if |val| >= 10^10 or rounds to huge integer
      if (ord >= 10 || (ord < -dp - 1 && !absD.roundToFixed(dp).isZero())) {
        return formatSci(absD, signStr, Math.min(10, Math.max(1, dp + 1)), settings);
      }
      const rounded = absD.roundToFixed(dp);
      if (rounded.isZero()) {
        const z = dp > 0 ? '0.' + '0'.repeat(dp) : '0';
        return { text: applyDecChar(z, settings), html: escHtml(applyDecChar(z, settings)), exp: 0 };
      }
      const raw = rounded.toPlainString(18);
      const parts = raw.split('.');
      let frac = parts[1] || '';
      if (dp > 0) {
        if (frac.length < dp) frac = frac + '0'.repeat(dp - frac.length);
        else if (frac.length > dp) frac = frac.slice(0, dp);
      }
      const out = signStr + (dp > 0 ? parts[0] + '.' + frac : parts[0]);
      const disp = applyDecChar(out, settings);
      return { text: disp, html: escHtml(disp), exp: 0 };
    }

    // Scientific notation
    if (settings.numFmt === 'SCI') {
      const sig = settings.numDigits === 0 ? 10 : settings.numDigits;
      return formatSci(absD, signStr, sig, settings);
    }

    // Norm 1 (default): sci for |x| >= 10^10 or |x| < 10^-2
    // Norm 2: sci for |x| >= 10^10 or |x| < 10^-9
    const minNorm = settings.numFmt === 'NORM2' ? -9 : -2;
    const rounded = absD.roundToSig(10);
    const rOrd = rounded.order();
    if (rOrd >= 10 || rOrd < minNorm) {
      return formatSci(rounded, signStr, 10, settings, true);
    }
    const plain = applyDecChar(signStr + rounded.toPlainString(10), settings);
    return { text: plain, html: escHtml(plain), exp: 0 };
  }

  function formatSci(absD, signStr, sig, settings, stripTrailingZeros) {
    const r = absD.roundToSig(sig);
    const s = r.coeff.toString();
    const e = r.sc + s.length - 1;
    let mant;
    if (stripTrailingZeros) {
      mant = s.length === 1 ? s : s[0] + '.' + s.slice(1).replace(/0+$/, '');
      if (mant.endsWith('.')) mant = mant.slice(0, -1);
    } else {
      const padded = s.padEnd(sig, '0').slice(0, sig);
      mant = sig > 1 ? padded[0] + '.' + padded.slice(1) : padded;
    }
    mant = applyDecChar(mant, settings);
    const txt = `${signStr}${mant}×10^${e}`;
    const html = `${signStr}${escHtml(mant)}<span class="r-exp">×10<sup>${e}</sup></span>`;
    return { text: txt, html, exp: e };
  }

  // ---- Format Exact symbolic value (Maths HTML + Line text) ----
  function formatExact(ex, settings, opts) {
    opts = opts || {};
    const ioMode = settings.ioMode || 'MATHS';
    const fracFmt = opts.fracFmt || settings.fracFmt || 'DC'; // 'DC' | 'ABC'

    if (ex.kind === 'rat') {
      if (ex.den === 1n) {
        const s = (ex.num < 0n ? '−' : '') + (ex.num < 0n ? -ex.num : ex.num).toString();
        return { text: s, html: escHtml(s) };
      }
      const neg = ex.num < 0n;
      const absN = neg ? -ex.num : ex.num;
      const signHtml = neg ? '−' : '';
      if (fracFmt === 'ABC' && absN > ex.den) {
        const whole = absN / ex.den;
        const rem = absN % ex.den;
        if (ioMode === 'LINE') {
          const t = `${signHtml}${whole}_|${rem}_|${ex.den}`;
          return { text: t, html: escHtml(t) };
        }
        return {
          text: `${signHtml}${whole} ${rem}/${ex.den}`,
          html: `${signHtml}<span class="r-whole">${whole}</span><span class="r-frac"><span class="r-num">${rem}</span><span class="r-den">${ex.den}</span></span>`
        };
      }
      if (ioMode === 'LINE') {
        const t = `${signHtml}${absN}_|${ex.den}`;
        return { text: t, html: escHtml(t) };
      }
      return {
        text: `${signHtml}${absN}/${ex.den}`,
        html: `${signHtml}<span class="r-frac"><span class="r-num">${absN}</span><span class="r-den">${ex.den}</span></span>`
      };
    }

    if (ioMode === 'LINE') return null; // Line mode only displays exact fractions, not π/√

    if (ex.kind === 'pi') {
      const neg = ex.num < 0n;
      const absN = neg ? -ex.num : ex.num;
      const signHtml = neg ? '−' : '';
      const numStr = absN === 1n ? 'π' : `${absN}π`;
      if (ex.den === 1n) {
        return { text: `${signHtml}${numStr}`, html: `${signHtml}<span class="r-pi">${numStr}</span>` };
      }
      return {
        text: `${signHtml}${numStr}/${ex.den}`,
        html: `${signHtml}<span class="r-frac"><span class="r-num r-pi">${numStr}</span><span class="r-den">${ex.den}</span></span>`
      };
    }

    if (ex.kind === 'surd') {
      const parts = [];
      let textParts = [];
      for (let i = 0; i < ex.terms.length; i++) {
        const t = ex.terms[i];
        const isNeg = t.c < 0n;
        const ac = isNeg ? -t.c : t.c;
        let termHtml = '';
        let termText = '';
        if (i === 0) {
          termHtml += isNeg ? '−' : '';
          termText += isNeg ? '−' : '';
        } else {
          termHtml += isNeg ? '−' : '+';
          termText += isNeg ? '−' : '+';
        }
        if (t.r === 1n) {
          termHtml += ac.toString();
          termText += ac.toString();
        } else {
          if (ac !== 1n) { termHtml += ac.toString(); termText += ac.toString(); }
          termHtml += `<span class="r-sqrt"><span class="r-rad-sign">√</span><span class="r-rad-body">${t.r}</span></span>`;
          termText += `√${t.r}`;
        }
        parts.push(termHtml);
        textParts.push(termText);
      }
      const numHtml = parts.join('');
      const numText = textParts.join('');
      if (ex.den === 1n) {
        return { text: numText, html: numHtml };
      }
      return {
        text: `(${numText})/${ex.den}`,
        html: `<span class="r-frac"><span class="r-num">${numHtml}</span><span class="r-den">${ex.den}</span></span>`
      };
    }
    return null;
  }

  // ---- Format DMS (123°45'6") ----
  function formatDMS(dec, settings) {
    const neg = dec.isNeg();
    const abs = dec.abs();
    const deg = abs.floor();
    const minFull = abs.sub(deg).mul(Dec.fromInt(60));
    const min = minFull.floor();
    let sec = minFull.sub(min).mul(Dec.fromInt(60)).roundToFixed(2);
    let mNum = Number(min.toBigInt());
    let dNum = Number(deg.toBigInt());
    if (sec.gte(Dec.fromInt(60))) { sec = Dec.ZERO; mNum += 1; }
    if (mNum >= 60) { mNum = 0; dNum += 1; }
    const sStr = applyDecChar(sec.toPlainString(10), settings);
    const sign = neg ? '−' : '';
    const txt = `${sign}${dNum}°${mNum}′${sStr}″`;
    return { text: txt, html: escHtml(txt) };
  }

  // ---- Format Complex result ----
  function formatComplex(cplx, settings, opts) {
    opts = opts || {};
    const fmt = opts.forceFmt || cplx.forceFmt || (settings.cplxFmt === 'POLAR' ? 'polar' : 'rect');
    const c = cplx.value;
    if (fmt === 'polar') {
      const p = c.toPolar(settings.angleUnit);
      const rFmt = formatValue({ kind: 'real', dec: p.r.dec, exact: p.r.exact }, settings, opts);
      const thFmt = formatValue({ kind: 'real', dec: p.theta.dec, exact: p.theta.exact }, settings, Object.assign({}, opts, { forceDecimal: true }));
      return {
        text: `${rFmt.text}∠${thFmt.text}`,
        html: `${rFmt.html}<span class="r-angle">∠</span>${thFmt.html}`
      };
    }
    // Rectangular a + bi
    const reZero = c.re.dec.isZero() || c.re.dec.order() < -15;
    const imZero = c.im.dec.isZero() || c.im.dec.order() < -15;
    if (imZero) return formatValue({ kind: 'real', dec: c.re.dec, exact: c.re.exact }, settings, opts);
    const reFmt = reZero ? null : formatValue({ kind: 'real', dec: c.re.dec, exact: c.re.exact }, settings, opts);
    const imAbs = c.im.dec.abs();
    const imExAbs = c.im.exact ? c.im.exact.abs() : null;
    const isOne = imAbs.sub(Dec.ONE).abs().order() < -15;
    const imValFmt = isOne ? { text: '', html: '' } : formatValue({ kind: 'real', dec: imAbs, exact: imExAbs }, settings, opts);
    const imSign = c.im.dec.isNeg() ? '−' : (reFmt ? '+' : '');
    const iGlyph = '<i class="r-i">i</i>';
    if (!reFmt) {
      return {
        text: `${imSign}${imValFmt.text}i`,
        html: `${imSign}${imValFmt.html}${iGlyph}`
      };
    }
    return {
      text: `${reFmt.text}${imSign}${imValFmt.text}i`,
      html: `${reFmt.html}${imSign}${imValFmt.html}${iGlyph}`
    };
  }

  // ---- Format Prime Factorization ----
  function formatPFact(pf) {
    const htmlParts = pf.factors.map(f =>
      f.exp > 1 ? `${f.p}<sup>${f.exp}</sup>` : `${f.p}`
    );
    const textParts = pf.factors.map(f =>
      f.exp > 1 ? `${f.p}^${f.exp}` : `${f.p}`
    );
    if (pf.remainder !== null) {
      htmlParts.push(`(${pf.remainder})`);
      textParts.push(`(${pf.remainder})`);
    }
    return { text: textParts.join('×'), html: htmlParts.join('×') };
  }

  // ---- Main Format Entry ----
  function formatValue(res, settings, opts) {
    opts = opts || {};
    if (!res) return { text: '0', html: '0' };
    if (res.kind === 'pfact') return formatPFact(res.pf);
    if (res.kind === 'dms')   return formatDMS(res.dec, settings);
    if (res.kind === 'complex') return formatComplex(res, settings, opts);
    if (res.kind === 'qr') {
      return {
        text: `Q=${res.q.toPlainString(10)}, R=${res.r.toPlainString(10)}`,
        html: `<span>Q=${escHtml(res.q.toPlainString(10))}</span><span class="r-gap"></span><span>R=${escHtml(res.r.toPlainString(10))}</span>`
      };
    }
    if (res.kind === 'pol') {
      const rf = formatDec(res.r, settings);
      const tf = formatDec(res.theta, settings);
      return {
        text: `r=${rf.text}, θ=${tf.text}`,
        html: `<span>r=${rf.html}</span><span class="r-gap"></span><span>θ=${tf.html}</span>`
      };
    }
    if (res.kind === 'rec') {
      const xf = formatDec(res.x, settings);
      const yf = formatDec(res.y, settings);
      return {
        text: `X=${xf.text}, Y=${yf.text}`,
        html: `<span>X=${xf.html}</span><span class="r-gap"></span><span>Y=${yf.html}</span>`
      };
    }
    if (res.kind === 'matrix') {
      const m = res.value;
      return { text: `Mat ${m.rows}×${m.cols}`, html: `Mat(${m.rows}×${m.cols})` };
    }
    if (res.kind === 'vector') {
      const v = res.value;
      const parts = v.values.map(x => formatDec(x, settings).text);
      return { text: `[${parts.join(', ')}]`, html: `[${escHtml(parts.join(' '))}]` };
    }

    // Real value: check if exact Maths/Line fraction applies
    const useDecimal = opts.forceDecimal || typeof opts.engShift === 'number' || settings.numFmt === 'FIX' || settings.numFmt === 'SCI';
    if (!useDecimal && res.exact && res.exact.fitsDisplayLimit()) {
      const exFmt = formatExact(res.exact, settings, opts);
      if (exFmt) return exFmt;
    }
    return formatDec(res.dec, settings, opts);
  }

  const api = { formatValue, formatDec, formatExact, formatDMS, formatComplex, formatPFact, escHtml };
  F789.Formatter = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
