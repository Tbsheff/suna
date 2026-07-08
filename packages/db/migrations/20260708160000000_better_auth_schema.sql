CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SCHEMA IF NOT EXISTS better_auth;

CREATE TABLE IF NOT EXISTS better_auth."user" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  name text NOT NULL,
  email text NOT NULL,
  email_verified boolean NOT NULL DEFAULT false,
  image text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  role text,
  banned boolean DEFAULT false,
  ban_reason text,
  ban_expires timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_better_auth_user_email
  ON better_auth."user" (email);

CREATE TABLE IF NOT EXISTS better_auth."session" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  expires_at timestamptz NOT NULL,
  token text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ip_address text,
  user_agent text,
  user_id uuid NOT NULL,
  impersonated_by uuid,
  CONSTRAINT session_user_id_user_id_fk
    FOREIGN KEY (user_id) REFERENCES better_auth."user"(id)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT session_impersonated_by_user_id_fk
    FOREIGN KEY (impersonated_by) REFERENCES better_auth."user"(id)
    ON DELETE SET NULL ON UPDATE NO ACTION
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_better_auth_session_token
  ON better_auth."session" (token);

CREATE INDEX IF NOT EXISTS idx_better_auth_session_user_id
  ON better_auth."session" (user_id);

CREATE TABLE IF NOT EXISTS better_auth.account (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  account_id text NOT NULL,
  provider_id text NOT NULL,
  user_id uuid NOT NULL,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT account_user_id_user_id_fk
    FOREIGN KEY (user_id) REFERENCES better_auth."user"(id)
    ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE INDEX IF NOT EXISTS idx_better_auth_account_user_id
  ON better_auth.account (user_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_better_auth_account_provider_account
  ON better_auth.account (provider_id, account_id);

CREATE TABLE IF NOT EXISTS better_auth.verification (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  identifier text NOT NULL,
  value text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_better_auth_verification_identifier
  ON better_auth.verification (identifier);

CREATE TABLE IF NOT EXISTS better_auth.jwks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  public_key text NOT NULL,
  private_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz
);
