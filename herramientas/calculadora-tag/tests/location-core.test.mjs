import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {interpretLocation,parseCoordinates,decodePlusCode,recoverPlusCode,searchQueries,postalArea} from "../js/location-core.mjs";
import {offsetRoutePixels,routeArrows} from "../js/route-visuals.mjs";
const postal=JSON.parse(readFileSync(new URL("../data/chile-postal-areas.json",import.meta.url)));
test("decimal and DMS coordinates, with Chilean decimal commas and bounds",()=>{
 assert.deepEqual(parseCoordinates("-33.45, -70.66").coordinates,[-70.66,-33.45]);
 assert.deepEqual(parseCoordinates("-33,45; -70,66").coordinates,[-70.66,-33.45]);
 assert.deepEqual(parseCoordinates("33°27'0\"S 70°39'36\"O").coordinates.map(n=>Number(n.toFixed(2))),[-70.66,-33.45]);
 assert.equal(interpretLocation("91,203").kind,"invalidCoordinates");
 assert.equal(interpretLocation("7500000").kind,"postal");
});
test("public OLC examples and nearest locality recovery",()=>{
 const full=decodePlusCode("8FVC9G8F+6W");
 assert.ok(Math.abs(full.coordinates[1]-47.3655625)<.0000001);
 assert.ok(Math.abs(full.coordinates[0]-8.5248125)<.0000001);
 const recovered=recoverPlusCode("9G8F+6W",47.37,8.53);
 assert.ok(Math.abs(recovered.coordinates[1]-full.coordinates[1])<.0000001);
 assert.ok(Math.abs(recovered.coordinates[0]-full.coordinates[0])<.0000001);
 assert.equal(interpretLocation("9G8F+6W, Santiago").locality,"Santiago");
 assert.equal(interpretLocation("9G8F+6W").kind,"shortPlusNeedsLocality");
 assert.equal(interpretLocation("ZZZZZZZZ+ZZ").kind,"invalidPlus");
 assert.equal(interpretLocation("56RM0000+").kind,"plusFull");
});
test("Google place links use actual place coordinates, not the camera center",()=>{
 const place=interpretLocation("https://www.google.com/maps/place/Foo/@-33.4,-70.6,15z/data=!3d-33.45!4d-70.66");
 assert.deepEqual(place.coordinates,[-70.66,-33.45]);
 assert.deepEqual(interpretLocation("https://www.google.com/maps/search/?api=1&query=-33.45%2C-70.66").coordinates,[-70.66,-33.45]);
 assert.equal(interpretLocation("https://maps.app.goo.gl/ABC").kind,"shortLink");
 assert.equal(interpretLocation("https://www.google.com/maps/dir/A/B").kind,"unsupportedLink");
 assert.equal(interpretLocation("https://www.google.com/maps/place/Plaza+de+Armas,+Santiago/@-33.4,-70.6,17z").query,"Plaza de Armas, Santiago");
 assert.deepEqual(interpretLocation("https://www.openstreetmap.org/?mlat=-33.45&mlon=-70.66").coordinates,[-70.66,-33.45]);
});
test("postal approximation uses regional prefix and address normalization retains street",()=>{
 assert.equal(postal.locations.length,346);
 assert.equal(postalArea(postal,"7501234").name,"Providencia");
 assert.equal(postalArea(postal,"0001234"),null);
 assert.ok(searchQueries("Av. Providencia 1234, 7500000 Providencia, Región Metropolitana, Chile").some(s=>/Avenida Providencia 1234/.test(s)&&!s.includes("7500000")));
});
test("opposite journeys separate to each direction and arrows point correctly",()=>{
 const a=[[0,0],[100,0],[200,0]],b=[...a].reverse();
 assert.deepEqual(offsetRoutePixels(a,6),[[0,6],[100,6],[200,6]]);
 assert.deepEqual(offsetRoutePixels(b,6),[[200,-6],[100,-6],[0,-6]]);
 assert.equal(routeArrows(a)[0].angle,0);
 assert.equal(Math.abs(routeArrows(b)[0].angle),180);
 assert.ok(offsetRoutePixels([[0,0],[0,0],[100,0],[100,100]],6).flat().every(Number.isFinite));
 assert.deepEqual(a,[[0,0],[100,0],[200,0]]);
});
