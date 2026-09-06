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
      retryStrategy: () => null, // Don't loop endlessly if local redis is off
      enableOfflineQueue: false
    });

    redisClient.on('connect', () => {
      isRedisConnected = true;
      console.log('[Redis] Connected to Redis successfully');
    });

    redisClient.on('error', (err) => {
      isRedisConnected = false;
      // Suppress noisy continuous error logs, fallback active
    });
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
  memoryCache.set(key, {
    value,
    expiry: Date.now() + ttlSeconds * 1000
  });
};

export const deleteCache = async (patternOrKey) => {
  try {
    if (isRedisConnected && redisClient) {
      if (patternOrKey.includes('*')) {
        const keys = await redisClient.keys(patternOrKey);
        if (keys.length > 0) {
          await redisClient.del(...keys);
        }
      } else {
        await redisClient.del(patternOrKey);
      }
      return;
    }
  } catch (err) {
    // fallback
  }

  // Memory cache deletion
  if (patternOrKey.includes('*')) {
    const prefix = patternOrKey.replace('*', '');
    for (const k of memoryCache.keys()) {
      if (k.startsWith(prefix)) {
        memoryCache.delete(k);
      }
    }
  } else {
    memoryCache.delete(patternOrKey);
  }
};
