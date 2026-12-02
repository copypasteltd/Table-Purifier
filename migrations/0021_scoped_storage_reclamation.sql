-- Object-scoped reclamation observations, never customer paths or content.
ALTER TABLE p07.upload_sessions ADD COLUMN intake_reclaimed_at timestamptz,ADD COLUMN intake_reclaim_checked_at timestamptz,ADD COLUMN intake_reclaim_error_code text;
ALTER TABLE p07.agent_sessions ADD COLUMN storage_checked_at timestamptz,ADD COLUMN storage_reclaim_error_code text;
CREATE FUNCTION p07.guard_intake_reclaimed() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN
 IF OLD.intake_reclaimed_at IS NOT NULL AND NEW.intake_reclaimed_at IS DISTINCT FROM OLD.intake_reclaimed_at
  THEN RAISE EXCEPTION 'INTAKE_RECLAMATION_IMMUTABLE' USING ERRCODE='P0001'; END IF;
 IF NEW.intake_reclaimed_at IS NOT NULL AND (NEW.received_object_key IS NOT NULL OR NEW.status NOT IN('COMPLETED','FAILED','EXPIRED'))
  THEN RAISE EXCEPTION 'INTAKE_RECLAMATION_INVALID' USING ERRCODE='P0001'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER intake_reclamation_fence BEFORE UPDATE ON p07.upload_sessions FOR EACH ROW EXECUTE FUNCTION p07.guard_intake_reclaimed();
GRANT SELECT ON p07.upload_sessions TO p07_control;
CREATE FUNCTION p07.storage_reclamation_candidates(p_limit integer)
RETURNS TABLE(kind text,owner_id uuid,resource_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,p07 AS $$
 (SELECT 'UPLOAD_INTAKE'::text,u.owner_id,u.id FROM p07.upload_sessions u
  WHERE u.intake_reclaimed_at IS NULL AND (u.status='COMPLETED' OR u.abandoned_at IS NOT NULL OR u.status='EXPIRED')
   AND (u.intake_reclaim_checked_at IS NULL OR u.intake_reclaim_checked_at<now()-interval '5 minutes')
  ORDER BY u.intake_reclaim_checked_at NULLS FIRST,u.created_at,u.id LIMIT least(greatest(p_limit,1),20))
 UNION ALL
 (SELECT 'SESSION_RESIDUE'::text,s.owner_id,s.id FROM p07.agent_sessions s
  WHERE (s.status='CLOSED' AND s.cleanup_status='SUCCEEDED' OR s.status IN('FAILED','CANCELED','INITIALIZATION_FAILED','RELEASING_RUNTIME') AND s.cleanup_status='NOT_REQUESTED')
   AND (s.storage_checked_at IS NULL OR s.storage_checked_at<now()-interval '1 hour')
  ORDER BY s.storage_checked_at NULLS FIRST,s.created_at,s.id LIMIT least(greatest(p_limit,1),20));
$$;
ALTER FUNCTION p07.storage_reclamation_candidates(integer) OWNER TO p07_control;
REVOKE ALL ON FUNCTION p07.storage_reclamation_candidates(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION p07.storage_reclamation_candidates(integer) TO p07_worker;
