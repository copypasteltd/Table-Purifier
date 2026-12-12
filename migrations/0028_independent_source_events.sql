-- A new occurrence is a separate source, referencing a verified original from this task.
-- Separate storage keys keep removals independent. The session owns both objects until purge.
CREATE FUNCTION p07.guard_source_event() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.duplicate_of IS DISTINCT FROM OLD.duplicate_of OR
     (OLD.duplicate_of IS NOT NULL AND ROW(NEW.id,NEW.owner_id,NEW.session_id,NEW.role,NEW.kind,NEW.content_sha256,NEW.byte_count,NEW.media_type)
       IS DISTINCT FROM ROW(OLD.id,OLD.owner_id,OLD.session_id,OLD.role,OLD.kind,OLD.content_sha256,OLD.byte_count,OLD.media_type))
  THEN RAISE EXCEPTION 'SOURCE_EVENT_IMMUTABLE' USING ERRCODE='P0001'; END IF;
 ELSIF NEW.duplicate_of IS NOT NULL AND (NEW.role<>'SOURCE' OR NEW.id=NEW.duplicate_of OR NOT EXISTS(
  SELECT 1 FROM p07.source_files original
  JOIN p07.task_source_links link ON link.owner_id=original.owner_id AND link.source_id=original.id AND link.role='SOURCE' AND link.removed_at IS NULL
  JOIN p07.tasks task ON task.owner_id=link.owner_id AND task.id=link.task_id AND task.agent_session_id=original.session_id
  WHERE original.id=NEW.duplicate_of AND original.owner_id=NEW.owner_id AND original.session_id=NEW.session_id
    AND original.deleted_at IS NULL AND original.status='RECEIVED' AND original.role='SOURCE' AND task.deleted_at IS NULL
    AND original.kind=NEW.kind AND original.media_type=NEW.media_type AND original.content_sha256=NEW.content_sha256 AND original.byte_count=NEW.byte_count
 )) THEN RAISE EXCEPTION 'SOURCE_EVENT_SCOPE_MISMATCH' USING ERRCODE='P0001'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER source_event_identity BEFORE INSERT OR UPDATE ON p07.source_files FOR EACH ROW EXECUTE FUNCTION p07.guard_source_event();
REVOKE EXECUTE ON FUNCTION p07.guard_source_event() FROM PUBLIC;
