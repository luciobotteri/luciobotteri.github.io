'use strict';
const languages={it:'Italiano',en:'English',fr:'Français',es:'Español',zh:'简体中文',ja:'日本語',ko:'한국어',de:'Deutsch'};
let lang='it';
const words=Object.fromEntries(Object.keys(studioLocales.data.en).map(key=>[
 key,Object.keys(languages).map(code=>studioLocales.data[code]?.[key]||studioLocales.data.en[key])
]));
function tr(key,...args){
 const cell=words[key]?.[Object.keys(languages).indexOf(lang)]||words[key]?.[1];
 if(!cell)throw Error('Missing English source '+key);
 return cell.replace(/@(\d)/g,(_,n)=>args[n]);
}
