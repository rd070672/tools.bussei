var zt=Object.defineProperty,jt=Object.defineProperties,$t=Object.getOwnPropertyDescriptors,fe=Object.getOwnPropertySymbols,ot=Object.prototype.hasOwnProperty,ct=Object.prototype.propertyIsEnumerable,Ce=(t,e)=>(e=Symbol[t])?e:Symbol.for("Symbol."+t),Gt=Math.pow,Pe=(t,e,n)=>e in t?zt(t,e,{enumerable:!0,configurable:!0,writable:!0,value:n}):t[e]=n,A=(t,e)=>{for(var n in e||(e={}))ot.call(e,n)&&Pe(t,n,e[n]);if(fe)for(var n of fe(e))ct.call(e,n)&&Pe(t,n,e[n]);return t},W=(t,e)=>jt(t,$t(e)),$e=(t,e)=>{var n={};for(var r in t)ot.call(t,r)&&e.indexOf(r)<0&&(n[r]=t[r]);if(t!=null&&fe)for(var r of fe(t))e.indexOf(r)<0&&ct.call(t,r)&&(n[r]=t[r]);return n},_=(t,e,n)=>Pe(t,typeof e!="symbol"?e+"":e,n),d=(t,e,n)=>new Promise((r,s)=>{var a=o=>{try{l(n.next(o))}catch(u){s(u)}},i=o=>{try{l(n.throw(o))}catch(u){s(u)}},l=o=>o.done?r(o.value):Promise.resolve(o.value).then(a,i);l((n=n.apply(t,e)).next())}),K=function(t,e){this[0]=t,this[1]=e},Le=(t,e,n)=>{var r=(i,l,o,u)=>{try{var c=n[i](l),m=(l=c.value)instanceof K,b=c.done;Promise.resolve(m?l[0]:l).then(p=>m?r(i==="return"?i:"next",l[1]?{done:p.done,value:p.value}:p,o,u):o({value:p,done:b})).catch(p=>r("throw",p,o,u))}catch(p){u(p)}},s=i=>a[i]=l=>new Promise((o,u)=>r(i,l,o,u)),a={};return n=n.apply(t,e),a[Ce("asyncIterator")]=()=>a,s("next"),s("throw"),s("return"),a},ut=(t,e,n)=>(e=t[Ce("asyncIterator")])?e.call(t):(t=t[Ce("iterator")](),e={},n=(r,s)=>(s=t[r])&&(e[r]=a=>new Promise((i,l,o)=>(a=s.call(t,a),o=a.done,Promise.resolve(a.value).then(u=>i({value:u,done:o}),l)))),n("next"),n("return"),e),dt={maxFileSize:4*1024*1024*1024-1,shardSize:2*1024*1024*1024},ht=1179993927,ft="general.alignment",Bt="split.no",mt="split.count",Ht="split.tensors.count",Jt={0:1,1:1,2:2,3:2,4:4,5:4,6:4,7:1,10:8,11:8,12:8},pt=class extends Error{},Qt=class{constructor(t){this.bytes=t,_(this,"pos",0),_(this,"view"),this.view=new DataView(t.buffer,t.byteOffset,t.byteLength)}need(t){if(this.pos+t>this.bytes.byteLength)throw new pt}u32(){this.need(4);let t=this.view.getUint32(this.pos,!0);return this.pos+=4,t}u16(){this.need(2);let t=this.view.getUint16(this.pos,!0);return this.pos+=2,t}u64(){this.need(8);let t=Number(this.view.getBigUint64(this.pos,!0));return this.pos+=8,t}skip(t){this.need(t),this.pos+=t}str(){let t=this.u64();this.need(t);let e=new TextDecoder().decode(this.bytes.subarray(this.pos,this.pos+t));return this.pos+=t,e}skipValue(t){if(t===8)this.skip(this.u64());else if(t===9){let e=this.u32(),n=this.u64();if(e===8||e===9)for(let r=0;r<n;r++)this.skipValue(e);else this.skip(n*this.typeSize(e))}else this.skip(this.typeSize(t))}slice(t){return this.bytes.slice(t,this.pos)}typeSize(t){let e=Jt[t];if(e===void 0)throw new Error(`Unknown GGUF type ${t}`);return e}},Yt=t=>{let e=new Qt(t);if(e.u32()!==ht)throw new Error("Not a GGUF file");let n=e.u32();if(n<2)throw new Error(`Unsupported GGUF version ${n}`);let r=e.u64(),s=e.u64(),a=[],i=32,l=0,o="",u="";for(let b=0;b<s;b++){let p=e.pos,f=e.str(),h=e.u32();f===ft&&h===4?i=e.u32():f===mt&&h===2?l=e.u16():f==="general.architecture"&&h===8?o=e.str():f==="general.type"&&h===8?u=e.str():e.skipValue(h),a.push({key:f,raw:e.slice(p)})}let c=[];for(let b=0;b<r;b++){let p=e.pos,f=e.str(),h=e.u32();e.skip(h*8+4);let y=e.slice(p);c.push({name:f,raw:y,offset:e.u64()})}let m=Math.ceil(e.pos/i)*i;return{version:n,splitCount:l,arch:o,type:u,kvs:a,tensors:c,alignment:i,dataStart:m}},gt=t=>d(void 0,null,function*(){let e=8388608;for(;;){e=Math.min(e,t.size);let n=new Uint8Array(yield t.slice(0,e).arrayBuffer());try{return Yt(n)}catch(r){if(!(r instanceof pt)||e===t.size)throw r;e*=4}}}),Kt=t=>d(void 0,null,function*(){let e=yield gt(t);return{arch:e.arch,type:e.type,splitCount:e.splitCount,tensorNames:e.tensors.map(n=>n.name)}}),Vt=class{constructor(){_(this,"parts",[]),_(this,"length",0)}bytes(t){this.parts.push(t),this.length+=t.byteLength}num(t,e,n){let r=new Uint8Array(e);n(new DataView(r.buffer)),this.bytes(r)}u16(t){this.num(t,2,e=>e.setUint16(0,t,!0))}u32(t){this.num(t,4,e=>e.setUint32(0,t,!0))}i32(t){this.num(t,4,e=>e.setInt32(0,t,!0))}u64(t){this.num(t,8,e=>e.setBigUint64(0,BigInt(t),!0))}str(t){let e=new TextEncoder().encode(t);this.u64(e.byteLength),this.bytes(e)}finish(t){let e=Math.ceil(this.length/t)*t,n=new Uint8Array(e),r=0;for(let s of this.parts)n.set(s,r),r+=s.byteLength;return n}},Xt=t=>d(void 0,null,function*(){let{maxFileSize:e,shardSize:n}=dt;if(t.size<e)return[t];let r=yield gt(t);if(r.splitCount>1)throw new Error("A shard of a split GGUF is bigger than 4GB, please split the model into smaller shards");let{tensors:s,alignment:a,dataStart:i}=r,l=t.size-i,o=[],u=0;s.forEach((p,f)=>{let h=f+1<s.length?s[f+1].offset:l;if(h<p.offset||f===0&&p.offset!==0)throw new Error("GGUF tensors are not stored in order");(o.length===0||h-u>n)&&(o.push([]),u=p.offset),o[o.length-1].push(p)});let c=r.kvs.find(p=>p.key===ft),m=(t.name||"model").replace(/\.gguf$/i,""),b=p=>String(p).padStart(5,"0");return o.map((p,f)=>{let h=p[0].offset,y=f+1<o.length?o[f+1][0].offset:l,g=f===0?r.kvs.filter(x=>!x.key.startsWith("split.")):c?[c]:[],w=new Vt;w.u32(ht),w.u32(r.version),w.u64(p.length),w.u64(g.length+3);for(let x of g)w.bytes(x.raw);w.str(Bt),w.u32(2),w.u16(f),w.str(mt),w.u32(2),w.u16(o.length),w.str(Ht),w.u32(5),w.i32(s.length);for(let x of p)w.bytes(x.raw),w.u64(x.offset-h);let N=w.finish(a),S=t.slice(i+h,i+y);return new File([N,S],`${m}-${b(f+1)}-of-${b(o.length)}.gguf`)})}),_t=1,wt={erro_evt:{name:"erro_evt",structName:"glue_msg_error",className:"GlueMsgError",fields:[{type:"str",name:"message",isNullable:!1}]},load_req:{name:"load_req",structName:"glue_msg_load_req",className:"GlueMsgLoadReq",fields:[{type:"arr_str",name:"model_paths",isNullable:!1},{type:"str",name:"mmproj_path",isNullable:!0},{type:"bool",name:"n_ctx_auto",isNullable:!1},{type:"bool",name:"use_mmap",isNullable:!1},{type:"bool",name:"use_mlock",isNullable:!1},{type:"int",name:"n_gpu_layers",isNullable:!1},{type:"bool",name:"token_embd_on_gpu",isNullable:!0},{type:"bool",name:"moe_cpu",isNullable:!0},{type:"bool",name:"moe_disk",isNullable:!0},{type:"int",name:"moe_cache_mib",isNullable:!0},{type:"int",name:"rpc_mem_max",isNullable:!0},{type:"int",name:"n_ctx",isNullable:!1},{type:"int",name:"n_threads",isNullable:!1},{type:"str",name:"model_alias",isNullable:!0},{type:"int",name:"log_level",isNullable:!0},{type:"bool",name:"embeddings",isNullable:!0},{type:"bool",name:"offload_kqv",isNullable:!0},{type:"int",name:"n_batch",isNullable:!0},{type:"int",name:"n_ubatch",isNullable:!0},{type:"int",name:"n_parallel",isNullable:!0},{type:"str",name:"pooling_type",isNullable:!0},{type:"str",name:"rope_scaling_type",isNullable:!0},{type:"float",name:"rope_freq_base",isNullable:!0},{type:"float",name:"rope_freq_scale",isNullable:!0},{type:"float",name:"yarn_ext_factor",isNullable:!0},{type:"float",name:"yarn_attn_factor",isNullable:!0},{type:"float",name:"yarn_beta_fast",isNullable:!0},{type:"float",name:"yarn_beta_slow",isNullable:!0},{type:"int",name:"yarn_orig_ctx",isNullable:!0},{type:"str",name:"cache_type_k",isNullable:!0},{type:"str",name:"cache_type_v",isNullable:!0},{type:"bool",name:"kv_unified",isNullable:!0},{type:"bool",name:"flash_attn",isNullable:!0},{type:"bool",name:"swa_full",isNullable:!0},{type:"int",name:"n_ctx_checkpoints",isNullable:!0},{type:"int",name:"checkpoint_min_step",isNullable:!0},{type:"str",name:"chat_template",isNullable:!0},{type:"bool",name:"jinja",isNullable:!0},{type:"arr_str",name:"default_template_kwargs_keys",isNullable:!0},{type:"arr_str",name:"default_template_kwargs_vals",isNullable:!0},{type:"bool",name:"reasoning",isNullable:!0},{type:"int",name:"image_min_tokens",isNullable:!0},{type:"int",name:"image_max_tokens",isNullable:!0},{type:"bool",name:"warmup",isNullable:!0},{type:"bool",name:"no_kv_offload",isNullable:!0},{type:"bool",name:"mmproj_offload",isNullable:!0},{type:"bool",name:"cont_batching",isNullable:!0},{type:"int",name:"n_keep",isNullable:!0},{type:"bool",name:"ctx_shift",isNullable:!0},{type:"bool",name:"cache_idle_slots",isNullable:!0},{type:"int",name:"n_cache_reuse",isNullable:!0},{type:"arr_str",name:"lora_paths",isNullable:!0},{type:"arr_float",name:"lora_scales",isNullable:!0},{type:"bool",name:"lora_init_without_apply",isNullable:!0},{type:"str",name:"spec_draft_model",isNullable:!0},{type:"int",name:"spec_draft_ngl",isNullable:!0},{type:"int",name:"spec_draft_n_max",isNullable:!0},{type:"int",name:"spec_draft_n_min",isNullable:!0},{type:"float",name:"spec_draft_p_min",isNullable:!0},{type:"int",name:"spec_draft_threads",isNullable:!0},{type:"int",name:"spec_draft_threads_batch",isNullable:!0},{type:"str",name:"spec_type",isNullable:!0},{type:"int",name:"spec_ngram_simple_size_n",isNullable:!0},{type:"int",name:"spec_ngram_simple_size_m",isNullable:!0},{type:"int",name:"spec_ngram_simple_min_hits",isNullable:!0},{type:"int",name:"spec_ngram_mod_n_min",isNullable:!0},{type:"int",name:"spec_ngram_mod_n_max",isNullable:!0},{type:"int",name:"spec_ngram_mod_n_match",isNullable:!0},{type:"arr_str",name:"kv_overrides_keys",isNullable:!0},{type:"arr_str",name:"kv_overrides_vals",isNullable:!0},{type:"int",name:"reasoning_budget_tokens",isNullable:!0},{type:"str",name:"reasoning_budget_message",isNullable:!0},{type:"str",name:"reasoning_format",isNullable:!0},{type:"bool",name:"skip_chat_parsing",isNullable:!0},{type:"bool",name:"prefill_assistant",isNullable:!0}]},load_res:{name:"load_res",structName:"glue_msg_load_res",className:"GlueMsgLoadRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"n_rpc_workers",isNullable:!1},{type:"int",name:"n_ctx",isNullable:!1},{type:"int",name:"n_batch",isNullable:!1},{type:"int",name:"n_ubatch",isNullable:!1},{type:"int",name:"n_vocab",isNullable:!1},{type:"int",name:"n_ctx_train",isNullable:!1},{type:"int",name:"n_embd",isNullable:!1},{type:"int",name:"n_layer",isNullable:!1},{type:"arr_str",name:"metadata_key",isNullable:!1},{type:"arr_str",name:"metadata_val",isNullable:!1},{type:"int",name:"token_bos",isNullable:!1},{type:"int",name:"token_eos",isNullable:!1},{type:"int",name:"token_eot",isNullable:!1},{type:"arr_int",name:"list_tokens_eog",isNullable:!1},{type:"bool",name:"add_bos_token",isNullable:!1},{type:"bool",name:"add_eos_token",isNullable:!1},{type:"bool",name:"has_encoder",isNullable:!1},{type:"int",name:"token_decoder_start",isNullable:!1},{type:"str",name:"media_marker",isNullable:!1},{type:"bool",name:"has_image_input",isNullable:!1},{type:"bool",name:"has_audio_input",isNullable:!1},{type:"bool",name:"has_video_input",isNullable:!1},{type:"bool",name:"has_audio_output",isNullable:!1},{type:"bool",name:"has_chat",isNullable:!1},{type:"bool",name:"has_audio_stream",isNullable:!1},{type:"bool",name:"has_live_asr",isNullable:!1},{type:"bool",name:"has_audio_duplex",isNullable:!1},{type:"int",name:"audio_input_rate",isNullable:!1},{type:"int",name:"audio_output_rate",isNullable:!1},{type:"int",name:"audio_output_channels",isNullable:!1},{type:"arr_str",name:"audio_voices",isNullable:!1}]},cmpl_req:{name:"cmpl_req",structName:"glue_msg_completion_req",className:"GlueMsgCompletionReq",fields:[{type:"bool",name:"is_chat",isNullable:!1},{type:"bool",name:"is_asr",isNullable:!1},{type:"str",name:"data_json",isNullable:!1},{type:"arr_raw",name:"files",isNullable:!1}]},cmpl_res:{name:"cmpl_res",structName:"glue_msg_completion_res",className:"GlueMsgCompletionRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},embd_req:{name:"embd_req",structName:"glue_msg_embedding_req",className:"GlueMsgEmbeddingReq",fields:[{type:"str",name:"data_json",isNullable:!1},{type:"arr_raw",name:"files",isNullable:!1}]},embd_res:{name:"embd_res",structName:"glue_msg_embedding_res",className:"GlueMsgEmbeddingRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},rrnk_req:{name:"rrnk_req",structName:"glue_msg_rerank_req",className:"GlueMsgRerankReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},rrnk_res:{name:"rrnk_res",structName:"glue_msg_rerank_res",className:"GlueMsgRerankRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},sys1_req:{name:"sys1_req",structName:"glue_msg_systemone_req",className:"GlueMsgSystemoneReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},sys1_res:{name:"sys1_res",structName:"glue_msg_systemone_res",className:"GlueMsgSystemoneRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},tts__req:{name:"tts__req",structName:"glue_msg_tts_req",className:"GlueMsgTtsReq",fields:[{type:"str",name:"data_json",isNullable:!1},{type:"arr_raw",name:"files",isNullable:!1}]},tts__res:{name:"tts__res",structName:"glue_msg_tts_res",className:"GlueMsgTtsRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},rtst_req:{name:"rtst_req",structName:"glue_msg_realtime_start_req",className:"GlueMsgRealtimeStartReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},rtst_res:{name:"rtst_res",structName:"glue_msg_realtime_start_res",className:"GlueMsgRealtimeStartRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},rtsd_req:{name:"rtsd_req",structName:"glue_msg_realtime_send_req",className:"GlueMsgRealtimeSendReq",fields:[{type:"int",name:"req_id",isNullable:!1},{type:"str",name:"data_json",isNullable:!1}]},rtsd_res:{name:"rtsd_res",structName:"glue_msg_realtime_send_res",className:"GlueMsgRealtimeSendRes",fields:[{type:"bool",name:"success",isNullable:!1}]},gres_req:{name:"gres_req",structName:"glue_msg_get_result_req",className:"GlueMsgGetResultReq",fields:[{type:"int",name:"req_id",isNullable:!1}]},gres_res:{name:"gres_res",structName:"glue_msg_get_result_res",className:"GlueMsgGetResultRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"bool",name:"has_more",isNullable:!1},{type:"bool",name:"is_error",isNullable:!1},{type:"str",name:"data_json",isNullable:!1},{type:"raw",name:"data_raw",isNullable:!1}]},cncl_req:{name:"cncl_req",structName:"glue_msg_cancel_req",className:"GlueMsgCancelReq",fields:[{type:"int",name:"req_id",isNullable:!1}]},cncl_res:{name:"cncl_res",structName:"glue_msg_cancel_res",className:"GlueMsgCancelRes",fields:[{type:"bool",name:"success",isNullable:!1}]},slsv_req:{name:"slsv_req",structName:"glue_msg_slot_save_req",className:"GlueMsgSlotSaveReq",fields:[{type:"int",name:"id_slot",isNullable:!1}]},slsv_res:{name:"slsv_res",structName:"glue_msg_slot_save_res",className:"GlueMsgSlotSaveRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"n_tokens",isNullable:!1},{type:"raw",name:"data",isNullable:!1}]},slrs_req:{name:"slrs_req",structName:"glue_msg_slot_restore_req",className:"GlueMsgSlotRestoreReq",fields:[{type:"int",name:"id_slot",isNullable:!1},{type:"raw",name:"data",isNullable:!1}]},slrs_res:{name:"slrs_res",structName:"glue_msg_slot_restore_res",className:"GlueMsgSlotRestoreRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"n_tokens",isNullable:!1}]},tokn_req:{name:"tokn_req",structName:"glue_msg_tokenize_req",className:"GlueMsgTokenizeReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},tokn_res:{name:"tokn_res",structName:"glue_msg_tokenize_res",className:"GlueMsgTokenizeRes",fields:[{type:"str",name:"data_json",isNullable:!1}]},dtkn_req:{name:"dtkn_req",structName:"glue_msg_detokenize_req",className:"GlueMsgDetokenizeReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},dtkn_res:{name:"dtkn_res",structName:"glue_msg_detokenize_res",className:"GlueMsgDetokenizeRes",fields:[{type:"str",name:"data_json",isNullable:!1}]},tbop_req:{name:"tbop_req",structName:"glue_msg_test_backend_ops_req",className:"GlueMsgTestBackendOpsReq",fields:[{type:"arr_str",name:"args",isNullable:!1}]},tbop_res:{name:"tbop_res",structName:"glue_msg_test_backend_ops_res",className:"GlueMsgTestBackendOpsRes",fields:[{type:"int",name:"retcode",isNullable:!1},{type:"bool",name:"success",isNullable:!1}]}},se=new Uint8Array([71,76,85,69]),Fe=0,Zt=1,en=2,tn=3,nn=4,rn=5,sn=6,an=7,ln=8,on=9,cn=10,bt={str:nn,int:en,float:tn,bool:Zt,raw:rn,arr_str:on,arr_int:an,arr_float:ln,arr_bool:sn,arr_raw:cn,null:Fe};function un(t){let e=0,n=new DataView(t.buffer),r=()=>{let g=n.getUint32(e,!0);return e+=4,g},s=()=>{let g=n.getInt32(e,!0);return e+=4,g},a=()=>{let g=n.getFloat32(e,!0);return e+=4,g},i=()=>r()!==0,l=g=>{let w=g??r(),N=new TextDecoder().decode(t.slice(e,e+w));return e+=w,N},o=()=>{let g=r(),w=t.slice(e,e+g);return e+=g,w},u=g=>{let w=r(),N=new Array(w);for(let S=0;S<w;S++)N[S]=g();return N},c=()=>null,m=g=>{switch(g.type){case"str":return l();case"int":return s();case"float":return a();case"bool":return i();case"raw":return o();case"arr_str":return u(l);case"arr_int":return u(s);case"arr_float":return u(a);case"arr_bool":return u(i);case"arr_raw":return u(o);case"null":return c()}},b=t[0]===se[0]&&t[1]===se[1]&&t[2]===se[2]&&t[3]===se[3];if(e+=4,!b)throw new Error("Invalid magic number");if(r()!==_t)throw new Error("Invalid version number");let f=l(8),h=wt[f];if(!h)throw new Error(`Unknown message name: ${f}`);let y={_name:f};for(let g of h.fields){let w=r();if(w===Fe){if(!g.isNullable)throw new Error(`${f}: Expect field ${g.name} to be non-nullable`);y[g.name]=null;continue}if(w!==bt[g.type])throw new Error(`${f}: Expect field ${g.name} to have type ${g.type}`);y[g.name]=m(g)}return y}function dn(t){let e=wt[t._name];if(!e)throw new Error(`Unknown message name: ${t._name}`);let n=[],r=f=>{let h=new ArrayBuffer(4);new DataView(h).setUint32(0,f,!0),n.push(new Uint8Array(h))},s=f=>{let h=new ArrayBuffer(4);new DataView(h).setInt32(0,f,!0),n.push(new Uint8Array(h))},a=f=>{let h=new ArrayBuffer(4);new DataView(h).setFloat32(0,f,!0),n.push(new Uint8Array(h))},i=f=>{r(f?1:0)},l=f=>{let h=new TextEncoder().encode(f);r(h.byteLength),n.push(h)},o=f=>{r(f.byteLength),n.push(f)},u=(f,h)=>{r(f.length);for(let y of f)h(y)},c=()=>{};n.push(se),r(_t);{let f=new TextEncoder().encode(t._name);n.push(f)}for(let f of e.fields){let h=t[f.name];if(!f.isNullable&&h==null)throw new Error(`${t._name}: Expect field ${f.name} to be non-nullable`);if(h==null){r(Fe);continue}switch(r(bt[f.type]),f.type){case"str":l(h);break;case"int":s(h);break;case"float":a(h);break;case"bool":i(h);break;case"raw":o(h);break;case"arr_str":u(h,l);break;case"arr_int":u(h,s);break;case"arr_float":u(h,a);break;case"arr_bool":u(h,i);break;case"arr_raw":u(h,o);break;case"null":c();break}}let m=n.reduce((f,h)=>f+h.byteLength,0),b=new Uint8Array(m),p=0;for(let f of n)b.set(f,p),p+=f.byteLength;return b}var Xn=new TextDecoder,Ge=/-(\d{5})-of-(\d{5})\.gguf(?:\?.*)?$/,Be=t=>{let e=t.match(Ge);return e?{baseURL:t.replace(Ge,""),current:parseInt(e[1]),total:parseInt(e[2])}:{baseURL:t,current:1,total:1}},hn=t=>{t.every(n=>!!n.name)&&t.length>1&&t.sort((r,s)=>{let a=Be(r.name),i=Be(s.name);return a.current-i.current})},fn=t=>new Promise(e=>setTimeout(e,t)),He=t=>typeof document>"u"?new URL(t,self.location.href).href:new URL(t,globalThis.location.href).href,Je=(t,e)=>Array(Math.max(e-String(t).length+1,0)).join("0")+t,ye=t=>t.reduce((e,n)=>e+n,0),pe=t=>!!t?.startsWith,yt="mmproj.gguf",vt="draft.gguf",Qe=t=>d(void 0,null,function*(){let e;try{e=yield Kt(t)}catch{return{role:"model"}}if(e.arch==="clip")return{role:"mmproj"};if(e.type==="adapter")return{role:"lora"};if(e.arch==="dflash")return{role:"draft",spec_type:"draft-dflash"};if(e.arch==="eagle3")return{role:"draft",spec_type:"draft-eagle3"};if(e.splitCount<=1){let n=new Set,r=new Set;for(let s of e.tensorNames){let a=s.match(/^blk\.(\d+)\.(nextn\.)?/);a&&(n.add(a[1]),a[2]&&r.add(a[1]))}if(r.size>0&&[...n].every(s=>r.has(s)))return{role:"draft",spec_type:"draft-mtp"}}return{role:"model"}}),mn=(t,e,...n)=>d(void 0,[t,e,...n],function*(r,s,a=[]){let i=[],l=null,o=null,u=[...a],c=(y,g)=>{if(o)throw new Error("More than one speculative draft model is given");o={blob:y,spec_type:g}};if(s){let y=yield Qe(s);c(s,y.role==="draft"?y.spec_type:"draft-simple")}for(let y of r){let g=yield Qe(y);if(g.role==="mmproj"){if(l)throw new Error("More than one mmproj file is given");l=y}else g.role==="lora"?u.push(y):g.role==="draft"?c(y,g.spec_type):i.push(y)}if(i.length===0)throw new Error("No model file is given");i.length===1&&i.splice(0,1,...yield Xt(i[0])),hn(i);let m=i.map((y,g)=>({blob:y,name:`model-${Je(g+1,5)}-of-${Je(i.length,5)}.gguf`})),b=l?{blob:l,name:yt}:null,p=o,f=p?{blob:p.blob,name:vt,spec_type:p.spec_type}:null,h=u.map((y,g)=>({blob:y,name:`lora-${g+1}.gguf`}));return{llm:m,mmproj:b,draft:f,loras:h,all:[...m,...b?[b]:[],...f?[{blob:f.blob,name:f.name}]:[],...h]}}),Ye=()=>(t=>d(void 0,null,function*(){try{return typeof MessageChannel<"u"&&new MessageChannel().port1.postMessage(new SharedArrayBuffer(1)),WebAssembly.validate(t)}catch{return!1}}))(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,5,4,1,3,1,1,10,11,1,9,0,65,0,254,16,2,0,26,11])),pn=()=>d(void 0,null,function*(){return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,10,8,1,6,0,6,64,25,11,11]))}),gn=()=>d(void 0,null,function*(){return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]))}),me=()=>!!WebAssembly.Suspending,Ke=()=>!!navigator.gpu,kt=()=>WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,0,253,15,65,0,253,15,253,128,2,11])),_n=()=>d(void 0,null,function*(){if(!(yield pn()))throw new Error("WebAssembly runtime does not support exception handling");if(!(yield gn()))throw new Error("WebAssembly runtime does not support SIMD")}),ve=()=>!!navigator.userAgent.match(/Firefox\/([0-9\.]+)(?:\s|$)/),wn=/^.*\.gguf(?:\?.*)?$/,bn=t=>wn.test(t),Mt=()=>!!navigator.userAgent.match(/Version\/([0-9\._]+).*Mobile.*Safari.*/),Nt=t=>{let e=URL.createObjectURL(pe(t)?new Blob([t],{type:"text/javascript"}):t);return new Worker(e,{type:"module"})},yn=t=>(...e)=>{let n=[],r,s;return n.push(new Promise((a,i)=>{r=a,s=i})),t(...e,(a,i,l)=>{if(l){s(l);return}r([a,i]),n.push(new Promise((o,u)=>{r=o,s=u}))}),(function(){return Le(this,null,function*(){let a;for(let i=0,l=!1;!l;i++)[a,l]=yield new K(n[i]),delete n[i],a!==void 0&&(yield a)})})()},Ue=t=>me()||t,vn=()=>!me()||!kt(),Ve=16,ke={autoMinSize:2.5*1024*1024*1024,mainMemMax:3584,singleThreadMemMax:4096},Me="b13358-08c00f2",kn=`// Start the main llama.cpp
let wllamaMalloc;
let wllamaStart;
let wllamaAction;
let wllamaExit;
let wllamaDebug;
let wllamaRpcServe;

let Module = null;
let lastStack = '';
let isAborted = false;
let hasMultithread = false;

//////////////////////////////////////////////////////////////
// UTILS
//////////////////////////////////////////////////////////////

// send message back to main thread
const msg = (data, transfer) => postMessage(data, transfer);

// Convert CPP log into JS log
const cppLogToJSLog = (line) => {
  const matched = line.match(/@@(DEBUG|INFO|WARN|ERROR)@@(.*)/);
  return !!matched
    ? {
        level: (matched[1] === 'INFO' ? 'debug' : matched[1]).toLowerCase(),
        text: matched[2],
      }
    : { level: 'log', text: line };
};

const getHeapU8 = () => {
  const buffer = Module.wasmMemory.buffer;
  return new Uint8Array(buffer);
};

// Get module config that forwards stdout/err to main thread
const getWModuleConfig = (_argMainScriptBlob, wasmModule) => {
  var pathConfig = RUN_OPTIONS.pathConfig;
  var pthreadPoolSize = RUN_OPTIONS.nbThread;
  var argMainScriptBlob = _argMainScriptBlob;

  hasMultithread = pthreadPoolSize > 1;

  msg({
    verb: 'console.debug',
    args: [
      \`Multithread enabled: \${hasMultithread}, pthreadPoolSize: \${pthreadPoolSize}\`,
    ],
  });

  if (!pathConfig['wllama.wasm']) {
    throw new Error('"wllama.wasm" is missing in pathConfig');
  }
  return {
    noInitialRun: true,
    // wasm is compiled by main thread; onSuccess needs the module to share it with pthreads
    instantiateWasm: function (imports, onSuccess) {
      WebAssembly.instantiate(wasmModule, imports)
        .then((instance) => onSuccess(instance, wasmModule))
        .catch(handleError);
      return {};
    },
    print: function (text) {
      if (arguments.length > 1)
        text = Array.prototype.slice.call(arguments).join(' ');
      msg({ verb: 'console.log', args: [text] });
    },
    printErr: function (text) {
      if (arguments.length > 1)
        text = Array.prototype.slice.call(arguments).join(' ');
      if (text.startsWith('@@STACK@@')) {
        lastStack = text.slice('@@STACK@@'.length);
        return;
      }
      const logLine = cppLogToJSLog(text);
      msg({ verb: 'console.' + logLine.level, args: [logLine.text] });
    },
    locateFile: function (filename, basePath) {
      const p = pathConfig[filename];
      const truncate = (str) =>
        str.length > 128 ? \`\${str.substr(0, 128)}...\` : str;
      if (filename.match(/wllama\\.worker\\.js/)) {
        msg({
          verb: 'console.error',
          args: [
            '"wllama.worker.js" is removed from v2.2.1. Hint: make sure to clear browser\\'s cache.',
          ],
        });
      } else {
        msg({
          verb: 'console.debug',
          args: [\`Loading "\${filename}" from "\${truncate(p)}"\`],
        });
        return p;
      }
    },
    mainScriptUrlOrBlob: hasMultithread
      ? argMainScriptBlob
      : 'throw new Error("Multithreading is not enabled")',
    pthreadPoolSize: hasMultithread ? pthreadPoolSize : 0,
    wasmMemory: hasMultithread ? getWasmMemory() : null,
    onAbort: function (reason) {
      isAborted = true;
      rpcFailAll();
      // the reason can be an Error (for example a failed wasm instantiate)
      const message = reason?.message ?? String(reason);
      msg({ verb: 'signal.abort', args: ['abort', message, lastStack, null] });
    },
    onExit: function (code) {
      isAborted = true;
      const callstack = new Error().stack.toString();
      msg({
        verb: 'signal.abort',
        args: ['abort', 'exit(' + code + ')', callstack, null],
      });
    },
  };
};

// Get the memory to be used by wasm. (Only used in multi-thread mode)
// Because we have a weird OOM issue on iOS, we need to try some values
// See: https://github.com/emscripten-core/emscripten/issues/19144
//      https://github.com/godotengine/godot/issues/70621
const getWasmMemory = () => {
  let minBytes = 128 * 1024 * 1024;
  let maxBytes = 4096 * 1024 * 1024;
  let stepBytes = 128 * 1024 * 1024;
  while (maxBytes > minBytes) {
    try {
      const wasmMemory = new WebAssembly.Memory({
        initial: minBytes / 65536,
        maximum: maxBytes / 65536,
        shared: true,
      });
      return wasmMemory;
    } catch (e) {
      maxBytes -= stepBytes;
      continue; // retry
    }
  }
  throw new Error('Cannot allocate WebAssembly.Memory');
};

//////////////////////////////////////////////////////////////
// MODEL FILES
//////////////////////////////////////////////////////////////

// name -> { size, blob }. The worker has the blob only without async read, see _wllama_js_file_read_sync
const fsFiles = {};

// Called from EM_JS stub in cpp/wllama-patch.cpp, returns -1 if there is no such file
const _wllama_js_file_size = (path) =>
  fsFiles[_stripModelsPrefix(path)]?.size ?? -1;

//////////////////////////////////////////////////////////////
// ASYNC FILE READ
//////////////////////////////////////////////////////////////

let isAwaitReading = false;
let pendingReadPromise = null;
let pendingReadResolve = null;
let pendingReadReject = null;

const _stripModelsPrefix = (path) => path.replace(/^\\/?models\\//, '');

// reads are split in chunks of READ_CHUNK at most (postMessage cannot send an ArrayBuffer bigger than 2GB).
// Each chunk is a new ArrayBuffer, garbage once copied to the heap: small chunks keep that garbage small while loading.
// llama.cpp uploads the weights to the GPU and to rpc workers in reads of 1MB, one round trip to the main thread each,
// so sequential reads get a read-ahead that grows (8 times the read, then 4 times more each time) up to READ_CHUNK; other reads (small tensors, the loader jumps between them) get only what they ask for
const READ_CHUNK = 32 * 1024 * 1024;
let readAhead = null; // { name, offset, bytes }: the rest of the last chunk
let seqName = null; // the next sequential read is name at seqNext
let seqNext = -1;
let seqWindow = 0;

// Files of the OPFS cache are read with a sync access handle, straight into the heap: no Blob, no round trip to the main thread
// (12-25x faster on Android). It is opened when needed and closed after each wasm call, so the cache can change the file in between
const opfsFiles = {}; // name -> { path (in OPFS), size, access, failed }

// returns the number of bytes read, or -1 to read the Blob instead
const opfsRead = async (name, offset, req_size, out_ptr) => {
  const f = opfsFiles[name];
  if (!f || f.failed) return -1;
  try {
    if (!f.access) {
      let dir = await navigator.storage.getDirectory();
      for (const d of f.path.slice(0, -1))
        dir = await dir.getDirectoryHandle(d);
      const handle = await dir.getFileHandle(f.path[f.path.length - 1]);
      f.access = await handle.createSyncAccessHandle({ mode: 'read-only' });
      if (f.access.getSize() !== f.size) {
        throw new Error('the file in the cache changed');
      }
      if (!f.used) {
        f.used = true;
        msg({
          verb: 'console.debug',
          args: [\`Reading \${name} with an OPFS sync access handle\`],
        });
      }
    }
    return f.access.read(getHeapU8().subarray(out_ptr, out_ptr + req_size), {
      at: offset,
    });
  } catch (err) {
    // for example: another tab has the file open, or the browser does not have sync access handles
    f.failed = true;
    msg({
      verb: 'console.warn',
      args: [
        \`Cannot read \${name} with an OPFS sync access handle, reading the Blob instead: \${err}\`,
      ],
    });
    return -1;
  }
};

const opfsCloseAll = () => {
  for (const f of Object.values(opfsFiles)) {
    if (f.access) {
      try {
        f.access.close();
      } catch {}
      f.access = null;
    }
  }
};

// Called from EM_ASYNC_JS stub in cpp/wllama-patch.cpp (path is already a JS string)
const _wllama_js_file_read = async (path, offset, req_size, out_ptr) => {
  const name = _stripModelsPrefix(path);
  const n = await opfsRead(name, offset, req_size, out_ptr);
  if (n >= 0) return n;
  let total = 0;
  while (total < req_size) {
    const pos = offset + total;
    const left = req_size - total;
    const ra = readAhead;
    if (
      ra &&
      ra.name === name &&
      pos >= ra.offset &&
      pos < ra.offset + ra.bytes.length
    ) {
      const start = pos - ra.offset;
      const n = Math.min(left, ra.bytes.length - start);
      getHeapU8().set(ra.bytes.subarray(start, start + n), out_ptr + total);
      total += n;
      seqName = name;
      seqNext = pos + n;
      continue;
    }
    const sequential = name === seqName && pos === seqNext;
    seqWindow = sequential ? Math.max(seqWindow * 4, left * 8) : 0;
    const size = Math.min(READ_CHUNK, Math.max(left, seqWindow));
    const bytes = await readFileBytes(name, pos, size);
    const n = Math.min(left, bytes.length);
    getHeapU8().set(bytes.subarray(0, n), out_ptr + total);
    total += n;
    readAhead = bytes.length > n ? { name, offset: pos, bytes } : null;
    seqName = name;
    seqNext = pos + n;
    if (n < left && bytes.length < size) break; // end of file
  }
  return total;
};

const readFileBytes = async (name, offset, req_size) => {
  pendingReadPromise = new Promise((res, rej) => {
    pendingReadResolve = res;
    pendingReadReject = rej;
  });
  isAwaitReading = true;

  postMessage({ verb: 'fs.read_req', args: [name, offset, req_size] });

  let data;
  try {
    data = await pendingReadPromise;
  } finally {
    isAwaitReading = false;
    pendingReadPromise = null; // do not keep the read buffer alive
    pendingReadResolve = null;
    pendingReadReject = null;
  }
  return new Uint8Array(data);
};

// Called from EM_JS stub in cpp/wllama-patch.cpp. Without async read (no JSPI, not compat), the wasm cannot wait for the main thread,
// so the worker reads the Blob itself. Returns the number of bytes read, or -1 on error
const _wllama_js_file_read_sync = (path, offset, req_size, out_ptr) => {
  const name = _stripModelsPrefix(path);
  try {
    const reader = new FileReaderSync();
    const blob = fsFiles[name].blob;
    let total = 0;
    while (total < req_size) {
      const pos = offset + total;
      const size = Math.min(READ_CHUNK, req_size - total);
      const bytes = new Uint8Array(
        reader.readAsArrayBuffer(blob.slice(pos, pos + size))
      );
      getHeapU8().set(bytes, out_ptr + total);
      total += bytes.length;
      if (bytes.length < size) break; // end of file
    }
    return total;
  } catch (err) {
    msg({ verb: 'console.error', args: [\`Cannot read \${name}: \${err}\`] });
    return -1;
  }
};

//////////////////////////////////////////////////////////////
// MAIN CODE
//////////////////////////////////////////////////////////////

const callWrapper = (name, ret, args, isAsync) => {
  const fn = Module.cwrap(
    name,
    ret,
    args,
    isAsync ? { async: true } : undefined
  );
  return async (action, req) => {
    // console.log(\`Calling \${name} with action:\`, action, 'and req:', req);
    let result;
    try {
      if (args.length === 2) {
        result = isAsync ? await fn(action, req) : fn(action, req);
      } else {
        result = fn();
      }
    } catch (ex) {
      console.error(ex);
      throw ex;
    }
    return result;
  };
};

// re-entering the wasm while a call is suspended (JSPI / asyncify) corrupts its state, so only one call runs at a time and the rest wait in the queue
let wasmCallBusy = false;
const wasmCallQueue = [];

const runWasmCall = async (callbackId, fn) => {
  if (isAborted) {
    // the wasm is dead, fail fast instead of calling into it
    msg({ callbackId, err: 'wllama has crashed, please reload the module' });
    return;
  }
  if (wasmCallBusy) {
    wasmCallQueue.push({ callbackId, fn });
    return;
  }
  wasmCallBusy = true;
  try {
    await fn();
  } finally {
    opfsCloseAll();
    wasmCallBusy = false;
    if (isAborted) {
      // do not touch the wasm again after it aborted; the main thread already rejected the queued tasks
      wasmCallQueue.length = 0;
    } else {
      const next = wasmCallQueue.shift();
      if (next) runWasmCall(next.callbackId, next.fn);
    }
  }
};

const runAction = async (data) => {
  const { args, callbackId } = data;
  const argAction = args[0];
  const argEncodedMsg = args[1];
  try {
    // >>> 0: a wasm32 pointer above 2GB arrives as a negative number
    const inputPtr = (await wllamaMalloc(argEncodedMsg.byteLength, 0)) >>> 0;
    // copy data to wasm heap
    const inputBuffer = new Uint8Array(
      getHeapU8().buffer,
      Number(inputPtr),
      argEncodedMsg.byteLength
    );
    inputBuffer.set(argEncodedMsg, 0);
    const outputPtr = (await wllamaAction(argAction, inputPtr)) >>> 0;
    if (!Number(outputPtr)) {
      msg({
        callbackId,
        err: \`Action "\${argAction}" failed, see the native log\`,
      });
      return;
    }
    // length of output buffer is written at the first 4 bytes of input buffer
    const outputLen = new Uint32Array(
      getHeapU8().buffer,
      Number(inputPtr),
      1
    )[0];
    // copy the output buffer to JS heap
    const outputBuffer = new Uint8Array(outputLen);
    const outputSrcView = new Uint8Array(
      getHeapU8().buffer,
      Number(outputPtr),
      outputLen
    );
    outputBuffer.set(outputSrcView, 0); // copy it
    msg({ callbackId, result: outputBuffer }, [outputBuffer.buffer]);
  } catch (err) {
    handleError(err);
  }
};

function handleError(err) {
  // If WASM already aborted, onAbort already sent signal.abort; skip to avoid
  // re-reporting the resulting WebAssembly.RuntimeError as a JS exception.
  if (isAborted) return;

  const message = err ? err.message || String(err) : 'Unknown error';
  const stack = err ? err.stack || String(err) : '';
  msg({
    verb: 'signal.abort',
    args: ['exception', message, stack, err],
  });
}

onmessage = async (e) => {
  if (!e.data) return;
  const { verb, args, callbackId } = e.data;

  // fs.read_res arrives while wasm is JSPI-suspended; resolve the pending promise.
  if (verb === 'fs.read_res') {
    if (pendingReadResolve) {
      pendingReadResolve(args[0]);
    }
    return;
  }

  // Guard: while awaiting a file read, reject any other incoming task.
  if (isAwaitReading) {
    if (callbackId) {
      msg({
        callbackId,
        err: 'Worker is suspended waiting for file data (JSPI)',
      });
    }
    return;
  }

  if (!callbackId) {
    msg({ verb: 'console.error', args: ['callbackId is required', e.data] });
    return;
  }

  if (verb === 'module.init') {
    const argMainScriptBlob = args[0];
    const argUseAsyncFile = args[1];
    const argWasmModule = args[2];
    const argRpc = args[3]; // { env, channels } of the rpc workers
    try {
      Module = getWModuleConfig(argMainScriptBlob, argWasmModule);
      if (argRpc) {
        rpcSetChannels(argRpc.channels);
        // ggml-rpc does its I/O in a thread per server: send the channels to the pthread workers, and add one thread per server (the exception to the pool size rule, see README-dev.md)
        const BaseWorker = self.Worker;
        self.Worker = class extends BaseWorker {
          constructor(...a) {
            super(...a);
            this.postMessage({ cmd: 'wllamaRpc', channels: argRpc.channels });
          }
        };
        if (Module.pthreadPoolSize) {
          Module.pthreadPoolSize += argRpc.channels.length;
        }
      }
      Module.preRun = () => {
        if (argUseAsyncFile) {
          Module.ENV['USE_ASYNC_FILE'] = '1';
        }
        Object.assign(Module.ENV, argRpc?.env ?? {});
      };
      Module.onRuntimeInitialized = () => {
        // async call once module is ready
        // init cwrap
        const pointer = 'number';
        // TODO: note sure why emscripten cannot bind if there is only 1 argument
        wllamaMalloc = callWrapper('wllama_malloc', pointer, [
          'number',
          pointer,
        ]);
        wllamaStart = callWrapper('wllama_start', 'string', [], true);
        wllamaAction = callWrapper(
          'wllama_action',
          pointer,
          ['string', pointer],
          true
        );
        wllamaExit = callWrapper('wllama_exit', 'string', []);
        wllamaDebug = callWrapper('wllama_debug', 'string', []);
        wllamaRpcServe = Module.cwrap(
          'wllama_rpc_serve',
          null,
          ['number', 'number'],
          { async: true }
        );
        msg({ callbackId, result: null });
      };
      wModuleInit();
    } catch (err) {
      handleError(err);
    }
    return;
  }

  if (verb === 'fs.add') {
    const [argFilename, argSize, argBlob, argOpfsPath] = args;
    fsFiles[argFilename] = { size: argSize, blob: argBlob };
    if (argOpfsPath) {
      opfsFiles[argFilename] = {
        path: argOpfsPath,
        size: argSize,
        access: null,
        failed: false,
      };
    }
    msg({ callbackId, result: null });
    return;
  }

  // rpc worker: serve the CPU backend to the main wasm, this call never returns
  if (verb === 'rpc.serve') {
    const [port, nThreads] = args;
    msg({ callbackId, result: null });
    wllamaRpcServe(port, nThreads).catch((err) => {
      rpcFailAll();
      handleError(err);
    });
    return;
  }

  if (verb === 'wllama.start') {
    await runWasmCall(callbackId, async () => {
      try {
        const result = await wllamaStart();
        msg({ callbackId, result });
      } catch (err) {
        handleError(err);
      }
    });
    return;
  }

  if (verb === 'wllama.action') {
    await runWasmCall(callbackId, () => runAction(e.data));
    return;
  }

  if (verb === 'wllama.exit') {
    await runWasmCall(callbackId, async () => {
      try {
        const result = await wllamaExit();
        msg({ callbackId, result });
      } catch (err) {
        handleError(err);
      }
    });
    return;
  }

  if (verb === 'wllama.debug') {
    await runWasmCall(callbackId, async () => {
      try {
        const result = await wllamaDebug();
        msg({ callbackId, result });
      } catch (err) {
        handleError(err);
      }
    });
    return;
  }
};
`,Mn=`let accessHandle;
let fileHandler;
let writePos = 0;
let abortController = new AbortController();

// keep the first \`offset\` bytes, the next writes go after them
async function openFile(filename, offset = 0) {
  const opfsRoot = await navigator.storage.getDirectory();
  const cacheDir = await opfsRoot.getDirectoryHandle('cache', { create: true });
  fileHandler = await cacheDir.getFileHandle(filename, { create: true });
  accessHandle = await fileHandler.createSyncAccessHandle();
  accessHandle.truncate(offset);
  writePos = offset;
}

async function writeFile(buf) {
  await writeFileAt(buf, writePos);
  writePos += buf.byteLength;
}

async function writeFileAt(buf, pos) {
  let n;
  try {
    n = accessHandle.write(buf, { at: pos });
  } catch (e) {
    // iOS Safari can close the handle in the middle of a download, open a new one and try once more
    if (e?.name !== 'InvalidStateError') throw e;
    accessHandle = await fileHandler.createSyncAccessHandle();
    n = accessHandle.write(buf, { at: pos });
  }
  // Chrome stops a file at 2000MB in an incognito window, the write returns a wrong count instead of throwing
  if (n !== buf.byteLength) {
    throw new DOMException(
      \`Cannot write past \${pos} bytes, the storage is full\`,
      'QuotaExceededError'
    );
  }
}

async function closeFile() {
  accessHandle.flush();
  accessHandle.close();
}

async function writeTextFile(filename, str) {
  await openFile(filename);
  await writeFile(new TextEncoder().encode(str));
  await closeFile();
}

const throttled = (func, delay) => {
  let lastRun = 0;
  return (...args) => {
    const now = Date.now();
    if (now - lastRun > delay) {
      lastRun = now;
      func.apply(null, args);
    }
  };
};

const assertNonNull = (val) => {
  if (val === null || val === undefined) {
    throw new Error('OPFS Worker: Assertion failed');
  }
};

// respond to main thread
const resOK = () => postMessage({ ok: true });
const resProgress = (loaded, total) =>
  postMessage({ progress: { loaded, total } });
const resErr = (err) => postMessage({ err });

onmessage = async (e) => {
  try {
    if (!e.data) return;

    /**
     * @param {Object} e.data
     *
     * Fine-control FS actions:
     * - { action: 'open', filename: 'string', offset: number }
     * - { action: 'write', buf: ArrayBuffer }
     * - { action: 'close' }
     *
     * Simple write API:
     * - { action: 'write-simple', filename: 'string', buf: ArrayBuffer }
     *
     * Download API:
     * - { action: 'download', url: 'string', filename: 'string', options: Object, metadataFileName: 'string' }
     * - { action: 'download-abort' }
     */
    const {
      action,
      filename,
      buf,
      url,
      options,
      metadataFileName,
      metadataAdditional,
    } = e.data;

    if (action === 'open') {
      assertNonNull(filename);
      await openFile(filename, e.data.offset ?? 0);
      return resOK();
    } else if (action === 'write') {
      assertNonNull(buf);
      await writeFile(buf);
      return resOK();
    } else if (action === 'write-at') {
      assertNonNull(buf);
      await writeFileAt(buf, e.data.pos);
      return resOK();
    } else if (action === 'close') {
      await closeFile();
      return resOK();
    } else if (action === 'write-simple') {
      assertNonNull(filename);
      assertNonNull(buf);
      await openFile(filename);
      await writeFile(buf);
      await closeFile();
      return resOK();
    } else if (action === 'download') {
      assertNonNull(url);
      assertNonNull(filename);
      assertNonNull(metadataFileName);
      assertNonNull(options);
      assertNonNull(options.aborted);
      abortController = new AbortController();
      if (options.aborted) abortController.abort();
      const response = await fetch(url, {
        ...options,
        signal: abortController.signal,
      });
      const contentLength = response.headers.get('content-length');
      const etag = (response.headers.get('etag') || '').replace(
        /[^A-Za-z0-9]/g,
        ''
      );
      const total = parseInt(contentLength, 10);
      const reader = response.body.getReader();
      await openFile(filename);
      let loaded = 0;
      const throttledProgress = throttled(resProgress, 100);
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        loaded += value.byteLength;
        await writeFile(value);
        throttledProgress(loaded, total);
      }
      resProgress(total, total); // 100% done
      await closeFile();
      // make sure this is in-sync with CacheEntryMetadata
      await writeTextFile(
        metadataFileName,
        JSON.stringify({
          originalURL: url,
          originalSize: total,
          etag,
          ...metadataAdditional,
        })
      );
      return resOK();
    } else if (action === 'download-abort') {
      if (abortController) {
        abortController.abort();
      }
      return;
    }

    throw new Error('OPFS Worker: Invalid action', e.data);
  } catch (err) {
    return resErr(err);
  }
};
`,Nn=`// Firefox resolves WebGPU promises (onSubmittedWorkDone, mapAsync) only on a 100 ms timer: https://bugzilla.mozilla.org/show_bug.cgi?id=1870699
// A read back of a WebGPU canvas makes Firefox poll the device at once, and the poll also resolves our pending promises.
// So after each wait starts, we draw a 1x1 WebGPU canvas into a 2D canvas. See "Patches" in README-dev.md
(() => {
  if (
    typeof GPUAdapter === 'undefined' ||
    !/Firefox\\//.test(navigator.userAgent)
  ) {
    return;
  }

  let device = null;
  let gpuCanvas = null;
  let gpuCtx = null;
  let ctx2d = null;

  const requestDevice = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (...args) {
    device = await requestDevice.apply(this, args);
    return device;
  };

  const poll = () => {
    if (!device) {
      return;
    }
    try {
      if (!gpuCanvas) {
        gpuCanvas = new OffscreenCanvas(1, 1);
        gpuCtx = gpuCanvas.getContext('webgpu');
        gpuCtx.configure({
          device,
          format: navigator.gpu.getPreferredCanvasFormat(),
          alphaMode: 'opaque',
        });
        ctx2d = new OffscreenCanvas(1, 1).getContext('2d');
      }
      // without new work on the canvas, Firefox gives the last frame and does not poll
      const encoder = device.createCommandEncoder();
      encoder
        .beginRenderPass({
          colorAttachments: [
            {
              view: gpuCtx.getCurrentTexture().createView(),
              loadOp: 'clear',
              storeOp: 'store',
            },
          ],
        })
        .end();
      device.queue.submit([encoder.finish()]);
      ctx2d.drawImage(gpuCanvas, 0, 0);
    } catch (e) {
      // stop polling, the waits use the 100 ms timer again
      console.warn('wllama: WebGPU poll patch disabled:', e);
      device = null;
    }
  };

  const onSubmittedWorkDone = GPUQueue.prototype.onSubmittedWorkDone;
  GPUQueue.prototype.onSubmittedWorkDone = function (...args) {
    const promise = onSubmittedWorkDone.apply(this, args);
    poll();
    return promise;
  };

  const mapAsync = GPUBuffer.prototype.mapAsync;
  GPUBuffer.prototype.mapAsync = function (...args) {
    const promise = mapAsync.apply(this, args);
    poll();
    return promise;
  };
})();
`,Xe=`// transport for ggml-rpc between wasm instances, see cpp/wllama-rpc-transport.cpp
// this code runs in the main worker and in the pthread workers: on the client, ggml-rpc does its I/O in its own thread

// a channel links the client wasm to one server wasm, see cpp/wllama-rpc-transport.cpp
// int32 header: connection id, closed connection id, head and tail of the client->server and server->client rings,
// accepted connection id, and a flag set when the server is gone
const RPC_CONN = 0;
const RPC_CLOSED = 1;
const RPC_RING_IDX = [2, 3, 4, 5];
const RPC_ACCEPTED = 6;
const RPC_FAILED = 7;
const RPC_HEADER_BYTES = 64;
const RPC_WAIT_MS = 100;
const rpcChannels = {}; // port -> channel

// main worker: Module.wasmMemory; pthread worker: the emscripten global wasmMemory
const rpcHeapU8 = () =>
  new Uint8Array(
    (typeof wasmMemory !== 'undefined' ? wasmMemory : Module.wasmMemory).buffer
  );

const rpcSetChannels = (channels) => {
  for (const { port, sab, role } of channels) {
    const cap = (sab.byteLength - RPC_HEADER_BYTES) / 2; // power of 2
    const c2s = {
      head: 2,
      tail: 3,
      data: new Uint8Array(sab, RPC_HEADER_BYTES, cap),
    };
    const s2c = {
      head: 4,
      tail: 5,
      data: new Uint8Array(sab, RPC_HEADER_BYTES + cap, cap),
    };
    rpcChannels[port] = {
      hdr: new Int32Array(sab, 0, RPC_HEADER_BYTES / 4),
      cap,
      tx: role === 'client' ? c2s : s2c,
      rx: role === 'client' ? s2c : c2s,
      served: 0,
    };
  }
};

const rpcIsOpen = (ch, conn) =>
  Atomics.load(ch.hdr, RPC_CONN) === conn &&
  Atomics.load(ch.hdr, RPC_CLOSED) !== conn &&
  Atomics.load(ch.hdr, RPC_FAILED) === 0;

const rpcWakeAll = (hdr) => {
  for (const i of [RPC_CONN, ...RPC_RING_IDX, RPC_ACCEPTED]) {
    Atomics.notify(hdr, i);
  }
};

const _wllama_rpc_has = (port) => (rpcChannels[port] ? 1 : 0);

// server: wait for the next connection from the client
// the previous connection is done here, so the rings are reset here and not by the client:
// otherwise the server could still read the new connection's data for the previous one
const _wllama_rpc_accept = (port) => {
  const ch = rpcChannels[port];
  if (!ch) return 0;
  while (true) {
    const conn = Atomics.load(ch.hdr, RPC_CONN);
    if (conn > ch.served) {
      ch.served = conn;
      for (const i of RPC_RING_IDX) Atomics.store(ch.hdr, i, 0);
      Atomics.store(ch.hdr, RPC_ACCEPTED, conn);
      Atomics.notify(ch.hdr, RPC_ACCEPTED);
      return conn;
    }
    Atomics.wait(ch.hdr, RPC_CONN, conn, RPC_WAIT_MS);
  }
};

// client: start a new connection, and wait for the server to accept it (it resets the rings)
const _wllama_rpc_connect = (port) => {
  const ch = rpcChannels[port];
  if (!ch) return 0;
  const conn = Atomics.add(ch.hdr, RPC_CONN, 1) + 1;
  // the server can be waiting for data of the previous connection
  rpcWakeAll(ch.hdr);
  while (true) {
    if (Atomics.load(ch.hdr, RPC_FAILED) !== 0) return 0;
    const accepted = Atomics.load(ch.hdr, RPC_ACCEPTED);
    // a newer connection was accepted: this one is already closed
    if (accepted >= conn) return accepted === conn ? conn : 0;
    Atomics.wait(ch.hdr, RPC_ACCEPTED, accepted, RPC_WAIT_MS);
  }
};

// head and tail count bytes and wrap at 2^31, (head - tail) | 0 is still the used size
const _wllama_rpc_send = (port, conn, ptr, size) => {
  const ch = rpcChannels[port];
  const { hdr, cap, tx } = ch;
  let done = 0;
  while (done < size) {
    if (!rpcIsOpen(ch, conn)) return 0;
    const head = Atomics.load(hdr, tx.head);
    const tail = Atomics.load(hdr, tx.tail);
    const free = cap - ((head - tail) | 0);
    if (free === 0) {
      Atomics.wait(hdr, tx.tail, tail, RPC_WAIT_MS);
      continue;
    }
    const pos = head & (cap - 1);
    const n = Math.min(free, size - done, cap - pos);
    tx.data.set(rpcHeapU8().subarray(ptr + done, ptr + done + n), pos);
    Atomics.store(hdr, tx.head, (head + n) | 0);
    Atomics.notify(hdr, tx.head);
    done += n;
  }
  return 1;
};

const _wllama_rpc_recv = (port, conn, ptr, size) => {
  const ch = rpcChannels[port];
  const { hdr, cap, rx } = ch;
  let done = 0;
  while (done < size) {
    const head = Atomics.load(hdr, rx.head);
    const tail = Atomics.load(hdr, rx.tail);
    const used = (head - tail) | 0;
    if (used === 0) {
      if (!rpcIsOpen(ch, conn)) return 0;
      Atomics.wait(hdr, rx.head, head, RPC_WAIT_MS);
      continue;
    }
    const pos = tail & (cap - 1);
    const n = Math.min(used, size - done, cap - pos);
    rpcHeapU8().set(rx.data.subarray(pos, pos + n), ptr + done);
    Atomics.store(hdr, rx.tail, (tail + n) | 0);
    Atomics.notify(hdr, rx.tail);
    done += n;
  }
  return 1;
};

const _wllama_rpc_close = (port, conn) => {
  const ch = rpcChannels[port];
  if (!ch) return;
  Atomics.store(ch.hdr, RPC_CLOSED, conn);
  rpcWakeAll(ch.hdr);
};

// server: the wasm failed, so the client fails its pending and next calls instead of waiting forever
const rpcFailAll = () => {
  for (const ch of Object.values(rpcChannels)) {
    Atomics.store(ch.hdr, RPC_FAILED, 1);
    rpcWakeAll(ch.hdr);
  }
};

// pthread workers get the channels as their first message, see the Worker wrapper in llama-cpp.js
self.addEventListener('message', (e) => {
  if (e.data?.cmd === 'wllamaRpc') {
    rpcSetChannels(e.data.channels);
    e.stopImmediatePropagation();
  }
});
`,At=new WeakMap,An=t=>At.get(t),En=class{isSupported(){var t;return typeof navigator<"u"&&"storage"in navigator&&!!((t=navigator.storage)!=null&&t.getDirectory)}read(t){return d(this,null,function*(){try{let r=yield(yield(yield ce()).getFileHandle(t)).getFile();return At.set(r,[Et,t]),r}catch{return null}})}write(t,e,n,r=0){return d(this,null,function*(){let s=yield Ze(t,r),a=e.getReader();try{for(;;){let{done:i,value:l}=yield a.read();if(i)break;yield s.write(l)}}finally{yield s.close()}})}canWriteAt(){return!0}openWriter(t,e){return d(this,null,function*(){let n=yield Ze(t,e),r=Promise.resolve(),s=a=>r=r.then(a,a);return{write:(a,i)=>s(()=>n.writeAt(a,i)),close:()=>s(()=>n.close())}})}getSize(t){return d(this,null,function*(){try{return(yield(yield(yield ce()).getFileHandle(t)).getFile()).size}catch{return-1}})}list(){return d(this,null,function*(){let t=yield ce(),e=[];try{for(var n=ut(t.entries()),r,s,a;r=!(s=yield n.next()).done;r=!1){let[i,l]=s.value;if(l.kind==="file"){let o=yield l.getFile();e.push({key:i,size:o.size})}}}catch(i){a=[i]}finally{try{r&&(s=n.return)&&(yield s.call(n))}finally{if(a)throw a[0]}}return e})}delete(t){return d(this,null,function*(){try{yield(yield ce()).removeEntry(t)}catch(e){if(e?.name!=="NotFoundError")throw e}})}},Et="cache";function ce(){return d(this,null,function*(){return(yield navigator.storage.getDirectory()).getDirectoryHandle(Et,{create:!0})})}function Ze(t,e){return d(this,null,function*(){let n=Nt(Mn),r,s;n.onmessage=i=>{i.data.ok?r(null):i.data.err&&s(i.data.err)},n.onerror=i=>{var l;return s?.((l=i.message)!=null?l:i)};let a=i=>new Promise((l,o)=>{r=l,s=o,n.postMessage(i,Mt()?void 0:{transfer:"buf"in i&&i.buf?[i.buf.buffer]:[]})});return yield a({action:"open",filename:t,offset:e}),{write:i=>a({action:"write",buf:i}),writeAt:(i,l)=>a({action:"write-at",buf:l,pos:i}),close:()=>d(this,null,function*(){yield a({action:"close"}),n.terminate()})}})}var Sn="fs.read_req",et="wllama_js",Rn=`
if (!WebAssembly.Suspending) {
  // JSPI not available - stubs that keep the import/export tables valid.
  // Suspending wraps imports: identity is fine since async imports won't be called.
  WebAssembly.Suspending = function (fn) {
    // console.log(fn.toString());
    return fn;
  };
  // promising wraps exports: must return a Promise so ccall's ret.then() works.
  WebAssembly.promising = function (fn) {
    return function (...args) {
      try {
        return Promise.resolve(fn(...args));
      } catch (e) {
        return Promise.reject(e);
      }
    };
  };
}
`,Ne=class{constructor(t,e,n,r){_(this,"resources"),_(this,"logger"),_(this,"suppressNativeLog"),_(this,"taskQueue",[]),_(this,"taskId",1),_(this,"resultQueue",[]),_(this,"busy",!1),_(this,"exited",!1),_(this,"failure"),_(this,"exitCtrl",new AbortController),_(this,"worker"),_(this,"multiThread"),_(this,"nbThread"),_(this,"useAsyncFile"),_(this,"fileBlobs",new Map),this.resources=t,this.nbThread=e,this.multiThread=e>0,this.logger=r,this.suppressNativeLog=n,this.useAsyncFile=Ue(t.compat)}compileWasm(){return d(this,null,function*(){let t=this.resources.wasmPath,e=()=>fetch(t,{credentials:"same-origin",signal:this.exitCtrl.signal});if(typeof WebAssembly.compileStreaming=="function")try{return yield WebAssembly.compileStreaming(e())}catch(r){this.throwIfExited(),this.logger.warn(`wasm streaming compile failed: ${r}; falling back to ArrayBuffer instantiation`)}let n=yield e();if(!n.ok)throw new Error(`Failed to fetch wasm from ${t}`);return yield WebAssembly.compile(yield n.arrayBuffer())})}getModuleCode(t){return d(this,null,function*(){let e;if(this.resources.jsPath)if(this.resources.jsPath.code)e=this.resources.jsPath.code;else if(pe(this.resources.jsPath)){let n=yield fetch(this.resources.jsPath,{signal:this.exitCtrl.signal});if(!n.ok)throw new Error(`Failed to fetch worker code from ${this.resources.jsPath}`);e=yield n.text()}else throw new Error("No JS code provided for worker");else return this.getEmbeddedModuleCode(t);return e.includes("var Module")?e:(this.logger.warn('The worker JS has no emscripten code, using the JS embedded in the wasm file. The "worker" option of setCompat() is no longer needed.'),this.getEmbeddedModuleCode(t))})}getEmbeddedModuleCode(t){let e=WebAssembly.Module.customSections(t,et);if(e.length===0)throw new Error(`The wasm file "${this.resources.wasmPath}" does not contain the JS code ("${et}" section). Make sure the wasm file comes from the same version of wllama.`);return new TextDecoder().decode(e[0])}throwIfExited(){if(this.exited)throw new v("The model was unloaded","model_not_loaded")}moduleInit(t,e){return d(this,null,function*(){let n,r;try{n=yield this.compileWasm(),r=Rn+(yield this.getModuleCode(n))}catch(o){throw this.throwIfExited(),o}this.throwIfExited(),this.resources.noWebGPU&&(r='try{Object.defineProperty(WorkerNavigator.prototype,"gpu",{get:()=>({requestAdapter:async()=>null})});}catch(e){}'+r);let s=r.replace("var Module","var ___Module"),a={pathConfig:{"wllama.wasm":this.resources.wasmPath},nbThread:this.nbThread,compat:this.resources.compat},i=[`const RUN_OPTIONS = ${JSON.stringify(a)};`,Nn,`function wModuleInit() { ${s}; return Module; }`,Xe,kn].join(`;

`);this.worker=Nt(i),this.worker.onmessage=this.onRecvMsg.bind(this),this.worker.onerror=o=>{let u=typeof o.message=="string"&&o.message?o.message:"Wllama worker failed";this.abort(u,""),this.logger.error(o)};let l=yield this.pushTask({verb:"module.init",args:[new Blob([Xe,`;
`,r],{type:"text/javascript"}),this.useAsyncFile,n,e],callbackId:this.taskId++});for(let o of t)yield this.fileAdd(o.name,o.blob.size,this.useAsyncFile?void 0:o.blob,this.useAsyncFile?An(o.blob):void 0),this.useAsyncFile&&this.fileBlobs.set(o.name,o.blob);return l})}wllamaStart(){return d(this,null,function*(){let t=yield this.pushTask({verb:"wllama.start",args:[],callbackId:this.taskId++});return this.parseResult(t)})}wllamaAction(t,e){return d(this,null,function*(){let n=dn(e),r=yield this.pushTask({verb:"wllama.action",args:[t,n],callbackId:this.taskId++}),s=un(r);if(s._name==="erro_evt")throw new v(s.message,"inference_error");return s})}wllamaExit(){return d(this,null,function*(){this.worker&&this.worker.terminate(),this.exited=!0,this.exitCtrl.abort(),this.rejectAll(new v("The model was unloaded","model_not_loaded"))})}rpcServe(t,e){return d(this,null,function*(){yield this.pushTask({verb:"rpc.serve",args:[t,e],callbackId:this.taskId++})})}wllamaDebug(){return d(this,null,function*(){let t=yield this.pushTask({verb:"wllama.debug",args:[],callbackId:this.taskId++});return JSON.parse(t)})}fileAdd(t,e,n,r){return d(this,null,function*(){yield this.pushTask({verb:"fs.add",args:[t,e,n,r],callbackId:this.taskId++})})}fileReadResponse(t,e,n){return d(this,null,function*(){try{let r=this.fileBlobs.get(t);if(!r)throw new Error(`blob not found for name="${t}"`);let a=yield r.slice(e,e+n).arrayBuffer();this.worker.postMessage({verb:"fs.read_res",args:[a]},{transfer:[a]})}catch(r){this.logger.error("fileReadResponse failed, terminating worker:",r),this.abort(`File read failed: ${r}`,r.stack||"")}})}parseResult(t){let e=JSON.parse(t);if(e&&e.error)throw new lt("Unknown error, please see console.log","");return e}pushTask(t,e){return new Promise((n,r)=>{if(this.exited){r(new v("The model was unloaded","model_not_loaded"));return}if(this.failure){r(this.failure);return}this.taskQueue.push({resolve:n,reject:r,param:t,buffers:e}),this.runTaskLoop()})}runTaskLoop(){return d(this,null,function*(){var t;if(!this.busy){for(this.busy=!0;;){let e=this.taskQueue.shift();if(!e)break;this.resultQueue.push(e),this.worker.postMessage(e.param,Mt()?void 0:{transfer:(t=e.buffers)!=null?t:[]})}this.busy=!1}})}onRecvMsg(t){if(!t.data)return;let{verb:e,args:n}=t.data;if(e&&e.startsWith("console.")){if(this.suppressNativeLog)return;e.endsWith("debug")&&this.logger.debug(...n),e.endsWith("log")&&this.logger.log(...n),e.endsWith("warn")&&this.logger.warn(...n),e.endsWith("error")&&this.logger.error(...n);return}else if(e==="signal.abort"){let[i,l,o,u]=n,m=(typeof l=="string"?l:typeof l?.message=="string"?l.message:"Wllama runtime aborted").replace("Build with -sASSERTIONS for more info.",""),b=typeof o=="string"?o:"";i==="abort"&&(m=`(ABORT) ${m}`,b=b.replace(/\|/g,`
`)),this.abort(m,b,i!=="exception");try{u&&this.logger.error(u),this.logger.error(`Stack trace (${i}):
`+b)}catch{}return}if(e===Sn){let[i,l,o]=n;this.fileReadResponse(i,l,o).catch(()=>{});return}let{callbackId:r,result:s,err:a}=t.data;if(r){let i=this.resultQueue.findIndex(l=>l.param.callbackId===r);if(i!==-1){let l=this.resultQueue.splice(i,1)[0];a?l.reject(a):l.resolve(s)}else this.logger.error(`Cannot find waiting task with callbackId = ${r}`)}}abort(t,e,n=!0){var r,s;let a=new lt(t.length==0?"(unknown error)":t,e);n&&((r=this.worker)==null||r.terminate(),this.worker=void 0,(s=this.failure)!=null||(this.failure=a)),this.rejectAll(a)}rejectAll(t){for(this.busy=!1;this.resultQueue.length>0;){let e=this.resultQueue.pop();if(!e)break;e.reject(t)}for(;this.taskQueue.length>0;){let e=this.taskQueue.pop();if(!e)break;e.reject(t)}}},Ie="https://huggingface.co",xn=["Q4_K_M","Q8_0"];function Cn(t,e){return d(this,null,function*(){var n;let r=`${Ie}/api/models/${t}/tree/main?recursive=true`,s={Accept:"application/json"};e&&(s.Authorization=`Bearer ${e}`);let a=yield fetch(r,{headers:s});if(!a.ok){let i=a.statusText;try{i=(n=(yield a.json()).error)!=null?n:i}catch{}throw new Error(`HF API error (${a.status}): ${i}`)}return a.json()})}function Ae(t,e){let n=e.match(/^(.+)-(\d{5})-of-(\d{5})\.gguf$/i);if(!n)return e;let r=`${n[1]}-00001-of-${n[3]}.gguf`;return t.some(s=>s.path===r)?r:e}function tt(t,e,n){let r=t.filter(s=>{if(s.type!=="file"||!s.path.toLowerCase().endsWith(".gguf"))return!1;let a=s.path.toLowerCase().includes("mmproj");return n?a:!a});if(r.length===0)return null;if(e){let s=e.toUpperCase(),a=r.find(i=>i.path.toUpperCase().includes(s));return a?Ae(r,a.path):null}for(let s of xn){let a=r.find(i=>i.path.toUpperCase().includes(s));if(a)return Ae(r,a.path)}return Ae(r,r[0].path)}function Pn(t){return d(this,null,function*(){let{repo:e,file:n,quant:r,mmprojFile:s,mmprojQuant:a,hfToken:i}=t,o=!n||a!==void 0&&!s?yield Cn(e,i):[],u=n??tt(o,r,!1);if(!u)throw new Error(`No GGUF file found in repo "${e}"`);let c={url:`${Ie}/${e}/resolve/main/${u}`};if(s||a!==void 0){let m=s??tt(o,a,!0);m&&(c.mmprojUrl=`${Ie}/${e}/resolve/main/${m}`)}if(i){let m=new URLSearchParams({token:i});c.url+=`?${m}`,c.mmprojUrl&&(c.mmprojUrl+=`?${m}`)}return c})}function Un(t,e,n){return d(this,null,function*(){if(n?.throwIfAborted(),!t.includes("/resolve/"))return;let r=t.replace("/resolve/","/raw/");try{let a=(yield fetch(r,{headers:e,signal:n??null}).then(i=>i.text())).match(/^oid sha256:([0-9a-f]{64})$/m);return a?a[1]:void 0}catch{n?.throwIfAborted();return}})}function Ee(t){return{algorithm:"SHA-256",value:t}}var In=class{constructor(){_(this,"notAllowed",!1)}isSupported(){var t;return!this.notAllowed&&typeof navigator<"u"&&typeof((t=navigator.crossOriginStorage)==null?void 0:t.getFileHandle)=="function"}read(t){return d(this,null,function*(){try{return(yield navigator.crossOriginStorage.getFileHandle(Ee(t))).getFile()}catch(e){return this.checkNotAllowed(e),null}})}write(t,e){return d(this,null,function*(){let r=yield(yield navigator.crossOriginStorage.getFileHandle(Ee(t),{create:!0,origins:"*"}).catch(a=>{throw this.checkNotAllowed(a),a})).createWritable(),s=e.getReader();try{for(;;){let{done:a,value:i}=yield s.read();if(a)break;yield r.write(i)}}finally{yield r.close()}})}getSize(t){return d(this,null,function*(){try{return(yield(yield navigator.crossOriginStorage.getFileHandle(Ee(t))).getFile()).size}catch(e){return this.checkNotAllowed(e),-1}})}checkNotAllowed(t){t?.name==="NotAllowedError"&&(this.notAllowed=!0)}list(){return d(this,null,function*(){throw new Error("not implemented")})}delete(t){return d(this,null,function*(){throw new Error("not implemented")})}},Tn=class{constructor(){_(this,"cos",new In),_(this,"priv",new En)}isSupported(){return this.priv.isSupported()}read(t,e){return d(this,null,function*(){if(e?.sha256&&this.cos.isSupported()){let n=yield this.cos.read(e.sha256);if(n)return n}return this.priv.read(t)})}write(t,e,n,r=0){return d(this,null,function*(){if(n?.sha256&&this.cos.isSupported()){if(r>0)throw new Error("COS backend cannot write at an offset");try{yield this.cos.write(n.sha256,e);return}catch(s){if(this.cos.isSupported())throw s}}yield this.priv.write(t,e,void 0,r)})}canWriteAt(t){return!(t?.sha256&&this.cos.isSupported())}openWriter(t,e,n){if(!this.canWriteAt(n))throw new Error("COS backend cannot write at an offset");return this.priv.openWriter(t,e)}getSize(t,e){return d(this,null,function*(){if(e?.sha256&&this.cos.isSupported()){let n=yield this.cos.getSize(e.sha256);if(n!==-1)return n}return this.priv.getSize(t)})}list(){return d(this,null,function*(){return this.priv.list()})}delete(t){return d(this,null,function*(){return this.priv.delete(t)})}},Q="__metadata__",re="__partial__",Ln=5,Fn=4,Se={partsMinSize:64*1024*1024,partSize:32*1024*1024,savePrefixEvery:256*1024*1024},Dn="polyfill_for_older_version";function ue(t){if(t&&t.sha256)return{sha256:t.sha256}}var On=class{constructor(t=[new Tn]){_(this,"sb");for(let e of t)if(e.isSupported()){this.sb=e;return}throw new Error("No supported storage backend found")}getNameFromURL(t){return d(this,null,function*(){return xe(t,"")})}write(t,e,n){return d(this,null,function*(){yield this.sb.write(t,e),yield this.writeMetadata(t,n)})}download(t){return d(this,arguments,function*(e,n={}){var r,s,a,i,l,o,u,c,m,b,p,f,h,y,g,w,N,S,x,O,T;(r=n.signal)==null||r.throwIfAborted();let P=yield xe(e,""),H=yield Un(e,(s=n.headers)!=null?s:{},n.signal),j=H?{sha256:H}:void 0,L=0,$="",C=yield this.sb.getSize(P,j),F=(l=(i=(a=this.sb).canWriteAt)==null?void 0:i.call(a,j))!=null?l:!1;if(C!==-1){let J=yield this.readMetadata(P);if(J?.originalURL===e&&J.originalSize===C){let q=A(A({},J),(o=n.metadataAdditional)!=null?o:{});JSON.stringify(q)!==JSON.stringify(J)&&(yield this.writeMetadata(P,q));return}let E=J?null:yield this.readMetadata(`${re}${P}`),Z=Math.min((u=E?.contiguous)!=null?u:C,C);if(F&&E?.originalURL===e&&at(E.etag)&&Z<E.originalSize)L=Z,$=E.etag;else{let q=yield fetch(e,A(A({method:"HEAD"},n.headers?{headers:n.headers}:{}),n.signal?{signal:n.signal}:{})),B=parseInt((c=q.headers.get("content-length"))!=null?c:"0",10),oe=st(q.headers.get("etag")),be=E?.contiguous===void 0||E.contiguous===B;if(B>0&&B===C&&be){(m=n.signal)==null||m.throwIfAborted(),yield this.writeMetadata(P,A({originalURL:e,originalSize:B,etag:oe,sha256:H},(b=n.metadataAdditional)!=null?b:{}));return}(p=n.signal)==null||p.throwIfAborted(),yield this.sb.delete(P),yield this.sb.delete(`${Q}${P}`)}}let G=(f=n.retries)!=null?f:Ln,D=n.progressCallback,R=0,M=0,k=0,U=L,I=L>0,X=L,we=F,Wt=rt(n.headers);for(;;){let J=!1;try{let E=yield fetch(e,A({headers:A(A({},Wt),L>0||we?{Range:`bytes=${L}-`}:{})},n.signal?{signal:n.signal}:{}));if(E.status===416&&L>0){L=0,I=!1;continue}if(!E.ok||!E.body)throw new nt(`Failed to fetch ${e}: HTTP ${E.status}`);let Z=(h=E.headers.get("etag"))!=null?h:"",q=Re(E);if(L>0){if(!(E.status===206&&Z===$&&q?.start===L)&&(L=0,I=!1,E.status===206)){yield E.body.cancel();continue}}else if(E.status===206&&!q){if(yield E.body.cancel(),!we)throw new Error(`A partial response that cannot be checked: ${e}`);we=!1;continue}else if(E.status===206&&q&&q.start!==0)throw yield E.body.cancel(),new Error(`Wrong range from the server: ${e}`);$=Z,R=E.status===206?(y=q?.total)!=null?y:0:parseInt((g=E.headers.get("content-length"))!=null?g:"0",10),I=F&&at($)&&R>0,I&&L===0&&(yield this.sb.delete(P),yield this.writeMetadata(`${re}${P}`,{originalURL:e,originalSize:R,etag:$})),M=L;let B=(w=n.connections)!=null?w:Fn;if(I&&E.status===206&&B>1&&R-L>=Se.partsMinSize&&this.sb.openWriter){let ee=0;if(yield this.downloadParts({url:e,fileKey:P,hint:j,response:E,offset:L,total:R,etag:$,connections:B,options:n,onBytes:te=>{M+=te;let ne=Date.now();D&&ne-ee>100&&(ee=ne,D({loaded:M,total:R}))},onPrefix:te=>X=te}),D?.({loaded:M,total:R}),M<R)throw new Error(`Incomplete download: ${M} of ${R} bytes`);break}let oe=0,be=new TransformStream({transform(ee,te){if(M+=ee.byteLength,D){let ne=Date.now();ne-oe>100&&(oe=ne,D({loaded:M,total:R}))}te.enqueue(ee)},flush(){D?.({loaded:M,total:R||M})}});if((N=n.signal)==null||N.throwIfAborted(),J=!0,yield this.sb.write(P,E.body.pipeThrough(be),j,L),R>0&&M<R)throw new Error(`Incomplete download: ${M} of ${R} bytes`);break}catch(E){if(E instanceof nt||((S=n.signal)==null?void 0:S.aborted)||E?.name==="QuotaExceededError"||E?.name==="NoModificationAllowedError")throw E;let q=I?yield this.sb.getSize(P,j):0,B=Math.min(q,J?M:X);if(X=B,B>U?(k=0,U=B):k++,G===0||k>G)throw E;L=Math.max(B,0),k>0&&(yield fn(1e3*Gt(2,k-1)),(x=n.signal)==null||x.throwIfAborted())}}let je=A({originalURL:e,originalSize:R||M,etag:st($)},(O=n.metadataAdditional)!=null?O:{});H&&(je.sha256=H),(T=n.signal)==null||T.throwIfAborted(),yield this.writeMetadata(P,je),yield this.sb.delete(`${Q}${re}${P}`)})}downloadParts(t){return d(this,null,function*(){var e,n,r,s;let{url:a,fileKey:i,offset:l,total:o,etag:u}=t,c=Se.partSize,m=Math.ceil((o-l)/c),b=C=>[l+C*c,Math.min(o,l+(C+1)*c)],p=Promise.resolve(),f=C=>p=p.then(()=>this.writeMetadata(`${re}${i}`,{originalURL:a,originalSize:o,etag:u,contiguous:C}));yield f(l),t.onPrefix(l);let h=yield this.sb.openWriter(i,l,t.hint),y=new AbortController,g=()=>y.abort();(e=t.options.signal)==null||e.addEventListener("abort",g);let w=new Array(m).fill(!1),N=0,S=l,x=C=>d(this,null,function*(){for(w[C]=!0;N<m&&w[N];)N++;let F=Math.min(o,l+N*c);t.onPrefix(F),F-S>=Se.savePrefixEvery&&(S=F,yield f(F))}),O=(C,F,G)=>d(this,null,function*(){let D=C.getReader(),R=()=>D.cancel().catch(()=>{});y.signal.addEventListener("abort",R);let M=F;try{for(;M<G;){let{done:k,value:U}=yield D.read();if(k&&y.signal.aborted)throw new DOMException("Aborted","AbortError");if(k)throw new Error(`Incomplete part: ${M} of ${G} bytes`);let I=Math.min(U.byteLength,G-M);yield h.write(M,U.subarray(0,I)),M+=I,t.onBytes(I)}}finally{y.signal.removeEventListener("abort",R),D.cancel().catch(()=>{})}}),T=1,P=()=>d(this,null,function*(){for(var C,F,G,D;T<m;){let R=T++,[M,k]=b(R),U=yield fetch(a,{headers:W(A({},rt(t.options.headers)),{Range:`bytes=${M}-${k-1}`}),signal:y.signal});if(U.status!==206||!U.body||((C=U.headers.get("etag"))!=null?C:"")!==u||((F=Re(U))==null?void 0:F.start)!==M||((G=Re(U))==null?void 0:G.total)!==o)throw(D=U.body)==null||D.cancel().catch(()=>{}),new Error(`The file changed on the server or the range is not supported: ${a}`);yield O(U.body,M,k),yield x(R)}}),j=[d(this,null,function*(){yield O(t.response.body,...b(0)),yield x(0),yield P()}),...Array.from({length:t.connections-1},P)].map(C=>C.catch(F=>{throw y.abort(),F})),L=yield Promise.allSettled(j);(n=t.options.signal)==null||n.removeEventListener("abort",g),yield h.close();let $=L.flatMap(C=>C.status==="rejected"?[C.reason]:[]);if($.length>0)throw(r=t.options.signal)!=null&&r.aborted?t.options.signal.reason:(s=$.find(C=>C?.name!=="AbortError"))!=null?s:$[0]})}open(t){return d(this,null,function*(){let e=ue(yield this.getMetadata(t)),n=yield this.sb.read(t,e);if(n)return n;let r=yield xe(t,""),s=ue(yield this.getMetadata(r));return this.sb.read(r,s)})}getSize(t){return d(this,null,function*(){let e=ue(yield this.getMetadata(t));return this.sb.getSize(t,e)})}getMetadata(t){return d(this,null,function*(){let e=yield this.readMetadata(t);if(e)return e;let n=yield this.sb.getSize(t);return n>0?{etag:Dn,originalSize:n,originalURL:""}:null})}readMetadata(t){return d(this,null,function*(){let e=yield this.sb.read(`${Q}${t}`);if(!e)return null;try{return yield new Response(e).json()}catch{return null}})}list(){return d(this,null,function*(){let t=yield this.sb.list(),e={};for(let{key:r}of t)if(r.startsWith(Q)){let s=yield this.sb.read(r);if(s){let a=yield new Response(s).json().catch(()=>null);e[r.slice(Q.length)]=a}}let n=[];for(let{key:r,size:s}of t)r.startsWith(Q)||n.push({name:r,size:s,metadata:e[r]||{originalSize:s,originalURL:"",etag:""}});for(let[r,s]of Object.entries(e)){let a=ue(s);if(!a||n.some(l=>l.name===r))continue;let i=yield this.sb.getSize(r,a);i!==-1&&n.push({name:r,size:i,metadata:s})}return n})}clear(){return d(this,null,function*(){yield this.deleteMany(()=>!0)})}delete(t){return d(this,null,function*(){let e=yield this.getNameFromURL(t);yield this.deleteMany(n=>n.name===t||n.name===e)})}deleteMany(t){return d(this,null,function*(){let e=yield this.list();for(let n of e)t(n)&&(yield this.sb.delete(n.name),yield this.sb.delete(`${Q}${n.name}`),yield this.sb.delete(`${Q}${re}${n.name}`))})}writeMetadata(t,e){return d(this,null,function*(){let n=new Blob([JSON.stringify(e)],{type:"text/plain"});yield this.sb.write(`${Q}${t}`,n.stream())})}},St=On,nt=class extends Error{};function rt(t){return Object.fromEntries(Object.entries(t??{}).filter(([e])=>e.toLowerCase()!=="range"))}function st(t){return(t||"").replace(/[^A-Za-z0-9]/g,"")}function at(t){return!!t&&!t.startsWith("W/")}function Re(t){var e;let n=/^bytes (\d+)-\d+\/(\d+|\*)$/.exec((e=t.headers.get("content-range"))!=null?e:"");return n?{start:parseInt(n[1],10),total:n[2]==="*"?0:parseInt(n[2],10)}:null}function xe(t,e){return d(this,null,function*(){let n=yield crypto.subtle.digest("SHA-1",new TextEncoder().encode(t)),s=Array.from(new Uint8Array(n)).map(a=>a.toString(16).padStart(2,"0")).join("");return`${e}${s}_${t.split("/").pop()}`})}var qn=3;var Te=class{constructor(t,e,n,r,s={}){_(this,"modelManager"),_(this,"url"),_(this,"mmprojUrl"),_(this,"draftUrl"),_(this,"loraUrls"),_(this,"size"),_(this,"files");var a;this.modelManager=t,this.url=e,this.mmprojUrl=n,this.draftUrl=s.draftUrl,this.loraUrls=(a=s.loraUrls)!=null?a:[],r?(this.files=this.getAllFiles(r),this.size=ye(this.files.map(i=>i.metadata.originalSize))):(this.files=[],this.size=0)}open(){return d(this,null,function*(){if(this.size===-1)throw new v("Model is deleted from the cache; Call ModelManager.downloadModel to re-download the model","load_error");let t=[];for(let e of this.files){let n=yield this.modelManager.cacheManager.open(e.name);if(!n)throw new Error(`Failed to open file ${e.name}; Hint: the model may be invalid, please refresh it`);t.push(n)}return t})}validate(){let t=this.getAllUrls().length;if(this.size===-1)return"deleted";if(this.size<16||this.files.length!==t)return"invalid";for(let e of this.files)if(!e.metadata||e.metadata.originalSize!==e.size)return"invalid";return"valid"}refresh(){return d(this,arguments,function*(t={}){var e;let n=this.getAllUrls(),r=n.map((u,c)=>({url:u,index:c}));this.modelManager.logger.debug("Downloading model files:",n);let s=(e=this.modelManager.params.parallelDownloads)!=null?e:qn,a=yield this.getTotalDownloadSize(n,t),i=[],l=()=>d(this,null,function*(){for(;r.length>0;){let u=r.shift();if(!u)break;yield this.modelManager.cacheManager.download(u.url,W(A({},t),{metadataAdditional:{originalURL:u.url,mmprojURL:this.mmprojUrl,draftURL:this.draftUrl,loraURLs:this.loraUrls.length?this.loraUrls:void 0},progressCallback:({loaded:c})=>{var m;i[u.index]=c,(m=t.progressCallback)==null||m.call(t,{loaded:ye(i),total:a})}}))}}),o=[];for(let u=0;u<s;u++)o.push(l()),i.push(0);if(yield Promise.all(o),this.files=this.getAllFiles(yield this.modelManager.cacheManager.list()),this.files.length!==n.length)throw new Error(`Model file not found after download: ${this.url}`);this.size=this.files.reduce((u,c)=>u+c.metadata.originalSize,0)})}remove(){return d(this,null,function*(){this.files=this.getAllFiles(yield this.modelManager.cacheManager.list()),yield this.modelManager.cacheManager.deleteMany(t=>!!this.files.find(e=>e.name===t.name)),this.size=-1})}getAllUrls(){let t=[...Rt.parseModelUrl(this.url)];return this.mmprojUrl&&t.push(this.mmprojUrl),this.draftUrl&&t.push(this.draftUrl),t.push(...this.loraUrls),[...new Set(t)]}getAllFiles(t){let e=[];for(let n of this.getAllUrls()){let r=t.find(s=>s.metadata.originalURL===n);r&&e.push(r)}return e}getTotalDownloadSize(t){return d(this,arguments,function*(e,n={}){var r;(r=n.signal)==null||r.throwIfAborted();let a=(yield Promise.all(e.map(i=>fetch(i,A(A({method:"HEAD"},n.headers?{headers:n.headers}:{}),n.signal?{signal:n.signal}:{}))))).map(i=>Number(i.headers.get("content-length")||"0"));return ye(a)})}},Rt=class xt{constructor(e={}){_(this,"cacheManager"),_(this,"params"),_(this,"logger"),this.cacheManager=e.cacheManager||new St,this.params=e,this.logger=e.logger||console}static parseModelUrl(e){var n;if(Array.isArray(e))return e;let r=/-(\d{5})-of-(\d{5})\.gguf(?:\?.*)?$/,s=e.match(/\.gguf(\?.*)?$/),a=(n=s?.[1])!=null?n:"",i=e.match(r);if(!i)return[e];let l=e.replace(r,""),o=i[2];return Array.from({length:Number(o)},(c,m)=>(m+1).toString().padStart(5,"0")).map(c=>`${l}-${c}-of-${o}.gguf${a}`)}getModels(){return d(this,arguments,function*(e={}){var n;let r=yield this.cacheManager.list(),s=[];for(let a of r){if(!a.metadata.originalURL)continue;let i=xt.parseModelUrl(a.metadata.originalURL),l=a.metadata.mmprojURL,o=i.length===1||i[0]===a.metadata.originalURL,u=a.metadata.originalURL===a.metadata.draftURL||!!((n=a.metadata.loraURLs)!=null&&n.includes(a.metadata.originalURL));o&&!u&&s.push(new Te(this,a.metadata.originalURL,l,r,{draftUrl:a.metadata.draftURL,loraUrls:a.metadata.loraURLs}))}return e.includeInvalid||(s=s.filter(a=>a.validate()==="valid")),s})}downloadModel(e){return d(this,arguments,function*(n,r={}){let s=pe(n)?{url:n}:n;if(!bn(s.url))throw new v(`Invalid model URL: ${s.url}; URL must ends with ".gguf"`,"download_error");let a=new Te(this,s.url,s.mmprojUrl,void 0,{draftUrl:s.draftUrl,loraUrls:s.loraUrls});return a.validate()!=="valid"&&(yield a.refresh(r)),a})}getModelOrDownload(e){return d(this,arguments,function*(n,r={}){var s;let a=yield this.getModels(),i=(o,u)=>o.length===u.length&&o.every((c,m)=>c===u[m]),l=a.find(o=>{var u;return o.url===n.url&&o.mmprojUrl===n.mmprojUrl&&o.draftUrl===n.draftUrl&&i(o.loraUrls,(u=n.loraUrls)!=null?u:[])});return l?((s=r.progressCallback)==null||s.call(r,{loaded:l.size,total:l.size}),l):this.downloadModel(n,r)})}clear(){return d(this,null,function*(){yield this.cacheManager.clear()})}};var it={wasm:"https://cdn.jsdelivr.net/npm/@wllama/wllama-compat@4.1.0/wasm/wllama.wasm"},Zn=W(A({},console),{debug:()=>{}}),v=class extends Error{constructor(t,e="unknown_error"){super(t),_(this,"type"),this.type=e}},de=class extends Error{constructor(){super("Operation aborted"),_(this,"name","AbortError")}},lt=class extends Error{constructor(t,e){super(t),_(this,"name","RuntimeError"),_(this,"stack"),this.stack=e}},Wn=t=>{let e=new Int16Array(t.length);for(let s=0;s<t.length;s++)e[s]=Math.max(-1,Math.min(1,t[s]))*32767;let n=new Uint8Array(e.buffer),r="";for(let s=0;s<n.length;s+=32768)r+=String.fromCharCode(...n.subarray(s,s+32768));return btoa(r)};var zn=8,jn=20,$n=class{constructor(t,e){this.proxy=t,this.reqId=e,_(this,"closed",!1),_(this,"pending",[]),_(this,"wakeUp",()=>{}),_(this,"sent",!1)}send(t){return d(this,null,function*(){if(!(yield this.proxy.wllamaAction("realtime_send",{_name:"rtsd_req",req_id:this.reqId,data_json:JSON.stringify(t)})).success)throw new v("Realtime session is closed","inference_error");this.sent=!0,this.wakeUp()})}appendAudio(t){return d(this,null,function*(){yield this.send({type:"input_audio_buffer.append",audio:Wn(t)})})}events(){return Le(this,null,function*(){let t=0;for(;this.pending.length>0||!this.closed;){if(this.pending.length>0){yield this.pending.shift();continue}let e=yield new K(this.proxy.wllamaAction("get_result",{_name:"gres_req",req_id:this.reqId}));e.has_more||(this.closed=!0),this.sent&&(this.sent=!1,t=0),e.data_json?(t=0,this.pending.push(...JSON.parse(e.data_json))):++t>zn&&(yield new K(new Promise(n=>{let r=setTimeout(n,jn);this.wakeUp=()=>{clearTimeout(r),n()}})))}})}close(){return d(this,null,function*(){this.closed||(this.closed=!0,this.pending=[],this.wakeUp(),yield this.proxy.wllamaAction("cancel",{_name:"cncl_req",req_id:this.reqId}))})}},De=class he{constructor(e,n={}){_(this,"cacheManager"),_(this,"modelManager"),_(this,"compat",null),_(this,"proxy",null),_(this,"rpcWorkers",[]),_(this,"exitCount",0),_(this,"config"),_(this,"pathConfig"),_(this,"useMultiThread",!1),_(this,"nbThreads",1),_(this,"useEmbeddings",!1),_(this,"useRerank",!1),_(this,"loadedContextInfo",null),_(this,"seed"),_(this,"bosToken",-1),_(this,"eosToken",-1),_(this,"eotToken",-1),_(this,"eogTokens",new Set),_(this,"addBosToken",!1),_(this,"addEosToken",!1),_(this,"mediaMarker"),_(this,"chatTemplate"),_(this,"metadata"),_(this,"hasEncoder",!1),_(this,"decoderStartToken",-1),_(this,"chatTemplateKwargs",{});var r,s,a;if(_n(),!e)throw new v("AssetsPathConfig is required");this.pathConfig=e,this.config=n,this.cacheManager=(r=n.cacheManager)!=null?r:new St,this.modelManager=(a=n.modelManager)!=null?a:new Rt({cacheManager:this.cacheManager,logger:(s=n.logger)!=null?s:console,parallelDownloads:n.parallelDownloads,allowOffline:n.allowOffline}),this.setCompat("default")}logger(){var e;return(e=this.config.logger)!=null?e:console}checkModelLoaded(){if(!this.isModelLoaded())throw new v("loadModel() is not yet called","model_not_loaded")}static getLibllamaVersion(){return Me}setCompat(e,n){this.compat=e==="default"?it:e}isModelLoaded(){return!!this.proxy&&!!this.metadata}getBOS(){return this.bosToken}getEOS(){return this.eosToken}getEOT(){return this.eotToken}isTokenEOG(e){return e===this.eosToken||e===this.eotToken||this.eogTokens.has(e)}getDecoderStartToken(){return this.decoderStartToken}getModelMetadata(){return this.checkModelLoaded(),this.metadata}isMultithread(){return this.checkModelLoaded(),this.useMultiThread}getNumThreads(){return this.checkModelLoaded(),this.useMultiThread?this.nbThreads:1}isEncoderDecoderArchitecture(){return this.checkModelLoaded(),this.hasEncoder}mustAddBosToken(){return this.checkModelLoaded(),this.addBosToken}mustAddEosToken(){return this.checkModelLoaded(),this.addEosToken}getChatTemplate(){var e;return this.checkModelLoaded(),(e=this.chatTemplate)!=null?e:null}isSupportWebGPU(){return Ke()}loadModelFromUrl(e){return d(this,arguments,function*(n,r={}){var s;let a=pe(n)?{url:n}:n,l=((s=r.useCache)!=null?s:!0)?yield this.modelManager.getModelOrDownload(a,r):yield this.modelManager.downloadModel(a,r);return yield this.loadModel(l,r)})}loadModelFromHF(e){return d(this,arguments,function*(n,r={}){let s=yield Pn(n);return yield this.loadModelFromUrl(s,r)})}loadModel(e){return d(this,arguments,function*(n,r={}){var s,a,i,l,o,u,c,m,b,p,f,h,y;let g;if(n instanceof Te){let k=n;g=yield k.open();let U=k.draftUrl?k.files.findIndex(I=>I.metadata.originalURL===k.draftUrl):-1;if(U>=0){let[I]=g.splice(U,1);r=W(A({},r),{spec_draft_model:(s=r.spec_draft_model)!=null?s:I})}}else g=[...n];if(g.some(k=>k.size===0))throw new v("Input model (or splits) must be non-empty Blob or File","load_error");if(!this.pathConfig.default)throw new v('"default" is missing from pathConfig',"load_error");if(this.proxy)throw new v("Module is already initialized","load_error");let w=yield Ye(),N=Math.floor((navigator.hardwareConcurrency||1)/2),S=(a=r.n_threads)!=null?a:N;this.nbThreads=S,this.useMultiThread=w&&S>1;let x=((i=r.lora_adapters)!=null?i:[]).map(k=>A({},k)),O=x.flatMap(k=>k.blob?[k.blob]:[]),T;try{T=yield mn(g,r.spec_draft_model instanceof Blob?r.spec_draft_model:void 0,O)}catch(k){throw new v(k.message,"load_error")}let P=0,H=[...x.map(k=>{var U;let I=k.blob?`/models/${T.loras[P++].name}`:k.path;if(!I)throw new v("A LoRA adapter needs a path or a blob","load_error");return{path:I,scale:(U=k.scale)!=null?U:1}}),...T.loras.slice(O.length).map(k=>({path:`/models/${k.name}`,scale:1}))],j=this.getWorkerResources();r.n_gpu_layers===0?j.noWebGPU=!0:ve()&&Ke()&&(j.compat||me())&&this.logger().warn("WebGPU on Firefox is slower than on other browsers, due to a Firefox bug (https://bugzilla.mozilla.org/show_bug.cgi?id=1870699). wllama works around most of it, see https://github.com/ngxson/wllama/issues/296");let L=this.pickRpcWorkers(r,j),$=r.rpc_workers===void 0?this.autoRpcMemMax(T.llm,j):void 0;this.proxy=new Ne(j,this.useMultiThread?S:0,(l=this.config.suppressNativeLog)!=null?l:!1,this.logger());let C=(o=r.log_level)!=null?o:2;this.config.suppressNativeLog&&(C=9999);let F=this.proxy,G=[],D=()=>d(this,null,function*(){if(this.proxy===F)yield this.exit();else{yield F.wllamaExit();for(let k of G)yield k.wllamaExit()}}),R;try{let k=yield this.startRpcWorkers(L,j,G);yield F.moduleInit(T.all,k),this.logger().debug("Calling wllamaStart...");let U=yield F.wllamaStart();if(!U.success)throw new v(`Error while calling start function, result = ${U}`);if(yield this.checkWasmVersion(U.version),this.logger().debug("Loading model..."),R=yield F.wllamaAction("load",{_name:"load_req",log_level:C,use_mmap:!1,use_mlock:!1,n_gpu_layers:(u=r.n_gpu_layers)!=null?u:99999,token_embd_on_gpu:(c=r.token_embd_on_gpu)!=null?c:!0,moe_cpu:r.moe_cpu,moe_disk:r.moe_disk,moe_cache_mib:r.moe_cache_mib,rpc_mem_max:$,n_ctx:(m=r.n_ctx)!=null?m:1024,n_threads:this.useMultiThread?S:1,n_ctx_auto:!1,mmproj_path:T.mmproj?`/models/${yt}`:void 0,model_paths:T.llm.map(I=>`models/${I.name}`),embeddings:r.embeddings,offload_kqv:r.offload_kqv,n_batch:r.n_batch,n_ubatch:r.n_ubatch,n_ctx_checkpoints:r.n_ctx_checkpoints,checkpoint_min_step:r.checkpoint_min_step,pooling_type:r.pooling_type,rope_scaling_type:r.rope_scaling_type,rope_freq_base:r.rope_freq_base,rope_freq_scale:r.rope_freq_scale,yarn_ext_factor:r.yarn_ext_factor,yarn_attn_factor:r.yarn_attn_factor,yarn_beta_fast:r.yarn_beta_fast,yarn_beta_slow:r.yarn_beta_slow,yarn_orig_ctx:r.yarn_orig_ctx,cache_type_k:r.cache_type_k,cache_type_v:r.cache_type_v,n_parallel:(b=r.n_parallel)!=null?b:4,kv_unified:(p=r.kv_unified)!=null?p:!0,flash_attn:r.flash_attn,swa_full:r.swa_full,chat_template:r.chat_template,jinja:r.jinja,reasoning:r.reasoning,image_min_tokens:r.image_min_tokens,image_max_tokens:r.image_max_tokens,warmup:r.warmup,no_kv_offload:r.no_kv_offload,mmproj_offload:r.mmproj_offload,cont_batching:r.cont_batching,n_keep:r.n_keep,ctx_shift:r.ctx_shift,cache_idle_slots:r.cache_idle_slots,n_cache_reuse:r.n_cache_reuse,lora_paths:H.length?H.map(I=>I.path):void 0,lora_scales:H.length?H.map(I=>{var X;return(X=I.scale)!=null?X:1}):void 0,lora_init_without_apply:r.lora_init_without_apply,spec_draft_model:T.draft?`/models/${vt}`:r.spec_draft_model,spec_draft_ngl:r.spec_draft_ngl,spec_draft_n_max:r.spec_draft_n_max,spec_draft_n_min:r.spec_draft_n_min,spec_draft_p_min:r.spec_draft_p_min,spec_draft_threads:r.spec_draft_threads,spec_draft_threads_batch:r.spec_draft_threads_batch,spec_type:(h=r.spec_type)!=null?h:(f=T.draft)==null?void 0:f.spec_type,spec_ngram_simple_size_n:r.spec_ngram_simple_size_n,spec_ngram_simple_size_m:r.spec_ngram_simple_size_m,spec_ngram_simple_min_hits:r.spec_ngram_simple_min_hits,spec_ngram_mod_n_min:r.spec_ngram_mod_n_min,spec_ngram_mod_n_max:r.spec_ngram_mod_n_max,spec_ngram_mod_n_match:r.spec_ngram_mod_n_match,kv_overrides_keys:r.kv_overrides?Object.keys(r.kv_overrides):void 0,kv_overrides_vals:r.kv_overrides?Object.values(r.kv_overrides):void 0,reasoning_budget_tokens:r.reasoning_budget_tokens,reasoning_budget_message:r.reasoning_budget_message,reasoning_format:r.reasoning_format,skip_chat_parsing:r.skip_chat_parsing,prefill_assistant:r.prefill_assistant}),!R.success&&!R.n_rpc_workers)throw new v("Failed to load model","load_error");if(!R.success&&!this.useMultiThread)throw new v(he.RPC_NEEDS_MULTI_THREAD,"load_error")}catch(k){throw yield D(),k}if(!R.success){this.logger().debug(`The model does not fit in one wasm instance, using ${R.n_rpc_workers} rpc workers`);let k=this.exitCount;if(yield D(),this.exitCount!==k+1)throw new v("exit() was called while the model was loading","load_error");return yield this.loadModel(g,W(A({},r),{rpc_workers:R.n_rpc_workers}))}let M=W(A({},R),{metadata:{}});for(let k=0;k<R.metadata_key.length;k++)M.metadata[R.metadata_key[k]]=R.metadata_val[k];this.seed=r.seed,this.bosToken=M.token_bos,this.eosToken=M.token_eos,this.eotToken=M.token_eot,this.useEmbeddings=!!r.embeddings,this.useRerank=r.pooling_type=="rank",this.metadata={hparams:{nVocab:M.n_vocab,nCtxTrain:M.n_ctx_train,nEmbd:M.n_embd,nLayer:M.n_layer},meta:M.metadata},this.hasEncoder=!!M.has_encoder,this.decoderStartToken=M.token_decoder_start,this.addBosToken=M.add_bos_token,this.addEosToken=M.add_eos_token,this.chatTemplate=M.metadata["tokenizer.chat_template"],this.loadedContextInfo=M,this.eogTokens=new Set(M.list_tokens_eog),this.mediaMarker=M.media_marker,this.chatTemplateKwargs=(y=r.default_template_kwargs)!=null?y:{},this.logger().debug({loadedCtxInfo:M})})}getLoadedContextInfo(){if(this.checkModelLoaded(),!this.loadedContextInfo)throw new v("Loaded context info is not available");return A({},this.loadedContextInfo)}createEmbedding(e){return d(this,null,function*(){if(this.checkModelLoaded(),!this.useEmbeddings)throw new v("Embeddings is not enabled. Please set it via LoadModelParams.embeddings");if(e.embd_normalize!==void 0&&(!Number.isInteger(e.embd_normalize)||e.embd_normalize<-1))throw new v("embd_normalize must be an integer >= -1","inference_error");let{input:n,files:r}=this.prepareEmbeddingInput(e.input),s=yield this.proxy.wllamaAction("embedding",{_name:"embd_req",data_json:JSON.stringify(W(A({},e),{input:n})),files:r.map(a=>new Uint8Array(a))});if(!s.success)throw new v(s.message||"Model failed to start inference","inference_error");return yield this.getResponse(e,!1,s.req_id)})}createRerank(e){return d(this,null,function*(){var n,r;if(this.checkModelLoaded(),!this.useEmbeddings||!this.useRerank)throw new v("Rerank is not enabled. Please set it via LoadModelParams: embeddings = true and pooling_type = rank");let s=(n=e.top_n)!=null?n:e.documents.length,a=0,i=[];for(let l=0;l<e.documents.length;l++){let o=yield this.proxy.wllamaAction("rerank",{_name:"rrnk_req",data_json:JSON.stringify({query:e.query,document:e.documents[l]})});if(!o.success)throw new v("Model failed to start reranking","inference_error");let{score:u,tokens_evaluated:c}=yield this.getSingleResult(o.req_id,"reranking");a+=c,i.push({index:l,score:u})}return i.sort((l,o)=>o.score-l.score),{model:(r=this.getModelMetadata().meta["general.name"])!=null?r:"",object:"list",usage:{prompt_tokens:a,total_tokens:a},results:i.slice(0,s).map(({index:l,score:o})=>({index:l,relevance_score:o}))}})}createSystemOne(e){return d(this,null,function*(){this.checkModelLoaded();let n=yield this.proxy.wllamaAction("systemone",{_name:"sys1_req",data_json:JSON.stringify(e)});if(!n.success)throw new v("Model failed to start systemone","inference_error");return yield this.getSingleResult(n.req_id,"systemone")})}createSpeech(e){return d(this,null,function*(){this.checkModelLoaded();let n=this.getSpeechChunks(e,this.proxy);if(e.stream)return n;try{for(var r=ut(n),s,a,i;s=!(a=yield r.next()).done;s=!1){let l=a.value;if(l.final)return{audio:l.audio,sample_rate:l.sample_rate}}}catch(l){i=[l]}finally{try{s&&(a=r.return)&&(yield a.call(r))}finally{if(i)throw i[0]}}throw new v("No speech result received","inference_error")})}createTranscription(e){return d(this,null,function*(){if(this.checkModelLoaded(),!this.supportInputModality("audio"))throw new v("Audio input is not supported by the loaded model","inference_error");if(e.stream&&e.onData)yield this.createCompletionImpl(e);else return e.stream?yield this.createCompletionGenerator(e):yield this.createCompletionImpl(W(A({},e),{stream:!1}))})}createRealtimeSession(){return d(this,arguments,function*(e={}){this.checkModelLoaded();let n=this.seed!==void 0?{seed:this.seed}:{},r=yield this.proxy.wllamaAction("realtime_start",{_name:"rtst_req",data_json:JSON.stringify(A(A({},n),e))});if(!r.success)throw new v(r.message||"Model failed to start realtime session","inference_error");return new $n(this.proxy,r.req_id)})}createChatCompletion(e){return d(this,null,function*(){var n;if(Object.keys(this.chatTemplateKwargs).length>0&&(e=W(A({},e),{chat_template_kwargs:A(A({},this.chatTemplateKwargs),(n=e.chat_template_kwargs)!=null?n:{})})),e.stream&&e.onData)yield this.createCompletionImpl(e);else return e.stream?yield this.createCompletionGenerator(e):yield this.createCompletionImpl(W(A({},e),{stream:!1}))})}createCompletion(e){return d(this,null,function*(){if(e.stream&&e.onData)yield this.createCompletionImpl(e);else return e.stream?yield this.createCompletionGenerator(e):yield this.createCompletionImpl(W(A({},e),{stream:!1}))})}createCompletionImpl(e){return d(this,null,function*(){this.checkModelLoaded();let n=!!e.stream,r=!!e.messages,s=!!e.file,a={};this.seed!==void 0&&(a.seed=this.seed);let i=[];if(s){let o=e,{file:u}=o,c=$e(o,["file"]);i=[u];let m={};for(let b of["stream","max_tokens","temperature"])c[b]!==void 0&&(m[b]=String(c[b]));e=A(A({},c),m)}if(r){let o=this.prepareMultimodalInput(e);e=o.params,i=o.files}let l=yield this.proxy.wllamaAction("completion",{_name:"cmpl_req",is_chat:r,is_asr:s,data_json:JSON.stringify(A(A({},e),a)),files:i.map(o=>new Uint8Array(o))});if(!l.success)throw new v("Model failed to start inference","inference_error");return yield this.getResponse(e,n,l.req_id)})}createCompletionGenerator(e){return new Promise(n=>{let r=yn(s=>{this.createCompletionImpl(W(A({},e),{onData:a=>s(a)})).then(()=>s(void 0,!0)).catch(a=>s(void 0,!1,a))});n(r())})}supportInputModality(e){if(this.checkModelLoaded(),e==="image")return!!this.loadedContextInfo.has_image_input;if(e==="audio")return!!this.loadedContextInfo.has_audio_input;if(e==="video")return!!this.loadedContextInfo.has_video_input;throw new v("Unsupported modality: "+e,"unknown_error")}saveSlotState(e=0){return d(this,null,function*(){this.checkModelLoaded();let n=yield this.proxy.wllamaAction("slot_save",{_name:"slsv_req",id_slot:e});if(!n.success)throw new v(n.message||"Failed to save slot state","inference_error");return n.data})}restoreSlotState(e,n=0){return d(this,null,function*(){this.checkModelLoaded();let r=yield this.proxy.wllamaAction("slot_restore",{_name:"slrs_req",id_slot:n,data:e});if(!r.success)throw new v(r.message||"Failed to restore slot state","inference_error");return r.n_tokens})}tokenize(e){return d(this,arguments,function*(n,r={}){var s,a,i;this.checkModelLoaded();let l=yield this.proxy.wllamaAction("tokenize",{_name:"tokn_req",data_json:JSON.stringify({content:n,add_special:(s=r.addSpecial)!=null?s:!1,parse_special:(a=r.parseSpecial)!=null?a:!0,with_pieces:(i=r.withPieces)!=null?i:!1})});return JSON.parse(l.data_json).tokens})}detokenize(e){return d(this,null,function*(){this.checkModelLoaded();let n=yield this.proxy.wllamaAction("detokenize",{_name:"dtkn_req",data_json:JSON.stringify({tokens:e})});return JSON.parse(n.data_json).content})}exit(){return d(this,null,function*(){this.exitCount++;let e=this.proxy,n=this.rpcWorkers;this.proxy=null,this.rpcWorkers=[],yield e?.wllamaExit();for(let r of n)yield r.wllamaExit()})}pickRpcWorkers(e,n){if(e.rpc_workers!==void 0){let r=e.rpc_workers;if(!Number.isInteger(r)||r<0||r>Ve)throw new v(`rpc_workers must be an integer from 0 to ${Ve}`,"load_error");if(e.rpc_workers>0&&!this.useMultiThread)throw new v("rpc_workers needs multi-thread, see the Cross-Origin headers in README","load_error");if(e.rpc_workers>0&&!Ue(n.compat))throw new v(he.RPC_NEEDS_ASYNC_READ,"load_error");return e.rpc_workers}return 0}autoRpcMemMax(e,n){let r=e.reduce((s,a)=>s+a.blob.size,0);if(!(r<ke.autoMinSize)){if(!Ue(n.compat)){if(r>=dt.maxFileSize)throw new v(he.RPC_NEEDS_ASYNC_READ,"load_error");return}return this.useMultiThread?ke.mainMemMax:ke.singleThreadMemMax}}startRpcWorkers(e,n,r){return d(this,null,function*(){var s;if(e<=0)return;let a=16*1024*1024,i=64,l=this.useMultiThread?this.nbThreads:0,o=[];for(let c=0;c<e;c++){let m=5001+c,b=new SharedArrayBuffer(i+2*a),p=new Ne(W(A({},n),{noWebGPU:!0}),l,(s=this.config.suppressNativeLog)!=null?s:!1,this.logger());this.rpcWorkers.push(p),r.push(p),yield p.moduleInit([],{env:{},channels:[{port:m,sab:b,role:"server"}]}),yield p.rpcServe(m,Math.max(l,1)),o.push({port:m,sab:b,role:"client"})}return{env:{WLLAMA_RPC_SERVERS:o.map(c=>`127.0.0.1:${c.port}`).join(",")},channels:o}})}testBackendOps(){return d(this,arguments,function*(e=[]){var n;if(!this.pathConfig.default)throw new v('"default" is missing from pathConfig',"load_error");if(!(yield Ye()))throw new v("Multi-threading is required to run backend ops tests, but it is not supported in the current environment.");let r=new Ne(this.getWorkerResources(),0,(n=this.config.suppressNativeLog)!=null?n:!1,this.logger());try{yield r.moduleInit([]);let s=yield r.wllamaStart();if(!s.success)throw new v(`Error while calling start function, result = ${s}`);let a=yield r.wllamaAction("test_backend_ops",{_name:"tbop_req",args:["test-backend-ops",...e]});return{retcode:a.retcode,success:a.success}}finally{yield r.wllamaExit()}})}_getDebugInfo(){return d(this,null,function*(){return this.checkModelLoaded(),yield this.proxy.wllamaDebug()})}jsonDecode(e){try{return JSON.parse(e)}catch{throw this.logger().error("Failed to parse JSON:",e),new v("Failed to parse model output","inference_error")}}replaceMedia(e,n){return e.map(r=>{if(r.type==="text")return r;if(!this.mediaMarker)throw new v("Media marker is undefined","inference_error");return n.push(r.data),{type:"text",text:this.mediaMarker}})}prepareMultimodalInput(e){let n=e.messages,r=[],s=[];for(let a of n)Array.isArray(a.content)?r.push(W(A({},a),{content:this.replaceMedia(a.content,s)})):r.push(a);return{params:W(A({},e),{messages:r}),files:s}}prepareEmbeddingInput(e){let n=[],r=l=>typeof l=="object"&&l!==null&&"type"in l&&(l.type==="text"||l.type==="image"),s=l=>Array.isArray(l)&&l.length>0&&l.every(r),a=l=>{if(l.some(u=>u.type==="text"&&typeof u.text!="string"))throw new v('Text input must contain a string in "text"',"inference_error");let o=this.replaceMedia(l,n).map(u=>u.text).join("");if(o.length===0)throw new v("Input content cannot be empty","inference_error");return o},i=e;if(s(e)?i=a(e):Array.isArray(e)&&e.length>0&&e.every(s)&&(i=e.map(a)),n.length>0&&!this.supportInputModality("image"))throw new v("Image input is not supported by the loaded model","inference_error");return{input:i,files:n}}cancelRequest(e){return d(this,null,function*(){try{yield this.proxy.wllamaAction("cancel",{_name:"cncl_req",req_id:e})}catch(n){this.logger().warn("Failed to cancel request",e,n)}})}getSpeechChunks(e,n){return Le(this,null,function*(){let r=e,{speaker_ref:s,abortSignal:a}=r,i=$e(r,["speaker_ref","abortSignal"]);if(a?.aborted)throw new de;if(this.proxy!==n)throw new v("The model of this speech stream is not loaded anymore","inference_error");let l=this.seed!==void 0?{seed:this.seed}:{},o=yield new K(n.wllamaAction("tts",{_name:"tts__req",data_json:JSON.stringify(A(A({},l),i)),files:s?[new Uint8Array(s)]:[]}));if(!o.success)throw new v(o.message||"Model failed to start speech generation","inference_error");let u=o.req_id,c=()=>d(this,null,function*(){this.proxy===n&&(yield this.cancelRequest(u))}),m=()=>void c();a?.addEventListener("abort",m,{once:!0});let b=!1;try{for(;;){if(a?.aborted)throw new de;let p=yield new K(n.wllamaAction("get_result",{_name:"gres_req",req_id:u}));if(a?.aborted)throw new de;if(b=!p.has_more,p.data_json){let f=this.jsonDecode(p.data_json);if(p.is_error)throw new v(f.message||"Unknown speech error","inference_error");yield{audio:p.data_raw.slice().buffer,sample_rate:f.sample_rate,final:f.final}}if(b)return}}finally{a?.removeEventListener("abort",m),b||(yield new K(c()))}})}getSingleResult(e,n){return d(this,null,function*(){let r=!1;try{for(;;){let s=yield this.proxy.wllamaAction("get_result",{_name:"gres_req",req_id:e}),a=s.data_json;if(a&&a.length>0){if(s.is_error){let i=this.jsonDecode(a);throw new v(i.message||`Unknown ${n} error`,"inference_error")}return r=!0,this.jsonDecode(a)}if(!s.has_more){r=!0;break}}throw new v(`No ${n} result received`,"inference_error")}finally{r||(yield this.cancelRequest(e))}})}getResponse(e,n,r){return d(this,null,function*(){var s,a;let i=null,l=!1;try{for(;;){if((s=e.abortSignal)!=null&&s.aborted)throw new de;let o=yield this.proxy.wllamaAction("get_result",{_name:"gres_req",req_id:r}),u=o.data_json;if(!u||u.length===0){if(o.has_more)continue;l=!0;break}if(u=="null")continue;let c=this.jsonDecode(u);if(i=c,o.is_error)throw this.logger().error("Model returned an error:",c),new v(c.message||"Unknown inference error","inference_error");if(n){Array.isArray(c)||(c=[c]);for(let m of c)(a=e.onData)==null||a.call(e,m),i=m}if(!o.has_more){l=!0;break}}}finally{l||(yield this.cancelRequest(r))}return i})}checkWasmVersion(e){return d(this,null,function*(){let n=s=>s?.split("-").pop();if(n(e)===n(Me))return;let r=`wasm file version (${e??"unknown"}) does not match the expected version (${Me})`;if(this.config.skipVersionCheck){this.logger().warn(r);return}throw yield this.exit(),new v(`${r}. Use the wasm file from the same release, or set skipVersionCheck to ignore this error`,"version_mismatch")})}getWorkerResources(){let e={wasmPath:He(this.pathConfig.default),compat:!1};return(ve()?!kt():vn())&&(this.compat?(this.compat.wasm===it.wasm&&(this.logger().warn("Compatibility mode is activated, using resources from CDN. To use local resources, please refer to @wllama/wllama-compat package."),this.logger().warn("IMPORTANT: Performance will be significantly degraded in compatibility mode.")),e.wasmPath=He(this.compat.wasm),e.jsPath=this.compat.worker,e.compat=!0):this.logger().warn("Not using compat mode, the browser does not support JSPI or wasm relaxed SIMD: WebGPU and models over 4GB are disabled")),ve()&&!me()&&this.logger().warn('This version of Firefox does not support JSPI, WebGPU and models over 4GB are disabled. Consider updating it, or enabling "javascript.options.wasm_js_promise_integration" in "about:config".'),e}};_(De,"RPC_NEEDS_ASYNC_READ","The model does not fit in one wasm instance (4GB): rpc workers need a browser with JSPI, or the compat build (see setCompat)");_(De,"RPC_NEEDS_MULTI_THREAD","The model does not fit in one wasm instance (4GB): the single-thread build does not support more than that. Bigger models need multi-thread (see the Cross-Origin headers in README, and n_threads > 1)");var Ct=De;var Gn="bussei-lab-e97ef94d-v1",V=new URL(".",import.meta.url),ge={"Qwen3-1.7B-Q4_K_M.gguf":"ggml-org/Qwen3-1.7B-GGUF/resolve/daeb8e2d528a760970442092f6bf1e55c3b659eb/Qwen3-1.7B-Q4_K_M.gguf","Qwen3-0.6B-Q8_0.gguf":"Qwen/Qwen3-0.6B-GGUF/resolve/23749fefcc72300e3a2ad315e1317431b06b590a/Qwen3-0.6B-Q8_0.gguf","ruri.onnx":"onnx-community/ruri-v3-30m-ONNX/resolve/1b41a27f31213fc55a9c4653c067770e39406408/onnx/model_int8.onnx","tokenizer.json":"cl-nagoya/ruri-v3-30m/resolve/24899e5de370b56d179604a007c0d727bf144504/tokenizer.json"},Y=32*1024*1024,z=4*1024*1024,ae=(t,e)=>t+"?piece="+e,Oe=t=>Number(t.headers.get("x-bussei-chunk-size"))===z?z:Y;async function Bn(t,e,n,{sha:r,size:s,progress:a,signal:i}){if(!t)throw Error("Model storage unavailable");let l=new(await import("./hash.js")).Digest,o=Math.ceil(s/z),u=0,c=0;for(await t.delete(e);u<o;u++){i?.throwIfAborted();let f=await t.match(ae(e,u));if(!f||f.headers.get("x-bussei-revision")!==r)break;let h=new Uint8Array(await f.arrayBuffer());if(h.length!==Math.min(z,s-c))break;l.update(h),c+=h.length,a?.(Math.min(s-1,c),s)}let m=await navigator.storage?.estimate?.().catch(()=>null);if(m?.quota&&m.quota-m.usage<s-c)throw Error("Insufficient model storage");let b={credentials:"omit",referrerPolicy:"no-referrer",signal:i},p=/iPhone|iPad|iPod|Macintosh.*Mobile\//i.test(navigator.userAgent);for(;c<s;){let f=c,h;if(c||p){let x=p?Math.min(s,c+4*z)-1:"";try{h=await fetch(n,{...b,headers:{Range:"bytes="+c+"-"+x}})}catch(O){if(i?.aborted)throw O}h&&![200,206].includes(h.status)&&(await h.body?.cancel(),h=null)}if(h??=await fetch(n,b),!h.ok||!h.body)throw Error("Model download failed");let y=h.status===200?c:0,g=h.headers.get("Content-Range");if(h.status===206&&g&&!g.startsWith("bytes "+c+"-"))throw await h.body.cancel(),Error("Model range mismatch");let w=h.body.getReader(),N=new Uint8Array(Math.min(s-c,z)),S=0;try{for(;;){i?.throwIfAborted();let{value:x,done:O}=await w.read();if(O)break;let T=Math.min(y,x.length);for(y-=T;T<x.length;){if(!N.length)throw Error("Excess model data");let P=Math.min(x.length-T,N.length-S);N.set(x.subarray(T,T+P),S),S+=P,T+=P,S===N.length&&(l.update(N),await t.put(ae(e,u++),new Response(N,{headers:{"x-bussei-size":String(S),"x-bussei-revision":r}})),c+=S,S=0,a?.(Math.min(s-1,c),s),N=new Uint8Array(Math.min(s-c,z)))}}}catch(x){throw await w.cancel().catch(()=>{}),x}finally{w.releaseLock()}if(S||c===f||h.status===200&&c!==s)throw Error("Incomplete download")}if(c!==s)throw Error("Incomplete download");if(l.hex()!==r)throw await t.delete(ae(e,0)),Error("Invalid model checksum");i?.throwIfAborted(),await t.put(e,new Response("ready",{headers:{"x-bussei-size":String(s),"x-bussei-sha":r,"x-bussei-parts":String(o),"x-bussei-chunk-size":String(z)}})),a?.(s,s)}async function qe(){try{return await globalThis.caches?.open(Gn)}catch{return null}}async function Hn(t){let e={},n=await qe(),r;for(let[s,a]of Object.entries(t))try{if(!n)throw Error();let i=0,l=!1;for(let{name:o,size:u,sha:c}of a){let m=new URL(o,V).href,b=await n.match(m);if(!b){await n.match(m+"?piece=0")&&(l=!0);continue}let p=Number(b.headers.get("x-bussei-parts")),f=Number(b.headers.get("x-bussei-size"));if(f&&f!==u||c&&b.headers.has("x-bussei-sha")&&b.headers.get("x-bussei-sha")!==c){l=!0;continue}if(!p){(f||(await b.blob()).size)===u?i++:l=!0;continue}let h=Oe(b);if(p!==Math.ceil(u/h)){l=!0;continue}if(h===z){r??=new Set((await n.keys()).map(g=>g.url)),Array.from({length:p},(g,w)=>ae(m,w)).every(g=>r.has(g))?i++:l=!0;continue}let y=!0;for(let g=0;g<p;g++){let w=await n.match(m+"?piece="+g);if(!w||Number(w.headers.get("x-bussei-size")||Math.min(Y,u-g*Y))!==Math.min(Y,u-g*Y)){y=!1;break}}y?i++:l=!0}e[s]=i===a.length?"saved":i||l?"partial":"empty"}catch{e[s]="unavailable"}return e}var Jn="https://tools.bussei.jp";function Qn(t,e){return navigator.locks?navigator.locks.request("bussei-model:"+t,e):e()}function ie(t,e={}){return!Object.hasOwn(ge,t)&&!/^emb-[a-f0-9]+\.bin$/.test(t)?_e(t,e):location.origin===Jn?Qn(t,()=>_e(t,e)):location.origin!=="https://llm.bussei.jp"?_e(t,e):new Promise((n,r)=>{let{port1:s,port2:a}=new MessageChannel,i=(o,u)=>{if(clearTimeout(l),s.close(),e.saveOnly&&!u&&o===!0){n(!0);return}let c=e.part==null?e.size:Math.min(z,e.size-e.part*z);u||!(o instanceof Blob)||o.size!==c?r(Error(u||"Invalid model file")):n(o)},l=setTimeout(()=>i(null,"Model store timeout"),6e5);s.onmessage=({data:o})=>{o.progress?e.progress?.(...o.progress):i(o.blob,o.error)},postMessage({type:"model-file",name:t,cacheOnly:!!e.cacheOnly,saveOnly:!!e.saveOnly,part:e.part},[a])})}async function _e(t,{sha:e,size:n,progress:r,cacheOnly:s=!1,saveOnly:a=!1,part:i,signal:l}={}){let o=new URL(t,V),u=await qe(),c=await u?.match(o).catch(()=>null),m=c&&(!e||!c.headers.has("x-bussei-sha")||c.headers.get("x-bussei-sha")===e)?c:null;if(i!=null){if(!m||!Number.isSafeInteger(i)||i<0||i>=Math.ceil(n/z)||!t.endsWith(".gguf"))throw Error("Invalid model part");let w=i*z,N=m.headers.has("x-bussei-parts")?Oe(m):n,S=N===n?m:await u.match(ae(o.href,Math.floor(w/N)));if(!S)throw Error("Model part missing");let x=(await S.blob()).slice(w%N,w%N+z);if(x.size!==Math.min(z,n-w))throw Error("Invalid model part size");return x}if(a&&m&&(await Hn({file:[{name:t,size:n,sha:e}]})).file==="saved")return!0;if(m)if(m.headers.has("x-bussei-parts")){let w=Number(m.headers.get("x-bussei-parts")),N=[];for(let x=0;!a&&w===Math.ceil(n/Oe(m))&&x<w;x++){let O=await u.match(o.href+"?piece="+x);if(!O)break;N.push(await O.blob())}let S=new Blob(N);if(N.length===w&&S.size===n)return S}else{let w=await m.blob();if(!n||w.size===n)return w}if(s)throw Error("\u4FDD\u5B58\u6E08\u307F\u30D5\u30A1\u30A4\u30EB\u304C\u4E0D\u8DB3\u3057\u3066\u3044\u307E\u3059 "+t);let b=V.pathname.startsWith("/llm/")&&Object.hasOwn(ge,t);if(t.endsWith(".gguf")&&n&&e&&u)return await Bn(u,o.href,b?"https://huggingface.co/"+ge[t]:o,{sha:e,size:n,progress:r,signal:l}),a?!0:_e(t,{sha:e,size:n,cacheOnly:!0});if(a)throw Error("Model storage unavailable");let p=await fetch(b?"https://huggingface.co/"+ge[t]:o,{credentials:"omit",referrerPolicy:"no-referrer"});if(!p.ok)throw Error("\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093 "+t);let f=Number(p.headers.get("content-length"))||n,h=e?new(await import("./hash.js")).Digest:null,y=0,g=await new Response(p.body.pipeThrough(new TransformStream({transform(w,N){y+=w.length,h?.update(w),r?.(y,f),N.enqueue(w)}}))).blob();if(n&&y!==n||h&&h.hex()!==e)throw Error("\u30D5\u30A1\u30A4\u30EB\u306E\u691C\u8A3C\u306B\u5931\u6557\u3057\u307E\u3057\u305F "+t);if(u)try{await Yn(t,g,e,u)}catch{r?.(-1,f)}else r?.(-1,f);return g}async function Yn(t,e,n,r){r??=await qe();let s=new URL(t,V),a=e.size,i={"x-bussei-size":String(a),"x-bussei-sha":n||""};if(a<=Y)await r.put(s,new Response(e,{headers:i}));else{let l=0;for(let o=0;o<a;o+=Y){let u=e.slice(o,o+Y);await r.put(s.href+"?piece="+l++,new Response(u,{headers:{"x-bussei-size":String(u.size)}}))}await r.put(s,new Response("ready",{headers:{...i,"x-bussei-parts":String(l)}}))}}var Kn=`\u8CC7\u6599\u306E\u4E2D\u304B\u3089\u3001\u8CEA\u554F\u306E\u7B54\u3048\u306B\u306A\u308B\u6587\u30921\u301C3\u6587\u9078\u3073\u3001\u305D\u306E\u307E\u307E\u66F8\u304D\u5199\u3057\u307E\u3059\u3002
\u30FB\u6587\u306E\u8A00\u8449\u3001\u6570\u5024\u3001\u5358\u4F4D\u3092\u5909\u3048\u306A\u3044\u3002
\u30FB\u7406\u7531\u3084\u8AAC\u660E\u3092\u4ED8\u3051\u8DB3\u3055\u306A\u3044\u3002
\u30FB\u898B\u51FA\u3057\u3001\u7B87\u6761\u66F8\u304D\u3001\u8A18\u53F7\u306E\u98FE\u308A\u306F\u4F7F\u308F\u306A\u3044\u3002`,Vn=(t,e,n)=>(n?"\u524D\u306E\u8CEA\u554F\uFF1A"+n.slice(0,100)+`
`:"")+`\u8CC7\u6599\uFF1A
`+e.slice(0,700)+`

\u8CEA\u554F\uFF1A`+t.slice(0,160);function Pt({visitor:t,query:e,before:n},r){let s=a=>a.replace(/<\|[^>]*\|>|\/no_think|\/think/gi," ");return`<|im_start|>system
`+Kn+`<|im_end|>
<|im_start|>user
`+s(Vn(e,t.slice(0,r),n))+` /no_think<|im_end|>
<|im_start|>assistant
<think>

</think>

`}var le=/iPhone|iPad|iPod|Macintosh.*Mobile\//i.test(globalThis.navigator?.userAgent||"");async function Ut(t,e,n,r){n||await ie(t.name,{...t,progress:e,saveOnly:!0});let s,a=async i=>{postMessage({type:"qwen-runtime",value:!0});try{return s??=r(),await(await s)(i)}catch(l){throw s=null,postMessage({type:"qwen-unavailable"}),l}finally{postMessage({type:"qwen-runtime",value:!1})}};return a.clear=()=>s?.then(i=>i.clear()).catch(()=>{}),a}function It(t){let n=-1,r,s=a=>(a!==n&&(n=a,r=ie(t.name,{...t,cacheOnly:!0,part:a})),r);return{name:t.name,size:t.size,slice(a=0,i=t.size){return i=Math.min(t.size,i),{async arrayBuffer(){let l=new Uint8Array(Math.max(0,i-a));for(let o=a;o<i;){let u=await s(Math.floor(o/4194304)),c=o%4194304,m=Math.min(u.size-c,i-o);if(m<=0)throw Error("Incomplete model");l.set(new Uint8Array(await u.slice(c,c+m).arrayBuffer()),o-a),o+=m}return l.buffer}}}}}var We={mini:{label:"Qwen3-0.6B",name:"Qwen3-0.6B-Q8_0.gguf",size:639446688,sha:"9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031"},tiny:{label:"Qwen2.5-0.5B",name:"qwen2.5-0.5b-instruct-q4_k_m.gguf",size:491400032,sha:"74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db"},full:{label:"Qwen3-1.7B",name:"Qwen3-1.7B-Q4_K_M.gguf",size:1282439264,sha:"d2387ca2dbfee2ffabce7120d3770dadca0b293052bc2f0e138fdc940d9bc7b5"}};function ze(t,e,n,r){let s=e==="en",a=t!=="tiny",i=o=>o.replace(/<\|[^>]*\|>|\/no_think|\/think/gi," ").replace(/[\r\n\t]/g," ");return`<|im_start|>user
`+(s?`Answer in one short English sentence using only the evidence. If insufficient say Unknown.
Evidence: `+i(n).slice(0,330)+`
Question: `+i(r).slice(0,200):`\u6B21\u306E\u8CC7\u6599\u3060\u3051\u3067\u65E5\u672C\u8A9E\u4E00\u6587\u3002\u6839\u62E0\u4E0D\u8DB3\u306A\u3089\u4FDD\u7559\u3002\u6570\u5024\u306F\u88DC\u308F\u306A\u3044\u3002
`+i(n).slice(0,176)+`
\u8CEA\u554F `+i(r).slice(0,130))+(a?" /no_think":"")+`<|im_end|>
<|im_start|>assistant
`+(a?`<think>

</think>

`:"")}function Tt(t,e,n,r){let s=l=>l.replace(/<\|[^>]*\|>|\/no_think|\/think/gi," ").replace(/[\r\n\t]/g," ").slice(0,125),a=t!=="tiny";return`<|im_start|>user
`+(`Which item answers the question? Reply with the item number only.
Question: `+s(r))+`
`+n.slice(0,3).map((l,o)=>o+1+". "+s(l).slice(0,62)).join(`
`)+(a?" /no_think":"")+`<|im_end|>
<|im_start|>assistant
`+(a?`<think>

</think>

`:"")+"Item number: "}function Lt(t,e){let n=Number(t.trim())-1;return/^[123]$/.test(t.trim())&&n<e?n:-1}function Ft(t,e,n){if(!t||t.length<8||t.length>240||/Unknown|保留|不明|https?:|[<>\\$]|指示|できませんでした|the evidence|日本語一文|次の資料|^\s*質問/i.test(t)||(n==="en"?!/[a-zA-Z]/.test(t)||/[\u3000-\u9fff]/.test(t)||!/[.!?]$/.test(t):!/[ぁ-ん]/.test(t)||!/[。！？]$/.test(t)))return!1;let r=c=>c.normalize("NFKC").toLowerCase().trim(),s=r(e),a=r(t),i=c=>c.match(/[-−+]?\d+(?:\.\d+)?(?:\/\d+)?%?/g)||[];if(i(a).some(c=>!i(s).includes(c)))return!1;let l=n==="en"?/\b(?:not|never|cannot|no|without|isn't|doesn't)\b/:/ない|ません|不要|無効|できず|含まず/;if(l.test(s)!==l.test(a)||/ゼーマン|zeeman/.test(s)&&/交換|exchange/.test(s)&&!/(交換|zeeman|ゼーマン|exchange|anisotropy|異方性|demagnet|反磁場)/.test(a))return!1;let u=(c=>n==="en"?c.match(/[a-z]{4,}/g)||[]:[...c.replace(/[、。 　]/g,"")].slice(1).map((m,b)=>c.replace(/[、。 　]/g,"")[b]+m))(a);return u.length>1&&u.filter(c=>s.includes(c)).length/u.length>=.58}function Dt(t,e){return t.replace(/\$([^$\\<>\n]{1,72})\$/g,(n,r)=>{let s=r.trim();return s&&e.includes(s)?s:n})}async function qt(t,e){let n=new Ct({default:new URL("wllama-4.1.0.wasm",V).href},{suppressNativeLog:!0,cacheManager:{list:async()=>[]}});n.setCompat({wasm:new URL("wllama-compat-4.1.0.wasm",V).href});try{return await n.loadModel([t],{n_gpu_layers:e?999:0,n_ctx:768,n_batch:le?32:128,n_threads:1,seed:42,warmup:!1}),n}catch(r){if(await n.exit().catch(()=>{}),e)return qt(t,!1);throw r}}async function Ar(t,e=!1,n="mini"){let r=We[n];return le?Ut(r,t,e,()=>Ot(()=>{},!0,n)):Ot(t,e,n)}async function Ot(t,e,n){let r=We[n],s=le?It(r):await ie(r.name,{...r,progress:t,cacheOnly:e});t(1,1);let a=!le&&!!(navigator.gpu&&WebAssembly.Suspending),i=await qt(s,a),l=new Map,o=0,u=async c=>{let m=o,b=!!c?.labels,p;if(c?.visitor)p=Pt(c,330);else if(b)p=Tt(n,c.lang,c.labels,c.query);else if(c?.source)p=ze(n,c.lang,c.source,c.query);else{let y=c.split(`
\u8CEA\u554F `).at(-1).split(" /no_think")[0],g=c.split(`
\u8CC7\u6599 `)[1].split(`
\u8CEA\u554F `)[0];p=ze(n,"ja",g,y)}if(l.has(p))return l.get(p);if(c?.visitor){let g=(await i.createCompletion({prompt:p,temperature:0,seed:42,max_tokens:130,repeat_penalty:1.1})).choices[0].text;return m===o&&l.set(p,g),g}let f={prompt:p,temperature:0,seed:42},h;if(b){let y=await i.createCompletion({...f,max_tokens:1});if(h=Lt(y.choices[0].text,c.labels.length),h<0)return h}else{let y=new AbortController,g="",w="";try{await i.createCompletion({...f,stream:!0,abortSignal:y.signal,max_tokens:52,repeat_penalty:1.1,onData(N){if(w)return;g+=N.choices?.[0]?.text||"";let S=g.match(/^.*?(?:[。！？]|[.!?](?:\s|$))/s);S&&!/\d\.$/.test(S[0])&&(w=S[0],y.abort())}})}catch(N){if(!w)throw N}if(h=(w||g).trim(),c?.source&&(h=Dt(h,c.source),!Ft(h,c.source,c.lang)))return""}return m===o&&(l.size>=12&&l.delete(l.keys().next().value),l.set(p,h)),h};return u.clear=()=>{o++,l.clear()},u}export{Ar as init};
