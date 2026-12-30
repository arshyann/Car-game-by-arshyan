          this.assets.applyCustomization(this.showcaseCar, this.custom, this.getSpec(this.selectedCarId));
        };
        el.appendChild(b);
      });
    };

    addSwatches('paint-swatches', PAINT_SWATCHES, 'paint');
    addSwatches('rim-swatches', RIM_SWATCHES, 'rim');
    addSwatches('interior-swatches', INTERIOR_SWATCHES, 'interior');

    const addSegmented = (containerId, options, key) => {
      const el = $(containerId);
      el.innerHTML = '';
      options.forEach((opt) => {
        const b = document.createElement('button');
        b.className = 'seg-btn' + (this.custom[key] === opt ? ' active' : '');
        b.textContent = opt;
        b.onclick = () => {
          this.custom[key] = opt;
          el.querySelectorAll('.seg-btn').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
          this.assets.applyCustomization(this.showcaseCar, this.custom, this.getSpec(this.selectedCarId));
        };
        el.appendChild(b);
      });
    };

    addSegmented('wheel-styles', WHEEL_STYLES, 'wheelStyle');
    addSegmented('headlight-styles', HEADLIGHT_STYLES, 'headlight');
    this.updateShowroomStats(VEHICLE_CATALOG[0]);
  }

  getSpec(id) {
    return VEHICLE_CATALOG.find((c) => c.id === id) || VEHICLE_CATALOG[0];
  }

  async selectShowroomCar(carId) {
    this.audio.playUiTick();
    this.selectedCarId = carId;
    const spec = this.getSpec(carId);
    this.custom.paint = spec.defaultPaint;

    document.querySelectorAll('.car-item').forEach((b) => b.classList.toggle('active', b.dataset.carId === carId));
    $('showroom-car-name').textContent = spec.name.toUpperCase();
    $('showroom-car-category').textContent = spec.category;
    this.updateShowroomStats(spec);

    const pos = this.showcaseCar ? this.showcaseCar.position.clone() : this.track.curve.getPointAt(0);
    if (this.showcaseCar) this.scene.remove(this.showcaseCar);
    this.showcaseCar = await this.assets.loadVehicle(spec, this.custom);
    this.showcaseCar.position.copy(pos);
    this.scene.add(this.showcaseCar);
  }

  updateShowroomStats(spec) {
    const s = spec.stats;
    const set = (barId, valId, v) => {
      $(barId).style.width = `${v}%`;
      $(valId).textContent = v;
    };
    set('stat-speed', 'stat-speed-val', s.topSpeed);
    set('stat-accel', 'stat-accel-val', s.acceleration);
    set('stat-handling', 'stat-handling-val', s.handling);
    set('stat-braking', 'stat-braking-val', s.braking);
    set('stat-drift', 'stat-drift-val', s.drift);
  }

  openShowroom() {
    this.showScreen('showroom');
    this.state = 'showroom';
    $('showroom-room-code').textContent = this.mp.roomCode || '------';
    const p0 = this.track.curve.getPointAt(0);
    if (this.showcaseCar) {
      this.showcaseCar.visible = true;
      this.showcaseCar.position.copy(p0);
      this.showcaseCar.rotation.set(0, 0.35, 0);
    }
    this.orbit.target.set(p0.x, p0.y + 0.85, p0.z);
    this.camera.position.set(p0.x + 5.2, p0.y + 2.1, p0.z + 5.4);
    this.orbit.enabled = true;
    this.orbit.update();
  }

  renderLobby(players = []) {
    $('lobby-room-code').textContent = this.mp.roomCode || '000000';
    const container = $('lobby-players');
    container.innerHTML = '';
    for (let i = 0; i < APP_CONFIG.maxPlayers; i++) {
      const p = players[i];
      const div = document.createElement('div');
      div.className = 'lobby-slot' + (p ? '' : ' empty');
      if (p) {
        const spec = this.getSpec(p.carId);
        const badgeClass = p.isHost ? 'host' : p.ready ? 'ready' : '';
        const badgeText = p.isHost ? 'HOST' : p.ready ? 'READY' : 'SELECTING';
        div.innerHTML = `<div class="slot-info"><strong>${p.name}</strong><span>${spec.name}</span></div><span class="slot-badge ${badgeClass}">${badgeText}</span>`;
      } else {
        div.innerHTML = `<div class="slot-info"><strong>Player ${i + 1}</strong><span>Empty slot</span></div><span class="slot-badge">WAIT</span>`;
      }
      container.appendChild(div);
    }

    const startBtn = $('btn-start-race');
    const enough = players.length >= APP_CONFIG.minPlayersToStart;
    startBtn.classList.toggle('hidden', !this.mp.isHost);
    startBtn.disabled = !enough;
    $('lobby-status').textContent = enough
      ? (this.mp.isHost ? 'Ready to start race!' : 'Waiting for host to start the race...')
      : `Waiting for at least ${APP_CONFIG.minPlayersToStart} players (${players.length}/${APP_CONFIG.maxPlayers})...`;
  }

  copyRoomCode() {
    if (!this.mp.roomCode) return;
    navigator.clipboard?.writeText(this.mp.roomCode).then(
      () => showToast(`Copied room code ${this.mp.roomCode}`, 'ok'),
      () => showToast(`Code: ${this.mp.roomCode}`)
    );
  }

  showMpError(msg) {
    const el = $('mp-error');
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  clearMpError() {
    $('mp-error').classList.add('hidden');
  }

  hostTriggerStartRace() {
    if (!this.mp.isHost) return;
    if (this.mp.players.length < APP_CONFIG.minPlayersToStart) {
      showToast('Need at least 2 players to start.', 'error');
      return;
    }
    this.mp.players.forEach((p, idx) => {
      p.slot = idx;
      p.finished = false;
      p.finishTimeMs = null;
    });
    const payload = {
      type: 'start_race',
      startAt: Date.now() + 4200,
      players: this.mp.players,
    };
    this.mp.raceStarted = true;
    this.mp.registry.updateRoom(this.mp.roomCode, { status: 'racing' });
    this.mp.broadcast(payload);
    this.enterRace(payload);
  }

  async enterRace(msg) {
    this.orbit.enabled = false;
    if (this.showcaseCar) this.showcaseCar.visible = false;
    this.clearRaceCars();
    this.raceStartTimestamp = msg.startAt;
    this.raceFinishedAt = null;
    this.lastCountdownDigit = null;
    this.winnerId = null;
    this.paused = false;

    const list = msg.players || this.mp.players;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const spec = this.getSpec(p.carId);
      const spawn = this.track.getGridTransform(p.slot ?? i);
      const mesh = await this.assets.loadVehicle(spec, p.custom);
      mesh.position.copy(spawn.position);
      mesh.rotation.y = spawn.yaw;
      this.scene.add(mesh);
      const state = VehiclePhysicsEngine.createState(spec, spawn);
      this.raceCars.set(p.id, {
        id: p.id,
        name: p.name,
        mesh,
        state,
        remoteTarget: { pos: spawn.position.clone(), yaw: spawn.yaw, vel: new THREE.Vector3(), steer: 0, braking: false },
      });
    }

    $('hud-total').textContent = String(list.length);
    $('countdown-overlay').classList.remove('hidden');
    $('race-banner').classList.add('hidden');
    $('wrongway-warning').classList.add('hidden');
    this.showScreen('hud');
    $('screen-hud').classList.toggle('hud-hidden', !this.settings.data.hudVisible);
    this.audio.setMusicMode('race');
    this.state = 'countdown';
  }

  clearRaceCars() {
    this.raceCars.forEach((rc) => this.scene.remove(rc.mesh));
    this.raceCars.clear();
  }

  resetMyCarToTrack() {
    const me = this.raceCars.get(this.mp.myPeerId);
    if (!me) return;
    const road = this.track.sampleTrackAt(me.state.pos.x, me.state.pos.z);
    me.state.pos.set(road.point.x, road.groundY, road.point.z);
    me.state.vel.set(0, 0, 0);
    me.state.yaw = Math.atan2(road.tangent.x, road.tangent.z);
    me.state.yawRate = 0;
  }

  togglePause(force) {
    this.paused = typeof force === 'boolean' ? force : !this.paused;
    $('screen-pause').classList.toggle('hidden', !this.paused);
  }

  returnToLobbyView() {
    this.clearRaceCars();
    this.audio.setMusicMode('menu');
    this.myReady = false;
    $('btn-toggle-ready').textContent = 'READY UP';
    this.showScreen('lobby');
    this.state = 'lobby';
    this.renderLobby(this.mp.players);
  }

  leaveToMenu() {
    this.mp.destroy();
    this.clearRaceCars();
    this.orbit.enabled = false;
    this.paused = false;
    if (this.showcaseCar) this.showcaseCar.visible = true;
    this.audio.setMusicMode('menu');
    this.showScreen('menu');
    this.state = 'menu';
  }

  showBanner(text) {
    const el = $('race-banner');
    el.textContent = text;
    el.classList.remove('hidden');
    setTimeout(() => el.classList.add('hidden'), 4000);
  }

  onHostRemoteState(peerId, s) {
    const rc = this.raceCars.get(peerId);
    if (!rc || !s) return;
    rc.remoteTarget.pos.set(s.x, s.y, s.z);
    rc.remoteTarget.yaw = s.yaw;
    rc.remoteTarget.vel.set(s.vx, 0, s.vz);
    rc.remoteTarget.steer = s.steer;
    rc.remoteTarget.braking = s.braking;
    rc.state.nextCheckpoint = s.cp;
    rc.state.totalProgress = s.prog;
  }

  applyWorldSnapshot(states) {
    Object.entries(states).forEach(([id, s]) => {
      if (id === this.mp.myPeerId) return;
      const rc = this.raceCars.get(id);
      if (!rc) return;
      rc.remoteTarget.pos.set(s.x, s.y, s.z);
      rc.remoteTarget.yaw = s.yaw;
      rc.remoteTarget.vel.set(s.vx, 0, s.vz);
      rc.remoteTarget.steer = s.steer;
      rc.remoteTarget.braking = s.braking;
      rc.state.nextCheckpoint = s.cp;
      rc.state.totalProgress = s.prog;
    });
  }

  validateHostFinish(peerId, claim) {
    if (!this.mp.isHost) return;
    const p = this.mp.players.find((x) => x.id === peerId);
    const rc = this.raceCars.get(peerId);
    if (!p || !rc || p.finished) return;
    if (claim.cp <= APP_CONFIG.checkpointCount) return; // Reject shortcut finish claims

    const elapsed = Math.max(0, Date.now() - this.raceStartTimestamp);
    p.finished = true;
    p.finishTimeMs = elapsed;
    rc.state.finished = true;
    rc.state.finishTimeMs = elapsed;

    if (!this.winnerId) {
      this.winnerId = peerId;
      const msg = `${p.name.toUpperCase()} FINISHED FIRST!`;
      this.showBanner(msg);
      this.mp.broadcast({ type: 'race_banner', text: msg });
    }

    if (this.mp.players.every((x) => x.finished)) {
      const sorted = [...this.mp.players].sort((a, b) => (a.finishTimeMs ?? 1e12) - (b.finishTimeMs ?? 1e12));
      const payload = { type: 'race_results', results: sorted, durationMs: elapsed };
      this.mp.broadcast(payload);
      this.showResults(payload);
    }
  }

  showResults(payload) {
    this.state = 'finished';
    this.audio.setMusicMode('victory');
    this.audio.playVictoryFanfare();
    const results = payload.results || [];
    const winner = results[0];
    $('results-winner-name').textContent = winner ? `${winner.name.toUpperCase()} WINS` : 'RACE COMPLETE';
    $('results-winner-car').textContent = winner ? this.getSpec(winner.carId).name : '';
    $('results-duration').textContent = `Race Duration: ${formatTime(payload.durationMs || 0)}`;

    const table = $('results-table');
    table.innerHTML = '';
    results.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'result-row' + (idx === 0 ? ' first' : '');
      row.innerHTML = `<strong class="mono">#${idx + 1}</strong><span>${p.name}</span><span>${this.getSpec(p.carId).name}</span><span class="mono">${p.finishTimeMs != null ? formatTime(p.finishTimeMs) : 'DNF'}</span>`;
      table.appendChild(row);
    });
    this.showScreen('results');
  }

  bindSettingsUI() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.onclick = () => {
        const t = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === t));
      };
    });
    $('btn-settings-close').onclick = () => $('screen-settings').classList.add('hidden');

    document.querySelectorAll('.preset-card').forEach((btn) => {
      btn.onclick = () => {
        this.settings.data.preset = btn.dataset.preset;
        this.settings.save();
        this.applyGraphicsPreset(true);
        this.syncSettingsUI();
      };
    });

    const bindSlider = (id, key, fmt, onChange) => {
      $(id).oninput = (e) => {
        this.settings.data[key] = parseFloat(e.target.value);
        this.settings.save();
        $(id.replace('set-', 'val-')).textContent = fmt(this.settings.data[key]);
        onChange?.();
      };
    };

    bindSlider('set-vol-master', 'volMaster', (v) => `${Math.round(v * 100)}%`, () => this.audio.applyVolumes());
    bindSlider('set-vol-music', 'volMusic', (v) => `${Math.round(v * 100)}%`, () => this.audio.applyVolumes());
    bindSlider('set-vol-engine', 'volEngine', (v) => `${Math.round(v * 100)}%`, () => this.audio.applyVolumes());
    bindSlider('set-vol-env', 'volEnv', (v) => `${Math.round(v * 100)}%`, () => this.audio.applyVolumes());
    bindSlider('set-vol-sfx', 'volSfx', (v) => `${Math.round(v * 100)}%`, () => this.audio.applyVolumes());
    bindSlider('set-steer-sens', 'steerSens', (v) => v.toFixed(2));
    bindSlider('set-steer-assist', 'steerAssist', (v) => v.toFixed(2));
    bindSlider('set-touch-size', 'touchSize', (v) => v.toFixed(2), () => this.updateTouchVisibility());
    bindSlider('set-res-scale', 'resScale', (v) => `${Math.round(v * 100)}%`, () => this.applyGraphicsPreset(false));

    $('set-mute-music').onchange = (e) => { this.settings.data.muteMusic = e.target.checked; this.settings.save(); this.audio.applyVolumes(); };
    $('set-force-touch').onchange = (e) => { this.settings.data.forceTouch = e.target.checked; this.settings.save(); this.updateTouchVisibility(); };
    $('set-vibration').onchange = (e) => { this.settings.data.vibration = e.target.checked; this.settings.save(); };
    $('set-fps').onchange = (e) => { this.settings.data.showFps = e.target.checked; this.settings.save(); $('fps-counter').classList.toggle('hidden', !e.target.checked); };
    $('set-hud-visible').onchange = (e) => { this.settings.data.hudVisible = e.target.checked; this.settings.save(); $('screen-hud').classList.toggle('hud-hidden', !e.target.checked); };
    $('set-default-cam').onchange = (e) => { this.settings.data.defaultCam = Number(e.target.value); this.camSystem.mode = this.settings.data.defaultCam; this.settings.save(); };
    $('btn-fullscreen').onclick = () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    };
  }

  syncSettingsUI() {
    const d = this.settings.data;
    document.querySelectorAll('.preset-card').forEach((b) => b.classList.toggle('active', b.dataset.preset === d.preset));
    $('gpu-renderer').textContent = this.settings.gpuRenderer;
    $('gpu-recommended').textContent = this.settings.recommendedPreset;
    $('gpu-webgpu').textContent = this.settings.webGpuSupported ? 'WebGPU detected (WebGL2 PBR active)' : 'Not supported — WebGL2 PBR fallback';

    const setS = (id, v, txt) => { $(id).value = v; $(id.replace('set-', 'val-')).textContent = txt; };
    setS('set-vol-master', d.volMaster, `${Math.round(d.volMaster * 100)}%`);
    setS('set-vol-music', d.volMusic, `${Math.round(d.volMusic * 100)}%`);
    setS('set-vol-engine', d.volEngine, `${Math.round(d.volEngine * 100)}%`);
    setS('set-vol-env', d.volEnv, `${Math.round(d.volEnv * 100)}%`);
    setS('set-vol-sfx', d.volSfx, `${Math.round(d.volSfx * 100)}%`);
    setS('set-steer-sens', d.steerSens, d.steerSens.toFixed(2));
    setS('set-steer-assist', d.steerAssist, d.steerAssist.toFixed(2));
    setS('set-touch-size', d.touchSize, d.touchSize.toFixed(2));
    setS('set-res-scale', d.resScale, `${Math.round(d.resScale * 100)}%`);

    $('set-mute-music').checked = d.muteMusic;
    $('set-force-touch').checked = d.forceTouch;
    $('set-vibration').checked = d.vibration;
    $('set-fps').checked = d.showFps;
    $('set-hud-visible').checked = d.hudVisible;
    $('set-default-cam').value = String(d.defaultCam);
    $('fps-counter').classList.toggle('hidden', !d.showFps);
  }

  updateTouchVisibility() {
    document.body.classList.toggle('touch-enabled', isMobileDevice() || this.settings.data.forceTouch);
    document.documentElement.style.setProperty('--touch-scale', String(this.settings.data.touchSize));
  }

  syncCarMesh(rc, dt) {
    const { mesh, state } = rc;
    mesh.position.copy(state.pos);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(state.pitch, state.yaw, state.roll);
    const ud = mesh.userData;
    if (ud) {
      ud.frontPivots?.forEach((p) => { p.rotation.y = state.steerAngle; });
      ud.wheels?.forEach((w) => { w.rotation.x = state.wheelSpin; });
      ud.brakeMats?.forEach((m) => { m.emissiveIntensity = state.braking || state.handbrake ? 2.8 : 0.55; });
    }
    if (rc.id !== this.mp.myPeerId && rc.remoteTarget) {
      state.pos.lerp(rc.remoteTarget.pos, 1 - Math.exp(-12 * dt));
      let dYaw = rc.remoteTarget.yaw - state.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      state.yaw += dYaw * (1 - Math.exp(-12 * dt));
      state.vel.lerp(rc.remoteTarget.vel, 1 - Math.exp(-10 * dt));
      state.steerAngle = damp(state.steerAngle, rc.remoteTarget.steer, 10, dt);
      state.braking = rc.remoteTarget.braking;
    }
  }

  updateHudAndMinimap(me) {
    const kmh = Math.round(me.state.speed * 3.6);
    $('hud-speed').textContent = String(kmh);
    $('hud-gear').textContent = me.state.gear < 0 ? 'R' : String(me.state.gear);
    $('hud-rpm').textContent = String(Math.round(me.state.rpm));
    const rpmFrac = clamp(me.state.rpm / me.state.spec.physics.redline, 0, 1);
    $('hud-rpm-arc').style.strokeDashoffset = String(290 - rpmFrac * 290);
    $('hud-rpm-arc').style.stroke = rpmFrac > 0.88 ? '#ef4444' : '#ff6b1a';

    $('ind-drift').classList.toggle('on', me.state.drifting);
    $('ind-handbrake').classList.toggle('on', me.state.handbrake);
    $('ind-redline').classList.toggle('on', rpmFrac > 0.9);
    $('ind-abs').classList.toggle('on', me.state.braking && kmh > 30);

    $('hud-checkpoint').textContent = `${Math.min(me.state.nextCheckpoint - 1, APP_CONFIG.checkpointCount)} / ${APP_CONFIG.checkpointCount}`;
    $('hud-progress').textContent = `${Math.round(me.state.totalProgress * 100)}%`;
    $('hud-timer').textContent = formatTime(Date.now() - this.raceStartTimestamp);

    // Live position rank
    const sorted = [...this.raceCars.values()].sort((a, b) => b.state.totalProgress - a.state.totalProgress);
    const rank = sorted.findIndex((r) => r.id === this.mp.myPeerId) + 1;
    $('hud-position').textContent = String(Math.max(1, rank));

    // Mini-map
    const cvs = $('minimap-canvas');
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, cvs.width, cvs.height);
    const scale = 0.18;
    const cx = cvs.width / 2;
    const cy = cvs.height / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    this.track.samples.forEach((s, i) => {
      const x = cx + (s.point.x - 60) * scale;
      const y = cy + (s.point.z + 10) * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();

    this.raceCars.forEach((rc) => {
      const x = cx + (rc.state.pos.x - 60) * scale;
      const y = cy + (rc.state.pos.z + 10) * scale;
      ctx.fillStyle = rc.id === this.mp.myPeerId ? '#ff6b1a' : '#22d3ee';
      ctx.beginPath();
      ctx.arc(x, y, rc.id === this.mp.myPeerId ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.applyGraphicsPreset(false);
  }

  loop() {
    requestAnimationFrame(() => this.loop());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    // FPS badge update
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      $('fps-value').textContent = String(Math.round(this.fpsFrames / this.fpsAccum));
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    const me = this.raceCars.get(this.mp.myPeerId);
    let focusPos = this.showcaseCar?.position || new THREE.Vector3();

    if (this.state === 'menu' || this.state === 'multiplayer' || this.state === 'lobby') {
      if (this.showcaseCar) this.camSystem.updateOrbit(this.showcaseCar.position, this.elapsed, 6.8, 2.2, 0.22);
      this.audio.updateVehicle(0, 8000, 0, 0, 0, null, false);
    } else if (this.state === 'showroom') {
      this.orbit.update();
      this.audio.updateVehicle(0, 8000, 0, 0, 0, null, false);
    } else if (this.state === 'countdown' && me) {
      focusPos = me.state.pos;
      const remain = this.raceStartTimestamp - Date.now();
      const secs = Math.ceil(remain / 1000);
      if (remain > 0) {
        const lightCount = clamp(4 - secs, 0, 5);
        this.track.setStartLights(lightCount, false);
        const lamps = [...document.querySelectorAll('#start-lights span')];
        lamps.forEach((l, i) => { l.className = i < lightCount ? 'red' : ''; });
        $('countdown-text').textContent = String(clamp(secs, 1, 3));
        if (this.lastCountdownDigit !== secs) {
          this.lastCountdownDigit = secs;
          this.audio.playCountdownBeep(false);
        }
      } else {
        this.track.setStartLights(5, true);
        document.querySelectorAll('#start-lights span').forEach((l) => { l.className = 'green'; });
        $('countdown-text').textContent = 'GO!';
        this.audio.playCountdownBeep(true);
        this.state = 'racing';
        setTimeout(() => $('countdown-overlay').classList.add('hidden'), 850);
      }
      this.raceCars.forEach((rc) => this.syncCarMesh(rc, dt));
      this.camSystem.updateDriving(me.state, dt);
      this.audio.updateVehicle(1600 + Math.sin(this.elapsed * 8) * 350, me.state.spec.physics.redline, 0.25, 0, 0, me.state.spec.physics, true);
    } else if (this.state === 'racing' && me) {
      focusPos = me.state.pos;
      const inp = this.paused ? { throttle: 0, brake: 0.4, steer: 0, handbrake: false, reverse: false } : this.input.sample(dt);

      // Fixed-timestep vehicle physics accumulation
      const fixed = 1 / 60;
      this.accumulator = Math.min(this.accumulator + dt, 0.1);
      while (this.accumulator >= fixed) {
        VehiclePhysicsEngine.step(me.state, inp, this.track, this.settings, fixed, this.particles, this.audio);
        // Car-to-car collisions
        this.raceCars.forEach((other) => {
          if (other.id === me.id) return;
          const hit = VehiclePhysicsEngine.resolveCarCollision(me.state, other.state, this.audio, this.particles);
          if (hit > 0.1) {
            this.camSystem.addShake(hit * 0.65);
            if (this.settings.data.vibration) navigator.vibrate?.(Math.round(hit * 80));
            if (this.mp.isHost) this.mp.broadcast({ type: 'collision_event', strength: hit });
          }
        });
        this.accumulator -= fixed;
      }

      // Check finish line crossing (only valid after clearing all checkpoints!)
      if (!me.state.finished && me.state.nextCheckpoint > APP_CONFIG.checkpointCount && me.state.progressT < 0.04) {
        me.state.finished = true;
        if (this.mp.isHost) {
          this.validateHostFinish(this.mp.myPeerId, { cp: me.state.nextCheckpoint });
        } else {
          this.mp.sendToHost({ type: 'finish_claim', cp: me.state.nextCheckpoint });
        }
      }

      this.raceCars.forEach((rc) => this.syncCarMesh(rc, dt));
      this.camSystem.updateDriving(me.state, dt);
      this.audio.updateVehicle(me.state.rpm, me.state.spec.physics.redline, inp.throttle, me.state.speed, me.state.slipIntensity, me.state.spec.physics, true);
      this.updateHudAndMinimap(me);

      // Network synchronization (~20 Hz)
      if (this.elapsed - this.lastSnapshotSent > 0.05) {
        this.lastSnapshotSent = this.elapsed;
        const myState = {
          x: me.state.pos.x, y: me.state.pos.y, z: me.state.pos.z,
          yaw: me.state.yaw, vx: me.state.vel.x, vz: me.state.vel.z,
          steer: me.state.steerAngle, braking: me.state.braking,
          cp: me.state.nextCheckpoint, prog: me.state.totalProgress,
        };
        if (this.mp.isHost) {
          const states = { [this.mp.myPeerId]: myState };
          this.raceCars.forEach((rc, id) => {
            if (id === this.mp.myPeerId) return;
            states[id] = {
              x: rc.state.pos.x, y: rc.state.pos.y, z: rc.state.pos.z,
              yaw: rc.state.yaw, vx: rc.state.vel.x, vz: rc.state.vel.z,
              steer: rc.state.steerAngle, braking: rc.state.braking,
              cp: rc.state.nextCheckpoint, prog: rc.state.totalProgress,
            };
          });
          this.mp.broadcast({ type: 'world_snapshot', states });
        } else {
          this.mp.sendToHost({ type: 'car_state', state: myState });
        }
      }
    } else if (this.state === 'finished') {
      const winner = this.raceCars.get(this.winnerId) || me;
      if (winner) {
        focusPos = winner.state.pos;
        this.camSystem.updateOrbit(winner.state.pos, this.elapsed, 7.6, 2.5, 0.28);
      }
      this.audio.updateVehicle(0, 8000, 0, 0, 0, null, false);
    }

    if (this.track) this.track.update(this.elapsed, dt, focusPos);
    if (this.particles) this.particles.update(dt);

    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__APEX_GAME__ = new RacingGame();
});