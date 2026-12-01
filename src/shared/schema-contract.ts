/** Additive implementation schema; sealed DEV3 and archived Skill resources stay byte-identical. */
export const TEXT_FORMAT_VERSION='P07-TEXT-FORMAT-1' as const;
export interface TextFormat {version:typeof TEXT_FORMAT_VERSION;pattern:string;max_codepoints:number;}
export const textFormatJsonSchema={type:'object',additionalProperties:false,properties:{version:{const:TEXT_FORMAT_VERSION},pattern:{type:'string',minLength:2,maxLength:256},max_codepoints:{type:'integer',minimum:1,maximum:1024}},required:['version','pattern','max_codepoints'],description:'Full-value Unicode-scalar format; Host accepts only the versioned bounded non-backtracking subset.'};
export const schemaContractExtension={protocol:'P07-SCHEMA-EXTENSION-1',base:'P07-DEV-3.0.0',extensions:{SchemaField:{text_format:textFormatJsonSchema}}};
export function extendSchemaContracts(document:{components:{schemas:Record<string,object>}}):void{
 const field=document.components.schemas.SchemaField as {properties?:Record<string,unknown>}|undefined;
 if(!field?.properties||'text_format' in field.properties)throw new Error('Schema extension base missing or already modified.');
 field.properties.text_format=structuredClone(textFormatJsonSchema);
}
