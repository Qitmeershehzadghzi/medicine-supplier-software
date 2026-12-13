import Redis from 'ioredis';

let redisClient = null;
let isRedisConnected = false;

// Fallback in-memory cache when Redis server is offline
const memoryCache = new Map();

export const initRedis = () => {
  const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
  try {
    redisClient = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      connectTimeout: 1500,
      commandTimeout: 350,
      retryStrategy: attempt => attempt <= 3 ? 250 * attempt : null,
      enableOfflineQueue: false
    });

    redisClient.on('ready', () => {
      memoryCache.clear();
      isRedisConnected = true;
      console.log('[Redis] Connected to Redis successfully');
    });

    redisClient.on('close', () => { isRedisConnected = false; });
    redisClient.on('error', () => { /* A cache failure must not stop billing. */ });
  } catch (err) {
    isRedisConnected = false;
    console.log('[Redis] Using high-speed In-Memory Cache engine.');
  }

  return { redisClient, isRedisConnected: () => isRedisConnected };
};

export const getCache = async (key) => {
  try {
    if (isRedisConnected && redisClient) {
      const data = await redisClient.get(key);
      return data ? JSON.parse(data) : null;
    }
  } catch (err) {
    // fallback
  }
  const item = memoryCache.get(key);
  if (!item) return null;
  if (item.expiry && Date.now() > item.expiry) {
    memoryCache.delete(key);
    return null;
  }
  return item.value;
};

export const setCache = async (key, value, ttlSeconds = 300) => {
  try {
    if (isRedisConnected && redisClient) {
      await redisClient.set(key, JSON.stringify(value), 'EX', ttlSeconds);
      return;
    }
  } catch (err) {
    // fallback
  }
  // Bound the fallback even if one-off search keys are never read again.
  if (memoryCache.size >= 128) memoryCache.delete(memoryCache.keys().next().value);
  memoryCache.set(key, {
    value,
    expiry: Date.now() + ttlSeconds * 1000
  });
};

export const deleteCache = async (patternOrKey) => {
  const prefix = patternOrKey.endsWith('*') ? patternOrKey.slice(0, -1) : null;
  if (prefix !== null) {
    for (const key of memoryCache.keys()) if (key.startsWith(prefix)) memoryCache.delete(key);
  } else {
    memoryCache.delete(patternOrKey);
  }
  try {
    if (isRedisConnected && redisClient) {
      if (prefix !== null) {
        let cursor = '0';
        // SCAN keeps unrelated requests responsive even with a large Redis keyspace.
        do {
          const [next, keys] = await redisClient.scan(cursor, 'MATCH', patternOrKey, 'COUNT', 100);
          if (keys.length) await redisClient.del(...keys);
          cursor = next;
        } while (cursor !== '0');
      } else {
        await redisClient.del(patternOrKey);
      }
      return;
    }
  } catch (err) {
    // fallback
  }

};
