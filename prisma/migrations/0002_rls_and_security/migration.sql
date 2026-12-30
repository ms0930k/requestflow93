-- 1. Restricted runtime role (no superuser, no BYPASSRLS, no DDL, no inherit)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rf93_app') THEN
    CREATE ROLE rf93_app NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
END
$$;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO rf93_app;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM rf93_app;

-- Least-privilege table grants for runtime role
GRANT SELECT ON TABLE "Organization" TO rf93_app;
GRANT SELECT, UPDATE ON TABLE "User" TO rf93_app;
GRANT SELECT, DELETE ON TABLE "Session" TO rf93_app;
GRANT SELECT, INSERT ON TABLE "Invitation" TO rf93_app;
GRANT SELECT, INSERT, UPDATE ON TABLE "Category" TO rf93_app;
GRANT SELECT, INSERT, UPDATE ON TABLE "Request" TO rf93_app;
-- RequestHistory is strictly append-only (no UPDATE, DELETE, or TRUNCATE)
GRANT SELECT, INSERT ON TABLE "RequestHistory" TO rf93_app;

-- 2. Enable and FORCE Row-Level Security on all tenant-owned tables
ALTER TABLE "Organization" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Organization" FORCE ROW LEVEL SECURITY;

ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" FORCE ROW LEVEL SECURITY;

ALTER TABLE "Session" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Session" FORCE ROW LEVEL SECURITY;

ALTER TABLE "Invitation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Invitation" FORCE ROW LEVEL SECURITY;

ALTER TABLE "Category" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Category" FORCE ROW LEVEL SECURITY;

ALTER TABLE "Request" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Request" FORCE ROW LEVEL SECURITY;

ALTER TABLE "RequestHistory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RequestHistory" FORCE ROW LEVEL SECURITY;

-- 3. Strict tenant-scoped RLS policies (default-deny when app.* context is absent)

-- Organization
CREATE POLICY org_select_own ON "Organization"
  FOR SELECT
  USING (id = NULLIF(current_setting('app.organization_id', true), '')::uuid);

-- User
CREATE POLICY user_select_tenant ON "User"
  FOR SELECT
  USING ("organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid);

CREATE POLICY user_update_admin ON "User"
  FOR UPDATE
  USING (
    "organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND NULLIF(current_setting('app.user_role', true), '') = 'COMPANY_ADMIN'
  )
  WITH CHECK (
    "organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid
  );

-- Session
CREATE POLICY session_select_own ON "Session"
  FOR SELECT
  USING ("userId" = NULLIF(current_setting('app.user_id', true), '')::uuid);

CREATE POLICY session_delete_own ON "Session"
  FOR DELETE
  USING ("userId" = NULLIF(current_setting('app.user_id', true), '')::uuid);

-- Invitation
CREATE POLICY invitation_select_admin ON "Invitation"
  FOR SELECT
  USING (
    "organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND NULLIF(current_setting('app.user_role', true), '') = 'COMPANY_ADMIN'
  );

CREATE POLICY invitation_insert_admin ON "Invitation"
  FOR INSERT
  WITH CHECK (
    "organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND NULLIF(current_setting('app.user_role', true), '') = 'COMPANY_ADMIN'
  );

-- Category
CREATE POLICY category_select_tenant ON "Category"
  FOR SELECT
  USING ("organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid);

CREATE POLICY category_insert_admin ON "Category"
  FOR INSERT
  WITH CHECK (
    "organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND NULLIF(current_setting('app.user_role', true), '') = 'COMPANY_ADMIN'
  );

CREATE POLICY category_update_admin ON "Category"
  FOR UPDATE
  USING (
    "organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND NULLIF(current_setting('app.user_role', true), '') = 'COMPANY_ADMIN'
  )
  WITH CHECK (
    "organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid
  );

-- Request
CREATE POLICY request_select_role_scoped ON "Request"
  FOR SELECT
  USING (
    "organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND (
      NULLIF(current_setting('app.user_role', true), '') = 'COMPANY_ADMIN'
      OR (
        NULLIF(current_setting('app.user_role', true), '') = 'CREATOR'
        AND "creatorId" = NULLIF(current_setting('app.user_id', true), '')::uuid
      )
      OR (
        NULLIF(current_setting('app.user_role', true), '') = 'REVIEWER'
        AND "reviewerId" = NULLIF(current_setting('app.user_id', true), '')::uuid
        AND status <> 'DRAFT'::"RequestStatus"
      )
    )
  );

CREATE POLICY request_insert_creator ON "Request"
  FOR INSERT
  WITH CHECK (
    "organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND NULLIF(current_setting('app.user_role', true), '') = 'CREATOR'
    AND "creatorId" = NULLIF(current_setting('app.user_id', true), '')::uuid
  );

CREATE POLICY request_update_actor ON "Request"
  FOR UPDATE
  USING (
    "organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND (
      (
        NULLIF(current_setting('app.user_role', true), '') = 'CREATOR'
        AND "creatorId" = NULLIF(current_setting('app.user_id', true), '')::uuid
      )
      OR (
        NULLIF(current_setting('app.user_role', true), '') = 'REVIEWER'
        AND "reviewerId" = NULLIF(current_setting('app.user_id', true), '')::uuid
      )
    )
  )
  WITH CHECK (
    "organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid
  );

-- RequestHistory (append-only)
CREATE POLICY history_select_role_scoped ON "RequestHistory"
  FOR SELECT
  USING (
    "organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND (
      NULLIF(current_setting('app.user_role', true), '') = 'COMPANY_ADMIN'
      OR EXISTS (
        SELECT 1 FROM "Request" r
        WHERE r.id = "RequestHistory"."requestId"
          AND r."organizationId" = "RequestHistory"."organizationId"
          AND (
            (
              NULLIF(current_setting('app.user_role', true), '') = 'CREATOR'
              AND r."creatorId" = NULLIF(current_setting('app.user_id', true), '')::uuid
            )
            OR (
              NULLIF(current_setting('app.user_role', true), '') = 'REVIEWER'
              AND r."reviewerId" = NULLIF(current_setting('app.user_id', true), '')::uuid
              AND r.status <> 'DRAFT'::"RequestStatus"
            )
          )
      )
    )
  );

CREATE POLICY history_insert_actor ON "RequestHistory"
  FOR INSERT
  WITH CHECK (
    "organizationId" = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND "actorId" = NULLIF(current_setting('app.user_id', true), '')::uuid
  );

-- 4. Narrow SECURITY DEFINER functions for pre-tenant authentication & onboarding
-- Every function pins search_path = public, pg_temp and restricts EXECUTE to rf93_app.

CREATE OR REPLACE FUNCTION rf93_auth_lookup_user(p_identifier text)
RETURNS TABLE (
  id uuid,
  organization_id uuid,
  organization_name text,
  name text,
  email text,
  username text,
  password_hash text,
  role "UserRole",
  reviewer_id uuid
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    u.id,
    u."organizationId",
    o.name,
    u.name,
    u.email,
    u.username,
    u."passwordHash",
    u.role,
    u."reviewerId"
  FROM "User" u
  JOIN "Organization" o ON o.id = u."organizationId"
  WHERE u.email = p_identifier OR u.username = p_identifier
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION rf93_auth_get_session(p_token_hash text)
RETURNS TABLE (
  session_id uuid,
  expires_at timestamp(3),
  user_id uuid,
  organization_id uuid,
  organization_name text,
  name text,
  email text,
  username text,
  role "UserRole",
  reviewer_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_session_id uuid;
  v_expires_at timestamp(3);
BEGIN
  SELECT s.id, s."expiresAt" INTO v_session_id, v_expires_at
  FROM "Session" s
  WHERE s."tokenHash" = p_token_hash
  LIMIT 1;

  IF v_session_id IS NULL THEN
    RETURN;
  END IF;

  IF v_expires_at <= now() THEN
    DELETE FROM "Session" WHERE id = v_session_id;
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    s.id,
    s."expiresAt",
    u.id,
    u."organizationId",
    o.name,
    u.name,
    u.email,
    u.username,
    u.role,
    u."reviewerId"
  FROM "Session" s
  JOIN "User" u ON u.id = s."userId"
  JOIN "Organization" o ON o.id = u."organizationId"
  WHERE s.id = v_session_id;
END;
$$;

CREATE OR REPLACE FUNCTION rf93_auth_create_session(
  p_user_id uuid,
  p_token_hash text,
  p_expires_at timestamp(3)
)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  INSERT INTO "Session" (id, "userId", "tokenHash", "expiresAt", "createdAt")
  VALUES (gen_random_uuid(), p_user_id, p_token_hash, p_expires_at, now())
  RETURNING id;
$$;

CREATE OR REPLACE FUNCTION rf93_auth_destroy_session(p_token_hash text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  DELETE FROM "Session" WHERE "tokenHash" = p_token_hash;
$$;

CREATE OR REPLACE FUNCTION rf93_register_company(
  p_org_name text,
  p_admin_name text,
  p_email text,
  p_username text,
  p_password_hash text,
  p_categories text[]
)
RETURNS TABLE (
  user_id uuid,
  organization_id uuid,
  organization_name text,
  name text,
  email text,
  username text,
  role "UserRole",
  reviewer_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org_id uuid;
  v_user_id uuid;
  v_cat text;
BEGIN
  INSERT INTO "Organization" (id, name, "createdAt", "updatedAt")
  VALUES (gen_random_uuid(), p_org_name, now(), now())
  RETURNING id INTO v_org_id;

  INSERT INTO "User" (
    id, "organizationId", name, email, username, "passwordHash", role, "createdAt", "updatedAt"
  )
  VALUES (
    gen_random_uuid(), v_org_id, p_admin_name, p_email, p_username, p_password_hash, 'COMPANY_ADMIN'::"UserRole", now(), now()
  )
  RETURNING id INTO v_user_id;

  FOREACH v_cat IN ARRAY p_categories LOOP
    INSERT INTO "Category" (id, "organizationId", name, "isActive", "createdAt", "updatedAt")
    VALUES (gen_random_uuid(), v_org_id, v_cat, true, now(), now());
  END LOOP;

  RETURN QUERY
  SELECT
    v_user_id,
    v_org_id,
    p_org_name,
    p_admin_name,
    p_email,
    p_username,
    'COMPANY_ADMIN'::"UserRole",
    NULL::uuid;
END;
$$;

CREATE OR REPLACE FUNCTION rf93_lookup_invitation(p_token_hash text)
RETURNS TABLE (
  id uuid,
  organization_id uuid,
  organization_name text,
  email text,
  role "UserRole",
  assigned_reviewer_id uuid,
  expires_at timestamp(3),
  consumed_at timestamp(3)
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    i.id,
    i."organizationId",
    o.name,
    i.email,
    i.role,
    i."assignedReviewerId",
    i."expiresAt",
    i."consumedAt"
  FROM "Invitation" i
  JOIN "Organization" o ON o.id = i."organizationId"
  WHERE i."tokenHash" = p_token_hash
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION rf93_accept_invitation(
  p_token_hash text,
  p_name text,
  p_username text,
  p_password_hash text
)
RETURNS TABLE (
  user_id uuid,
  organization_id uuid,
  organization_name text,
  name text,
  email text,
  username text,
  role "UserRole",
  reviewer_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_inv record;
  v_user_id uuid;
  v_reviewer_id uuid;
BEGIN
  UPDATE "Invitation"
  SET "consumedAt" = now()
  WHERE "tokenHash" = p_token_hash
    AND "consumedAt" IS NULL
    AND "expiresAt" > now()
  RETURNING id, "organizationId", email, role, "assignedReviewerId"
  INTO v_inv;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_reviewer_id := CASE
    WHEN v_inv.role = 'CREATOR'::"UserRole" THEN v_inv."assignedReviewerId"
    ELSE NULL
  END;

  INSERT INTO "User" (
    id, "organizationId", name, email, username, "passwordHash", role, "reviewerId", "createdAt", "updatedAt"
  )
  VALUES (
    gen_random_uuid(), v_inv."organizationId", p_name, v_inv.email, p_username, p_password_hash, v_inv.role, v_reviewer_id, now(), now()
  )
  RETURNING id INTO v_user_id;

  RETURN QUERY
  SELECT
    v_user_id,
    v_inv."organizationId",
    o.name,
    p_name,
    v_inv.email,
    p_username,
    v_inv.role,
    v_reviewer_id
  FROM "Organization" o
  WHERE o.id = v_inv."organizationId";
END;
$$;

REVOKE ALL ON FUNCTION rf93_auth_lookup_user(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION rf93_auth_get_session(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION rf93_auth_create_session(uuid, text, timestamp(3)) FROM PUBLIC;
REVOKE ALL ON FUNCTION rf93_auth_destroy_session(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION rf93_register_company(text, text, text, text, text, text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION rf93_lookup_invitation(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION rf93_accept_invitation(text, text, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION rf93_auth_lookup_user(text) TO rf93_app;
GRANT EXECUTE ON FUNCTION rf93_auth_get_session(text) TO rf93_app;
GRANT EXECUTE ON FUNCTION rf93_auth_create_session(uuid, text, timestamp(3)) TO rf93_app;
GRANT EXECUTE ON FUNCTION rf93_auth_destroy_session(text) TO rf93_app;
GRANT EXECUTE ON FUNCTION rf93_register_company(text, text, text, text, text, text[]) TO rf93_app;
GRANT EXECUTE ON FUNCTION rf93_lookup_invitation(text) TO rf93_app;
GRANT EXECUTE ON FUNCTION rf93_accept_invitation(text, text, text, text) TO rf93_app;
