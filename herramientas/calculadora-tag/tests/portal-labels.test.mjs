import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {portalNumbering,mapPointKey,avoMapPoints,mapState} from "../js/portal-labels.mjs";
const catalog=JSON.parse(readFileSync(new URL("../data/portal-geo-catalog.json",import.meta.url)));
const matrix=JSON.parse(readFileSync(new URL("../data/tariff-estimates.json",import.meta.url))).matrixRecords["avo-i"];
test("location numbers unique and stable when routes or catalog order change",()=>{const a=portalNumbering(catalog.points,matrix),b=portalNumbering([...catalog.points].reverse(),matrix);assert.equal(a.size,new Set(a.values()).size);for(const p of catalog.points)assert.equal(a.get(p.id),b.get(p.id));assert.equal(portalNumbering().get(catalog.points[0].id),a.get(catalog.points[0].id));});
test("AVO entry and fixed charge use one physical label regardless of exit or passage distance",()=>{const a=portalNumbering(catalog.points,matrix);const entry=avoMapPoints(matrix).find(p=>p.code==="P101");assert.ok(entry);assert.equal(mapPointKey({code:"P101 → P109",matrixRecordId:"a"}),entry.id);assert.equal(mapPointKey({code:"P101 → P103",matrixRecordId:"b"}),entry.id);assert.ok(a.get(entry.id));assert.equal(mapPointKey({code:"P110",matrixRecordId:"fixed"}),"avo:P110");});
test("marker colors reflect all matching passages without changing the number",()=>{const c=[{key:"outbound"},{key:"return"}];assert.equal(mapState([],new Map()),"other-portal");assert.equal(mapState(c,new Map([["outbound",{include:true}],["return",{include:true}]])),"chosen");assert.equal(mapState(c,new Map([["outbound",{include:true}],["return",{include:false}]])),"review-portal");});
