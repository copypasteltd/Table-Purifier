/** Additive API06 option. A distinct event always starts from one attached, verified SOURCE. */
export const SOURCE_EVENT_PROTOCOL='P07-SOURCE-EVENT-1' as const;
const identity={
  protocol:{const:SOURCE_EVENT_PROTOCOL},kind:{const:'INDEPENDENT_EVENT'},
  original_source_id:{type:'string',format:'uuid'}
};
const relation={type:'object',additionalProperties:false,properties:identity,required:Object.keys(identity)};
const declaration={...relation,properties:{...identity,expected_sha256:{type:'string',pattern:'^[a-f0-9]{64}$'},confirm:{const:true}},
  required:[...relation.required,'expected_sha256','confirm']};
export const sourceEventContract={protocol:SOURCE_EVENT_PROTOCOL,Request06:{duplicate_relation:declaration},
  Source:{duplicate_relation:relation},Data06:{reused_existing:{type:'boolean'}}};
export function extendSourceEventContracts(schemas:Record<string,object>){
  for(const name of ['Request06','Source','Data06'] as const){
    const schema=schemas[name] as {properties:Record<string,unknown>};
    Object.assign(schema.properties,structuredClone(sourceEventContract[name]));
  }
  Object.assign(schemas.Request06!,{dependentRequired:{duplicate_relation:['source_id']}});
}
