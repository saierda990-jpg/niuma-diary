'use strict';
const assert=require('node:assert/strict');
const weather=require('../Resources/weather.js');
const at=(weather_code,temperature_2m,precipitation=0,cloud_cover=5,wind_speed_10m=3)=>
 weather({weather_code,temperature_2m,precipitation,cloud_cover,wind_speed_10m});
for(const code of [71,73,75,77,85,86]){
 const s=at(code,-3,1);
 assert(s.snow>0&&!s.rain&&!s.sunny&&!s.frost);
}
for(const code of [51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99]){
 const s=at(code,12);
 assert(s.rain>0&&!s.snow&&!s.sunny);
}
assert(at(95,26).storm&&at(45,15).fog&&at(48,-1).fog);
assert(at(3,14.4,0,88,20).cold>0&&!at(3,14.4,0,88,20).sunny);
assert(at(0,35).heat>at(0,29).heat&&at(0,32).sunny);
assert(at(0,-2).frost>0&&!at(0,0,.1).frost);
assert(at(0,22).cold===0&&at(0,22).heat===0);
assert(!weather(null).sunny&&!weather(null).heat&&!weather(null).cold&&!weather(null).frost);
console.log('PASS precipitation types, temperature, cloud, fog, storm and offline fallback');
