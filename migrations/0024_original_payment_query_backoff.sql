-- Original-reference read polling metadata is separate from payment facts and sold rights.
ALTER TABLE p07.payment_attempts ADD COLUMN query_generation bigint NOT NULL DEFAULT 0 CHECK(query_generation BETWEEN 0 AND 9007199254740991),
 ADD COLUMN query_inflight boolean NOT NULL DEFAULT false,ADD COLUMN query_started_at timestamptz,ADD COLUMN query_finished_at timestamptz,ADD COLUMN query_next_at timestamptz,
 ADD COLUMN query_failures integer NOT NULL DEFAULT 0 CHECK(query_failures BETWEEN 0 AND 16),
 ADD COLUMN query_error_code text CHECK(query_error_code IN('QUERY_UNAVAILABLE','FACT_REJECTED','QUERY_FAILED'));
CREATE INDEX payment_attempt_query_latest ON p07.payment_attempts(owner_id,order_id,created_at DESC,id DESC);
CREATE INDEX original_payment_query_jobs ON p07.jobs(owner_id,(payload->>'order_id')) WHERE kind='PAYMENT_QUERY' AND status IN('READY','LEASED');
CREATE INDEX original_refund_query_jobs ON p07.jobs(owner_id,(payload->>'refund_id')) WHERE kind IN('REFUND','REFUND_QUERY') AND status IN('READY','LEASED');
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
  WHERE r.status IN('PROCESSING','UNKNOWN') AND (r.last_checked_at IS NULL OR r.last_checked_at<now()-interval '30 seconds')
   AND NOT EXISTS(SELECT 1 FROM p07.jobs j WHERE j.owner_id=r.owner_id AND j.kind IN('REFUND','REFUND_QUERY') AND j.payload->>'refund_id'=r.id::text AND (j.status='READY' AND j.attempts<3 OR j.status='LEASED' AND (j.attempts<3 OR j.lease_until>now())))
  ORDER BY coalesce(r.last_checked_at,r.created_at),r.id LIMIT 20)
$$;
