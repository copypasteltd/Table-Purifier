-- Original-order expiry recovery is a permanent no-checkout fence, never an assumed payment failure.
ALTER TABLE p07.orders ADD COLUMN closure_observed_at timestamptz,ADD COLUMN closure_fact_sha256 text,
 ADD COLUMN retired_at timestamptz,ADD COLUMN retirement_operation_id uuid,ADD COLUMN late_refund_reference uuid;
ALTER TABLE p07.orders ADD CHECK((closure_observed_at IS NULL AND closure_fact_sha256 IS NULL) OR (closure_observed_at IS NOT NULL AND closure_fact_sha256 IS NOT NULL AND closure_fact_sha256 ~ '^[0-9a-f]{64}$'));
ALTER TABLE p07.orders ADD CHECK((retired_at IS NULL AND retirement_operation_id IS NULL) OR (retired_at IS NOT NULL AND retirement_operation_id IS NOT NULL));
ALTER TABLE p07.orders ADD FOREIGN KEY(owner_id,retirement_operation_id) REFERENCES p07.operations(owner_id,id);
CREATE FUNCTION p07.guard_order_retirement() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.retired_at IS NOT NULL OR NEW.retirement_operation_id IS NOT NULL OR NEW.late_refund_reference IS NOT NULL
   THEN RAISE EXCEPTION 'ORDER_RETIREMENT_INVALID' USING ERRCODE='P0001'; END IF;
 ELSE
  IF OLD.retired_at IS NOT NULL AND ROW(NEW.retired_at,NEW.retirement_operation_id) IS DISTINCT FROM ROW(OLD.retired_at,OLD.retirement_operation_id)
   THEN RAISE EXCEPTION 'ORDER_RETIREMENT_IMMUTABLE' USING ERRCODE='P0001'; END IF;
  IF OLD.late_refund_reference IS NOT NULL AND NEW.late_refund_reference IS DISTINCT FROM OLD.late_refund_reference
   THEN RAISE EXCEPTION 'LATE_REFUND_REFERENCE_IMMUTABLE' USING ERRCODE='P0001'; END IF;
  IF OLD.retired_at IS NULL AND NEW.retired_at IS NOT NULL THEN
   IF NEW.payment_status='CONFIRMED' OR NEW.reconciliation_required OR NEW.refunded_minor+NEW.refund_reserved_minor<>0
     OR EXISTS(SELECT 1 FROM p07.runs r WHERE r.owner_id=NEW.owner_id AND r.contract_id=NEW.contract_id)
     OR NOT EXISTS(SELECT 1 FROM p07.quotes q WHERE q.owner_id=NEW.owner_id AND q.id=NEW.quote_id AND q.expires_at<=clock_timestamp())
     OR NOT((NEW.payment_status='NOT_CREATED' AND NOT EXISTS(SELECT 1 FROM p07.payment_attempts a WHERE a.owner_id=NEW.owner_id AND a.order_id=NEW.id))
       OR (NEW.payment_status='CLOSED' AND NEW.closure_fact_sha256 IS NOT NULL AND NEW.closure_observed_at<=clock_timestamp() AND NEW.closure_observed_at>clock_timestamp()-interval '60 seconds'))
   THEN RAISE EXCEPTION 'ORDER_NOT_SAFE_TO_RETIRE' USING ERRCODE='P0001'; END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER original_order_retirement BEFORE INSERT OR UPDATE ON p07.orders FOR EACH ROW EXECUTE FUNCTION p07.guard_order_retirement();
CREATE FUNCTION p07.guard_retired_order_run() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,p07 AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM p07.entitlement_grants g JOIN p07.orders o ON o.id=g.order_id AND o.owner_id=g.owner_id WHERE g.owner_id=NEW.owner_id AND g.id=NEW.grant_id AND o.retired_at IS NOT NULL)
  THEN RAISE EXCEPTION 'RETIRED_PAYMENT_ORDER' USING ERRCODE='P0001'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER retired_order_cannot_start_run BEFORE INSERT ON p07.runs FOR EACH ROW EXECUTE FUNCTION p07.guard_retired_order_run();
-- Old pending/unknown orders retain bounded, backoff original-reference polling even after local environment expiry.
CREATE OR REPLACE FUNCTION p07.maintenance_candidates()
RETURNS TABLE(kind text,owner_id uuid,resource_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,p07 AS $$
 (SELECT 'PAYMENT_QUERY'::text,o.owner_id,o.id FROM p07.orders o WHERE o.payment_status IN('PENDING','UNKNOWN')
  AND EXISTS(SELECT 1 FROM p07.payment_attempts a WHERE a.order_id=o.id AND(a.last_checked_at IS NULL OR a.last_checked_at<now()-CASE WHEN o.created_at>now()-interval '24 hours' THEN interval '30 seconds' ELSE interval '1 hour' END))
  ORDER BY o.updated_at LIMIT 20)
 UNION ALL
 (SELECT 'REFUND_QUERY'::text,r.owner_id,r.id FROM p07.refunds r WHERE r.status IN('PROCESSING','UNKNOWN')
  AND(r.last_checked_at IS NULL OR r.last_checked_at<now()-interval '30 seconds') ORDER BY r.created_at LIMIT 20)
$$;
