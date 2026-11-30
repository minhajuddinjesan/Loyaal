import { MongoClient } from 'mongodb';

export async function createMongoStore(uri, dbName) {
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db(dbName);

  await Promise.all([
    db.collection('merchants').createIndex({ email: 1 }, { unique: true }),
    db.collection('merchants').createIndex({ slug: 1 }, { unique: true }),
    db.collection('memberships').createIndex({ merchantId: 1, customerId: 1 }, { unique: true }),
    db.collection('memberships').createIndex({ customerId: 1 }),
    db.collection('activity').createIndex({ at: -1 }),
    db.collection('activity').createIndex({ merchantId: 1, at: -1 }),
  ]);

  const collection = (name) => {
    const c = db.collection(name);
    return {
      async find(filter = {}, { sort, limit, skip } = {}) {
        let cur = c.find(filter);
        if (sort) cur = cur.sort(sort);
        if (skip) cur = cur.skip(skip);
        if (limit) cur = cur.limit(limit);
        return cur.toArray();
      },
      findOne: (filter) => c.findOne(filter),
      count: (filter = {}) => c.countDocuments(filter),
      async insert(doc) { await c.insertOne(doc); return doc; },
      async update(_id, patch) {
        return c.findOneAndUpdate({ _id }, { $set: patch }, { returnDocument: 'after' });
      },
      async remove(_id) { await c.deleteOne({ _id }); },
      async removeMany(filter) { await c.deleteMany(filter); },
    };
  };

  return {
    kind: 'mongo',
    collection,
    async flush() {},
    async reset() { await db.dropDatabase(); },
    close: () => client.close(),
  };
}
