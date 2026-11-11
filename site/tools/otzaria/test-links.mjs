// checks the site's real link code (read from kikar.html) against the library:  node site/tools/otzaria/test-links.mjs "<path to seforim.db>"
import fs from 'node:fs'; import {DatabaseSync} from 'node:sqlite';
const src=fs.readFileSync('kikar.html','utf8');
const a=src.indexOf("  var LIB_GEM ="), b=src.indexOf("  function libLetters");
const gem=src.slice(a,b); const fns="";
const bi=src.indexOf("  // ===== exact links into"), be=src.indexOf("  // ===== end of exact links =====");
const block=src.slice(bi,be);
const mod={}; new Function('mod', gem+fns+block+';mod.otzUrl=otzUrl;mod.otzResolve=otzResolve;')(mod);
const cat=JSON.parse(fs.readFileSync('site/pwa/otzaria-catalog.json','utf8'));
const db=new DatabaseSync(process.argv[2],{readOnly:true});
const refs=['ברכות ח ע״א','ברכות דף ח.','ברכות ב:','ברכות לה ע״ב','שבת קכ ע"א','משנה ברכות ב ג','משנה אבות ג א','רמב״ם הלכות יסודי התורה ב ב','רמב״ם, הלכות תלמוד תורה א ג','בראשית א א','בראשית ג ו','שמואל א ב ג','תהילים כג ד','ליקוטי מוהר״ן','ליקוטי מוהר״ן תורה ס','שולחן ערוך אורח חיים רצ ב','ברכות ס ע״א','משנה ברכות ט ט','ספר שלא קיים א ב','הכוזרי א ב','רמב״ם הלכות יסודי התורה יא ב','בראשית נא א'];
for(const r of refs){const u=mod.otzUrl(cat,r);
 if(!u){console.log('FALLBACK  ',r);continue;}
 const m=u.match(/book\/(\d+)\?index=(\d+)/); const b=db.prepare('select title from book where id=?').get(+m[1]);
 const l=db.prepare('select heRef,substr(content,1,45) c from line where bookId=? and lineIndex=?').get(+m[1],+m[2]);
 console.log(r,'=>',u,'|',b?.title,'|',l?.heRef,'|',l?.c);}
