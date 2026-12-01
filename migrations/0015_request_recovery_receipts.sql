-- Forward-only metadata for lost acknowledgements; no original request bodies are retained here.
ALTER TABLE p07.idempotency_records
 ADD COLUMN recovery_method text,
 ADD COLUMN recovery_path text,
 ADD COLUMN recovery_sha256 text,
 ADD COLUMN recovery_refs jsonb NOT NULL DEFAULT '{}'::jsonb,
 ADD COLUMN canceled_at timestamptz;
ALTER TABLE p07.idempotency_records ADD CONSTRAINT recovery_identity_shape CHECK(
 (recovery_method IS NULL AND recovery_path IS NULL AND recovery_sha256 IS NULL) OR
 (recovery_method IN('POST','DELETE') AND length(recovery_path) BETWEEN 1 AND 1400 AND recovery_sha256 ~ '^[a-f0-9]{64}$'));
ALTER TABLE p07.idempotency_records ADD CONSTRAINT recovery_cancel_shape CHECK(
 canceled_at IS NULL OR (state='COMPLETED' AND response_body IS NULL AND response_status=409));
CREATE FUNCTION p07.guard_recovery_receipt() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN
 IF ROW(NEW.owner_id,NEW.route_id,NEW.key_hash,NEW.request_sha256,NEW.recovery_method,NEW.recovery_path,NEW.recovery_sha256,NEW.recovery_refs,NEW.canceled_at)
  IS DISTINCT FROM ROW(OLD.owner_id,OLD.route_id,OLD.key_hash,OLD.request_sha256,OLD.recovery_method,OLD.recovery_path,OLD.recovery_sha256,OLD.recovery_refs,OLD.canceled_at)
 THEN RAISE EXCEPTION 'RECOVERY_RECEIPT_IMMUTABLE' USING ERRCODE='P0001'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER recovery_receipt_guard BEFORE UPDATE ON p07.idempotency_records
 FOR EACH ROW EXECUTE FUNCTION p07.guard_recovery_receipt();
