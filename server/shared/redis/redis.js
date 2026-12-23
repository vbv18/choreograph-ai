import { Redis } from "@upstash/redis";

// Reads UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.
// The client converts objects to JSON on set and back on get.
const redis = Redis.fromEnv();

export default redis;
