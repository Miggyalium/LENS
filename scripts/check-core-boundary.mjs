import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const ui=readFileSync('web/app.js','utf8');
for(const method of ['tick','homeLabel','avatarState','rankDirectory','circleChange','registration','acceptNotified','acknowledge','createCircle','closeAction','loginEmail','travelMinutes','shareDue','rerouteNeeded'])assert.ok(ui.includes(method),method);
for(const pattern of [/Math\.(asin|atan2)/,/\b20000\b/,/\.sort\(/,/distanceKm\s*\/.*60/])assert.ok(!pattern.test(ui),'Possible duplicated rule: '+pattern);
console.log('PASS adapter boundary smoke check (not a semantic proof)');
