/**
 * Supabase giả trong bộ nhớ, đủ dùng cho test: thay hẳn config/database nên test
 * không thể chạm DB thật. Gọi install() TRƯỚC khi require app hay service.
 */
const crypto = require('crypto');
const path = require('path');

const UNIQUE = {
  courses: [(r) => r.slug],
  course_orders: [
    (r) => r.code,
    (r) => (r.status === 'pending' && r.student_id ? `${r.course_id}|${r.student_id}` : null),
  ],
  profiles: [(r) => r.email],
  student_shop_purchases: [(r) => `${r.student_id}|${r.item_id}`],
  student_game_saves: [(r) => `${r.student_id}|${r.item_slug}`],
  finances: [(r) => (r.reference_type === 'course_order' ? r.reference_id : null)],
};
const DEFAULTS = {
  courses: () => ({
    status: 'draft', price: 0, sort_order: 0, class_id: null, preview_lesson_ids: [], outcomes: [],
  }),
  course_orders: () => ({ status: 'pending', confirming_at: null, admin_note: null, paid_at: null }),
};
const EMBED_TABLES = { class: 'classes', course: 'courses' };

const like = (pattern) => new RegExp(
  `^${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')}$`, 'i',
);
const OPS = {
  eq: (a, b) => a === b,
  neq: (a, b) => a !== b,
  is: (a, b) => (b === 'null' ? a == null : a === b),
  lt: (a, b) => a != null && a < b,
  lte: (a, b) => a != null && a <= b,
  gt: (a, b) => a != null && a > b,
  gte: (a, b) => a != null && a >= b,
  ilike: (a, b) => like(b).test(a ?? ''),
};

const install = () => {
  const db = {};
  const hooks = {};
  const table = (name) => (db[name] ||= []);

  class Query {
    constructor(name) { this.name = name; this.filters = []; this.sorts = []; this.op = 'select'; }

    select(columns = '*', options = {}) { this.columns = columns; this.options = options; return this; }

    insert(values) { this.op = 'insert'; this.values = values; return this; }

    upsert(values, { onConflict = 'id' } = {}) {
      this.op = 'insert'; this.values = values; this.conflict = onConflict.split(','); return this;
    }

    update(values) { this.op = 'update'; this.values = values; return this; }

    delete() { this.op = 'delete'; return this; }

    in(col, list) { this.filters.push((r) => list.includes(r[col])); return this; }

    or(expr) {
      const tests = expr.split(',').map((part) => {
        const [, col, op, value] = part.match(/^(\w+)\.(\w+)\.(.*)$/);
        return (r) => OPS[op](r[col], value.replace(/^"|"$/g, ''));
      });
      this.filters.push((r) => tests.some((t) => t(r)));
      return this;
    }

    order(col, { ascending = true } = {}) { this.sorts.push([col, ascending ? 1 : -1]); return this; }

    limit(n) { return this.range(0, n - 1); }

    range(from, to) { this.slice = [from, to + 1]; return this; }

    single() { this.one = 'single'; return this; }

    maybeSingle() { this.one = 'maybe'; return this; }

    shape(row) {
      const names = (this.columns || '*').replace(/[\w:!]+\([^)]*\)/g, '').split(',').map((c) => c.trim());
      const out = names.includes('*')
        ? { ...row }
        : Object.fromEntries(names.filter(Boolean).map((c) => [c, row[c]]));
      for (const [, alias] of (this.columns || '').matchAll(/(\w+):\w+\(/g)) {
        out[alias] = table(EMBED_TABLES[alias]).find((r) => r.id === row[`${alias}_id`]) || null;
      }
      if (/(^|,)\s*assignments\(/.test(this.columns || '')) {
        out.assignments = table('assignments').find((r) => r.id === row.assignment_id) || null;
      }
      return out;
    }

    violates(row) {
      return (UNIQUE[this.name] || []).some((key) => key(row) != null
        && table(this.name).some((r) => r !== row && r.id !== row.id && key(r) === key(row)));
    }

    run() {
      const hooked = hooks[`${this.name}.${this.op}`]?.(this);
      if (hooked) return hooked;

      const rows = table(this.name);
      let hit;
      if (this.op === 'insert') {
        const old = (v) => this.conflict && rows.find((r) => this.conflict.every((c) => r[c] === v[c]));
        const values = [].concat(this.values);
        const merged = values.filter(old).map((v) => Object.assign(old(v), v));
        const fresh = values.filter((v) => !merged.some((r) => this.conflict.every((c) => r[c] === v[c])));
        hit = fresh.map((v) => ({
          id: crypto.randomUUID(), created_at: new Date().toISOString(), ...DEFAULTS[this.name]?.(), ...v,
        }));
        if (hit.some((r) => this.violates(r))) return { data: null, error: { code: '23505', message: 'duplicate' } };
        rows.push(...hit);
        hit = [...merged, ...hit];
      } else {
        hit = rows.filter((r) => this.filters.every((f) => f(r)));
        if (this.op === 'update') {
          if (hit.some((r) => this.violates({ ...r, ...this.values }))) {
            return { data: null, error: { code: '23505', message: 'duplicate' } };
          }
          hit.forEach((r) => Object.assign(r, this.values));
        }
        if (this.op === 'delete') db[this.name] = rows.filter((r) => !hit.includes(r));
      }

      const count = hit.length;
      hit = [...hit];
      for (const [col, dir] of [...this.sorts].reverse()) {
        hit.sort((a, b) => (a[col] === b[col] ? 0 : (a[col] > b[col] ? dir : -dir)));
      }
      if (this.slice) hit = hit.slice(...this.slice);
      hit = hit.slice(0, 1000); // PostgREST không trả quá 1000 dòng một lần
      const data = this.options?.head ? null : hit.map((r) => this.shape(r));
      if (!this.one) return { data, count, error: null };
      if (this.one === 'single' && data.length !== 1) return { data: null, error: { code: 'PGRST116', message: 'no rows' } };
      return { data: data[0] || null, error: null };
    }

    // Nhường một nhịp như gọi mạng thật, để hai request song song đan xen nhau
    then(resolve, reject) {
      return new Promise((r) => { setImmediate(r); }).then(() => this.run()).then(resolve, reject);
    }
  }
  for (const op of ['eq', 'neq', 'lt', 'lte', 'gt', 'gte', 'ilike']) {
    Query.prototype[op] = function filter(col, value) {
      this.filters.push((r) => OPS[op](r[col], value));
      return this;
    };
  }

  const file = path.join(__dirname, '../../src/config/database.js');
  require.cache[file] = {
    id: file, filename: file, loaded: true, exports: { supabase: { from: (name) => new Query(name) } },
  };
  return {
    table,
    hooks,
    reset(seed) {
      for (const key of Object.keys(db)) delete db[key];
      for (const key of Object.keys(hooks)) delete hooks[key];
      Object.assign(db, structuredClone(seed));
    },
  };
};

module.exports = { install };
