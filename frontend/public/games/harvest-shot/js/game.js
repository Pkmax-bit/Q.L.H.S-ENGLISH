/**
 * Harvest Shot — vòng lặp game.
 * Game không tự tính xu hay chấm bài: nó gửi việc đã làm cho trang web (ShopPlayPage),
 * máy chủ tính theo backend/src/services/harvestRules.js rồi trả bản lưu mới về.
 */
(function () {
  "use strict";
  if (typeof THREE === "undefined") return;

  const {
    SEASONS, CROPS, NORMAL_CROPS, VIP_CROPS,
    VIP_COLS, VIP_ROWS, VIP_SPACING, VIP_ORIGIN, COLS, SPACING, MAX_ROWS,
  } = HS_CONTENT;
  const LAND_COST = 50;
  const PASS_RATIO = 0.7;
  const SEASON_AUTO_SEC = 90;
  const FOV = 50;
  const FLYER_DEPTH = 9;
  // Màu hoa trong đồng. Không có xanh lá vì xanh lá nghĩa là đúng.
  const FLYER_COLORS = ["#c8385a", "#6f56c0", "#2073b0", "#b45309", "#a63d8f", "#0f7681"];
  const PETALS = ["#ff9ebb", "#ffd35c", "#b9a2f2", "#ffffff", "#ff8a7a"];
  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  const $ = (id) => document.getElementById(id);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = matchMedia("(pointer: coarse)").matches;
  const audio = HS_AUDIO.createAudioBus();
  const canvas = $("c");

  // ========== TRẠNG THÁI ==========
  let packs = { fill: HS_CONTENT.FILL_STAGES, vocab: HS_CONTENT.VOCAB_STAGES, boss: HS_CONTENT.BOSS_DEFS };
  let save = null; // bản lưu gần nhất máy chủ trả về
  let clockOffset = 0; // giờ máy chủ - giờ máy này
  let playerName = "";
  let mode = "menu"; // menu | farm | lesson
  let view = "main"; // main | vip (màn hình dọc không đủ rộng cho cả hai vườn)
  let seasonAutoT = 0;
  let paused = false;
  let L = null; // bài đang chơi
  let flyers = [];
  let shake = 0;

  const serverNow = () => Date.now() + clockOffset;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const icon = (name) => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const cropName = (k) => CROPS[k]?.label || k;

  // ========== NÓI CHUYỆN VỚI TRANG WEB ==========
  const embedded = window.parent !== window;
  const host = (msg) => window.parent.postMessage({ source: "harvest-shot", ...msg }, location.origin);
  const waiting = new Map();
  let queue = [];
  let inFlight = false;
  let nextId = 1;

  /** Gộp các việc bấm liên tiếp vào một yêu cầu, gửi lần lượt để giữ đúng thứ tự. */
  function send(action) {
    return new Promise((resolve) => {
      queue.push({ action, resolve });
      flush();
    });
  }

  function flush() {
    if (inFlight || !queue.length) return;
    const batch = queue.splice(0, 40);
    inFlight = true;
    const id = nextId++;
    waiting.set(id, (reply) => {
      inFlight = false;
      if (reply.data) applySave(reply.data);
      batch.forEach((b, i) => b.resolve(reply.data?.results[i] || { ok: false, offline: true, message: reply.error || "Mất kết nối" }));
      flush();
    });
    host({ type: "actions", id, actions: batch.map((b) => b.action) });
  }

  function applySave(data) {
    save = data.save;
    clockOffset = data.now - Date.now();
    syncPlots();
    updateHud();
  }

  // ========== CẢNH 3D ==========
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.1, 120);
  scene.add(camera);
  const renderer = HS_WORLD.setupRenderer(THREE, canvas, touch);
  const world = HS_WORLD.createWorld(THREE, scene, { COLS, SPACING, VIP_COLS, VIP_ROWS, VIP_SPACING, VIP_ORIGIN });
  const plantKit = HS_PLANTS.createPlantKit(THREE);
  const group = () => { const g = new THREE.Group(); scene.add(g); return g; };
  const plantGroup = group();
  const flyerGroup = group();
  const bossGroup = group();
  const vfx = group();
  const raycaster = new THREE.Raycaster();
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const lamb = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
  const mesh = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const drop = (obj) => {
    obj.parent?.remove(obj);
    obj.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose?.(); });
  };

  /** Chụp chính cây 3D trong vườn làm hình trên gói hạt, để hình và cây luôn khớp nhau. */
  const cropImg = (() => {
    const shots = {};
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    r.setSize(150, 150);
    const stage = new THREE.Scene();
    stage.add(new THREE.HemisphereLight(0xffffff, 0xc8e0a8, 2.6));
    const key = new THREE.DirectionalLight(0xfff2d8, 2.4);
    key.position.set(2, 4, 5);
    stage.add(key);
    for (const k of Object.keys(CROPS)) {
      const plant = plantKit.makePlantMesh(k, true, 1);
      stage.add(plant);
      const box = new THREE.Box3().setFromObject(plant);
      const mid = box.getCenter(v3(0, 0, 0));
      const size = box.getSize(v3(0, 0, 0));
      const half = Math.max(size.x, size.y) * 0.54;
      const eye = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 20);
      eye.position.set(mid.x, mid.y + 1.2, mid.z + 5);
      eye.lookAt(mid);
      r.render(stage, eye);
      shots[k] = r.domElement.toDataURL();
      drop(plant);
    }
    r.dispose();
    r.forceContextLoss();
    return shots;
  })();
  const hex = (n) => `#${n.toString(16).padStart(6, "0")}`;
  /** Gói hạt giống: dùng chung ở thanh dưới, cửa hàng và phần thưởng. */
  const packetArt = (k) => `<span class="art" style="--c:${hex(CROPS[k].color)}"><img src="${cropImg[k]}" alt="" /></span>`;

  /** Hạt bay lên từ giữa mép dưới màn hình. */
  const muzzle = () => fromPx(innerWidth / 2, innerHeight + 10, 4);

  function burst(pos, color, count = 14) {
    if (calm) return;
    for (let i = 0; i < count; i++) {
      const m = mesh(vfx, new THREE.SphereGeometry(0.05 + Math.random() * 0.06, 6, 5), new THREE.MeshBasicMaterial({ color }));
      m.position.copy(pos);
      const vel = v3((Math.random() - 0.5) * 5, 1.5 + Math.random() * 4, (Math.random() - 0.5) * 5);
      let life = 0.8;
      addFx(m, (dt) => {
        life -= dt;
        vel.y -= 9 * dt;
        m.position.addScaledVector(vel, dt);
        m.scale.setScalar(Math.max(0.01, life / 0.8));
        return life > 0;
      });
    }
  }

  const fx = [];
  function addFx(obj, step) { fx.push({ obj, step }); }

  function tracer(from, to, color) {
    const m = mesh(vfx, new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color }));
    let t = 0;
    addFx(m, (dt) => {
      t += dt / (calm ? 0.01 : 0.13);
      m.position.lerpVectors(from, to, Math.min(1, t));
      return t < 1;
    });
  }

  /** Vòng tròn lan ra trên ô đất: xanh nước khi tưới, vàng khi trồng. */
  function ripple(pos, color) {
    const m = mesh(vfx, new THREE.RingGeometry(0.4, 0.55, 28), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, 0.42, pos.z);
    let t = 0;
    addFx(m, (dt) => {
      t += dt / 0.5;
      if (!calm) m.scale.setScalar(1 + t);
      m.material.opacity = Math.max(0, 1 - t);
      return t < 1;
    });
  }

  // ========== MÁY QUAY ==========
  const cam = { pos: v3(0, 8, 8), look: v3(0, 0, -5) };
  const camNow = { pos: v3(0, 8, 8), look: v3(0, 0, -5) };
  const portrait = () => innerWidth / innerHeight < 1.15;

  /** Lùi máy quay đủ xa để cả vườn lọt vào khung hình ở mọi cỡ màn. */
  function placeCamera(jump) {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    if (mode === "lesson") {
      cam.pos.set(0, 2.9, 2.4);
      cam.look.set(0, 3.5, -12);
    } else {
      const wide = !portrait();
      const rows = save?.rows || 3;
      const cx = wide ? 3 : view === "vip" ? VIP_ORIGIN.x + 1.1 : 0;
      const cz = view === "vip" && !wide ? -4 : -1.6 - ((rows - 1) * SPACING) / 2;
      const halfW = wide ? 8.2 : 4.4;
      const halfD = (rows * SPACING) / 2 + 2.4;
      const tan = Math.tan((FOV * Math.PI) / 360);
      const dist = Math.max(halfW / (tan * camera.aspect), (halfD * 0.95) / tan) + 1;
      cam.look.set(cx, 0, cz + 0.4);
      cam.pos.set(cx, dist * 0.72, cz + dist * 0.7);
    }
    if (jump || calm) { camNow.pos.copy(cam.pos); camNow.look.copy(cam.look); applyCamera(); }
  }

  function applyCamera() {
    camera.position.copy(camNow.pos);
    camera.lookAt(camNow.look);
    camera.updateMatrixWorld();
  }

  const toPx = (p) => {
    const q = p.clone().project(camera);
    return { x: ((q.x + 1) / 2) * innerWidth, y: ((1 - q.y) / 2) * innerHeight };
  };
  const ndcOf = (x, y) => new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
  const pxToWorld = (depth) => (2 * depth * Math.tan((FOV * Math.PI) / 360)) / innerHeight;
  /** Điểm trong cảnh nằm đúng dưới một điểm ảnh, cách máy quay một khoảng cho trước. */
  function fromPx(x, y, depth) {
    const n = ndcOf(x, y);
    const h = Math.tan((FOV * Math.PI) / 360) * depth;
    return camera.localToWorld(v3(n.x * h * camera.aspect, n.y * h, -depth));
  }

  // ========== VƯỜN ==========
  const slots = [];
  let picked = null; // ô đang chọn bằng bàn phím hoặc chuột
  const slotKey = (p) => `${p.vip ? "v" : "n"}${p.ix},${p.iz}`;

  function slotPos(ix, iz, vip) {
    if (vip) return v3(VIP_ORIGIN.x + ix * VIP_SPACING, 0.36, VIP_ORIGIN.z + iz * VIP_SPACING);
    // Hàng gần nhất đứng yên, mua thêm đất thì vườn mở về phía sau
    return v3((ix - (COLS - 1) / 2) * SPACING, 0.34, -1.6 - (save.rows - 1 - iz) * SPACING);
  }

  function addSlot(ix, iz, vip) {
    const dirt = new THREE.Group();
    const heap = mesh(dirt, new THREE.SphereGeometry(0.85, 20, 12), lamb(vip ? 0x8d6a98 : 0xa8734a, { roughness: 1 }), 0, -0.06);
    heap.scale.y = 0.24;
    heap.receiveShadow = true;
    scene.add(dirt);
    const marker = mesh(scene, new THREE.RingGeometry(0.84, 0.98, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    marker.rotation.x = -Math.PI / 2;
    slots.push({ ix, iz, vip, key: slotKey({ ix, iz, vip }), dirt, marker, plot: null, mesh: null, stage: "", busy: false });
  }

  function syncPlots() {
    if (!slots.length) for (let iz = 0; iz < VIP_ROWS; iz++) for (let ix = 0; ix < VIP_COLS; ix++) addSlot(ix, iz, true);
    const before = slots.length;
    for (let iz = (slots.length - VIP_COLS * VIP_ROWS) / COLS; iz < save.rows; iz++) for (let ix = 0; ix < COLS; ix++) addSlot(ix, iz, false);
    const plots = new Map(save.plots.map((p) => [slotKey(p), p]));
    for (const s of slots) {
      s.pos = slotPos(s.ix, s.iz, s.vip);
      s.dirt.position.set(s.pos.x, 0.28, s.pos.z);
      s.marker.position.set(s.pos.x, 0.4, s.pos.z);
      const plot = plots.get(s.key) || null;
      if (plot?.crop !== s.plot?.crop || plot?.plantedAt !== s.plot?.plantedAt) s.stage = "";
      s.plot = plot;
      if (!plot && s.mesh) { drop(s.mesh); s.mesh = null; }
      if (s.mesh) s.mesh.position.copy(s.pos);
    }
    if (slots.length !== before) { world.resizePlot(save.rows); placeCamera(before === VIP_COLS * VIP_ROWS); }
  }

  const growth = (p) => Math.min(1, Math.max(0, (serverNow() - p.plantedAt) / Math.max(1, p.readyAt - p.plantedAt)));
  const isRipe = (s) => !!s.plot && serverNow() >= s.plot.readyAt;

  function updatePlants(t) {
    for (const s of slots) {
      const hover = s === picked;
      const ripe = isRipe(s);
      s.marker.material.color.setHex(ripe ? 0xffe24a : hover ? 0xffffff : 0x4aa8ff);
      const thirsty = s.plot && !ripe && !s.plot.watered;
      s.marker.material.opacity = mode === "lesson" ? 0 : hover ? 0.95 : ripe ? 0.8 : thirsty ? 0.55 : 0;
      s.marker.scale.setScalar(ripe && !calm ? 1 + Math.sin(t * 5 + s.ix) * 0.07 : 1);
      if (!s.plot) continue;
      const g = growth(s.plot);
      const stage = ripe ? "ripe" : g >= 0.45 ? "grow" : "sprout";
      if (stage !== s.stage) {
        s.stage = stage;
        if (s.mesh) drop(s.mesh);
        s.mesh = plantKit.makePlantMesh(s.plot.crop, ripe, g);
        s.mesh.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        s.mesh.position.copy(s.pos);
        s.pop = 0;
        plantGroup.add(s.mesh);
      }
      s.pop = Math.min(1, (s.pop || 0) + 0.06);
      const grow = 1.25 * (calm ? 1 : 0.6 + 0.4 * s.pop + Math.sin(s.pop * Math.PI) * 0.18);
      s.mesh.scale.setScalar(grow);
      if (!calm) s.mesh.rotation.z = Math.sin(t * 1.6 + s.ix * 2 + s.iz) * 0.035;
      if (ripe && !calm) s.mesh.position.y = s.pos.y + Math.abs(Math.sin(t * 3 + s.ix)) * 0.12;
    }
  }

  function slotAt(x, y) {
    raycaster.setFromCamera(ndcOf(x, y), camera);
    const hit = raycaster.ray.intersectPlane(new THREE.Plane(v3(0, 1, 0), -0.5), v3(0, 0, 0));
    if (!hit) return null;
    let best = 1.25;
    let found = null;
    for (const s of slots) {
      const d = Math.hypot(hit.x - s.pos.x, hit.z - s.pos.z);
      if (d < best) { best = d; found = s; }
    }
    return found;
  }

  function seedFor(slot) {
    const chosen = CROPS[save.selectedCrop];
    if (!!chosen.vip === slot.vip && save.inventory[save.selectedCrop] > 0) return save.selectedCrop;
    return (slot.vip ? VIP_CROPS : NORMAL_CROPS).find((k) => save.inventory[k] > 0);
  }

  /** Một thao tác cho mọi ô: trống thì trồng, đang lớn thì tưới, chín thì thu hoạch. */
  async function act(slot) {
    if (!slot || slot.busy) return;
    picked = slot;
    const at = { ix: slot.ix, iz: slot.iz, vip: slot.vip };
    let job;
    if (isRipe(slot)) job = { type: "harvest", ...at };
    else if (slot.plot?.watered) { toast("Cây đang lớn, chờ chút nhé"); return; }
    else if (slot.plot) job = { type: "water", ...at };
    else {
      const crop = seedFor(slot);
      if (!crop) {
        toast(slot.vip ? "Vườn ★ cần hạt đặc biệt: thắng boss để có" : "Hết hạt rồi: học bài để có xu mua hạt", false);
        audio.SFX.wrong();
        return;
      }
      job = { type: "plant", ...at, crop };
    }
    slot.busy = true;
    if (job.type === "water") { audio.SFX.water(); ripple(slot.pos, 0x4aa8ff); }
    if (job.type === "plant") { audio.SFX.plant(); ripple(slot.pos, 0xffe24a); }
    const res = await send(job);
    slot.busy = false;
    if (!res.ok) { toast(res.message, false); return; }
    if (job.type !== "harvest") return;
    const def = CROPS[res.crop];
    audio.SFX.harvest();
    burst(slot.pos.clone().add(v3(0, 0.8, 0)), def.color, 16);
    const p = toPx(slot.pos);
    popText(p.x, p.y - 40, `+${res.coins} xu${res.seed ? " +1 hạt" : ""}`);
    say(def.en);
    toast(`${def.en} ${def.ipa} = ${def.label.replace(" ★", "")}`);
  }

  // ========== THÔNG BÁO, ÂM THANH ==========
  let toastTimer = 0;
  function toast(msg, good = true) {
    $("toast").textContent = msg;
    $("toast").className = `show ${good ? "good" : "bad"}`;
    toastTimer = 2.2;
  }

  function popText(x, y, text) {
    const el = document.createElement("div");
    el.className = "pop-text";
    el.textContent = text;
    el.style.left = `${Math.min(innerWidth - 70, Math.max(70, x))}px`;
    el.style.top = `${y}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1100);
  }

  function say(text) {
    if (!save || save.muted || !save.volume || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text));
    u.lang = "en-US";
    u.rate = 0.9;
    u.volume = save.volume;
    speechSynthesis.speak(u);
  }

  // ========== THANH TRẠNG THÁI, CỬA HÀNG, TIẾN ĐỘ ==========
  const isDone = (s) => save.completed.includes(String(s.id));
  const bossBeaten = (b) => save.beatenBoss.includes(String(b.id));
  const lessonsDone = () => [...packs.fill, ...packs.vocab].filter(isDone).length;
  const bossOpen = (b) => !b.unlockNeed
    || (typeof b.unlockNeed === "number" ? lessonsDone() >= b.unlockNeed : save.beatenBoss.includes(b.unlockNeed));
  const starText = (n) => "★".repeat(n) + "☆".repeat(3 - n);

  /** Việc nên làm tiếp, để học sinh luôn biết mình đang tiến tới đâu. */
  function nextGoal() {
    const boss = packs.boss.find((b) => !bossBeaten(b));
    if (boss && bossOpen(boss)) {
      const gift = [].concat(boss.rewardCrops || boss.rewardCrop).filter((k) => CROPS[k]).map(cropName).join(", ");
      return { kind: "boss", id: boss.id, title: `Đấu boss ${boss.name}`, note: `Thắng để mở hạt ${gift}` };
    }
    for (let i = 0; i < Math.max(packs.fill.length, packs.vocab.length); i++) {
      for (const kind of ["fill", "vocab"]) {
        const s = packs[kind][i];
        if (!s || isDone(s)) continue;
        const left = boss && typeof boss.unlockNeed === "number" ? boss.unlockNeed - lessonsDone() : 0;
        return { kind, id: s.id, title: s.title, note: left > 0 ? `Còn ${left} màn nữa là gặp ${boss.name}` : `Thưởng ${s.reward} xu` };
      }
    }
    for (const kind of ["fill", "vocab"]) {
      const s = packs[kind].find((x) => (save.stars[x.id] || 0) < 3);
      if (s) return { kind, id: s.id, title: s.title, note: "Chơi lại để lấy đủ 3 sao" };
    }
    return null;
  }

  function updateHud() {
    $("player-name").textContent = playerName || "Nông dân";
    $("portrait").textContent = (playerName.trim()[0] || "N").toUpperCase();
    for (const el of document.querySelectorAll(".coins")) {
      if (el.textContent !== String(save.coins)) {
        el.textContent = save.coins;
        el.parentElement.classList.remove("bump");
        void el.offsetWidth;
        el.parentElement.classList.add("bump");
      }
    }
    const goal = nextGoal();
    $("goal").hidden = !goal;
    if (goal) {
      $("goal-title").textContent = goal.title;
      $("goal-note").textContent = goal.note;
      $("goal").onclick = () => { audio.SFX.click(); startLesson(goal.kind, goal.id); };
    }
    $("mute").innerHTML = icon(save.muted ? "mute" : "sound");
    $("mute").setAttribute("aria-label", save.muted ? "Bật âm thanh" : "Tắt âm thanh");
    $("volume").value = save.volume;
    audio.setMuted(save.muted);
    audio.setVolume(save.volume);
    buildSeedBar();
    if ($("shop").classList.contains("open")) buildShop();
  }

  let seedBarKey = "";
  function buildSeedBar() {
    const shown = [...NORMAL_CROPS, ...VIP_CROPS].filter((k) => save.inventory[k] > 0 || k === save.selectedCrop);
    const key = shown.map((k) => k + save.inventory[k]).join() + save.selectedCrop;
    if (key === seedBarKey) return;
    seedBarKey = key;
    const bar = $("seed-bar");
    const focused = document.activeElement?.dataset?.crop;
    bar.innerHTML = shown.map((k) => `<button type="button" data-crop="${k}" class="seed ${CROPS[k].vip ? "vip" : ""}"
      aria-pressed="${k === save.selectedCrop}" aria-label="Hạt ${esc(cropName(k))}, còn ${save.inventory[k]}">
      ${packetArt(k)}<span>${esc(cropName(k))}</span><b>${save.inventory[k]}</b></button>`).join("")
      + `<button type="button" class="seed more" data-crop="">${icon("plus")}<span>Mua hạt</span></button>`;
    if (focused) bar.querySelector(`[data-crop="${focused}"]`)?.focus();
  }

  function selectCrop(k) {
    save.selectedCrop = k;
    if (CROPS[k].vip && portrait()) setView("vip");
    else if (portrait()) setView("main");
    buildSeedBar();
    send({ type: "prefs", selectedCrop: k });
  }

  function buildShop() {
    const card = (what, art, name, sub, price, disabled) => `<button type="button" class="packet" data-buy="${what}" ${disabled ? "disabled" : ""}
      aria-label="Mua ${esc(name)}, ${esc(price)}, ${esc(sub)}">${art}<b>${esc(name)}</b><small>${esc(sub)}</small><span class="price">${esc(price)}</span></button>`;
    const seeds = (keys) => keys.map((k) => {
      const c = CROPS[k];
      const locked = c.vip && !save.unlockedVip.includes(k);
      const sub = locked ? "Thắng boss để mở" : `Bán ${c.coins} xu, đang có ${save.inventory[k]}`;
      const price = locked ? "Chưa mở" : c.shop ? `${c.shop} xu / ${c.pack} hạt` : "Quà từ boss";
      return card(k, packetArt(k), c.label, sub, price, locked || !c.shop || save.coins < c.shop);
    }).join("");
    $("shop-normal").innerHTML = seeds(NORMAL_CROPS);
    $("shop-vip").innerHTML = seeds(VIP_CROPS);
    const full = save.rows >= MAX_ROWS;
    $("shop-land").innerHTML = card("land", `<span class="art" style="--c:#a8734a">${icon("land")}</span>`, "Thêm 3 ô đất",
      full ? "Vườn đã rộng nhất" : `Đang có ${save.rows * COLS} ô`, full ? "Đủ rồi" : `${LAND_COST} xu`, full || save.coins < LAND_COST);
  }

  async function buy(what) {
    const res = await send(what === "land" ? { type: "buyLand" } : { type: "buySeed", crop: what });
    if (!res.ok) { audio.SFX.wrong(); toast(res.message, false); return; }
    audio.SFX.correct();
    toast(what === "land" ? "Vườn rộng thêm 3 ô!" : `+${res.pack} hạt ${cropName(what)}`);
    $("shop").querySelector(`[data-buy="${what}"]:not(:disabled)`)?.focus();
  }

  function buildLessons() {
    const goal = nextGoal();
    // Mỗi màn là một bông hoa: chưa học còn là nụ, học xong thì nở
    const bloom = (kind, s, i, note, locked, stars) => `<button type="button" class="bloom ${kind} ${stars === null ? "" : "done"} ${goal?.id === s.id ? "next" : ""}"
      data-kind="${kind}" data-id="${esc(s.id)}" ${locked ? "disabled" : ""} aria-label="${esc(s.title || s.name)}. ${esc(note)}${stars === null ? "" : `. ${stars} trên 3 sao`}">
      <span class="flower"><svg aria-hidden="true"><use href="#i-flower"/></svg><i>${locked ? icon("lock") : kind === "boss" ? icon("crown") : i + 1}</i></span>
      <span class="stars-sm" aria-hidden="true">${stars === null ? "" : starText(stars)}</span>
      <b>${esc(String(s.title || s.name).replace(/^Màn \d+\s*[—–-]\s*/, ""))}</b><small>${esc(note)}</small></button>`;
    // Màn học xong từ bản cũ chưa có số sao: coi như 1 sao để còn mục tiêu chơi lại
    const lesson = (kind) => (s, i) => bloom(kind, s, i, `+${s.reward} xu`, false, isDone(s) ? save.stars[s.id] || 1 : null);
    $("fill-list").innerHTML = packs.fill.map(lesson("fill")).join("");
    $("vocab-list").innerHTML = packs.vocab.map(lesson("vocab")).join("");
    $("boss-list").innerHTML = packs.boss.map((b, i) => {
      const open = bossOpen(b);
      const need = typeof b.unlockNeed === "number" ? `Học ${lessonsDone()}/${b.unlockNeed} màn` : "Thắng boss trước";
      return bloom("boss", b, i, open ? `Máu ${b.hp}, bạn ${b.playerHp} tim` : need, !open, bossBeaten(b) ? 3 : null);
    }).join("");
  }

  function buildProgress() {
    const bar = (label, n, total) => `<div class="prog"><div><span>${label}</span><b>${n}/${total}</b></div>
      <div class="meter"><i style="width:${total ? (n / total) * 100 : 0}%"></i></div></div>`;
    const stages = [...packs.fill, ...packs.vocab];
    const stars = stages.reduce((sum, s) => sum + (isDone(s) ? save.stars[s.id] || 1 : 0), 0);
    $("progress-body").innerHTML = bar("Điền từ", packs.fill.filter(isDone).length, packs.fill.length)
      + bar("Ghép chữ", packs.vocab.filter(isDone).length, packs.vocab.length)
      + bar("Boss đã thắng", packs.boss.filter(bossBeaten).length, packs.boss.length)
      + bar("Sao đã lấy", stars, stages.length * 3)
      + bar("Hạt ★ đã mở", save.unlockedVip.length, VIP_CROPS.length)
      + `<p>Chuỗi trả lời đúng dài nhất: <b>${save.bestStreak}</b></p>`;
  }

  // ========== MÀN HÌNH ==========
  const screens = ["start", "lessons", "shop", "progress", "pause", "result", "tutorial"];
  const openScreen = () => screens.map($).find((el) => el.classList.contains("open"));

  function show(id) {
    toastTimer = 0;
    $("toast").className = "";
    for (const s of screens) $(s).classList.toggle("open", s === id);
    if (id) $(id).querySelector("[data-focus]")?.focus({ preventScroll: true });
    else document.activeElement?.blur?.();
  }

  function openMenu(id, build) {
    if (mode !== "farm") return;
    audio.SFX.click();
    build();
    show(id);
  }

  function enterFarm() {
    mode = "farm";
    L = null;
    clearFlyers();
    clearBoss();
    document.body.dataset.mode = "farm";
    applySeason();
    placeCamera(false);
    show(save.seenTutorial ? null : "tutorial");
    updateHud();
    seasonAutoT = 0;
  }

  function applySeason(silent) {
    const s = SEASONS[save.seasonIndex];
    world.applySeason(s, renderer);
    $("season-name").textContent = s.name;
    $("season-dot").style.background = s.color;
    if (!silent) audio.startAmbient(s.id, s.ambientGain);
  }

  async function nextSeason(byHand) {
    seasonAutoT = 0;
    const res = await send({ type: "season" });
    if (!res.ok) { if (byHand) toast(res.message, false); return; }
    applySeason();
    const s = SEASONS[save.seasonIndex];
    if (byHand) toast(`Mùa ${s.name}: ${s.perk}`);
  }

  function setView(v) {
    view = v;
    $("view-toggle").textContent = v === "vip" ? "← Vườn chính" : "Vườn ★ →";
    placeCamera(false);
  }

  // ========== BIA CHỮ ==========
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /** Vẽ bia bằng đúng cỡ sẽ hiện trên màn hình để chữ luôn nét. */
  function drawFlyer(f, state) {
    const k = Math.min(3, devicePixelRatio * 1.5);
    const c = document.createElement("canvas");
    c.width = Math.round(f.w * k);
    c.height = Math.round(f.h * k);
    const ctx = c.getContext("2d");
    ctx.scale(k, k);
    const [cx, cy] = [f.w / 2, f.h / 2];
    const fill = state === "right" ? "#2b8a3e" : state === "wrong" ? "#6b7280" : f.color;
    const edge = state === "right" ? "#ffe066" : "#fff";
    if (f.letter) {
      // Chữ cái nằm giữa một bông hoa tám cánh
      const r = f.w * 0.29;
      for (const [grow, color] of [[3, edge], [0, fill]]) {
        ctx.fillStyle = color;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.39;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, f.w * 0.155 + grow, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = "#fffbe6";
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.02, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Thẻ đất nặn: viền trắng dày, chân thẻ đậm hơn, một bông hoa cài góc
      const box = (x, y, w, h, r, color) => { ctx.fillStyle = color; roundRect(ctx, x, y, w, h, r); ctx.fill(); };
      const [w, h] = [f.w - 10, f.h - 16];
      box(5, 13, w, h, 24, "rgba(30,60,20,.28)");
      box(5, 8, w, h, 24, edge);
      box(9, 12, w - 8, h - 8, 20, fill);
      box(9, 12, w - 8, h - 14, 20, "rgba(255,255,255,.13)");
      const [px, py, pr] = [f.w - 24, 14, 6];
      ctx.fillStyle = edge;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - 1.57;
        ctx.beginPath();
        ctx.arc(px + Math.cos(a) * pr, py + Math.sin(a) * pr, 5.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#ffb81f";
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = f.letter ? fill : "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = f.letter ? f.value : state === "wrong" ? `✕ ${f.value}` : state === "right" ? `✓ ${f.value}` : f.value;
    let size = f.letter ? f.h * 0.42 : 29;
    do { ctx.font = `700 ${size}px "Baloo 2", "Segoe UI", sans-serif`; } while (ctx.measureText(label).width > f.w - 34 && !f.letter && (size -= 1) > 11);
    ctx.fillText(label, cx, cy + (f.letter ? size * 0.06 : 2));
    if (f.hotkey && !touch) {
      ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(18, 18, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1f2937";
      ctx.fillText(f.hotkey, 18, 19);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    f.mesh.material.map?.dispose();
    f.mesh.material.map = tex;
    f.mesh.material.needsUpdate = true;
  }

  function clearFlyers() {
    flyers.forEach((f) => drop(f.mesh));
    flyers = [];
  }

  function spawnFlyers(values, letter) {
    clearFlyers();
    const colors = shuffle(FLYER_COLORS);
    flyers = values.map((value, i) => ({
      value, letter, color: colors[i % colors.length], hotkey: letter ? "" : String(i + 1),
      cell: i, phase: Math.random() * 6.28, age: -i * 0.05,
      mesh: mesh(flyerGroup, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, toneMapped: false, fog: false })),
    }));
    flyers.forEach((f) => { f.mesh.renderOrder = 10; });
    layoutFlyers();
  }

  /** Điện thoại xoay ngang: không đủ cao để xếp boss trên đáp án, nên boss đứng bên trái. */
  const squat = () => innerHeight < 480;

  /** Chia vùng trống dưới đề bài thành các ô, mỗi bia một ô: luôn thấy hết và không che nhau. */
  function layoutFlyers() {
    if (!L || !flyers.length) return;
    const top = (L.words ? $("built") : $("question")).getBoundingClientRect().bottom + (L.boss && !squat() ? bossHeight() + 16 : squat() ? 4 : 14);
    const left = squat() && L.boss ? innerWidth * 0.22 : 10;
    const area = { x: left, y: top, w: innerWidth - left - (squat() ? 64 : 10), h: Math.max(60, innerHeight - top - (squat() ? 6 : 74)) };
    const n = Math.max(...flyers.map((f) => f.cell)) + 1;
    const cols = flyers[0].letter
      ? Math.min(n, Math.max(3, Math.min(Math.floor(area.w / 62), Math.ceil(Math.sqrt((n * area.w) / area.h)))))
      : area.w > 700 ? n : Math.min(2, n);
    const rows = Math.ceil(n / cols);
    L.cells = Array.from({ length: n }, (_, i) => ({
      x: area.x + ((i % cols) + 0.5) * (area.w / cols),
      y: area.y + (Math.floor(i / cols) + 0.5) * (area.h / rows),
    }));
    const [cw, ch] = [area.w / cols, area.h / rows];
    L.slackX = Math.max(0, cw - 12);
    L.slackY = Math.max(0, ch - 12);
    for (const f of flyers) {
      f.w = f.letter ? Math.min(84, cw - 6, ch - 4) : Math.min(230, cw - 14);
      f.h = f.letter ? f.w : Math.min(92, ch - 6);
      const at = L.cells[f.cell];
      f.x = at.x;
      f.y = at.y;
      drawFlyer(f, f.state);
    }
  }

  /** Độ khó 0..1: tăng theo thứ tự màn và theo số câu đã qua. */
  const difficulty = () => Math.min(1, L.level * 0.55 + (L.round / L.order.length) * 0.45);

  function updateFlyers(dt, t) {
    if (!L) return;
    const hard = difficulty();
    if (!calm && L.phase === "ask" && hard > 0.45 && flyers.length > 1) {
      L.swapT = (L.swapT || 0) + dt;
      if (L.swapT > 4.2 - hard * 2) {
        L.swapT = 0;
        const [a, b] = shuffle(flyers);
        [a.cell, b.cell] = [b.cell, a.cell];
      }
    }
    const per = pxToWorld(FLYER_DEPTH);
    for (const f of flyers) {
      const at = L.cells[f.cell];
      f.age += dt;
      const ease = calm ? 1 : Math.min(1, dt * 5);
      f.x += (at.x - f.x) * ease;
      f.y += (at.y - f.y) * ease;
      const move = calm || L.phase !== "ask" ? 0 : 0.15 + hard * 0.85;
      f.move = (f.move || 0) + (move - (f.move || 0)) * Math.min(1, dt * 4);
      const speed = 0.8 + hard * 1.5;
      f.px = f.x + (Math.sin(t * speed + f.phase) * f.move * (L.slackX - f.w)) / 2;
      f.py = f.y + (Math.sin(t * speed * 1.3 + f.phase * 2) * f.move * (L.slackY - f.h)) / 2;
      let size = calm ? 1 : Math.min(1, Math.max(0.01, f.age * 5));
      if (f.state === "right" && !calm) size = 1.12 + Math.sin(t * 8) * 0.04;
      if (f.state === "wrong") f.mesh.material.opacity = 0.75;
      f.mesh.position.copy(fromPx(f.px, f.py, FLYER_DEPTH));
      f.mesh.quaternion.copy(camera.quaternion);
      f.mesh.scale.set(f.w * per * size, f.h * per * size, 1);
    }
  }

  function flyerAt(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const f of flyers) {
      const dx = Math.max(0, Math.abs(x - f.px) - f.w / 2);
      const dy = Math.max(0, Math.abs(y - f.py) - f.h / 2);
      if (Math.hypot(dx, dy) > 14) continue;
      const d = Math.hypot(x - f.px, y - f.py);
      if (d < bestD) { bestD = d; best = f; }
    }
    return best;
  }

  function shuffle(a) {
    const x = [...a];
    for (let i = x.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [x[i], x[j]] = [x[j], x[i]];
    }
    return x;
  }

  // ========== BOSS ==========
  const bossHeight = () => Math.min(210, Math.max(110, innerHeight * 0.2));
  let boss = null;

  function clearBoss() {
    if (boss) drop(boss.g);
    boss = null;
  }

  function eyes(g, x, y, z, size, gap) {
    for (const side of [-1, 1]) {
      mesh(g, new THREE.SphereGeometry(size, 14, 12), lamb(0xffffff), x + side * gap, y, z);
      mesh(g, new THREE.SphereGeometry(size * 0.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0x1f2937 }), x + side * gap * 0.9, y - size * 0.1, z + size * 0.7);
    }
  }

  function spawnBoss(def, index) {
    clearBoss();
    const g = new THREE.Group();
    const parts = [];
    if (index % 3 === 0) {
      // Sâu chữ
      for (let i = 4; i >= 1; i--) parts.push(mesh(g, new THREE.SphereGeometry(0.62 - i * 0.05, 16, 12), lamb(i % 2 ? 0x65a30d : 0x84cc16), -0.35 - i * 0.62, -0.2, 0));
      mesh(g, new THREE.SphereGeometry(0.85, 20, 16), lamb(0x84cc16), 0.45, 0.1, 0.1);
      eyes(g, 0.6, 0.35, 0.8, 0.22, 0.27);
      for (const s of [-1, 1]) {
        mesh(g, new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), lamb(0x3f6212), 0.45 + s * 0.3, 1.05, 0.1).rotation.z = -s * 0.3;
        mesh(g, new THREE.SphereGeometry(0.1, 10, 8), lamb(0xf97316), 0.45 + s * 0.38, 1.3, 0.1);
      }
      mesh(g, new THREE.TorusGeometry(0.22, 0.045, 8, 14, Math.PI), lamb(0x3f6212), 0.6, -0.1, 0.88).rotation.z = Math.PI;
    } else if (index % 3 === 1) {
      // Người đá ngữ pháp
      mesh(g, new THREE.DodecahedronGeometry(0.95), lamb(0x78909c, { flatShading: true }), 0, -0.2, 0);
      mesh(g, new THREE.DodecahedronGeometry(0.55), lamb(0x90a4ae, { flatShading: true }), 0, 0.85, 0.1);
      eyes(g, 0, 0.92, 0.55, 0.13, 0.18);
      for (const s of [-1, 1]) parts.push(mesh(g, new THREE.DodecahedronGeometry(0.42), lamb(0x607d8b, { flatShading: true }), s * 1.3, -0.1, 0.2));
      mesh(g, new THREE.OctahedronGeometry(0.28), lamb(0x22d3ee, { emissive: 0x0891b2 }), 0, -0.05, 0.9);
      mesh(g, new THREE.SphereGeometry(0.32, 10, 8), lamb(0x4d7c0f), -0.4, 0.6, 0.1).scale.y = 0.5;
    } else {
      // Rồng từ vựng
      mesh(g, new THREE.SphereGeometry(0.75, 18, 14), lamb(0x8b5cf6), 0, -0.25, 0).scale.set(1, 1.1, 0.9);
      mesh(g, new THREE.SphereGeometry(0.5, 16, 12), lamb(0xfde68a), 0, -0.3, 0.38).scale.z = 0.7;
      mesh(g, new THREE.SphereGeometry(0.55, 18, 14), lamb(0xa78bfa), 0, 0.75, 0.2);
      mesh(g, new THREE.SphereGeometry(0.28, 14, 10), lamb(0xc4b5fd), 0, 0.58, 0.66);
      eyes(g, 0, 0.95, 0.6, 0.15, 0.22);
      for (const s of [-1, 1]) {
        mesh(g, new THREE.ConeGeometry(0.1, 0.42, 8), lamb(0xfacc15), s * 0.28, 1.35, 0.1).rotation.z = -s * 0.35;
        const wing = new THREE.Group();
        wing.position.set(s * 0.55, 0.15, -0.2);
        const w = mesh(wing, new THREE.ConeGeometry(0.6, 1.4, 3), lamb(0xf472b6, { side: THREE.DoubleSide }), s * 0.75, 0.15, 0);
        w.rotation.z = -s * 1.35;
        w.scale.z = 0.12;
        g.add(wing);
        parts.push(wing);
      }
    }
    const shield = mesh(g, new THREE.SphereGeometry(1.75, 24, 18), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, depthWrite: false }));
    shield.visible = def.mode === "shield_fill";
    bossGroup.add(g);
    boss = { g, parts, shield, kind: index % 3, hit: 0, attack: 0 };
  }

  function updateBoss(dt, t) {
    if (!boss) return;
    const depth = 5; // đứng trước nhà kho và cây
    const h = bossHeight();
    const top = (L?.words ? $("built") : $("question")).getBoundingClientRect().bottom;
    boss.hit = Math.max(0, boss.hit - dt * 2.5);
    boss.attack = Math.max(0, boss.attack - dt * 1.8);
    const move = calm ? 0 : 1;
    const [bx, by, sway] = squat() ? [innerWidth * 0.11, innerHeight - h / 2 - 8, 0.01] : [innerWidth / 2, top + 10 + h / 2, 0.12];
    boss.g.position.copy(fromPx(bx + Math.sin(t * 0.7) * innerWidth * sway * move, by + Math.sin(t * 2) * 5 * move, depth));
    const lunge = Math.sin(boss.attack * Math.PI) * 0.35 * move;
    boss.g.scale.setScalar(((h * pxToWorld(depth)) / 3.1) * (1 + lunge));
    boss.g.rotation.set(-0.05, Math.sin(t * 0.9) * 0.2 * move, Math.sin(boss.hit * 22) * boss.hit * 0.35 * move);
    boss.parts.forEach((p, i) => {
      if (!move) return;
      if (boss.kind === 0) p.position.y = -0.2 + Math.sin(t * 4 + i) * 0.14;
      else if (boss.kind === 1) p.position.y = -0.1 + Math.sin(t * 2.4 + i * 3) * 0.2;
      else p.rotation.z = (i ? 1 : -1) * Math.sin(t * 6) * 0.35;
    });
  }

  // ========== BÀI HỌC ==========
  /** Hẹn giờ chạy theo vòng lặp game nên tự dừng khi tạm dừng hoặc ẩn tab. */
  let timers = [];
  const later = (sec, fn) => timers.push({ sec, fn });

  async function startLesson(kind, id) {
    const index = packs[kind].findIndex((s) => String(s.id) === String(id));
    const stage = packs[kind][index];
    if (!stage || L) return;
    const items = stage.words || stage.questions;
    L = {
      kind, stage, items, index, words: !!stage.words, boss: kind === "boss",
      level: packs[kind].length > 1 ? index / (packs[kind].length - 1) : 0,
      order: shuffle(items.map((_, i) => i)), round: 0, answers: [], misses: [], streak: 0, right: 0,
      phase: "wait", cells: [], hp: stage.hp, lives: stage.playerHp, shield: 0, limit: 14, left: 14,
    };
    if (L.boss) L.level = 0.35 + index * 0.25;
    const mine = L;
    timers = [];
    const res = await send({ type: "start", kind, id });
    if (L !== mine) return;
    if (!res.ok) { L = null; toast(res.message, false); return; }
    L.token = res.token;
    mode = "lesson";
    paused = false;
    document.body.dataset.mode = "lesson";
    document.body.classList.toggle("is-boss", L.boss);
    document.body.classList.toggle("is-words", L.words);
    show(null);
    audio.stopAmbient();
    $("stage-name").textContent = stage.title || stage.name;
    placeCamera(true);
    if (L.boss) spawnBoss(stage, index);
    updateLessonHud();
    ask();
  }

  function updateLessonHud() {
    const done = L.boss ? L.stage.hp - L.hp : L.round;
    const total = L.boss ? L.stage.hp : L.order.length;
    $("lesson-meter").style.width = `${L.boss ? (L.hp / total) * 100 : (done / total) * 100}%`;
    $("lesson-count").textContent = L.boss ? `Máu boss ${L.hp}/${total}` : `Câu ${Math.min(done + 1, total)}/${total}`;
    $("lives").innerHTML = L.boss ? Array.from({ length: L.stage.playerHp }, (_, i) => `<span class="${i < L.lives ? "" : "gone"}">${icon("heart")}</span>`).join("") : "";
    $("lives").setAttribute("aria-label", L.boss ? `Còn ${L.lives} tim` : "");
    $("streak").innerHTML = L.streak >= 2 ? `${icon("fire")}${L.streak}${L.streak >= 3 ? " (+5 xu)" : ""}` : "";
  }

  const current = () => L.items[L.order[L.round % L.order.length]];

  function ask() {
    const item = current();
    L.phase = "ask";
    L.item = item;
    L.built = "";
    L.wrongLetters = 0;
    $("feedback").textContent = "";
    $("feedback").className = "";
    $("question").className = "";
    L.limit = L.left = L.stage.timerMs ? Math.max(5, L.stage.timerMs / 1000) : L.words ? 16 : 14;
    if (L.words) {
      // Từ dài cần thêm thời gian bấm
      if (!L.stage.timerMs) L.limit = L.left = Math.max(16, item.w.length * 2.6);
      $("sentence").textContent = item.vi || "Nghe và ghép từ";
      $("hint").textContent = `${item.ipa || ""} · bắt đầu bằng ${item.w[0]}`;
      showBuilt();
      const spare = [];
      while (spare.length < Math.min(6, 3 + Math.round(difficulty() * 3))) {
        const ch = ALPHABET[Math.floor(Math.random() * 26)];
        if (!item.w.includes(ch) && !spare.includes(ch)) spare.push(ch);
      }
      spawnFlyers(shuffle([...item.w, ...spare]), true);
      say(item.w.toLowerCase());
    } else {
      $("sentence").innerHTML = esc(item.q).replace(/_{2,}/, '<span class="blank">&nbsp;</span>');
      $("hint").textContent = L.stage.mode === "shield_fill"
        ? (L.shield ? "Khiên đã vỡ! Đúng thêm câu nữa để đánh trúng" : "Đúng 1 câu để phá khiên, câu sau mới trúng boss")
        : item.hint || "";
      spawnFlyers(shuffle([item.a, ...item.wrong]), false);
    }
    $("speak").hidden = !L.words;
  }

  function showBuilt() {
    $("built").innerHTML = [...L.item.w].map((ch, i) => `<span class="${L.built[i] ? "on" : ""}">${L.built[i] || (L.phase === "ask" ? "" : ch)}</span>`).join("");
    $("built").setAttribute("aria-label", `Đã ghép: ${L.built || "chưa có chữ nào"}`);
  }

  function shootAt(f, x, y) {
    if (!L || L.phase !== "ask" || paused) return;
    audio.SFX.shoot();
    const target = f ? f.mesh.position.clone() : fromPx(x, y, 14);
    tracer(muzzle(), target, f ? 0xffc23d : 0xffffff);
    if (!f) return;
    if (L.words) hitLetter(f); else answer(f.value === L.item.a, f);
  }

  function hitLetter(f) {
    if (f.value === L.item.w[L.built.length]) {
      L.built += f.value;
      burst(f.mesh.position, f.color, 8);
      drop(f.mesh);
      flyers = flyers.filter((x) => x !== f);
      showBuilt();
      if (L.built === L.item.w) answer(true, null);
      else audio.SFX.letter(L.built.length);
      return;
    }
    L.wrongLetters++;
    audio.SFX.wrong();
    f.state = "wrong";
    drawFlyer(f, "wrong");
    const max = L.boss ? 2 : 3;
    if (L.wrongLetters >= max) { answer(false, null); return; }
    $("feedback").textContent = `Chưa đúng, còn ${max - L.wrongLetters} lần thử`;
    $("feedback").className = "bad";
    nudge($("built"));
    const mine = L.round;
    later(0.6, () => { if (L?.round === mine && L.phase === "ask") { f.state = ""; drawFlyer(f); f.mesh.material.opacity = 1; } });
  }

  function answer(ok, f) {
    const { item } = L;
    L.phase = "show";
    L.answers.push({ i: L.order[L.round % L.order.length], a: ok ? (L.words ? item.w : item.a) : (f?.value || "") });
    L.round++;
    const word = L.words ? item.w : item.a;
    if (ok) {
      L.right++;
      L.streak++;
      $("question").className = "right";
      $("feedback").textContent = ["Chính xác!", "Giỏi lắm!", "Tuyệt vời!", "Đúng rồi!"][L.round % 4];
      $("feedback").className = "good";
      if (L.streak >= 3) {
        audio.SFX.streak();
        popText(innerWidth / 2, innerHeight * 0.55, `Chuỗi ${L.streak}! +5 xu`);
      } else audio.SFX.correct();
      if (f) burst(f.mesh.position, 0xfde047, 20);
    } else {
      L.misses.push(item);
      L.streak = 0;
      audio.SFX.wrong();
      $("question").className = "wrong";
      $("feedback").textContent = `Đáp án: ${word}`;
      $("feedback").className = "bad";
      nudge($("question"));
    }
    if (L.words) showBuilt();
    else {
      $("sentence").innerHTML = esc(item.q).replace(/_{2,}/, `<span class="blank on">${esc(item.a)}</span>`);
      $("hint").textContent = String(item.vi || "").replace(/_{2,}/, item.a);
      flyers.forEach((x) => {
        x.state = x.value === item.a ? "right" : x === f ? "wrong" : "";
        drawFlyer(x, x.state);
        if (!x.state) x.mesh.material.opacity = 0.35;
      });
    }
    say(L.words ? item.w.toLowerCase() : item.q.replace(/_{2,}/, item.a).replace(/\(.*?\)/g, ""));
    let over = !L.boss && L.round >= L.order.length;
    if (L.boss) over = bossTurn(ok);
    updateLessonHud();
    L.skipAfter = 0.5;
    later(ok ? 1.3 : 2.8, over ? finish : ask);
  }

  /** Trả về true khi trận đấu kết thúc. Luật này máy chủ chấm lại trong harvestRules.js. */
  function bossTurn(ok) {
    if (!ok) {
      L.shield = 0;
      boss.shield.visible = L.stage.mode === "shield_fill";
      L.lives--;
      boss.attack = 1;
      shake = 1;
      audio.SFX.hurt();
      $("hurt").classList.remove("on");
      void $("hurt").offsetWidth;
      $("hurt").classList.add("on");
      return L.lives <= 0;
    }
    if (L.stage.mode === "shield_fill" && ++L.shield < 2) {
      boss.shield.visible = false;
      burst(boss.g.position, 0x38bdf8, 20);
      return false;
    }
    L.shield = 0;
    boss.shield.visible = L.stage.mode === "shield_fill";
    L.hp--;
    boss.hit = 1;
    audio.SFX.hit();
    tracer(muzzle(), boss.g.position.clone(), 0xfde047);
    burst(boss.g.position, 0xf97316, 24);
    return L.hp <= 0;
  }

  function nudge(el) {
    if (calm) return;
    el.animate([{ translate: "0" }, { translate: "-7px" }, { translate: "7px" }, { translate: "-4px" }, { translate: "0" }], { duration: 260 });
  }

  function setPaused(on) {
    if (mode !== "lesson" || !L || L.done) return;
    paused = on;
    show(on ? "pause" : null);
  }

  async function finish() {
    const run = L;
    if (!run || run.done) return;
    run.done = true;
    run.phase = "over";
    paused = false;
    timers = [];
    clearFlyers();
    window.speechSynthesis?.cancel();
    $("result-title").textContent = "Đang chấm bài…";
    $("result-stars").textContent = "";
    $("result-body").textContent = "";
    $("result-seeds").innerHTML = "";
    $("result-review").innerHTML = "";
    $("result-actions").hidden = true;
    $("result-retry").hidden = true;
    $("result-again").onclick = () => { L = null; startLesson(run.kind, run.stage.id); };
    show("result");
    const res = await send({ type: "finish", token: run.token, answers: run.answers });
    if (!res.ok) {
      $("result-title").textContent = res.offline ? "Chưa gửi được kết quả" : "Không chấm được bài";
      $("result-body").textContent = res.offline ? "Kết nối bị gián đoạn. Bài làm vẫn còn ở đây, hãy thử gửi lại." : res.message;
      $("result-retry").hidden = !res.offline;
      $("result-actions").hidden = !!res.offline;
      $("result-next").hidden = true;
      run.done = false;
      return;
    }
    showResult(run, res);
  }

  function showResult(run, res) {
    const { stage } = run;
    if (res.pass) audio.SFX.win(); else audio.SFX.lose();
    $("result-title").textContent = run.boss ? (res.pass ? `Bạn đã hạ ${stage.name}!` : `${stage.name} vẫn còn đứng vững`)
      : res.pass ? "Đạt màn này!" : "Sắp được rồi!";
    $("result-stars").innerHTML = [1, 2, 3].map((n) => `<span class="${n <= res.stars ? "on" : ""}" style="animation-delay:${n * 0.18}s">★</span>`).join("");
    $("result-stars").setAttribute("aria-label", `${res.stars} trên 3 sao`);
    $("result-seeds").innerHTML = Object.entries(res.seeds).map(([k, n]) => `<div class="packet">${packetArt(k)}<b>${esc(cropName(k))}</b><small>+${n} hạt</small></div>`).join("");
    const need = Math.ceil(run.order.length * PASS_RATIO);
    $("result-body").textContent = [
      run.boss ? "" : `Đúng ${res.right}/${res.total}`,
      `+${res.coins} xu`,
      res.bestStreak >= 3 ? `Chuỗi dài nhất ${res.bestStreak}` : "",
      !run.boss && !res.pass ? `Cần đúng ${need} để đạt` : "",
      run.boss && !res.pass ? "Ôn lại các câu bên dưới rồi thử lần nữa nhé" : "",
    ].filter(Boolean).join(", ");
    const review = [...new Set(run.misses)];
    $("result-review").innerHTML = review.length
      ? `<h3>Ôn lại câu sai</h3>${review.map((x) => {
        const en = x.w ? x.w.toLowerCase() : x.q.replace(/_{2,}/, x.a);
        return `<div class="row"><button type="button" class="say" data-say="${esc(en)}" aria-label="Nghe: ${esc(en)}">${icon("sound")}</button>
          <div class="info"><b>${esc(en)}</b><small>${esc(String(x.vi || "").replace(/_{2,}/, x.a || ""))}</small></div></div>`;
      }).join("")}` : (res.pass ? '<p class="perfect">Không sai câu nào. Quá đỉnh!</p>' : "");
    const goal = res.pass ? nextGoal() : null;
    $("result-next").hidden = !goal;
    if (goal) {
      $("result-next").textContent = `Tiếp: ${goal.title}`;
      $("result-next").onclick = () => { L = null; startLesson(goal.kind, goal.id); };
    }
    $("result-actions").hidden = false;
    $(goal ? "result-next" : "result-again").focus({ preventScroll: true });
    if (res.pass && !calm) confetti();
  }

  function confetti() {
    for (let i = 0; i < 40; i++) {
      const el = document.createElement("i");
      el.className = "confetti";
      el.style.cssText = `left:${Math.random() * 100}%;background:${PETALS[i % PETALS.length]};animation-delay:${Math.random() * 0.6}s;animation-duration:${1.8 + Math.random()}s`;
      $("result").prepend(el);
      setTimeout(() => el.remove(), 3600);
    }
  }

  // ========== ĐIỀU KHIỂN ==========
  function wire() {
    let dragging = false;
    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      audio.ensure();
      document.activeElement?.blur?.();
      if (mode === "farm") { dragging = true; act(slotAt(e.clientX, e.clientY)); return; }
      if (mode !== "lesson" || !L) return;
      if (L.phase === "show" && L.skipAfter <= 0 && timers.length) { timers[0].sec = 0; return; }
      shootAt(flyerAt(e.clientX, e.clientY), e.clientX, e.clientY);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (mode !== "farm") return;
      const s = slotAt(e.clientX, e.clientY);
      // Giữ và rê để trồng, tưới, thu cả luống
      if (dragging && s && s !== picked) act(s);
      if (e.pointerType === "mouse" || dragging) picked = s;
      canvas.style.cursor = s ? "pointer" : "";
    });
    addEventListener("pointerup", () => { dragging = false; });
    addEventListener("pointercancel", () => { dragging = false; });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    $("btn-start").onclick = () => { audio.ensure(); audio.SFX.click(); enterFarm(); if (save.seenTutorial) daily(); };
    $("tut-ok").onclick = () => { audio.SFX.click(); show(null); save.seenTutorial = true; send({ type: "prefs", seenTutorial: true }); daily(); };
    document.querySelectorAll("[data-close]").forEach((b) => { b.onclick = () => { audio.SFX.click(); show(null); }; });
    $("ui-lessons").onclick = () => openMenu("lessons", buildLessons);
    $("ui-shop").onclick = () => openMenu("shop", buildShop);
    $("ui-progress").onclick = () => openMenu("progress", buildProgress);
    $("season").onclick = () => { audio.SFX.click(); nextSeason(true); };
    $("view-toggle").onclick = () => { audio.SFX.click(); setView(view === "vip" ? "main" : "vip"); };
    $("btn-pause").onclick = () => setPaused(true);
    $("btn-resume").onclick = () => setPaused(false);
    $("btn-quit").onclick = finish;
    $("result-home").onclick = enterFarm;
    $("result-retry").onclick = finish;
    $("speak").onclick = () => { if (L?.words) say(L.item.w.toLowerCase()); };

    $("lessons").addEventListener("click", (e) => {
      const b = e.target.closest("[data-kind]");
      if (b) { audio.SFX.click(); startLesson(b.dataset.kind, b.dataset.id); }
    });
    $("shop").addEventListener("click", (e) => {
      const b = e.target.closest("[data-buy]");
      if (b) buy(b.dataset.buy);
    });
    $("result").addEventListener("click", (e) => {
      const b = e.target.closest("[data-say]");
      if (b) say(b.dataset.say);
    });
    $("seed-bar").addEventListener("click", (e) => {
      const b = e.target.closest("[data-crop]");
      if (!b) return;
      if (!b.dataset.crop) openMenu("shop", buildShop);
      else { audio.SFX.click(); selectCrop(b.dataset.crop); }
    });
    const setSound = (prefs) => { Object.assign(save, prefs); updateHud(); };
    $("mute").onclick = () => { setSound({ muted: !save.muted }); send({ type: "prefs", muted: save.muted }); };
    $("volume").oninput = () => setSound({ volume: Number($("volume").value) });
    $("volume").onchange = () => send({ type: "prefs", volume: save.volume });

    addEventListener("keydown", onKey);
    addEventListener("resize", () => {
      renderer.setSize(innerWidth, innerHeight);
      placeCamera(true);
      layoutFlyers();
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) setPaused(true); });
  }

  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const screen = openScreen();
    if (e.code === "Escape") {
      if (screen?.id === "pause") setPaused(false);
      else if (mode === "lesson") setPaused(true);
      else if (["lessons", "shop", "progress"].includes(screen?.id)) show(null);
      return;
    }
    // Nút đang được chọn bằng phím Tab thì để trình duyệt tự bấm
    if (screen || document.activeElement?.matches("input")) return;
    if (document.activeElement?.matches("button") && ["Enter", "Space"].includes(e.code)) return;
    if (mode === "lesson" && L) {
      if (L.phase === "show") {
        if (["Enter", "Space"].includes(e.code) && L.skipAfter <= 0 && timers.length) { e.preventDefault(); timers[0].sec = 0; }
        return;
      }
      const key = e.key.toUpperCase();
      const f = L.words
        ? flyers.find((x) => x.value === key && x.state !== "wrong")
        : flyers.find((x) => x.hotkey === key);
      if (f) shootAt(f);
      return;
    }
    if (mode !== "farm") return;
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code];
    if (step) { e.preventDefault(); movePick(...step); return; }
    if (["Enter", "Space", "KeyE", "KeyF"].includes(e.code)) { e.preventDefault(); act(picked || slots.find((s) => !s.vip)); return; }
    if (e.code === "KeyL") openMenu("lessons", buildLessons);
    if (e.code === "KeyB") openMenu("shop", buildShop);
    if (e.code === "KeyP") openMenu("progress", buildProgress);
    if (e.code === "KeyM") nextSeason(true);
    const seed = [...$("seed-bar").querySelectorAll("[data-crop]")][Number(e.key) - 1]?.dataset.crop;
    if (seed) selectCrop(seed);
  }

  /** Mũi tên: sang ô gần nhất theo hướng đó, đi được cả từ vườn chính sang vườn ★. */
  function movePick(dx, dz) {
    if (!picked) { picked = slots.find((s) => !s.vip); return; }
    let best = null;
    let bestD = Infinity;
    for (const s of slots) {
      const [x, z] = [s.pos.x - picked.pos.x, s.pos.z - picked.pos.z];
      const ahead = x * dx + z * dz;
      const aside = Math.abs(x * dz) + Math.abs(z * dx);
      if (ahead < 0.5 || aside > ahead * 1.5) continue;
      if (ahead + aside * 2 < bestD) { bestD = ahead + aside * 2; best = s; }
    }
    if (!best) return;
    picked = best;
    if (portrait() && view !== (best.vip ? "vip" : "main")) setView(best.vip ? "vip" : "main");
  }

  async function daily() {
    const res = await send({ type: "daily" });
    if (res.ok && res.seeds) toast(`Quà hôm nay: +${res.seeds} hạt ${cropName("fast")}`);
  }

  // ========== VÒNG LẶP ==========
  const clock = new THREE.Clock();
  function tick() {
    requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = performance.now() * 0.001;
    audio.tick(dt);
    if (save && !paused) {
      if (mode === "farm" && (seasonAutoT += dt) >= SEASON_AUTO_SEC) nextSeason(false);
      if (mode === "lesson" && L && !L.done) {
        L.skipAfter -= dt;
        if (L.phase === "ask") {
          const before = Math.ceil(L.left);
          L.left -= dt;
          if (L.left <= 3 && Math.ceil(L.left) !== before) audio.SFX.tick();
          $("timer").style.width = `${Math.max(0, L.left / L.limit) * 100}%`;
          $("timer").classList.toggle("low", L.left <= 4);
          if (L.left <= 0) { audio.SFX.timeup(); answer(false, null); }
        }
        const due = timers.filter((x) => (x.sec -= dt) <= 0);
        timers = timers.filter((x) => x.sec > 0);
        due.forEach((x) => x.fn());
      }
      updatePlants(t);
    }
    if (!calm) world.updateParticles(dt, SEASONS[save?.seasonIndex || 0], t);
    camNow.pos.lerp(cam.pos, Math.min(1, dt * 4));
    camNow.look.lerp(cam.look, Math.min(1, dt * 4));
    applyCamera();
    updateFlyers(paused ? 0 : dt, t);
    updateBoss(dt, t);
    if (shake > 0 && !calm) {
      shake = Math.max(0, shake - dt * 2.5);
      camera.position.x += (Math.random() - 0.5) * shake * 0.25;
      camera.position.y += (Math.random() - 0.5) * shake * 0.25;
    }
    for (let i = fx.length - 1; i >= 0; i--) {
      if (!fx[i].step(dt)) { drop(fx[i].obj); fx.splice(i, 1); }
    }
    if (toastTimer > 0 && (toastTimer -= dt) <= 0) $("toast").className = "";
    renderer.render(scene, camera);
  }

  function onHostMessage(ev) {
    if (ev.origin !== location.origin || ev.source !== window.parent || ev.data?.source !== "qlhs-shop") return;
    const d = ev.data;
    if (d.type === "actions-result") {
      const done = waiting.get(d.id);
      waiting.delete(d.id);
      done?.(d);
    }
    if (d.type === "init" && !save) {
      playerName = d.playerName || "";
      packs = { fill: d.content.fillStages, vocab: d.content.vocabStages, boss: d.content.bossDefs };
      applySave(d);
      applySeason(true); // chưa có thao tác nào thì trình duyệt chưa cho phát tiếng
      placeCamera(true);
      $("welcome").textContent = playerName ? `Chào ${playerName}!` : "Chào bạn!";
      $("btn-start").disabled = false;
      $("btn-start").textContent = "Vào nông trại";
      $("btn-start").focus({ preventScroll: true });
    }
  }

  wire();
  placeCamera(true);
  HS_MODELS.enhance(THREE, scene, world);
  tick();
  if (embedded) {
    addEventListener("message", onHostMessage);
    host({ type: "ready" });
  } else {
    $("btn-start").hidden = true;
    $("welcome").textContent = "Game lưu theo tài khoản học sinh nên cần mở từ Cửa hàng game.";
    $("open-shop").hidden = false;
  }
})();
