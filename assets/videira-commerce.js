/* The Shopify cart, not an advertised percentage, determines the shopper's savings. */
(()=>{
 const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n/100);
 const update=cart=>{if(!cart||!Number.isFinite(Number(cart.item_count)))return;document.querySelectorAll('[data-case-progress]').forEach(box=>{
  const count=Math.max(0,Number(cart.item_count)),threshold=Math.max(1,Number(box.dataset.threshold)||6),missing=Math.max(0,threshold-count),saving=Math.max(0,Number(cart.total_discount)||0);
  box.querySelector('[data-case-count]').textContent=count+' '+(count===1?'garrafa':'garrafas')+' no carrinho';
  box.querySelector('[data-case-message]').textContent=missing?'Faltam '+missing+' '+(missing===1?'garrafa':'garrafas')+' para atingir a quantidade da promoção.':saving?'Confira o desconto aplicado no resumo do pedido.':'Quantidade atingida. O desconto elegível será confirmado no resumo do pedido.';
  box.querySelector('[data-case-meter]').value=Math.min(count,threshold);const result=box.querySelector('[data-case-saving]');result.hidden=saving<=0;if(saving>0)result.querySelector('strong').textContent=money(saving);
 });};
 let refresh;
 const sync=()=>{if(refresh)return refresh;refresh=fetch((window.Shopify?.routes?.root||'/')+'cart.js',{credentials:'same-origin',headers:{Accept:'application/json'}}).then(r=>r.ok?r.json():null).then(update).catch(()=>{}).finally(()=>refresh=null);return refresh;};
 const init=scope=>{const data=scope.querySelector('[data-case-cart]');if(data)try{update(JSON.parse(data.textContent));}catch{}};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>init(document));else init(document);
 document.addEventListener('videira:cart-updated',e=>e.detail?.cart?update(e.detail.cart):sync());
 document.addEventListener('shopify:section:load',e=>init(e.target));document.addEventListener('visibilitychange',()=>{if(!document.hidden&&document.querySelector('[data-case-progress]'))sync();});window.addEventListener('pageshow',e=>{if(e.persisted&&document.querySelector('[data-case-progress]'))sync();});
})();
