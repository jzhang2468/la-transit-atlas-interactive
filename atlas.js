'use strict';
(() => {
  const busPrint = window.ATLAS_PRINT_SERVICE;
  const tocPrint = window.ATLAS_PRINT_TOC;
  const d = window.ATLAS_DATA && {...window.ATLAS_DATA,...busPrint};
  const chapters = window.ATLAS_CHAPTERS;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const fc = (features) => ({type:'FeatureCollection',features});
  const el = (tag, name, value) => {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  const maybeNumber = (v) => (typeof v === 'number' && Number.isFinite(v));
  const pct = (v) => maybeNumber(v) ? v.toFixed(1)+'%' : 'Unavailable';
  const number = new Intl.NumberFormat('en-US');
  const split = (s) => s.trim().split(/\s+/);
  const toggle = (target,value) => target.setAttribute('aria-pressed',String(value));
  const periodNames = {am:'Morning',mid:'Midday',pm:'Evening'};
  const periods = ['fri_am','fri_mid','fri_pm','sat_am','sat_mid','sat_pm'];
  const severeBreaks = [15,25,35,50];
  const severeLabels = ['Under 15%','15% to under 25%','25% to under 35%','35% to under 50%','50% or more'];
  const edgeViews = ['bonnie','centralave'];
  const times = {am:'7–9 a.m.',mid:'noon–2 p.m.',pm:'7–9 p.m.'};
  const imageryURL = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer';
  const viewpoints = {
    city:{label:'City',bounds:[[-118.675,33.69],[-118.15,34.335]]},
    valley:{label:'Valley',bounds:[[-118.625,34.10],[-118.275,34.335]]},
    central:{label:'Central LA',bounds:[[-118.435,33.98],[-118.155,34.149]]},
    south:{label:'South LA',bounds:[[-118.43,33.895],[-118.185,34.069]]},
    pair:{label:'Both tracts',bounds:[[-118.359,34.005],[-118.3285,34.025]]},
    west:{label:'2362.03',center:[-118.34677,34.01846],zoom:14.35},
    east:{label:'2361.01',center:[-118.33961,34.01473],zoom:14.35},
    ...tocPrint?.views
  };
  const defaults = ['severe','all','all','all','fri_mid','tiers'];
  const findingsChapter = chapters.length;
  const col = {
    canvas:'#e2e1e4', ground:'#f1f2f0', parks:'#e2e7de', water:'#e2e1e4',
    highNear:'#e62948', highFar:'#ecc4ca', lowerNear:'#878d90', lowerFar:'#e7e8e8',
    both:'#bd2644', burden:'#ecc4ca', vehicle:'#91999d', neither:'#e7e8e8', missing:'#f3f3f2',
    recording:'#575f63', zero:'#e62948', original:'#626467', geocoded:'#fe0128',
    filing:'#202123', ink:'#45494b', station:'#fafafa', contact:'#bc1d3a',
    tiers:tocPrint?.tierColors||['#eee2dd','#ebd3d3','#e4b9bd','#cc9ea8'],
    burdenRamp:['#edeceb','#f0d8da','#e5a9b2','#d86579','#b91f3b'],
    severeRamp:['#e8e7e6','#f1dadd','#e9b5bd','#d87789','#ba3450']
  };
  function chapterFromHash() {
    const match=location.hash.match(/^#chapter-([1-9]\d*)$/);
    const index=match?Number(match[1])-1:-1;
    return index>=0&&index<=findingsChapter?index:null;
  }
  const initial = chapterFromHash();
  const state = {chapter:initial??0, layer:null, view:null, area:false};
  const findingsPanel = $('#findings-panel');
  const skipLink = $('#skip-to-content');
  let map = null;
  let popup = null;
  let markerPreview = null;
  let previewKey = null;
  let hoverFrame = 0;
  let loaded = false;
  let markers = [];
  let mapLoadFailed = false;
  let pendingMapChange = null;
  const eastId = '06037236101';
  const westId = '06037236203';
  const landmark = 'DIR-2021-6163-TOC-SPP-HCA';
  const landmarkURL = 'https://planning.lacity.gov/pdiscaseinfo/Search/casenumber/'+landmark;
  const mappedCaseRecord = {
    proposed: '70 homes proposed · 7 proposed extremely low-income units',
    decision: 'Planning approval with conditions · April 13, 2022',
    parcel: 'Mapped point intersects APN 5032-007-019',
    tier: 'October 2017 reference: Tier 3 · Filing-date tier unknown'
  };

  function servicePeriod(val=state.layer) {
    const [day,window] = val.split('_');
    return {day,window,period: d?.serviceMeta?.periods?.[val],label:(day==='fri'?'Fri, Nov 6':'Sat, Nov 7')+' · '+times[window]};
  }
  function updateLabels() {
    const c=chapters[state.chapter];
    let title=c.mapTitle;
    let date=c.date;
    if (state.chapter===0 && state.layer!=='joint') {
      title={burden:'Rent burden',severe:'Severe rent burden',vehicle:'Renters without a vehicle'}[state.layer];
    }
    if (state.chapter===4) {
      date='Scheduled Metro bus service · '+servicePeriod().label+' (Pacific Time), 2026';
    }
    if (state.chapter===5 && edgeViews.includes(state.view)) {
      const edge=tocPrint?.boundaryCases.features.find(f=>f.properties.view===state.view)?.properties;
      if (edge) {
        title='TOC filing just across the tract boundary';
        date=edge.address+' · '+Number(edge.distance_m).toFixed(1)+' m outside the tract';
      }
    } else if (state.chapter===5) {
      const tract=tocPrint?.matchedTracts[state.view];
      if (tract) {
        const filings=tract.filings===1?'1 mapped filing':tract.filings+' mapped filings';
        date=tract.name+' · '+pct(tract.rent_burden)+' rent burden · '+pct(tract.rail_coverage_pct)+' rail coverage · '+filings;
      }
    }
    $('#story-title').textContent=title;
    $('#map-date').textContent=date;
    const action=$('#plate-action');
    const housing=state.chapter===0;
    const joint=housing&&state.layer==='joint';
    $('#housing-inset').hidden=!joint;
    const selected=housing?(joint?['severe','Explore severe rent burden']:['joint','View rent burden and vehicle overlap'])
      : state.chapter===4&&window.ATLAS_SERVICE_PLATE?['service-plate','Compare six service windows']
      : state.chapter===5&&window.ATLAS_TOC_PLATE?['toc-plate','Compare tracts and boundary details']:null;
    action.hidden=!selected;
    if (selected) {
      action.dataset.action=selected[0];
      action.textContent=selected[1];
      if (selected[0].endsWith('-plate')) action.setAttribute('aria-haspopup','dialog');
      else action.removeAttribute('aria-haspopup');
    }
  }
  function makeOption(label, val, handler, current) {
    const b=el('button','',label);
    b.type='button';
    b.dataset.option=val;
    toggle(b,current);
    b.addEventListener('click',handler);
    return b;
  }
  function setMode(v) {
    if (v===state.layer) return;
    transitionMap(()=>{
      state.layer=v;
      updateLabels();
      syncButtons();
      renderMap();
    });
  }
  function refreshOptions() {
    const root=$('#story-options');
    root.replaceChildren();
    const c=chapters[state.chapter];
    if (state.chapter===4) {
      root.append(el('h2','','Scheduled bus service'));
      const grid=el('div','service-options');
      grid.setAttribute('role','group');
      grid.setAttribute('aria-label','Day and time window');
      grid.append(el('span'),...Object.values(periodNames).map(n=>el('span','',n)));
      for (const [day,label] of [['fri','Friday'],['sat','Saturday']]) {
        grid.append(el('span','',label));
        for (const window of Object.keys(periodNames)) {
          const val=day+'_'+window;
          const n=d?.serviceMeta?.periods?.[val]?.tracts_at_least_50pct;
          const b=makeOption(n===undefined?'Go':String(n),val,()=>setMode(val),state.layer===val);
          b.setAttribute('aria-label',label+' '+periodNames[window]+', '+times[window]+(n===undefined?'':', '+n+' tracts'));
          grid.append(b);
        }
      }
      root.append(grid);
    } else {
      root.append(el('h2','','Map layer'));
      const list=el('div','option-list');
      list.setAttribute('role','group');
      list.setAttribute('aria-label','Map layer');
      for (const [value,label] of c.layers) list.append(makeOption(label,value,()=>setMode(value),state.layer===value));
      root.append(list);
    }
    if (state.chapter===5) {
      const cases=el('div','case-summary');
      for (const [view,id,label] of [['west',westId,'No mapped filing'],['east',eastId,'One mapped filing']]) {
        const b=el('button');
        b.type='button';
        b.dataset.case=view;
        b.append(el('strong','','Tract '+id.slice(5,9)+'.'+id.slice(9)),el('span','',label));
        toggle(b,state.view===view);
        b.addEventListener('click',()=>setView(view));
        cases.append(b);
      }
      root.append(cases);
      const citation=el('p','study-case');
      const filing=el('button','','View the filing at 4006 W Martin Luther King Jr Blvd');
      filing.type='button';
      filing.id='verified-filing';
      filing.addEventListener('click',openVerifiedFiling);
      filing.className='text-action';
      citation.append(filing);
      root.append(citation);
    }
  }
  function syncButtons() {
    $$('#story-options [data-option]').forEach(b=>toggle(b,b.dataset.option===state.layer));
    $$('#story-options [data-case]').forEach(b=>toggle(b,b.dataset.case===state.view));
    $$('#map-views [data-view]').forEach(b=>toggle(b,b.dataset.view===state.view));
    toggle($('#study-area'),state.area);
  }
  function showViewControls() {
    const container=$('#map-views');
    container.replaceChildren();
    for (const key of chapters[state.chapter].views) {
      const b=el('button','',viewpoints[key].label);
      b.type='button';
      b.dataset.view=key;
      b.addEventListener('click',()=>setView(key));
      container.append(b);
    }
  }
  function updateNav() {
    $$('#chapters [data-chapter]').forEach((b,i) => b.setAttribute('aria-current',i===state.chapter?'step':'false'));
  }
  function goToChapter(i, {changeHash=true}={}) {
    if (i<0 || i>findingsChapter) return;
    const fromFindings=state.chapter===findingsChapter;
    const showFindings=i===findingsChapter;
    const lastView=state.view;
    state.chapter=i;
    $('#map-panel').hidden=showFindings;
    findingsPanel.hidden=!showFindings;
    $('#study-area').hidden=showFindings;
    $('.map-tools').hidden=showFindings;
    skipLink.href=showFindings?'#findings-title':'#map';
    skipLink.textContent=showFindings?'Skip to findings':'Skip to the map';
    updateNav();
    if (changeHash) history.replaceState(null,'','#chapter-'+(i+1));
    if (showFindings) {
      findingsPanel.scrollTop=0;
      $('#findings-title').focus({preventScroll:true});
      return;
    }
    state.layer=defaults[i];
    state.view=chapters[i].views.includes(lastView)?lastView:i===5?'pair':'city';
    updateLabels();
    refreshOptions();
    showViewControls();
    syncButtons();
    if (fromFindings) map?.resize();
    renderMap();
    if (fromFindings && !map && !mapLoadFailed) makeMap();
    else if (fromFindings || state.view!==lastView) positionCamera(state.view,fromFindings);
  }
  function setView(v) {
    if (!viewpoints[v]) return;
    state.view=v;
    updateLabels();
    syncButtons();
    if (state.chapter===5) renderMap();
    else setLabelVisibility();
    positionCamera(v);
    $('.map-tools').open=false;
    $('#open-layers').focus({preventScroll:true});
  }
  function openVerifiedFiling() {
    const point=d?.historical?.features?.find(f=>f.properties.kind==='application'&&f.properties.case_no===landmark);
    if(!point||!loaded||state.chapter!==5) return;
    setView('east');
    const show=()=>{if(state.chapter===5&&state.view==='east') infoPopup({...point,layer:{id:'case-pin'}},point.geometry.coordinates);};
    if(map.isMoving()) map.once('moveend',show);
    else show();
  }
  function positionCamera(v, immediately=false) {
    if (!map) return;
    if (popup) popup.remove();
    const config=viewpoints[v];
    const mobile=window.innerWidth<=710;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration=immediately || reduced ? 0 : 830;
    if (config.bounds) {
      const pad=mobile ? {top:124,bottom:103,left:17,right:55} : {top:75,bottom:59,left:37,right:47};
      map.fitBounds(config.bounds,{padding:pad,maxZoom:edgeViews.includes(v)?18:14.5,duration,essential:false});
    } else {
      map.easeTo({center:config.center,zoom:mobile?config.zoom-.45:config.zoom,offset:[0,-12],duration,essential:false});
    }
  }
  function legendEntry(color,label,kind='tile',count='',opacity=1) {
    const li=el('li','legend-entry');
    const chip=el('i','swatch '+kind);
    chip.style.setProperty('--swatch',color);
    if(opacity<1) chip.style.opacity=String(opacity);
    chip.setAttribute('aria-hidden','true');
    li.append(chip,el('span','',label+(count?' ':'')));
    if(count) li.append(el('span','legend-count',count));
    return li;
  }
  function showLegend() {
    const L=$('#legend');
    let legendItems=[], note='';
    L.replaceChildren(el('h3','','Legend'));
    switch (state.chapter) {
      case 0:
        if (state.layer==='joint') {
          const table=el('table','legend-matrix');
          table.setAttribute('aria-label','Census tracts by rent burden and zero-vehicle share');
          const headers=table.createTHead().insertRow();
          headers.insertCell();
          for (const label of ['Lower rent burden','Higher rent burden']) {
            const header=el('th','',label);
            header.scope='col';
            headers.append(header);
          }
          const body=table.createTBody();
          for (const [label,cells] of [
            ['Higher zero-vehicle share',[[185,col.vehicle],[90,col.both]]],
            ['Lower zero-vehicle share',[[639,col.neither],[185,col.burden]]]
          ]) {
            const row=body.insertRow();
            const header=el('th','',label);
            header.scope='row';
            row.append(header);
            for (const [count,color] of cells) {
              const cell=row.insertCell();
              cell.textContent=count+' tracts';
              cell.style.setProperty('--swatch',color);
            }
          }
          const missing=el('ul','legend-list matrix-foot');
          missing.append(legendEntry(col.missing,'Estimate unavailable','hatch'));
          const note=el('p','legend-note','Higher = top quarter. Rent burden ≥67.53%; no vehicle ≥20.68%.');
          const finding=el('p','legend-note','65 of the 90 tracts high on both measures fall below the rail proximity threshold.');
          L.append(table,missing,note,finding);
          return;
        }
        {
          const labels=state.layer==='severe'?severeLabels:state.layer==='vehicle'
            ? ['Under 10%','10–<20%','20–<30%','30–<45%','45% or more']
            : ['Under 30%','30–<45%','45–<60%','60–<75%','75% or more'];
          const ramp=state.layer==='severe'?col.severeRamp:col.burdenRamp;
          legendItems=ramp.map((color,i)=>[color,labels[i]]);
        }
        legendItems.push([col.missing,'Estimate unavailable','hatch']);
        note={
          burden:'Cash renters paying at least 30% of income in gross rent.',
          severe:'Cash renters paying at least 50% of income in gross rent. In 94 tracts, at least half of cash-rent households with a computable ratio meet this definition.',
          vehicle:'Renter households reporting zero vehicles available.'
        }[state.layer];
        break;
      case 1: {
        legendItems=[
          [col.highNear,'High burden / greater proximity','tile','40'],
          [col.highFar,'High burden / lesser proximity','tile','235'],
          [col.lowerNear,'Lower burden / greater proximity','tile','144'],
          [col.lowerFar,'Lower burden / lesser proximity','tile','680'],
          [col.missing,'No valid burden estimate','hatch','9'],
          [col.ink,'Rail lines / station centroids','rail'],
          [col.ink,'City of Los Angeles boundary','boundary']
        ];
        const muted={high:[2,3],near:[1,3]}[state.layer];
        if(muted) for(const index of muted) legendItems[index].push(.32);
        note='High burden: top quartile, ≥67.53% of computed renter households.\nGreater proximity: ≥50% tract area within 800 m of rail.';
        break;
      }
      case 2:
        legendItems=[[col.ink,'Metro_stations','station']];
        if(state.layer!=='official')legendItems.push([col.geocoded,'TOC applications (geocoded)','ring']);
        if(state.layer!=='geocoded')legendItems.push([col.original,'TOC applications (official coordinates)','point']);
        legendItems.push(
          [col.ink,'Metro rail lines','line'],
          [col.ink,'City of Los Angeles boundary','boundary'],
          [col.ink,'800m station buffers','dash']
        );
        break;
      case 3:
        if(state.layer!=='present')legendItems.push([col.zero,'No recorded applications','tile','16 tracts']);
        if(state.layer!=='none')legendItems.push([col.recording,'One or more applications','tile','24 tracts']);
        legendItems.push(
          [col.lowerFar,'Other tract conditions','tile','1,059'],
          [col.missing,'No valid burden estimate','hatch','9'],
          [col.filing,'Recorded application (764 mapped)','point'],
          [col.ink,'Rail lines / station centroids','rail'],
          [col.ink,'City of Los Angeles boundary','boundary']
        );
        note='High burden: ≥67.53%; greater proximity: ≥50% tract-area coverage.';
        break;
      case 4: {
        legendItems=(busPrint?.coverageClasses||[]).map(({label,color})=>[color,label]);
        legendItems.push([col.ink,'Qualifying scheduled bus pickup','point'],[col.ink,'Headway example stop','ring']);
        const n=servicePeriod().period?.tracts_at_least_50pct;
        note='Share of tract area within 400 m of a qualifying Metro bus stop.';
        if (maybeNumber(n)) note+='\n'+n+' of 235 tracts have at least half their area covered.';
        break;
      }
      case 5: {
        const edge=edgeViews.includes(state.view);
        legendItems=edge||state.layer==='tiers'
          ? col.tiers.map((color,i)=>[color,'Tier '+(i+1)])
          : [[col.recording,'2361.01 · one mapped filing'],[col.zero,'2362.03 · no mapped filing']];
        legendItems.push(['#736969','Parcel','boundary'],[col.ink,edge?'Zero-record tract boundary':'Focus tract','boundary']);
        if(edge) legendItems.push([col.contact,'Mapped filing outside the tract','point'],[col.contact,'Point-to-boundary distance','line']);
        else legendItems.push([col.ink,'Rail station','ring'],[col.contact,'Verified case record','point'],[col.filing,'Other mapped filings','point']);
        note=edge||state.layer==='tiers'?'Tier overlay: October 2017 reference. Filing-date tier requires case verification.':'Application counts refer to the mapped inventory.';
        break;
      }
    }
    const list=el('ul','legend-list');
    for (const args of legendItems) list.append(legendEntry(...args));
    L.append(list);
    if(note) L.append(el('p','legend-note',note));
  }

  const eq=(key,value)=>['==',['get',key],value];
  const fcKind=(fs,kind)=>fc(fs.filter(f=>f.properties.kind===kind));
  const someNumber=(key)=>['has',key];
  function makeMap() {
    if (!d || !window.maplibregl) {
      $('#map-state').textContent='The map data could not load.';
      mapLoadFailed=true;
      return;
    }
    try {
      map = new maplibregl.Map({
        container:'map',
        style:{version:8,sources:{},layers:[{id:'ocean',type:'background',paint:{'background-color':col.canvas}}]},
        center:[-118.39,34.02],zoom:9.7,minZoom:8,maxZoom:18,maxBounds:[[-119.16,33.45],[-117.50,34.75]],
        maxPitch:0,pitchWithRotate:false,dragRotate:false,attributionControl:false,fadeDuration:0
      });
    } catch(e) {
      mapLoadFailed=true;
      $('#map-state').textContent='Interactive map rendering is unavailable on this device.';
      return;
    }
    const attribution=new maplibregl.AttributionControl({compact:true,customAttribution:'U.S. Census · LA Metro · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>'});
    map.addControl(attribution,'bottom-right');
    map.addControl(new maplibregl.ScaleControl({maxWidth:82,unit:'metric'}),'bottom-left');
    map.addControl(new maplibregl.NavigationControl({showCompass:false}),'bottom-right');
    map.on('error',({error})=>{
      console.error(error);
      if (!loaded) $('#map-state').textContent='The map could not load.';
    });
    window.atlasMap=map;
    map.on('load',()=>{
      buildLayers();
      loaded=true;
      if (state.chapter!==findingsChapter) {
        renderMap();
        positionCamera(state.view,true);
      }
      addLabels();
      if (!$('#atlas-cover').hidden) drawCover();
      $('#map-state').hidden=true;
      $('#map').dataset.ready='true';
    });
  }
  function buildLayers() {
    const hist=d.historical.features;
    const example=busPrint?.serviceMeta.exampleStop;
    const grouped={
      context:d.context, tracts:d.tracts, boundary:d.boundary, service:d.service||fc([]), pickups:d.pickups||fc([]),
      roads:d.roads, cases:d.caseTracts, tiers:tocPrint?.tiers||fc([]), applications:fcKind(hist,'application'),
      'example-stop':fc(example?[{type:'Feature',properties:{id:example.stopId,name:example.name},
        geometry:{type:'Point',coordinates:example.coordinates}}]:[]),
      'case-parcels':tocPrint?.parcels||fc([]),
      'verified-parcel':tocPrint?.featuredParcel||fc([]),
      'edge-tracts':tocPrint?.detailTracts||fc([]),
      'edge-cases':tocPrint?.boundaryCases||fc([]),
      'edge-gaps':tocPrint?.gapLines||fc([]),
      reference:fc(hist.filter(f=>split('rail_line station station_buffer baseline_line baseline_station baseline_buffer').includes(f.properties.kind)))
    };
    for (const [id,data] of Object.entries(grouped)) map.addSource(id,{type:'geojson',data,tolerance:id==='roads'?.16:.28});
    map.addSource('boundary-link',{type:'geojson',data:fc([])});
    const layer=(id, type, source, paint, filter=null, extra={})=>{
      map.addLayer({id,type,source,paint,...(filter?{filter}:{}),...extra});
    };
    layer('ground','fill','context',{'fill-color':col.ground},eq('kind','land'));
    layer('parks','fill','context',{'fill-color':col.parks,'fill-opacity':.78},eq('kind','park'));
    layer('water','fill','context',{'fill-color':col.water},eq('kind','water'));
    layer('street','line','context',{'line-color':'#ffffff','line-opacity':.8,'line-width':['interpolate',['linear'],['zoom'],8,.23,10,.71,13,1.5]},eq('kind','road'));
    layer('highway-outline','line','context',{'line-color':'#c9cbca','line-width':['interpolate',['linear'],['zoom'],8,.39,10,1.05,14,2.5],'line-opacity':.51},eq('kind','highway'));
    layer('highway','line','context',{'line-color':'#fff','line-width':['interpolate',['linear'],['zoom'],8,.24,10,.53,14,1.7],'line-opacity':.67},eq('kind','highway'));
    layer('coast','line','context',{'line-color':'#b8bcba','line-width':.65},eq('kind','coast'));
    // Display 256-pixel imagery tiles at 512 pixels to soften photographic detail.
    map.addSource('aerial-imagery',{
      type:'raster',tileSize:512,maxzoom:15,
      tiles:[imageryURL+'/tile/{z}/{y}/{x}'],
      attribution:'<a href="'+imageryURL+'" target="_blank" rel="noopener">Esri</a>, Vantor, Earthstar Geographics, and the GIS User Community'
    });
    layer('project-basemap','raster','aerial-imagery',{
      'raster-resampling':'linear',
      'raster-saturation':-.94,
      'raster-contrast':-.08,
      'raster-brightness-min':.68,
      'raster-brightness-max':.99,
      'raster-opacity':.87,
      'raster-fade-duration':150
    });
    // Keep one continuous photographic surface across the city boundary.
    const cityPolygons=d.boundary.features.flatMap(({geometry:g})=>g.type==='MultiPolygon'?g.coordinates:[g.coordinates]);
    const mapBounds=[[-120,32],[-116,32],[-116,36],[-120,36],[-120,32]];
    const maskRings=[[mapBounds,...cityPolygons.map(poly=>poly[0])],...cityPolygons.flatMap(poly=>poly.slice(1).map(hole=>[hole]))];
    map.addSource('study-mask',{type:'geojson',data:fc([{type:'Feature',properties:{},geometry:{type:'MultiPolygon',coordinates:maskRings}}])});
    layer('outside-study','fill','study-mask',{'fill-color':'#ffffff','fill-opacity':.09,'fill-antialias':false});
    layer('city-fill','fill','boundary',{'fill-color':col.highFar,'fill-opacity':0});
    layer('tract-color','fill','tracts',{'fill-color':col.neither,'fill-opacity':.87});
    const hatch=document.createElement('canvas');
    hatch.width=hatch.height=12;
    const pen=hatch.getContext('2d');
    pen.clearRect(0,0,12,12);
    pen.strokeStyle='#b8b9b8';
    pen.lineWidth=1;
    for(const i of [-12,0,12]) {pen.beginPath();pen.moveTo(i,12);pen.lineTo(i+12,0);pen.stroke();}
    map.addImage('tract-no-data',pen.getImageData(0,0,12,12));
    layer('tract-unavailable','fill','tracts',{'fill-pattern':'tract-no-data','fill-opacity':.72},eq('bivClass','no-data'));
    layer('service-color','fill','service',{'fill-color':'#dbdcd8','fill-opacity':.9});
    layer('tier-fill','fill','tiers',{'fill-color':['match',['get','tier'],1,col.tiers[0],2,col.tiers[1],3,col.tiers[2],4,col.tiers[3],col.lowerFar],'fill-opacity':.86});
    layer('case-fill','fill','cases',{'fill-color':['match',['get','toc'],'recorded',col.recording,'none',col.zero,col.lowerFar],'fill-opacity':.76});
    layer('baseline-coverage','fill','reference',{'fill-color':'#92979a','fill-opacity':.045},eq('kind','baseline_buffer'));
    layer('tract-edge','line','tracts',{'line-color':'#fff','line-opacity':.64,'line-width':['interpolate',['linear'],['zoom'],9,.41,12,1.0]});
    layer('case-parcel-lines','line','case-parcels',{'line-color':'#736969','line-opacity':.68,
      'line-width':['interpolate',['linear'],['zoom'],12,.4,17,1.15]},null,{minzoom:11.8});
    layer('case-streets','line','roads',{'line-color':'#ffffff','line-opacity':.95,'line-width':['interpolate',['linear'],['zoom'],11,.37,15,1.75]});
    layer('city-line','line','boundary',{'line-color':'#616664','line-opacity':.78,'line-width':.85});
    layer('city-focus','line','boundary',{'line-color':col.contact,'line-width':2.3,'line-opacity':.97});
    layer('baseline-track','line','reference',{'line-color':col.ink,'line-width':['interpolate',['linear'],['zoom'],8,1,12,1.8],'line-opacity':.88,'line-dasharray':[3,2]},eq('kind','baseline_line'));
    layer('baseline-station','circle','reference',{'circle-color':col.station,'circle-radius':['interpolate',['linear'],['zoom'],9,1.65,13,3.5],'circle-stroke-color':col.ink,'circle-stroke-width':.72},eq('kind','baseline_station'));
    layer('archive-track','line','reference',{'line-color':col.ink,'line-width':1.3,'line-opacity':.69,'line-dasharray':[3,2]},eq('kind','rail_line'));
    layer('archive-ring','line','reference',{'line-color':col.ink,'line-width':.85,'line-opacity':.52,'line-dasharray':[2,1.4]},eq('kind','station_buffer'));
    layer('archive-station','circle','reference',{'circle-color':col.station,'circle-radius':1.7,'circle-stroke-color':col.ink,'circle-stroke-width':.7},eq('kind','station'));
    layer('service-stops','circle','pickups',{'circle-color':col.ink,'circle-opacity':.72,'circle-radius':['interpolate',['linear'],['zoom'],9,.95,10,1.7,13,3.25],'circle-stroke-width':.4,'circle-stroke-color':'#fff'},null,{minzoom:9});
    layer('service-example','circle','example-stop',{'circle-color':'#fcfbf8','circle-radius':4,'circle-stroke-color':col.ink,'circle-stroke-width':1.65});
    layer('case-boundary','line','cases',{'line-color':col.ink,'line-width':2.35,'line-opacity':.94});
    layer('case-outline','line','cases',{'line-color':'#fbfbf7','line-width':1,'line-dasharray':[4,2]});
    layer('filing','circle','applications',{'circle-radius':['interpolate',['linear'],['zoom'],8,1.7,10,2.55,13,4,15,5],
      'circle-color':col.filing,
      'circle-opacity':.93,
      'circle-stroke-width':.35,
      'circle-stroke-color':'#ffffff'});
    layer('case-halo','circle','applications',{'circle-radius':11,'circle-color':'#fff','circle-opacity':.8,'circle-stroke-color':col.ink,'circle-stroke-width':1.1},eq('case_no',landmark));
    layer('case-pin','circle','applications',{'circle-radius':5,'circle-color':col.contact,'circle-stroke-color':'#fff','circle-stroke-width':1.25},eq('case_no',landmark));
    layer('case-verified-parcel','line','verified-parcel',{'line-color':col.contact,'line-width':1.9});
    layer('edge-boundary','line','edge-tracts',{'line-color':col.ink,'line-width':2.2});
    layer('edge-distance','line','edge-gaps',{'line-color':col.contact,'line-width':2,'line-dasharray':[2,1.6]});
    layer('edge-pin','circle','edge-cases',{'circle-color':col.contact,'circle-radius':6,'circle-stroke-color':'#fff','circle-stroke-width':1.45});
    const mouseHover=window.matchMedia('(any-hover: hover)');
    let hoverPoint;
    function inspectAt(point,radius) {
      clearMarkerPreview();
      const layers=activeHitLayers();
      if (!layers.length) return false;
      const marker=nearestMarker(point,layers,radius);
      const xy=[point.x,point.y];
      const feature=marker || map.queryRenderedFeatures(xy,{layers})[0];
      if (feature) infoPopup(feature,marker?marker.geometry.coordinates:map.unproject(xy));
      else popup?.remove();
      return Boolean(feature);
    }
    map.on('click',e=>{
      const touch=e.originalEvent?.pointerType==='touch'||e.originalEvent?.sourceCapabilities?.firesTouchEvents||!mouseHover.matches;
      inspectAt(e.point,touch?12:5);
    });
    map.on('mousemove',e=>{
      if (!mouseHover.matches || e.originalEvent?.buttons || map.isMoving()) return;
      hoverPoint=e.point;
      if (hoverFrame) return;
      hoverFrame=requestAnimationFrame(()=>{
        hoverFrame=0;
        const layers=activeHitLayers();
        if (!layers.length) return;
        const marker=nearestMarker(hoverPoint,layers,5);
        const clickable=marker || map.queryRenderedFeatures(hoverPoint,{layers}).length;
        map.getCanvas().style.cursor=clickable?'pointer':'';
        if (!marker || popup?.isOpen()) { clearMarkerPreview(); return; }
        showMarkerPreview(marker);
      });
    });
    map.getCanvas().addEventListener('mouseleave',clearMarkerPreview);
    map.on('movestart',clearMarkerPreview);
    const mapElement=map.getContainer(),canvas=map.getCanvas();
    const keyHint=el('span','sr-only','Use arrow keys on the map canvas to pan. Press Enter to inspect the center of the map and Escape to close details.');
    keyHint.id='map-inspection-hint';
    const keyStatus=el('span','sr-only');
    keyStatus.setAttribute('role','status');
    mapElement.append(keyHint,keyStatus);
    for (const target of [mapElement,canvas]) {
      const previous=target.getAttribute('aria-describedby');
      target.setAttribute('aria-describedby',[previous,keyHint.id].filter(Boolean).join(' '));
    }
    mapElement.addEventListener('keydown',event=>{
      if (event.key!=='Enter' || event.repeat || (event.target!==mapElement && event.target!==canvas)) return;
      event.preventDefault();
      const center={x:canvas.clientWidth/2,y:canvas.clientHeight/2};
      if (!inspectAt(center,8)) {
        keyStatus.textContent='No selectable feature at the center. Use the arrow keys to move the map.';
        return;
      }
      keyStatus.textContent='';
      popup.once('close',()=>{
        if (document.activeElement===document.body) canvas.focus({preventScroll:true});
      });
    });
    document.addEventListener('keydown',event=>{
      if (event.key==='Escape' && !$('#reading-dialog').open) {
        clearMarkerPreview();
        popup?.remove();
      }
    });
  }

  function adjust(id, prop, value) { if (map.getLayer(id)) map.setPaintProperty(id,prop,value); }
  function only(id, filter) { if (map.getLayer(id)) map.setFilter(id,filter); }
  const viewLayers=split('tract-color tract-unavailable service-color service-example tier-fill case-fill baseline-coverage tract-edge baseline-track baseline-station archive-track archive-ring archive-station service-stops case-streets case-boundary case-outline case-parcel-lines case-verified-parcel edge-boundary edge-distance edge-pin filing case-halo case-pin city-focus');
  function setVisibility(visible) {
    for (const id of viewLayers) map.setLayoutProperty(id,'visibility',visible.has(id)?'visible':'none');
  }
  function renderMap() {
    showLegend();
    if (!loaded || !map) return;
    clearMarkerPreview();
    if (popup) popup.remove();
    const v=new Set(['tract-edge']);
    const switchOn=(...names)=>names.forEach(n=>v.add(n));
    const base=()=>switchOn('baseline-track','baseline-station');
    if (state.area) switchOn('city-focus');
    adjust('city-fill','fill-opacity',state.area?.11:0);
    adjust('city-line','line-opacity',state.chapter===5?.28:.8);
    const step=state.chapter,value=state.layer;
    const housingKey=value==='vehicle'?'noCar':value;
    only('tract-unavailable',step===0&&value!=='joint'
      ? eq(housingKey,null)
      : eq('bivClass','no-data'));
    // Coordinate provenance is encoded only in the inventory. The other two filing views use one point symbol.
    if (step===2 || step===3 || step===5) {
      const bySource=step===2;
      adjust('filing','circle-radius',bySource
        ? ['interpolate',['linear'],['zoom'],8,.7,10,1.05,13,3,15,4.6]
        : ['interpolate',['linear'],['zoom'],8,.65,10,1.15,13,2.65,15,4]);
      adjust('filing','circle-color',bySource?['match',['get','source'],'geocoded','#fff5f5',col.original]:col.filing);
      adjust('filing','circle-stroke-color',bySource?['match',['get','source'],'geocoded',col.geocoded,'#fff']:'#fff');
      adjust('filing','circle-stroke-width',bySource?['match',['get','source'],'geocoded',.95,.2]:.25);
    }
    if (step===0) {
      switchOn('tract-color','tract-unavailable');
      const band=(key,stops,ramp)=>['case',['all',['has',key],['!=',['get',key],null]],
        ['step',['to-number',['get',key],0],ramp[0],...stops.flatMap((stop,i)=>[stop,ramp[i+1]])],col.missing];
      const breaks=value==='severe'?severeBreaks:value==='vehicle'?[10,20,30,45]:[30,45,60,75];
      const color=value==='joint' ? ['match',['get','bivClass'],'both',col.both,'burden',col.burden,'vehicle',col.vehicle,'neither',col.neither,col.missing]
        : band(housingKey,breaks,value==='severe'?col.severeRamp:col.burdenRamp);
      adjust('tract-color','fill-color',color);
      adjust('tract-color','fill-opacity',value==='joint'
        ? ['match',['get','bivClass'],'both',.92,'burden',.77,'vehicle',.80,'neither',.53,.38]
        : .82);
    } else if (step===1) {
      switchOn('tract-color','tract-unavailable','baseline-coverage');
      base();
      adjust('tract-color','fill-color',['match',['get','railClass'],'high-near',col.highNear,'high-far',col.highFar,'lower-near',col.lowerNear,'lower-far',col.lowerFar,col.missing]);
      const vis=value==='high'?['in',['get','railClass'],['literal',['high-near','high-far']]]:
        value==='near'?['in',['get','railClass'],['literal',['high-near','lower-near']]]:null;
      // These class opacities are the QGIS export's own graphics-state alpha values.
      const plateOpacity=['match',['get','railClass'],'high-near',.8314,'high-far',.6510,'lower-near',.7490,'lower-far',.1412,.6];
      adjust('tract-color','fill-opacity',vis?['case',vis,plateOpacity,.11]:plateOpacity);
    } else if (step===2) {
      switchOn('filing','archive-track','archive-ring','archive-station');
      only('filing',value==='all'?null:eq('source',value));
      adjust('filing','circle-opacity',.9);
    } else if (step===3) {
      switchOn('tract-color','tract-unavailable','filing');
      base();
      const present=value==='none'?col.lowerFar:col.recording;
      const zero=value==='present'?col.lowerFar:col.zero;
      adjust('tract-color','fill-color',['match',['coalesce',['get','toc'],'other'],'recorded',present,'none',zero,col.lowerFar]);
      adjust('tract-color','fill-opacity',['match',['coalesce',['get','toc'],'other'],'recorded',.8392,'none',.8784,.0706]);
      only('filing',null);
      adjust('filing','circle-opacity',.85);
    } else if (step===4&&busPrint) {
      switchOn('service-color','service-stops','service-example');
      const coverage=['to-number',['get',value],0];
      const colors=busPrint.coverageClasses.map(c=>c.color);
      adjust('service-color','fill-color',['case',['<=',coverage,0],colors[0],
        ['step',coverage,colors[1],25,colors[2],50,colors[3],75,colors[4]]]);
      only('service-stops',['in',value,['coalesce',['get','periods'],['literal',[]]]]);
    } else if (step===5) {
      v.delete('tract-edge');
      switchOn('case-parcel-lines','case-streets');
      if (edgeViews.includes(state.view)) {
        switchOn('tier-fill','edge-boundary','edge-distance','edge-pin');
        for (const id of ['edge-boundary','edge-distance','edge-pin']) only(id,eq('view',state.view));
      } else {
        switchOn('filing','case-boundary','case-outline','case-halo','case-pin','case-verified-parcel');
        switchOn(value==='tiers'?'tier-fill':'case-fill');
        base();
        only('filing',null);
        adjust('filing','circle-opacity',.72);
      }
    }
    setVisibility(v);
    if(markers.length) setLabelVisibility();
  }

  function activeHitLayers() {
    if (!loaded) return [];
    const active=['edge-pin','case-pin','service-example','filing','service-stops','case-fill','case-boundary','edge-boundary','tier-fill','service-color','tract-color'];
    return active.filter(id=>map.getLayoutProperty(id,'visibility')==='visible');
  }
  const markerLayers=new Set(['edge-pin','case-pin','service-example','filing','service-stops']);
  function nearestMarker(point,layers,radius) {
    const visible=layers.filter(id=>markerLayers.has(id));
    if (!visible.length) return null;
    const area=[[point.x-radius,point.y-radius],[point.x+radius,point.y+radius]];
    let closest=null;
    let distance=Infinity;
    for (const feature of map.queryRenderedFeatures(area,{layers:visible})) {
      const pixel=map.project(feature.geometry.coordinates);
      const d=(pixel.x-point.x)**2+(pixel.y-point.y)**2;
      if (d<distance || (d===distance && feature.layer.id==='case-pin')) {
        closest=feature;
        distance=d;
      }
    }
    return closest;
  }
  function clearMarkerPreview() {
    if (hoverFrame) cancelAnimationFrame(hoverFrame);
    hoverFrame=0;
    markerPreview?.remove();
    markerPreview=null;
    previewKey=null;
  }
  function showMarkerPreview(feature) {
    const p=feature.properties;
    const layer=feature.layer.id;
    const key=layer+'|'+(p.case_no||p.id||feature.geometry.coordinates.join(','));
    if (previewKey===key) return;
    const content=el('div','marker-preview-body');
    let title,meta,note;
    if (layer==='service-example') {
      const example=busPrint.serviceMeta.exampleStop;
      title=example.name;
      meta='Metro '+example.route+' '+example.direction;
      note='Longest scheduled gap · '+servicePeriod().period.max_gap_minutes+' min';
    } else if (layer==='edge-pin') {
      title=p.address;
      meta=p.case_id;
      note=Number(p.distance_m).toFixed(1)+' m from the zero-record tract boundary.';
    } else if (layer==='service-stops') {
      title=p.name||'Qualifying pickup';
      meta='Metro bus · '+servicePeriod().label;
      note='At least one route and direction meets the scheduled gap rule for this window.';
    } else {
      title=p.address||p.case_no||'Mapped TOC application';
      meta='TOC filing'+(p.filed_date?' · '+p.filed_date:'');
      note=p.case_no===landmark?mappedCaseRecord.proposed:p.source==='official'?'Location from source coordinates':'Location matched from address';
    }
    content.append(el('strong','marker-preview-title',title),el('span','marker-preview-meta',meta),el('span','marker-preview-note',note));
    previewKey=key;
    if (!markerPreview) {
      markerPreview=new maplibregl.Popup({className:'marker-preview',closeButton:false,closeOnClick:false,focusAfterOpen:false,offset:11,maxWidth:'248px'});
    }
    markerPreview.setLngLat(feature.geometry.coordinates).setDOMContent(content).addTo(map);
    markerPreview.getElement().setAttribute('aria-hidden','true');
  }
  function infoPopup(feature,anchor) {
    clearMarkerPreview();
    const p=feature.properties;
    const content=el('div','');
    const add=(value)=>content.append(el('span','popup-stat',value));
    const layer=feature.layer.id;
    if(layer==='edge-pin') {
      content.append(el('strong','popup-title',p.address));
      add(p.case_id);
      add(Number(p.distance_m).toFixed(1)+' m outside the focus tract');
      content.append(el('p','popup-note','Distance from the mapped filing point to the tract boundary.'));
    } else if(layer==='service-example') {
      const example=busPrint.serviceMeta.exampleStop;
      content.append(el('strong','popup-title',example.name));
      add('Metro '+example.route+' '+example.direction+' · Stop '+example.stopId);
      add(servicePeriod().label+' (Pacific Time)');
      add('Longest scheduled gap · '+servicePeriod().period.max_gap_minutes+' minutes');
      content.append(el('p','popup-note','One stop and route direction from the dated Metro schedule.'));
    } else if(layer==='filing'||layer==='case-pin') {
      content.append(el('strong','popup-title',p.address||'Mapped TOC application'));
      add(p.case_no||p.case_id||'Case ID unavailable');
      add('Filed '+(p.filed_date||'date unavailable'));
      add(p.source==='official'?'Location from source coordinates':'Location matched from address');
      if(p.case_no===landmark) {
        add(mappedCaseRecord.proposed);
        content.append(el('p','popup-note',mappedCaseRecord.decision));
        add(mappedCaseRecord.parcel);
        add(mappedCaseRecord.tier);
        add('Construction status unknown');
      }
      const url=p.case_no===landmark?landmarkURL:p.case_url;
      if(typeof url==='string'&&url.startsWith('https://planning.lacity.gov/')) {
        const link=el('a','','View City Planning case');
        link.href=url;
        link.target='_blank';
        link.rel='noopener noreferrer';
        content.append(link);
      }
    } else if(layer==='service-stops') {
      content.append(el('strong','popup-title',p.name||'Qualifying pickup'));
      add('Metro bus');
      add(servicePeriod().label);
      content.append(el('p','popup-note','At least one route and direction meets the scheduled gap rule for this window.'));
    } else if(layer==='tier-fill') {
      content.append(el('strong','popup-title','TOC Tier '+p.tier));
      add('October 2017 reference geometry');
      content.append(el('p','popup-note','Parcel- and filing-specific eligibility requires case verification.'));
    } else {
      const tract=d.tracts.features.find(f=>f.properties.geoid===p.geoid)?.properties || p;
      const hist=d.historical.features.find(f=>f.properties.kind==='tract'&&f.properties.geoid===p.geoid)?.properties;
      content.append(el('strong','popup-title','Tract '+(tract.name||p.tract||p.geoid)));
      add('Rent burden · '+pct(tract.burden));
      add('Severe burden · '+pct(tract.severe));
      add('Renters without a vehicle · '+pct(tract.noCar));
      if(maybeNumber(hist?.rail_coverage_pct) && state.chapter!==0) add('Original rail area coverage · '+pct(hist.rail_coverage_pct));
      if([3,5].includes(state.chapter) && hist) add('Mapped TOC filings · '+number.format(hist.filings));
      if(state.chapter===4) add('Area within 400 m of qualifying bus stops · '+pct(p[state.layer]));
    }
    if(popup) popup.remove();
    popup=new maplibregl.Popup({className:'marker-detail',closeOnClick:false,offset:11,maxWidth:'285px'}).setLngLat(anchor).setDOMContent(content).addTo(map);
  }
  function addLabels() {
    const points=[
      ['SAN FERNANDO VALLEY',[-118.477,34.226],'city'],['Van Nuys',[-118.443,34.195],'valley'],
      ['North Hollywood',[-118.373,34.175],'valley'],['Hollywood',[-118.335,34.103],'central'],
      ['LOS ANGELES',[-118.251,34.062],'city'],['Koreatown',[-118.302,34.066],'central'],
      ['South LA',[-118.302,33.977],'south'],['San Pedro',[-118.29,33.736],'south'],
      ['Pacific Ocean',[-118.515,33.945],'city'],['2361.01',[-118.33939,34.014],'case'],
      ['2362.03',[-118.34692,34.01846],'case']
    ];
    markers=points.map(([text,point,role]) => {
      const node=el('span','place-mark '+(role==='case'?'case-tag':role==='city'?'place-core':''),text);
      node.setAttribute('aria-hidden','true');
      return {role,node,marker:new maplibregl.Marker({element:node,anchor:'center'}).setLngLat(point).addTo(map)};
    });
    setLabelVisibility();
  }
  function setLabelVisibility() {
    markers.forEach(({role,node})=> node.hidden=state.chapter===5
      ? role!=='case'||edgeViews.includes(state.view)
      : role==='case'||(state.view==='city'&&node.textContent==='Koreatown'));
  }

  const sources = [
    ['ACS table B25070 · rent burden','https://api.census.gov/data/2023/acs/acs5/groups/B25070.html'],
    ['ACS table B25044 · tenure and vehicle availability','https://api.census.gov/data/2023/acs/acs5/groups/B25044.html'],
    ['U.S. Census · 2023 TIGER/Line geography','https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.2023.html'],
    ['LA Metro · static GTFS schedule data','https://developer.metro.net/gtfs-schedule-data/'],
    ['Archived Metro bus snapshot','https://www.transit.land/data/feeds/f-9q5-metro~losangeles/versions/100b987e7342a61627010a7d2183fd2367f76861'],
    ['Archived Metro rail snapshot','https://www.transit.land/data/feeds/f-9q5-metro~losangeles~rail/versions/9e479b26b362bc392dbee4851735f15cafa849e5'],
    ['LA City Planning · October 2017 TOC tier reference','https://services1.arcgis.com/tzwalEyxl2rpamKs/ArcGIS/rest/services/TOC_Tiers_Oct2017_new/FeatureServer'],
    ['City of Los Angeles BOE · assessor parcel reference','https://maps.lacity.org/lahub/rest/services/Landbase_Information/MapServer/7'],
    ['City Planning · 4006 W Martin Luther King Jr Blvd case',landmarkURL],
    ['Esri World Imagery · satellite and aerial basemap',imageryURL],
    ['MapLibre GL JS','https://maplibre.org/maplibre-gl-js/docs/'],
    ['OpenStreetMap map context','https://www.openstreetmap.org/copyright']
  ];
  function showDialog(type) {
    const dialog=$('#reading-dialog'),body=$('#dialog-body');
    body.replaceChildren();
    dialog.classList.toggle('plate-dialog',type==='service-plate'||type==='toc-plate');
    const heading=(s)=>body.append(el('h3','',s));
    const para=(s)=>body.append(el('p','',s));
    if(type==='service-plate') {
      $('#dialog-title').textContent='Transit Service Beyond Rail';
      window.ATLAS_SERVICE_PLATE.render(body,{activeKey:state.layer,select(key){
        if(!periods.includes(key)) return;
        dialog.close();
        setMode(key);
      }});
    } else if(type==='toc-plate') {
      $('#dialog-title').textContent='TOC Eligibility and Recorded Filings';
      window.ATLAS_TOC_PLATE.render(body,{activeKey:state.view,select(key){
        if(!viewpoints[key]) return;
        dialog.close();
        setView(key);
      },showCase(){
        dialog.close();
        openVerifiedFiling();
      }});
    } else {
      $('#dialog-title').textContent='Data and methods';
      heading('Study geography');
      para('The study follows 1,108 whole census tracts in the original Housing Pressure and Rail Proximity map. Census ratios are available for 1,099. The city outline shows jurisdiction. Whole-tract comparisons retain tracts that cross the city boundary.');
      para('The aerial imagery provides geographic context inside and outside Los Angeles. Its colors, contrast and display resolution are reduced to keep the study layers legible.');
      heading('Housing and rail');
      para('ACS 2019–2023 ratios use cash-rent households with a computable rent-to-income ratio for rent burden, and all renter households in the vehicle tenure table for zero-vehicle share. Rent burden begins at 30% of income and severe burden at 50%. Higher burden at the tract scale begins at 67.53% of households, after rounding. The original rail comparison uses 800 m straight-line station buffers and a 50% whole-area rule. The station symbols and linework were recovered from the original geographic PDF, and the reconstructed area classification reproduces all 1,099 tracts with valid estimates. The early filings map uses the archive’s separate transit reference.');
      heading('Application coverage');
      para('Archive 610 LA Transit Housing and Mobility contains 798 distinct base case IDs. Of these, 578 had source coordinates, 186 had matched address coordinates, 30 were held for review and 4 lacked an address. Spatially joining the 764 placed records reproduces 24 tracts with at least one filing and 16 with none in the high-burden rail-proximate subset. The City Planning report discussed in the correspondence covers discretionary cases; by-right records are maintained separately. The case counts represent mapped filings in this inventory. They do not establish completed units.');
      heading('Service windows');
      para('The October 30, 2026 archive provides scheduled Metro bus service for Friday November 6 and Saturday November 7, 2026. A stop qualifies if one bus route and direction has departures bracketing the entire selected window with no intervening gap greater than 15 minutes. Coverage is the share of a whole tract inside dissolved straight-line 400 m buffers around qualifying bus stops. The analysis compares all six windows across the original 235 high-burden tracts below the historical rail threshold. The headway chart uses one stop and direction, Metro 233 northbound at Van Nuys / Sherman Way. Times are Pacific.');
      heading('Neighborhood pair');
      para('The adjoining tracts 2361.01 and 2362.03 have comparable rent burden (79.0% and 78.1%) and historical rail coverage (76.4% and 76.7%). Their mapped filing counts are one and zero. The verified case proposes 70 homes with seven extremely low-income units and was approved with conditions on April 13, 2022. The mapped case point intersects APN 5032-007-019. The October 2017 reference shows Tier 3 at that point. Filing-date tier and construction status are unknown.');
      para('The boundary details are two separate zero-record tracts. The nearest mapped applications sit 14.8 m outside tract 2094.03 at 805 S Bonnie Brae Street and 13.9 m outside tract 2264.20 at 2106 S Central Avenue. Distances are from mapped points to the tract boundary, measured in NAD83 / UTM zone 11N.');
      heading('Sources');
      const ul=el('ul');
      for(const [label,url] of sources) {
        const li=el('li'),a=el('a','',label);
        a.href=url;
        a.target='_blank';
        a.rel='noopener noreferrer';
        li.append(a);
        ul.append(li);
      }
      body.append(ul);
      const credit=el('a','','Code and production credits');
      credit.href='CODE-SOURCES.txt';
      body.append(credit);
    }
    if(!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
    body.scrollTop=0;
  }

  let coverFrame=0;
  let coverGeneration=0;
  let coverResizeFrame=0;
  let foldPosition=0;
  let foldTarget=0;
  let foldInFlight=false;
  let returnToFoldControl=false;
  let sheetTexture=null;
  let clothRenderer=null;
  let rendererAttempted=false;

  const clampFold=n=>Math.max(0,Math.min(1,n));
  const foldSmooth=(a,b,n)=>{const t=clampFold((n-a)/(b-a));return t*t*(3-2*t);};
  const foldMix=(a,b,t)=>a+(b-a)*t;

  function makeCoverSheet(width,height) {
    const sheet=document.createElement('canvas');
    sheet.width=width;
    sheet.height=height;
    return sheet;
  }

  function createClothRenderer() {
    const canvas=document.createElement('canvas');
    canvas.className='fold-mesh';
    canvas.setAttribute('aria-hidden','true');
    $('#fold-button').append(canvas);
    const gl=canvas.getContext('webgl',{
      alpha:true,antialias:true,depth:true,premultipliedAlpha:true,preserveDrawingBuffer:false
    });
    if(!gl) {canvas.remove();return null;}
    const compile=(type,source)=>{
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      return shader;
    };
    const program=gl.createProgram();
    gl.attachShader(program,compile(gl.VERTEX_SHADER,`
      attribute vec3 position;
      attribute vec2 texcoord;
      attribute vec2 covercoord;
      attribute float illumination;
      uniform vec2 viewport;
      varying vec2 uv;
      varying vec2 face;
      varying float light;
      void main(){
        uv=texcoord;face=covercoord;light=illumination;
        gl_Position=vec4(position.x*2./viewport.x-1.,1.-position.y*2./viewport.y,-position.z*.0005,1.);
      }`));
    gl.attachShader(program,compile(gl.FRAGMENT_SHADER,`
      precision mediump float;
      uniform sampler2D sheet;
      uniform float frontInk;
      uniform float creases;
      varying vec2 uv;
      varying vec2 face;
      varying float light;
      void main(){
        vec3 inside=texture2D(sheet,uv).rgb;
        vec3 outside=texture2D(sheet,clamp(face,0.,1.)).rgb;
        vec3 ink=mix(inside,outside,frontInk);
        float foldX=abs(fract(uv.x*4.+.5)-.5);
        float foldY=abs(uv.y-.5)*2.;
        float fold=exp(-min(foldX,foldY)*35.);
        float thread=sin(gl_FragCoord.x*2.19+gl_FragCoord.y*.12)*sin(gl_FragCoord.y*2.66);
        ink*=light-creases*(fold*.070+thread*.012);
        gl_FragColor=vec4(ink,1.);
      }`));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const cols=64,rows=40,count=(cols+1)*(rows+1);
    const geom=new Float32Array(count*8);
    const world=new Float32Array(count*3);
    const indices=[];
    for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) {
      const a=y*(cols+1)+x,b=a+cols+1;
      indices.push(a,a+1,b,b,a+1,b+1);
    }
    const vertices=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
    gl.bufferData(gl.ARRAY_BUFFER,geom.byteLength,gl.DYNAMIC_DRAW);
    for(const [name,size,offset] of [['position',3,0],['texcoord',2,3],['covercoord',2,5],['illumination',1,7]]) {
      const loc=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,32,offset*4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
    const viewLoc=gl.getUniformLocation(program,'viewport'),inkLoc=gl.getUniformLocation(program,'frontInk'),creaseLoc=gl.getUniformLocation(program,'creases');
    function upload(source) {
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    }
    function draw(p,rect) {
      const width=window.innerWidth,height=window.innerHeight;
      const dpr=Math.min(window.devicePixelRatio||1,1.6,2050/Math.max(width,height));
      const pixelW=Math.round(width*dpr),pixelH=Math.round(height*dpr);
      if(canvas.width!==pixelW||canvas.height!==pixelH){canvas.width=pixelW;canvas.height=pixelH;}
      gl.viewport(0,0,pixelW,pixelH);
      const short=Math.min(width,height);
      const fitX=foldSmooth(.04,.64,p),fitY=foldSmooth(.02,.52,p);
      const finish=foldSmooth(.59,1,p);
      const paperW=foldMix(foldMix(rect.width*4,width*(width>710?.76:.91),fitX),width,finish);
      const paperH=foldMix(foldMix(rect.height*2,height*(width>710?.69:.63),fitY),height,finish);
      const panelW=paperW/4,panelH=paperH/2;
      const wave=Math.sin(Math.PI*p),lift=Math.sin(Math.PI*foldSmooth(.27,.98,p));
      const curlRadius=short*.122;
      const wobble=wave*(1-foldSmooth(.74,1,p));
      const yHinge=(1-foldSmooth(.015,.44,p))*Math.PI*.982;
      const phase=[
        .036*(1-foldSmooth(.17,.70,p))-.19*wobble,
        -Math.PI*.982*(1-foldSmooth(.18,.71,p)),
        .034*(1-foldSmooth(.19,.73,p))+.15*wobble,
        -Math.PI*.979*(1-foldSmooth(.25,.80,p))
      ];
      let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
      let index=0;
      for(let row=0;row<=rows;row++){
        const v=row/rows;
        const horizontal=phase.map((a,i)=>a+wobble*.13*Math.sin(v*Math.PI*1.43+i*.8));
        const xc=[0],zc=[0];
        for(const angle of horizontal){xc.push(xc.at(-1)+Math.cos(angle)*panelW);zc.push(zc.at(-1)+Math.sin(angle)*panelW);}
        const tilt=yHinge+.18*wobble*Math.sin(v*Math.PI);
        const yTop=Math.min(v*2,1)*panelH,yBottom=Math.max(v*2-1,0)*panelH;
        const yy=yTop*Math.cos(tilt)+yBottom;
        const yz=yTop*Math.sin(tilt);
        for(let column=0;column<=cols;column++,index++){
          const u=column/cols;
          const panel=Math.min(3,Math.floor(u*4)),local=(u*4-panel)*panelW;
          const a=horizontal[panel];
          let x=xc[panel]+local*Math.cos(a)-Math.sin(a)*yz;
          let z=zc[panel]+local*Math.sin(a)+Math.cos(a)*yz;
          let y=yy;
          // Roll a diagonal band around a moving axis at the loose lower-right corner.
          const distance=Math.max(0,(u+v-1.96+.52*lift)*Math.min(paperW,paperH)*.68);
          const bend=Math.min(2.63,distance/curlRadius*lift*1.65);
          const foldedBack=curlRadius*(bend-Math.sin(bend));
          x-=foldedBack*.73;y-=foldedBack*.68;z+=curlRadius*(1-Math.cos(bend));
          z+=wobble*short*.018*Math.sin(u*Math.PI*5+v*4)*Math.sin(v*Math.PI)*Math.sin(u*Math.PI);
          const off=index*3;world[off]=x;world[off+1]=y;world[off+2]=z;
          minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
        }
      }
      const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
      const centerY=foldMix(rect.top+rect.height*.5,height*.5,foldSmooth(0,.60,p));
      const perspective=(1-p)*.71;
      const lighting=1-foldSmooth(.84,1,p);
      for(let row=0;row<=rows;row++) for(let column=0;column<=cols;column++){
        const i=row*(cols+1)+column;
        const a=i*3,start=i*8;
        const xa=(column===0?i:i-1)*3,xb=(column===cols?i:i+1)*3;
        const ya=(row===0?i:i-cols-1)*3,yb=(row===rows?i:i+cols+1)*3;
        const dx=world[xb]-world[xa],dy=world[xb+1]-world[xa+1],dz=world[xb+2]-world[xa+2];
        const ex=world[yb]-world[ya],ey=world[yb+1]-world[ya+1],ez=world[yb+2]-world[ya+2];
        let nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex;
        const norm=Math.hypot(nx,ny,nz)||1;
        const facing=nz>=0?1:-1;
        nx*=facing/norm;ny*=facing/norm;nz*=facing/norm;
        const relief=.68+.37*(nx*-.32+ny*-.42+nz*.86);
        const z=world[a+2];
        const scale=1/(1-z*perspective/Math.max(950,short*2.9));
        const x=(world[a]-cx)*scale+width*.5,y=(world[a+1]-cy)*scale+centerY;
        geom[start]=x;geom[start+1]=y;geom[start+2]=z;
        geom[start+3]=column/cols;geom[start+4]=row/rows;
        geom[start+5]=(x-width*.5)/rect.width+.50;
        geom[start+6]=(y-centerY)/rect.height+.50;
        geom[start+7]=foldMix(1,relief,lighting);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,vertices);gl.bufferSubData(gl.ARRAY_BUFFER,0,geom);
      gl.uniform2f(viewLoc,width,height);gl.uniform1f(inkLoc,1-foldSmooth(.015,.25,p));gl.uniform1f(creaseLoc,lighting);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    }
    return {upload,draw};
  }

  function paintFold(position) {
    const cover=$('#atlas-cover');
    const card=$('#fold-button').getBoundingClientRect();
    if(!card.width||!card.height) return;
    if(!rendererAttempted){
      rendererAttempted=true;
      try {clothRenderer=createClothRenderer();} catch(error) {console.warn('Using folded map panels.',error);}
      cover.classList.toggle('mesh-ready',!!clothRenderer);
      if(clothRenderer&&sheetTexture) clothRenderer.upload(sheetTexture);
    }
    cover.style.setProperty('--fold-copy',String(1-foldSmooth(0,.1,position)));
    cover.style.setProperty('--fold-stage',String(1-foldSmooth(.91,1,position)));
    cover.style.setProperty('--fold-shadow',String(1-foldSmooth(.67,1,position)));
    cover.style.setProperty('--fold-t',String(position));
    if(clothRenderer&&sheetTexture) clothRenderer.draw(position,card);
  }

  function tileCoverSheet(sheet,source) {
    const leaves=$$('.fold-leaf canvas');
    leaves.forEach((leaf,index)=>{
      const left=Math.round(sheet.width*index/leaves.length);
      const right=Math.round(sheet.width*(index+1)/leaves.length);
      leaf.width=right-left;leaf.height=sheet.height;
      leaf.getContext('2d').drawImage(sheet,left,0,right-left,sheet.height,0,0,leaf.width,leaf.height);
    });
    sheetTexture=sheet;
    if(clothRenderer) clothRenderer.upload(sheet);
    $('#atlas-cover').dataset.texture=source;
    paintFold(foldPosition);
  }

  function drawCoverPreview() {
    if (!d) return;
    const width=Math.round(window.innerWidth);
    const height=Math.round(window.innerHeight);
    const sheet=makeCoverSheet(width,height);
    const ctx=sheet.getContext('2d');
    const view=viewpoints.city.bounds;
    const mercator=lat=>Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))*180/Math.PI;
    const horizontal=view[1][0]-view[0][0];
    const vertical=mercator(view[1][1])-mercator(view[0][1]);
    const scale=Math.min((width-32)/horizontal,Math.max(90,height-125)/vertical);
    const centerX=(view[1][0]+view[0][0])/2;
    const centerY=(mercator(view[1][1])+mercator(view[0][1]))/2;
    const screen=([lon,lat])=>[width*.5+(lon-centerX)*scale,height*.5+(centerY-mercator(lat))*scale];
    const path=(points,closed)=>{
      if(!points.length) return;
      ctx.moveTo(...screen(points[0]));
      for(let i=1;i<points.length;i++) ctx.lineTo(...screen(points[i]));
      if(closed) ctx.closePath();
    };
    const paint=(features,fill,stroke,lineWidth)=>{
      for(const feature of features) {
        const {type,coordinates}=feature.geometry;
        ctx.beginPath();
        if(type==='MultiPolygon') coordinates.forEach(p=>p.forEach(r=>path(r,true)));
        else if(type==='Polygon') coordinates.forEach(r=>path(r,true));
        else if(type==='MultiLineString') coordinates.forEach(r=>path(r,false));
        else if(type==='LineString') path(coordinates,false);
        if(fill) {ctx.fillStyle=typeof fill==='function'?fill(feature):fill;ctx.fill('evenodd');}
        if(stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth;ctx.stroke();}
      }
    };
    const context=kind=>d.context.features.filter(f=>f.properties.kind===kind);
    ctx.lineJoin='round';
    ctx.fillStyle='#e2e1e4';
    ctx.fillRect(0,0,width,height);
    paint(context('land'),'#f1f2f0',null);
    paint(context('park'),'#e2e7de',null);
    paint(context('water'),'#e2e1e4',null);
    paint(d.tracts.features,f=>{
      const severe=f.properties.severe;
      return maybeNumber(severe)?col.severeRamp[severeBreaks.filter(stop=>severe>=stop).length]:col.missing;
    },'#ffffffaa',.65);
    paint(context('road'),null,'#a9a7a666',.65);
    paint(context('highway'),null,'#b4aaa8bb',1);
    paint(d.boundary.features,null,'#7e787a',1);
    tileCoverSheet(sheet,'geography');
  }

  function renderCoverFromMap(onFrame) {
    if(!loaded||!map||state.chapter===findingsChapter) return;
    const generation=++coverGeneration;
    const takeFrame=()=>{
      const cover=$('#atlas-cover');
      if(cover.hidden||generation!==coverGeneration) return;
      const ready=map.loaded()||map.isSourceLoaded('tracts');
      if(!map.loaded()) map.once('idle',()=>{if(generation===coverGeneration) renderCoverFromMap(onFrame);});
      if(!ready) return;
      const canvas=map.getCanvas(),frame=canvas.getBoundingClientRect();
      if(frame.width<2||frame.height<2) return;
      const resolution=Math.min(canvas.width/frame.width,2,2400/frame.width);
      const sheet=makeCoverSheet(Math.round(frame.width*resolution),Math.round(frame.height*resolution));
      const ctx=sheet.getContext('2d');
      // The WebGL buffer can be copied synchronously from MapLibre's render event.
      ctx.drawImage(canvas,0,0,sheet.width,sheet.height);
      ctx.scale(sheet.width/frame.width,sheet.height/frame.height);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
      for(const {node} of markers) {
        if(node.hidden) continue;
        const rect=node.getBoundingClientRect();
        if(!rect.width||!rect.height) continue;
        const style=getComputedStyle(node);
        ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
        if('letterSpacing' in ctx) ctx.letterSpacing=style.letterSpacing==='normal'?'0px':style.letterSpacing;
        const x=rect.left-frame.left+rect.width/2,y=rect.top-frame.top+rect.height/2;
        ctx.strokeStyle='rgba(244,243,240,.95)';ctx.lineWidth=2.8;
        ctx.strokeText(node.textContent,x,y);
        ctx.fillStyle=style.color;ctx.fillText(node.textContent,x,y);
      }
      tileCoverSheet(sheet,'live-map');
      if(onFrame) onFrame();
    };
    map.once('render',takeFrame);map.triggerRepaint();
  }

  function drawCover() {
    if($('#atlas-cover').hidden) return;
    if(!sheetTexture) drawCoverPreview();
    renderCoverFromMap();
  }

  function coverInert(active) {
    document.body.classList.toggle('cover-active',active);
    for(const sel of ['.masthead','.experience','.tour-footer']) {
      const node=$(sel);if(node) node.inert=active;
    }
  }

  function showCover() {
    const cover=$('#atlas-cover');
    const fromRestart=document.activeElement?.id==='restart';
    cancelAnimationFrame(coverFrame);
    foldInFlight=false;foldPosition=0;foldTarget=0;returnToFoldControl=false;
    cover.classList.remove('is-opening','is-closing');
    cover.hidden=false;
    coverInert(true);
    drawCover();paintFold(0);
    if(fromRestart) $('#cover-open').focus({preventScroll:true});
  }

  function moveFold(target) {
    const cover=$('#atlas-cover');
    const start=foldPosition,delta=target-start;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    cancelAnimationFrame(coverFrame);
    foldTarget=target;foldInFlight=true;
    cover.classList.toggle('is-opening',target===1);cover.classList.toggle('is-closing',target===0);
    const duration=reduced?0:1450*Math.abs(delta);
    let startTime=null;
    function tick(now){
      if(startTime===null) startTime=now;
      const t=duration?Math.min(1,(now-startTime)/duration):1;
      foldPosition=start+delta*t;
      paintFold(foldPosition);
      if(t<1){coverFrame=requestAnimationFrame(tick);return;}
      foldInFlight=false;
      cover.classList.remove('is-opening','is-closing');
      if(target===1) {
        cover.hidden=true;++coverGeneration;coverInert(false);
        const title=state.chapter===findingsChapter?'#findings-title':'#story-title';
        const focus=returnToFoldControl&&$('#fold-map')?$('#fold-map'):$(title);
        focus?.focus({preventScroll:true});
        if(map&&state.chapter!==findingsChapter) map.resize();
      } else $('#cover-open').focus({preventScroll:true});
    }
    if(reduced) tick(performance.now());else coverFrame=requestAnimationFrame(tick);
  }

  function foldToCover() {
    const cover=$('#atlas-cover');
    if(!cover.hidden&&(!foldInFlight||foldTarget===0)) return;
    if(!cover.hidden){moveFold(0);return;}
    returnToFoldControl=true;foldPosition=1;foldTarget=0;
    document.activeElement?.blur?.();
    cover.hidden=false;coverInert(true);paintFold(1);
    let started=false;
    const begin=()=>{if(!started&&!cover.hidden){started=true;moveFold(0);}};
    if(loaded&&map&&state.chapter!==findingsChapter) {
      renderCoverFromMap(begin);
      window.setTimeout(begin,220);
    } else {drawCover();begin();}
  }

  function unfold() {
    const cover=$('#atlas-cover');
    if(cover.hidden||(foldInFlight&&foldTarget===1)) return;
    if(loaded) renderCoverFromMap();
    moveFold(1);
  }

  window.addEventListener('resize',()=>{
    const cover=$('#atlas-cover');
    if(cover.hidden) return;
    cancelAnimationFrame(coverResizeFrame);
    coverResizeFrame=requestAnimationFrame(()=>{
      paintFold(foldPosition);
      if(map&&loaded&&state.chapter!==findingsChapter){map.resize();renderCoverFromMap();}
      else drawCoverPreview();
    });
  });

  function transitionMap(change) {
    if (!loaded || state.chapter===findingsChapter || !$('#atlas-cover').hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      change();
      return;
    }
    if (!pendingMapChange) {
      map.once('render',()=>{
        const update=pendingMapChange;
        pendingMapChange=null;
        const frame=$('#map-fade');
        const source=map.getCanvas();
        const context=frame.getContext('2d');
        frame.getAnimations().forEach(animation=>animation.cancel());
        frame.width=source.width;
        frame.height=source.height;
        if(context) context.drawImage(source,0,0);
        update();
        if(context) frame.animate([{opacity:1},{opacity:0}],{duration:240,easing:'ease-out'});
      });
      map.triggerRepaint();
    }
    pendingMapChange=change;
  }

  function flipChapter(i) {
    if (i===state.chapter) {
      if (i===0) setMode(defaults[i]);
      return;
    }
    $('.map-tools').open=false;
    transitionMap(()=>goToChapter(i));
  }

  $('#cover-open').addEventListener('click',unfold);
  $('#fold-button').addEventListener('click',unfold);
  $('#fold-map').addEventListener('click',foldToCover);
  skipLink.addEventListener('click',event=>{
    if (state.chapter!==findingsChapter) return;
    event.preventDefault();
    $('#findings-title').focus();
  });
  $('#study-area').addEventListener('click',()=>{
    state.area=!state.area;
    if(state.area) state.view='city';
    syncButtons();
    renderMap();
    if(state.chapter===5) updateLabels();
    if(state.area) positionCamera('city');
  });
  $('#plate-action').addEventListener('click',event=>{
    const action=event.currentTarget.dataset.action;
    if(action==='service-plate'||action==='toc-plate') showDialog(action);
    else setMode(action);
  });
  $('#open-severe').addEventListener('click',()=>{
    setMode('severe');
    $('#story-title').focus({preventScroll:true});
  });
  $('#open-methods').addEventListener('click',()=>showDialog('methods'));
  $$('#chapters [data-chapter]').forEach(b=>b.addEventListener('click',()=>flipChapter(Number(b.dataset.chapter))));
  $('#chapters').addEventListener('keydown',event=>{
    const direction={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[event.key];
    if(!direction) return;
    const index=Number(event.target.dataset.chapter);
    if (!Number.isInteger(index)) return;
    const target=$('[data-chapter="'+(index+direction)+'"]');
    if (target) {
      event.preventDefault();
      target.focus();
    }
  });
  const mapTools=$('.map-tools');
  document.addEventListener('pointerdown',event=>{
    if (mapTools.open && !mapTools.contains(event.target)) mapTools.open=false;
  });
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape' || $('#reading-dialog').open || !mapTools.open) return;
    mapTools.open=false;
    mapTools.querySelector('summary').focus();
  });
  window.addEventListener('hashchange',()=>{
    const chapter=chapterFromHash();
    if(chapter!==null && chapter!==state.chapter) flipChapter(chapter);
    if(chapter!==null&&!$('#atlas-cover').hidden) unfold();
  });
  goToChapter(state.chapter,{changeHash:initial!==null});
  if(initial===null) showCover();
  if(state.chapter!==findingsChapter) makeMap();
})();
