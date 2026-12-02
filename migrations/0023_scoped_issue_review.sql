-- Separate user recheck instructions from field decisions; never mark the original issue resolved.
ALTER TABLE p07.decision_previews ADD COLUMN review_scope jsonb,ADD COLUMN review_scope_sha256 text CHECK(review_scope_sha256 ~ '^[a-f0-9]{64}$');
ALTER TABLE p07.decision_previews ADD CHECK(review_scope IS NULL OR review_scope_sha256 IS NOT NULL AND bulk_scope IS NULL AND decisions='[]'::jsonb);
CREATE FUNCTION p07.guard_issue_review_snapshot() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
DECLARE purging boolean;
BEGIN
 IF NEW.review_scope_sha256 IS DISTINCT FROM OLD.review_scope_sha256 THEN RAISE EXCEPTION 'ISSUE_REVIEW_IMMUTABLE' USING ERRCODE='P0001';END IF;
 IF NEW.review_scope IS DISTINCT FROM OLD.review_scope THEN
  SELECT pg_has_role(current_user,'p07_worker','member') AND (s.cleanup_status IN('DELETING','SUCCEEDED') OR EXISTS(SELECT 1 FROM p07.deletion_requests d JOIN p07.runs r ON r.id=OLD.run_id AND r.owner_id=d.owner_id WHERE d.owner_id=OLD.owner_id AND d.status='PURGING' AND (d.scope->>'kind'='ACCOUNT' OR d.scope->>'kind'='TASK_CONTENT' AND (d.scope->'resource_ids') ? r.task_id::text))) INTO purging FROM p07.agent_sessions s WHERE s.id=OLD.session_id AND s.owner_id=OLD.owner_id;
  IF NOT coalesce(purging,false) OR NEW.review_scope IS NOT NULL THEN RAISE EXCEPTION 'ISSUE_REVIEW_IMMUTABLE' USING ERRCODE='P0001';END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER issue_review_snapshot BEFORE UPDATE ON p07.decision_previews FOR EACH ROW EXECUTE FUNCTION p07.guard_issue_review_snapshot();
