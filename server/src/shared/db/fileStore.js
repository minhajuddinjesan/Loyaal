// A tiny JSON-file database so the app runs with zero setup.
// Same API as mongoStore.js; switch by setting MONGODB_URI.
import fs from 'node:fs';
import path from 'node:path';

// Supports exact matches and { $in: [...] } (the same subset of MongoDB the app uses).
const matches = (doc, filter) => Object.entries(filter).every(([k, v]) => (v && typeof v === 'object' && Array.isArray(v.$in) ? v.$in.includes(doc[k]) : doc[k] === v));
const clone = (v) => structuredClone(v);

export async function createFileStore(file) {
  let data = {};
  if (fs.existsSync(file)) {
    try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { data = {}; }
  }
  let timer = null;
  const persist = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data));
      fs.renameSync(tmp, file);
    }, 150);
  };
  const list = (name) => (data[name] ||= []);

  const collection = (name) => ({
    async find(filter = {}, { sort, limit, skip } = {}) {
      let rows = list(name).filter((d) => matches(d, filter));
      if (sort) {
        const [[key, dir]] = Object.entries(sort);
        rows = [...rows].sort((a, b) => (a[key] > b[key] ? dir : a[key] < b[key] ? -dir : 0));
      }
      if (skip) rows = rows.slice(skip);
      if (limit) rows = rows.slice(0, limit);
      return clone(rows);
    },
    async findOne(filter) {
      const row = list(name).find((d) => matches(d, filter));
      return row ? clone(row) : null;
    },
    async count(filter = {}) {
      return list(name).filter((d) => matches(d, filter)).length;
    },
    async insert(doc) {
      list(name).push(clone(doc));
      persist();
      return clone(doc);
    },
    async update(_id, patch) {
      const row = list(name).find((d) => d._id === _id);
      if (!row) return null;
      Object.assign(row, clone(patch));
      persist();
      return clone(row);
    },
    async remove(_id) {
      data[name] = list(name).filter((d) => d._id !== _id);
      persist();
    },
    async removeMany(filter) {
      data[name] = list(name).filter((d) => !matches(d, filter));
      persist();
    },
  });

  return {
    kind: 'file',
    collection,
    async flush() {
      clearTimeout(timer);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(data));
    },
    async reset() { data = {}; persist(); },
    async trim(name, max) {
      const rows = list(name);
      if (rows.length > max) { rows.sort((a, b) => (a.at < b.at ? -1 : 1)); data[name] = rows.slice(-max); persist(); }
    },
  };
}
