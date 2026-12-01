-- One mechanically repairable Host feedback intent per paid Run. No customer values in this table.
CREATE TABLE p07.repair_intents(
 id uuid PRIMARY KEY,owner_id uuid NOT NULL,session_id uuid NOT NULL,run_id uuid NOT NULL,
 source_job_id uuid NOT NULL,repair_job_id uuid NOT NULL,source_turn_id uuid NOT NULL,
 binding_sha256 text NOT NULL CHECK(binding_sha256 ~ '^[a-f0-9]{64}$'),
 contract_sha256 text NOT NULL CHECK(contract_sha256 ~ '^[a-f0-9]{64}$'),
 runtime_sha256 text NOT NULL CHECK(runtime_sha256 ~ '^[a-f0-9]{64}$'),
 feedback_sha256 text NOT NULL CHECK(feedback_sha256 ~ '^[a-f0-9]{64}$'),
 original_sha256 text NOT NULL CHECK(original_sha256 ~ '^[a-f0-9]{64}$'),
 feedback_ref text,original_ref text,source_checkpoint_id uuid NOT NULL,
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN('PENDING','RUNNING','SUCCEEDED','FAILED','CANCELED')),
 created_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz,purged_at timestamptz,
 UNIQUE(owner_id,id),UNIQUE(run_id),UNIQUE(repair_job_id),
 FOREIGN KEY(owner_id,session_id) REFERENCES p07.agent_sessions(owner_id,id),
 FOREIGN KEY(owner_id,run_id) REFERENCES p07.runs(owner_id,id),
 FOREIGN KEY(owner_id,source_job_id) REFERENCES p07.jobs(owner_id,id),
 FOREIGN KEY(owner_id,repair_job_id) REFERENCES p07.jobs(owner_id,id),
 FOREIGN KEY(owner_id,source_turn_id) REFERENCES p07.agent_turns(owner_id,id),
 CHECK((purged_at IS NULL AND feedback_ref IS NOT NULL AND original_ref IS NOT NULL) OR
       (purged_at IS NOT NULL AND feedback_ref IS NULL AND original_ref IS NULL))
);
ALTER TABLE p07.repair_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE p07.repair_intents FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_access ON p07.repair_intents TO p07_worker
 USING(owner_id::text=current_setting('p07.owner_id',true))
 WITH CHECK(owner_id::text=current_setting('p07.owner_id',true));
GRANT SELECT,INSERT,UPDATE ON p07.repair_intents TO p07_worker;

CREATE FUNCTION p07.guard_repair_intent() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF ROW(NEW.id,NEW.owner_id,NEW.session_id,NEW.run_id,NEW.source_job_id,NEW.repair_job_id,NEW.source_turn_id,
   NEW.binding_sha256,NEW.contract_sha256,NEW.runtime_sha256,NEW.feedback_sha256,NEW.original_sha256,NEW.source_checkpoint_id,NEW.created_at)
   IS DISTINCT FROM ROW(OLD.id,OLD.owner_id,OLD.session_id,OLD.run_id,OLD.source_job_id,OLD.repair_job_id,OLD.source_turn_id,
   OLD.binding_sha256,OLD.contract_sha256,OLD.runtime_sha256,OLD.feedback_sha256,OLD.original_sha256,OLD.source_checkpoint_id,OLD.created_at)
  THEN RAISE EXCEPTION 'REPAIR_INTENT_IMMUTABLE' USING ERRCODE='P0001'; END IF;
  IF (NEW.feedback_ref IS DISTINCT FROM OLD.feedback_ref OR NEW.original_ref IS DISTINCT FROM OLD.original_ref)
    AND NOT(NEW.purged_at IS NOT NULL AND NEW.feedback_ref IS NULL AND NEW.original_ref IS NULL)
  THEN RAISE EXCEPTION 'REPAIR_INTENT_IMMUTABLE' USING ERRCODE='P0001'; END IF;
  IF OLD.purged_at IS NOT NULL AND NEW.purged_at IS DISTINCT FROM OLD.purged_at
  THEN RAISE EXCEPTION 'REPAIR_INTENT_PURGED' USING ERRCODE='P0001'; END IF;
  IF OLD.status='RUNNING' AND NEW.status='PENDING'
  THEN RAISE EXCEPTION 'REPAIR_INTENT_TERMINAL' USING ERRCODE='P0001'; END IF;
  IF OLD.status='PENDING' AND NEW.status='SUCCEEDED'
  THEN RAISE EXCEPTION 'REPAIR_INTENT_TERMINAL' USING ERRCODE='P0001'; END IF;
  IF OLD.status IN('SUCCEEDED','FAILED','CANCELED') AND NEW.status IS DISTINCT FROM OLD.status
  THEN RAISE EXCEPTION 'REPAIR_INTENT_TERMINAL' USING ERRCODE='P0001'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'PENDING' OR NEW.purged_at IS NOT NULL OR NEW.finished_at IS NOT NULL
  THEN RAISE EXCEPTION 'REPAIR_INTENT_SCOPE_INVALID' USING ERRCODE='P0001'; END IF;
  IF NOT EXISTS(SELECT 1 FROM p07.runs r JOIN p07.tasks t ON t.id=r.task_id AND t.owner_id=r.owner_id
   JOIN p07.jobs j ON j.id=NEW.repair_job_id AND j.owner_id=r.owner_id
   JOIN p07.agent_turns a ON a.id=NEW.source_turn_id AND a.owner_id=r.owner_id
   JOIN p07.agent_checkpoints c ON c.id=NEW.source_checkpoint_id AND c.turn_id=a.id AND c.owner_id=r.owner_id
   JOIN p07.processing_contracts k ON k.id=r.contract_id AND k.owner_id=r.owner_id
   JOIN p07.schema_bindings b ON b.id=k.schema_binding_id AND b.owner_id=r.owner_id
   WHERE r.id=NEW.run_id AND r.owner_id=NEW.owner_id AND t.agent_session_id=NEW.session_id
    AND j.run_id=r.id AND j.kind='REPAIR' AND j.payload->>'session_id'=NEW.session_id::text
    AND r.execution_status='RUNNING' AND r.cancel_requested_at IS NULL
    AND a.job_id=NEW.source_job_id AND a.session_id=NEW.session_id AND a.status='COMPLETED'
    AND EXISTS(SELECT 1 FROM p07.jobs sj WHERE sj.id=NEW.source_job_id AND sj.owner_id=r.owner_id AND sj.run_id=r.id AND sj.kind='BATCH')
    AND b.content_sha256=NEW.binding_sha256 AND k.contract_sha256=NEW.contract_sha256)
  THEN RAISE EXCEPTION 'REPAIR_INTENT_SCOPE_INVALID' USING ERRCODE='P0001'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER repair_intent_guard BEFORE INSERT OR UPDATE ON p07.repair_intents
 FOR EACH ROW EXECUTE FUNCTION p07.guard_repair_intent();
