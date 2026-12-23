/* Canon F-789SGA — 2D Natural Textbook Expression Tree & Cursor Editor
 * Supports both Maths (2D template slots) and Line (flat token sequence) modes.
 * Input capacity: 99 bytes; low-memory cursor triggers when remaining < 10 bytes (Manual p.8).
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const CalcError = F789.CalcError || require('../math/decimal.js').CalcError;

  const MAX_BYTES = 99;
  const LOW_MEM_THRESHOLD = 90;

  let _uid = 1;
  function nextId() { return _uid++; }

  // Slot definition helper: each template has named child arrays (slots)
  function slotOrder(node) {
    switch (node.type) {
      case 'frac':      return ['num', 'den'];
      case 'mixedFrac': return ['whole', 'num', 'den'];
      case 'sqrt':      return ['body'];
      case 'cbrt':      return ['body'];
      case 'nthRoot':   return ['index', 'body'];
      case 'pow':       return ['exp'];
      case 'logBase':   return ['base', 'arg'];
      case 'abs':       return ['body'];
      case 'integral':  return ['expr', 'lower', 'upper'];
      case 'deriv':     return ['expr', 'point'];
      case 'sum':       return ['expr', 'lower', 'upper'];
      case 'prod':      return ['expr', 'lower', 'upper'];
      default:          return [];
    }
  }

  function isTemplate(node) {
    return slotOrder(node).length > 0;
  }

  function makeTemplate(type) {
    const node = { id: nextId(), type, bytes: 2 };
    for (const s of slotOrder(node)) node[s] = [];
    if (type === 'integral') node.bytes = 6;
    else if (type === 'deriv') node.bytes = 5;
    else if (type === 'sum' || type === 'prod') node.bytes = 5;
    else if (type === 'logBase') node.bytes = 4;
    else if (type === 'mixedFrac') node.bytes = 3;
    else if (type === 'nthRoot') node.bytes = 3;
    return node;
  }

  function makeAtom(props) {
    return Object.assign({ id: nextId(), bytes: 1 }, props);
  }

  function cloneSeq(seq) {
    return seq.map(n => {
      const c = Object.assign({}, n);
      for (const s of slotOrder(n)) {
        c[s] = cloneSeq(n[s]);
      }
      return c;
    });
  }

  function countBytesSeq(seq) {
    let total = 0;
    for (const n of seq) {
      total += (n.bytes || 1);
      for (const s of slotOrder(n)) {
        total += countBytesSeq(n[s]);
      }
    }
    return total;
  }

  // Cursor path is an array of frames:
  // [{ seq, index }] — last frame is where insertion happens;
  // earlier frames reference parent template node: { seq, index, node, slot }
  // Simpler representation: store root: [] and path: [{ nodeId, slot }, ...] + index (position in current seq)
  class ExprTree {
    constructor(rootSeq, path, index) {
      this.root = rootSeq || [];
      this.path = path || []; // [{ nodeId, slot }]
      this.index = typeof index === 'number' ? index : this.root.length;
    }

    clone() {
      return new ExprTree(
        cloneSeq(this.root),
        this.path.map(p => ({ nodeId: p.nodeId, slot: p.slot })),
        this.index
      );
    }

    isEmpty() {
      return this.root.length === 0;
    }

    byteCount() {
      return countBytesSeq(this.root);
    }

    isLowMemory() {
      return this.byteCount() >= LOW_MEM_THRESHOLD;
    }

    clear() {
      this.root = [];
      this.path = [];
      this.index = 0;
    }

    _resolveFrames() {
      // Returns array of { seq, parentNode, parentSeq, parentIndex, slot }
      const frames = [{ seq: this.root, parentNode: null, parentSeq: null, parentIndex: -1, slot: null }];
      let curSeq = this.root;
      for (const step of this.path) {
        const idx = curSeq.findIndex(n => n.id === step.nodeId);
        if (idx < 0) return frames; // safety fallback
        const node = curSeq[idx];
        const childSeq = node[step.slot];
        if (!childSeq) return frames;
        frames.push({ seq: childSeq, parentNode: node, parentSeq: curSeq, parentIndex: idx, slot: step.slot });
        curSeq = childSeq;
      }
      return frames;
    }

    currentSeq() {
      const frames = this._resolveFrames();
      return frames[frames.length - 1].seq;
    }

    currentFrame() {
      const frames = this._resolveFrames();
      return frames[frames.length - 1];
    }

    canInsertBytes(b) {
      return (this.byteCount() + (b || 1)) <= MAX_BYTES;
    }

    insertNode(node, overwrite) {
      const b = node.bytes || 1;
      if (!this.canInsertBytes(b)) {
        return false; // silently ignore when 99-byte buffer full (real hardware behavior)
      }
      const seq = this.currentSeq();
      if (overwrite && this.index < seq.length && !isTemplate(seq[this.index])) {
        seq[this.index] = node;
      } else {
        seq.splice(this.index, 0, node);
      }
      this.index += 1;
      return true;
    }

    insertAtom(props, overwrite) {
      return this.insertNode(makeAtom(props), overwrite);
    }

    // Inserts a 2D template and places cursor in its initial slot
    insertTemplate(type, initialSlot) {
      const tpl = makeTemplate(type);
      if (!this.canInsertBytes(tpl.bytes)) return false;
      const seq = this.currentSeq();

      // Special smart wrap for fraction: if preceded by digits/var/const/close-paren/pow,
      // move that preceding operand into numerator! (Canon Maths mode behavior)
      if (type === 'frac' && this.index > 0) {
        const start = this._findOperandStart(seq, this.index);
        if (start < this.index) {
          const moved = seq.splice(start, this.index - start);
          this.index = start;
          tpl.num = moved;
          seq.splice(this.index, 0, tpl);
          this.path.push({ nodeId: tpl.id, slot: 'den' });
          this.index = 0;
          return true;
        }
      }

      seq.splice(this.index, 0, tpl);
      const slots = slotOrder(tpl);
      const targetSlot = initialSlot || slots[0];
      this.path.push({ nodeId: tpl.id, slot: targetSlot });
      this.index = 0;
      return true;
    }

    _findOperandStart(seq, endIdx) {
      let i = endIdx - 1;
      if (i < 0) return endIdx;
      const last = seq[i];
      // Don't wrap operators, open parens, commas, colons, eq
      if (last.type === 'op' || last.type === 'lparen' || last.type === 'comma' || last.type === 'colon' || last.type === 'eq' || last.type === 'fn') {
        return endIdx;
      }
      // If close paren, match backwards to open paren
      if (last.type === 'rparen') {
        let depth = 0;
        while (i >= 0) {
          if (seq[i].type === 'rparen') depth++;
          else if (seq[i].type === 'lparen' || seq[i].type === 'fn') {
            depth--;
            if (depth === 0) return i;
          }
          i--;
        }
        return endIdx;
      }
      // Digits / dot sequence
      if (last.type === 'digit' || last.type === 'dot') {
        while (i > 0 && (seq[i - 1].type === 'digit' || seq[i - 1].type === 'dot')) i--;
        return i;
      }
      // Single atom/template operand (e.g. π, √2, X)
      return i;
    }

    // Delete character before cursor (Insert mode) or at cursor (Overwrite mode)
    deleteBack() {
      const frames = this._resolveFrames();
      const cur = frames[frames.length - 1];
      if (this.index > 0) {
        const prev = cur.seq[this.index - 1];
        if (isTemplate(prev)) {
          // If fraction has content in num and den is empty, unwrap num back into parent
          if (prev.type === 'frac' && prev.num.length > 0 && prev.den.length === 0) {
            cur.seq.splice(this.index - 1, 1, ...prev.num);
            this.index = this.index - 1 + prev.num.length;
            return true;
          }
          // Step inside last slot of template to delete from inside (or delete empty template)
          const slots = slotOrder(prev);
          const allEmpty = slots.every(s => prev[s].length === 0);
          if (allEmpty) {
            cur.seq.splice(this.index - 1, 1);
            this.index -= 1;
            return true;
          }
          // Enter last non-empty slot
          const lastSlot = slots[slots.length - 1];
          this.path.push({ nodeId: prev.id, slot: lastSlot });
          this.index = prev[lastSlot].length;
          return this.deleteBack();
        }
        cur.seq.splice(this.index - 1, 1);
        this.index -= 1;
        return true;
      }
      // At index 0 inside a template slot
      if (cur.parentNode) {
        const node = cur.parentNode;
        const slots = slotOrder(node);
        const sIdx = slots.indexOf(cur.slot);
        if (sIdx > 0) {
          // Move to end of previous slot
          const prevSlot = slots[sIdx - 1];
          this.path[this.path.length - 1].slot = prevSlot;
          this.index = node[prevSlot].length;
          return true;
        }
        // In first slot at index 0: unwrap or remove template
        this.path.pop();
        const bodyContent = cur.seq.slice();
        if (node.type === 'frac' && node.den.length > 0 && node.num.length === 0) {
          cur.parentSeq.splice(cur.parentIndex, 1, ...node.den);
          this.index = cur.parentIndex;
        } else if (bodyContent.length > 0 && slots.slice(1).every(s => node[s].length === 0)) {
          cur.parentSeq.splice(cur.parentIndex, 1, ...bodyContent);
          this.index = cur.parentIndex;
        } else if (slots.every(s => node[s].length === 0)) {
          cur.parentSeq.splice(cur.parentIndex, 1);
          this.index = cur.parentIndex;
        } else {
          cur.parentSeq.splice(cur.parentIndex, 1, ...bodyContent);
          this.index = cur.parentIndex;
        }
        return true;
      }
      return false;
    }

    deleteAt() {
      const seq = this.currentSeq();
      if (this.index < seq.length) {
        seq.splice(this.index, 1);
        return true;
      }
      return false;
    }

    // ---- Cursor Navigation ----
    moveLeft() {
      const frames = this._resolveFrames();
      const cur = frames[frames.length - 1];
      if (this.index > 0) {
        const prev = cur.seq[this.index - 1];
        if (isTemplate(prev)) {
          const slots = slotOrder(prev);
          const lastSlot = slots[slots.length - 1];
          this.path.push({ nodeId: prev.id, slot: lastSlot });
          this.index = prev[lastSlot].length;
          return true;
        }
        this.index -= 1;
        return true;
      }
      if (cur.parentNode) {
        const node = cur.parentNode;
        const slots = slotOrder(node);
        const sIdx = slots.indexOf(cur.slot);
        if (sIdx > 0) {
          const prevSlot = slots[sIdx - 1];
          this.path[this.path.length - 1].slot = prevSlot;
          this.index = node[prevSlot].length;
          return true;
        }
        this.path.pop();
        this.index = cur.parentIndex;
        return true;
      }
      // At very start -> wrap to end (Canon Manual p.8!)
      this.moveToEnd();
      return false;
    }

    moveRight() {
      const frames = this._resolveFrames();
      const cur = frames[frames.length - 1];
      if (this.index < cur.seq.length) {
        const next = cur.seq[this.index];
        if (isTemplate(next)) {
          const slots = slotOrder(next);
          this.path.push({ nodeId: next.id, slot: slots[0] });
          this.index = 0;
          return true;
        }
        this.index += 1;
        return true;
      }
      if (cur.parentNode) {
        const node = cur.parentNode;
        const slots = slotOrder(node);
        const sIdx = slots.indexOf(cur.slot);
        if (sIdx < slots.length - 1) {
          const nextSlot = slots[sIdx + 1];
          this.path[this.path.length - 1].slot = nextSlot;
          this.index = 0;
          return true;
        }
        this.path.pop();
        this.index = cur.parentIndex + 1;
        return true;
      }
      // At very end -> wrap to start (Canon Manual p.8!)
      this.moveToStart();
      return false;
    }

    moveUp() {
      const cur = this.currentFrame();
      if (!cur.parentNode) return false;
      const t = cur.parentNode.type;
      const s = cur.slot;
      if (t === 'frac' && s === 'den') { this._switchSlot('num'); return true; }
      if (t === 'mixedFrac' && s === 'den') { this._switchSlot('num'); return true; }
      if ((t === 'integral' || t === 'sum' || t === 'prod') && (s === 'lower' || s === 'expr')) { this._switchSlot('upper'); return true; }
      if (t === 'nthRoot' && s === 'body') { this._switchSlot('index'); return true; }
      return false;
    }

    moveDown() {
      const cur = this.currentFrame();
      if (!cur.parentNode) return false;
      const t = cur.parentNode.type;
      const s = cur.slot;
      if (t === 'frac' && s === 'num') { this._switchSlot('den'); return true; }
      if (t === 'mixedFrac' && s === 'num') { this._switchSlot('den'); return true; }
      if ((t === 'integral' || t === 'sum' || t === 'prod') && (s === 'upper' || s === 'expr')) { this._switchSlot('lower'); return true; }
      if (t === 'nthRoot' && s === 'index') { this._switchSlot('body'); return true; }
      return false;
    }

    _switchSlot(slot) {
      const cur = this.currentFrame();
      this.path[this.path.length - 1].slot = slot;
      this.index = Math.min(this.index, cur.parentNode[slot].length);
    }

    moveToStart() {
      this.path = [];
      this.index = 0;
    }

    moveToEnd() {
      this.path = [];
      this.index = this.root.length;
    }

    // ---- Serialization to plain text (for Line mode display / History / Debug) ----
    toPlainString(seq) {
      const arr = seq || this.root;
      let out = '';
      for (const n of arr) {
        if (!isTemplate(n)) {
          out += (n.text !== undefined ? n.text : n.label || n.value || '');
        } else {
          switch (n.type) {
            case 'frac':      out += `(${this.toPlainString(n.num)})/(${this.toPlainString(n.den)})`; break;
            case 'mixedFrac': out += `(${this.toPlainString(n.whole)} ${this.toPlainString(n.num)}/${this.toPlainString(n.den)})`; break;
            case 'sqrt':      out += `√(${this.toPlainString(n.body)})`; break;
            case 'cbrt':      out += `³√(${this.toPlainString(n.body)})`; break;
            case 'nthRoot':   out += `(${this.toPlainString(n.index)})√(${this.toPlainString(n.body)})`; break;
            case 'pow':       out += `^(${this.toPlainString(n.exp)})`; break;
            case 'logBase':   out += `log_${this.toPlainString(n.base)}(${this.toPlainString(n.arg)})`; break;
            case 'abs':       out += `Abs(${this.toPlainString(n.body)})`; break;
            case 'integral':  out += `∫(${this.toPlainString(n.expr)},${this.toPlainString(n.lower)},${this.toPlainString(n.upper)})`; break;
            case 'deriv':     out += `d/dx(${this.toPlainString(n.expr)},${this.toPlainString(n.point)})`; break;
            case 'sum':       out += `∑(${this.toPlainString(n.expr)},${this.toPlainString(n.lower)},${this.toPlainString(n.upper)})`; break;
            case 'prod':      out += `∏(${this.toPlainString(n.expr)},${this.toPlainString(n.lower)},${this.toPlainString(n.upper)})`; break;
          }
        }
      }
      return out;
    }

    // ---- Extract unique user variable names (for CALC / SOLVE) ----
    extractVars(seq) {
      const seen = [];
      const walk = (arr) => {
        for (const n of arr) {
          if (n.type === 'var' && n.value !== 'Ans') {
            if (!seen.includes(n.value)) seen.push(n.value);
          }
          for (const s of slotOrder(n)) walk(n[s]);
        }
      };
      walk(seq || this.root);
      return seen;
    }

    // ---- Flatten to Parser Token Array (preserves template AST directly!) ----
    toTokens(seq) {
      const arr = seq || this.root;
      return arr.slice();
    }
  }

  const api = {
    ExprTree,
    makeAtom,
    makeTemplate,
    slotOrder,
    isTemplate,
    cloneSeq,
    countBytesSeq,
    MAX_BYTES,
    LOW_MEM_THRESHOLD
  };
  F789.ExprTree = ExprTree;
  F789.ExprUtil = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
