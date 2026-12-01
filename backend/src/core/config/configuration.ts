export default () => ({
  env: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '3000', 10),
  apiPrefix: process.env.API_PREFIX ?? 'api/v1',
  corsOrigins: (process.env.CORS_ORIGINS ?? '*').split(',').map((o) => o.trim()),
  database: {
    url: process.env.DATABASE_URL,
  },
  redis: {
    host: process.env.REDIS_HOST ?? 'localhost',
    port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET ?? 'change-me-access-secret',
    accessTtl: process.env.JWT_ACCESS_TTL ?? '3600s',
    refreshSecret: process.env.JWT_REFRESH_SECRET ?? 'change-me-refresh-secret',
    refreshTtl: process.env.JWT_REFRESH_TTL ?? '30d',
  },
  otp: {
    ttlSeconds: parseInt(process.env.OTP_TTL_SECONDS ?? '120', 10),
    length: parseInt(process.env.OTP_LENGTH ?? '6', 10),
  },
  customerVerification:
    (process.env.CUSTOMER_VERIFICATION ?? 'false').toLowerCase() === 'true',
  loyalty: {
    // wallet currency credited per loyalty point converted
    pointValue: parseFloat(process.env.LOYALTY_POINT_VALUE ?? '1'),
  },
  throttle: {
    ttl: parseInt(process.env.THROTTLE_TTL ?? '60', 10),
    limit: parseInt(process.env.THROTTLE_LIMIT ?? '60', 10),
    authLimit: parseInt(process.env.AUTH_THROTTLE_LIMIT ?? '5', 10),
  },
  // ---- File storage (local disk by default; s3 is pluggable later) ----
  storage: {
    driver: process.env.STORAGE_DRIVER ?? 'local', // local | s3
    // Where public files (logos, item images, banners) live on disk.
    publicDir: process.env.STORAGE_PUBLIC_DIR ?? 'uploads',
    // Where private files (KYC documents) live — never served statically.
    privateDir: process.env.STORAGE_PRIVATE_DIR ?? 'storage/private',
    // Public base URL used to build absolute file links when needed.
    publicBaseUrl: process.env.STORAGE_PUBLIC_BASE_URL ?? '',
    // Signed-link validity for private documents (seconds).
    signedUrlTtl: parseInt(process.env.STORAGE_SIGNED_URL_TTL ?? '300', 10),
    // Secret for signing private-file links (falls back to the access secret).
    signingSecret:
      process.env.STORAGE_SIGNING_SECRET ??
      process.env.JWT_ACCESS_SECRET ??
      'change-me-access-secret',
    maxImageSizeKb: parseInt(process.env.STORAGE_MAX_IMAGE_KB ?? '5120', 10),
    maxDocumentSizeKb: parseInt(process.env.STORAGE_MAX_DOCUMENT_KB ?? '10240', 10),
  },
  // ---- SMS (AfroMessage) ----
  sms: {
    driver: process.env.SMS_DRIVER ?? 'log', // log | afromessage
    afroMessage: {
      baseUrl:
        process.env.AFROMESSAGE_BASE_URL ?? 'https://api.afromessage.com/api',
      token: process.env.AFROMESSAGE_TOKEN ?? '',
      identifierId: process.env.AFROMESSAGE_IDENTIFIER_ID ?? '',
      senderName: process.env.AFROMESSAGE_SENDER_NAME ?? '',
    },
  },
  // ---- Push (Firebase Cloud Messaging HTTP v1) ----
  push: {
    driver: process.env.PUSH_DRIVER ?? 'log', // log | fcm
    fcm: {
      projectId: process.env.FCM_PROJECT_ID ?? '',
      // Path to the Google service-account JSON file.
      serviceAccountPath: process.env.FCM_SERVICE_ACCOUNT_PATH ?? '',
    },
  },
  // ---- Email (SMTP; log driver by default) ----
  email: {
    driver: process.env.EMAIL_DRIVER ?? 'log', // log | smtp
    from: process.env.EMAIL_FROM ?? 'no-reply@addismart.com',
    smtp: {
      host: process.env.SMTP_HOST ?? '',
      port: parseInt(process.env.SMTP_PORT ?? '587', 10),
      user: process.env.SMTP_USER ?? '',
      password: process.env.SMTP_PASSWORD ?? '',
      secure: (process.env.SMTP_SECURE ?? 'false').toLowerCase() === 'true',
    },
  },
  // ---- Maps (Google) — used to replace the placeholder location endpoints ----
  maps: {
    provider: process.env.MAPS_PROVIDER ?? 'none', // none | google
    googleKey: process.env.GOOGLE_MAPS_API_KEY ?? '',
  },
});
