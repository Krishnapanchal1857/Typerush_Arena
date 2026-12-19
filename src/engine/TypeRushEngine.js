import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { io } from 'socket.io-client';
import {
  ACC,
  AV,
  COLS,
  CT,
  ERROR_MESSAGES,
  LANES,
  LC,
  NAMES,
  TICK,
  TIERS,
  TR,
  TRACK,
  back,
  botStep,
  key,
  layout,
  nitro,
  passage,
  rng,
  saveStat,
  simRacer,
} from '../lib/shared';
import { getServerUrl } from '../lib/api';
import { AudioManager } from '../lib/audio';
import { getGlbMap, getGlbModel } from '../lib/glbStorage';
import { recordRaceForDaily } from '../lib/dailyTasks';

const Q = ['low', 'medium', 'high', 'ultra'];

export class TypeRushEngine {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks;
    this.cfg = callbacks.getCfg();
    this.tok = null;

    this.state = 'idle'; // idle | garage | countdown | race | done
    this.paused = false;
    this.pauseT0 = 0;
    this.MP = false;
    this.isSpectator = false;
    this.MPD = null;
    this.TL = TRACK;
    this.TIMED = false;
    this.DUR = 60;
    this.WO = 0;
    this.lastWO = 0;

    this.sock = null;
    this.myId = null;
    this.RM = null;
    this.MPS = null;
    try {
      this.MPS = JSON.parse(sessionStorage.getItem('tra_mp'));
    } catch {}
    this.off = 0;
    this.out = [];
    this.lastT = 0;

    this.rs = [];
    this.cars = [];
    this.pv = null;
    this.heroCar = null;
    this.glbm = null;
    this.pendingGlb = null;
    this.customMapMesh = null;
    this.pendingMapGlb = null;
    this.mapUrlCache = {};
    this.activeMapUrl = null;

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    this.garYaw = 0.65;
    this.garPitch = 0.24;
    this.garDist = 7;
    this._garDrag = null;
    this.text = '';
    this.tick = 0;
    this.acc = 0;
    this.last = 0;
    this.cdT = 0;
    this.q = [];
    this.qt = [];
    this.nq = false;
    this.nqT = 0;
    this.raceT0 = 0;
    this.endAt = -1;
    this.human = null;
    this.fr = 0;
    this.ft0 = 0;
    this.rf = 0;
    this.drL = 0;
    this.drH = 0;
    this.lowc = 0;
    this.DR = 1;
    this.rr = rng(1);
    this.curTrack = this.cfg.trk || 'neon';

    this.BU = { value: 0 };
    this.HU = { value: 0 };
    this.FX = null;
    this.EDG = [];
    this.ST = null;
    this.HDM = null;
    this.TUN = null;

    this.am = new AudioManager(() => this.cfg, (msg, ms) => this.cb.onToast(msg, ms));

    this._initScene();
    this._bindEvents();

    this._mpInterval = setInterval(() => {
      if (this.MP && this.sock && this.out.length) {
        this.sock.emit('race:keystrokes', this.out.splice(0, 100), (r) => {
          if (r && r.err) this.cb.onToast('Input rejected: ' + r.err);
        });
      }
    }, 100);

    this._raf = requestAnimationFrame((t) => this._frame(t));

    if (this.cfg.customGlbId) {
      getGlbModel(this.cfg.customGlbId)
        .then((rec) => {
          if (rec && rec.data) {
            this.loadGlbBuffer(rec.data, false);
          }
        })
        .catch(() => {});
    }
    if (this.cfg.customMapId) {
      getGlbMap(this.cfg.customMapId)
        .then((rec) => {
          if (rec && rec.data) {
            this.loadMapBuffer(rec.data, false);
          }
        })
        .catch(() => {});
    }
  }

  setConfig(cfg) {
    this.cfg = cfg;
    this.applyCfg();
    if (this.MP && this.sock && this.RM?.state === 'lobby' && !this.isSpectator) {
      this.sock.emit('room:car', {
        carId: 'car' + this.cfg.car,
        carCfg: this._myCarCfg(),
        color: '#' + (COLS[this.cfg.col] ?? COLS[0]).toString(16).padStart(6, '0'),
      });
    }
  }

  setAuthToken(tok) {
    this.tok = tok;
  }

  _initScene() {
    this.R = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.R.toneMapping = THREE.ACESFilmicToneMapping;
    this.R.toneMappingExposure = 1.18;

    this.S = new THREE.Scene();
    this.S.background = new THREE.Color(0x0a0720);
    this.S.fog = new THREE.FogExp2(0x0a0720, 0.0075);

    const pmrem = new THREE.PMREMGenerator(this.R);
    const roomEnv = new RoomEnvironment();
    this._envRT = pmrem.fromScene(roomEnv, 0.04);
    this.S.environment = this._envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.cam = new THREE.PerspectiveCamera(62, 1, 0.1, 1500);
    this.amb = new THREE.AmbientLight(0x7766bb, 0.9);
    this.S.add(this.amb);
    this.dl = new THREE.DirectionalLight(0xff9dec, 1.35);
    this.dl.position.set(-20, 40, 10);
    this.S.add(this.dl);

    // Sky dome with smooth horizon gradient
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(0x040212) },
        uBot: { value: new THREE.Color(0x24104a) },
      },
      vertexShader: 'varying vec3 vPos;void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader:
        'uniform vec3 uTop;uniform vec3 uBot;varying vec3 vPos;void main(){float h=clamp(normalize(vPos).y*1.6+0.15,0.0,1.0);gl_FragColor=vec4(mix(uBot,uTop,pow(h,0.75)),1.0);}',
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 24, 16), this.skyMat);
    this.S.add(this.sky);

    this.R.shadowMap.enabled = true;
    this.R.shadowMap.type = THREE.PCFShadowMap;
    this.dl.shadow.mapSize.set(512, 512);
    Object.assign(this.dl.shadow.camera, { left: -25, right: 25, top: 60, bottom: -60, near: 1, far: 220 });
    this.dl.shadow.camera.updateProjectionMatrix();
    this.dl.shadow.bias = -0.0005;
    this.S.add(this.dl.target);

    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const Bm = (c) => new THREE.MeshBasicMaterial({ color: c });
    this._B = B;
    this._Bm = Bm;

    const r = rng(7);
    const L = TRACK + 2900;
    const mid = -TRACK / 2 - 1150;

    const cx = document.createElement('canvas');
    cx.width = 512;
    cx.height = 256;
    const g = cx.getContext('2d');
    g.fillStyle = '#15131f';
    g.fillRect(0, 0, 512, 256);
    // Subtle asphalt grain + tire track wear (PRNG avoids diagonal moire lines)
    for (let p = 0; p < 2400; p++) {
      g.fillStyle = p % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.07)';
      g.fillRect(Math.floor(r() * 512), Math.floor(r() * 256), 2, 2);
    }
    for (let k = 0; k < 8; k++) {
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.fillRect(k * 64 + 14, 0, 10, 256);
      g.fillRect(k * 64 + 40, 0, 10, 256);
    }
    g.fillStyle = '#d4d0f0';
    for (let k = 1; k < 8; k++) g.fillRect(k * 64 - 2, 0, 4, 118);
    g.fillStyle = 'rgba(255,212,0,0.65)';
    g.fillRect(6, 0, 5, 256);
    g.fillRect(501, 0, 5, 256);

    const t = new THREE.CanvasTexture(cx);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, L / 12);
    t.anisotropy = Math.min(4, this.R.capabilities.getMaxAnisotropy?.() || 1);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(24, L, 1, 1),
      new THREE.MeshStandardMaterial({ map: t, roughness: 0.22, metalness: 0.55, envMapIntensity: 0.95 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, mid);
    road.receiveShadow = true;
    this.S.add(road);

    this.grMat = new THREE.MeshStandardMaterial({ color: 0x07050f, roughness: 0.9, metalness: 0.1 });
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(700, L, 1, 1), this.grMat);
    gr.rotation.x = -Math.PI / 2;
    gr.position.set(0, -0.08, mid);
    this.S.add(gr);

    this.waterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(700, L, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x0e4d7a, roughness: 0.08, metalness: 0.85, envMapIntensity: 1.3 })
    );
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.set(365, -0.18, mid);
    this.waterMesh.visible = false;
    this.S.add(this.waterMesh);

    // Metallic guardrails
    const railMat = new THREE.MeshStandardMaterial({ color: 0x8c92ac, metalness: 0.8, roughness: 0.3 });
    [-12.6, 12.6].forEach((x) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, L, 1, 1, 1), railMat);
      rail.position.set(x, 0.45, mid);
      this.S.add(rail);
    });

    [
      [-12.2, 0x22e6ff],
      [12.2, 0xff2bd6],
    ].forEach(([x, c]) => {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, L, 1, 1, 1), Bm(c));
      e.position.set(x, 0.15, mid);
      this.S.add(e);
      this.EDG.push(e);
    });

    const n = Math.ceil(L / 14) * 2;
    const bd = new THREE.InstancedMesh(
      B(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x15112e, roughness: 0.6, envMapIntensity: 0.4 }),
      n
    );
    const st = new THREE.InstancedMesh(B(1, 1, 1), Bm(0xffffff), n);
    const o = new THREE.Object3D();
    let i = 0;
    for (let z = 60; z > -L + 300; z -= 14) {
      for (const s of [-1, 1]) {
        const rr = rng(7 + (Math.round((60 - z) / 14) % 120) * 2 + (s > 0 ? 1 : 0));
        const w = 6 + rr() * 8;
        const h = 10 + rr() * 55;
        o.position.set(s * (15 + w / 2 + rr() * 8), h / 2, z);
        o.scale.set(w, h, 10);
        o.updateMatrix();
        bd.setMatrixAt(i, o.matrix);

        const px = s * 14.8;
        o.position.set(px, h / 2, z);
        o.scale.set(0.3, h * 0.9, 8);
        o.updateMatrix();
        st.setMatrixAt(i, o.matrix);
        st.setColorAt(i, new THREE.Color(COLS[Math.floor(rr() * 6)]));
        i++;
      }
    }
    bd.count = st.count = i;
    st.instanceColor.needsUpdate = true;
    this.sceneryGroup = new THREE.Group();
    this.sceneryGroup.add(bd, st);
    this.ST = st;

    const np = Math.ceil(L / 40) * 2;
    const po = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.12, 7), Bm(0x2a2650), np);
    this.HDM = Bm(0xffd9a0);
    const hd = new THREE.InstancedMesh(new THREE.SphereGeometry(0.45, 8, 6), this.HDM, np);
    let k = 0;
    for (let z = 20; z > -L + 300; z -= 40) {
      for (const s of [-1, 1]) {
        o.scale.set(1, 1, 1);
        o.position.set(s * 13.5, 3.5, z);
        o.updateMatrix();
        po.setMatrixAt(k, o.matrix);
        o.position.set(s * 13.5, 7, z);
        o.updateMatrix();
        hd.setMatrixAt(k++, o.matrix);
      }
    }
    po.count = hd.count = k;
    this.sceneryGroup.add(po, hd);
    this.S.add(this.sceneryGroup);

    const gate = (z, c) => {
      const m = Bm(c);
      m.userData.g = 1;
      [-12.5, 12.5].forEach((x) => {
        const p = new THREE.Mesh(B(0.6, 9, 0.6), m);
        p.position.set(x, 4.5, z);
        this.S.add(p);
      });
      const b = new THREE.Mesh(B(25.6, 0.7, 0.7), m);
      b.position.set(0, 9, z);
      this.S.add(b);
    };
    gate(0, 0x5dffa0);
    [0.25, 0.5, 0.75].forEach((f) => gate(-TRACK * f, 0x22e6ff));
    gate(-TRACK, 0xffffff);

    const fc = document.createElement('canvas');
    fc.width = fc.height = 64;
    const f = fc.getContext('2d');
    for (let a = 0; a < 8; a++) {
      for (let b = 0; b < 8; b++) {
        f.fillStyle = (a + b) % 2 ? '#fff' : '#111';
        f.fillRect(a * 8, b * 8, 8, 8);
      }
    }
    const ft = new THREE.CanvasTexture(fc);
    ft.wrapS = ft.wrapT = THREE.RepeatWrapping;
    ft.repeat.set(12, 1);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(24, 2), new THREE.MeshBasicMaterial({ map: ft }));
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(0, 0.02, -TRACK);
    fl.userData.g = 1;
    this.S.add(fl);

    const sl = new THREE.Mesh(new THREE.PlaneGeometry(24, 0.6), Bm(0x5dffa0));
    sl.rotation.x = -Math.PI / 2;
    sl.position.set(0, 0.02, 0);
    this.S.add(sl);

    // Start & Finish Stadium Grandstands + Giant 3-Tier Winner's Podium + Checkered Flags + Real-life Audience & Cheer Girls
    const stdDark = new THREE.MeshStandardMaterial({ color: 0x181530, roughness: 0.7, metalness: 0.3 });
    const gantryFlagTex = new THREE.CanvasTexture(fc);
    gantryFlagTex.colorSpace = THREE.SRGBColorSpace;
    const flagMat = new THREE.MeshBasicMaterial({ map: gantryFlagTex, side: THREE.DoubleSide });

    const texLoader = new THREE.TextureLoader();
    const girlTex = texLoader.load('/images/cheer_girl.png');
    girlTex.colorSpace = THREE.SRGBColorSpace;
    const girlGeo = new THREE.PlaneGeometry(1.75, 3.5);
    girlGeo.translate(0, 1.75, 0);
    const girlMat = new THREE.MeshBasicMaterial({
      map: girlTex,
      color: 0xf4f4f8,
      transparent: true,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
    });

    const crowdTex1 = texLoader.load('/images/crowd_row1.png');
    crowdTex1.colorSpace = THREE.SRGBColorSpace;
    crowdTex1.wrapS = THREE.RepeatWrapping;
    crowdTex1.wrapT = THREE.ClampToEdgeWrapping;
    crowdTex1.repeat.set(8, 1);

    const crowdTex2 = texLoader.load('/images/crowd_row2.png');
    crowdTex2.colorSpace = THREE.SRGBColorSpace;
    crowdTex2.wrapS = THREE.RepeatWrapping;
    crowdTex2.wrapT = THREE.ClampToEdgeWrapping;
    crowdTex2.repeat.set(8, 1);

    const crowdRowGeo = new THREE.PlaneGeometry(74, 2.35);
    crowdRowGeo.translate(0, 1.175, 0);
    const makeCrowdMat = (tex) =>
      new THREE.MeshBasicMaterial({
        map: tex,
        color: 0xf0f0f6,
        transparent: true,
        alphaTest: 0.25,
        side: THREE.DoubleSide,
      });
    const crowdMat1 = makeCrowdMat(crowdTex1);
    const crowdMat2 = makeCrowdMat(crowdTex2);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x25283a, roughness: 0.5, metalness: 0.6 });

    this.crowdMeshes = [];
    this.cheerGirls = [];

    const addAudience = (grp, zPos) => {
      [-1, 1].forEach((side) => {
        for (let tier = 0; tier < 5; tier++) {
          for (let row = 0; row < 2; row++) {
            const baseY = 2.38 + tier * 2.4 + row * 0.5;
            const sx = side * (23.6 + tier * 4.4 + row * 1.8);
            const fanRow = new THREE.Mesh(crowdRowGeo, (tier + row) % 2 === 0 ? crowdMat1 : crowdMat2);
            fanRow.position.set(sx, baseY, zPos);
            fanRow.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
            grp.add(fanRow);
            this.crowdMeshes.push({ zPos, mesh: fanRow, baseY, phase: tier * 0.9 + row * 1.7 + (side > 0 ? 0 : 0.6) });
          }
        }

        // Overhead stadium canopy roof + support pillars
        const roof = new THREE.Mesh(B(18, 0.45, 76), canopyMat);
        roof.position.set(side * 35.5, 18.2, zPos);
        roof.rotation.z = side * -0.08;
        grp.add(roof);
        [-32, -16, 0, 16, 32].forEach((dz) => {
          const col = new THREE.Mesh(B(0.45, 6.2, 0.45), canopyMat);
          col.position.set(side * 43.2, 15.0, zPos + dz);
          grp.add(col);
        });
      });
    };

    const addCheerGirl = (grp, zPos) => {
      [-1, 1].forEach((side) => {
        const gz = side < 0 && zPos === 0 ? -8.5 : zPos - 2.5;
        const gx = side * 13.2;
        // Raised marshal platform so she stands clearly above the guardrail
        const plat = new THREE.Mesh(B(2.6, 0.7, 2.6), stdDark);
        plat.position.set(gx, 0.35, gz);
        grp.add(plat);
        const platTrim = new THREE.Mesh(B(2.7, 0.16, 2.7), Bm(side < 0 ? 0x22e6ff : 0xff2bd6));
        platTrim.position.set(gx, 0.72, gz);
        grp.add(platTrim);

        const girl = new THREE.Mesh(girlGeo, girlMat);
        girl.position.set(gx, 0.78, gz);
        girl.rotation.y = side < 0 ? Math.PI * 0.38 : -Math.PI * 0.38;
        grp.add(girl);
        this.cheerGirls.push({ zPos, gx, gz, girl, phase: side > 0 ? 0 : 1.5 });
      });
    };

    const addArenaComplex = (zPos, podZPos) => {
      const grp = new THREE.Group();

      // Big & Wide Left & Right Grandstands (5 tall tiers, 76 units long)
      [-1, 1].forEach((side) => {
        for (let tier = 0; tier < 5; tier++) {
          const stand = new THREE.Mesh(B(5.2, 2.4, 76), stdDark);
          stand.position.set(side * (25 + tier * 4.4), 1.2 + tier * 2.4, zPos);
          grp.add(stand);

          const neonStrip = new THREE.Mesh(B(0.4, 0.4, 76), Bm(tier % 2 === 0 ? 0x22e6ff : 0xff2bd6));
          neonStrip.position.set(side * (22.5 + tier * 4.4), 2.4 + tier * 2.4, zPos);
          grp.add(neonStrip);
        }
        // Tall Floodlight towers
        [-28, 0, 28].forEach((dz) => {
          const pole = new THREE.Mesh(B(0.55, 19, 0.55), stdDark);
          pole.position.set(side * 42, 9.5, zPos + dz);
          grp.add(pole);
          const lamp = new THREE.Mesh(B(4.2, 1.4, 0.7), Bm(0xfff6d6));
          lamp.position.set(side * 40.5, 19.2, zPos + dz);
          grp.add(lamp);
        });
      });

      // Giant Wide 3-Tier Winner's Podium clearly visible beside the track
      const podX = -17.4;
      const podBase = new THREE.Mesh(B(9.2, 1.0, 15.6), stdDark);
      podBase.position.set(podX, 0.5, podZPos);
      grp.add(podBase);

      const podTrim = new THREE.Mesh(B(9.3, 0.24, 15.7), Bm(0x22e6ff));
      podTrim.position.set(podX, 1.05, podZPos);
      grp.add(podTrim);

      // 1st (Gold), 2nd (Silver), 3rd (Bronze)
      const steps = [
        { dz: 0, h: 4.2, c: 0xffd400, top: 0xffea70 },
        { dz: -4.6, h: 3.0, c: 0xd8e2ef, top: 0xffffff },
        { dz: 4.6, h: 2.2, c: 0xe08b46, top: 0xffb370 },
      ];
      steps.forEach((st) => {
        const block = new THREE.Mesh(
          B(6.6, st.h, 4.2),
          new THREE.MeshStandardMaterial({ color: st.c, metalness: 0.7, roughness: 0.2 })
        );
        block.position.set(podX, 1.0 + st.h / 2, podZPos + st.dz);
        grp.add(block);

        const cap = new THREE.Mesh(B(6.7, 0.24, 4.3), Bm(st.top));
        cap.position.set(podX, 1.0 + st.h + 0.1, podZPos + st.dz);
        grp.add(cap);
      });

      // Podium Backdrop Arch
      const archBack = new THREE.Mesh(B(0.6, 8.0, 14.8), stdDark);
      archBack.position.set(podX - 4.1, 4.4, podZPos);
      grp.add(archBack);
      const archBar = new THREE.Mesh(B(0.7, 0.5, 15.0), Bm(0xff2bd6));
      archBar.position.set(podX - 4.0, 8.3, podZPos);
      grp.add(archBar);

      // Checkered flags atop the gantry
      [-9, -3, 3, 9].forEach((fx) => {
        const fpole = new THREE.Mesh(B(0.16, 3.6, 0.16), Bm(0xffffff));
        fpole.position.set(fx, 10.8, zPos);
        grp.add(fpole);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), flagMat);
        flag.position.set(fx + 1.3, 11.8, zPos);
        grp.add(flag);
      });

      addAudience(grp, zPos);
      addCheerGirl(grp, zPos);
      this.S.add(grp);
    };
    addArenaComplex(0, -10);
    addArenaComplex(-TRACK, -TRACK + 6);

    // Mountain tunnel
    this.TUN = new THREE.Group();
    const dk = new THREE.MeshStandardMaterial({ color: 0x0b0a14, roughness: 0.8 });
    const ro = new THREE.InstancedMesh(new THREE.BoxGeometry(27, 0.8, 6), dk, 50);
    const wl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 10, 6), dk, 100);
    const ln = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.15, 6), new THREE.MeshBasicMaterial({ color: 0x5dffa0 }), 50);
    for (let idx = 0; idx < 50; idx++) {
      const z = -900 - idx * 8;
      o.scale.set(1, 1, 1);
      o.position.set(0, 10.2, z);
      o.updateMatrix();
      ro.setMatrixAt(idx, o.matrix);
      o.position.set(-8, 9.7, z);
      o.updateMatrix();
      ln.setMatrixAt(idx, o.matrix);
      for (let s = 0; s < 2; s++) {
        o.position.set(s ? 13.6 : -13.6, 5, z);
        o.updateMatrix();
        wl.setMatrixAt(idx * 2 + s, o.matrix);
      }
    }
    this.TUN.add(ro, wl, ln);
    this.TUN.visible = this.cfg.trk === 'mountain';
    this.S.add(this.TUN);

    // Particles (nitro flames + confetti)
    this.NP = 260;
    this.pg = new THREE.BufferGeometry();
    this.pp = new Float32Array(this.NP * 3).fill(-999);
    this.pcol = new Float32Array(this.NP * 3);
    this.pbase = new Float32Array(this.NP * 3);
    this.pvel = new Float32Array(this.NP * 3);
    this.plife = new Float32Array(this.NP);
    this.pmax = new Float32Array(this.NP).fill(1);
    this.pgrav = new Float32Array(this.NP);
    this.pg.setAttribute('position', new THREE.BufferAttribute(this.pp, 3));
    this.pg.setAttribute('color', new THREE.BufferAttribute(this.pcol, 3));
    this.pts = new THREE.Points(
      this.pg,
      new THREE.PointsMaterial({ size: 0.8, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.pts.frustumCulled = false;
    this.S.add(this.pts);
    this.pIdx = 0;
    this.cfT = 0;

    this.cp = new THREE.Vector3();
    this.ct = new THREE.Vector3();
    this.camLook = new THREE.Vector3(0, 0.72, -6);
    this.fov = 62;

    this._resize();
    this.applyCfg();
  }

  _bindEvents() {
    this._onResize = () => {
      this._resize();
      if (this.FX) this.FX.c.setSize(window.innerWidth, window.innerHeight);
    };
    this._onKeyDown = (e) => {
      if (e.key === 'Escape' && (this.state === 'race' || this.state === 'countdown')) {
        e.preventDefault();
        this.toggleMenu();
      }
    };
    this._onVis = () => {
      if (document.hidden && !this.MP && (this.state === 'race' || this.state === 'countdown')) {
        this.setPause(true);
      }
    };
    this._onPointerDown = (e) => {
      if (this.state !== 'garage') return;
      this._garDrag = { x: e.clientX, y: e.clientY, yaw: this.garYaw, pitch: this.garPitch };
      this.canvas.style.cursor = 'grabbing';
    };
    this._onPointerMove = (e) => {
      if (!this._garDrag || this.state !== 'garage') return;
      const dx = e.clientX - this._garDrag.x;
      const dy = e.clientY - this._garDrag.y;
      this.garYaw = this._garDrag.yaw - dx * 0.008;
      this.garPitch = Math.max(0.08, Math.min(1.05, this._garDrag.pitch + dy * 0.006));
    };
    this._onPointerUp = () => {
      if (this._garDrag) {
        this._garDrag = null;
        if (this.state === 'garage') this.canvas.style.cursor = 'grab';
      }
    };
    this._onWheel = (e) => {
      if (this.state !== 'garage') return;
      this.garDist = Math.max(4.2, Math.min(12, this.garDist + e.deltaY * 0.005));
    };
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: true });
    window.addEventListener('resize', this._onResize);
    window.addEventListener('keydown', this._onKeyDown);
    document.addEventListener('visibilitychange', this._onVis);
  }

  _disposeMaterial(mat, disposeTex = true) {
    if (!mat) return;
    if (disposeTex) {
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap']) {
        if (mat[k] && typeof mat[k].dispose === 'function') mat[k].dispose();
      }
    }
    if (typeof mat.dispose === 'function') mat.dispose();
  }

  _disposeObject(obj, { disposeGeo = true, disposeTex = true } = {}) {
    if (!obj) return;
    obj.traverse((node) => {
      if (node.isMesh || node.isPoints || node.isSprite) {
        if (disposeGeo && node.geometry && !node.userData?.sharedGeo && typeof node.geometry.dispose === 'function') {
          node.geometry.dispose();
        }
        if (node.material) {
          const skipTex = node.userData?.sharedTex || !disposeTex;
          if (Array.isArray(node.material)) {
            node.material.forEach((m) => this._disposeMaterial(m, !skipTex));
          } else {
            this._disposeMaterial(node.material, !skipTex);
          }
        }
      }
    });
  }

  _disposeCar(car) {
    if (!car) return;
    this.S.remove(car);
    this._disposeObject(car, { disposeGeo: !car.userData?.hasGlb, disposeTex: !car.userData?.hasGlb });
  }

  _disposeFx() {
    if (!this.FX) return;
    try {
      this.FX.bl?.dispose?.();
      this.FX.c?.dispose?.();
      this.FX.c?.renderTarget1?.dispose?.();
      this.FX.c?.renderTarget2?.dispose?.();
    } catch {}
    this.FX = null;
  }

  destroy() {
    cancelAnimationFrame(this._raf);
    clearInterval(this._mpInterval);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('keydown', this._onKeyDown);
    document.removeEventListener('visibilitychange', this._onVis);
    this.am.destroy();
    if (this.sock) {
      try {
        this.sock.disconnect();
      } catch {}
    }
    this._disposeFx();
    this.cars.forEach((c) => this._disposeCar(c));
    this.cars = [];
    if (this.pv) this._disposeCar(this.pv);
    this.pv = null;
    if (this.heroCar) this._disposeCar(this.heroCar);
    this.heroCar = null;
    if (this.customMapMesh) {
      this.S.remove(this.customMapMesh);
      this._disposeObject(this.customMapMesh);
      this.customMapMesh = null;
    }
    if (this.glbm) {
      this._disposeObject(this.glbm);
      this.glbm = null;
    }
    if (this.remoteGlbCache) {
      for (const v of this.remoteGlbCache.values()) {
        if (v && typeof v.traverse === 'function') this._disposeObject(v);
      }
      this.remoteGlbCache.clear();
    }
    this.mapUrlCache = {};
    try {
      this.dracoLoader?.dispose?.();
    } catch {}
    try {
      this._envRT?.dispose?.();
    } catch {}
    try {
      this._disposeObject(this.S);
    } catch {}
    try {
      this.R.dispose();
    } catch {}
  }

  _resize() {
    this.R.setSize(window.innerWidth, window.innerHeight, false);
    this.cam.aspect = window.innerWidth / window.innerHeight;
    this.cam.updateProjectionMatrix();
    this.cam.userData.mob = window.innerWidth < window.innerHeight;
  }

  applyCfg() {
    const ratioMap = {
      low: 0.75,
      medium: 1,
      high: Math.min(window.devicePixelRatio || 1, 1.5),
      ultra: Math.min(window.devicePixelRatio || 1, 2),
    };
    this.R.setPixelRatio(this.DR * (ratioMap[this.cfg.q] || 1));
    this.R.setSize(window.innerWidth, window.innerHeight, false);
    if (this.curTrack !== this.cfg.trk) {
      this.theme(this.cfg.trk);
    }
  }

  theme(k) {
    const t = TR[k] || TR.neon;
    if (this.TUN) this.TUN.visible = k === 'mountain';
    this.curTrack = k;
    this.S.background.set(t.bg);
    this.S.fog.color.set(t.bg);
    this.S.fog.density = t.fd;
    this.amb.color.set(t.am);
    this.dl.color.set(t.dl);
    if (this.skyMat) {
      this.skyMat.uniforms.uTop.value.set(t.skyTop || t.bg);
      this.skyMat.uniforms.uBot.value.set(t.skyBot || t.bg);
    }
    if (this.grMat) {
      const grCols = {
        city: 0x080612,
        ocean: 0x1e2b1f,
        alps: 0x223344,
        desert: 0x8f6840,
        canyon: 0x73321c,
        ice: 0x8bb8d6,
        venice: 0x2d2438,
      };
      this.grMat.color.set(grCols[t.env] || 0x080612);
    }
    if (this.waterMesh) {
      this.waterMesh.visible = t.env === 'ocean' || t.env === 'venice';
      if (t.env === 'ocean') this.waterMesh.position.x = 365;
      else if (t.env === 'venice') this.waterMesh.position.x = 365;
    }
    if (this.EDG[0]) this.EDG[0].material.color.set(t.e[0]);
    if (this.EDG[1]) this.EDG[1].material.color.set(t.e[1]);
    if (this.ST) {
      for (let i = 0; i < this.ST.count; i++) {
        this.ST.setColorAt(i, new THREE.Color(t.p[Math.floor(rng(9 + ((i >> 1) % 120) * 2 + (i & 1))() * t.p.length)]));
      }
      this.ST.instanceColor.needsUpdate = true;
    }

    if (t.glbUrl && !this.cfg.customMapId) {
      if (this.activeMapUrl !== t.glbUrl) {
        this.activeMapUrl = t.glbUrl;
        // Keep only the active map buffer in RAM so 15MB+ GLBs don't pile up
        const cachedBuf = this.mapUrlCache[t.glbUrl];
        this.mapUrlCache = {};
        if (cachedBuf) {
          this.mapUrlCache[t.glbUrl] = cachedBuf;
          this.loadMapBuffer(cachedBuf, false);
        } else {
          fetch(t.glbUrl)
            .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('HTTP ' + r.status))))
            .then((buf) => {
              if (this.curTrack === k && !this.cfg.customMapId) {
                this.mapUrlCache = { [t.glbUrl]: buf };
                this.loadMapBuffer(buf, false);
              }
            })
            .catch((err) => console.warn('Map GLB load error:', err));
        }
      }
    } else if (!this.cfg.customMapId && this.activeMapUrl) {
      this.activeMapUrl = null;
      this.mapUrlCache = {};
      this.clearMapGlb();
    }
    if (this.sceneryGroup) {
      this.sceneryGroup.visible = !this.customMapMesh;
    }
  }

  makeCar(c, t = 0, o = {}) {
    const B = this._B;
    const Bm = this._Bm;
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({
      color: c,
      metalness: [0.78, 0.12, 1][o.sk | 0] ?? 0.78,
      roughness: [0.18, 0.82, 0.06][o.sk | 0] ?? 0.18,
      envMapIntensity: 1.25,
    });
    const dk = new THREE.MeshStandardMaterial({ color: 0x090a14, metalness: 0.95, roughness: 0.08, envMapIntensity: 1.4 });
    const carbon = new THREE.MeshStandardMaterial({ color: 0x181924, metalness: 0.4, roughness: 0.45 });
    const add = (geo, mat, x, y, z, rx = 0) => {
      const q = new THREE.Mesh(geo, mat);
      q.position.set(x, y, z);
      if (rx) q.rotation.x = rx;
      g.add(q);
      return q;
    };

    // Sculpted supercar body
    add(B(1.92, 0.1, 4.45), carbon, 0, 0.24, 0); // carbon splitter + side skirts
    add(B(1.86, 0.36, 4.25), m, 0, 0.48, 0); // main lower chassis
    add(B(1.76, 0.18, 1.5), m, 0, 0.56, -1.35, 0.12); // sloped front hood
    add(B(1.42, 0.34, 1.95), dk, 0, 0.82, 0.22, -0.05); // glass canopy
    add(B(1.76, 0.28, 1.25), m, 0, 0.68, 1.45); // rear engine deck
    add(B(1.78, 0.16, 0.22), carbon, 0, 0.34, 2.15); // rear diffuser
    // Side intakes
    add(B(0.14, 0.26, 0.9), carbon, -0.94, 0.5, 0.45);
    add(B(0.14, 0.26, 0.9), carbon, 0.94, 0.5, 0.45);
    // Side mirrors
    add(B(0.24, 0.1, 0.16), m, -0.92, 0.84, -0.45);
    add(B(0.24, 0.1, 0.16), m, 0.92, 0.84, -0.45);
    // LED lightbar tail & aggressive headlights
    add(B(1.64, 0.08, 0.06), Bm(0xff1e38), 0, 0.66, 2.16);
    add(B(0.48, 0.07, 0.06), Bm(0xe8faff), -0.62, 0.46, -2.14);
    add(B(0.48, 0.07, 0.06), Bm(0xe8faff), 0.62, 0.46, -2.14);

    if (o.sk === 3) {
      add(B(0.2, 0.02, 4.1), Bm(0xffffff), -0.28, 0.69, 0);
      add(B(0.2, 0.02, 4.1), Bm(0xffffff), 0.28, 0.69, 0);
    }
    const ug = add(
      new THREE.PlaneGeometry(2.5, 4.9),
      new THREE.MeshBasicMaterial({
        color: o.ug >= 0 && o.ug < 8 ? COLS[o.ug] : c,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
      0,
      0.06,
      0
    );
    ug.userData.off = !(o.ug >= 0 && o.ug < 8);
    ug.visible = !ug.userData.off;
    ug.rotation.x = -Math.PI / 2;
    g.userData.ug = ug;

    g.userData.w = [];
    [
      [-0.98, -1.32],
      [0.98, -1.32],
      [-0.98, 1.32],
      [0.98, 1.32],
    ].forEach(([x, z]) => {
      const w = add(
        new THREE.CylinderGeometry(0.42, 0.42, 0.34, 18),
        new THREE.MeshStandardMaterial({
          color: [0x141418, 0xe4e8f0, 0x22e6ff][o.wh | 0] ?? 0x141418,
          metalness: o.wh === 1 ? 1 : 0.45,
          roughness: o.wh === 1 ? 0.12 : 0.35,
          emissive: o.wh === 2 ? 0x0a6a80 : 0,
        }),
        x,
        0.42,
        z
      );
      w.rotation.z = Math.PI / 2;
      g.userData.w.push(w);
    });

    const fl = add(new THREE.ConeGeometry(0.35, 2.4, 8), Bm(0xff8a00), 0, 0.5, 3.3);
    fl.rotation.x = Math.PI / 2;
    g.userData.fl = fl;
    fl.visible = false;

    const T = CT[t] || CT[0];
    g.scale.set(...T.s);
    if (T.w) {
      add(B(2.05, 0.06, 0.5), carbon, 0, 1.18, 1.92);
      add(B(0.08, 0.35, 0.14), carbon, -0.7, 0.98, 1.92);
      add(B(0.08, 0.35, 0.14), carbon, 0.7, 0.98, 1.92);
    }
    const customModel = o._glbm !== undefined ? o._glbm : (o === this.cfg ? this.glbm : null);
    if (customModel) {
      this._attachCustomCarModel(g, customModel, c, o);
    }
    g.traverse((mesh) => {
      if (mesh.isMesh) {
        const vCount = mesh.geometry?.attributes?.position?.count || 0;
        mesh.castShadow = vCount > 0 && vCount < 2500;
      }
    });
    this.S.add(g);
    return g;
  }

  _attachCustomCarModel(g, model, c, o = {}) {
    const { ug, fl } = g.userData;
    g.children.forEach((ch) => {
      if (ch !== ug && ch !== fl && !ch.isSprite) ch.visible = false;
    });
    const clone = model.clone(true);
    if (o.flip180) clone.rotation.y = Math.PI;
    clone.traverse((node) => {
      if (node.isMesh) {
        node.userData.sharedGeo = true;
        node.userData.sharedTex = true;
        if (o.col !== -1 && node.material) {
          const targetCol = new THREE.Color(c);
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          const clonedMats = mats.map((orig) => {
            const cm = orig.clone();
            if (cm.color && !cm.map) {
              cm.color.lerp(targetCol, 0.45);
            }
            return cm;
          });
          node.material = Array.isArray(node.material) ? clonedMats : clonedMats[0];
        }
      }
    });
    g.userData.hasGlb = true;
    g.add(clone);
  }

  _loadRemoteCarGlb(carGroup, glbId, carColor, o) {
    if (!glbId) return;
    if (!this.remoteGlbCache) this.remoteGlbCache = new Map();
    const cached = this.remoteGlbCache.get(glbId);
    if (cached && cached !== 'loading') {
      this._attachCustomCarModel(carGroup, cached, carColor, o);
      return;
    }
    if (!cached) {
      const s = getServerUrl();
      const base = s === window.location.origin ? '' : s.replace(/\/$/, '');
      const parseBuf = (buf) =>
        new Promise((resolve, reject) => {
          this.gltfLoader.parse(
            buf.slice(0),
            '',
            (g) => {
              const sc = g.scene;
              const bx = new THREE.Box3().setFromObject(sc);
              const sz = bx.getSize(new THREE.Vector3());
              const ctr = bx.getCenter(new THREE.Vector3());
              const pv0 = new THREE.Group();
              sc.position.set(-ctr.x, -bx.min.y, -ctr.z);
              pv0.add(sc);
              pv0.scale.setScalar(4.2 / Math.max(sz.x, sz.z, 0.01));
              if (sz.x > sz.z) pv0.rotation.y = Math.PI / 2;
              if (this.remoteGlbCache.size >= 4) {
                const oldestKey = this.remoteGlbCache.keys().next().value;
                const oldest = this.remoteGlbCache.get(oldestKey);
                this.remoteGlbCache.delete(oldestKey);
                if (oldest && typeof oldest.traverse === 'function') this._disposeObject(oldest);
              }
              this.remoteGlbCache.set(glbId, pv0);
              resolve(pv0);
            },
            reject
          );
        });
      const p = fetch(`${base}/api/cars/${encodeURIComponent(glbId)}/glb`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('HTTP ' + r.status))))
        .catch(() => getGlbModel(glbId).then((rec) => (rec?.data ? rec.data : Promise.reject(new Error('no-glb')))))
        .then(parseBuf)
        .catch(() => {
          this.remoteGlbCache.delete(glbId);
          return null;
        });
      this.remoteGlbCache.set(glbId, p);
    }
    Promise.resolve(this.remoteGlbCache.get(glbId)).then((model) => {
      if (model && carGroup.parent) {
        this._attachCustomCarModel(carGroup, model, carColor, o);
      }
    });
  }

  _myCarCfg() {
    return {
      car: this.cfg.car | 0,
      col: this.cfg.col ?? 0,
      wh: this.cfg.wh | 0,
      sk: this.cfg.sk | 0,
      ug: this.cfg.ug ?? -1,
      customGlbId: this.cfg.customGlbId || null,
      flip180: !!this.cfg.flip180,
    };
  }

  enterGarage() {
    this.cars.forEach((c) => (c.visible = false));
    if (this.heroCar) this.heroCar.visible = false;
    this.state = 'garage';
    this.canvas.style.cursor = 'grab';
    this.showPv();
  }

  exitGarage() {
    if (this.pv) {
      this._disposeCar(this.pv);
      this.pv = null;
    }
    this.state = 'idle';
    this.canvas.style.cursor = '';
    this.refreshHeroCar();
  }

  showPv() {
    if (this.pv) this._disposeCar(this.pv);
    this.pv = this.makeCar(COLS[this.cfg.col] ?? COLS[0], this.cfg.car, this.cfg);
    this.pv.position.set(0, 0, -6);
  }

  refreshHeroCar() {
    if (this.heroCar) {
      this._disposeCar(this.heroCar);
      this.heroCar = null;
    }
    this.heroCar = this.makeCar(COLS[this.cfg.col] ?? COLS[0], this.cfg.car, this.cfg);
    this.heroCar.position.set(0, 0, -6);
    this.heroCar.visible = this.state === 'idle';
  }

  async loadGlb(file) {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const baseName = file.name.replace(/\.glb$/i, '') || 'Custom Car';
      this.pendingGlb = { name: baseName, buffer: buf };
      this.loadGlbBuffer(buf, true);
    } catch {
      this.cb.onToast('Could not read that model');
    }
  }

  loadGlbBuffer(buf, showToast = false) {
    try {
      this.gltfLoader.parse(
        buf.slice(0),
        '',
        (g) => {
          const sc = g.scene;
          const bx = new THREE.Box3().setFromObject(sc);
          const sz = bx.getSize(new THREE.Vector3());
          const c = bx.getCenter(new THREE.Vector3());
          const pv0 = new THREE.Group();
          sc.position.set(-c.x, -bx.min.y, -c.z);
          pv0.add(sc);
          pv0.scale.setScalar(4.2 / Math.max(sz.x, sz.z, 0.01));
          if (sz.x > sz.z) pv0.rotation.y = Math.PI / 2;
          if (this.glbm) this._disposeObject(this.glbm);
          this.glbm = pv0;
          if (this.state === 'garage') this.showPv();
          if (this.state === 'idle') this.refreshHeroCar();
          this.cb.onGlbChange(true, this.pendingGlb);
          if (showToast) this.cb.onToast('Model loaded! Click "Save custom car" to keep it.');
        },
        (err) => {
          console.error('GLB car parse error:', err);
          this.cb.onToast('Could not read that car model');
        }
      );
    } catch (err) {
      console.error('GLB car error:', err);
      this.cb.onToast('Could not read that car model');
    }
  }

  clearGlb() {
    if (this.glbm) this._disposeObject(this.glbm);
    this.glbm = null;
    this.pendingGlb = null;
    if (this.state === 'garage') this.showPv();
    if (this.state === 'idle') this.refreshHeroCar();
    this.cb.onGlbChange(false, null);
  }

  async loadMapGlb(file) {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const baseName = file.name.replace(/\.glb$/i, '') || 'Custom Map';
      this.pendingMapGlb = { name: baseName, buffer: buf };
      this.loadMapBuffer(buf, true);
    } catch {
      this.cb.onToast('Could not read that map');
    }
  }

  loadMapBuffer(buf, showToast = false) {
    try {
      this.gltfLoader.parse(
        buf.slice(0),
        '',
        (g) => {
          if (this.customMapMesh) {
            this.S.remove(this.customMapMesh);
            this._disposeObject(this.customMapMesh);
            this.customMapMesh = null;
          }
          const sc = g.scene;
          const bx = new THREE.Box3().setFromObject(sc);
          const sz = bx.getSize(new THREE.Vector3());
          const c = bx.getCenter(new THREE.Vector3());
          const wrapper = new THREE.Group();
          const minY = Number.isFinite(bx.min.y) ? bx.min.y : 0;
          sc.position.set(
            Number.isFinite(c.x) ? -c.x : 0,
            -minY - 0.15,
            Number.isFinite(c.z) ? -c.z : 0
          );
          wrapper.add(sc);
          const maxSpan = Math.max(sz.x || 1, sz.z || 1, 1);
          if (maxSpan < 120) {
            wrapper.scale.setScalar(240 / maxSpan);
          }
          wrapper.position.set(0, 0, -40);
          this.customMapMesh = wrapper;
          this.S.add(wrapper);
          if (this.sceneryGroup) this.sceneryGroup.visible = false;
          this.cb.onMapGlbChange?.(true, this.pendingMapGlb);
          if (showToast) this.cb.onToast('Map loaded! Click "Save custom map" to keep it.');
        },
        (err) => {
          console.error('GLB map parse error:', err);
          this.cb.onToast('Could not read that map: ' + (err?.message || 'invalid GLB'));
        }
      );
    } catch (err) {
      console.error('GLB map error:', err);
      this.cb.onToast('Could not read that map');
    }
  }

  clearMapGlb() {
    if (this.customMapMesh) {
      this.S.remove(this.customMapMesh);
      this._disposeObject(this.customMapMesh);
      this.customMapMesh = null;
    }
    this.pendingMapGlb = null;
    if (this.sceneryGroup) this.sceneryGroup.visible = true;
    this.cb.onMapGlbChange?.(false, null);
  }

  _mk(name, ci, bot) {
    return {
      name,
      ci,
      bot,
      pos: 0,
      prev: 0,
      speed: 0,
      idx: 0,
      wrong: 0,
      streak: 0,
      pen: 0,
      nitro: 0,
      nt: 0,
      ks: [],
      correct: 0,
      errs: 0,
      total: 0,
      fin: -1,
      wpm: 0,
      rank: 1,
      auto: this.cfg.auto,
      mode: 'ok',
      left: 0,
      next: 0,
      ph: 0,
      w0: 0,
      acc: 1,
      lane: 0,
      vs: 0,
      pitch: 0,
    };
  }

  _mkText(r) {
    const c = (this.cfg.ct || '').replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim().slice(0, 600);
    const n = this.TIMED ? Math.ceil((this.DUR / 60) * 196) + 20 : 75;
    if (c.length < 10) return passage(this.cfg.diff, r, n, this.cfg.tt || 'words');
    let t = c;
    if (this.TIMED) while (t.length < this.DUR * 25) t += ' ' + c;
    return t;
  }

  startSolo() {
    this.MP = false;
    this.paused = false;
    this.cb.onPauseChange(false, false);
    this.am.pause(false);
    this.cars.forEach((c) => this._disposeCar(c));
    this.cars = [];
    const seed = Date.now() & 0xffffff;
    this.rr = rng(seed);
    this.TIMED = this.cfg.mode === 'timed';
    this.DUR = +this.cfg.dur;
    this.text = this._mkText(this.rr);
    this.theme(this.cfg.trk);
    this.S.traverse((o) => {
      if (o.userData.g || (o.material && o.material.userData && o.material.userData.g)) o.visible = !this.TIMED;
    });
    this.rs = [this._mk('You', 0, false)];
    const pool = NAMES.slice().sort(() => this.rr() - 0.5);
    for (let i = 0; i < this.cfg.bots; i++) {
      const bt = this.cfg.tier === 'Mixed' ? Object.keys(TIERS)[i % 6] : this.cfg.tier;
      const [lo, hi] = TIERS[bt];
      const b = this._mk(pool[i], i + 1, true);
      b.tier = bt;
      b.acc = Math.min(0.997, ACC[bt] + this.rr() * 0.004);
      b.w0 =
        (lo + this.rr() * (hi - lo)) *
        (1 + 4 * (1 - b.acc)) *
        { Beginner: 1.04, Easy: 1.12, Medium: 1.17, Hard: 1.21, Expert: 1.25, Pro: 1.28 }[bt];
      b.ph = this.rr() * 6;
      b.next = 20 * (1 + this.rr());
      this.rs.push(b);
    }
    this.rs.forEach((a, i) => {
      a.lane = (LANES[i] - 3.5) * 3;
      const c = this.makeCar(a.bot ? COLS[a.ci % 8] : (COLS[this.cfg.col] ?? COLS[0]), a.bot ? a.ci % 4 : this.cfg.car, a.bot ? {} : this.cfg);
      c.position.set(a.lane, 0, 0);
      this.cars.push(c);
    });
    this.human = this.rs[0];
    this.tick = 0;
    this.acc = 0;
    this.q = [];
    this.qt = [];
    this.nq = false;
    this.endAt = -1;
    this.cdT = 4.2;
    this.state = 'countdown';
    this.cb.onScreenChange('race');
    this._emitHud(true);
  }

  pushInputChar(ch) {
    if (this.state !== 'race' || this.paused) return;
    this.q.push(ch);
    this.qt.push(performance.now());
  }

  triggerNitro() {
    this.nq = true;
    this.nqT = performance.now();
  }

  _rank() {
    this.rs
      .slice()
      .sort((a, b) => (a.fin >= 0 && b.fin >= 0 ? a.fin - b.fin : a.fin >= 0 ? -1 : b.fin >= 0 ? 1 : b.pos - a.pos))
      .forEach((a, i) => (a.rank = i + 1));
  }

  _stepAll() {
    this.tick++;
    let typed = false;
    while (this.q.length) {
      const c = this.q.shift();
      this.qt.shift();
      if (c === '\b') back(this.human);
      else key(this.human, c, this.tick, this.text);
      typed = true;
    }
    if (typed) this._emitHud(false);
    if (this.nq) {
      nitro(this.human);
      this.nq = false;
    }
    for (const a of this.rs) {
      if (a.bot) botStep(a, this.tick, this.text, this.rr);
      simRacer(a, this.tick, this.TIMED);
      if (!this.TIMED && a.fin < 0 && a.idx >= this.text.length && a.wrong === 0) a.fin = this.tick;
    }
    this._rank();
    if (this.human.fin >= 0 && this.endAt < 0) this.endAt = this.tick + 150;
    if (this.endAt >= 0 && this.tick >= this.endAt) this._finishSolo();
    if (this.TIMED && this.state === 'race' && this.tick >= this.DUR * 60) this._finishSolo();
  }

  _finishSolo() {
    this.state = 'done';
    this.paused = false;
    this.cb.onPauseChange(false, false);
    this.am.pause(false);
    this._rank();
    const sr = this.rs.slice().sort((a, b) => a.rank - b.rank);
    const t = this.human.fin >= 0 ? this.human.fin : this.tick;
    const myWpm = this.human.correct / 5 / (Math.max(t, 60) / 3600);
    const myAcc = this.human.total ? (100 * this.human.correct) / this.human.total : 100;
    saveStat(sr[0] === this.human, myWpm, myAcc, this.human.correct, this.human.total);
    recordRaceForDaily(myWpm, myAcc);

    const rows = sr.map((a) => {
      const at = a.fin >= 0 ? a.fin : this.tick;
      const w = a.correct / 5 / (Math.max(at, 60) / 3600);
      return {
        id: a === this.human ? 'me' : a.name,
        rank: a.rank,
        name: a.name,
        isBot: a.bot,
        device: 'keyboard',
        wpm: Math.round(w),
        accuracy: a.total ? Math.round((100 * a.correct) / a.total) : 100,
        finishTimeMs: a.fin >= 0 ? (a.fin / 60) * 1000 : this.TIMED ? this.DUR * 1000 : null,
        dnf: a.fin < 0 && !this.TIMED,
        correct: a.correct,
        errors: a.errs,
      };
    });

    this.cb.onResults({
      winnerText: sr[0] === this.human ? 'You win!' : `${sr[0].name} wins`,
      rows,
      myId: 'me',
      isMp: false,
      soloMeta: {
        wpm: Math.round(myWpm),
        accuracy: Math.round(myAcc),
        rank: this.human.rank,
        players: this.rs.length,
        finishMs: this.human.fin >= 0 ? Math.round((this.human.fin / 60) * 1000) : this.TIMED ? this.DUR * 1000 : null,
        dnf: this.human.fin < 0 && !this.TIMED,
        mode: this.TIMED ? 'timed' : 'passage',
        difficulty: this.cfg.dif || 'medium',
        track: this.cfg.trk || 'neon',
      },
    });
    this.cb.onScreenChange('res');
  }

  _emitHud(force = false) {
    if (!this.human) return;
    const h = this.human;
    const pt = h.total ? Math.round((100 * h.correct) / h.total) : 100;
    const s = Math.max(0, h.idx - 12);
    const e = Math.min(this.text.length, s + 72);
    const chars = [];
    for (let i = s; i < e; i++) {
      const cl = i < h.idx ? 'd' : i < h.idx + h.wrong ? 'w' : i === h.idx + h.wrong ? 'c' : 'r';
      chars.push({ ch: this.text[i] === ' ' ? '\u00a0' : this.text[i], cl });
    }
    const payload = {
      time: (this.TIMED ? Math.max(0, this.DUR - this.tick / 60) : this.tick / 60).toFixed(1),
      pos: `${h.rank}/${this.rs.length}`,
      wpm: Math.round(h.wpm),
      acc: `${pt}%`,
      speedKmh: Math.round((h.speed || 0) * 2.2),
      nitroPct: h.nt > 0 ? h.nt / 1.8 : h.nitro,
      progPct: this.TIMED ? Math.min(100, this.tick / (this.DUR * 0.6)) : Math.min(100, (h.pos / (this.MP ? this.TL : TRACK)) * 100),
      chars,
    };
    if (force || this.tick % 6 === 0) {
      payload.leaderboard = this.rs
        .slice()
        .sort((a, b) => a.rank - b.rank)
        .map((a) => ({
          rank: a.rank,
          name: a.name,
          me: a === this.human,
          wpm: Math.round(a.wpm),
          acc: a.accPct !== undefined ? a.accPct : a.total ? Math.round((100 * a.correct) / a.total) : 100,
        }));
    }
    this.cb.onHudUpdate(payload);
  }

  /* ---------- Pause / Menu ---------- */
  setPause(on) {
    if (this.MP || on === this.paused || !(this.state === 'race' || this.state === 'countdown')) return;
    this.paused = on;
    if (on) {
      this.pauseT0 = performance.now();
      this.q = [];
      this.qt = [];
      this.nq = false;
      this.am.pause(true);
      this.cb.onPauseChange(true, false);
    } else {
      this.raceT0 += performance.now() - this.pauseT0;
      this.nq = false;
      this.am.pause(false);
      this.cb.onPauseChange(false, false);
    }
  }

  toggleMenu() {
    if (!(this.state === 'race' || this.state === 'countdown')) return;
    if (this.MP) {
      this.cb.onPauseChange('toggle', true);
    } else {
      this.setPause(!this.paused);
    }
  }

  quitRace() {
    this.paused = false;
    this.cb.onPauseChange(false, this.MP);
    this.am.pause(false);
    if (this.MP) this.mpLeave();
    else {
      this.state = 'idle';
      this.cb.onScreenChange('setup');
    }
  }

  /* ---------- Multiplayer ---------- */
  _sNow() {
    return Date.now() + this.off;
  }

  _dev() {
    return window.matchMedia('(pointer:coarse)').matches ? 'touch' : 'keyboard';
  }

  _srvMsg() {
    const server = getServerUrl();
    return /localhost|127\.0\.0\.1/.test(server) && !/localhost|127\.0\.0\.1/.test(window.location.hostname)
      ? 'Multiplayer needs the game server: open this page with ?server=https://your-server'
      : 'Cannot reach server ' + server;
  }

  _sync() {
    let best = null;
    let n = 0;
    const go = () => {
      const c0 = Date.now();
      this.sock.emit('sync:ping', c0, (r) => {
        const rtt = Date.now() - c0;
        const o = r.server - (c0 + rtt / 2);
        if (!best || rtt < best.rtt) best = { rtt, o };
        this.off = best.o;
        if (++n < 6) setTimeout(go, 120);
      });
    };
    go();
  }

  _mpConn() {
    return new Promise((ok, no) => {
      if (this.sock && this.sock.connected) return ok();
      if (!this.sock) {
        const server = getServerUrl();
        this.sock = io(server, { auth: { protocolVersion: 1 }, reconnectionDelay: 500 });
        this._bindSocket();
      }
      this.sock.once('connect', ok);
      this.sock.once('connect_error', no);
    });
  }

  _bindSocket() {
    const s = this.sock;
    s.on('connect', () => {
      this.cb.onToast('', 0);
      this._sync();
      if (this.MPS) {
        s.emit('room:join', { code: this.MPS.code, token: this.MPS.token }, (r) => {
          if (r.err) {
            this.cb.onToast('Room no longer exists');
            this.mpLeave();
          } else {
            this.myId = r.playerId;
            this.RM = r.state;
            this.cb.onRoomUpdate(this.RM, this.myId);
          }
        });
      }
    });
    s.on('disconnect', () => this.cb.onToast('Connection lost. Reconnecting…', 0));
    s.on('connect_error', (e) => this.cb.onToast('Server unreachable: ' + e.message, 0));
    s.on('room:state', (st) => {
      this.RM = st;
      if (!this.MP) return;
      if (this.isSpectator) {
        if (st.state === 'lobby') {
          this.state = 'idle';
          this.cb.onResults?.(null);
        }
        this.cb.onRoomUpdate(st, null);
        this.cb.onScreenChange('watch');
        return;
      }
      if (st.state === 'lobby') {
        this.state = 'idle';
        this.cb.onScreenChange('room');
      }
      this.cb.onRoomUpdate(st, this.myId);
    });
    s.on('race:countdown', (d) => this._startMP(d));
    s.on('race:snapshot', (arr) => this._onSnap(arr));
    s.on('race:results', (res) => this._showMpRes(res));
    s.on('race:warning', (w) => this.cb.onToast(`Warning: suspicious input (${w.level})`));
    s.on('room:kicked', () => {
      this.cb.onToast('You were removed by the host');
      this.mpLeave();
    });
    s.on('room:closed', () => {
      this.cb.onToast('Room closed');
      this.mpLeave();
    });
  }

  _enterRoom(r) {
    if (r.err) {
      this.cb.onToast(ERROR_MESSAGES[r.err] || r.err);
      return;
    }
    this.myId = r.playerId;
    this.RM = r.state;
    this.MPS = { code: r.code, token: r.token };
    this.MP = true;
    try {
      sessionStorage.setItem('tra_mp', JSON.stringify(this.MPS));
    } catch {}
    this.cb.onRoomUpdate(this.RM, this.myId);
    this.cb.onScreenChange('room');
  }

  createRoom(name) {
    this._mpConn()
      .then(() => {
        this.sock.emit(
          'room:create',
          {
            authToken: this.tok,
            avatar: AV[this.cfg.av | 0],
            name,
            device: this._dev(),
            carId: 'car' + this.cfg.car,
            carCfg: this._myCarCfg(),
            color: '#' + (COLS[this.cfg.col] ?? COLS[0]).toString(16).padStart(6, '0'),
            settings: {
              trackId: this.cfg.trk,
              difficulty: this.cfg.diff,
              mode: this.cfg.mode,
              durationSec: this.cfg.dur,
              maxPlayers: 8,
              textType: this.cfg.tt || 'words',
              customText: (this.cfg.ct || '').trim().length >= 10 ? this.cfg.ct : undefined,
            },
          },
          (r) => this._enterRoom(r)
        );
      })
      .catch(() => this.cb.onToast(this._srvMsg()));
  }

  joinRoom(code, name) {
    this._mpConn()
      .then(() => {
        this.sock.emit(
          'room:join',
          {
            code: code.trim().toUpperCase(),
            authToken: this.tok,
            avatar: AV[this.cfg.av | 0],
            name,
            device: this._dev(),
            carId: 'car' + this.cfg.car,
            carCfg: this._myCarCfg(),
            color: '#' + (COLS[this.cfg.col] ?? COLS[0]).toString(16).padStart(6, '0'),
          },
          (r) => this._enterRoom(r)
        );
      })
      .catch(() => this.cb.onToast(this._srvMsg()));
  }

  callRoom(ev, data) {
    if (this.sock) {
      const payload =
        ev === 'room:ready'
          ? {
              ...(data || {}),
              carId: 'car' + this.cfg.car,
              carCfg: this._myCarCfg(),
              color: '#' + (COLS[this.cfg.col] ?? COLS[0]).toString(16).padStart(6, '0'),
            }
          : data;
      this.sock.emit(ev, payload, (r) => {
        if (r && r.err) this.cb.onToast(ERROR_MESSAGES[r.err] || r.err);
      });
    }
  }

  watchRoom(code) {
    const cleanCode = String(code || '').trim().toUpperCase().slice(0, 6);
    this._mpConn()
      .then(() => {
        this.sock.emit('room:watch', { code: cleanCode }, (r) => {
          if (!r || r.err) {
            this.cb.onToast(ERROR_MESSAGES[r?.err] || r?.err || 'Room not found');
            return;
          }
          this.isSpectator = true;
          this.MP = true;
          this.myId = null;
          this.RM = r.state;
          this.cb.onResults?.(null);
          this.cb.onRoomUpdate(this.RM, null);
          this.cb.onScreenChange('watch');
          if (r.countdown) {
            this._startMP(r.countdown);
          }
        });
      })
      .catch(() => this.cb.onToast(this._srvMsg()));
  }

  leaveWatch() {
    this.isSpectator = false;
    this.MP = false;
    this.MPD = null;
    this.state = 'idle';
    this.cb.onResults?.(null);
    this.cb.onScreenChange('setup');
  }

  mpLeave() {
    try {
      if (this.sock) this.sock.emit('room:leave');
    } catch {}
    this.MPS = null;
    this.MP = false;
    this.state = 'idle';
    try {
      sessionStorage.removeItem('tra_mp');
    } catch {}
    this.cb.onScreenChange('setup');
  }

  _makeNameSprite(label, colorHex = '#22e6ff') {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 64;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = 'rgba(7, 5, 20, 0.82)';
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(6, 10, 244, 44, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(label || '').slice(0, 16), 128, 33);
    const tex = new THREE.CanvasTexture(cv);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.position.set(0, 2.7, 0);
    sp.scale.set(4.6, 1.15, 1);
    return sp;
  }

  _startMP(d) {
    this.MPD = d;
    this.paused = false;
    this.cb.onPauseChange(false, true);
    this.cars.forEach((c) => this._disposeCar(c));
    this.cars = [];
    this.TIMED = d.mode === 'timed';
    this.DUR = d.durationSec;
    this.TL = d.trackLen;
    this.text = d.text;
    this.theme(this.RM.settings.trackId);

    const playersList = (d.players && d.players.length ? d.players : this.RM?.players || []);
    const ps = this.isSpectator
      ? playersList.slice()
      : playersList.slice().sort((a, b) => (b.id === this.myId ? 1 : 0) - (a.id === this.myId ? 1 : 0));
    this.rs = ps.map((p, i) => {
      const a = this._mk(p.name, i, p.isBot);
      a.id = p.id;
      a.avatar = p.avatar || '';
      a.colorHex = p.color || '#' + COLS[i % 8].toString(16).padStart(6, '0');
      a.q = [];
      a.rp = 0;
      a.lane = (LANES[i] - 3.5) * 3;
      const me = !this.isSpectator && p.id === this.myId;
      const remoteColIdx = p.carCfg?.col;
      const carColor = me
        ? (COLS[this.cfg.col] ?? COLS[0])
        : remoteColIdx >= 0 && COLS[remoteColIdx] != null
          ? COLS[remoteColIdx]
          : p.color
            ? parseInt(p.color.replace('#', ''), 16) || COLS[i % 8]
            : COLS[(i + 2) % 8];
      const parsedId = typeof p.carId === 'string' && /^car\d+$/.test(p.carId) ? parseInt(p.carId.slice(3), 10) % CT.length : i % CT.length;
      const carType = me ? this.cfg.car : (p.carCfg?.car ?? parsedId);
      const remoteCfg = p.carCfg ? { ...p.carCfg } : {};
      if (!me && remoteCfg.customGlbId && remoteCfg.customGlbId === this.cfg.customGlbId && this.glbm) {
        remoteCfg._glbm = this.glbm;
      }
      const c = this.makeCar(carColor, carType, me ? this.cfg : remoteCfg);
      if (!me && remoteCfg.customGlbId && !remoteCfg._glbm) {
        this._loadRemoteCarGlb(c, remoteCfg.customGlbId, carColor, remoteCfg);
      }
      c.position.set(a.lane, 0, 0);
      c.add(this._makeNameSprite(p.name, a.colorHex));
      this.cars.push(c);
      return a;
    });
    this.human = this.isSpectator ? null : this.rs[0];
    this.tick = 0;
    this.q = [];
    this.nq = false;
    this.out = [];
    this.lastT = 0;
    this.S.traverse((o) => {
      if (o.userData.g || (o.material && o.material.userData && o.material.userData.g)) o.visible = !this.TIMED;
    });
    this.cdT = (d.startAtServerMs - this._sNow()) / 1000 + 1.2;
    this.state = 'countdown';
    this.cb.onScreenChange(this.isSpectator ? 'watch' : 'race');
    if (!this.isSpectator) this._emitHud(true);
  }

  _onSnap(arr) {
    const t = performance.now();
    for (const s of arr) {
      const a = this.rs.find((x) => x.id === s.id);
      if (!a) continue;
      a.q.push({ p: s.position, t });
      if (a.q.length > 8) a.q.shift();
      a.pos = s.position;
      a.accPct = Math.round(s.accuracy);
      a.speed = s.speed;
      a.wpm = s.wpm;
      a.nitro = s.nitro;
      a.nt = s.nitroActive ? 100 : 0;
      a.rank = s.rank;
      a.fin = s.finished ? 1 : -1;
    }
  }

  _mpInterp(t, dt = 1 / 60) {
    const rt = t - 150;
    const smooth = 1 - Math.exp(-20 * dt);
    for (const a of this.rs) {
      const k = a.q;
      if (!k.length) continue;
      let target;
      if (rt <= k[0].t) {
        target = k[0].p;
      } else if (rt >= k[k.length - 1].t) {
        const last = k[k.length - 1];
        const extra = Math.min(0.25, Math.max(0, (rt - last.t) / 1000));
        target = last.p + (a.speed || 0) * extra;
      } else {
        target = k[0].p;
        for (let j = 0; j < k.length - 1; j++) {
          if (k[j].t <= rt && rt < k[j + 1].t) {
            target = k[j].p + ((k[j + 1].p - k[j].p) * (rt - k[j].t)) / (k[j + 1].t - k[j].t);
            break;
          }
        }
      }
      if (a.rp === 0 && target > 5) a.rp = target;
      else a.rp += (target - a.rp) * smooth;
    }
  }

  _mt() {
    return (this.lastT = Math.max(this.lastT, Math.round(this._sNow() - this.MPD.startAtServerMs)));
  }

  _mpDrain() {
    let ch = false;
    for (const c of this.q) {
      const cur = this.human.idx + this.human.wrong;
      if (c === '\b') {
        if (this.human.wrong > 0) {
          this.out.push({ i: cur - 1, c: '\b', t: this._mt() });
          back(this.human);
          ch = true;
        }
      } else if (cur < this.text.length) {
        this.out.push({ i: cur, c, t: this._mt() });
        key(this.human, c, this.tick, this.text);
        ch = true;
      }
    }
    this.q = [];
    if (this.nq) {
      this.callRoom('race:nitro');
      this.nq = false;
    }
    if (ch) this._emitHud(true);
  }

  _showMpRes(res) {
    this.state = 'done';
    this.paused = false;
    this.cb.onPauseChange(false, true);
    if (!this.isSpectator) {
      const m = res.find((a) => a.id === this.myId);
      if (m) {
        saveStat(res[0].id === this.myId, m.wpm, m.accuracy, m.correct, m.correct + m.errors);
        recordRaceForDaily(m.wpm, m.accuracy);
      }
    }
    this.cb.onResults({
      winnerText: !this.isSpectator && res[0].id === this.myId ? 'You win!' : `${res[0].name} wins`,
      rows: res,
      myId: this.myId,
      isMp: true,
    });
    this.cb.onScreenChange(this.isSpectator ? 'watch' : 'res');
  }

  /* ---------- Visual Effects & Main Loop ---------- */
  _emitParticle(x, y, z, vx, vy, vz, life, cr, cg, cb, g = 0) {
    const i = this.pIdx++ % this.NP;
    this.pp[i * 3] = x;
    this.pp[i * 3 + 1] = y;
    this.pp[i * 3 + 2] = z;
    this.pvel[i * 3] = vx;
    this.pvel[i * 3 + 1] = vy;
    this.pvel[i * 3 + 2] = vz;
    this.plife[i] = this.pmax[i] = life;
    this.pbase[i * 3] = cr;
    this.pbase[i * 3 + 1] = cg;
    this.pbase[i * 3 + 2] = cb;
    this.pgrav[i] = g;
  }

  _fxOn() {
    if (
      this.cfg.q !== 'ultra' ||
      this.cfg.rm ||
      !(this.state === 'race' || this.state === 'countdown' || this.state === 'done')
    ) {
      if (this.FX && this.cfg.q !== 'ultra') this._disposeFx();
      return false;
    }
    if (!this.FX) {
      try {
        const c = new EffectComposer(this.R);
        c.addPass(new RenderPass(this.S, this.cam));
        const bl = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.12, 0.2, 0.92);
        c.addPass(bl);
        const sp = new ShaderPass({
          uniforms: { tDiffuse: { value: null }, k: { value: 0 } },
          vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader:
            'uniform sampler2D tDiffuse;uniform float k;varying vec2 v;void main(){vec2 d=(v-.5)*k;vec4 s=vec4(0.);for(int i=0;i<8;i++){s+=texture2D(tDiffuse,v-d*float(i)/7.);}gl_FragColor=s/8.;}',
        });
        c.addPass(sp);
        this.FX = { c, bl, sp, pr: 0 };
      } catch (e) {
        console.warn('post-processing unavailable', e);
        this.cfg.q = 'medium';
        return false;
      }
    }
    const pr = this.R.getPixelRatio();
    if (pr !== this.FX.pr) {
      this.FX.c.setPixelRatio(pr);
      this.FX.c.setSize(window.innerWidth, window.innerHeight);
      this.FX.pr = pr;
    }
    this.FX.bl.strength = this.cfg.q === 'ultra' ? 0.2 : 0.12;
    const rb = this.state === 'race' && this.human && !this.paused ? this.human.speed : 0;
    this.FX.sp.uniforms.k.value = Math.min(0.02, (rb / 130) * 0.02) * (this.human && this.human.nt > 0 ? 1.4 : 1);
    return true;
  }

  _bendFrame() {
    this.BU.value = 0;
    this.HU.value = 0;
  }

  _polish(dt, t, focusZ = null) {
    const hi = this.cfg.q === 'high' || this.cfg.q === 'ultra';
    const z0 = focusZ !== null ? focusZ : this.pv ? this.pv.position.z : this.cars[0] ? this.cars[0].position.z : 0;
    this.dl.position.set(-20, 40, z0 + 15);
    this.dl.target.position.set(0, 0, z0 - 10);
    this.dl.target.updateMatrixWorld();
    this.dl.castShadow = hi;

    if (this.HDM) {
      const p = this.cfg.rm ? 0.85 : 0.7 + 0.3 * Math.sin(t / (this.curTrack === 'cyber' ? 90 : 260));
      const c = LC[this.curTrack] || LC.neon;
      this.HDM.color.setRGB(c[0] * p, c[1] * p, c[2] * p);
    }

    if (this.cheerGirls) {
      for (const cg of this.cheerGirls) {
        if (Math.abs(z0 - cg.zPos) < 450) {
          cg.girl.rotation.y = Math.atan2(this.cam.position.x - cg.gx, this.cam.position.z - cg.gz);
          if (!this.cfg.rm) {
            cg.girl.rotation.z = Math.sin(t * 0.006 + cg.phase) * 0.04;
            cg.girl.position.y = 0.78 + Math.abs(Math.sin(t * 0.008 + cg.phase)) * 0.07;
          }
        }
      }
    }
    if (!this.cfg.rm && this.crowdMeshes) {
      for (const cm of this.crowdMeshes) {
        if (Math.abs(z0 - cm.zPos) < 450) {
          cm.mesh.position.y = cm.baseY + Math.abs(Math.sin(t * 0.007 + cm.phase)) * 0.14;
        }
      }
    }

    if (this.state === 'race' || this.state === 'done') {
      this.rs.forEach((a, i) => {
        const c = this.cars[i];
        if (!c) return;
        if (a.nt > 0 && !this.cfg.rm) {
          for (let k = 0; k < 2; k++) {
            this._emitParticle(
              c.position.x + (Math.random() - 0.5) * 0.5,
              0.55 + Math.random() * 0.25,
              c.position.z + 3.2,
              (Math.random() - 0.5) * 1.2,
              Math.random() * 0.8,
              5 + Math.random() * 4,
              0.3 + Math.random() * 0.25,
              1,
              0.45 + Math.random() * 0.3,
              0.08
            );
          }
        }
      });
    }

    if (this.human && this.human.fin >= 0 && this.human.rank === 1 && !this.human.cf && this.cars[0]) {
      this.human.cf = 1;
      this.cfT = 3.2;
    }
    if (this.cfT > 0 && this.cars[0]) {
      this.cfT -= dt;
      for (let k = 0; k < 5; k++) {
        this._emitParticle(
          this.cars[0].position.x + (Math.random() - 0.5) * 9,
          4 + Math.random() * 4,
          this.cars[0].position.z + (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 3,
          1 + Math.random() * 3,
          (Math.random() - 0.5) * 3,
          1.8 + Math.random(),
          Math.random(),
          Math.random(),
          Math.random(),
          -6
        );
      }
    }

    for (let i = 0; i < this.NP; i++) {
      if (this.plife[i] > 0) {
        this.plife[i] -= dt;
        this.pvel[i * 3 + 1] += this.pgrav[i] * dt;
        this.pp[i * 3] += this.pvel[i * 3] * dt;
        this.pp[i * 3 + 1] += this.pvel[i * 3 + 1] * dt;
        this.pp[i * 3 + 2] += this.pvel[i * 3 + 2] * dt;
        const f = Math.max(0, this.plife[i] / this.pmax[i]);
        this.pcol[i * 3] = this.pbase[i * 3] * f;
        this.pcol[i * 3 + 1] = this.pbase[i * 3 + 1] * f;
        this.pcol[i * 3 + 2] = this.pbase[i * 3 + 2] * f;
        if (this.plife[i] <= 0) this.pp[i * 3 + 1] = -999;
      }
    }
    this.pg.attributes.position.needsUpdate = true;
    this.pg.attributes.color.needsUpdate = true;

    this.rs.forEach((a, i) => {
      const c = this.cars[i];
      if (!c || c.userData.hasGlb) return;
      const far = Math.abs(c.position.z - this.cam.position.z) > 120;
      if (c.userData.far !== far) {
        c.userData.far = far;
        if (c.children[1]) c.children[1].visible = !far;
        (c.userData.w || []).forEach((w) => (w.visible = !far));
      }
    });
  }

  _passFx(a) {
    const d = a.pos - this.human.pos;
    if (Math.abs(d) > 3) {
      const s = d > 0 ? 1 : -1;
      if (a.ps && a.ps !== s && Math.abs(d) < 30) {
        a.bm = 0.5;
        a.bd = a.lane >= this.human.lane ? 1 : -1;
        this.human.bm = 0.5;
        this.human.bd = -a.bd;
        this.am.bump();
      }
      a.ps = s;
    }
  }

  _frame(t) {
    this._raf = requestAnimationFrame((nt) => this._frame(nt));
    const dt = this.paused ? 0 : Math.min(0.25, (t - this.last) / 1000);
    this.last = t;
    this.fr++;

    if (t - this.ft0 > 500) {
      const f = (this.fr * 1000) / (t - this.ft0);
      this.cb.onFps(Math.round(f));
      if (this.state === 'race' || this.state === 'countdown') {
        if (f < 38) {
          this.drL++;
          this.drH = 0;
          if (this.drL >= 6) {
            this.drL = 0;
            if (this.DR > 0.61) {
              this.DR = Math.round((this.DR - 0.1) * 10) / 10;
              this.applyCfg();
            } else if (this.cfg.q !== 'low' && ++this.lowc >= 2) {
              this.cfg.q = Q[Q.indexOf(this.cfg.q) - 1];
              this.lowc = 0;
              this.DR = 1;
              this.applyCfg();
            }
          }
        } else if (f > 58) {
          this.drL = 0;
          if (++this.drH >= 12) {
            this.drH = 0;
            if (this.DR < 1) {
              this.DR = Math.round((this.DR + 0.1) * 10) / 10;
              this.applyCfg();
            }
          }
        } else {
          this.drL = 0;
          this.drH = 0;
        }
      }
      this.fr = 0;
      this.ft0 = t;
    }

    if (this.state === 'countdown' || (this.state === 'race' && this.cdT > 0)) {
      this.cdT -= dt;
      const n = Math.ceil(this.cdT - 1.2);
      this.cb.onCountdown(this.cdT > 1.2 ? String(n) : this.cdT > 0.2 ? 'GO!' : '');
      if (this.state === 'countdown' && this.cdT <= 1.2) {
        this.state = 'race';
        this.raceT0 = performance.now();
        this.acc = 0;
      }
    }

    if (this.state === 'race') {
      const prevTick = this.tick;
      this.acc += dt * (this.human && this.human.fin >= 0 ? 0.3 : 1);
      while (!this.MP && this.acc >= TICK) {
        this._stepAll();
        this.acc -= TICK;
        if (this.state !== 'race') break;
      }
      if (this.state === 'race' && (this.tick !== prevTick && this.tick % 3 === 0)) {
        this._emitHud(false);
      }
    }

    if (this.MP) this.qt.length = 0;
    if (this.MP && (this.human || (this.isSpectator && this.rs.length)) && this.MPD) {
      const prevTick = this.tick;
      this.tick = Math.max(0, Math.floor((this._sNow() - this.MPD.startAtServerMs) * 0.06));
      this._mpInterp(performance.now(), dt);
      if (this.state === 'race') {
        if (!this.isSpectator && this.human) this._mpDrain();
        if (this.tick !== prevTick && this.tick % 3 === 0) {
          if (this.isSpectator) {
            const sorted = this.rs.slice().sort((a, b) => a.rank - b.rank);
            const camIdx = this.rs.length ? Math.floor(performance.now() / 5000) % this.rs.length : 0;
            const focused = this.rs[camIdx];
            this.cb.onSpectatorHud?.({
              time: (this.TIMED ? Math.max(0, this.DUR - this.tick / 60) : this.tick / 60).toFixed(1),
              focusedId: focused?.id || null,
              rows: sorted.map((a) => ({
                id: a.id,
                rank: a.rank,
                name: a.name,
                avatar: a.avatar || '🏎️',
                colorHex: a.colorHex || '#22e6ff',
                wpm: Math.round(a.wpm),
                acc: a.accPct ?? 100,
                pct: this.TIMED
                  ? Math.min(100, Math.round((this.tick / (this.DUR * 0.6))))
                  : Math.min(100, Math.round((a.pos / (this.TL || TRACK)) * 100)),
                nitro: a.nt > 0,
                finished: a.fin >= 0,
              })),
            });
          } else {
            this._emitHud(false);
          }
        }
      }
    }

    this.am.frame(dt, {
      state: this.state,
      human: this.human,
      cdT: this.cdT,
      curTrack: this.curTrack,
    });
    this._bendFrame();

    const al = this.state === 'race' ? this.acc / TICK : 0;
    this.WO = this.TIMED && this.human ? Math.floor(this.human.pos / 1680) * 1680 : 0;
    if (this.WO !== this.lastWO) {
      const dwo = this.WO - this.lastWO;
      this.cam.position.z += dwo;
      this.camLook.z += dwo;
      this.lastWO = this.WO;
    }

    const trkCfg = TR[this.cfg.trk] || TR.neon;
    this.EDG.forEach((e, i) => e.material.color.set(trkCfg.e[i]).multiplyScalar(0.75 + 0.25 * Math.sin(t / 300)));

    const vsAlpha = 1 - Math.exp(-8 * dt);
    const pitchAlpha = 1 - Math.exp(-12 * dt);
    this.rs.forEach((a, i) => {
      const c = this.cars[i];
      if (!c) return;
      const p = this.MP ? a.rp : a.prev + (a.pos - a.prev) * al;
      c.position.z = this.WO - p;
      if (this.state === 'race' && this.human && a !== this.human) this._passFx(a);
      c.position.x =
        a.lane + ((a.bm = Math.max(0, (a.bm || 0) - dt)) > 0 ? Math.sin((a.bm / 0.5) * Math.PI) * 0.45 * (a.bd || 1) : 0);
      a.vs += (a.speed - a.vs) * vsAlpha;
      const ac = a.speed - a.vs;
      a.pitch += (-ac * 0.12 - a.pitch) * pitchAlpha;
      c.rotation.x = Math.max(-0.08, Math.min(0.08, a.pitch));
      c.rotation.z = Math.sin(t * 0.003 + i) * 0.004 * Math.min(1, a.speed / 40);
      if ((a.errs || 0) > (a.le || 0)) {
        a.le = a.errs;
        a.dr = 0.7;
      }
      a.dr = Math.max(0, (a.dr || 0) - dt);
      c.rotation.y = a.dr > 0 ? Math.sin((a.dr / 0.7) * Math.PI) * 0.32 * (i % 2 ? 1 : -1) : 0;
      c.userData.w.forEach((w) => (w.rotation.x += a.speed * dt * 2.4));
      c.userData.ug.visible = this.cfg.q !== 'low' && !c.userData.ug.userData.off;
      const fl = c.userData.fl;
      fl.visible = a.nt > 0;
      if (fl.visible) fl.scale.set(1, 0.7 + Math.random() * 0.6, 1);
    });

    const idle = this.state === 'idle';
    let hc = null;
    let focusRacer = this.human;
    if (!idle && this.state !== 'garage') {
      if (this.isSpectator && this.rs.length) {
        const camIdx = Math.floor(performance.now() / 5000) % this.rs.length;
        focusRacer = this.rs[camIdx];
        hc = this.cars[camIdx] || this.cars[0];
      } else {
        hc = this.cars[0];
      }
    }
    this._polish(dt, t, hc ? hc.position.z : null);
    if (idle) {
      this.cars.forEach((c) => (c.visible = false));
      if (!this.heroCar) this.refreshHeroCar();
      if (this.heroCar) this.heroCar.visible = true;
      const a = this.cfg.rm ? 0.55 : 0.4 + Math.sin(t / 5500) * 0.45;
      const isDesktop = window.innerWidth >= 760;
      const sx = isDesktop ? Math.cos(a) * 1.15 : 0;
      const sz = isDesktop ? -Math.sin(a) * 1.15 : 0;
      this.cam.position.set(Math.sin(a) * 5.6 + sx, 1.55, -6 + Math.cos(a) * 5.6 + sz);
      this.camLook.set(sx, 0.72, -6 + sz);
      this.cam.lookAt(this.camLook);
      this.cam.fov = 44;
      this.cam.updateProjectionMatrix();
    } else if (this.heroCar) {
      this.heroCar.visible = false;
    }
    if (this.state === 'garage' && this.pv) {
      const a = this.garYaw;
      const p = this.garPitch;
      const d = this.garDist;
      const isDesktop = window.innerWidth >= 760;
      const shiftX = isDesktop ? Math.cos(a) * 2.2 : 0;
      const shiftZ = isDesktop ? -Math.sin(a) * 2.2 : 0;
      const shiftY = isDesktop ? 0 : -0.9;
      const horiz = Math.cos(p) * d;
      const camY = 0.8 + Math.sin(p) * d + shiftY;
      this.cam.position.set(Math.sin(a) * horiz + shiftX, camY, this.pv.position.z + Math.cos(a) * horiz + shiftZ);
      this.camLook.set(shiftX, 0.8 + shiftY, this.pv.position.z + shiftZ);
      this.cam.lookAt(this.camLook);
      this.cam.fov = 45;
      this.cam.updateProjectionMatrix();
    }
    if (hc) {
      const sp = focusRacer ? focusRacer.speed : 0;
      const nt = focusRacer && focusRacer.nt > 0;
      const mob = this.cam.userData.mob;
      const sh = this.cfg.rm || this.paused ? 0 : nt ? 0.06 : sp > 60 ? 0.02 : 0;
      if (this.state === 'countdown') {
        const k = this.cfg.rm ? 0 : Math.max(0, (this.cdT - 0.2) / 4);
        this.cp.set(hc.position.x + Math.sin(k * 3) * 16 * k, 3 + 7 * k, hc.position.z + 9 + 16 * k);
        this.ct.copy(hc.position);
      } else if (focusRacer && focusRacer.fin >= 0) {
        const an = t / 1700;
        this.cp.set(hc.position.x + Math.sin(an) * 9, 2.4, hc.position.z + Math.cos(an) * 9);
        this.ct.set(hc.position.x, 0.9, hc.position.z);
      } else {
        this.cp.set(hc.position.x * 0.6, mob ? 4.6 : 3.2, hc.position.z + (mob ? 12 : 9) + sp * 0.02);
        this.ct.set(hc.position.x * 0.6, 1, hc.position.z - 14);
      }
      this.cp.x += (Math.random() - 0.5) * sh * 3;
      this.cp.y += (Math.random() - 0.5) * sh * 3;
      const camAlpha = 1 - Math.exp(-(this.state === 'countdown' ? 8 : 12) * dt);
      this.cam.position.lerp(this.cp, camAlpha);
      this.camLook.lerp(this.ct, camAlpha);
      this.cam.lookAt(this.camLook);
      const tf = (mob ? 72 : 60) + (this.cfg.rm ? 0 : sp * 0.18 + (nt ? 8 : 0));
      this.fov += (tf - this.fov) * (1 - Math.exp(-6 * dt));
      this.cam.fov = this.fov;
      this.cam.updateProjectionMatrix();
    }

    if (this.sky) {
      this.sky.position.copy(this.cam.position);
    }

    if (!(this.cfg.f30 && this.rf++ & 1)) {
      if (this._fxOn()) this.FX.c.render();
      else this.R.render(this.S, this.cam);
    }
  }
}
