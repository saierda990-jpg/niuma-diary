'use strict';
// Open-Meteo current conditions, in °C, km/h and mm. A snowfall also has
// a liquid-equivalent precipitation value, so classify the code first.
function pastureWeather(current){
 const clamp=x=>Math.min(1,Math.max(0,x));
 const code=current?.weather_code??0, temp=current?.temperature_2m;
 const known=Number.isFinite(temp);
 const storm=code>=95, fog=code===45||code===48;
 const flakes=(code>=71&&code<=77)||code===85||code===86;
 const mm=current?.precipitation||0;
 const wet=!flakes&&(mm>0||code>=51&&code<=67||code>=80&&code<=82||storm);
 const rain=wet?clamp(Math.max(.2+mm*.65,storm||code===65||code===82?.86:code===63||code===81?.52:0)):0;
 const snow=flakes?clamp(Math.max(.38+mm*.5,code===75||code===86?.95:code===73?.65:0)):0;
 const cover=clamp(Math.max((current?.cloud_cover??12)/100,code===3?.84:code===2?.4:0,wet||flakes?.93:0,fog?.7:0));
 const wind=Math.min(60,Math.max(0,current?.wind_speed_10m??5));
 const cold=known?clamp((20-temp)/16):0, heat=known?clamp((temp-25)/11):0;
 const frost=known&&!wet&&!flakes?clamp((4-temp)/7):0;
 const sunny=!!current&&!fog&&!rain&&!snow&&cover<.65;
 const label=storm?'雷雨':snow?(snow>.8?'大雪':snow>.5?'中雪':'小雪'):
  rain?(rain>.68?'大雨':rain>.4?'中雨':'小雨'):fog?'雾':cover>.82?'阴':cover>.36?'多云':'晴';
 return {rain,snow,storm,fog,wind,cover,cold,heat,frost,sunny,label,temp};
}
if(typeof module!=='undefined')module.exports=pastureWeather;
