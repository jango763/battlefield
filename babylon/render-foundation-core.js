/* Battlefield render foundation: actual model textures, local IBL and camera scale.
 * No gameplay physics, skeleton, animation, economy or collision changes. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.BattlefieldRenderFoundation=api;
})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 const PROFILE=Object.freeze({name:'render-foundation-v1',radius:19.5,tacticalFov:.84,closeFov:.66,
  ambient:1.04,sun:1.10,environment:.8,exposure:1.04});
 function cameraProfile(close=false){return {radius:PROFILE.radius,fov:close?PROFILE.closeFov:PROFILE.tacticalFov};}
 function cubeFaces(size=32){
  if(!Number.isInteger(size)||size<4||size>64)throw Error('Invalid local environment size');
  const axes=[(u,v)=>[1,-v,-u],(u,v)=>[-1,-v,u],(u,v)=>[u,1,v],(u,v)=>[u,-1,-v],(u,v)=>[u,-v,1],(u,v)=>[-u,-v,-1]];
  return axes.map(axis=>{
   const pixels=new Uint8Array(size*size*4);
   for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let [a,b,c]=axis((x+.5)/size*2-1,(y+.5)/size*2-1);
    const length=Math.hypot(a,b,c);a/=length;b/=length;c/=length;
    const sky=Math.max(0,b),ground=Math.max(0,-b);
    const key=Math.pow(Math.max(0,(-a*.4+b*.86-c*.3)),12)*.22;
    const ambient=.24+.34*sky-.10*ground+key;
    const i=(y*size+x)*4;
    pixels[i]=Math.round(255*Math.min(1,ambient*(.99+.12*ground)));
    pixels[i+1]=Math.round(255*Math.min(1,ambient*(1.02-.08*ground)));
    pixels[i+2]=Math.round(255*Math.min(1,ambient*(1.12-.25*ground)));
    pixels[i+3]=255;
   }
   return pixels;
  });
 }
 function create({B,scene,sun,ambient,infantry,world}){
  if(!B||!scene||!sun||!ambient||!world?.ground)throw Error('Missing render foundation');
  const C=B.Color3.FromHexString;
  const seen=new Set(),textures=new Set(),meshSet=new Set();
  const report={profile:PROFILE.name,environment:'direct-light-fallback',terrainDetail:'existing-albedo',materials:0,
   modelMeshes:0,texturedMaterials:0,texturedMeshes:0,untexturedMeshes:0,detailMappedMaterials:0,filteredTextures:0,prototypeMeshes:0,errors:[]};
  function tuneTexture(t){
   if(!t||textures.has(t))return;textures.add(t);report.filteredTextures++;
   if('anisotropicFilteringLevel' in t)t.anisotropicFilteringLevel=4;
   if(t.updateSamplingMode&&B.Texture?.TRILINEAR_SAMPLINGMODE!==undefined&&!t.noMipmap&&!t.isRenderTarget)
    t.updateSamplingMode(B.Texture.TRILINEAR_SAMPLINGMODE);
  }
  function hasColorMap(mat,visited=new Set()){
   if(!mat||visited.has(mat))return false;visited.add(mat);
   return !!(mat.albedoTexture||mat.baseTexture||mat.diffuseTexture)||
    !!mat.subMaterials?.some(m=>hasColorMap(m,visited));
  }
  function tuneMaterial(mat){
   if(!mat||seen.has(mat))return;seen.add(mat);
   if(mat.subMaterials){for(const m of mat.subMaterials)tuneMaterial(m);return;}
   const colorMap=mat.albedoTexture||mat.baseTexture||mat.diffuseTexture;
   if(colorMap){report.texturedMaterials++;tuneTexture(colorMap);}
   // Reuse authored glTF detail maps; never create a duplicate texture or overwrite map channels.
   const detailMaps=[mat.bumpTexture,mat.normalTexture,mat.metallicTexture,mat.metallicRoughnessTexture,
    mat.roughnessTexture,mat.ambientTexture,mat.occlusionTexture,mat.reflectivityTexture].filter(Boolean);
   if(detailMaps.length)report.detailMappedMaterials++;
   for(const map of detailMaps)tuneTexture(map);
   tuneTexture(mat.emissiveTexture);
   if('albedoColor' in mat){
    if('directIntensity' in mat)mat.directIntensity=1.15;
    if('environmentIntensity' in mat)mat.environmentIntensity=1.0;
    // Small diffuse-texture fill protects shaded cloth without bleaching its pattern.
    if(colorMap&&!mat.emissiveTexture&&mat.emissiveColor&&
      mat.emissiveColor.r+mat.emissiveColor.g+mat.emissiveColor.b<.001){
     mat.emissiveTexture=colorMap;mat.emissiveColor=new B.Color3(.065,.065,.065);
    }
   }else if('diffuseColor' in mat&&'ambientColor' in mat)mat.ambientColor=C('#858585');
   if('maxSimultaneousLights' in mat)mat.maxSimultaneousLights=Math.max(4,mat.maxSimultaneousLights||4);
   report.materials++;
  }
  function track(meshes){
   const valid=meshes.filter(m=>m?.getTotalVertices?.()>0&&m.isVisible!==false);
   infantry?.track(valid);
   for(const m of valid){
    if(meshSet.has(m))continue;meshSet.add(m);
    m.receiveShadows=true;
    tuneMaterial(m.material);
    report.modelMeshes++;if(hasColorMap(m.material))report.texturedMeshes++;else report.untexturedMeshes++;
    if(m.metadata?.britishOriginal)report.prototypeMeshes++;
   }
  }
  function illuminate(){
   sun.intensity=PROFILE.sun;sun.diffuse=C('#e8e4d7');sun.specular=C('#d9e1eb');
   ambient.intensity=PROFILE.ambient;ambient.diffuse=C('#d1dce6');ambient.groundColor=C('#929086');
   scene.ambientColor=C('#858b91');
   if(infantry?.light){infantry.light.intensity=1.45;infantry.light.groundColor=C('#c2b9a8');}
   const ip=scene.imageProcessingConfiguration;
   if(ip){ip.exposure=PROFILE.exposure;ip.contrast=1.06;}
  }
  illuminate();
  // Local low-frequency sky/ground cube: no downloaded HDR or new dependency.
  // This is a lightweight irradiance approximation, not a fully prefiltered HDRI.
  if(!scene.environmentTexture&&B.RawCubeTexture&&B.Constants){
   let env=null;
   try{
    env=new B.RawCubeTexture(scene,cubeFaces(32),32,B.Constants.TEXTUREFORMAT_RGBA,
     B.Constants.TEXTURETYPE_UNSIGNED_BYTE,true,false,B.Texture.TRILINEAR_SAMPLINGMODE);
    env.name='foundation-local-environment';env.gammaSpace=false;
    env.coordinatesMode=B.Texture.CUBIC_MODE;
    scene.environmentTexture=env;scene.environmentIntensity=PROFILE.environment;
    report.environment='local-sky-ground-cube';
   }catch(error){env?.dispose();report.errors.push('environment: '+String(error));}
  }else if(scene.environmentTexture)report.environment='existing-environment';
  // Keep the approved painted terrain atlas and add scanned normal detail.
  const ground=world.ground.material;
  if(ground&&B.Texture){
   try{
    const normal=new B.Texture('./art/mud-normal.jpg',scene,false,false,B.Texture.TRILINEAR_SAMPLINGMODE,
     ()=>{report.terrainDetail='scanned-normal-loaded';},
     (_message,error)=>{report.terrainDetail='normal-load-fallback';if(ground.bumpTexture===normal)ground.bumpTexture=null;report.errors.push('ground normal: '+String(error||_message));});
    normal.uScale=normal.vScale=24;normal.level=.32;normal.anisotropicFilteringLevel=4;
    normal.wrapU=normal.wrapV=B.Texture.WRAP_ADDRESSMODE;
    ground.bumpTexture=normal;report.terrainDetail='scanned-normal-requested';
   }catch(error){report.errors.push('ground normal: '+String(error));}
  }
  return Object.freeze({track,illuminate,snapshot:()=>({...report,errors:[...report.errors]})});
 }
 return Object.freeze({PROFILE,cameraProfile,cubeFaces,create});
});