-- Private schema history has immutable complete definitions. Only explicit privacy purge may remove content.
ALTER TABLE p07.private_template_versions ADD COLUMN name_at_save text CHECK(name_at_save IS NULL OR length(name_at_save) BETWEEN 1 AND 200),
 ADD COLUMN copied_from_version_id uuid,ADD COLUMN copied_from_sha256 text;
ALTER TABLE p07.private_template_versions ADD FOREIGN KEY(owner_id,copied_from_version_id) REFERENCES p07.private_template_versions(owner_id,id);
ALTER TABLE p07.private_template_versions ADD CHECK((copied_from_version_id IS NULL AND copied_from_sha256 IS NULL) OR (copied_from_version_id IS NOT NULL AND copied_from_sha256 IS NOT NULL AND copied_from_sha256 ~ '^[0-9a-f]{64}$'));
CREATE FUNCTION p07.guard_private_schema_version() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
DECLARE head p07.private_templates;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'PRIVATE_SCHEMA_VERSION_IMMUTABLE' USING ERRCODE='P0001'; END IF;
 SELECT * INTO head FROM p07.private_templates WHERE id=NEW.template_id AND owner_id=NEW.owner_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PRIVATE_SCHEMA_HEAD_MISSING' USING ERRCODE='P0001'; END IF;
 IF TG_OP='UPDATE' THEN
  IF ROW(NEW.id,NEW.owner_id,NEW.template_id,NEW.version,NEW.content_sha256,NEW.sanitizer_version,NEW.consent_id,NEW.created_at,NEW.copied_from_version_id,NEW.copied_from_sha256)
    IS DISTINCT FROM ROW(OLD.id,OLD.owner_id,OLD.template_id,OLD.version,OLD.content_sha256,OLD.sanitizer_version,OLD.consent_id,OLD.created_at,OLD.copied_from_version_id,OLD.copied_from_sha256)
   OR NOT(NEW.content=OLD.content AND NEW.name_at_save IS NOT DISTINCT FROM OLD.name_at_save OR head.deleted_at IS NOT NULL AND pg_has_role(current_user,'p07_worker','member') AND EXISTS(SELECT 1 FROM p07.deletion_requests d WHERE d.owner_id=NEW.owner_id AND d.status='PURGING' AND (d.scope->>'kind'='ACCOUNT' OR d.scope->>'kind'='PRIVATE_TEMPLATE' AND (d.scope->'resource_ids') ? NEW.template_id::text)) AND NEW.content='{}'::jsonb AND NEW.name_at_save IS NULL)
  THEN RAISE EXCEPTION 'PRIVATE_SCHEMA_VERSION_IMMUTABLE' USING ERRCODE='P0001'; END IF;
 ELSE
  IF head.deleted_at IS NOT NULL OR NEW.content='{}'::jsonb OR NEW.name_at_save IS NULL
    OR NEW.version<>(CASE WHEN head.current_template_version_id IS NULL THEN 1 ELSE head.version+1 END)
   THEN RAISE EXCEPTION 'PRIVATE_SCHEMA_VERSION_INVALID' USING ERRCODE='P0001'; END IF;
  IF NEW.copied_from_version_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM p07.private_template_versions v JOIN p07.private_templates t ON t.owner_id=v.owner_id AND t.id=v.template_id
    WHERE v.owner_id=NEW.owner_id AND v.id=NEW.copied_from_version_id AND v.content_sha256=NEW.copied_from_sha256 AND v.content<>'{}'::jsonb AND t.deleted_at IS NULL)
   THEN RAISE EXCEPTION 'PRIVATE_SCHEMA_COPY_SOURCE_INVALID' USING ERRCODE='P0001'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER private_schema_version_immutable BEFORE INSERT OR UPDATE OR DELETE ON p07.private_template_versions FOR EACH ROW EXECUTE FUNCTION p07.guard_private_schema_version();
CREATE FUNCTION p07.guard_private_schema_head() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF ROW(NEW.id,NEW.owner_id,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.owner_id,OLD.created_at)
    OR OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
   THEN RAISE EXCEPTION 'PRIVATE_SCHEMA_HEAD_IMMUTABLE' USING ERRCODE='P0001'; END IF;
  IF OLD.current_template_version_id IS NOT NULL AND NEW.current_template_version_id IS NULL THEN RAISE EXCEPTION 'PRIVATE_SCHEMA_HEAD_INVALID' USING ERRCODE='P0001'; END IF;
  IF NEW.current_template_version_id IS DISTINCT FROM OLD.current_template_version_id AND NOT(OLD.current_template_version_id IS NULL AND NEW.version=1 OR NEW.version=OLD.version+1)
   THEN RAISE EXCEPTION 'PRIVATE_SCHEMA_HEAD_INVALID' USING ERRCODE='P0001'; END IF;
 END IF;
 IF NEW.current_template_version_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM p07.private_template_versions v WHERE v.owner_id=NEW.owner_id AND v.template_id=NEW.id AND v.id=NEW.current_template_version_id AND v.version=NEW.version)
  THEN RAISE EXCEPTION 'PRIVATE_SCHEMA_HEAD_INVALID' USING ERRCODE='P0001'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER private_schema_head_scope BEFORE INSERT OR UPDATE ON p07.private_templates FOR EACH ROW EXECUTE FUNCTION p07.guard_private_schema_head();

-- A reuse grant is bound on its first successful application; it cannot authorize another task/version.
ALTER TABLE p07.consents ADD COLUMN reuse_task_id uuid,ADD COLUMN reuse_template_version_id uuid,ADD COLUMN reuse_content_sha256 text;
ALTER TABLE p07.consents ADD FOREIGN KEY(owner_id,reuse_task_id) REFERENCES p07.tasks(owner_id,id),ADD FOREIGN KEY(owner_id,reuse_template_version_id) REFERENCES p07.private_template_versions(owner_id,id);
ALTER TABLE p07.consents ADD CHECK((reuse_task_id IS NULL AND reuse_template_version_id IS NULL AND reuse_content_sha256 IS NULL) OR (scope='REUSE_PRIVATE_TEMPLATE' AND action='GRANT' AND reuse_task_id IS NOT NULL AND reuse_template_version_id IS NOT NULL AND reuse_content_sha256 IS NOT NULL AND reuse_content_sha256 ~ '^[0-9a-f]{64}$'));
CREATE FUNCTION p07.guard_private_reuse_binding() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.reuse_task_id IS NOT NULL AND ROW(NEW.reuse_task_id,NEW.reuse_template_version_id,NEW.reuse_content_sha256) IS DISTINCT FROM ROW(OLD.reuse_task_id,OLD.reuse_template_version_id,OLD.reuse_content_sha256)
  THEN RAISE EXCEPTION 'PRIVATE_SCHEMA_REUSE_BINDING_IMMUTABLE' USING ERRCODE='P0001'; END IF;
 IF NEW.reuse_task_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM p07.private_template_versions v WHERE v.owner_id=NEW.owner_id AND v.id=NEW.reuse_template_version_id AND v.content_sha256=NEW.reuse_content_sha256)
  THEN RAISE EXCEPTION 'PRIVATE_SCHEMA_REUSE_BINDING_INVALID' USING ERRCODE='P0001'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER private_reuse_binding BEFORE INSERT OR UPDATE ON p07.consents FOR EACH ROW EXECUTE FUNCTION p07.guard_private_reuse_binding();
