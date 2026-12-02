-- Read original request/ledger summaries; no historic money or terminal fact is rewritten.
CREATE INDEX refunds_owner_order_summary ON p07.refunds(owner_id,order_id,status) INCLUDE(provider,amount_minor,amount_unit,merchant_refund_ref);
CREATE INDEX refund_ledger_owner_order_summary ON p07.payment_ledger(owner_id,order_id) INCLUDE(provider,provider_fact_key,amount_minor,amount_unit) WHERE kind='REFUND';
