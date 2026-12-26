/**
 * The variables hosting platforms and services set by themselves, as schemas to
 * spread into yours:
 *
 *   defineEnv({ schema: { ...vercel, DATABASE_URL: e.url() } })
 *
 * Everything a platform sets is optional, since it is absent on your own
 * machine. What a service cannot work without is required.
 */
import { boolean, enumOf, int, port, string, url } from './coercers.js';

const text = () => string().optional();
const flag = () => boolean().optional();
const link = () => url().optional();

/** https://vercel.com/docs/environment-variables/system-environment-variables */
export const vercel = {
  VERCEL: flag(),
  CI: flag(),
  VERCEL_ENV: enumOf(['production', 'preview', 'development']).optional(),
  VERCEL_TARGET_ENV: text(),
  /** Hostnames, without `https://`. */
  VERCEL_URL: text(),
  VERCEL_BRANCH_URL: text(),
  VERCEL_PROJECT_PRODUCTION_URL: text(),
  VERCEL_REGION: text(),
  VERCEL_DEPLOYMENT_ID: text(),
  VERCEL_PROJECT_ID: text(),
  VERCEL_SKEW_PROTECTION_ENABLED: flag(),
  VERCEL_AUTOMATION_BYPASS_SECRET: text(),
  VERCEL_GIT_PROVIDER: text(),
  VERCEL_GIT_REPO_SLUG: text(),
  VERCEL_GIT_REPO_OWNER: text(),
  VERCEL_GIT_REPO_ID: text(),
  VERCEL_GIT_COMMIT_REF: text(),
  VERCEL_GIT_COMMIT_SHA: text(),
  VERCEL_GIT_COMMIT_MESSAGE: text(),
  VERCEL_GIT_COMMIT_AUTHOR_LOGIN: text(),
  VERCEL_GIT_COMMIT_AUTHOR_NAME: text(),
  VERCEL_GIT_PREVIOUS_SHA: text(),
  VERCEL_GIT_PULL_REQUEST_ID: text(),
};

/** https://docs.netlify.com/configure-builds/environment-variables */
export const netlify = {
  NETLIFY: flag(),
  CI: flag(),
  BUILD_ID: text(),
  CONTEXT: text(),
  REPOSITORY_URL: text(),
  BRANCH: text(),
  HEAD: text(),
  COMMIT_REF: text(),
  PULL_REQUEST: flag(),
  REVIEW_ID: text(),
  URL: link(),
  DEPLOY_URL: link(),
  DEPLOY_PRIME_URL: link(),
  DEPLOY_ID: text(),
  SITE_NAME: text(),
  SITE_ID: text(),
};

/** https://developers.cloudflare.com/pages/configuration/build-configuration */
export const cloudflarePages = {
  CI: flag(),
  CF_PAGES: flag(),
  CF_PAGES_COMMIT_SHA: text(),
  CF_PAGES_BRANCH: text(),
  CF_PAGES_URL: link(),
};

/** https://render.com/docs/environment-variables */
export const render = {
  RENDER: flag(),
  IS_PULL_REQUEST: flag(),
  RENDER_DISCOVERY_SERVICE: text(),
  RENDER_EXTERNAL_HOSTNAME: text(),
  RENDER_EXTERNAL_URL: link(),
  RENDER_GIT_BRANCH: text(),
  RENDER_GIT_COMMIT: text(),
  RENDER_GIT_REPO_SLUG: text(),
  RENDER_INSTANCE_ID: text(),
  RENDER_SERVICE_ID: text(),
  RENDER_SERVICE_NAME: text(),
  RENDER_SERVICE_TYPE: text(),
};

/** https://docs.railway.com/reference/variables */
export const railway = {
  RAILWAY_PUBLIC_DOMAIN: text(),
  RAILWAY_PRIVATE_DOMAIN: text(),
  RAILWAY_TCP_PROXY_DOMAIN: text(),
  RAILWAY_TCP_PROXY_PORT: port().optional(),
  RAILWAY_TCP_APPLICATION_PORT: port().optional(),
  RAILWAY_PROJECT_NAME: text(),
  RAILWAY_PROJECT_ID: text(),
  RAILWAY_ENVIRONMENT_NAME: text(),
  RAILWAY_ENVIRONMENT_ID: text(),
  RAILWAY_SERVICE_NAME: text(),
  RAILWAY_SERVICE_ID: text(),
  RAILWAY_REPLICA_ID: text(),
  RAILWAY_DEPLOYMENT_ID: text(),
  RAILWAY_VOLUME_NAME: text(),
  RAILWAY_VOLUME_MOUNT_PATH: text(),
  RAILWAY_GIT_COMMIT_SHA: text(),
  RAILWAY_GIT_COMMIT_MESSAGE: text(),
  RAILWAY_GIT_AUTHOR: text(),
  RAILWAY_GIT_BRANCH: text(),
  RAILWAY_GIT_REPO_NAME: text(),
  RAILWAY_GIT_REPO_OWNER: text(),
};

/** https://fly.io/docs/machines/runtime-environment */
export const fly = {
  FLY_APP_NAME: text(),
  FLY_MACHINE_ID: text(),
  FLY_ALLOC_ID: text(),
  FLY_REGION: text(),
  FLY_PUBLIC_IP: text(),
  FLY_PRIVATE_IP: text(),
  FLY_IMAGE_REF: text(),
  FLY_MACHINE_VERSION: text(),
  FLY_PROCESS_GROUP: text(),
  FLY_VM_MEMORY_MB: int().optional(),
  PRIMARY_REGION: text(),
};

/** https://docs.github.com/actions/reference/workflows-and-actions/variables */
export const githubActions = {
  CI: flag(),
  GITHUB_ACTIONS: flag(),
  GITHUB_ACTOR: text(),
  GITHUB_EVENT_NAME: text(),
  GITHUB_JOB: text(),
  GITHUB_REF: text(),
  GITHUB_REF_NAME: text(),
  GITHUB_HEAD_REF: text(),
  GITHUB_BASE_REF: text(),
  GITHUB_REPOSITORY: text(),
  GITHUB_REPOSITORY_OWNER: text(),
  GITHUB_RUN_ID: text(),
  GITHUB_RUN_NUMBER: int().optional(),
  GITHUB_RUN_ATTEMPT: int().optional(),
  GITHUB_SERVER_URL: link(),
  GITHUB_SHA: text(),
  GITHUB_WORKFLOW: text(),
};

/** Neon's Postgres integration. */
export const neon = {
  DATABASE_URL: url().secret(),
  DATABASE_URL_UNPOOLED: url().secret().optional(),
  PGHOST: text(),
  PGHOST_UNPOOLED: text(),
  PGUSER: text(),
  PGDATABASE: text(),
  PGPASSWORD: text(),
};

/** Supabase, for server code. The two `NEXT_PUBLIC_` ones belong in `client`. */
export const supabase = {
  SUPABASE_URL: url(),
  SUPABASE_ANON_KEY: text(),
  SUPABASE_SERVICE_ROLE_KEY: string().secret().optional(),
  SUPABASE_JWT_SECRET: string().secret().optional(),
  POSTGRES_URL: url().secret().optional(),
  POSTGRES_PRISMA_URL: url().secret().optional(),
  POSTGRES_URL_NON_POOLING: url().secret().optional(),
};

/** Upstash Redis over REST. */
export const upstashRedis = {
  UPSTASH_REDIS_REST_URL: url(),
  UPSTASH_REDIS_REST_TOKEN: string().secret(),
};
