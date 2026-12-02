-- Decision previews are immutable, session-bound temporary approval inputs. Latest preview wins.
ALTER TABLE p07.decision_previews ADD COLUMN bulk_scope jsonb,ADD COLUMN bulk_scope_sha256 text CHECK(bulk_scope_sha256 ~ '^[a-f0-9]{64}$'),ADD COLUMN decision_facts_sha256 text CHECK(decision_facts_sha256 ~ '^[a-f0-9]{64}$'),ADD COLUMN superseded_at timestamptz;
ALTER TABLE p07.decision_previews ADD CHECK(bulk_scope IS NULL OR bulk_scope_sha256 IS NOT NULL);
CREATE FUNCTION p07.guard_decision_preview_snapshot() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
DECLARE purging boolean;
BEGIN
 IF ROW(NEW.id,NEW.owner_id,NEW.session_id,NEW.run_id,NEW.result_id,NEW.expected_result_version,NEW.preview_sha256,NEW.expires_at,NEW.created_at,NEW.bulk_scope_sha256,NEW.decision_facts_sha256)
  IS DISTINCT FROM ROW(OLD.id,OLD.owner_id,OLD.session_id,OLD.run_id,OLD.result_id,OLD.expected_result_version,OLD.preview_sha256,OLD.expires_at,OLD.created_at,OLD.bulk_scope_sha256,OLD.decision_facts_sha256)
  OR OLD.superseded_at IS NOT NULL AND NEW.superseded_at IS DISTINCT FROM OLD.superseded_at
 THEN RAISE EXCEPTION 'DECISION_PREVIEW_IMMUTABLE' USING ERRCODE='P0001'; END IF;
 IF ROW(NEW.decisions,NEW.scope,NEW.impact,NEW.bulk_scope) IS DISTINCT FROM ROW(OLD.decisions,OLD.scope,OLD.impact,OLD.bulk_scope) THEN
  SELECT pg_has_role(current_user,'p07_worker','member') AND (s.cleanup_status IN('DELETING','SUCCEEDED') OR EXISTS(SELECT 1 FROM p07.deletion_requests d JOIN p07.runs r ON r.id=OLD.run_id AND r.owner_id=d.owner_id WHERE d.owner_id=OLD.owner_id AND d.status='PURGING' AND (d.scope->>'kind'='ACCOUNT' OR d.scope->>'kind'='TASK_CONTENT' AND (d.scope->'resource_ids') ? r.task_id::text))) INTO purging FROM p07.agent_sessions s WHERE s.owner_id=OLD.owner_id AND s.id=OLD.session_id;
  IF NOT coalesce(purging,false) OR NEW.decisions<>'[]'::jsonb OR NEW.scope<>'{}'::jsonb OR NEW.impact<>'{}'::jsonb OR NEW.bulk_scope IS NOT NULL
   THEN RAISE EXCEPTION 'DECISION_PREVIEW_IMMUTABLE' USING ERRCODE='P0001'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER decision_preview_snapshot BEFORE UPDATE ON p07.decision_previews FOR EACH ROW EXECUTE FUNCTION p07.guard_decision_preview_snapshot();
