// Read-only projection. No matching sample IDs, recomputation or business authorization is inferred here.
const labels={label:'字段名称',description:'字段含义',order:'字段顺序',type:'数据类型',required:'必填',nullable:'允许空值',unit:'单位',scale:'小数精度',enum_values:'枚举选项',closed_enum:'封闭枚举',text_format:'文本格式',value_rule:'派生／默认规则',purpose:'规范用途',row_kind:'一行代表的对象',identity_keys:'识别记录的字段',locale:'语言',timezone:'时区',rounding:'舍入策略',rules:'跨字段规则',export_policy:'导出策略',schema_id:'规范标识',version:'规范版本',origin:'规范来源',field_sequence:'字段列表顺序','$presence':'字段存在性'};
export function changeView(proposal){const change=proposal?.change_preview?.schema_change;if(!change)return null;
 return {sha256:change.sha256,baseVersion:change.base_proposal_version,beforeGoal:change.before_goal??'未设置',afterGoal:change.after_goal??'未设置',goalChanged:change.before_goal!==change.after_goal,
  beforeGoalVersion:change.before_goal_version,afterGoalVersion:change.after_goal_version,beforePreview:change.before_preview_count,afterPreview:change.after_preview_count,beforeEstimate:change.before_estimated_records===null?'未知':String(change.before_estimated_records),afterEstimate:change.after_estimated_records===null?'未知':String(change.after_estimated_records),
  fields:change.field_changes.map(c=>({id:c.field_id,label:c.after?.label??c.before?.label??c.field_id,kind:{ADDED:'新增字段',REMOVED:'删除字段',UPDATED:'修改字段'}[c.kind],properties:c.properties.map(p=>labels[p]??p).join('、'),before:JSON.stringify(c.before,null,2),after:JSON.stringify(c.after,null,2)})),
  globals:change.global_changes.map(c=>({id:c.property,label:labels[c.property]??c.property,before:c.before_json,after:c.after_json})),
  impacts:change.sample_impacts.map((r,i)=>({id:r.record_id,title:'原分析样本 '+(i+1),changed:r.changed_field_ids.join('、')||'未发现定义改动',removed:r.removed_non_null_field_ids.join('、')||'无已知非空字段删除',invalid:r.invalid_under_new_schema.join('、')||'未发现基础类型／格式失败'})),
  warning:'只检查原分析样本，不代表全量影响。新旧样本未建立身份对应；粒度／合并拆分和重要性仍需核对。预计条数不是已验证记录数。'};
}
