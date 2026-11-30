import { config } from '../../config.js';
import { createFileStore } from './fileStore.js';

let store;

export async function initDb(override) {
  if (override) return (store = override);
  if (config.mongoUri) {
    const { createMongoStore } = await import('./mongoStore.js');
    store = await createMongoStore(config.mongoUri, config.mongoDb);
  } else {
    store = await createFileStore(config.dataFile);
  }
  return store;
}

export const db = {
  get merchants() { return store.collection('merchants'); },
  get customers() { return store.collection('customers'); },
  get memberships() { return store.collection('memberships'); },
  get activity() { return store.collection('activity'); },
  get store() { return store; },
};
