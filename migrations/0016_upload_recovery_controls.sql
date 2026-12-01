-- Unfinished upload reservations survive transfer-token expiry; explicit abandonment releases them.
ALTER TABLE p07.upload_sessions
 ADD COLUMN recovery_renewals integer NOT NULL DEFAULT 0 CHECK(recovery_renewals BETWEEN 0 AND 3),
 ADD COLUMN abandoned_at timestamptz;
CREATE FUNCTION p07.guard_upload_recovery_identity() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN
 IF ROW(NEW.id,NEW.owner_id,NEW.task_id,NEW.role,NEW.expected_bytes,NEW.expected_sha256,NEW.expected_mime)
  IS DISTINCT FROM ROW(OLD.id,OLD.owner_id,OLD.task_id,OLD.role,OLD.expected_bytes,OLD.expected_sha256,OLD.expected_mime)
 THEN RAISE EXCEPTION 'UPLOAD_IDENTITY_IMMUTABLE' USING ERRCODE='P0001'; END IF;
 IF NEW.recovery_renewals<OLD.recovery_renewals OR (OLD.abandoned_at IS NOT NULL AND NEW.abandoned_at IS DISTINCT FROM OLD.abandoned_at)
 THEN RAISE EXCEPTION 'UPLOAD_RECOVERY_REVOKED' USING ERRCODE='P0001'; END IF;
 IF OLD.abandoned_at IS NOT NULL AND NEW.status NOT IN('FAILED','EXPIRED')
 THEN RAISE EXCEPTION 'UPLOAD_RECOVERY_REVOKED' USING ERRCODE='P0001'; END IF;
 IF OLD.source_id IS NOT NULL AND NEW.source_id IS DISTINCT FROM OLD.source_id
 THEN RAISE EXCEPTION 'UPLOAD_SOURCE_IMMUTABLE' USING ERRCODE='P0001'; END IF;
 IF NEW.source_id IS DISTINCT FROM OLD.source_id AND NEW.status<>'COMPLETED'
 THEN RAISE EXCEPTION 'UPLOAD_SOURCE_IMMUTABLE' USING ERRCODE='P0001'; END IF;
 IF NEW.status IS DISTINCT FROM OLD.status AND NOT(
  (OLD.status='ISSUED' AND NEW.status IN('RECEIVING','FAILED','EXPIRED')) OR
  (OLD.status='RECEIVING' AND NEW.status IN('RECEIVED','FAILED','EXPIRED')) OR
  (OLD.status='RECEIVED' AND NEW.status IN('COMPLETED','FAILED','EXPIRED')) OR
  (OLD.status IN('COMPLETED','FAILED') AND NEW.status='EXPIRED'))
 THEN RAISE EXCEPTION 'UPLOAD_STATE_REVOKED' USING ERRCODE='P0001'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER upload_recovery_identity BEFORE UPDATE ON p07.upload_sessions
 FOR EACH ROW EXECUTE FUNCTION p07.guard_upload_recovery_identity();
