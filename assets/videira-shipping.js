/* Quote an isolated Storefront cart. The shopper's Ajax cart is never changed. */
(()=>{
 const initialize=(scope=document)=>scope.querySelectorAll('[data-shipping-quote],[data-cart-shipping]').forEach(root=>{
 if(root.dataset.shippingReady)return;root.dataset.shippingReady='true';
 const cartQuote=root.hasAttribute('data-cart-shipping');
 const form=root.querySelector('form'),cep=form.elements.cep,button=form.querySelector('button'),status=root.querySelector('[data-shipping-status],[data-cart-shipping-status]'),list=root.querySelector('[data-shipping-options],[data-cart-shipping-options]'),product=document.querySelector('#videira-product-form');if(!product&&!cartQuote)return;
 let variantAvailability=[];try{variantAvailability=JSON.parse(document.querySelector('[data-product-variants]')?.textContent||'[]');}catch{}const addresses=new Map(),cache=new Map();let current=0,controller;
 const request=async(url,options={})=>{const response=await fetch(url,{credentials:'omit',...options,signal:controller.signal});if(!response.ok)throw Error('network');return response;};
 // Shopify streams live carrier rates in a multipart GraphQL response.
 const graphql=async(query,variables)=>{const r=await request(root.dataset.api,{method:'POST',headers:{'Content-Type':'application/json','Accept':'multipart/mixed; deferSpec=20220824, application/json'},body:JSON.stringify({query,variables})});const text=await r.text(),type=r.headers.get('content-type')||'';let parts=[];
  if(type.includes('multipart/mixed')){const boundary=type.match(/boundary="?([^;"\s]+)/)?.[1];if(!boundary)throw Error('network');for(const segment of text.split('--'+boundary)){const start=segment.indexOf('{'),end=segment.lastIndexOf('}');if(start>=0&&end>start)parts.push(JSON.parse(segment.slice(start,end+1)));}}else parts=[JSON.parse(text)];
  if(!parts.length||parts.some(p=>p.errors?.length||p.incremental?.some(i=>i.errors?.length)))throw Error('network');return parts;
 };
 const context=async()=>{if(cartQuote){const response=await fetch((window.Shopify?.routes?.root||'/')+'cart.js',{credentials:'same-origin',headers:{Accept:'application/json'}});if(!response.ok)throw Error('network');const cart=await response.json();const lines=cart.items.map(i=>({merchandiseId:'gid://shopify/ProductVariant/'+i.variant_id,quantity:i.quantity}));return {lines,quantity:cart.item_count,signature:JSON.stringify(lines)};}const variant=product.querySelector('[name=id]')?.value,quantity=Number(product.querySelector('[name=quantity]')?.value||1);return {variant,quantity,lines:[{merchandiseId:'gid://shopify/ProductVariant/'+variant,quantity}],signature:variant+'|'+quantity};};
 const reset=()=>{current++;controller?.abort();list.replaceChildren();status.textContent='Quantidade ou opção alterada. Calcule novamente para atualizar o frete.';button.disabled=false;root.removeAttribute('aria-busy');};
 product?.addEventListener('change',e=>{if(e.target.matches('[name=id],[name=quantity]')&&status.textContent)reset();});
 product?.addEventListener('click',e=>{if(e.target.closest('[data-quantity-step]')&&status.textContent)reset();});
 cep.addEventListener('input',()=>{const s=cep.value.replace(/\D/g,'').slice(0,8);cep.value=s.length>5?s.slice(0,5)+'-'+s.slice(5):s;cep.setCustomValidity('');if(status.textContent){current++;controller?.abort();list.replaceChildren();status.textContent='';button.disabled=false;root.removeAttribute('aria-busy');}});
 form.addEventListener('submit',async event=>{event.preventDefault();const zip=cep.value.replace(/\D/g,'');let selection;try{selection=await context();}catch{list.replaceChildren();status.textContent='Não foi possível consultar o carrinho. Atualize a página e tente novamente.';return;}if(!/^\d{8}$/.test(zip)||/^(\d)\1{7}$/.test(zip)){cep.setCustomValidity('Informe um CEP válido com oito números.');cep.reportValidity();return;}if(!selection.lines.length||!Number.isInteger(selection.quantity)||selection.quantity<1||(!cartQuote&&!product.querySelector('[name=quantity]').checkValidity())){status.textContent=cartQuote?'Seu carrinho está vazio. Adicione vinhos para calcular a entrega.':'Selecione uma opção e uma quantidade válida do vinho.';return;}
  if(!cartQuote&&variantAvailability.find(v=>String(v.id)===selection.variant)?.available===false){status.textContent='Esta opção está indisponível. Selecione outra opção do vinho.';return;}const version=++current;controller?.abort();controller=new AbortController();const activeController=controller;const timeout=setTimeout(()=>activeController.abort(),25000);button.disabled=true;root.setAttribute('aria-busy','true');status.textContent='Consultando as opções de entrega…';list.replaceChildren();
  try{let address=addresses.get(zip);if(!address){const data=await (await request('https://viacep.com.br/ws/'+zip+'/json/')).json();if(data.erro||!data.uf||!data.localidade)throw Error('cep');address={zip,countryCode:'BR',provinceCode:data.uf,city:data.localidade,...(data.logradouro?{address1:data.logradouro}:{})};addresses.set(zip,address);}
   if(version!==current)return;const key=zip+'|'+selection.signature;let rates=cache.get(key);
   if(!rates||Date.now()-rates.time>120000){const query='mutation($input:CartInput!){cartCreate(input:$input){cart{id lines(first:250){nodes{quantity merchandise{... on ProductVariant{id}}}}} userErrors{message}}}';const parts=await graphql(query,{input:{lines:selection.lines,buyerIdentity:{countryCode:'BR'},delivery:{addresses:[{address:{deliveryAddress:address},selected:true,oneTimeUse:true}]}}});const creation=parts[0].data?.cartCreate;if(creation?.userErrors?.length||!creation?.cart?.id)throw Error('unavailable');const requested=new Map(),quoted=new Map();for(const line of selection.lines)requested.set(line.merchandiseId,(requested.get(line.merchandiseId)||0)+line.quantity);for(const line of creation.cart.lines?.nodes||[])quoted.set(line.merchandise.id,(quoted.get(line.merchandise.id)||0)+line.quantity);if(requested.size!==quoted.size||[...requested].some(([id,quantity])=>quoted.get(id)!==quantity))throw Error('unavailable');
    if(version!==current)return;const quote=await graphql('query($id:ID!){cart(id:$id){... on Cart @defer {deliveryGroups(first:10,withCarrierRates:true){nodes{deliveryOptions{title description deliveryMethodType estimatedCost{amount currencyCode}}}}}}}',{id:creation.cart.id});let groups=[];for(const part of quote){groups.push(...(part.data?.cart?.deliveryGroups?.nodes||[]));for(const patch of part.incremental||[])groups.push(...(patch.data?.deliveryGroups?.nodes||[]));}if(groups.length>1)throw Error('split');rates={time:Date.now(),options:groups.flatMap(g=>g.deliveryOptions||[]).filter(o=>(o.deliveryMethodType==='SHIPPING'||o.deliveryMethodType==='LOCAL')&&Number.isFinite(Number(o.estimatedCost?.amount))&&Number(o.estimatedCost.amount)>=0&&/^[A-Z]{3}$/.test(o.estimatedCost.currencyCode))};cache.set(key,rates);}
   if(version!==current)return;const latest=await context();if(latest.signature!==selection.signature){reset();return;}if(!rates.options.length){status.textContent='Não há opções de entrega disponíveis para este CEP e quantidade. Consulte nosso atendimento.';return;}
   status.textContent = 'Entrega para ' + address.city + ' – ' + address.provinceCode + ' · ' + selection.quantity + ' ' + (selection.quantity === 1 ? 'unidade' : 'unidades');
   for (const option of rates.options) {
     const item = document.createElement('li');
     const carrier = document.createElement('strong');
     const price = document.createElement('span');
     const estimate = document.createElement('small');
     item.className = 'vd-shipping-rate';
     carrier.className = 'vd-shipping-carrier';
     price.className = 'vd-shipping-price';
     estimate.className = 'vd-shipping-estimate';
     carrier.textContent = option.title || 'Entrega';
     price.textContent = Number(option.estimatedCost.amount) === 0 ? 'Grátis' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: option.estimatedCost.currencyCode }).format(Number(option.estimatedCost.amount));
     estimate.textContent = option.description || 'Prazo informado no checkout.';
     item.append(carrier, price, estimate);
     list.append(item);
   }
  }catch(error){if(version===current)status.textContent=error.message==='split'?'Esta quantidade exige mais de um envio. Consulte o frete completo no checkout.':error.message==='cep'?'CEP não encontrado. Confira os números e tente novamente.':error.message==='unavailable'?'Não foi possível cotar esta opção ou quantidade. Confira a disponibilidade do vinho.':'Não foi possível consultar o frete agora. Tente novamente ou fale com nosso atendimento.';}finally{clearTimeout(timeout);if(version===current){button.disabled=false;root.removeAttribute('aria-busy');}}
 });
 });
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>initialize());else initialize();document.addEventListener('shopify:section:load',e=>initialize(e.target));
 document.addEventListener('videira:cart-rendered',e=>initialize(e.detail.content));
})();
