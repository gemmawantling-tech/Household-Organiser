import {test} from "node:test";
import assert from "node:assert/strict";
import "../resolutions.js";
const M=globalThis.ResolutionsModel;
test("unknown balances remain unknown; recorded zero is valid",()=>{
  const s=M.fresh(),m=M.months[0];
  assert.equal(M.totals(s,m).emergency,null);
  s.months[m]=M.monthData(s,m);
  s.months[m].balances={longTerm:1000,shortTerm:500,coop:0,cash:200,finland:250,debt:0};
  const t=M.totals(s,m);
  assert.equal(t.emergency,1700);assert.equal(t.combined,1950);assert.equal(t.remaining,13300);
  assert.equal(t.cashRemaining,800);assert.equal(t.payoff,0);
});
test("original card and prior record comparisons are separate from payments",()=>{
  const s=M.fresh();Object.assign(s,M.parseSetup("1200,300,50,150,200,800,1000"));
  const m=M.months[0];s.months[m]=M.monthData(s,m);
  Object.assign(s.months[m],{balances:{debt:600},repayment:250,plannedRepayment:250});
  const t=M.totals(s,m);
  assert.equal(t.cleared,400);assert.equal(t.debtChange,200);assert.equal(t.payoff,3);
  assert.equal(M.totals(s,M.months[2]).prior.debt,600);
  assert.throws(()=>M.parseSetup("1,2,3"));
  assert.throws(()=>M.parseSetup("1,2,-3,4,5,6,7"));
});
test("destash counts accumulate without mixing donations; makeup is its own no-spend category",()=>{
  const s=M.fresh(),[jan,feb]=M.months;
  s.months[jan]=M.monthData(s,jan);s.months[feb]=M.monthData(s,feb);
  s.months[jan].items=[{category:"Candles",kind:"used",qty:2},{category:"Makeup",kind:"donated",qty:1}];
  s.months[feb].items=[{category:"Makeup",kind:"used",qty:3}];
  s.months[feb].noSpend.Makeup="yes";
  const t=M.totals(s,feb);
  assert.equal(t.used,5);assert.equal(t.monthly,3);assert.equal(t.donated,1);
  assert.equal(t.spendAchieved,1);assert.ok(M.categories.includes("Makeup"));
  assert.equal(t.categoryTotals.find(x=>x.category==="Makeup").annual,3);
});
test("backup validation sanitizes fields, preserves zero, rejects invalid schema and impossible days",()=>{
  const s=M.fresh();s.months["2027-02"]={balances:{cash:0,debt:-1},noSpendDays:30,items:[{category:"Shower gels",kind:"used",qty:1,name:"<img>"}],noSpend:{Makeup:"yes"},holidays:[{name:"Trip",paid:50,remaining:0,due:"2027-05-01"}]};
  const r=M.normalize(s).months["2027-02"];
  assert.equal(r.balances.cash,0);assert.equal(r.balances.debt,null);assert.equal(r.noSpendDays,null);
  assert.equal(r.noSpend.Makeup,"yes");assert.equal(r.items[0].name,"<img>");assert.equal(r.holidays[0].remaining,0);
  assert.throws(()=>M.normalize({version:2,months:{}}));
});
