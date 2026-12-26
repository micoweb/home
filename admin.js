(() => {
  'use strict';
  const config = window.MICOWEB_CONFIG || {};
  const configured = /^https:\/\//.test(config.SUPABASE_URL || '') && !!config.SUPABASE_ANON_KEY;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const money = value => 'LKR ' + Number(value || 0).toLocaleString('en-LK', {maximumFractionDigits:2});
  let supabase, user, currentView = 'overview', editingId = null, currentRows = [], toastTimer;

  const modules = {
    services: { title:'Services cards', table:'services', description:'Edit the service cards shown on the main website.', columns:['title','category','featured','published'], fields:[
      ['title','Card title','text',true],['slug','URL slug','text'],['category','Category','text'],['short_description','Card description','textarea'],['description','Full description','textarea'],['icon','Icon / symbol','text'],['sort_order','Display order','number'],['featured','Featured card','checkbox'],['published','Show on website','checkbox']]},
    pricing_plans: { title:'Pricing cards', table:'pricing_plans', description:'Manage website pricing tiers, including one-time and recurring pricing.', columns:['name','setup_fee','recurring_fee','billing_cycle','published'], fields:[
      ['name','Tier name','text',true],['category','Pricing category (e.g. Web Development)','text',true],['service_id','Related service','service'],['slug','URL slug','text'],['description','Card description','textarea'],['setup_fee','One-time price (LKR)','number'],['recurring_fee','Recurring price (LKR)','number'],['billing_cycle','Billing cycle','select',['one-time','monthly','yearly','custom']],['features','Features (one feature per line)','features-list'],['limits','Limits (one key: value per line)','limits-map'],['featured','Featured tier','checkbox'],['published','Show on website','checkbox'],['sort_order','Display order','number']]},
    portfolio_projects: { title:'Portfolio cards', table:'portfolio_projects', description:'Edit the project cards shown in the Our Work section.', columns:['title','category','project_status','featured','published'], fields:[
      ['title','Project name','text',true],['slug','URL slug','text'],['category','Category','text'],['summary','Card description','textarea'],['description','Project details','textarea'],['cover_image','Cover image','image'],['gallery_urls','Gallery image URLs (JSON array)','json-array'],['live_url','Project website URL','url'],['technologies','Technologies','text'],['project_status','Project status','select',['Live','Completed','In Development','Concept','On Hold']],['completion_date','Completion date','date'],['featured','Featured project','checkbox'],['published','Show on website','checkbox'],['sort_order','Display order','number']]}
  };

  function notify(message, isError=false) {
    const node = $('#toast'); if (!node) return;
    node.textContent = message; node.classList.toggle('error', isError); node.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('show'), 3500);
  }
  function showLoginError(message) { const node = $('#loginError'); if (node) node.textContent = message; }
  function showApp(profile) {
    $('#loginScreen').classList.add('hidden'); $('#adminApp').classList.remove('hidden');
    const name = profile?.display_name || user?.email?.split('@')[0] || 'Partner';
    $('#userName').textContent = name; $('#userAvatar').textContent = name.slice(0,1).toUpperCase(); $('#topAvatar').textContent = name.slice(0,1).toUpperCase();
    renderView('overview');
  }
  async function authorizePartner() {
    const { data, error } = await supabase.from('partner_members').select('user_id,display_name,active').eq('user_id', user.id).maybeSingle();
    if (error) throw new Error(`Partner access check failed (${error.code || 'DB'}): ${error.message}`);
    if (!data) throw new Error(`This login is not provisioned as a MICOWEB partner. Auth user ID: ${user.id}. Add this exact UUID to public.partner_members in the same Supabase project.`);
    if (data.active !== true) throw new Error('This MICOWEB partner account is inactive. Ask a partner administrator to activate it.');
    return data;
  }
  async function writeLog(action, entity, entityId, details={}) {
    const { error } = await supabase.from('activity_logs').insert({actor_id:user.id, action, entity_type:entity, entity_id:entityId ? String(entityId) : null, details});
    if (error) console.warn('Activity log was not saved:', error.message);
  }
  async function boot() {
    if (!configured) { showLoginError('Supabase configuration is missing. Check supabase-config.js.'); return; }
    if (!window.supabase?.createClient) { showLoginError('Supabase client could not load. Check your internet connection or CDN access.'); return; }
    supabase = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    const {data,error} = await supabase.auth.getSession();
    if (error) { showLoginError(error.message); return; }
    if (data.session?.user) {
      user = data.session.user;
      try { showApp(await authorizePartner()); }
      catch (err) { showLoginError(err.message); await supabase.auth.signOut(); }
    }
    supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_OUT' || !session) { $('#adminApp').classList.add('hidden'); $('#loginScreen').classList.remove('hidden'); }
    });
  }

  $('#loginForm').addEventListener('submit', async event => {
    event.preventDefault(); showLoginError('');
    const button = event.currentTarget.querySelector('button[type="submit"]'); button.disabled = true; button.textContent = 'Signing in…';
    try {
      if (!supabase) {
        if (!configured || !window.supabase?.createClient) throw new Error('Supabase is not configured or its client library did not load.');
        supabase = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {auth:{persistSession:true,autoRefreshToken:true}});
      }
      const {data,error} = await supabase.auth.signInWithPassword({email:$('#loginEmail').value.trim(),password:$('#loginPassword').value});
      if (error) throw error;
      user = data.user;
      showApp(await authorizePartner());
    } catch (error) { showLoginError(error.message || 'Login failed.'); if (supabase) await supabase.auth.signOut(); }
    finally { button.disabled = false; button.innerHTML = 'Sign in <span>↗</span>'; }
  });
  $('#logoutBtn').addEventListener('click', async () => { if (supabase) await supabase.auth.signOut(); location.reload(); });
  $('#sideNav').addEventListener('click', event => {
    const button = event.target.closest('[data-view]'); if (!button) return;
    $$('#sideNav .nav-item').forEach(item => item.classList.toggle('active', item === button));
    $('#sidebar').classList.remove('open'); renderView(button.dataset.view);
  });
  $('#mobileMenu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));

  async function renderView(view) {
    if (view !== 'overview' && !modules[view]) return;
    currentView = view;
    $('#pageTitle').textContent = view === 'overview' ? 'Overview' : modules[view].title;
    $('#crumb').textContent = view.toUpperCase().replaceAll('_',' ');
    if (view === 'overview') return renderOverview();
    return renderTable(view);
  }
  async function getCount(table) {
    const {count,error} = await supabase.from(table).select('*',{count:'exact',head:true});
    return error ? '—' : count;
  }
  async function renderOverview() {
    const root = $('#viewRoot'); root.innerHTML = '<div class="loading-state">Loading website cards…</div>';
    const [services,plans,projects] = await Promise.all([
      getCount('services'), getCount('pricing_plans'), getCount('portfolio_projects')
    ]);
    root.innerHTML = `<div class="welcome-row"><div><h2>Website content manager.</h2><p>Manage only the cards visitors see on the MICOWEB main website.</p></div><span class="pill green">● Workspace active</span></div>
      <div class="stats-grid"><div class="stat-card"><span>Service cards</span><strong>${services}</strong><small>Website services section</small></div><div class="stat-card"><span>Pricing cards</span><strong>${plans}</strong><small>Website pricing section</small></div><div class="stat-card"><span>Portfolio cards</span><strong>${projects}</strong><small>Our work section</small></div></div>
      <div class="panel"><div class="panel-head"><h3>Manage main website cards</h3><small>Both partners have equal permissions</small></div><div class="quick-grid"><button class="quick-btn" data-quick="services"><b>＋ Edit service cards</b><small>Add, update, publish or hide services</small></button><button class="quick-btn" data-quick="pricing_plans"><b>＋ Edit pricing cards</b><small>Manage tiers and one-time / recurring prices</small></button><button class="quick-btn" data-quick="portfolio_projects"><b>＋ Edit portfolio cards</b><small>Add projects and update images</small></button></div><div class="danger-zone" style="margin-top:16px">You're logged in to an admin account</div></div>`;
    $$('[data-quick]',root).forEach(button => button.addEventListener('click', async () => {
      const view=button.dataset.quick;
      $(`#sideNav [data-view="${view}"]`).click();
    }));
  }
  async function renderTable(view) {
    const module = modules[view], root = $('#viewRoot'); root.innerHTML = `<div class="loading-state">Loading ${escapeHTML(module.title)}…</div>`;
    let query = supabase.from(module.table).select('*');
    query = view === 'site_settings' ? query.order('setting_key') : query.order('created_at',{ascending:false});
    const {data,error} = await query.limit(500); currentRows = data || [];
    if (error) { root.innerHTML = `<div class="danger-zone"><b>Could not load ${escapeHTML(module.title)}.</b><p>${escapeHTML(error.message)}</p><small>Check that the latest database setup SQL has been run and that this partner is active.</small></div>`; return; }
    const columns = module.columns;
    root.innerHTML = `<div class="section-toolbar"><div><h2 class="table-title">${escapeHTML(module.title)}</h2><p>${escapeHTML(module.description)}</p></div><div class="toolbar-actions"><input id="tableSearch" class="search-input" placeholder="Search records…">${module.readonly?'':'<button id="addRecord" class="primary-btn">＋ Add new</button>'}</div></div><div class="table-panel"><table class="data-table"><thead><tr>${columns.map(col=>`<th>${escapeHTML(col.replaceAll('_',' '))}</th>`).join('')}${module.readonly?'':'<th>Actions</th>'}</tr></thead><tbody id="tableBody">${makeRows(currentRows,columns,view)}</tbody></table></div>`;
    $('#tableSearch').addEventListener('input', event => { const term=event.target.value.toLowerCase(); $('#tableBody').innerHTML=makeRows(currentRows.filter(row=>JSON.stringify(row).toLowerCase().includes(term)),columns,view); });
    if (!module.readonly) $('#addRecord').addEventListener('click',async()=>{try{await openModal(view);}catch(error){notify(error.message || 'Could not open the form.',true);}});
    $('#tableBody').addEventListener('click',async event=>{const button=event.target.closest('[data-action]');if(!button)return;const row=currentRows.find(item=>String(item.id)===button.dataset.id);if(!row)return;if(button.dataset.action==='edit'){try{await openModal(view,row);}catch(error){notify(error.message || 'Could not open the form.',true);}}if(button.dataset.action==='delete')deleteRecord(view,row);});
  }
  function makeRows(data,columns,view) {
    if (!data.length) return `<tr><td colspan="${columns.length+1}" class="empty-state">No records yet. Use Add new to create your first record.</td></tr>`;
    return data.map(row=>`<tr>${columns.map(key=>{
      let value=row[key], html=false;
      if (['created_at','updated_at','completion_date','follow_up_at','valid_until'].includes(key) && value) value=new Date(value).toLocaleDateString();
      if (typeof value==='boolean') { value=value?'<span class="pill green">Yes</span>':'<span class="pill">No</span>'; html=true; }
      else if (['status','project_status','billing_cycle'].includes(key)) { value=`<span class="pill ${['Won','Accepted','Live','Completed'].includes(value)?'green':['New','In Development','Sent'].includes(value)?'orange':''}">${escapeHTML(value||'—')}</span>`;html=true; }
      else if (['setup_fee','recurring_fee','price','total','subtotal'].includes(key)) value=money(value);
      else if (value && typeof value==='object') value=JSON.stringify(value);
      return `<td>${html?value:escapeHTML(value??'—').slice(0,180)}</td>`;
    }).join('')}${view==='activity_logs'?'':`<td><div class="row-actions"><button class="tiny-btn" data-action="edit" data-id="${escapeHTML(row.id)}">Edit</button><button class="tiny-btn danger" data-action="delete" data-id="${escapeHTML(row.id)}">Delete</button></div></td>`}</tr>`).join('');
  }
  async function serviceOptions(selected='') {
    const {data,error}=await supabase.from('services').select('id,title').order('title');
    if(error) throw error;
    return `<option value="">— No specific service —</option>`+(data||[]).map(item=>`<option value="${item.id}" ${item.id===selected?'selected':''}>${escapeHTML(item.title)}</option>`).join('');
  }
  async function openModal(view,row=null) {
    const module=modules[view]; editingId=row?.id||null; $('#modalTitle').textContent=(row?'Edit ':'Add ')+module.title.replace(/s$/,''); $('#formError').textContent='';
    const fields=[];
    for (const [key,label,type,requiredOrOptions,options] of module.fields) {
      // Accept both [key,label,type,required,options] and [key,label,type,options].
      const required = typeof requiredOrOptions === 'boolean' ? requiredOrOptions : false;
      const selectOptions = Array.isArray(requiredOrOptions) ? requiredOrOptions : (Array.isArray(options) ? options : []);
      const value=row?.[key]; let control='';
      if(type==='image') control=`<input name="${key}" type="file" accept="image/*"><small>${value?'Current image is retained unless replaced.':'Upload an image to Supabase Storage.'}</small><input name="${key}_existing" type="hidden" value="${escapeHTML(value||'')}">`;
      else if(type==='textarea'||type==='json-array'||type==='json-object'||type==='features-list'||type==='limits-map') { const initial=value===undefined?(type==='json-object'?'{}':type==='json-array'?'[]':''):type==='features-list'&&Array.isArray(value)?value.join('\n'):type==='limits-map'&&value&&typeof value==='object'?Object.entries(value).map(([k,v])=>`${k}: ${v}`).join('\n'):typeof value==='object'?JSON.stringify(value,null,2):value; control=`<textarea name="${key}" ${required?'required':''} placeholder="${type==='features-list'?'One feature per line':type==='limits-map'?'Example: Products: 100\\nStaff accounts: 3':escapeHTML(label)}">${escapeHTML(initial)}</textarea>${type==='features-list'?'<small>Enter each feature on a separate line. No JSON syntax needed.</small>':type==='limits-map'?'<small>Enter one limit per line using key: value. Leave empty if there are no limits.</small>':''}`; }
      else if(type==='select') control=`<select name="${key}" ${required?'required':''}>${selectOptions.map(option=>`<option value="${escapeHTML(option)}" ${value===option?'selected':''}>${escapeHTML(option)}</option>`).join('')}</select>`;
      else if(type==='service') control=`<select name="${key}">${await serviceOptions(value||'')}</select>`;
      else if(type==='checkbox') control=`<input name="${key}" type="checkbox" ${value?'checked':''} style="width:auto;accent-color:#a78bfa">`;
      else control=`<input name="${key}" type="${type}" value="${escapeHTML(value??(type==='number'?0:''))}" ${required?'required':''} ${type==='number'?'step="0.01"':''}>`;
      fields.push(`<div class="field ${['textarea','json-array','json-object'].includes(type)?'full-field':''}"><label>${escapeHTML(label)}${required?' *':''}${control}</label></div>`);
    }
    $('#formFields').innerHTML=fields.join(''); $('#modal').classList.remove('hidden');
  }
  function closeModal(){ $('#modal').classList.add('hidden'); editingId=null; }
  $('#modalClose').addEventListener('click',closeModal); $('#modalCancel').addEventListener('click',closeModal);
  $('#modal').addEventListener('click',event=>{if(event.target.dataset.close)closeModal();});

  $('#recordForm').addEventListener('submit',async event=>{
    event.preventDefault(); const button=event.currentTarget.querySelector('[type="submit"]'); button.disabled=true; $('#formError').textContent='';
    try {
      const view=currentView,module=modules[view],form=event.currentTarget,payload={};
      for(const [key,,type] of module.fields){const input=form.elements[key];
        if(type==='image'){
          let url=form.elements[key+'_existing']?.value||''; const file=input.files?.[0];
          if(file){if(!file.type.startsWith('image/'))throw new Error('Please choose a valid image file.');if(file.size>8*1024*1024)throw new Error('Image must be smaller than 8 MB.');const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'');const path=`portfolio/${crypto.randomUUID()}.${ext}`;const {error}=await supabase.storage.from('micoweb-public').upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;url=supabase.storage.from('micoweb-public').getPublicUrl(path).data.publicUrl;}
          payload[key]=url;
        } else if(type==='checkbox') payload[key]=input.checked;
        else if(type==='number') payload[key]=Number(input.value||0);
        else if(type==='features-list') { payload[key]=input.value.split(/\r?\n/).map(item=>item.trim()).filter(Boolean); }
        else if(type==='limits-map') { const lines=input.value.split(/\r?\n/).map(item=>item.trim()).filter(Boolean); const limits={}; for(const line of lines){const idx=line.indexOf(':'); if(idx<1) throw new Error('Enter limits as key: value, one per line.'); const k=line.slice(0,idx).trim(), v=line.slice(idx+1).trim(); if(!k||!v) throw new Error('Each limit needs both a name and a value.'); limits[k]=/^\d+(\.\d+)?$/.test(v)?Number(v):v;} payload[key]=limits; }
        else if(type==='json-array'||type==='json-object') {let parsed;try{parsed=JSON.parse(input.value|| (type==='json-object'?'{}':'[]'));}catch{throw new Error(`${key} must be valid JSON.`);}if(type==='json-array'&&!Array.isArray(parsed))throw new Error(`${key} must be a JSON array.`);if(type==='json-object'&&(parsed===null||Array.isArray(parsed)||typeof parsed!=='object'))throw new Error(`${key} must be a JSON object.`);payload[key]=parsed;}
        else payload[key]=input.value.trim();
      }
      if(['pricing_plans','add_ons'].includes(view)&&!payload.service_id)payload.service_id=null;
      if(view==='quotations'){
        if(!payload.quotation_number)payload.quotation_number='MW-'+Date.now().toString().slice(-9);
        if(!payload.total)payload.total=Math.max(0,Number(payload.subtotal||0)-Number(payload.discount||0));
      }
      for(const key of ['completion_date','follow_up_at','valid_until'])if(payload[key]==='')payload[key]=null;
      if(['services','portfolio_projects'].includes(view)&&!payload.slug)payload.slug=payload.title.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
      const result=editingId?await supabase.from(module.table).update(payload).eq('id',editingId):await supabase.from(module.table).insert(payload);
      if(result.error)throw result.error;
      await writeLog(editingId?'Updated':'Created',view,editingId||null,{label:payload.title||payload.name||payload.setting_key||payload.customer_name||payload.quotation_number||''});
      closeModal(); notify('Saved successfully.'); await renderTable(view);
    } catch(error) { $('#formError').textContent=error.message||'Could not save this record.'; }
    finally { button.disabled=false; }
  });
  async function deleteRecord(view,row){
    if(!confirm(`Delete “${row.title||row.name||row.customer_name||row.setting_key||'this record'}”? This cannot be undone.`))return;
    const {error}=await supabase.from(modules[view].table).delete().eq('id',row.id);
    if(error){notify(error.message,true);return;} await writeLog('Deleted',view,row.id,{});notify('Record deleted.');renderTable(view);
  }
  boot();
})();
