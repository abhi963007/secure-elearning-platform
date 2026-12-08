import "server-only";
import { z } from "zod";

const bool = z
  .enum(["true", "false", "1", "0"])
  .optional()
  .transform((v) => v === "true" || v === "1");

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    APP_URL: z.url(),
    APP_NAME: z.string().min(1).default("Secure Classroom"),
    DATABASE_URL: z.string().min(1),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    REDIS_URL: z.string().optional(),

    /** HMAC key for device ids and signed short-lived tokens. Generate with `openssl rand -base64 48`. */
    AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    /** Comma-separated Google emails that are granted the ADMIN role on sign-in. */
    ADMIN_EMAILS: z
      .string()
      .default("")
      .transform((s) =>
        s
          .split(",")
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean),
      ),
    /** Only trust X-Real-IP / X-Forwarded-For when running behind our own reverse proxy. */
    TRUST_PROXY: bool,

    BUNNY_LIBRARY_ID: z.string().optional(),
    BUNNY_TOKEN_KEY: z.string().optional(),
    VDOCIPHER_API_SECRET: z.string().optional(),
    VIDEO_TOKEN_TTL_SEC: z.coerce.number().int().min(60).max(6 * 3600).default(300),
  })
  .superRefine((v, ctx) => {
    if (v.NODE_ENV === "production" && !v.APP_URL.startsWith("https://")) {
      ctx.addIssue({ code: "custom", path: ["APP_URL"], message: "APP_URL must be https in production" });
    }
  });

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Parsed, validated environment. Fails fast with a readable message on misconfiguration. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export const isProd = () => process.env.NODE_ENV === "production";
