import test from "node:test";
import assert from "node:assert/strict";
import { dayType, quotePass, quoteRoute, optimizeDeparture } from "../js/engine.mjs";

// Datos sintéticos, NO utilizables para cobros reales.
const calendar = {
  validFrom: "2026-01-01", validTo: "2027-12-31",
  holidays: ["2026-12-25", "2027-01-01"]
};
const rates = {
  "1": { TBFP: 10000, TBP: 20000, TS: 30000 },
  "2": { TBFP: 20000, TBP: 40000, TS: 60000 },
  "4": { TBFP: 10000, TBP: 20000, TS: 30000 }
};
const portal = {
  id: "fixture-a", name: "Pórtico A (sintético)", type: "fixed_pass",
  tariffPeriods: [{
    validFrom: "2026-01-01", validTo: "2026-12-31",
    source: "fixture-test", rates, defaultBand: "TBFP",
    dayAliases: {holiday:"sunday"},
    schedule: [
      {days:["weekday"], start:"07:00", end:"08:00", band:"TBP"},
      {days:["weekday"], start:"08:00", end:"09:00", band:"TS"},
      {days:["saturday"], start:"10:00", end:"11:00", band:"TBP"}
    ]
  }]
};
const portalB = {...portal, id:"fixture-b"};
const quote = (time, category="1", p=portal) => quotePass(p,time,category,calendar);
test("límite inicial y final de franjas, sábado y domingo", () => {
  assert.equal(quote("2026-12-24T06:59").band,"TBFP");
  assert.equal(quote("2026-12-24T07:00").band,"TBP");
  assert.equal(quote("2026-12-24T07:59").band,"TBP");
  assert.equal(quote("2026-12-24T08:00").band,"TS");
  assert.equal(quote("2026-12-24T09:00").band,"TBFP");
  assert.equal(quote("2026-12-26T10:00").band,"TBP");
  assert.equal(quote("2026-12-27T10:00").band,"TBFP");
});
test("feriado prevalece sobre día laboral; categoría no se infiere", () => {
  assert.equal(dayType("2026-12-25",calendar),"holiday");
  assert.equal(quote("2026-12-25T08:00").band,"TBFP");
  assert.equal(quote("2026-12-24T08:00","2").amountHundredths,60000);
  assert.throws(()=>quote("2026-12-24T08:00","3"),/Importe no disponible/);
});
test("total por ruta usa hora estimada de cada pórtico y conserva decimales", () => {
  const p = {...portalB, tariffPeriods:[{...portalB.tariffPeriods[0],rates:{"1":{TBFP:12345,TBP:23456,TS:34567}}}]};
  const result = quoteRoute({
    portals:[portal,p], route:[{portalId:portal.id,offsetMinutes:5},{portalId:p.id,offsetMinutes:15}],
    departureCivil:"2026-12-24T06:50",category:"1",calendar
  });
  assert.equal(result.totalHundredths,33456);
  assert.equal(result.passes[1].crossingCivil,"2026-12-24T07:05");
  assert.equal(result.passes[1].band,"TBP");
});
test("un mismo pórtico se puede cobrar dos veces",()=>{
  const r=quoteRoute({portals:[portal],route:[{portalId:portal.id,offsetMinutes:0},{portalId:portal.id,offsetMinutes:30}],departureCivil:"2026-12-24T07:00",category:"1",calendar});
  assert.equal(r.totalHundredths,40000);
});
test("optimización considera todos los pórticos, empates y extremo final", () => {
  const result=optimizeDeparture({
    portals:[portal,portalB],route:[{portalId:portal.id,offsetMinutes:5},{portalId:portalB.id,offsetMinutes:20}],
    category:"1",calendar,earliestCivil:"2026-12-24T06:30",latestCivil:"2026-12-24T08:57",stepMinutes:5
  });
  assert.equal(result.complete,true);
  assert.equal(result.minimumHundredths,20000);
  assert.equal(result.bestDepartures[0].departureCivil,"2026-12-24T06:30");
  assert.equal(result.candidates.at(-1).departureCivil,"2026-12-24T08:57");
  assert.ok(result.bestDepartures.length>1);
});
test("cambio de fecha y tarifas anuales", () => {
  const p={...portal,tariffPeriods:[...portal.tariffPeriods,{...portal.tariffPeriods[0],validFrom:"2027-01-01",validTo:"2027-12-31",rates:{"1":{TBFP:12500,TBP:25000,TS:37500}}}]};
  const r=quoteRoute({portals:[p],route:[{portalId:p.id,offsetMinutes:0},{portalId:p.id,offsetMinutes:10}], departureCivil:"2026-12-31T23:55",category:"1",calendar});
  assert.equal(r.passes[1].crossingCivil,"2027-01-01T00:05");
  assert.equal(r.totalHundredths,22500);
});
test("falta de cobertura no genera tarifa cero ni óptimo definitivo", () => {
  assert.throws(()=>quote("2027-01-01T00:00"),/inexistente o ambigua/);
  const result=optimizeDeparture({portals:[portal],route:[{portalId:portal.id,offsetMinutes:5}],category:"1",calendar,earliestCivil:"2026-12-31T23:50",latestCivil:"2027-01-01T00:05"});
  assert.equal(result.complete,false);
  assert.equal(result.unavailable.length,3);
  assert.equal(result.minimumHundredths,10000);
});
test("validación: datos faltantes, intervalos ambiguos, calendario y ruta", () => {
  assert.throws(()=>quote("2026-02-30T08:00"),/Fecha inválida/);
  assert.throws(()=>quotePass({...portal,type:"distance_based"},"2026-12-24T08:00","1",calendar),/no soportado/);
  assert.throws(()=>quotePass(portal,"2026-12-24T08:00","1",{validFrom:"2027-01-01",validTo:"2027-12-31",holidays:[]}),/sin cobertura/);
  const p={...portal,tariffPeriods:[{...portal.tariffPeriods[0],schedule:[...portal.tariffPeriods[0].schedule,{days:["weekday"],start:"08:00",end:"08:30",band:"TBP"}]}]};
  assert.throws(()=>quote("2026-12-24T08:00","1",p),/superpuestas/);
  assert.throws(()=>quoteRoute({portals:[portal],route:[{portalId:portal.id,offsetMinutes:10},{portalId:portal.id,offsetMinutes:5}],departureCivil:"2026-12-24T08:00",category:"1",calendar}),/orden cronológico/);
});
