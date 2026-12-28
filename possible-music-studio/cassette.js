'use strict';
// Fixed inks on the physical shell, unaffected by Studio's theme.
const tapeArt=(()=>{
const ns='http://www.w3.org/2000/svg';
const designs=[
 "<div class=\"housing\" data-ink=\"#282d37\" data-paper=\"#f4ebd8\">\n<svg viewBox=\"0 0 360 206\">\n<rect x=\"15\" y=\"13\" width=\"330\" height=\"48\" rx=\"4\" fill=\"#f4ebd8\"/>\n<path d=\"M15 56H345V62H15Z\" fill=\"#fa955c\"/>\n<g fill=\"#282d37\"><g class=\"mark\" transform=\"translate(27 24) scale(.063)\"/>\n<text x=\"54\" y=\"40\" class=\"serif\" font-size=\"18\">Studio tape</text>\n<text x=\"332\" y=\"40\" font-weight=\"700\" font-size=\"14\" text-anchor=\"end\">10 s</text></g>\n</svg></div>",
 "<div class=\"housing\">\n<svg viewBox=\"0 0 360 206\" fill=\"#232933\">\n<rect x=\"15\" y=\"14\" width=\"330\" height=\"46\" rx=\"4\" fill=\"#f6efdf\"/>\n<path d=\"M15 57H345V61H15Z\" fill=\"#f3955a\"/>\n<g class=\"mark\" transform=\"translate(31 25) scale(.065)\"/>\n<text x=\"180\" y=\"42\" class=\"serif\" font-size=\"19\" text-anchor=\"middle\">Studio tape</text>\n<text x=\"329\" y=\"41\" class=\"mono\" font-size=\"14\" font-weight=\"600\" text-anchor=\"end\">10 s</text>\n</svg></div>",
 "<div class=\"housing\">\n<svg viewBox=\"0 0 360 206\" fill=\"#292e36\">\n<rect x=\"16\" y=\"14\" width=\"328\" height=\"45\" rx=\"4\" fill=\"#f3ecd9\"/>\n<path d=\"M61 14V59\" stroke=\"#f08a4d\" stroke-width=\"4\"/>\n<g class=\"mark\" transform=\"translate(27 26) scale(.065)\"/>\n<text x=\"76\" y=\"42\" font-size=\"16\" font-weight=\"600\" letter-spacing=\"-.5\">Studio tape</text>\n<text x=\"330\" y=\"42\" text-anchor=\"end\" class=\"mono\" font-size=\"14\">10 s</text>\n</svg></div>",
 "<div class=\"housing\" data-case=\"#1e2329\" data-well=\"#11161b\" data-lip=\"#343940\" data-tick=\"#fd853c\">\n<svg viewBox=\"0 0 360 206\" fill=\"#eeebde\">\n<g class=\"mark\" transform=\"translate(17 22) scale(.073)\"/>\n<text x=\"52\" y=\"39\" font-size=\"15\" letter-spacing=\"1.7\" font-weight=\"700\">STUDIO TAPE</text>\n<path d=\"M21 54H339\" stroke=\"#ffc195\" stroke-width=\"1\"/>\n<rect x=\"269\" y=\"15\" width=\"70\" height=\"39\" fill=\"#ff8b46\"/>\n<text x=\"304\" y=\"41\" font-size=\"20\" text-anchor=\"middle\" class=\"mono\" font-weight=\"700\" fill=\"#191f27\">10 s</text>\n</svg></div>",
 "<div class=\"housing\" data-case=\"#eee9dc\" data-edge=\"#bdb9ac\" data-lip=\"#cdc9bc\" data-well=\"#454947\" data-tick=\"#fff4db\" data-rim=\"#dcd6c8\">\n<svg viewBox=\"0 0 360 206\" fill=\"#2b322e\">\n<g class=\"mark\" transform=\"translate(18 19) scale(.075)\"/>\n<text x=\"51\" y=\"39\" font-weight=\"700\" font-size=\"18\" letter-spacing=\"-.7\">Studio tape</text>\n<text x=\"336\" y=\"39\" text-anchor=\"end\" font-size=\"16\" class=\"mono\">10 s</text>\n<path d=\"M22 54H338\" stroke=\"#84877c\"/>\n<path d=\"M22 54H102\" stroke=\"#cf4928\" stroke-width=\"4\"/>\n</svg></div>",
 "<div class=\"housing\" data-case=\"#192431\" data-lip=\"#384353\" data-rim=\"#606578\" data-well=\"#101620\">\n<svg viewBox=\"0 0 360 206\" fill=\"#fff1d2\">\n<g class=\"mark\" transform=\"translate(17 20) scale(.075)\"/>\n<text x=\"51\" y=\"40\" font-size=\"18\" font-weight=\"700\" font-style=\"italic\" letter-spacing=\"-.6\">Studio tape</text>\n<text x=\"337\" y=\"40\" text-anchor=\"end\" class=\"mono\" font-size=\"15\">10 s</text>\n<g transform=\"translate(10 53)\"><path d=\"M0 0H340V6H0Z\" fill=\"#f8cc6d\"/><path d=\"M0 6H340V12H0Z\" fill=\"#fa814d\"/><path d=\"M0 12H340V18H0Z\" fill=\"#db495e\"/></g>\n</svg></div>",
 "<div class=\"housing\" data-case=\"#f4bd40\" data-edge=\"#ae761d\" data-well=\"#212120\" data-lip=\"#dc9d32\" data-rim=\"#242321\" data-tick=\"#f4bd40\">\n<svg viewBox=\"0 0 360 206\" fill=\"#222221\">\n<path d=\"M10 11H80L120 65H10Z\"/>\n<g fill=\"#f4bd40\" class=\"mark\" transform=\"translate(23 24) scale(.087)\"/>\n<text x=\"132\" y=\"45\" font-weight=\"800\" font-size=\"20\" letter-spacing=\"-1\">Studio tape</text>\n<text x=\"338\" y=\"46\" text-anchor=\"end\" font-size=\"30\" font-weight=\"900\" letter-spacing=\"-2\">10<tspan font-size=\"17\"> s</tspan></text>\n</svg></div>",
 "<div class=\"housing\" data-case=\"#234c52\" data-edge=\"#122d35\" data-well=\"#102f35\" data-lip=\"#40666a\" data-rim=\"#83aea8\" data-tick=\"#ace6cb\" data-glass=\"1\">\n<svg viewBox=\"0 0 360 206\" fill=\"#d3f5e5\">\n<g stroke=\"#82bbb0\" stroke-width=\"1.4\" fill=\"none\" opacity=\".55\"><path d=\"M15 92V17H151L170 36H226L246 16H343V102M26 104V55H333V123M33 176H327\"/><circle cx=\"84\" cy=\"117\" r=\"63\"/><circle cx=\"276\" cy=\"117\" r=\"63\"/></g>\n<path d=\"M46 8H122L53 198H11V105Z M136 8H150L81 198H67Z\" fill=\"#d8ffef\" opacity=\".09\"/>\n<rect x=\"17\" y=\"17\" width=\"326\" height=\"38\" rx=\"4\" fill=\"#173c43\"/>\n<g class=\"mark\" transform=\"translate(27 25) scale(.067)\"/>\n<text x=\"56\" y=\"41\" font-size=\"15\" font-weight=\"600\" letter-spacing=\"2\">STUDIO TAPE</text>\n<text x=\"331\" y=\"42\" text-anchor=\"end\" class=\"mono\" font-size=\"16\">10 s</text>\n</svg></div>",
 "<div class=\"housing\" data-case=\"#2a2542\" data-edge=\"#17122e\" data-lip=\"#4e4364\" data-well=\"#19172e\" data-rim=\"#75658b\" data-tick=\"#ffbb99\">\n<svg viewBox=\"0 0 360 206\" fill=\"#ffe2c6\">\n<defs><linearGradient id=\"pmSky9\" x2=\"0\" y2=\"1\"><stop stop-color=\"#f9b37c\"/><stop offset=\"1\" stop-color=\"#eb6993\"/></linearGradient></defs>\n<path d=\"M185 66a48 48 0 0 1 96 0Z\" fill=\"url(#pmSky9)\"/>\n<path d=\"M177 43H285M177 50H285M177 57H285M177 64H285\" stroke=\"#2a2542\" stroke-width=\"2.5\"/>\n<path d=\"M12 67H348\" stroke=\"#db7395\" stroke-width=\"2\"/>\n<g class=\"mark\" transform=\"translate(16 28) scale(.07)\"/>\n<text x=\"47\" y=\"46\" class=\"serif\" font-size=\"18\">Studio tape</text>\n<text x=\"339\" y=\"45\" class=\"mono\" font-size=\"15\" text-anchor=\"end\">10 s</text>\n</svg></div>",
 "<div class=\"housing\" data-case=\"#344fdd\" data-edge=\"#22349f\" data-lip=\"#273ca7\" data-well=\"#141c4e\" data-rim=\"#8596ff\" data-tick=\"#d9e3ff\">\n<svg viewBox=\"0 0 360 206\" fill=\"#f4f1dc\">\n<g class=\"mark\" transform=\"translate(15 19) scale(.08)\"/>\n<text x=\"48\" y=\"40\" font-weight=\"700\" font-size=\"16\" letter-spacing=\"-.4\">Studio tape</text>\n\n<text x=\"338\" y=\"40\" text-anchor=\"end\" font-size=\"16\" class=\"mono\">10 s</text>\n</svg></div>"
];
function add(parent,name,attrs){
 const o=document.createElementNS(ns,name)
 for(const [k,v] of Object.entries(attrs))o.setAttribute(k,v)
 parent.appendChild(o);return o
}
const cache=[];
return index=>{
 if(!cache[index]){
 const template=document.createElement('template');template.innerHTML=designs[index];
 const box=template.content.firstElementChild;
 const svg=box.firstElementChild,mark=svg.querySelector('.mark'),d=box.dataset
 const shell=add(svg,'rect',{x:2,y:2,width:356,height:202,rx:14,fill:d.case||'#282f3a',stroke:d.edge||'#454c59','stroke-width':4})
 svg.prepend(shell)
 add(svg,'rect',{x:6,y:6,width:348,height:194,rx:10,fill:'none',stroke:d.edge||'#131923',opacity:.68,'stroke-width':1.5})
 for(const [x,y,h] of [[68,6,308],[122,150,164],[176,176,138],[230,224,90]])add(mark,'rect',{x,y,width:32,height:h,rx:16})
 add(mark,'path',{d:'M122 20a54 54 0 1 1 0 92Z'})
 const rim=d.rim||'#69707a'
 add(svg,'rect',{x:32,y:69,width:296,height:96,rx:48,fill:d.well||'#10141c',stroke:rim,'stroke-width':1.8})
 for(let i=0;i<11;i++){
 const x=140+8*i,l=i%5?4.5:8
 add(svg,'path',{d:'M'+x+' '+(117-l)+'v'+2*l,stroke:d.tick||'#b9bdbe','stroke-width':i%5?1:2})
 }
 for(const x of [84,276]){
 add(svg,'circle',{cx:x,cy:117,r:45,fill:rim,opacity:d.glass?.4:1})
 const wheel=add(svg,'g',{transform:'translate('+x+' 117)'})
 const tape=add(wheel,'g',{})
 add(tape,'circle',{r:44,fill:d.glass?'#15252b':'#30251f'})
 for(let r=20;r<44;r+=2)add(tape,'circle',{r,stroke:'#090b0f','stroke-width':.85,opacity:.55,fill:'none'})
 const hub=add(wheel,'g',{})
 add(hub,'circle',{r:19,fill:'#dbd9cc',stroke:'#151a20','stroke-width':1.5})
 add(hub,'circle',{r:13,fill:'#171a21'})
 for(let j=0;j<6;j++)add(hub,'rect',{x:-2.7,y:-16,width:5.4,height:8,rx:1,transform:'rotate('+j*60+')',fill:j===0?'#e68449':'#e7e4da'})
 add(hub,'circle',{r:5.5,stroke:'#878888','stroke-width':1.4,fill:'#151822'})
 tape.setAttribute('class','spool');hub.setAttribute('class','hub');if(x>180)tape.setAttribute('transform','scale(.447)')
 }
 add(svg,'path',{d:'M55 201L71 178H289L305 201Z',fill:d.lip||'#414a58'})
 for(const x of [98,148,212,262])add(svg,'circle',{cx:x,cy:191,r:x===98||x===262?4:5,fill:'#131920'})
  cache[index]=box.outerHTML;
 }
 return cache[index];
};
})();
