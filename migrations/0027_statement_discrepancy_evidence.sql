-- Minimal immutable operator evidence. Does not certify a provider statement or permit financial settlement.
CREATE TABLE p07.statement_reports(
 id uuid PRIMARY KEY,owner_id uuid NOT NULL REFERENCES p07.accounts(id),snapshot_identity text NOT NULL CHECK(snapshot_identity ~ '^[a-f0-9]{64}$'),
 body jsonb NOT NULL CHECK((body->>'protocol') IS NOT DISTINCT FROM 'P07-STATEMENT-REPORT-1'),body_sha256 text NOT NULL CHECK(body_sha256 ~ '^[a-f0-9]{64}$'),evidence_sha256 text NOT NULL CHECK(evidence_sha256 ~ '^[a-f0-9]{64}$'),
 actor_sha256 text NOT NULL CHECK(actor_sha256 ~ '^[a-f0-9]{64}$'),request_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(owner_id,id),UNIQUE(owner_id,snapshot_identity));
CREATE TABLE p07.statement_discrepancies(
 id uuid PRIMARY KEY,owner_id uuid NOT NULL,report_id uuid NOT NULL,item_sha256 text NOT NULL CHECK(item_sha256 ~ '^[a-f0-9]{64}$'),
 item jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(owner_id,id),UNIQUE(owner_id,report_id,item_sha256),FOREIGN KEY(owner_id,report_id) REFERENCES p07.statement_reports(owner_id,id));
CREATE TABLE p07.statement_triage_events(
 id uuid PRIMARY KEY,owner_id uuid NOT NULL,discrepancy_id uuid NOT NULL,sequence integer NOT NULL CHECK(sequence BETWEEN 1 AND 1000),
 from_state text NOT NULL CHECK(from_state IN('OPEN','INVESTIGATING','WAITING_SOURCE')),to_state text NOT NULL CHECK(to_state IN('OPEN','INVESTIGATING','WAITING_SOURCE')),
 reason_code text NOT NULL CHECK(reason_code IN('CHECK_ORIGINAL_FACTS','REQUEST_SOURCE_EVIDENCE','RETURN_TO_QUEUE')),
 evidence_sha256 text NOT NULL CHECK(evidence_sha256 ~ '^[a-f0-9]{64}$'),actor_sha256 text NOT NULL CHECK(actor_sha256 ~ '^[a-f0-9]{64}$'),action_key_sha256 text NOT NULL CHECK(action_key_sha256 ~ '^[a-f0-9]{64}$'),
 previous_event_sha256 text CHECK(previous_event_sha256 ~ '^[a-f0-9]{64}$'),event_sha256 text NOT NULL CHECK(event_sha256 ~ '^[a-f0-9]{64}$'),request_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(owner_id,id),UNIQUE(owner_id,discrepancy_id,sequence),UNIQUE(owner_id,discrepancy_id,action_key_sha256),FOREIGN KEY(owner_id,discrepancy_id) REFERENCES p07.statement_discrepancies(owner_id,id),
 CHECK(from_state<>to_state AND ((to_state='OPEN' AND reason_code='RETURN_TO_QUEUE') OR (to_state='INVESTIGATING' AND reason_code='CHECK_ORIGINAL_FACTS') OR (to_state='WAITING_SOURCE' AND reason_code='REQUEST_SOURCE_EVIDENCE'))));
CREATE INDEX statement_reports_owner_created ON p07.statement_reports(owner_id,id);
CREATE INDEX statement_discrepancies_report ON p07.statement_discrepancies(owner_id,report_id,id);
CREATE FUNCTION p07.guard_statement_evidence_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN RAISE EXCEPTION 'STATEMENT_EVIDENCE_IMMUTABLE' USING ERRCODE='P0001';END $$;
CREATE TRIGGER statement_report_immutable BEFORE UPDATE OR DELETE ON p07.statement_reports FOR EACH ROW EXECUTE FUNCTION p07.guard_statement_evidence_immutable();
CREATE TRIGGER statement_discrepancy_immutable BEFORE UPDATE OR DELETE ON p07.statement_discrepancies FOR EACH ROW EXECUTE FUNCTION p07.guard_statement_evidence_immutable();
CREATE TRIGGER statement_event_immutable BEFORE UPDATE OR DELETE ON p07.statement_triage_events FOR EACH ROW EXECUTE FUNCTION p07.guard_statement_evidence_immutable();
CREATE TRIGGER statement_report_no_truncate BEFORE TRUNCATE ON p07.statement_reports FOR EACH STATEMENT EXECUTE FUNCTION p07.guard_statement_evidence_immutable();
CREATE TRIGGER statement_discrepancy_no_truncate BEFORE TRUNCATE ON p07.statement_discrepancies FOR EACH STATEMENT EXECUTE FUNCTION p07.guard_statement_evidence_immutable();
CREATE TRIGGER statement_event_no_truncate BEFORE TRUNCATE ON p07.statement_triage_events FOR EACH STATEMENT EXECUTE FUNCTION p07.guard_statement_evidence_immutable();
CREATE FUNCTION p07.guard_statement_discrepancy_insert() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
DECLARE expected integer;current_count integer;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.owner_id::text||':statement-report-items:'||NEW.report_id::text,0));
 SELECT (body->>'discrepancy_count')::integer INTO expected FROM p07.statement_reports WHERE owner_id=NEW.owner_id AND id=NEW.report_id;
 SELECT count(*)::integer INTO current_count FROM p07.statement_discrepancies WHERE owner_id=NEW.owner_id AND report_id=NEW.report_id;
 IF expected IS NULL OR expected<0 OR expected>1500 OR current_count>=expected THEN RAISE EXCEPTION 'STATEMENT_REPORT_SEALED' USING ERRCODE='P0001';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER statement_discrepancy_insert BEFORE INSERT ON p07.statement_discrepancies FOR EACH ROW EXECUTE FUNCTION p07.guard_statement_discrepancy_insert();
CREATE FUNCTION p07.guard_statement_triage_append() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
DECLARE previous p07.statement_triage_events;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.owner_id::text||':statement-triage:'||NEW.discrepancy_id::text,0));
 PERFORM id FROM p07.statement_discrepancies WHERE owner_id=NEW.owner_id AND id=NEW.discrepancy_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'STATEMENT_DISCREPANCY_NOT_FOUND' USING ERRCODE='P0001';END IF;
 SELECT * INTO previous FROM p07.statement_triage_events WHERE owner_id=NEW.owner_id AND discrepancy_id=NEW.discrepancy_id ORDER BY sequence DESC LIMIT 1;
 IF NEW.sequence<>coalesce(previous.sequence,0)+1 OR NEW.from_state<>coalesce(previous.to_state,'OPEN') OR NEW.previous_event_sha256 IS DISTINCT FROM previous.event_sha256 THEN RAISE EXCEPTION 'STATEMENT_TRIAGE_VERSION_CONFLICT' USING ERRCODE='P0001';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER statement_event_append BEFORE INSERT ON p07.statement_triage_events FOR EACH ROW EXECUTE FUNCTION p07.guard_statement_triage_append();
ALTER TABLE p07.statement_reports ENABLE ROW LEVEL SECURITY;ALTER TABLE p07.statement_reports FORCE ROW LEVEL SECURITY;
ALTER TABLE p07.statement_discrepancies ENABLE ROW LEVEL SECURITY;ALTER TABLE p07.statement_discrepancies FORCE ROW LEVEL SECURITY;
ALTER TABLE p07.statement_triage_events ENABLE ROW LEVEL SECURITY;ALTER TABLE p07.statement_triage_events FORCE ROW LEVEL SECURITY;
CREATE POLICY own_statement_reports ON p07.statement_reports TO p07_app USING(owner_id::text=current_setting('p07.owner_id',true)) WITH CHECK(owner_id::text=current_setting('p07.owner_id',true));
CREATE POLICY own_statement_discrepancies ON p07.statement_discrepancies TO p07_app USING(owner_id::text=current_setting('p07.owner_id',true)) WITH CHECK(owner_id::text=current_setting('p07.owner_id',true));
CREATE POLICY own_statement_events ON p07.statement_triage_events TO p07_app USING(owner_id::text=current_setting('p07.owner_id',true)) WITH CHECK(owner_id::text=current_setting('p07.owner_id',true));
GRANT SELECT,INSERT ON p07.statement_reports,p07.statement_discrepancies,p07.statement_triage_events TO p07_app;
REVOKE EXECUTE ON FUNCTION p07.guard_statement_evidence_immutable(),p07.guard_statement_triage_append(),p07.guard_statement_discrepancy_insert() FROM PUBLIC;
