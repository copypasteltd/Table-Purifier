-- Historical quotes retain NULL: their exact original environment cannot be safely inferred.
ALTER TABLE p07.quotes ADD COLUMN origin_environment jsonb, ADD COLUMN admission_snapshot jsonb, ADD COLUMN admission_sha256 text;
ALTER TABLE p07.quotes ADD CONSTRAINT quote_admission_shape CHECK(
 (origin_environment IS NULL AND admission_snapshot IS NULL AND admission_sha256 IS NULL) OR
 (origin_environment IS NOT NULL AND admission_snapshot IS NOT NULL AND admission_sha256 IS NOT NULL
  AND jsonb_typeof(origin_environment)='object' AND jsonb_typeof(admission_snapshot)='object' AND admission_sha256~'^[a-f0-9]{64}$'));
-- Quote immutability already applies to the additive columns. Serialize each admission observation with operator release writes.
CREATE FUNCTION p07.lock_trade_release_scope() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
DECLARE old_key bigint; new_key bigint;
BEGIN
 IF TG_OP<>'INSERT' THEN old_key=hashtextextended(jsonb_build_array('p07-trade-release',OLD.provider,OLD.app_alias,OLD.os,OLD.build_id)::text,0); END IF;
 IF TG_OP<>'DELETE' THEN new_key=hashtextextended(jsonb_build_array('p07-trade-release',NEW.provider,NEW.app_alias,NEW.os,NEW.build_id)::text,0); END IF;
 IF old_key IS NOT NULL AND new_key IS NOT NULL AND old_key<>new_key THEN
  PERFORM pg_advisory_xact_lock(least(old_key,new_key)); PERFORM pg_advisory_xact_lock(greatest(old_key,new_key));
 ELSE PERFORM pg_advisory_xact_lock(coalesce(old_key,new_key)); END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER trade_release_scope_lock BEFORE INSERT OR UPDATE OR DELETE ON p07.capability_releases
 FOR EACH ROW EXECUTE FUNCTION p07.lock_trade_release_scope();
