// Script que se inyecta en cada web generada para permitir selección de elementos
// Se comunica con el panel de edición via postMessage
const SCRIPT_SELECCION = `
<script id="__comanda_seleccion__">
(function(){
  var hl=null;
  function resaltar(e){
    if(hl)hl.style.outline='';
    hl=e.target;
    hl.style.outline='2px solid #6366f1';
    hl.style.outlineOffset='2px';
  }
  function seleccionar(e){
    e.preventDefault();e.stopPropagation();
    var el=e.target;
    var node=el;var seccion='página';
    while(node&&node!==document.body){
      var t=node.tagName;
      if(t==='SECTION'||t==='NAV'||t==='FOOTER'||t==='HEADER'||t==='MAIN'||t==='ARTICLE'){
        seccion=node.id||node.getAttribute('data-section')||t.toLowerCase();break;
      }
      node=node.parentElement;
    }
    window.parent.postMessage({
      type:'ELEMENT_SELECTED',
      element:{
        tag:el.tagName.toLowerCase(),
        texto:(el.innerText||'').replace(/\\s+/g,' ').trim().slice(0,120),
        seccion:seccion,
        id:el.id||'',
        clases:Array.from(el.classList).slice(0,3).join(' ')
      }
    },'*');
    desactivar();
  }
  function activar(){
    document.body.style.cursor='crosshair';
    document.addEventListener('mouseover',resaltar);
    document.addEventListener('click',seleccionar,true);
  }
  function desactivar(){
    document.body.style.cursor='';
    document.removeEventListener('mouseover',resaltar);
    document.removeEventListener('click',seleccionar,true);
    if(hl){hl.style.outline='';hl=null;}
  }
  window.addEventListener('message',function(e){
    if(!e.data)return;
    if(e.data.type==='ENABLE_SELECTION')activar();
    if(e.data.type==='DISABLE_SELECTION')desactivar();
  });
})();
</script>`

export function inyectarScriptSeleccion(html: string): string {
  if (html.includes('__comanda_seleccion__')) return html
  return html.replace(/<\/body>/i, SCRIPT_SELECCION + '\n</body>')
}
