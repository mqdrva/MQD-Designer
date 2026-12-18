// The fitted hat supplies the solid front, bill, band and rear panels.
// Only Richardson uses perforated fabric and an adjustable back.
import * as THREE from 'three';

function strapShape(left, right, radius) {
  const half = .028, s = new THREE.Shape();
  s.moveTo(left + radius, -half);
  s.lineTo(right - radius, -half);
  s.quadraticCurveTo(right, -half, right, -half + radius);
  s.lineTo(right, half - radius);
  s.quadraticCurveTo(right, half, right - radius, half);
  s.lineTo(left + radius, half);
  s.quadraticCurveTo(left, half, left, half - radius);
  s.lineTo(left, -half + radius);
  s.quadraticCurveTo(left, -half, left + radius, -half);
  return s;
}

function snapback() {
  const group = new THREE.Group();
  group.name = 'Richardson_Adjuster';
  const plastic = new THREE.MeshStandardMaterial({roughness: .54, side: THREE.DoubleSide});
  const depth = x => -.31 - Math.sqrt(.612 ** 2 - x*x);
  const add = g => group.add(new THREE.Mesh(g, plastic));
  const base = strapShape(-.235, .056, .018);
  const outer = strapShape(-.125, .235, .018);
  const posts = [];
  for (let i=0;i<7;i++) {
    const x = -.1 + .040*i;
    const hole = new THREE.Path();
    hole.absarc(x, 0, .0095, 0, Math.PI*2, true);
    outer.holes.push(hole);
    if (x < .045) posts.push(x);
  }
  function bend(shape, offset) {
    // Add stations to long straight edges before bending them around the band.
    const points = shape.getPoints(12);
    const dense = new THREE.Shape();
    dense.moveTo(points[0].x,points[0].y);
    for(let i=1;i<points.length;i++){
      const a = points[i-1], b = points[i], steps = Math.ceil(a.distanceTo(b)/.016);
      for(let j=1;j<=steps;j++) dense.lineTo(a.x+(b.x-a.x)*j/steps,a.y+(b.y-a.y)*j/steps);
    }
    dense.holes = shape.holes;
    const g = new THREE.ExtrudeGeometry(dense,{depth:.007, bevelEnabled:false, curveSegments:12});
    const p = g.attributes.position;
    for(let i=0;i<p.count;i++) p.setXYZ(i,p.getX(i),p.getY(i)-.251,depth(p.getX(i))+offset+p.getZ(i));
    g.computeVertexNormals();
    add(g);
  }
  bend(base,-.002);
  bend(outer,-.011);
  for (const x of posts) {
    const stud = new THREE.CylinderGeometry(.0076,.0084,.013,24);
    stud.rotateX(Math.PI/2).translate(x,-.251,depth(x)-.007);
    add(stud);
  }
  group.visible = false;
  return {group, plastic};
}

// This runs after the shared tone-on-tone seam shader. Keep the print UVs
// intact. Weave coordinates are measured in each gore's local direction.
const meshShader = `
  if (uTrucker > .5) {
    vec3 p = vHatPoint;
    float arch = length(vec2(p.x, max(0.,p.y+.262)*1.28))-.199;
    if (p.z<-.75 && arch<0.) discard;
    if (uPiece==1) {
      float a = atan(abs(p.x),-p.z-.31);
      float phi = a-(a>1.021 ? 1.56 : .51);
      float r = .69*atan(length(vec2(p.x,p.z+.31)),p.y+.284);
      vec2 cell = r*vec2(sin(phi),cos(phi))/vec2(.016,.0125);
      float footprint = max(fwidth(cell.x),fwidth(cell.y));
      vec2 at = vec2(cell.x+.5*mod(floor(cell.y),2.),cell.y);
      float hole = length((fract(at)-.5)*vec2(1.,.94));
      float meshZone = min(vSew.x-.014,min(vSew.y-.027,arch-.018));
      float detail = 1.-smoothstep(.33,1.1,footprint);
      if(meshZone>0. && hole<.27*detail) discard;
      float shade = 1.-.34*(1.-smoothstep(.23,.42,hole));
      diffuseColor.rgb *= meshZone>0. ? mix(.82,shade,detail) : .87;
      if (p.z<-.75) diffuseColor.rgb *= 1.-.32*hatLine(arch-.012,.002);
      if (!gl_FrontFacing) diffuseColor.rgb *= .32;
    }
    if (uPiece==2) {
      float theta = atan(abs(p.x),p.z+.31);
      float split = radians(61.5+12.5*smoothstep(0.,.72,vSew.y/1.14));
      if(theta>split+.036) discard;
    }
    if (uPiece==3 && uHeather>.5) {
      vec2 st = floor(vec2((p.x+.32*p.z)*195.,(p.y+.45*p.z)*590.));
      float thread = fract(sin(dot(st,vec2(12.9898,78.233)))*43758.5453);
      diffuseColor.rgb *= .79+.32*thread;
    }
  }
`;

export function truckerFinish(zones) {
  const hat = zones.get('Front Panel').parent;
  const {group, plastic} = snapback();
  const enabled = {value:0}, heather = {value:0};
  const rear = hat.getObjectByName('Hat_Rest');
  rear.material.side = THREE.DoubleSide;
  const pieces = {Rest:1, Lining:2, Front_Panel:3, Top_of_Bill:3, Sweatband:4};
  for (const [name, piece] of Object.entries(pieces)) {
    const m = hat.getObjectByName('Hat_'+name).material;
    const cloth = m.onBeforeCompile;
    m.customProgramCacheKey = () => 'cap-trucker-v1';
    m.onBeforeCompile = (shader, renderer) => {
      cloth(shader,renderer);
      Object.assign(shader.uniforms,{uTrucker:enabled,uHeather:heather,uPiece:{value:piece}});
      shader.vertexShader = 'varying vec3 vHatPoint;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n vHatPoint=position;');
      shader.fragmentShader = 'varying vec3 vHatPoint; uniform float uTrucker,uHeather; uniform int uPiece;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',meshShader+'\n#include <color_fragment>');
    };
  }
  hat.add(group);
  return (color, colorway) => {
    for(const name of ['Front_Panel','Top_of_Bill','Binding','Underside'])
      hat.getObjectByName('Hat_'+name).material.color.set(color);
    rear.material.color.set(colorway?.back ?? color);
    enabled.value = colorway ? 1 : 0;
    heather.value = colorway?.heather ? 1 : 0;
    group.visible = Boolean(colorway);
    plastic.color.copy(rear.material.color);
  };
}
