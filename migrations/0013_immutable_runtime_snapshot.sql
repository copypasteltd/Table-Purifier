-- Forward-only: old contracts are deliberately not guessed/backfilled.
ALTER TABLE p07.processing_contracts ADD COLUMN runtime_snapshot jsonb;
ALTER TABLE p07.processing_contracts ADD CONSTRAINT runtime_snapshot_shape
 CHECK(runtime_snapshot IS NULL OR jsonb_typeof(runtime_snapshot)='object');

CREATE FUNCTION p07.guard_session_runtime_snapshot() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN
 IF NEW.versions IS DISTINCT FROM OLD.versions OR NEW.skill_manifest_sha256 IS DISTINCT FROM OLD.skill_manifest_sha256
   OR NEW.runtime_profile_id IS DISTINCT FROM OLD.runtime_profile_id
 THEN RAISE EXCEPTION 'SESSION_RUNTIME_IMMUTABLE' USING ERRCODE='P0001'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER session_runtime_snapshot_immutable BEFORE UPDATE ON p07.agent_sessions
 FOR EACH ROW EXECUTE FUNCTION p07.guard_session_runtime_snapshot();

CREATE FUNCTION p07.guard_contract_runtime_snapshot() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
DECLARE s p07.agent_sessions; original p07.processing_contracts;
BEGIN
 SELECT a.* INTO s FROM p07.tasks t JOIN p07.agent_sessions a ON a.id=t.agent_session_id AND a.owner_id=t.owner_id
  WHERE t.id=NEW.task_id AND t.owner_id=NEW.owner_id;
 IF NOT FOUND OR NEW.runtime_snapshot IS NULL OR NEW.runtime_snapshot->>'protocol' IS DISTINCT FROM 'P07-RUNTIME-SNAPSHOT-1'
  OR NEW.runtime_snapshot IS DISTINCT FROM s.versions->'runtime'
  OR NEW.runtime_snapshot->>'skill_manifest_sha256' IS DISTINCT FROM s.skill_manifest_sha256
  OR NEW.runtime_snapshot->>'profile_id' IS DISTINCT FROM s.runtime_profile_id
 THEN RAISE EXCEPTION 'CONTRACT_RUNTIME_SNAPSHOT_REQUIRED' USING ERRCODE='P0001'; END IF;
 IF coalesce(NEW.budget_snapshot->>'compute_seconds_max','') !~ '^[1-9][0-9]{0,2}$'
  OR coalesce(NEW.runtime_snapshot->>'batch_ms','') !~ '^[1-9][0-9]{0,5}$'
 THEN RAISE EXCEPTION 'CONTRACT_BUDGET_INVALID' USING ERRCODE='P0001'; END IF;
 IF (NEW.budget_snapshot->>'compute_seconds_max')::bigint>900
  OR (NEW.runtime_snapshot->>'batch_ms')::bigint>(NEW.budget_snapshot->>'compute_seconds_max')::bigint*1000
 THEN RAISE EXCEPTION 'CONTRACT_BUDGET_INVALID' USING ERRCODE='P0001'; END IF;
 IF NEW.budget_contract_id IS NOT NULL THEN
  SELECT * INTO original FROM p07.processing_contracts WHERE id=NEW.budget_contract_id AND owner_id=NEW.owner_id;
  IF NOT FOUND OR original.runtime_snapshot IS DISTINCT FROM NEW.runtime_snapshot
   OR original.budget_snapshot IS DISTINCT FROM NEW.budget_snapshot
  THEN RAISE EXCEPTION 'CORRECTION_BUDGET_MISMATCH' USING ERRCODE='P0001'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contract_runtime_snapshot_required BEFORE INSERT ON p07.processing_contracts
 FOR EACH ROW EXECUTE FUNCTION p07.guard_contract_runtime_snapshot();
