/* OpenEcom AI · Local prompt presets. Edits draft only without submitting generation tasks. */
(function(){
  'use strict';
  const KEY='studio_prompt_library_v1';
  const items=[];
  const field=(key,label,value,required)=>({key,label,value:value||'',required:!!required});
  function image(id,category,title,summary,needs,text,fields,settings){items.push({id,mode:'image',category,title,summary,needs,text,fields:fields||[],settings:settings||null});}
  function video(id,category,title,summary,needs,text,fields,settings){items.push({id,mode:'video',category,title,summary,needs,text,fields:fields||[],settings:settings||null});}

  image('i-buyer-kit','Starter Kits','Customer Review Photo Kit','Phone snapshot + lifestyle scene + product consistency','Ready to start a draft; add your product, location, and specific action.',
    'Use the uploaded product as the main subject in an authentic customer-review style photo during everyday use. Casual smartphone shot, natural ambient light, ordinary home or daily setting, keeping product appearance consistent. If a person is present, keep poses natural with realistic skin texture. Avoid studio staging, commercial ad look, and heavy retouching.');
  image('i-basic','Starter Kits','General Starter','Describe the shot first, then add constraints','Describe the product, setting, and desired scene first, then append extra phrases.',
    'Feature the reference product as the main subject and generate the scene and action as described. Preserve product shape and colorway, with natural environment, lighting, shadows, and perspective focused on this brief.');
  image('i-ad-kit','Starter Kits','Clean Product Shot Kit','Clear subject focus for core e-commerce visuals','Add setting, background color, and composition notes as needed.',
    'Keep the reference product as the visual focal point, preserving its design and colors against a clean, uncluttered background with sharp subject clarity and natural lighting. Leave balanced negative space, use minimal relevant props, and do not add text.');

  image('i-phone','Authentic UGC','Casual Phone Snapshot','Natural look of an everyday smartphone photo','Append after a customer review or lifestyle scene description.',
    'Capture the look of an ordinary user snapping a casual smartphone photo, with natural exposure, everyday framing, and authentic lived-in details. Avoid studio ad polish, heavy filters, and over-retouching.');
  image('i-candid','Authentic UGC','Candid Moment','Looks captured mid-use without posing','Describe the action in progress first, then append this.',
    'Look like a spontaneous moment captured during everyday use, with relaxed people and objects and unforced motion. Avoid stiff posing, stock smiles, and staged acting.');
  image('i-home','Authentic UGC','Everyday Home Setting','Realistic lived-in space with natural details','Match the room or setting to how the product is actually used.',
    'Set in a real, ordinary family living space where items are arranged naturally, tidy yet showing subtle everyday lived-in traces. Avoid showroom staging or artificial clutter.');
  image('i-texture','Authentic UGC','Natural Skin & Details','Append when people appear in the shot','Use only in scenes that include people.',
    'Preserve natural skin texture, subtle facial expressions, and realistic body proportions, with everyday clothing suited to the setting. Avoid heavy skin smoothing, uniform influencer makeup, and stiff posture.');
  image('i-first','Authentic UGC','First-Person POV','Record the product from the user viewpoint','If hands are visible, specify how the product is held or operated.',
    'Shoot from the user first-person POV, as if looking down or reaching out while using the product. Keep camera placement natural with realistic product scale and distance, avoiding floating objects or impossible angles.');
  image('i-handheld','Authentic UGC','Handheld Framing','Slight tilt while keeping subject clear','Great for casual phone shots; avoid intentional blur.',
    'Use natural handheld framing with a slight tilt and casual feel while keeping the product complete and sharp. Avoid rigid symmetry, staged alignment, and heavy motion blur.');
  image('i-outdoor','Authentic UGC','Casual Outdoor Snap','Consistent lighting, wardrobe, and environment','Specify the outdoor location and action first.',
    'Present a casual everyday outdoor snapshot where sunlight, wardrobe, and surroundings match naturally, with relaxed posture and real spatial depth. Avoid dramatic travel-editorial posing and heavy color grading.');
  image('i-lownoretouch','Authentic UGC','Minimal Retouching','Clean everyday photo without over-polishing','Pairs well with Casual Phone Snapshot and Candid Moment.',
    'Keep the authentic texture of a clear everyday photo with only mild exposure and color balance. Do not over-sharpen, smooth skin, over-blur, or add artificial glow effects.');

  image('i-refscene','Scenes & People','Scene Reference, Keep Product','Define product vs. scene roles for multi-image input','Put the product in Image 1 and the scene reference in Image 2.',
    'Use Image 1 as the strict product appearance reference and Image 2 only for environment, composition, and mood. Place the product from Image 1 naturally into the target scene while preserving its identity and matching scale, perspective, and lighting.');
  image('i-use','Scenes & People','Natural Person Use','Action centered on real product function','Specify the exact action the person is performing first.',
    'The person performs the described action according to the product real purpose, with natural gaze, posture, weight balance, and realistic hand contact rather than posing artificially for the camera.');
  image('i-hands','Scenes & People','Hands Only, No Face','Ideal for handheld demos and close-up operation','Specify one hand or both hands and exact grip position.',
    'Show only the hands involved in operating the product, with no face and no extra people. Keep hand gestures natural, the product clearly visible, and finger contact and occlusion physically accurate.');
  image('i-asian','Scenes & People','Asian Adult Model','Optional subject appearance direction','Use when a person is needed; specify age and role separately.',
    'Feature an everyday Asian adult with natural appearance, wardrobe, expression, and posture suited to the scene, avoiding exaggerated styling, stiff smiles, and heavy retouching.');
  image('i-props','Scenes & People','Minimal Relevant Props','Support real use and cut distracting clutter','Append after a lifestyle scene or product shot description.',
    'Include only a few essential props tied to how the product is genuinely used, arranged naturally without competing with the main subject or adding unrelated decor.');
  image('i-contact','Scenes & People','Accurate Hand Contact','Natural grip, press, and occlusion','Best for shots showing hands interacting with the product.',
    'Ensure realistic finger count, joints, and grip posture, with accurate pressing, support, and occlusion. No floating, clipping, or unnatural deformation of the product.');

  image('i-followlight','Composition & Light','Match Scene Lighting','Best for reference editing and scene compositing','Append when the original scene lighting already looks right.',
    'Follow the original scene light direction, color temperature, and contrast so highlights, cast shadows, and contact shadows on the product match the surroundings without unnatural extra light sources.');
  image('i-softlight','Composition & Light','Soft Natural Light','Detailed highlights and rich shadow depth','Great for clean, fresh, natural-looking visuals.',
    'Use soft, scene-appropriate natural light that preserves highlight detail and avoids crushed shadows, with true-to-life colors and no harsh beams, blowouts, or exaggerated rim lighting.');
  image('i-perspective','Composition & Light','True Scale & Perspective','Believable product size and camera angle','Combine with scene compositing or person-use presets.',
    'Maintain realistic size proportions between the product and nearby objects with consistent camera height, perspective, and resting planes. Never stretch, squash, or rescale the product unnaturally.');
  image('i-depth','Composition & Light','Moderate Depth of Field','Sharp product with gentle background falloff','Use lightly for UGC shots; avoid extreme bokeh.',
    'Keep the product and key interaction crisp while applying only subtle, natural background blur that preserves environmental context without blurring parts of the product or hands.');
  image('i-space','Composition & Light','Leave Copy Space','Reserve clean space for text overlay','Specify left, right, or top area in your prompt.',
    'Reserve clean, continuous negative space in the specified area for text layout, balancing subject and whitespace without clutter or busy textures in that zone, and do not generate text.');
  image('i-bgquiet','Composition & Light','Subtle Uncluttered Background','Clear subject with essential context','Useful for busy home or lifestyle environments.',
    'Reduce distracting color patches and unrelated items in the background while keeping authentic scene context so the product stands out clearly without looking artificial or empty.');

  image('i-identity','Product Consistency','Preserve Product Identity','Keep the exact same product across scenes','Append to most reference-image generation tasks.',
    'Preserve the product exact shape, proportions, colorway, and visible details from the reference image without redesigning, adding or removing parts, or morphing into a similar item.');
  image('i-keepcolor','Product Consistency','Colorway Lock','Allow natural lighting without color shift','Do not append this if your goal is to recolor the product.',
    'Maintain the reference product original colorway, allowing natural lighting response without altering its true hue, tone, or saturation.');
  image('i-preservetext','Product Consistency','Preserve Existing Labels','Protect existing text and graphics on product','In text-edit tasks, applies to all text except the specified target.',
    'Preserve the position, orientation, and content of existing logos, text, and graphics from the original image without translating, replacing, or inventing unreadable text.');
  image('i-boundary','Product Consistency','Keep Other Areas Unchanged','Append for localized edits','Clearly state which part to edit first.',
    'Modify only the explicitly specified area; keep all surrounding product details, people, background, colors, and layout identical to the original image.');
  image('i-nofeatures','Product Consistency','No Extra Parts or Features','Prevent hallucinated structures or features','Ideal for lifestyle shots, usage demos, and videos.',
    'Show only features and components present in the reference image or brief; do not invent ports, accessories, screen graphics, internal parts, or unrequested visual effects.');

  image('i-polish','Common Edits','General Retouch','Enhance quality faithfully without changing materials','Best for existing product photos keeping the same scene.',
    'Preserve the original product design, colors, and composition while enhancing sharpness, edges, and overall finish under the existing lighting, keeping realistic texture without over-retouching.');
  image('i-sharp','Common Edits','Upscale Clarity Only','Keep lighting, colors, and framing intact','Do not invent text or structure in blurry areas.',
    'Remove visible blur, noise, and compression artifacts only while keeping form, colors, lighting, and framing unchanged. Avoid sharpening halos or hallucinating nonexistent details.');
  image('i-remove','Common Edits','Remove Promo Text & Banners','Keep product own branding intact','Specify which area to clean up first.',
    'Remove the specified promotional text and background color blocks, seamlessly inpainting the surrounding background while keeping the product own logos, details, and everything else unchanged.');
  image('i-white','Common Edits','Clean White Background','Full subject ready for catalog or layout','Ideal for turning product photos into white-background assets.',
    'Preserve the reference product complete shape, proportions, colorway, and visible details on a clean pure white background with crisp natural edges and optional subtle contact shadow; add no text or props.');
  image('i-text','Common Edits','Precise Text Replace','Fill in area, old text, and new text first','Exact text replacement requires explicit input; product specs are not auto-filled.',
    'Only in{{area}}of the reference image, replace{{old}}with{{new}}, preserving the original font style, color, and layout while keeping all other text, product details, and visuals unchanged.',
    [field('area','Text Location','',true),field('old','Original Text','',true),field('new','New Text','',true)]);
  image('i-cutout','Common Edits','Transparent Cutout','Clean subject isolation for compositing','Enable transparent background and preview settings before running.',
    'Extract the complete main subject from the reference image, preserving original form, colors, and visible details with clean edges on a true transparent background without color spill or white halos.',[],{model:'gpt-image-2-vip',background:'transparent'});
  image('i-layers','Common Edits','Layer Decomposition','Split into background, subject, and text PNG layers','Works with NanoBanana 3; ideal for re-layout of posters and hero images.',
    'Decompose the reference image into aligned, full-frame transparent PNG layers (background layer, core product subject layer, foreground decorative elements layer, and typography layer), automatically inpainting occluded background areas while keeping original art style, lighting, and perspective consistent.',[],{model:'nano-banana-3',layerSplit:true});

  video('v-phone','Authentic Footage','Smartphone Footage Style','Ideal for daily vlog and customer review videos','Describe the product, setting, and specific action first.',
    'Give the video a casual smartphone footage look with natural exposure, an ordinary everyday setting, and restrained color, keeping people and product natural without commercial studio staging or flashy effects.');
  video('v-handheld','Authentic Footage','Subtle Handheld Motion','Slight handheld feel while keeping product sharp','Pairs well with Smartphone Footage Style.',
    'Camera moves like an everyday user holding a phone with slight natural micro-shake, keeping the subject clear and action legible without violent jitter or sudden zooms.');
  video('v-one','Camera & Motion','Locked Tripod Shot','Static camera focused on the target action','Do not use this together with camera movement instructions.',
    'Keep the camera completely locked and stable so only the specified subject and action move, with steady framing and background and no sudden cuts, zooms, or unrequested orbits.');
  video('v-push','Camera & Motion','Slow Push-In','Smooth dolly-in to highlight existing details','Best for shots where the product remains mostly still.',
    'Smoothly and slowly push the camera along a single clean path toward the product, keeping the subject sharp and perspective natural with restrained motion and no sudden zooms or cuts.');
  video('v-action','Camera & Motion','Single Clear Action','Focus clearly on one described action','Describe the exact action clearly in the prompt box first.',
    'Perform only the single explicitly described action continuously and naturally, holding briefly upon completion without adding extra actions, props, or subplots.');
  video('v-slow','Camera & Motion','Gentle Natural Pace','Realistic everyday force and pacing','Great for picking up, showing, and handling products.',
    'Keep motion paced like everyday handling with smooth starts and stops and realistic force, avoiding exaggerated swaying, sudden speedups, drifting, or unnatural freezes.');
  video('v-identity','Continuity Lock','Temporal Appearance Lock','Keep the exact same product throughout the clip','Append to most product video descriptions.',
    'Keep the reference product appearance, physical proportions, colorway, and existing details consistent across every frame, allowing only natural perspective changes during motion without warping, swapping models, or adding/removing parts.');
  video('v-physics','Continuity Lock','Realistic Physics & Contact','Accurate physics between hands, product, and scene','Append when hands interact with the product.',
    'Maintain continuous, physically accurate contact and occlusion among hands, product, and environment with solid surface support, no clipping or floating, and motion obeying gravity and the usage scenario.');
  video('v-naturalhuman','Continuity Lock','Natural Person Use','Natural behavior without staged posing','Use only when people appear in the shot.',
    'The person stays focused on the practical action with natural gaze, expression, and posture, keeping an everyday feel without staring at the camera to present the item or making exaggerated poses.');
  video('v-audio','Continuity Lock','Natural Ambient Audio','Audio synced to on-screen action','Requires audio toggle enabled; reference-video input disables audio.',
    'Include only natural ambient sounds matching the scene and actions with realistic volume and accurate sync, and no background music or voiceover.');

  function load(){
    try{
      const s=JSON.parse(localStorage.getItem(KEY)||'{}');
      return {favorites:Array.isArray(s.favorites)?s.favorites.filter(x=>typeof x==='string'):[],custom:Array.isArray(s.custom)?s.custom.filter(x=>x&&typeof x.id==='string'&&x.id.startsWith('custom-')&&['image','video'].includes(x.mode)&&typeof x.title==='string'&&typeof x.text==='string').map(x=>({id:x.id,mode:x.mode,title:x.title.slice(0,48),text:x.text.slice(0,10000),category:'My Presets',summary:'Custom templates saved locally',needs:'Verify reference assets and edit scope before running.',fields:[],settings:x.mode==='image'&&x.settings&&['nano-banana-3','gpt-image-2-vip','gpt-image-2.5-sunburst','gpt-image-2.6-sunburst'].includes(x.settings.model)?{model:x.settings.model,...(x.settings.background==='transparent'?{background:'transparent'}:{}),...(x.settings.layerSplit?{layerSplit:true}:{})}:null,custom:true})):[]};
    }catch(e){return {favorites:[],custom:[]};}
  }
  let saved=load(),active=null;
  const mounts=[];
  function persist(){try{localStorage.setItem(KEY,JSON.stringify(saved));refreshMounts();return true;}catch(e){return false;}}
  function all(mode){return items.concat(saved.custom).filter(p=>p.mode===mode);}
  function favorite(id){return saved.favorites.includes(id);}
  function filtered(mode,q,cat){
    const words=q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return all(mode).filter(p=>(!cat||cat==='All'||(cat==='Favorites'?favorite(p.id):p.category===cat))&&words.every(w=>(p.title+' '+p.summary+' '+p.category+' '+p.needs+' '+p.text).toLowerCase().includes(w)));
  }
  function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
  function button(text,cls,fn){const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;}
  function categories(mode){return ['All','Favorites',...new Set(all(mode).map(p=>p.category))];}
  function installStyles(){
    if(document.getElementById('studioPromptStyles'))return;
    const style=el('style');style.id='studioPromptStyles';style.textContent=`
      .hp-overlay,.hp-shelf{--hp-surface:var(--surface,var(--panel,#fff));--hp-soft:var(--surface2,var(--soft,#f6f6f7));--hp-brand:var(--brand,var(--red,#b4001e));--hp-tint:var(--brand-light,var(--red-soft,rgba(180,0,30,.06)));color:var(--t1,#16161a);font:13px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI','Microsoft YaHei',sans-serif}
      .hp-overlay *,.hp-shelf *{box-sizing:border-box}.hp-overlay [hidden],.hp-shelf [hidden]{display:none!important}
      .hp-overlay button,.hp-overlay input,.hp-overlay select,.hp-overlay textarea,.hp-shelf button,.hp-shelf input,.hp-shelf select{font:inherit;color:inherit}
      .hp-overlay button,.hp-shelf button{cursor:pointer}.hp-overlay button:focus-visible,.hp-shelf button:focus-visible{outline:2px solid var(--hp-brand);outline-offset:2px}
      .hp-overlay{position:fixed;inset:0;z-index:120000;background:rgba(12,12,15,.46);display:flex;align-items:center;justify-content:center;padding:24px}
      .hp-dialog{display:flex;flex-direction:column;width:min(1060px,100%);height:min(780px,90vh);background:var(--hp-surface);border:1px solid var(--line,#ddd);border-radius:18px;box-shadow:0 24px 100px rgba(0,0,0,.25);overflow:hidden;text-align:left}
      .hp-head{display:flex;gap:18px;align-items:center;justify-content:space-between;padding:20px 24px;border-bottom:1px solid var(--line,#ddd)}
      .hp-eyebrow{font-size:10px;font-weight:700;letter-spacing:.13em;color:var(--hp-brand)}.hp-head h2{margin:2px 0 0;font-size:20px;line-height:1.4}.hp-head p{margin:3px 0 0;font-size:12px;color:var(--t2,#666)}
      .hp-close{border:1px solid var(--line,#ddd);border-radius:50%;background:var(--hp-soft);width:32px;height:32px;font-size:22px!important;line-height:1!important;flex-shrink:0}
      .hp-body{display:grid;grid-template-columns:300px minmax(0,1fr);min-height:0;flex:1}.hp-browser{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--line,#ddd);background:var(--hp-soft)}
      .hp-filters{padding:16px 16px 12px;display:flex;gap:8px;flex-direction:column}.hp-search,.hp-category,.hp-name{width:100%;border:1px solid var(--line2,var(--line,#ddd));border-radius:8px;padding:9px 11px;background:var(--hp-surface);outline:none;min-width:0}
      .hp-search:focus,.hp-category:focus,.hp-name:focus,.hp-field input:focus,.hp-editor:focus{border-color:var(--hp-brand)}.hp-count{color:var(--t2,#666);font-size:11px;margin-top:2px}
      .hp-list{flex:1;min-height:0;overflow-y:auto;padding:0 10px 14px;display:flex;flex-direction:column;gap:5px}.hp-item{background:transparent;border:1px solid transparent;text-align:left;padding:12px;border-radius:10px;width:100%}.hp-item:hover{background:var(--hp-surface)}.hp-item.on{border-color:var(--hp-brand);background:var(--hp-surface)}
      .hp-item-top{display:flex;justify-content:space-between;gap:10px;align-items:center}.hp-item b{font-size:13px;font-weight:650}.hp-item small{display:block;color:var(--t2,#666);font-size:11px;line-height:1.65;margin-top:3px}.hp-item em{font-size:10px;font-style:normal;color:var(--hp-brand);white-space:nowrap}
      .hp-detail{min-width:0;min-height:0;overflow-y:auto;padding:23px 26px;display:flex;flex-direction:column;gap:14px}.hp-detail-title{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}.hp-detail h3{margin:2px 0 0;font-size:20px;font-weight:650}.hp-description{color:var(--t2,#666);margin:4px 0 0;font-size:12px}.hp-star{white-space:nowrap;background:var(--hp-soft);border:1px solid var(--line,#ddd);border-radius:8px;padding:6px 10px;font-size:12px!important}.hp-star.on{color:var(--hp-brand);border-color:var(--hp-brand)}
      .hp-needs{background:var(--hp-soft);border-radius:9px;padding:10px 12px;font-size:12px;color:var(--t2,#666);line-height:1.75}.hp-fields{display:grid;grid-template-columns:1fr 1fr;gap:10px}.hp-field{min-width:0;display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--t2,#666)}.hp-field input{width:100%;border:1px solid var(--line2,var(--line,#ddd));background:var(--hp-surface);border-radius:7px;outline:none;padding:8px 10px;color:var(--t1,#16161a)}.hp-field input[aria-invalid=true]{border-color:var(--hp-brand)}
      .hp-editor-head{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--t2,#666)}.hp-editor-head button{border:0;background:none;color:var(--hp-brand);padding:0;font-size:11px}.hp-editor{display:block;width:100%;min-height:125px;resize:vertical;border:1px solid var(--line2,var(--line,#ddd));border-radius:10px;background:var(--hp-surface);padding:14px;outline:none;line-height:1.95!important;font-size:13px!important;color:var(--t1,#16161a)}
      .hp-setting{font-size:12px;color:var(--t2,#666);display:flex;gap:7px;align-items:flex-start}.hp-setting input{accent-color:var(--hp-brand);margin-top:4px}.hp-save{display:flex;gap:8px;margin-top:3px}.hp-save .hp-name{padding:7px 10px;font-size:12px}.hp-secondary{border:1px solid var(--line2,var(--line,#ddd));border-radius:8px;padding:8px 12px;background:var(--hp-surface);white-space:nowrap;font-size:12px!important}.hp-muted-action{align-self:flex-start;border:0;background:none;padding:0;color:var(--t2,#666);font-size:11px!important}.hp-empty{padding:24px 12px;color:var(--t2,#666);font-size:12px;line-height:1.8}.hp-error{min-height:18px;font-size:12px;color:var(--hp-brand);margin:0}
      .hp-foot{display:flex;justify-content:space-between;align-items:center;gap:14px;border-top:1px solid var(--line,#ddd);padding:14px 24px;background:var(--hp-surface)}.hp-foot p{font-size:11px;color:var(--t2,#666);margin:0;max-width:320px}.hp-actions{display:flex;gap:8px;flex-wrap:wrap}.hp-primary{border:1px solid var(--hp-brand);border-radius:8px;background:var(--hp-brand);color:#fff!important;padding:9px 16px;font-size:12px!important;font-weight:600}
      .hp-shelf{height:100%;min-height:0;display:flex;flex-direction:column}.hp-shelf-head{padding:17px 16px 8px}.hp-shelf-head strong{font-size:13px}.hp-shelf-head p{margin:3px 0 0;font-size:11px;color:var(--t2,#666)}.hp-shelf .hp-filters{padding:8px 14px 10px;gap:6px}.hp-shelf .hp-search,.hp-shelf .hp-category{font-size:11px;padding:7px 9px}.hp-shelf .hp-list{padding:0 10px 12px;gap:6px}.hp-shelf .hp-item{border-color:var(--line,#ddd);background:var(--hp-surface);padding:10px}.hp-shelf .hp-item:hover{border-color:var(--hp-brand);background:var(--hp-tint)}.hp-shelf .hp-item b{font-size:12px}.hp-shelf .hp-item small{font-size:10px}.hp-shelf-footer{padding:10px 14px;border-top:1px solid var(--line,#ddd)}.hp-shelf-footer button{width:100%;border:1px solid var(--line2,var(--line,#ddd));border-radius:8px;padding:8px;background:var(--hp-surface);font-size:11px}.hp-shelf-footer p{margin:6px 0 0;font-size:10px;color:var(--t2,#666)}.hp-quick{display:flex;gap:5px;align-items:center}.hp-quick .hp-item{flex:1;min-width:0}.hp-quick .hp-item em{display:none}.hp-quick-add{width:30px;height:32px;flex:0 0 30px;border:1px solid var(--line2,var(--line,#ddd));border-radius:8px;background:var(--hp-surface);color:var(--hp-brand)!important;font-size:18px!important;line-height:1}.hp-quick-add:hover{border-color:var(--hp-brand);background:var(--hp-tint)}.hp-shelf-status{min-height:17px;color:var(--hp-brand)!important}
      @media(max-width:760px){.hp-overlay{padding:10px}.hp-dialog{height:94vh;border-radius:12px}.hp-head{padding:14px 16px}.hp-head h2{font-size:17px}.hp-head p{font-size:11px}.hp-body{grid-template-columns:210px minmax(0,1fr)}.hp-detail{padding:16px}.hp-fields{grid-template-columns:1fr}.hp-foot{padding:12px 16px}.hp-foot p{display:none}.hp-actions{margin-left:auto}.hp-item small{font-size:10px}.hp-save{flex-wrap:wrap}}
      @media(max-width:500px){.hp-body{grid-template-columns:1fr;overflow-y:auto;display:block}.hp-browser{height:235px;border-right:0;border-bottom:1px solid var(--line,#ddd)}.hp-filters{padding:10px}.hp-detail{overflow:visible}.hp-editor{min-height:160px}.hp-detail-title{gap:8px}.hp-detail h3{font-size:17px}.hp-head p{display:none}}
    `;document.head.appendChild(style);
  }
  function makeFilters(mode,onChange){
    const box=el('div','hp-filters'),search=el('input','hp-search'),select=el('select','hp-category'),count=el('div','hp-count');
    search.type='search';search.placeholder='Search lifestyle, scenes, models...';search.setAttribute('aria-label','Search presets');
    select.setAttribute('aria-label','Preset category');categories(mode).forEach(c=>{const o=el('option','',c);o.value=c;select.appendChild(o);});
    const change=()=>onChange(search.value,select.value,count);search.addEventListener('input',change);select.addEventListener('change',change);box.append(search,select,count);
    return {box,search,select,count,change};
  }
  function card(p,onClick,selected){
    const b=button('','hp-item'+(selected?' on':''),onClick),top=el('div','hp-item-top');
    top.append(el('b','',p.title),el('em','',favorite(p.id)?'Favorited':p.category));b.append(top,el('small','',p.summary));return b;
  }
  function refreshMounts(){mounts.forEach(x=>x.refresh());}
  function add(mode,id,onApply){
    const p=all(mode).find(x=>x.id===id);if(!p||typeof onApply!=='function')return false;
    if(p.fields.length||p.settings){open(mode,{id,onApply});return false;}
    onApply({mode,text:p.text,action:'append',settings:null});return true;
  }
  function mount(target,mode,onApply,getCurrent){
    installStyles();target.replaceChildren();const shelf=el('div','hp-shelf'),head=el('div','hp-shelf-head'),list=el('div','hp-list'),foot=el('div','hp-shelf-footer');
    head.append(el('strong','',mode==='image'?'E-Com Prompt Assistant':'Video Prompt Assistant'),el('p','','Write your idea first, click + to add phrases'));
    let filter;
    const status=el('p','hp-shelf-status');status.setAttribute('role','status');
    const render=(q,cat,count)=>{
      const found=filtered(mode,q,cat);count.textContent=found.length+' presets available';list.replaceChildren();
      found.forEach(p=>{
        const row=el('div','hp-quick'),preview=card(p,()=>open(mode,{id:p.id,onApply,getCurrent}));preview.title='Preview:'+p.title;
        const quick=button('+','hp-quick-add',()=>{
          try{if(add(mode,p.id,onApply))status.textContent='Added:'+p.title;}catch(e){status.textContent='Failed to append; open preview and try again.';}
        });
        quick.setAttribute('aria-label',(p.fields.length||p.settings?'Preview and add:':'Add:')+p.title);quick.title=p.fields.length||p.settings?'Fill in fields or confirm settings first':'Append to current prompt';row.append(preview,quick);list.appendChild(row);
      });
      if(!found.length)list.appendChild(el('div','hp-empty','No matches found; try other keywords or categories.'));
    };
    filter=makeFilters(mode,render);
    foot.append(button('Browse All · Favorites / My Presets','',()=>open(mode,{onApply,getCurrent})),el('p','','Click a title to preview, or + to append to your prompt.'));
    foot.appendChild(status);shelf.append(head,filter.box,list,foot);target.appendChild(shelf);filter.change();
    mounts.push({refresh:()=>{const cat=filter.select.value;filter.select.replaceChildren();categories(mode).forEach(c=>{const o=el('option','',c);o.value=c;filter.select.appendChild(o);});filter.select.value=categories(mode).includes(cat)?cat:'All';filter.change();}});
  }
  function close(restore){
    if(!active)return;const a=active;active=null;a.overlay.remove();document.body.style.overflow=a.overflow;if(restore!==false&&a.focus&&a.focus.isConnected)a.focus.focus();
  }
  function settingLabel(s){const a=[];if(s.model)a.push(s.model==='nano-banana-3'?'NanoBanana 3':(s.model==='gpt-image-2-vip'?'GPT-Image-2 VIP':(s.model==='gpt-image-2.6-sunburst'?'GPT-Image-2.6':'GPT-Image-2.5')));if(s.background==='transparent')a.push('Transparent BG');if(s.layerSplit)a.push('Split Layers');return 'Also sets:'+a.join(' / ');}
  function open(mode,options){
    if(!['image','video'].includes(mode))return;
    options=options||{};close();installStyles();saved=load();
    const overlay=el('div','hp-overlay'),dialog=el('section','hp-dialog'),head=el('header','hp-head'),heading=el('div'),body=el('div','hp-body'),browser=el('div','hp-browser'),list=el('div','hp-list'),detail=el('div','hp-detail'),foot=el('footer','hp-foot'),actions=el('div','hp-actions');
    dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby','hpTitle');
    heading.append(el('div','hp-eyebrow','PROMPT LIBRARY'));const title=el('h2','',mode==='image'?'Image Prompt Assistant':'Video Prompt Assistant');title.id='hpTitle';heading.append(title,el('p','','Describe your product, scene, and action first, then pick helper phrases.'));
    const x=button('×','hp-close',()=>close());x.setAttribute('aria-label','Close preset library');head.append(heading,x);
    foot.append(el('p','','Append phrases as needed, mix freely, and edit anytime.'),actions);
    const append=button('Append to Prompt','hp-primary',()=>apply('append')),replace=button('Replace Prompt','hp-secondary',()=>apply('replace'));actions.append(replace,append);
    let selected=null,filter,editor,error,settingCheck,nameInput;
    const edits=new Map();
    function edit(p){if(!edits.has(p.id))edits.set(p.id,{values:Object.fromEntries(p.fields.map(f=>[f.key,f.value])),manual:null});return edits.get(p.id);}
    function compile(p){if(p.custom)return p.text;const e=edit(p);return p.text.replace(/\{\{(\w+)\}\}/g,(_,k)=>e.values[k]||'['+(p.fields.find(f=>f.key===k)||{label:k}).label+']');}
    function valid(){
      if(!selected||!editor)return false;
      const missing=selected.fields.find(f=>f.required&&!edit(selected).values[f.key].trim());
      if(missing){error.textContent='Please fill in'+missing.label+'first so incomplete placeholders do not enter the prompt box.';const input=detail.querySelector('[data-field="'+missing.key+'"]');input.setAttribute('aria-invalid','true');input.focus();return false;}
      if(!editor.value.trim()){error.textContent='Prompt cannot be empty.';editor.focus();return false;}
      return true;
    }
    function apply(action){
      if(!valid())return;
      if(typeof options.onApply!=='function'){error.textContent='Prompt input is unavailable; close and try again.';return;}
      const payload={mode,text:editor.value.trim(),action,settings:selected.settings&&settingCheck&&settingCheck.checked?Object.assign({},selected.settings):null};
      try{options.onApply(payload);close(false);}catch(e){error.textContent='Failed to insert; close preset library and retry.';}
    }
    function renderDetail(p){
      selected=p;detail.replaceChildren();append.disabled=replace.disabled=!p;
      if(!p){detail.appendChild(el('div','hp-empty','No matching presets. Favorite presets to find them quickly under Favorites.'));return;}
      const e=edit(p),top=el('div','hp-detail-title'),name=el('div'),star=button((favorite(p.id)?'Favorited':'Favorite'),'hp-star'+(favorite(p.id)?' on':''),()=>{
        const before=saved.favorites.slice();saved.favorites=favorite(p.id)?saved.favorites.filter(id=>id!==p.id):saved.favorites.concat(p.id);
        if(!persist()){saved.favorites=before;error.textContent='Local storage unavailable; favorite was not saved.';return;}
        star.textContent=favorite(p.id)?'Favorited':'Favorite';star.classList.toggle('on',favorite(p.id));star.setAttribute('aria-pressed',String(favorite(p.id)));renderList(false);
      });star.setAttribute('aria-pressed',String(favorite(p.id)));
      name.append(el('div','hp-eyebrow',p.category),el('h3','',p.title),el('p','hp-description',p.summary));top.append(name,star);detail.append(top,el('div','hp-needs','Tip:'+p.needs));
      if(p.fields.length){const fields=el('div','hp-fields');p.fields.forEach(f=>{const label=el('label','hp-field',f.label+(f.required?' · Required':'')),input=el('input');input.type='text';input.maxLength=1000;input.value=e.values[f.key];input.dataset.field=f.key;input.placeholder=f.required?'Required before applying':'Customize for this task';input.addEventListener('input',()=>{e.values[f.key]=input.value;input.removeAttribute('aria-invalid');e.manual=null;editor.value=compile(p);error.textContent='';});label.appendChild(input);fields.appendChild(label);});detail.appendChild(fields);detail.appendChild(el('p','hp-description','Fill in the fields above before tweaking the prompt; changing fields regenerates the template text.'));}
      const editorHead=el('div','hp-editor-head');editorHead.append(el('span','','Helper Phrase · Editable'),button('Reset to Template','',()=>{e.manual=null;editor.value=compile(p);error.textContent='';}));
      editor=el('textarea','hp-editor');editor.setAttribute('aria-label','Preset prompt text');editor.spellcheck=false;editor.maxLength=10000;editor.value=e.manual===null?compile(p):e.manual;editor.addEventListener('input',()=>{e.manual=editor.value;error.textContent='';});detail.append(editorHead,editor);
      settingCheck=null;if(p.settings){const label=el('label','hp-setting');settingCheck=el('input');settingCheck.type='checkbox';settingCheck.checked=true;label.append(settingCheck,el('span','',settingLabel(p.settings)));detail.appendChild(label);}
      const save=el('div','hp-save');nameInput=el('input','hp-name');nameInput.maxLength=48;nameInput.placeholder='Name this prompt preset';nameInput.setAttribute('aria-label','My preset name');
      save.append(nameInput,button('Save to My Presets','hp-secondary',()=>{
        if(!valid())return;
        const title=nameInput.value.trim();if(!title){error.textContent='Enter a preset name so you can find it later.';nameInput.focus();return;}
        const duplicate=saved.custom.find(c=>c.mode===mode&&c.title===title);
        if(duplicate){error.textContent='That name already exists; please choose another.';nameInput.focus();return;}
        const c={id:'custom-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),mode,category:'My Presets',title,summary:'Custom templates saved locally',needs:'Verify reference assets and edit scope before running.',text:editor.value.trim(),fields:[],settings:selected.settings&&settingCheck&&settingCheck.checked?Object.assign({},selected.settings):null,custom:true};
        saved.custom.push(c);if(!persist()){saved.custom.pop();error.textContent='Local storage unavailable; preset was not saved.';return;}
        const cat=el('option','','My Presets');cat.value='My Presets';if(!Array.from(filter.select.options).some(o=>o.value===cat.value))filter.select.appendChild(cat);filter.search.value='';filter.select.value='My Presets';selected=c;renderList(true,c.id);
      }));detail.appendChild(save);
      if(p.custom)detail.appendChild(button('Delete Custom Preset','hp-muted-action',()=>{
        const previous=saved.custom.slice();saved.custom=saved.custom.filter(c=>c.id!==p.id);if(!persist()){saved.custom=previous;error.textContent='Delete failed; please try again.';return;}selected=null;renderList(true);
      }));
      error=el('p','hp-error');error.setAttribute('role','status');detail.appendChild(error);
    }
    function renderList(changeDetail,id){
      const found=filtered(mode,filter.search.value,filter.select.value);filter.count.textContent=found.length+' presets · '+items.filter(p=>p.mode===mode).length+' built-in';
      const next=found.find(p=>p.id===id)||found.find(p=>selected&&p.id===selected.id)||found[0]||null;
      list.replaceChildren();found.forEach(p=>list.appendChild(card(p,()=>{renderDetail(p);renderList(false);},next&&next.id===p.id)));if(!found.length)list.appendChild(el('div','hp-empty','No matching presets. Try keywords like phone, review, or consistency.'));
      if(changeDetail||(!next&&selected)||(next&&(!selected||next.id!==selected.id)))renderDetail(next);
    }
    filter=makeFilters(mode,()=>renderList(true));browser.append(filter.box,list);body.append(browser,detail);dialog.append(head,body,foot);overlay.appendChild(dialog);
    active={overlay,focus:document.activeElement,overflow:document.body.style.overflow};document.body.style.overflow='hidden';document.body.appendChild(overlay);
    overlay.addEventListener('click',ev=>{ev.stopPropagation();if(ev.target===overlay)close();});
    overlay.addEventListener('keydown',ev=>{
      ev.stopPropagation();
      if(ev.key==='Escape'){ev.preventDefault();close();return;}
      if(ev.key==='Enter'&&(ev.ctrlKey||ev.metaKey)){ev.preventDefault();return;}
      if(ev.key==='Tab'){
        const focusable=Array.from(dialog.querySelectorAll('button,input,select,textarea')).filter(n=>!n.disabled&&n.getClientRects().length);
        const first=focusable[0],last=focusable[focusable.length-1];if(ev.shiftKey&&document.activeElement===first){ev.preventDefault();last.focus();}else if(!ev.shiftKey&&document.activeElement===last){ev.preventDefault();first.focus();}
      }
    });
    renderList(true,options.id);filter.search.focus();
  }
  window.addEventListener('storage',ev=>{if(ev.key===KEY){saved=load();refreshMounts();}});
  window.StudioPrompts={open,mount,add,close,counts:()=>({image:items.filter(p=>p.mode==='image').length,video:items.filter(p=>p.mode==='video').length})};
})();
