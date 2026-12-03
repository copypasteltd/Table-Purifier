import type {FastifyInstance,FastifyRequest} from 'fastify';
import {z} from 'zod';
import type {Application} from '../application.js';
import {constantTimeEqual,sha256} from '../shared/crypto.js';
import {invariant} from '../shared/errors.js';
import {saveStatementReport,triageCommand} from '../shared/statement-report.js';
import {saveReport,readReport,readDiscrepancy,listDiscrepancies,appendTriage,statementQueueQuery} from '../domain/statement-report.js';
/** Durable unverified comparison evidence only. No resolution, funds, rights or provider mutation. */
export function registerStatementReportRoutes(app:FastifyInstance,a:Application,bearer:(req:FastifyRequest)=>string){
 const operator=(req:FastifyRequest)=>{invariant(a.config.P07_OPERATOR_TOKEN_HASH&&/^[a-f0-9]{64}$/.test(a.config.P07_OPERATOR_TOKEN_HASH)&&constantTimeEqual(sha256(bearer(req)),a.config.P07_OPERATOR_TOKEN_HASH),'OPERATOR_AUTH_REQUIRED','需要独立的财务运营身份。',403);return sha256('statement-operator:'+a.config.P07_OPERATOR_TOKEN_HASH);};
 const scope=z.object({owner_id:z.uuid()}).strict(),params=z.object({id:z.uuid()}).strict();
 app.post('/transport/v1/operator/statement-reports',{bodyLimit:512000},async req=>{const actor=operator(req),body=saveStatementReport.parse(req.body);const data=await a.db.withOwner(body.statement.owner_id,tx=>saveReport(tx,body,actor,req.id));return {request_id:req.id,data};});
 app.get('/transport/v1/operator/statement-reports/:id',async req=>{operator(req);const id=params.parse(req.params).id,q=scope.parse(req.query);return {request_id:req.id,data:await a.db.withOwner(q.owner_id,async tx=>{await tx.query('SET TRANSACTION READ ONLY');return readReport(tx,q.owner_id,id);})};});
 app.get('/transport/v1/operator/statement-discrepancies',async req=>{operator(req);const q=statementQueueQuery.parse(req.query);return {request_id:req.id,data:await a.db.withOwner(q.owner_id,async tx=>{await tx.query('SET TRANSACTION READ ONLY');return listDiscrepancies(tx,q,a.config.P07_TOKEN_SECRET);})};});
 app.get('/transport/v1/operator/statement-discrepancies/:id',async req=>{operator(req);const id=params.parse(req.params).id,q=scope.parse(req.query);return {request_id:req.id,data:await a.db.withOwner(q.owner_id,async tx=>{await tx.query('SET TRANSACTION READ ONLY');return readDiscrepancy(tx,q.owner_id,id);})};});
 app.post('/transport/v1/operator/statement-discrepancies/:id/events',async req=>{const actor=operator(req),id=params.parse(req.params).id,body=triageCommand.parse(req.body),key=String(req.headers['idempotency-key']??'');return {request_id:req.id,data:await a.db.withOwner(body.owner_id,tx=>appendTriage(tx,id,body,key,actor,req.id))};});
}
