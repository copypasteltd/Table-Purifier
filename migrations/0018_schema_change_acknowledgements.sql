-- Full schema-change acknowledgements. Old proposals remain readable without invented history.
ALTER TABLE p07.schema_proposals ADD COLUMN base_proposal_id uuid,ADD COLUMN change_sha256 text;
ALTER TABLE p07.schema_proposals ADD FOREIGN KEY(owner_id,base_proposal_id) REFERENCES p07.schema_proposals(owner_id,id);
ALTER TABLE p07.schema_proposals ADD CHECK((base_proposal_id IS NULL AND change_sha256 IS NULL) OR (base_proposal_id IS NOT NULL AND change_sha256 IS NOT NULL AND change_sha256 ~ '^[a-f0-9]{64}$'));
ALTER TABLE p07.schema_bindings ADD COLUMN accepted_change_sha256 text CHECK(accepted_change_sha256 ~ '^[a-f0-9]{64}$');
CREATE FUNCTION p07.guard_schema_change_metadata() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN
 IF TG_TABLE_NAME='schema_proposals' THEN
  IF TG_OP='UPDATE' AND ROW(NEW.base_proposal_id,NEW.change_sha256) IS DISTINCT FROM ROW(OLD.base_proposal_id,OLD.change_sha256)
   THEN RAISE EXCEPTION 'SCHEMA_CHANGE_IMMUTABLE' USING ERRCODE='P0001'; END IF;
  IF TG_OP='INSERT' AND NEW.base_proposal_id IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM p07.schema_proposals b WHERE b.owner_id=NEW.owner_id AND b.task_id=NEW.task_id AND b.id=NEW.base_proposal_id AND b.version<NEW.version)
     OR NEW.content#>>'{change_preview,schema_change,sha256}' IS DISTINCT FROM NEW.change_sha256
     OR NEW.content#>>'{change_preview,schema_change,base_proposal_id}' IS DISTINCT FROM NEW.base_proposal_id::text
   THEN RAISE EXCEPTION 'SCHEMA_CHANGE_MISMATCH' USING ERRCODE='P0001'; END IF;
  END IF;
 ELSE
  IF TG_OP='UPDATE' AND NEW.accepted_change_sha256 IS DISTINCT FROM OLD.accepted_change_sha256
   THEN RAISE EXCEPTION 'SCHEMA_CHANGE_IMMUTABLE' USING ERRCODE='P0001'; END IF;
  IF TG_OP='INSERT' AND NOT EXISTS(SELECT 1 FROM p07.schema_proposals p WHERE p.owner_id=NEW.owner_id AND p.id=NEW.proposal_id AND p.task_id=NEW.task_id AND p.source_set_id=NEW.source_set_id AND p.goal_version=NEW.goal_version AND p.version=NEW.proposal_version AND p.content->'schema'=NEW.content AND p.change_sha256 IS NOT DISTINCT FROM NEW.accepted_change_sha256)
   AND NEW.proposal_id IS NOT NULL
  THEN RAISE EXCEPTION 'SCHEMA_CHANGE_NOT_ACCEPTED' USING ERRCODE='P0001'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER schema_change_metadata BEFORE INSERT OR UPDATE ON p07.schema_proposals FOR EACH ROW EXECUTE FUNCTION p07.guard_schema_change_metadata();
CREATE TRIGGER schema_change_acceptance BEFORE INSERT OR UPDATE ON p07.schema_bindings FOR EACH ROW EXECUTE FUNCTION p07.guard_schema_change_metadata();
-- ADJUST content is in the per-session private file, bound to one durable job digest; no customer body in payload.
CREATE FUNCTION p07.guard_adjustment_job() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN
 IF TG_OP='INSERT' AND NEW.kind='ADJUST' AND (NEW.operation_id IS NULL OR NEW.payload->>'session_id' IS NULL OR NEW.payload->>'adjustment_sha256' IS NULL OR (NEW.payload->>'adjustment_sha256') !~ '^[a-f0-9]{64}$')
  THEN RAISE EXCEPTION 'ADJUSTMENT_JOB_RECEIPT_REQUIRED' USING ERRCODE='P0001'; END IF;
 IF TG_OP='UPDATE' AND OLD.kind='ADJUST' AND OLD.payload ? 'adjustment_sha256' THEN
  IF ROW(NEW.id,NEW.owner_id,NEW.kind,NEW.operation_id,NEW.payload) IS DISTINCT FROM ROW(OLD.id,OLD.owner_id,OLD.kind,OLD.operation_id,OLD.payload)
   THEN RAISE EXCEPTION 'ADJUSTMENT_JOB_IMMUTABLE' USING ERRCODE='P0001'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER adjustment_job_immutable BEFORE INSERT OR UPDATE ON p07.jobs FOR EACH ROW EXECUTE FUNCTION p07.guard_adjustment_job();

-- Identical schema content may require a new acknowledgement for another proposal/goal/impact.
DO $$ DECLARE constraint_name text; BEGIN
 SELECT c.conname INTO constraint_name FROM pg_constraint c
 WHERE c.conrelid='p07.schema_bindings'::regclass AND c.contype='u'
 AND (SELECT array_agg(a.attname::text ORDER BY u.ordinality) FROM unnest(c.conkey) WITH ORDINALITY u(attnum,ordinality)
   JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=u.attnum)=ARRAY['owner_id','task_id','content_sha256','source_set_id','goal_version'];
 IF constraint_name IS NULL THEN RAISE EXCEPTION 'BINDING_UNIQUE_BASE_MISSING'; END IF;
 EXECUTE format('ALTER TABLE p07.schema_bindings DROP CONSTRAINT %I',constraint_name);
END $$;
ALTER TABLE p07.schema_bindings ADD CONSTRAINT binding_proposal_content UNIQUE(owner_id,task_id,proposal_id,content_sha256,source_set_id,goal_version);
