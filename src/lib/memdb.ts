/* In-memory stand-in for the MongoDB driver, used ONLY by automated tests (BUILDPRO_MEMORY_DB=<file>).
 * It implements just the driver calls src/lib/db.ts makes and evaluates filters with `sift`
 * (a JavaScript implementation of MongoDB query operators). Data is persisted to a JSON file so a seed script
 * and a server process can share it. Production uses the real `mongodb` driver. */
import fs from 'node:fs';
import sift from 'sift';

/* eslint-disable @typescript-eslint/no-explicit-any */
const clone = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

function applyUpdate(doc: any, u: any) {
  if (u.$set) Object.assign(doc, clone(u.$set));
  if (u.$unset) for (const k of Object.keys(u.$unset)) delete doc[k];
  if (u.$inc) for (const [k, v] of Object.entries(u.$inc)) doc[k] = (doc[k] ?? 0) + (v as number);
}

class MemCollection {
  constructor(private db: MemoryDb, private name: string) {}
  private get docs(): any[] {
    return (this.db.data[this.name] ??= []);
  }
  find(filter: any = {}, opts: any = {}) {
    let rows = this.docs.filter(sift(filter));
    if (opts.sort) {
      const keys = Object.entries(opts.sort) as [string, 1 | -1][];
      rows = [...rows].sort((a, b) => {
        for (const [k, dir] of keys) {
          if (a[k] === b[k]) continue;
          return (a[k] > b[k] ? 1 : -1) * dir;
        }
        return 0;
      });
    }
    if (opts.limit) rows = rows.slice(0, opts.limit);
    return { toArray: async () => clone(rows) };
  }
  async findOne(filter: any) {
    const r = this.docs.find(sift(filter));
    return r ? clone(r) : null;
  }
  async insertOne(doc: any) {
    this.docs.push(clone({ _id: `${this.name}-${this.docs.length + 1}-${Math.random()}`, ...doc }));
    this.db.save();
    return { acknowledged: true };
  }
  async updateOne(filter: any, u: any, opts: any = {}) {
    const r = this.docs.find(sift(filter));
    if (r) applyUpdate(r, u);
    else if (opts.upsert) {
      const d: any = { _id: filter._id ?? `${this.name}-${Math.random()}`, ...(filter._id ? {} : filter) };
      applyUpdate(d, u);
      if (u.$setOnInsert) Object.assign(d, clone(u.$setOnInsert));
      this.docs.push(d);
    }
    this.db.save();
    return { matchedCount: r ? 1 : 0 };
  }
  async updateMany(filter: any, u: any) {
    const rows = this.docs.filter(sift(filter));
    rows.forEach((r) => applyUpdate(r, u));
    this.db.save();
    return { matchedCount: rows.length };
  }
  async findOneAndUpdate(filter: any, u: any, opts: any = {}) {
    await this.updateOne(filter, u, opts);
    return this.findOne(filter);
  }
  async deleteMany(filter: any) {
    const keep = this.docs.filter((d) => !sift(filter)(d));
    this.db.data[this.name] = keep;
    this.db.save();
    return { deletedCount: 0 };
  }
  async countDocuments(filter: any = {}) {
    return this.docs.filter(sift(filter)).length;
  }
  async createIndex() {
    return 'noop';
  }
}

export class MemoryDb {
  data: Record<string, any[]> = {};
  constructor(private file: string) {
    try {
      this.data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      this.data = {};
    }
  }
  collection(name: string) {
    return new MemCollection(this, name);
  }
  save() {
    fs.writeFileSync(this.file, JSON.stringify(this.data));
  }
}
