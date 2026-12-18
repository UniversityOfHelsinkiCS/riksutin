import Redis from 'ioredis'
import { RedisStore } from 'connect-redis'

import { REDIS_HOST } from '@server/config'
import { LOG_CACHE } from '@userconfig'

import { Cache } from '@dbmodels'
import logger from './logger'

export const redis = new Redis({
  host: REDIS_HOST,
  port: 6379,
})

export const redisStore = new RedisStore({
  client: redis,
})

export const get = async <T>(key: string): Promise<T | null> => {
  const value = await redis.get(key)
  return JSON.parse(value ?? 'null')
}

export const getPermanent = async (key: string) => {
  const row = await Cache.findOne({ where: { key } })

  return row?.value
}

export const setPermanent = async <T>(key: string, value: T) => {
  // we are also saving the cached data to psql, just in case if something blows up...
  const existing = await Cache.findOne({ where: { key } })
  if (existing) {
    await existing.update({ value: value as unknown as object })
  } else {
    await Cache.create({ key, value: value as unknown as object })
  }

  await redis.set(key, JSON.stringify(value))
}

export const logCache = (message: string, key: string) => {
  if (LOG_CACHE) {
    logger.info(`cache: ${message}`, { key })
  }
}

// Redis, then Postgres (refilling Redis), then null; never fetches
export const getCached = async <T>(key: string): Promise<T | null> => {
  const cached = await get<T>(key)
  if (cached !== null) {
    logCache('from redis', key)
    return cached
  }

  const stored = (await getPermanent(key)) as T | undefined
  if (stored === undefined || stored === null) {
    logCache('empty', key)
    return null
  }

  logCache('from postgres', key)
  await redis.set(key, JSON.stringify(stored))
  return stored
}

// where getCached would find the key, without refilling Redis
export const cachedIn = async (key: string): Promise<'redis' | 'db' | null> => {
  if (await redis.exists(key)) {
    return 'redis'
  }
  return (await Cache.count({ where: { key } })) ? 'db' : null
}

export const countPermanent = (keys: string[]) => Cache.count({ where: { key: keys } })
