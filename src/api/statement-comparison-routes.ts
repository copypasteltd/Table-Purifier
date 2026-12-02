import type {FastifyInstance,FastifyRequest} from 'fastify';
import type {Application} from '../application.js';
import {statementRequest,statementComparisonResponse} from '../shared/statement-comparison.js';
import {statementComparison} from '../domain/statement-comparison.js';
import {invariant} from '../shared/errors.js';
import {constantTimeEqual,sha256} from '../shared/crypto.js';
/** Authentication does not certify input provenance. This route can compare, never settle money. */
export function registerStatementComparisonRoutes(app:FastifyInstance,a:Application,bearer:(req:FastifyRequest)=>string){
 app.post('/transport/v1/operator/statement-comparisons',{bodyLimit:512000},async req=>{
  invariant(a.config.P07_OPERATOR_TOKEN_HASH&&/^[a-f0-9]{64}$/.test(a.config.P07_OPERATOR_TOKEN_HASH)&&constantTimeEqual(sha256(bearer(req)),a.config.P07_OPERATOR_TOKEN_HASH),'OPERATOR_AUTH_REQUIRED','需要独立的财务运营身份。',403);
  const body=statementRequest.parse(req.body);const data=await a.db.withOwner(body.owner_id,async tx=>{await tx.query('SET TRANSACTION READ ONLY');return statementComparison(tx,body);});return {request_id:req.id,data:statementComparisonResponse.parse(data)};
 });
}
