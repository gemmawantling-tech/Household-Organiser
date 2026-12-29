/* Personal 2027 resolutions. Device-only, scoped to the signed-in household member.
   Never place balances or product records in the shared organiser or Firebase. */
(function (root) {
  "use strict";
  const months = Array.from({length:12}, (_,i) => "2027-"+String(i+1).padStart(2,"0"));
  const balances = [["longTerm","Long-term emergency"],["shortTerm","Short-term emergency"],["coop","Co-op emergency"],["cash","Emergency cash"],["finland","Finland savings"],["debt","Credit card outstanding"]];
  const savings = [["longTerm","Long-term emergency",250],["shortTerm","Short-term emergency",100],["finland","Finland",300],["lisa","Lifetime ISA",333]];
  const categories = ["Clothes","Shoes & accessories","Home décor","Makeup","Skincare, haircare & toiletries","Perfumes","Candles","Diffusers"];
  const products = ["Body lotions & creams","Shower gels","Perfumes","Diffusers","Candles","Haircare","Skincare","Makeup","Other toiletries"];
  const habits = ["Batch cooking","Preparing packed lunches","Using food reserves","Meal planning"];
  const number = (v, max=999999999, integer=false) => {
    if(v===null||v===undefined||v==="") return null;
    if(typeof v!=="number"&&typeof v!=="string") return null;
    const n=Number(v);
    return Number.isFinite(n)&&n>=0&&n<=max&&(!integer||Number.isInteger(n))?Math.round(n*100)/100:null;
  };
  const money = n => n==null?"—":n.toLocaleString("en-GB",{style:"currency",currency:"GBP",minimumFractionDigits:0,maximumFractionDigits:2});
  const fresh = () => ({version:1,opening:{},originalDebt:null,months:{}});
  const monthData = (s,m) => s.months[m]||{balances:{},contributions:{},noSpend:{},habits:{},items:[],holidays:[]};
  const sum = a => a.every(v=>v!=null)?Math.round(a.reduce((x,y)=>x+y,0)*100)/100:null;
  const monthDays = m => new Date(2027,Number(m.slice(5)),0).getDate();
  const monthName = m => new Date(2027,Number(m.slice(5))-1,1).toLocaleString("en-GB",{month:"long"});
  const amounts = (raw,keys) => Object.fromEntries(keys.map(k=>[k,number(raw?.[k])]));
  function normalize(raw){
    if(!raw||raw.version!==1||typeof raw.months!=="object"||!raw.months) throw Error("This is not a valid resolutions backup.");
    const s=fresh();
    s.opening=amounts(raw.opening,balances.map(x=>x[0]));
    s.originalDebt=number(raw.originalDebt);
    for(const m of months){
      const r=raw.months[m];if(!r||typeof r!=="object")continue;
      const d=monthData(s,m);
      d.balances=amounts(r.balances,balances.map(x=>x[0]));
      d.contributions=amounts(r.contributions,savings.map(x=>x[0]));
      for(const key of ["repayment","plannedRepayment","grocery","grocerySaved"])d[key]=number(r[key]);
      d.noSpendDays=number(r.noSpendDays,monthDays(m),true);
      d.noSpend=Object.fromEntries(categories.map(k=>[k,["yes","no"].includes(r.noSpend?.[k])?r.noSpend[k]:""]));
      d.habits=Object.fromEntries(habits.map(k=>[k,r.habits?.[k]===true]));
      d.items=Array.isArray(r.items)?r.items.filter(x=>x&&products.includes(x.category)&&["used","donated"].includes(x.kind)&&number(x.qty,1000,true)>0).slice(0,10000).map(x=>({category:x.category,kind:x.kind,qty:number(x.qty,1000,true),name:String(x.name??"").slice(0,200)})):[];
      d.holidays=Array.isArray(r.holidays)?r.holidays.filter(x=>x&&typeof x.name==="string").slice(0,1000).map(x=>({name:x.name.slice(0,200),paid:number(x.paid),remaining:number(x.remaining),due:/^\d{4}-\d{2}-\d{2}$/.test(x.due||"")?x.due:""})):[];
      s.months[m]=d;
    }
    return s;
  }
  function totals(s,m){
    const d=monthData(s,m),b=d.balances;
    const emergency=sum(["longTerm","shortTerm","coop","cash"].map(k=>b[k]??null));
    const previous=[...months.slice(0,months.indexOf(m)).reverse().map(k=>monthData(s,k).balances),s.opening];
    const prior=Object.fromEntries(balances.map(([k])=>[k,previous.find(p=>p[k]!=null)?.[k]??null]));
    const all=months.flatMap(key=>monthData(s,key).items||[]);
    const count=(list,kind,category)=>list.filter(x=>x.kind===kind&&(!category||x.category===category)).reduce((a,x)=>a+x.qty,0);
    const used=count(all,"used"),donated=count(all,"donated"),monthly=count(d.items,"used"),monthlyDonated=count(d.items,"donated");
    const debt=b.debt??null, original=s.originalDebt, plan=d.plannedRepayment;
    return {emergency,combined:sum([emergency,b.finland??null]),prior,
      remaining:emergency==null?null:Math.max(0,15000-emergency),
      cashRemaining:b.cash==null?null:Math.max(0,1000-b.cash),
      debt,cleared:debt!=null&&original!=null?Math.round((original-debt)*100)/100:null,
      debtChange:debt!=null&&prior.debt!=null?Math.round((prior.debt-debt)*100)/100:null,
      payoff:debt===0?0:debt!=null&&plan>0?Math.ceil(debt/plan):null,
      used,donated,monthly,monthlyDonated,categoryTotals:products.map(p=>({category:p,monthly:count(d.items,"used",p),annual:count(all,"used",p),donated:count(all,"donated",p)})),
      grocerySaved:d.grocerySaved??null,spendAchieved:categories.filter(k=>d.noSpend[k]==="yes").length};
  }
  function parseSetup(text){
    const values=text.trim().split(/\s*,\s*/);
    if(values.length!==7||values.some(x=>x===""||number(x)===null))throw Error("Enter all seven starting amounts in the order shown.");
    const opening=Object.fromEntries(balances.map(([k],i)=>[k,number(values[i])]));
    return {opening,originalDebt:number(values[6])};
  }
  root.ResolutionsModel={months,balances,savings,categories,products,habits,fresh,monthData,normalize,totals,number,parseSetup,money};
  if(typeof document==="undefined")return;

  let scope=null, data=null, blocked=false, current=months[Math.min(11,Math.max(0,(new Date().getFullYear()-2027)*12+new Date().getMonth()))];
  const key=()=>scope?"household-resolutions-2027-v1:"+scope:null;
  const panel=()=>document.getElementById("panelResolutions");
  function make(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
  function add(parent,tag,cls,text){const e=make(tag,cls,text);parent.append(e);return e}
  function button(parent,label,action,cls){const e=add(parent,"button",cls,label);e.type="button";e.onclick=action;return e}
  function section(parent,title){const e=add(parent,"section","card resolution-card");add(e,"h2","",title);return e}
  let status=null, stats={}, lastStatus="Changes save automatically.", storageError=false;
  function tell(text,error=false){lastStatus=text;storageError=error;if(status){status.textContent=text;status.classList.toggle("resolution-error",error)}}
  function persist(){
    if(!scope||!data||blocked){tell("Not saved — your personal tracker is unavailable.",true);return false}
    try{localStorage.setItem(key(),JSON.stringify(data));tell("Saved on this device");return true}
    catch{tell("Could not save on this device. Export a backup before leaving.",true);return false}
  }
  function ensure(){return data.months[current]||(data.months[current]=monthData(data,current))}
  function field(parent,label,value,onChange,opts={}){
    const wrap=add(parent,"label","resolution-field");add(wrap,"span","",label);
    const input=add(wrap,opts.multiline?"textarea":"input");
    if(!opts.multiline)input.type=opts.type||"number";
    if(input.type==="number"){input.min="0";input.step=opts.integer?"1":"0.01";input.max=String(opts.max??999999999);input.inputMode=opts.integer?"numeric":"decimal"}
    if(opts.placeholder)input.placeholder=opts.placeholder;
    if(opts.maxLength)input.maxLength=opts.maxLength;
    input.value=value??"";
    input.oninput=()=>{if(input.type==="number"&&!input.validity.valid){tell("Enter a valid non-negative amount.",true);return}onChange(input.type==="number"?number(input.value,opts.max,opts.integer):input.value);refreshStats();};
    return input;
  }
  function rowFields(parent,pairs,record,getRecord){
    const grid=add(parent,"div","resolution-fields");
    for(const [k,label] of pairs)field(grid,label+" (£)",record[k],v=>{getRecord()[k]=v;persist()});
    return grid;
  }
  function metric(parent,id,label){const e=add(parent,"div","resolution-metric");add(e,"span","muted",label);stats[id]=add(e,"strong","","—")}
  function progress(parent,id,label){const p=add(parent,"progress","resolution-progress");p.max=100;p.value=0;p.setAttribute("aria-label",label);stats[id]=p}
  function line(parent,id){stats[id]=add(parent,"p","notice","")}
  function refreshStats(){
    if(!data||!stats.emergency)return;
    const t=totals(data,current),d=monthData(data,current);
    const set=(id,value)=>{if(stats[id])stats[id].textContent=value};
    set("emergency",money(t.emergency));set("finland",money(d.balances.finland));set("combined",money(t.combined));set("cash",money(t.cashRemaining));
    const priorEmergency=sum(["longTerm","shortTerm","coop","cash"].map(k=>t.prior[k]));
    const change=t.emergency!=null&&priorEmergency!=null?t.emergency-priorEmergency:null;
    set("comparison",priorEmergency==null?"Enter opening balances in Starting balances & backups to compare progress.":"Most recent recorded emergency balances: "+money(priorEmergency)+(change==null?"":" · "+(change>=0?"+":"")+money(change)+" change")+"; Finland: "+money(t.prior.finland)+".");
    set("emergencyNote",t.emergency==null?"Enter all four emergency balances to see your total.":money(t.remaining)+" remaining to £15,000 · "+Math.round(t.emergency/15000*100)+"%");
    stats.emergencyBar.value=t.emergency==null?0:Math.min(100,t.emergency/150);
    set("debt",money(t.debt));set("cleared",money(t.cleared));set("change",t.debtChange==null?"—":money(t.debtChange));
    const pct=t.debt!=null&&data.originalDebt>0?Math.max(0,Math.min(100,(data.originalDebt-t.debt)/data.originalDebt*100)):0;
    stats.debtBar.value=pct;
    set("debtNote",t.payoff==null?"Enter a balance and planned monthly repayment to calculate a payoff estimate.":t.payoff===0?"Credit card cleared!":"Estimated "+t.payoff+" month"+(t.payoff===1?"":"s")+" to clear, assuming no further spending or interest.");
    set("used",t.used+" / 100");set("monthly",String(t.monthly));set("donated",String(t.donated));stats.usedBar.value=Math.min(t.used,100);
    set("usedNote",Math.max(0,100-t.used)+" left to finish · "+t.monthlyDonated+" donated in "+monthName(current));
    set("noSpend",t.spendAchieved+" / "+categories.length+" categories achieved");
    set("groceryNote",money(t.grocerySaved)+" / £200 savings target");stats.groceryBar.value=t.grocerySaved==null?0:Math.min(100,t.grocerySaved/2);
    const contributed=savings.map(([k])=>d.contributions[k]??null);
    set("contributionNote",contributed.every(v=>v===null)?"Enter actual contributions.":money(contributed.reduce((a,b)=>a+(b??0),0))+" recorded of £983 planned"+(contributed.some(v=>v===null)?" (some amounts missing)":""));
    for(const item of t.categoryTotals)set("product:"+item.category,item.monthly+" month · "+item.annual+" year"+(item.donated?" · "+item.donated+" donated":""));
    const paid=d.holidays.map(h=>h.paid),remaining=d.holidays.map(h=>h.remaining);
    set("historyEmergency:"+current,money(t.emergency));set("historyDebt:"+current,money(t.debt));set("historyUsed:"+current,data.months[current]?String(t.monthly):"—");
    set("holidayNote",d.holidays.length?"Paid: "+money(sum(paid))+" · outstanding: "+money(sum(remaining)):"No holiday payments logged this month.");
  }
  function download(){
    if(!data)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
    const a=make("a");a.href=url;a.download="2027-resolutions-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function render(){
    const p=panel();if(!p)return;
    p.replaceChildren();stats={};status=null;
    add(p,"h2","view-title","2027 resolutions");
    add(p,"p","notice","Personal review on the 22nd of each month. Saved on this device for your signed-in account only; not shared or synced. Export a backup before changing devices.");
    if(!scope||!data){add(p,"p","card",blocked?"Saved data could not be read. It has not been overwritten.":"Sign in to open your personal tracker.");return}
    const top=section(p,"Monthly review");
    const monthPicker=add(top,"label","resolution-field");add(monthPicker,"span","","Review month");
    const select=add(monthPicker,"select");for(const m of months){const o=add(select,"option","",monthName(m)+" 2027");o.value=m}select.value=current;select.onchange=()=>{current=select.value;render()};
    status=add(top,"p","notice",lastStatus);status.classList.toggle("resolution-error",storageError);status.setAttribute("role","status");
    if(!Object.values(data.opening).some(x=>x!=null))button(top,"Set your starting balances",()=>{const setup=document.getElementById("resolutionSetup");setup.open=true;setup.scrollIntoView({block:"start"})},"primary");
    const d=monthData(data,current);
    const fin=section(p,"Emergency savings & Finland");
    const metrics=add(fin,"div","resolution-metrics");
    metric(metrics,"emergency","Emergency fund");metric(metrics,"finland","Finland (separate)");metric(metrics,"combined","Combined savings");metric(metrics,"cash","Cash still needed");
    progress(fin,"emergencyBar","Emergency savings progress");line(fin,"emergencyNote");
    rowFields(fin,balances.slice(0,5),d.balances,()=>ensure().balances);
    line(fin,"comparison");
    button(fin,"Copy previous recorded balances",()=>{
      const prior=totals(data,current).prior;
      if(!Object.values(prior).some(x=>x!=null)){tell("Enter your opening balances first.",true);return}
      if(Object.values(monthData(data,current).balances).some(x=>x!=null)&&!confirm("Replace this month's entered balances with the previous recorded amounts?"))return;
      ensure().balances={...prior};persist();render();
    });
    const debt=section(p,"Credit card · scorched earth");
    const dm=add(debt,"div","resolution-metrics");metric(dm,"debt","Outstanding");metric(dm,"cleared","Net balance cleared from original");metric(dm,"change","Net reduction since previous record");
    progress(debt,"debtBar","Credit card payoff progress");line(debt,"debtNote");
    field(debt,"Current balance (£)",d.balances.debt,v=>{ensure().balances.debt=v;persist()});
    const dp=add(debt,"div","resolution-fields");
    field(dp,"Actual repayments this month (£)",d.repayment,v=>{ensure().repayment=v;persist()});
    field(dp,"Planned monthly repayment (£)",d.plannedRepayment,v=>{ensure().plannedRepayment=v;persist()});
    const commit=section(p,"Monthly savings commitments");
    const cg=add(commit,"div","resolution-fields");
    for(const [k,label,target] of savings)field(cg,label+" · "+money(target)+" target (£)",d.contributions[k],v=>{ensure().contributions[k]=v;persist()});
    line(commit,"contributionNote");
    const ns=section(p,"No-spend challenge");add(ns,"p","notice","Essential replacements only after existing supply is exhausted.");
    for(const cat of categories){
      const r=add(ns,"label","resolution-inline");add(r,"span","",cat);
      const sel=add(r,"select");for(const [value,label] of [["","Not reviewed"],["yes","Achieved"],["no","Not achieved"]]){const o=add(sel,"option","",label);o.value=value}sel.value=d.noSpend[cat]||"";sel.onchange=()=>{ensure().noSpend[cat]=sel.value;persist();refreshStats()};
    }
    line(ns,"noSpend");
    field(ns,"No-spend days this month",d.noSpendDays,v=>{ensure().noSpendDays=v;persist()},{integer:true,max:monthDays(current)});
    const destash=section(p,"Cosmetics & fragrance destash");
    const dg=add(destash,"div","resolution-metrics");metric(dg,"used","Finished in 2027");metric(dg,"monthly","Finished this month");metric(dg,"donated","Donated in 2027");
    progress(destash,"usedBar","Annual 100-product target");line(destash,"usedNote");
    add(destash,"p","notice","The 100-product target counts finished products, including candles and diffusers. Donations are tracked separately.");
    const breakdown=add(destash,"div","resolution-breakdown");
    for(const cat of products){const r=add(breakdown,"div","resolution-inline");add(r,"span","",cat);stats["product:"+cat]=add(r,"span","muted","");button(r,"+1",()=>{ensure().items.push({category:cat,kind:"used",qty:1,name:""});persist();render()}).setAttribute("aria-label","Finish one "+cat)}
    const log=add(destash,"details","resolution-log");log.open=true;add(log,"summary","","Log a product");
    const form=add(log,"form","stack");
    const catLabel=add(form,"label","resolution-field");add(catLabel,"span","","Category");const cat=add(catLabel,"select");for(const name of products){const o=add(cat,"option","",name);o.value=name}
    const name=field(form,"Product name (optional)","",()=>{},{type:"text",maxLength:200,placeholder:"e.g. body lotion"});
    const kindLabel=add(form,"label","resolution-field");add(kindLabel,"span","","Outcome");const kind=add(kindLabel,"select");for(const [v,l] of [["used","Used up"],["donated","Donated"]]){const o=add(kind,"option","",l);o.value=v}
    const qty=field(form,"Quantity",1,()=>{},{integer:true,max:1000});qty.min="1";qty.required=true;
    const logButton=add(form,"button","primary","Add to destash log");logButton.type="submit";
    form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;ensure().items.push({category:cat.value,kind:kind.value,qty:number(qty.value,1000,true),name:name.value.trim()});persist();render()};
    const history=add(destash,"details","resolution-log");add(history,"summary","",monthName(current)+" product log ("+d.items.length+" entries)");
    if(!d.items.length)add(history,"p","notice","Nothing logged yet.");
    d.items.forEach((item,i)=>{const r=add(history,"div","resolution-inline");const info=add(r,"div","");add(info,"strong","",item.name||item.category);add(info,"div","notice",item.category+" · "+item.qty+" "+(item.kind==="used"?"used up":"donated"));button(r,"Remove",()=>{if(confirm("Remove this product entry?")){ensure().items.splice(i,1);persist();render()}})});
    const groceries=section(p,"Groceries & meal prep");const gg=add(groceries,"div","resolution-fields");
    field(gg,"Actual grocery spending (£)",d.grocery,v=>{ensure().grocery=v;persist()});field(gg,"Savings compared with normal spend (£)",d.grocerySaved,v=>{ensure().grocerySaved=v;persist()});
    progress(groceries,"groceryBar","Grocery savings progress");line(groceries,"groceryNote");
    for(const habit of habits){const l=add(groceries,"label","resolution-check");const cb=add(l,"input");cb.type="checkbox";cb.checked=!!d.habits[habit];add(l,"span","",habit);cb.onchange=()=>{ensure().habits[habit]=cb.checked;persist()}}
    const hol=section(p,"Holiday payments");line(hol,"holidayNote");
    d.holidays.forEach((h,i)=>{
      const card=add(hol,"div","resolution-holiday");
      field(card,"Holiday / booking",h.name,v=>{ensure().holidays[i].name=v;persist()},{type:"text",maxLength:200});
      const hg=add(card,"div","resolution-fields");
      for(const [k,l] of [["paid","Paid this month (£)"],["remaining","Remaining balance (£)"]])field(hg,l,h[k],v=>{ensure().holidays[i][k]=v;persist()});
      field(card,"Next payment deadline",h.due,v=>{ensure().holidays[i].due=v;persist()},{type:"date"});
      button(card,"Remove booking",()=>{if(confirm("Remove this holiday record?")){ensure().holidays.splice(i,1);persist();render()}})
    });
    button(hol,"+ Add holiday payment",()=>{ensure().holidays.push({name:"",paid:null,remaining:null,due:""});persist();render()},"primary");
    const annual=add(p,"details","card resolution-log");add(annual,"summary","","2027 review history");
    const table=add(annual,"table","resolution-history");
    const head=add(table,"thead");const hr=add(head,"tr");
    for(const title of ["Month","Emergency","Card","Used up"])add(hr,"th","",title);
    const tbody=add(table,"tbody");
    for(const m of months){
      const tr=add(tbody,"tr");const td=add(tr,"td");button(td,monthName(m).slice(0,3),()=>{current=m;render();p.scrollIntoView({block:"start"})});
      const t=totals(data,m);stats["historyEmergency:"+m]=add(tr,"td","",money(t.emergency));stats["historyDebt:"+m]=add(tr,"td","",money(t.debt));stats["historyUsed:"+m]=add(tr,"td","",data.months[m]?String(t.monthly):"—");
    }
    const setup=add(p,"details","card resolution-log");setup.id="resolutionSetup";add(setup,"summary","","Starting balances & backups");
    add(setup,"p","notice","Record your December 2026 starting balances once. They are never published or added to shared household data.");
    rowFields(setup,balances,data.opening,()=>data.opening);
    field(setup,"Original credit card balance (£)",data.originalDebt,v=>{data.originalDebt=v;persist()});
    const code=field(setup,"Paste starting amounts (six balances above, then original card balance, comma-separated)","",()=>{},{type:"text",placeholder:"long-term, short-term, Co-op, cash, Finland, card, original card"});
    button(setup,"Apply starting amounts",()=>{try{const values=parseSetup(code.value);if((Object.values(data.opening).some(x=>x!=null)||data.originalDebt!=null)&&!confirm("Replace existing opening balances?"))return;Object.assign(data,values);persist();render()}catch(e){tell(e.message,true);alert(e.message)}});
    add(setup,"p","notice","Backups contain private financial information. Keep the file somewhere safe.");
    button(setup,"Export personal resolutions backup",download);
    const file=add(setup,"input");file.type="file";file.accept=".json,application/json";file.hidden=true;
    button(setup,"Import personal resolutions backup",()=>file.click());file.onchange=async()=>{
      const active=scope;
      try{const selected=file.files[0];if(!selected)return;if(selected.size>5000000)throw Error("Backup is too large.");const next=normalize(JSON.parse(await selected.text()));if(scope!==active)return;if(!confirm("Replace your personal resolutions records with this backup? This does not change household data."))return;download();data=next;persist();render()}catch(e){tell(e.message,true);alert(e.message)}
    };
    refreshStats();
  }
  function connect(nextScope){
    if(!nextScope)return;
    if(scope===nextScope&&data)return;
    scope=nextScope;data=null;blocked=false;lastStatus="Changes save automatically.";storageError=false;
    try{const raw=localStorage.getItem(key());data=raw?normalize(JSON.parse(raw)):fresh()}
    catch{blocked=true}
    if(panel()&&!panel().hidden)render();
  }
  function disconnect(){scope=null;data=null;blocked=false;status=null;stats={};lastStatus="Changes save automatically.";storageError=false;panel()?.replaceChildren()}
  root.ResolutionsUI={connect,disconnect,render};
})(globalThis);
