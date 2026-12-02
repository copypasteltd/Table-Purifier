-- Original refund requests are never re-created because a read/submit acknowledgement is uncertain.
ALTER TABLE p07.refunds ADD COLUMN submit_started_at timestamptz,
 ADD COLUMN query_generation bigint NOT NULL DEFAULT 0 CHECK(query_generation BETWEEN 0 AND 9007199254740991),
 ADD COLUMN query_inflight boolean NOT NULL DEFAULT false,ADD COLUMN query_started_at timestamptz,ADD COLUMN query_finished_at timestamptz,ADD COLUMN query_next_at timestamptz,
 ADD COLUMN query_failures integer NOT NULL DEFAULT 0 CHECK(query_failures BETWEEN 0 AND 16),
 ADD COLUMN query_error_code text CHECK(query_error_code IN('QUERY_UNAVAILABLE','FACT_REJECTED','QUERY_FAILED'));
UPDATE p07.refunds SET submit_started_at=created_at WHERE status IN('PROCESSING','UNKNOWN','SUCCEEDED','FAILED');
CREATE FUNCTION p07.guard_original_refund_submit() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN
 IF ROW(NEW.id,NEW.owner_id,NEW.order_id,NEW.provider,NEW.merchant_refund_ref,NEW.amount_minor,NEW.amount_unit,NEW.operation_id,NEW.retry_of,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.owner_id,OLD.order_id,OLD.provider,OLD.merchant_refund_ref,OLD.amount_minor,OLD.amount_unit,OLD.operation_id,OLD.retry_of,OLD.created_at) THEN RAISE EXCEPTION 'REFUND_REQUEST_IMMUTABLE' USING ERRCODE='P0001';END IF;
 IF OLD.submit_started_at IS NOT NULL AND NEW.submit_started_at IS DISTINCT FROM OLD.submit_started_at THEN RAISE EXCEPTION 'REFUND_SUBMIT_IMMUTABLE' USING ERRCODE='P0001';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER original_refund_submit_marker BEFORE UPDATE ON p07.refunds FOR EACH ROW EXECUTE FUNCTION p07.guard_original_refund_submit();
CREATE OR REPLACE FUNCTION p07.maintenance_candidates()
RETURNS TABLE(kind text,owner_id uuid,resource_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,p07 AS $$
 (SELECT 'PAYMENT_QUERY'::text,o.owner_id,o.id FROM p07.orders o
  CROSS JOIN LATERAL(SELECT a.* FROM p07.payment_attempts a WHERE a.owner_id=o.owner_id AND a.order_id=o.id ORDER BY a.created_at DESC,a.id DESC LIMIT 1)a
  WHERE o.payment_status IN('PENDING','UNKNOWN')
   AND greatest(coalesce(a.query_next_at,'-infinity'::timestamptz),coalesce(a.last_checked_at+CASE WHEN o.created_at>now()-interval '24 hours' THEN interval '30 seconds' ELSE interval '1 hour' END,a.created_at))<=now()
   AND NOT EXISTS(SELECT 1 FROM p07.jobs j WHERE j.owner_id=o.owner_id AND j.kind='PAYMENT_QUERY' AND j.payload->>'order_id'=o.id::text AND (j.status='READY' AND j.attempts<3 OR j.status='LEASED' AND (j.attempts<3 OR j.lease_until>now())))
  ORDER BY greatest(coalesce(a.query_next_at,'-infinity'::timestamptz),coalesce(a.last_checked_at+CASE WHEN o.created_at>now()-interval '24 hours' THEN interval '30 seconds' ELSE interval '1 hour' END,a.created_at)),a.query_finished_at NULLS FIRST,o.id LIMIT 20)
 UNION ALL
 (SELECT 'REFUND_QUERY'::text,r.owner_id,r.id FROM p07.refunds r
  WHERE r.status IN('PROCESSING','UNKNOWN')
   AND greatest(coalesce(r.query_next_at,'-infinity'::timestamptz),coalesce(r.last_checked_at+CASE WHEN r.created_at>now()-interval '24 hours' THEN interval '30 seconds' ELSE interval '1 hour' END,r.created_at))<=now()
   AND NOT EXISTS(SELECT 1 FROM p07.jobs j WHERE j.owner_id=r.owner_id AND j.kind IN('REFUND','REFUND_QUERY') AND j.payload->>'refund_id'=r.id::text AND (j.status='READY' AND j.attempts<3 OR j.status='LEASED' AND (j.attempts<3 OR j.lease_until>now())))
  ORDER BY greatest(coalesce(r.query_next_at,'-infinity'::timestamptz),coalesce(r.last_checked_at+CASE WHEN r.created_at>now()-interval '24 hours' THEN interval '30 seconds' ELSE interval '1 hour' END,r.created_at)),r.query_finished_at NULLS FIRST,r.id LIMIT 20)
$$;
