import firebaseConfig from '../../firebase-applet-config.json';
import { OFFICIAL_ACTIVITY_TYPES } from '../data/defaults';
import { SalesPlans, UserProfile, Vehicle } from '../types';
import { getBrandNames } from './i18n';
import { escHtml } from './utils';

export function generateMarketVisitHtml(profile: UserProfile, vehicles: Vehicle[] = []): string {
  const brands = getBrandNames(profile);
  const safeCfg = JSON.stringify(firebaseConfig, null, 2);
  const vehList =
    vehicles.length > 0
      ? vehicles.map((v) => ({
          title: `${v.name} ${v.model}`,
          cash: v.cashPrice,
          inst: v.instPrice || v.askPrice,
        }))
      : [
          { title: 'FAW Tiger VR 28', cash: 1380000, inst: 1450000 },
          { title: 'FAW Tiger VR 33', cash: 1550000, inst: 1620000 },
          { title: 'FAW Tiger VH 33', cash: 1620000, inst: 1700000 },
          { title: 'Changan Star 1 Ton Pickup', cash: 1270000, inst: 1350000 },
          { title: 'Changan KYC V5 (11-Seater)', cash: 1950000, inst: 2050000 },
          { title: 'Changan KYC V7 (14-Seater)', cash: 2250000, inst: 2350000 },
        ];
  const vehOptionsHtml = vehList
    .map((v) => `<option value="${escHtml(v.title)}">${escHtml(v.title)}</option>`)
    .join('');
  const officialOptionsHtml = OFFICIAL_ACTIVITY_TYPES.map(
    (t) => `<option value="${escHtml(t)}">${escHtml(t)}</option>`
  ).join('');

  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <title>Opus Field Form Sheet — ${escHtml(brands.shortTag)}</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
    body { margin: 0; background: #f1f5f9; color: #0f172a; padding: 14px; }
    .wrap { max-width: 620px; margin: 0 auto; background: #fff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 8px 28px rgba(15,23,42,.08); }
    .hdr { background: linear-gradient(135deg, #0b1f3b, #065f46); color: #fff; padding: 16px 18px; }
    .hdr h1 { margin: 0; font-size: 18px; font-weight: 800; }
    .hdr p { margin: 4px 0 0; font-size: 12px; opacity: .9; }
    .body { padding: 16px 18px; display: grid; gap: 12px; }
    label { display: block; font-size: 11px; font-weight: 700; color: #475569; margin-bottom: 4px; text-transform: uppercase; }
    input, select, textarea { width: 100%; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 14px; background: #fff; }
    .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .row3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    @media (max-width: 520px) { .row2, .row3 { grid-template-columns: 1fr; } }
    .btn { border: none; border-radius: 10px; padding: 11px 14px; font-size: 13px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
    .btn-primary { background: #047857; color: #fff; width: 100%; font-size: 15px; padding: 13px; }
    .btn-blue { background: #1d4ed8; color: #fff; }
    .btn-rose { background: #be123c; color: #fff; }
    .btn-light { background: #f8fafc; color: #0f172a; border: 1px solid #cbd5e1; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; }
    .pill { display: inline-block; font-size: 11px; padding: 4px 8px; border-radius: 8px; background: #ecfdf5; color: #065f46; font-weight: 700; }
    .thumbs { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-top: 8px; }
    .thumb { border: 1px solid #cbd5e1; border-radius: 8px; padding: 6px; font-size: 11px; background: #fff; }
    .thumb img, .thumb video { width: 100%; max-height: 110px; object-fit: cover; border-radius: 6px; }
    #statusBar { font-size: 12px; padding: 10px 12px; border-radius: 10px; background: #eff6ff; color: #1e3a8a; border: 1px solid #bfdbfe; }
    #spotEmiBox { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; padding: 10px 12px; font-size: 12px; color: #065f46; font-weight: 600; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hdr">
      <h1>OPUS FIELD FORM SHEET — Market Collector</h1>
      <p>${escHtml(brands.primary)} | ${escHtml(brands.secondary)}</p>
    </div>
    <div class="body">
      <div id="authBox" class="box">
        <div id="userInfo" style="font-size:12px;margin-bottom:8px;">Connect your Gmail to auto-sync visits to Opus SalesPro Firebase folders.</div>
        <button id="btnSignIn" class="btn btn-blue" type="button">Sign in with Google (Gmail Sync)</button>
        <button id="btnSignOut" class="btn btn-light" type="button" style="display:none;">Sign Out</button>
      </div>

      <div class="box" style="background:#f1f5f9;">
        <div class="row2">
          <div>
            <label>Visit Type</label>
            <select id="fVisitType">
              <option value="Customer">Customer Visit (CRM + Proof)</option>
              <option value="Official / Others">Official / Assembly Plant / Others</option>
            </select>
          </div>
          <div id="actCatWrap" style="display:none;">
            <label>Official Duty Category</label>
            <select id="fActCat">${officialOptionsHtml}</select>
          </div>
        </div>
      </div>

      <div class="row2">
        <div><label id="lblName">Customer / Market Name *</label><input id="fName" placeholder="e.g. Rahim Transport" /></div>
        <div><label id="lblPhone">Mobile Number *</label><input id="fPhone" type="tel" placeholder="017XXXXXXXX" /></div>
      </div>

      <div id="crmBlock" style="display:grid;gap:12px;">
        <div class="row2">
          <div>
            <label>Category</label>
            <select id="fComp">
              <option value="Transport">Transport / Stand</option>
              <option value="Corporate">Corporate</option>
              <option value="Business">Business Owner</option>
              <option value="Truck Owner">Truck Owner</option>
              <option value="Driver">Driver</option>
            </select>
          </div>
          <div>
            <label>Interested Vehicle</label>
            <select id="fVeh">${vehOptionsHtml}</select>
          </div>
        </div>

        <div id="spotEmiBox"></div>

        <div class="row3">
          <div>
            <label>Lead Status</label>
            <select id="fStatus">
              <option value="Hot">Hot</option>
              <option value="Warm">Warm</option>
              <option value="New">New</option>
              <option value="Follow-up">Follow-up</option>
            </select>
          </div>
          <div>
            <label>Pipeline Stage</label>
            <select id="fStage">
              <option value="Inquiry">Inquiry</option>
              <option value="Test Drive">Test Drive</option>
              <option value="Quotation">Quotation</option>
              <option value="Docs Ready">Docs Ready</option>
              <option value="Booking">Booking</option>
            </select>
          </div>
          <div>
            <label>Follow-Up Date</label>
            <input id="fFollow" type="date" />
          </div>
        </div>

        <div class="row2">
          <div><label>Referred By / Broker</label><input id="fRef" placeholder="Broker or reference name" /></div>
          <div><label>Field TA/DA Expense (BDT)</label><input id="fExp" type="number" min="0" placeholder="0" /></div>
        </div>
      </div>

      <div id="officialExpWrap" style="display:none;">
        <label>Official Visit TA/DA Expense (BDT)</label>
        <input id="fExpOfficial" type="number" min="0" placeholder="0" />
      </div>

      <div class="box">
        <label>Location &amp; Google Maps Link</label>
        <div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
          <button id="btnGps" class="btn btn-light" type="button">Use Live GPS</button>
          <span id="coordBadge" class="pill" style="display:none;"></span>
        </div>
        <input id="fShortLoc" placeholder="Area / Market (e.g. Gabtoli Truck Stand)" style="margin-bottom:8px;" />
        <input id="fMapUrl" placeholder="Paste Google Maps link (maps.app.goo.gl or @lat,lng)" />
      </div>

      <div class="box">
        <label>Photo, Video &amp; Audio Upload + Voice Note</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <label class="btn btn-light" style="margin:0;cursor:pointer;">+ Gallery / Camera
            <input id="fFiles" type="file" accept="image/*,video/*,audio/*" multiple style="display:none;" />
          </label>
          <button id="btnRec" class="btn btn-rose" type="button">Record Voice Note</button>
        </div>
        <div id="thumbs" class="thumbs"></div>
      </div>

      <div>
        <label>Visit Notes &amp; Next Follow-up</label>
        <textarea id="fNotes" rows="3" placeholder="Customer feedback, budget, documents discussed..."></textarea>
      </div>

      <div id="statusBar">Ready to capture market visit.</div>
      <button id="btnSubmit" class="btn btn-primary" type="button">Save &amp; Sync to Opus SalesPro Cloud</button>
    </div>
  </div>

  <script type="module">
    import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
    import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
    import { getFirestore, doc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
    import { getStorage, ref, uploadBytes, getDownloadURL } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-storage.js';

    const firebaseConfig = ${safeCfg};
    const APPS_SCRIPT_URL = ${JSON.stringify(profile.appsScriptUrl || '')};
    const VEH_DATA = ${JSON.stringify(vehList)};
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
    const storage = getStorage(app);
    const provider = new GoogleAuthProvider();

    let currentUser = null;
    let lat = 23.8295, lng = 90.3655, hasCoords = false;
    const pendingFiles = [];
    let mediaRecorder = null, audioChunks = [];

    const setStatus = (msg) => { document.getElementById('statusBar').textContent = msg; };

    const updateSpotEmi = () => {
      const sel = document.getElementById('fVeh').value;
      const v = VEH_DATA.find(x => x.title === sel) || VEH_DATA[0];
      const dp = Math.round(v.inst * 0.4);
      const loan = v.inst - dp;
      const emi24 = Math.round((loan * 1.24) / 24);
      document.getElementById('spotEmiBox').textContent =
        v.title + ' — Cash: ' + v.cash.toLocaleString() + ' BDT | 40% DP: ' + dp.toLocaleString() + ' BDT | Est. 24m EMI: ' + emi24.toLocaleString() + ' BDT/mo';
    };
    document.getElementById('fVeh').onchange = updateSpotEmi;
    updateSpotEmi();

    const toggleVisitType = () => {
      const isOfficial = document.getElementById('fVisitType').value === 'Official / Others';
      document.getElementById('actCatWrap').style.display = isOfficial ? 'block' : 'none';
      document.getElementById('crmBlock').style.display = isOfficial ? 'none' : 'grid';
      document.getElementById('officialExpWrap').style.display = isOfficial ? 'block' : 'none';
      document.getElementById('lblName').textContent = isOfficial ? 'Activity / Plant / Office Title *' : 'Customer / Market Name *';
      document.getElementById('fName').placeholder = isOfficial ? 'e.g. FAW Assembly Plant Inspection / BRTA' : 'e.g. Rahim Transport';
      document.getElementById('lblPhone').textContent = isOfficial ? 'Contact Phone (Optional)' : 'Mobile Number *';
    };
    document.getElementById('fVisitType').onchange = toggleVisitType;
    toggleVisitType();

    document.getElementById('fFollow').value = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

    onAuthStateChanged(auth, (u) => {
      currentUser = u;
      document.getElementById('btnSignIn').style.display = u ? 'none' : 'inline-flex';
      document.getElementById('btnSignOut').style.display = u ? 'inline-flex' : 'none';
      if (window.location.protocol === 'file:' && !u) {
        document.getElementById('userInfo').textContent = 'Note: Opened from local file:// — host on HTTPS or use the Opus Mobile App link for Gmail Firebase Sync (Apps Script Sheets still works if configured).';
      } else {
        document.getElementById('userInfo').textContent = u ? 'Synced Gmail: ' + u.email : 'Sign in with your Gmail to sync live to Laptop SalesPro.';
      }
    });

    document.getElementById('btnSignIn').onclick = () => signInWithPopup(auth, provider);
    document.getElementById('btnSignOut').onclick = () => signOut(auth);

    document.getElementById('btnGps').onclick = () => {
      if (!navigator.geolocation) return setStatus('Geolocation not supported.');
      setStatus('Getting GPS coordinates...');
      navigator.geolocation.getCurrentPosition((pos) => {
        lat = Number(pos.coords.latitude.toFixed(6));
        lng = Number(pos.coords.longitude.toFixed(6));
        hasCoords = true;
        const badge = document.getElementById('coordBadge');
        badge.style.display = 'inline-block';
        badge.textContent = lat + ', ' + lng;
        document.getElementById('fMapUrl').value = 'https://www.google.com/maps?q=' + lat + ',' + lng;
        setStatus('GPS captured: ' + lat + ', ' + lng);
      }, (err) => setStatus('GPS error: ' + err.message), { enableHighAccuracy: true });
    };

    const renderThumbs = () => {
      const box = document.getElementById('thumbs');
      box.innerHTML = '';
      pendingFiles.forEach((f) => {
        const div = document.createElement('div');
        div.className = 'thumb';
        const url = URL.createObjectURL(f.blob);
        if (f.type === 'image') div.innerHTML = '<img src="'+url+'" /><div>'+f.name+'</div>';
        else if (f.type === 'video') div.innerHTML = '<video src="'+url+'" controls></video><div>'+f.name+'</div>';
        else div.innerHTML = '<audio src="'+url+'" controls style="width:100%"></audio><div>'+f.name+'</div>';
        box.appendChild(div);
      });
    };

    document.getElementById('fFiles').onchange = (e) => {
      for (const file of e.target.files) {
        const type = file.type.startsWith('video') ? 'video' : file.type.startsWith('audio') ? 'audio' : 'image';
        pendingFiles.push({ blob: file, name: file.name, type, mimeType: file.type });
      }
      renderThumbs();
    };

    document.getElementById('btnRec').onclick = async () => {
      const btn = document.getElementById('btnRec');
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
        btn.textContent = 'Record Voice Note';
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      audioChunks = [];
      mediaRecorder.ondataavailable = (ev) => { if (ev.data.size) audioChunks.push(ev.data); };
      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunks, { type: 'audio/webm' });
        pendingFiles.push({ blob, name: 'Voice_' + Date.now() + '.webm', type: 'audio', mimeType: 'audio/webm' });
        stream.getTracks().forEach(t => t.stop());
        renderThumbs();
      };
      mediaRecorder.start();
      btn.textContent = 'Stop Recording...';
    };

    document.getElementById('btnSubmit').onclick = async () => {
      const visitType = document.getElementById('fVisitType').value;
      const isOfficial = visitType === 'Official / Others';
      const activityCategory = document.getElementById('fActCat').value;
      const name = document.getElementById('fName').value.trim();
      const phone = document.getElementById('fPhone').value.trim();
      if (!name || (!isOfficial && !phone)) {
        return setStatus(isOfficial ? 'Activity / Office Title is required.' : 'Customer Name & Mobile are required.');
      }

      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10);
      const mapUrl = document.getElementById('fMapUrl').value.trim();
      const shortLoc = document.getElementById('fShortLoc').value.trim();
      const veh = isOfficial ? '' : document.getElementById('fVeh').value;
      const comp = isOfficial ? activityCategory : document.getElementById('fComp').value;
      const leadStatus = isOfficial ? 'Official Activity' : document.getElementById('fStatus').value;
      const dealStage = isOfficial ? activityCategory : document.getElementById('fStage').value;
      const fdate = isOfficial ? '' : (document.getElementById('fFollow').value || dateStr);
      const referredBy = isOfficial ? '' : document.getElementById('fRef').value.trim();
      const expAmt = Number((isOfficial ? document.getElementById('fExpOfficial').value : document.getElementById('fExp').value) || 0);
      const notes = document.getElementById('fNotes').value.trim();

      const mediaItems = [];
      if (currentUser) {
        setStatus('Uploading media & saving to Firebase SalesPro folders...');
        const uid = currentUser.uid;
        const proofId = 'p_' + Date.now();

        for (let i = 0; i < pendingFiles.length; i++) {
          const item = pendingFiles[i];
          const mid = 'm_' + Date.now() + '_' + i;
          try {
            const spath = 'users/' + uid + '/proofs/' + proofId + '/' + mid + '_' + item.name.replace(/[^a-zA-Z0-9._-]/g, '_');
            const sref = ref(storage, spath);
            await uploadBytes(sref, item.blob, { contentType: item.mimeType });
            const dl = await getDownloadURL(sref);
            mediaItems.push({ id: mid, type: item.type, name: item.name, url: dl, storagePath: spath, mimeType: item.mimeType });
          } catch (err) {
            console.warn('Storage upload skipped:', err);
          }
        }

        await setDoc(doc(db, 'users', uid, 'proofs', proofId), {
          id: proofId, ownerId: uid, visitType, activityCategory: isOfficial ? activityCategory : '',
          name, phone, comp, veh,
          dt: now.toISOString().slice(0, 16), date: dateStr,
          loc: shortLoc || mapUrl, shortLoc, mapUrl,
          lat, lng, hasCoords, notes, mediaItems,
          updatedAt: serverTimestamp()
        });

        if (!isOfficial) {
          const custId = 'c_' + Date.now();
          await setDoc(doc(db, 'users', uid, 'customers', custId), {
            id: custId, ownerId: uid, name, phone, email: '', comp, loc: shortLoc,
            veh, bud: '', status: leadStatus, dealStage, referredBy, fdate,
            docs: [false,false,false,false,false,false],
            notes: 'Field Intake: ' + notes,
            timeline: [{ t: now.toISOString().slice(0, 16).replace('T', ' '), msg: 'Captured via Opus Field Form (' + dealStage + ')' }],
            updatedAt: serverTimestamp()
          });
        } else {
          const actId = 'act_' + Date.now();
          await setDoc(doc(db, 'users', uid, 'activities', actId), {
            id: actId, ownerId: uid, type: activityCategory, date: dateStr,
            title: name + (shortLoc ? ' (' + shortLoc + ')' : ''),
            sum: [notes, mapUrl ? 'Map: ' + mapUrl : ''].filter(Boolean).join(' · '),
            updatedAt: serverTimestamp()
          });
        }

        if (expAmt > 0) {
          const expId = 'ex_' + Date.now();
          await setDoc(doc(db, 'users', uid, 'expenses', expId), {
            id: expId, ownerId: uid, date: dateStr, amt: expAmt,
            note: 'Field TA/DA (' + name + ')', updatedAt: serverTimestamp()
          });
        }
      }

      if (APPS_SCRIPT_URL) {
        try {
          await fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              type: 'visit',
              row: [now.toISOString().slice(0,16).replace('T',' '), dateStr, visitType, name, phone, comp, veh, shortLoc, shortLoc || mapUrl, mapUrl, mediaItems.length, notes, leadStatus, dealStage, fdate, referredBy, '', expAmt]
            })
          });
        } catch (err) {
          console.warn('Apps Script webhook error:', err);
        }
      }

      pendingFiles.length = 0;
      renderThumbs();
      document.getElementById('fName').value = '';
      document.getElementById('fPhone').value = '';
      document.getElementById('fRef').value = '';
      document.getElementById('fExp').value = '';
      document.getElementById('fExpOfficial').value = '';
      document.getElementById('fNotes').value = '';
      setStatus(currentUser ? (isOfficial ? 'Saved! Official Visit Proof & Activity synced.' : 'Saved! Visit Proof, Customer CRM & Google Sheet synced.') : 'Sent to Google Sheet! Sign in with Gmail if you also want Firebase Laptop Cloud sync.');
    };
  </script>
</body>
</html>`;
}

export function generateWeeklyPlanHtml(profile: UserProfile, plans: SalesPlans): string {
  const brands = getBrandNames(profile);
  const rows = (plans.weeklyRows || [])
    .map(
      (r, idx) => `<tr>
        <td>${idx + 1}</td>
        <td><b>${escHtml(r.day)}</b><br/><small>${escHtml(r.date)}</small></td>
        <td>${escHtml(r.area)}</td>
        <td>${escHtml(r.client)}</td>
        <td>${escHtml(r.activity)}</td>
        <td>${escHtml(r.outcome)}</td>
        <td><b>${escHtml(r.status)}</b></td>
      </tr>`
    )
    .join('');

  const dayLogs = (plans.dayPlans || [])
    .map(
      (d, idx) => `<tr><td>${idx + 1}</td><td><b>${escHtml(d.date)}</b></td><td>${escHtml(d.text)}</td></tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(plans.weekTitle || 'Weekly & Day-by-Day Sales Plan')}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 20px; color: #0f172a; background: #fff; }
    .hdr { display: flex; justify-content: space-between; border-bottom: 3px solid #103e85; padding-bottom: 10px; margin-bottom: 14px; }
    .brand { font-size: 20px; font-weight: 900; color: #103e85; }
    .subbrand { font-size: 13px; font-weight: 800; color: #047857; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 18px; font-size: 12px; }
    th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
    th { background: #e6eef8; }
    .box { background: #f8fafc; border: 1px solid #cbd5e1; padding: 10px; border-radius: 6px; margin-bottom: 12px; font-size: 12px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:14px;">
    <button onclick="window.print()" style="padding:8px 14px;background:#be123c;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">Print / Save PDF</button>
  </div>
  <div class="hdr">
    <div>
      <div class="brand">${escHtml(brands.primary)}</div>
      <div class="subbrand">${escHtml(brands.secondary)}</div>
      <div style="font-size:11px;color:#475569;margin-top:4px;">${escHtml(profile.address)}</div>
    </div>
    <div style="text-align:right;font-size:12px;">
      <b>${escHtml(plans.weekTitle || 'WEEKLY & DAY-BY-DAY SALES PLAN')}</b><br/>
      Period: ${escHtml(plans.weekRange || 'Current Week')}<br/>
      Executive: ${escHtml(profile.name)} (${escHtml(profile.phone)})
    </div>
  </div>
  <div class="box">
    <b>CEO / Management Note:</b> ${escHtml(plans.ceoNote || '—')}<br/>
    <b>Weekly Focus:</b> ${escHtml(plans.weeklyPlan || '—')}
  </div>
  <h3>1. Structured Weekly Field &amp; Sales Plan</h3>
  <table>
    <thead><tr><th>SL</th><th>Day &amp; Date</th><th>Area / Route</th><th>Target Client / Market</th><th>Activity / Model</th><th>Expected Outcome</th><th>Status</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7">No rows added.</td></tr>'}</tbody>
  </table>
  <h3>2. Day-by-Day Meeting &amp; Follow-up Log</h3>
  <table>
    <thead><tr><th>SL</th><th>Date</th><th>Action Item</th></tr></thead>
    <tbody>${dayLogs || '<tr><td colspan="3">No day plans logged.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

export function generateOnlineShowroomHtml(profile: UserProfile, vehicles: Vehicle[] = []): string {
  const brands = getBrandNames(profile);
  const visible = (vehicles || []).filter((v) => v.showInShowroom !== false);
  const safeVehicles = visible.map((v) => ({
    id: v.id,
    name: v.name,
    model: v.model,
    cat: v.cat,
    cashPrice: v.cashPrice,
    instPrice: v.instPrice || v.askPrice || v.cashPrice,
    disc: v.disc || 0,
    img: v.img || '',
    galleryImgs: Array.isArray(v.galleryImgs) ? v.galleryImgs : [],
    specs: v.specs || '',
    engine: v.engine || '',
    power: v.power || '',
    dim: v.dim || v.seat || '',
    warranty: v.warranty || '',
    service: v.service || '',
  }));
  const headline =
    profile.showroomHeadline?.trim() ||
    `${brands.combined} — Commercial Vehicle Showcase`;
  const subtitle =
    profile.showroomSubtitle?.trim() ||
    'Flat ৳1,00,000 Cash Discount · 0% Interest Hybrid Installment (12–24 Months) · Official Warranty & Workshop Support';
  const waNum = (profile.phone || '').replace(/\D/g, '');
  const waBase = waNum.startsWith('88') ? waNum : waNum.startsWith('0') ? `88${waNum}` : waNum;

  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(brands.combined)} — Online Vehicle Showroom</title>
  <style>
    * { box-sizing: border-box; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #f8fafc; color: #0f172a; }
    header { background: #0b1f3b; color: #fff; border-bottom: 1px solid rgba(255,255,255,.1); padding: 14px 20px; position: sticky; top: 0; z-index: 20; }
    .hdr-in { max-width: 1160px; margin: 0 auto; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
    .brand { font-size: 16px; font-weight: 800; letter-spacing: -.01em; }
    .hdr-cta { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 8px; background: #047857; color: #fff; text-decoration: none; font-size: 12px; font-weight: 700; }
    main { max-width: 1160px; margin: 0 auto; padding: 24px 16px 48px; }
    .hero { background: #0b1f3b; color: #fff; border-radius: 16px; padding: 28px; display: grid; gap: 16px; margin-bottom: 24px; }
    .hero h1 { margin: 0; font-size: 26px; line-height: 1.25; }
    .hero p { margin: 0; color: #cbd5e1; font-size: 14px; max-width: 720px; line-height: 1.6; }
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; border-top: 1px solid rgba(255,255,255,.12); padding-top: 14px; }
    .stats b { display: block; font-size: 18px; color: #6ee7b7; }
    .stats span { font-size: 11px; color: #cbd5e1; }
    .filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; align-items: center; justify-content: space-between; }
    .chip-row { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip { padding: 7px 14px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; font-size: 12px; font-weight: 600; cursor: pointer; }
    .chip.active { background: #0b1f3b; color: #fff; border-color: #0b1f3b; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 18px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between; }
    .thumb { height: 200px; background: #0f172a; color: #fff; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .thumb img { width: 100%; height: 100%; object-fit: cover; }
    .cbody { padding: 16px; display: grid; gap: 8px; }
    .cat { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; }
    .title { font-size: 17px; font-weight: 800; color: #0f172a; margin: 0; }
    .price { font-size: 18px; font-weight: 800; color: #047857; }
    .specs { font-size: 12px; color: #475569; line-height: 1.5; }
    .cfoot { padding: 0 16px 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .btn { padding: 9px 12px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; font-size: 12px; font-weight: 700; cursor: pointer; text-align: center; text-decoration: none; color: #0f172a; }
    .btn-dark { background: #0b1f3b; color: #fff; border-color: #0b1f3b; }
    .btn-green { background: #047857; color: #fff; border-color: #047857; }
    .modal-bg { position: fixed; inset: 0; background: rgba(15,23,42,.65); display: none; align-items: center; justify-content: center; padding: 16px; z-index: 40; }
    .modal { background: #fff; border-radius: 16px; max-width: 680px; width: 100%; max-height: 90vh; overflow-y: auto; padding: 20px; display: grid; gap: 14px; }
    footer { margin-top: 36px; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 18px; font-size: 12px; color: #475569; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; }
    @media (max-width: 600px) { .stats { grid-template-columns: 1fr; } .hero h1 { font-size: 21px; } }
  </style>
</head>
<body>
  <header>
    <div class="hdr-in">
      <div class="brand">${escHtml(brands.combined)}</div>
      <a class="hdr-cta" href="https://wa.me/${escHtml(waBase)}" target="_blank" rel="noopener noreferrer">WhatsApp Showroom Desk</a>
    </div>
  </header>
  <main>
    <section class="hero">
      <div style="font-size:12px;color:#6ee7b7;font-weight:700;">OFFICIAL CUSTOMER VEHICLE SHOWROOM · NIKUNJA-1, DHAKA</div>
      <h1>${escHtml(headline)}</h1>
      <p>${escHtml(subtitle)}</p>
      <div class="stats">
        <div><b>0%</b><span>Hybrid Interest (12–24 Months)</span></div>
        <div><b>৳ 1,00,000</b><span>Flat Cash Discount</span></div>
        <div><b>${safeVehicles.length} Models</b><span>Genuine Photos &amp; Direct Support</span></div>
      </div>
    </section>
    <div class="filters">
      <div id="catRow" class="chip-row"></div>
      <input id="searchBox" placeholder="Search model or specs..." style="padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;min-width:220px;" />
    </div>
    <div id="grid" class="grid"></div>
    <footer>
      <div>
        <b style="color:#0f172a;font-size:14px;">${escHtml(brands.combined)}</b><br/>
        Showroom: ${escHtml(profile.address)} · Workshop: ${escHtml(profile.workshop)}<br/>
        Contact: ${escHtml(profile.name)} (${escHtml(profile.role)}) · ${escHtml(profile.phone)} · ${escHtml(profile.email)}
      </div>
      <a class="hdr-cta" href="tel:${escHtml(profile.phone)}">Call Now: ${escHtml(profile.phone)}</a>
    </footer>
  </main>

  <div id="modalBg" class="modal-bg">
    <div class="modal">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;">
        <b id="mTitle" style="font-size:16px;"></b>
        <button onclick="closeModal()" style="padding:4px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:pointer;">✕</button>
      </div>
      <div id="mBody"></div>
    </div>
  </div>

  <script>
    var VEHICLES = ${JSON.stringify(safeVehicles).replace(/<\/script>/gi, '<\\/script>')};
    var WA_BASE = ${JSON.stringify(waBase)};
    var activeCat = 'all';
    function fmt(n) { return '৳ ' + Math.round(Number(n) || 0).toLocaleString('en-IN'); }
    function esc(s) { return String(s || '').replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
    function renderCats() {
      var cats = ['all'];
      VEHICLES.forEach(function(v){ if (v.cat && cats.indexOf(v.cat) === -1) cats.push(v.cat); });
      document.getElementById('catRow').innerHTML = cats.map(function(c){
        return '<button class="chip ' + (activeCat === c ? 'active' : '') + '" onclick="setCat(\\'' + esc(c) + '\\')">' + (c === 'all' ? 'All Models (' + VEHICLES.length + ')' : esc(c)) + '</button>';
      }).join('');
    }
    window.setCat = function(c) { activeCat = c; renderCats(); renderGrid(); };
    function renderGrid() {
      var q = (document.getElementById('searchBox').value || '').toLowerCase();
      var list = VEHICLES.filter(function(v){
        var cOk = activeCat === 'all' || v.cat === activeCat;
        var qOk = !q || (v.name + ' ' + v.model + ' ' + v.cat + ' ' + v.specs).toLowerCase().indexOf(q) !== -1;
        return cOk && qOk;
      });
      document.getElementById('grid').innerHTML = list.map(function(v){
        var emi18 = Math.round(((v.instPrice || v.cashPrice) * 0.6) / 18);
        var media = v.img ? '<img src="' + esc(v.img) + '" alt="' + esc(v.model) + '" />' : '<div style="text-align:center;padding:16px;"><div style="font-size:11px;color:#94a3b8;">' + esc(v.cat) + '</div><div style="font-size:19px;font-weight:800;">' + esc(v.name + ' ' + v.model) + '</div></div>';
        return '<div class="card"><div><div class="thumb">' + media + '</div><div class="cbody"><div class="cat">' + esc(v.name) + ' · ' + esc(v.cat) + '</div><h3 class="title">' + esc(v.model) + '</h3><div class="price">' + fmt(v.cashPrice) + ' <span style="font-size:11px;font-weight:500;color:#64748b;">(Cash)</span></div><div style="font-size:12px;color:#334155;">0% Hybrid (18m): <b>' + fmt(emi18) + '/mo</b></div><div class="specs">' + esc(v.specs) + '</div></div></div><div class="cfoot"><button class="btn btn-dark" onclick="openVeh(\\'' + esc(v.id) + '\\')">Specs &amp; EMI</button><a class="btn btn-green" target="_blank" rel="noopener noreferrer" href="https://wa.me/' + WA_BASE + '?text=' + encodeURIComponent('আসসালামু আলাইকুম, আমি ' + v.name + ' ' + v.model + ' সম্পর্কে জানতে চাই।') + '">WhatsApp</a></div></div>';
      }).join('');
    }
    window.openVeh = function(id) {
      var v = VEHICLES.find(function(x){ return x.id === id; });
      if (!v) return;
      document.getElementById('mTitle').textContent = v.name + ' — ' + v.model;
      var imgs = (v.img ? [v.img] : []).concat(v.galleryImgs || []);
      var galHtml = imgs.length ? '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;">' + imgs.map(function(u){ return '<img src="' + esc(u) + '" style="width:100%;height:150px;object-fit:cover;border-radius:10px;border:1px solid #e2e8f0;" />'; }).join('') + '</div>' : '';
      var base = v.instPrice || v.cashPrice;
      var calcHtml = '<div style="background:#ecfdf5;border:1px solid #a7f3d0;padding:12px;border-radius:10px;font-size:12px;line-height:1.8;"><b>Installment Guide:</b><br/>• Cash Sale: <b>' + fmt(v.cashPrice) + '</b><br/>• 0% Hybrid 18m (40% DP ' + fmt(base*0.4) + '): <b>' + fmt((base*0.6)/18) + '/mo</b><br/>• Easy HP 36m (20% DP ' + fmt(base*0.2) + '): <b>' + fmt(((base*0.8)*1.36)/36) + '/mo</b></div>';
      var specHtml = '<div style="background:#f8fafc;padding:12px;border-radius:10px;font-size:12px;line-height:1.7;"><b>Engine:</b> ' + esc(v.engine || '—') + '<br/><b>Power:</b> ' + esc(v.power || '—') + '<br/><b>Dimensions / Seats:</b> ' + esc(v.dim || '—') + '<br/><b>Warranty:</b> ' + esc(v.warranty || '—') + '<br/><b>Service:</b> ' + esc(v.service || '—') + '</div>';
      document.getElementById('mBody').innerHTML = galHtml + specHtml + calcHtml;
      document.getElementById('modalBg').style.display = 'flex';
    };
    window.closeModal = function() { document.getElementById('modalBg').style.display = 'none'; };
    document.getElementById('searchBox').addEventListener('input', renderGrid);
    renderCats();
    renderGrid();
  </script>
</body>
</html>`;
}
