import mongoose from 'mongoose';
import { COLLECTIONS } from '../models/PharmacyModels.js';
import { createSeedDatabase } from '../data/seedData.js';

let storageMode = 'memory';
let memoryStore = createSeedDatabase();

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function getStorageMode() {
  return storageMode;
}

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri || !uri.trim()) {
    storageMode = 'memory';
    memoryStore = createSeedDatabase();
    return storageMode;
  }

  try {
    await mongoose.connect(uri.trim(), {
      serverSelectionTimeoutMS: 4500,
    });
    storageMode = 'mongodb';
    await seedMongoIfEmpty();
    return storageMode;
  } catch (err) {
    console.warn('MongoDB unavailable; falling back to in-memory seed store:', err.message);
    storageMode = 'memory';
    memoryStore = createSeedDatabase();
    return storageMode;
  }
}

async function seedMongoIfEmpty() {
  const seed = createSeedDatabase();
  for (const [key, Model] of Object.entries(COLLECTIONS)) {
    const count = await Model.estimatedDocumentCount();
    if (count === 0 && Array.isArray(seed[key]) && seed[key].length > 0) {
      await Model.insertMany(seed[key], { ordered: false }).catch(() => {});
    }
  }
}

/**
 * Loads the complete pharmacy snapshot (from MongoDB when connected, or in-memory store).
 */
export async function readDatabaseSnapshot() {
  if (storageMode !== 'mongodb') {
    return clone(memoryStore);
  }

  const entries = await Promise.all(
    Object.entries(COLLECTIONS).map(async ([key, Model]) => {
      const docs = await Model.find({}).lean();
      return [key, Array.isArray(docs) ? docs : []];
    })
  );
  return Object.fromEntries(entries);
}

/**
 * Collection-level CRUD helpers supporting both MongoDB and fallback in-memory storage.
 */
export const dbStore = {
  async findAll(collectionKey, filterFn = null) {
    if (storageMode !== 'mongodb') {
      const list = clone(memoryStore[collectionKey] || []);
      return filterFn ? list.filter(filterFn) : list;
    }
    const docs = await COLLECTIONS[collectionKey].find({}).lean();
    const arr = Array.isArray(docs) ? docs : [];
    return filterFn ? arr.filter(filterFn) : arr;
  },

  async findById(collectionKey, id) {
    if (storageMode !== 'mongodb') {
      const found = (memoryStore[collectionKey] || []).find((doc) => doc._id === id);
      return found ? clone(found) : null;
    }
    const doc = await COLLECTIONS[collectionKey].findOne({ _id: String(id) }).lean();
    return doc || null;
  },

  async insert(collectionKey, doc, prepend = true) {
    if (storageMode !== 'mongodb') {
      const copy = clone(doc);
      if (prepend) {
        memoryStore[collectionKey].unshift(copy);
      } else {
        memoryStore[collectionKey].push(copy);
      }
      return clone(copy);
    }
    const created = await COLLECTIONS[collectionKey].create(doc);
    return created.toObject();
  },

  async replaceById(collectionKey, id, nextDoc) {
    if (storageMode !== 'mongodb') {
      const list = memoryStore[collectionKey] || [];
      const idx = list.findIndex((item) => item._id === id);
      if (idx === -1) return null;
      list[idx] = clone(nextDoc);
      return clone(list[idx]);
    }
    const updated = await COLLECTIONS[collectionKey]
      .findOneAndReplace({ _id: String(id) }, nextDoc, { returnDocument: 'after', lean: true })
      .exec();
    return updated || null;
  },

  async deleteById(collectionKey, id) {
    if (storageMode !== 'mongodb') {
      const list = memoryStore[collectionKey] || [];
      const idx = list.findIndex((item) => item._id === id);
      if (idx === -1) return false;
      list.splice(idx, 1);
      return true;
    }
    const res = await COLLECTIONS[collectionKey].deleteOne({ _id: String(id) });
    return res.deletedCount > 0;
  },
};
