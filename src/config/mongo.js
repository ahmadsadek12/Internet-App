const { MongoClient } = require('mongodb');
require('dotenv').config();

const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017';
const dbName = process.env.MONGO_DB_NAME || 'internet_app';

let client = null;
let db = null;

// Initialize MongoDB connection
async function connectMongo() {
  if (client) {
    return { client, db };
  }

  try {
    client = new MongoClient(mongoUri);
    await client.connect();
    db = client.db(dbName);
    console.log('✅ MongoDB connected successfully');
    return { client, db };
  } catch (error) {
    console.error('❌ MongoDB connection error:', error.message);
    throw error;
  }
}

// Get database instance
async function getDb() {
  if (!db) {
    await connectMongo();
  }
  return db;
}

// Get collection
async function getCollection(collectionName) {
  const database = await getDb();
  return database.collection(collectionName);
}

// Close connection
async function closeMongo() {
  if (client) {
    await client.close();
    client = null;
    db = null;
    console.log('MongoDB connection closed');
  }
}

// Initialize on module load
connectMongo().catch(console.error);

module.exports = {
  client,
  getDb,
  getCollection,
  closeMongo,
  connectMongo
};

