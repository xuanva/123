/* EN/VI switch. index.html = English, vi.html = Vietnamese (built by scripts/build-vi.mjs).
   The choice is kept in localStorage 'xv_lang'. */
(function(){
  var KEY='xv_lang';
  var isVi=document.documentElement.lang==='vi';
  var path=location.pathname;
  var dir=path.replace(/[^/]*$/,''),file=path.slice(dir.length).replace(/\.html$/,'');
  var finder=file==='finder'||file==='tim-cho';   // seat finder: finder.html (EN) ↔ tim-cho.html (VI)
  function url(vi){return dir+(finder?(vi?'tim-cho.html':'finder.html'):(vi?'vi.html':'game'))+location.search+location.hash;}
  var want=null;try{want=localStorage.getItem(KEY);}catch(e){}
  if(want==='vi'&&!isVi){location.replace(url(true));return;}
  if(want==='en'&&isVi){location.replace(url(false));return;}
  function go(){
    try{localStorage.setItem(KEY,isVi?'en':'vi');}catch(e){}
    try{if(typeof persist==='function')persist();}catch(e){}
    try{if(typeof saveLocalPos==='function')saveLocalPos();}catch(e){}
    location.href=url(!isVi);
  }
  var label=isVi?'🌐 EN':'🌐 VI';
  var tip=isVi?'Switch to English':'Chuyển sang tiếng Việt';
  function mk(tag,cls){var b=document.createElement(tag);b.className=cls;b.textContent=label;b.title=tip;b.setAttribute('data-lang-switch','');
    b.addEventListener('click',function(e){e.preventDefault();go();});return b;}
  function inject(){
    var t=document.getElementById('tools');
    if(t&&!t.querySelector('[data-lang-switch]'))t.appendChild(mk('button','btn'));
    var f=document.querySelector('.lgfoot');
    if(f&&!f.querySelector('[data-lang-switch]')){var s=document.createElement('span');s.textContent=' · ';f.appendChild(s);f.appendChild(mk('a',''));}
  }
  function start(){inject();var q=0;new MutationObserver(function(){if(q)return;q=1;setTimeout(function(){q=0;inject();},300);}).observe(document.body,{childList:true,subtree:true});}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
