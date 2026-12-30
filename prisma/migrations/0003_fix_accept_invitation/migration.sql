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
  WHERE "Invitation"."tokenHash" = p_token_hash
    AND "Invitation"."consumedAt" IS NULL
    AND "Invitation"."expiresAt" > now()
  RETURNING
    "Invitation".id,
    "Invitation"."organizationId",
    "Invitation".email,
    "Invitation".role,
    "Invitation"."assignedReviewerId"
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
  RETURNING "User".id INTO v_user_id;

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

REVOKE ALL ON FUNCTION rf93_accept_invitation(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rf93_accept_invitation(text, text, text, text) TO rf93_app;
