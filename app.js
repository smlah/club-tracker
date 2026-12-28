"use strict";

function arErr(m){m=String(m||"");
 const sec=m.match(/after (\d+) seconds?/);
 if(m.includes("only request this after")) return "انتظر "+(sec?sec[1]:"")+" ثانية ثم حاول مرة ثانية.";
 if(m.includes("Invalid login credentials")) return "الإيميل أو كلمة المرور غلط.";
 if(m.includes("Email not confirmed")) return "أكّد بريدك أول من الرابط اللي وصلك.";
 if(m.includes("already registered")||m.includes("already been registered")) return "هذا الإيميل مسجل من قبل، سجّل دخول.";
 if(m.includes("Password should be")) return "كلمة المرور قصيرة، خلها ٦ أحرف أو أكثر.";
 if(m.includes("rate limit")||m.includes("Too many")) return "محاولات كثيرة، انتظر شوي وحاول.";
 if(m.includes("duplicate")) return "مسجل من قبل.";
 return "صار خطأ، حاول مرة ثانية.";
}

const $ = id => document.getElementById(id);
const cfg = window.APP_CONFIG || {};
const configured = cfg.SUPABASE_URL && !cfg.SUPABASE_URL.includes("YOUR-PROJECT");
const sb = configured ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;

const DAYS = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
const DEFAULT_SCHEDULE = ["صدر وتراي","ظهر وباي","أكتاف وبطن","صدر وظهر","أرجل وسمانة وأذرع","راحة","راحة"];
const ITEMS = [
  { key:"preworkout", name:"بور", icon:"⚡" },
  { key:"creatine", name:"كرياتين", icon:"🥄" },
  { key:"water", name:"مويا", icon:"💧" }
];
const todayStr = () => {
  const d = new Date();
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
};
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

let me = null, myProfile = null, partner = null, partnership = null;
let data = { schedule:[], partnerSchedule:[], invites:[], checkins:[], steps:[], brought:[], measures:[], partnerMeasures:[] };

if (!configured) $("setupNotice").classList.remove("hidden");

// ---------- صور: ضغط قبل الحفظ ----------
function compressImage(fileOrCanvas) {
  return new Promise(resolve => {
    const done = canvas => {
      const scale = Math.min(1, 900 / Math.max(canvas.width, canvas.height));
      const c = document.createElement("canvas");
      c.width = Math.round(canvas.width * scale); c.height = Math.round(canvas.height * scale);
      c.getContext("2d").drawImage(canvas, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.72));
    };
    if (fileOrCanvas instanceof HTMLCanvasElement) return done(fileOrCanvas);
    const img = new Image();
    img.onload = () => { const c=document.createElement("canvas"); c.width=img.width; c.height=img.height;
      c.getContext("2d").drawImage(img,0,0); done(c); URL.revokeObjectURL(img.src); };
    img.src = URL.createObjectURL(fileOrCanvas);
  });
}

// ---------- المصادقة ----------
$("authForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!sb) return ($("authMsg").textContent = "أعدّ Supabase أولًا (شوف README).");
  const { error } = await sb.auth.signInWithPassword({ email:$("authEmail").value.trim(), password:$("authPassword").value });
  $("authMsg").textContent = error ? "خطأ: " + arErr(error.message) : "";
});
$("signupBtn").addEventListener("click", async () => {
  if (!sb) return ($("authMsg").textContent = "أعدّ Supabase أولًا (شوف README).");
  const name = $("authName").value.trim();
  if (!name) return ($("authMsg").textContent = "اكتب اسمك أولًا.");
  const { data:d, error } = await sb.auth.signUp({
    email:$("authEmail").value.trim(), password:$("authPassword").value,
    options:{ data:{ display_name:name } }
  });
  $("authMsg").textContent = error ? "خطأ: " + arErr(error.message)
    : (d.session ? "تم إنشاء الحساب ✅" : "تم إنشاء الحساب، أكّد إيميلك ثم سجّل دخولك.");
});

$("forgotBtn").addEventListener("click", async () => {
  const email = $("authEmail").value.trim();
  if (!email) return ($("authMsg").textContent = "اكتب إيميلك أولًا ثم اضغط نسيت كلمة المرور.");
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  $("authMsg").textContent = error ? "خطأ: " + arErr(error.message)
    : "أرسلنا رابط استرجاع كلمة المرور إلى إيميلك ✅ افتحه واكتب كلمة مرور جديدة.";
});
$("logoutBtn").addEventListener("click", async () => { await sb.auth.signOut(); location.reload(); });

if (sb) {
  sb.auth.onAuthStateChange(async (_e, session) => {
    if (_e === "PASSWORD_RECOVERY") {
      const np = prompt("اكتب كلمة المرور الجديدة (٦ أحرف أو أكثر):");
      if (np) { const { error } = await sb.auth.updateUser({ password: np });
        alert(error ? "خطأ: " + arErr(error.message) : "تم تغيير كلمة المرور ✅"); }
    }
    if (session?.user && !me) init(session.user);
  });
  sb.auth.getSession().then(({ data:d }) => { if (d.session?.user) init(d.session.user); });
}

async function init(user) {
  me = user;
  $("authCard").classList.add("hidden");
  $("app").classList.remove("hidden");
  $("userBox").classList.remove("hidden");
  await loadAll();
}

async function loadAll() {
  const { data:prof } = await sb.from("profiles").select("*").eq("id", me.id).single();
  myProfile = prof;
  $("userName").textContent = "👤 " + (prof?.display_name || me.email);
  $("myCode").textContent = prof?.invite_code || "—";

  const { data:parts } = await sb.from("partnerships").select("*")
    .or(`requester_id.eq.${me.id},partner_id.eq.${me.id}`).order("created_at", { ascending:false });
  partnership = (parts || []).find(p => p.status === "accepted") || null;
  partner = null;
  if (partnership) {
    const pid = partnership.requester_id === me.id ? partnership.partner_id : partnership.requester_id;
    const { data:pp } = await sb.from("profiles").select("*").eq("id", pid).single();
    partner = pp;
  }
  renderPartner(parts || []);

  const ids = partner ? [me.id, partner.id] : [me.id];
  const [sched, invites, checkins, steps, brought, measures] = await Promise.all([
    sb.from("weekly_schedule").select("*").in("user_id", ids),
    sb.from("gym_invites").select("*").order("created_at", { ascending:false }).limit(20),
    sb.from("checkins").select("*").in("user_id", ids),
    sb.from("step_logs").select("*").in("user_id", ids),
    sb.from("brought_items").select("*").in("user_id", ids),
    sb.from("body_measurements").select("*").in("user_id", ids).order("measured_at", { ascending:false })
  ]);
  data.schedule = (sched.data||[]).filter(r=>r.user_id===me.id);
  data.partnerSchedule = (sched.data||[]).filter(r=>partner && r.user_id===partner.id);
  data.invites = invites.data || [];
  data.checkins = checkins.data || [];
  data.steps = steps.data || [];
  data.brought = brought.data || [];
  data.measures = (measures.data||[]).filter(r=>r.user_id===me.id);
  data.partnerMeasures = (measures.data||[]).filter(r=>partner && r.user_id===partner.id);
  renderAll();
}

// ---------- الشريك ----------
function renderPartner(parts) {
  $("partnerInfo").innerHTML = partner
    ? `<p>شريكك: <strong>${esc(partner.display_name)}</strong> ✅ تشوفون تحدي بعض والمقارنة والدعوات بينكم.
       <button class="btn small" id="unlinkBtn">فك الربط</button></p>`
    : `<p class="muted">ما ربطت صاحبك بعد. عطه كود الدعوة حقك أو ابحث عنه تحت.</p>`;
  const unlink = $("unlinkBtn");
  if (unlink) unlink.onclick = async () => {
    if (!confirm("تفك الربط مع صاحبك؟")) return;
    await sb.from("partnerships").delete().eq("id", partnership.id); loadAll();
  };
  const pending = parts.filter(p => p.status === "pending");
  $("partnerRequests").innerHTML = pending.length
    ? "<h3>طلبات ربط</h3>" + pending.map(p => {
        const incoming = p.partner_id === me.id;
        return `<p>${incoming ? "وصلك طلب ربط" : "طلبك بانتظار القبول"}
          ${incoming ? `<button class="btn small primary" data-accept="${p.id}">قبول</button>
                        <button class="btn small" data-reject="${p.id}">رفض</button>` : ""}</p>`;
      }).join("")
    : "";
  document.querySelectorAll("[data-accept]").forEach(b => b.onclick = async () => {
    await sb.from("partnerships").update({ status:"accepted" }).eq("id", b.dataset.accept); loadAll();
  });
  document.querySelectorAll("[data-reject]").forEach(b => b.onclick = async () => {
    await sb.from("partnerships").update({ status:"rejected" }).eq("id", b.dataset.reject); loadAll();
  });
}
$("copyCodeBtn").addEventListener("click", () => {
  navigator.clipboard?.writeText(myProfile?.invite_code || "");
  $("partnerMsg").textContent = "اننسخ الكود ✅ عطه صاحبك.";
});
$("partnerForm").addEventListener("submit", async e => {
  e.preventDefault();
  const q = $("partnerSearch").value.trim();
  const { data:found } = await sb.from("profiles").select("*")
    .or(`invite_code.eq.${q.toUpperCase()},email.eq.${q},display_name.eq.${q}`).neq("id", me.id).limit(1);
  if (!found?.length) return ($("partnerMsg").textContent = "ما لقيت شخص بهالكود/الإيميل/الاسم. تأكد إنه سجّل حساب.");
  const { error } = await sb.from("partnerships").insert({ requester_id:me.id, partner_id:found[0].id });
  $("partnerMsg").textContent = error ? "خطأ: " + arErr(error.message)
    : `انرسل طلب الربط إلى ${found[0].display_name}، ينتظر قبوله.`;
  loadAll();
});

// ---------- النقاط والمقارنة ----------
function pointsFor(uid) {
  const checkinPts = data.checkins.filter(c=>c.user_id===uid).length * 10;
  const stepPts = data.steps.filter(s=>s.user_id===uid)
    .reduce((sum,s)=>sum + Math.min(10, Math.floor(s.steps/1000)), 0);
  const broughtPts = data.brought.filter(b=>b.user_id===uid).length;
  return { checkinPts, stepPts, broughtPts, total: checkinPts + stepPts + broughtPts };
}

function streakFor(uid){
  const days=new Set(data.checkins.filter(c=>c.user_id===uid).map(c=>c.checkin_date));
  let streak=0; const d=new Date();
  const fmt=x=>x.toISOString().slice(0,10);
  if(!days.has(fmt(d))) d.setDate(d.getDate()-1);
  while(days.has(fmt(d))){streak++; d.setDate(d.getDate()-1);}
  return streak;
}

function jointStreak(){
  if(!partner) return 0;
  const mine=new Set(data.checkins.filter(c=>c.user_id===me.id).map(c=>c.checkin_date));
  const theirs=new Set(data.checkins.filter(c=>c.user_id===partner.id).map(c=>c.checkin_date));
  let streak=0; const d=new Date(); const fmt=x=>x.toISOString().slice(0,10);
  if(!(mine.has(fmt(d))&&theirs.has(fmt(d)))) d.setDate(d.getDate()-1);
  while(mine.has(fmt(d))&&theirs.has(fmt(d))){streak++; d.setDate(d.getDate()-1);}
  return streak;
}
function renderCompare() {
  const mine = pointsFor(me.id);
  if (!partner) {
    $("bannerText").textContent = "اربط صاحبك عشان يبدأ التحدي 💪";
    $("bannerScore").textContent = `${myProfile.display_name}: ${mine.total} نقطة`;
    $("compareBox").innerHTML = `<p class="muted">نقاطك الحين ${mine.total} — 🔥 ستريكك ${streakFor(me.id)} يوم. اربط صاحبك وتظهر المقارنة هنا.</p>`;
    return;
  }
  const theirs = pointsFor(partner.id);
  $("bannerText").textContent = mine.total === theirs.total
    ? "متعادلين 🤝 من يكسّر التعادل؟"
    : `${mine.total > theirs.total ? myProfile.display_name : partner.display_name} أرجل من ${mine.total > theirs.total ? partner.display_name : myProfile.display_name} 🔥`;
  $("bannerScore").innerHTML = `🔥 ستريككم سوا: ${jointStreak()} يوم<br>🔥 ${esc(myProfile.display_name)}: ${streakFor(me.id)} يوم — ${esc(partner.display_name)}: ${streakFor(partner.id)} يوم<br>${esc(myProfile.display_name)} ${mine.total} — ${theirs.total} ${esc(partner.display_name)}`;
  const row = (label,a,b) => `<tr><td>${label}</td><td>${a}</td><td>${b}</td></tr>`;
  const todaySteps = uid => data.steps.find(s=>s.user_id===uid && s.log_date===todayStr())?.steps ?? 0;
  $("compareBox").innerHTML = `<table>
    <tr><th></th><th>${esc(myProfile.display_name)}</th><th>${esc(partner.display_name)}</th></tr>
    ${row("المجموع", mine.total, theirs.total)}
    ${row("حضور (نقاط)", mine.checkinPts, theirs.checkinPts)}
    ${row("خطوات (نقاط)", mine.stepPts, theirs.stepPts)}
    ${row("خطوات اليوم", todaySteps(me.id).toLocaleString("ar"), todaySteps(partner.id).toLocaleString("ar"))}
    ${row("أشياء جابها", mine.broughtPts, theirs.broughtPts)}
    ${row("🔥 الستريك (أيام)", streakFor(me.id), streakFor(partner.id))}
  </table>`;
}

// ---------- اليوم والدعوة ----------
function workoutOf(schedule, weekday) {
  return schedule.find(s=>s.weekday===weekday)?.workout || DEFAULT_SCHEDULE[weekday];
}
function renderToday() {
  const wd = new Date().getDay();
  $("todayLabel").textContent = `— ${DAYS[wd]} ${todayStr()}`;
  $("todayWorkout").textContent = workoutOf(data.schedule, wd);
  $("inviteBtn").disabled = !partner;
  $("inviteBtn").textContent = partner
    ? `موعد النادي اليوم — ارسل دعوة إلى ${partner.display_name}`
    : "اربط صاحبك أولًا عشان ترسل دعوة";
  const statusPill = s => s==="accepted" ? '<span class="pill ok">مقبولة</span>'
    : s==="rejected" ? '<span class="pill no">مرفوضة</span>' : '<span class="pill wait">معلقة</span>';
  $("invitesList").innerHTML = data.invites.length
    ? "<h3>الدعوات</h3>" + data.invites.map(inv => {
        const mine = inv.sender_id === me.id;
        return `<p>${mine ? "أرسلت دعوة" : "وصلك دعوة"} — ${esc(inv.workout||"تمرين")} (${inv.invite_date}) ${statusPill(inv.status)}
          ${!mine && inv.status==="pending"
            ? `<button class="btn small primary" data-inv-accept="${inv.id}">قبول</button>
               <button class="btn small" data-inv-reject="${inv.id}">رفض</button>` : ""}</p>`;
      }).join("")
    : "";
  document.querySelectorAll("[data-inv-accept]").forEach(b => b.onclick = async () => {
    await sb.from("gym_invites").update({ status:"accepted" }).eq("id", b.dataset.invAccept); loadAll();
  });
  document.querySelectorAll("[data-inv-reject]").forEach(b => b.onclick = async () => {
    await sb.from("gym_invites").update({ status:"rejected" }).eq("id", b.dataset.invReject); loadAll();
  });
}
$("inviteBtn").addEventListener("click", async () => {
  if (!partner) return;
  const { data:inv, error } = await sb.from("gym_invites").insert({
    sender_id:me.id, receiver_id:partner.id, invite_date:todayStr(),
    workout: workoutOf(data.schedule, new Date().getDay())
  }).select("id").single();
  if (!error && inv) sb.functions.invoke("send-invite-push", { body:{ invite_id: inv.id } }).catch(()=>{});
  $("inviteMsg").textContent = error
    ? (error.message.includes("duplicate") ? "أرسلت دعوة اليوم خلاص." : "خطأ: " + arErr(error.message))
    : "انرسلت الدعوة ✅";
  loadAll();
});


// ---------- إشعارات Push ----------
const urlB64ToUint8 = b64 => {
  const pad = "=".repeat((4 - b64.length % 4) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};
async function enablePush() {
  const msg = $("pushMsg");
  try {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      msg.textContent = "جهازك/متصفحك ما يدعم الإشعارات. على الآيفون: أضف «صمله» للشاشة الرئيسية وافتحها منها.";
      return;
    }
    if (!cfg.VAPID_PUBLIC_KEY) { msg.textContent = "الإشعارات غير مهيأة بعد."; return; }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { msg.textContent = "ما فعّلت الإشعارات. اسمح بها من إعدادات الجهاز."; return; }
    const reg = await navigator.serviceWorker.register("sw.js");
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlB64ToUint8(cfg.VAPID_PUBLIC_KEY)
    });
    const json = sub.toJSON();
    const { error } = await sb.from("push_subscriptions").upsert(
      { user_id: me.id, endpoint: json.endpoint, subscription: json, updated_at: new Date().toISOString() },
      { onConflict: "endpoint" });
    msg.textContent = error ? "خطأ: " + arErr(error.message) : "فعّلت الإشعارات ✅ بتوصلك دعوات صاحبك.";
    if (!error) $("pushBtn").textContent = "🔔 الإشعارات مفعّلة";
  } catch (e) {
    msg.textContent = "ما قدرت أفعّل الإشعارات: " + e.message;
  }
}
if ($("pushBtn")) $("pushBtn").addEventListener("click", enablePush);

// ---------- التحدي ----------
function renderChallenge() {
  const t = todayStr();
  const myCheckin = data.checkins.find(c=>c.user_id===me.id && c.checkin_date===t);
  const partnerCheckin = partner && data.checkins.find(c=>c.user_id===partner.id && c.checkin_date===t);
  $("checkinBox").innerHTML =
    (myCheckin ? `<p>✅ أكّدت حضورك اليوم.${myCheckin.photo_data?`<img class="photo" src="${myCheckin.photo_data}">`:""}</p>`
               : `<p class="muted">ما أكّدت حضورك اليوم بعد (+10 نقاط).</p>`) +
    (partner ? `<p>${esc(partner.display_name)}: ${partnerCheckin ? "حضر اليوم ✅" : "ما حضر بعد"}</p>` : "");

  const stepBar = (label, uid) => {
    const s = data.steps.find(x=>x.user_id===uid && x.log_date===t);
    const n = s?.steps ?? 0;
    return `<p>${esc(label)}: <strong>${n.toLocaleString("ar")}</strong> / 10,000 خطوة</p>
      <div class="progress"><div style="width:${Math.min(100,n/100)}%"></div></div>
      ${s?.proof_photo ? `<img class="photo" src="${s.proof_photo}">` : ""}`;
  };
  $("stepsBox").innerHTML = stepBar(myProfile.display_name, me.id)
    + (partner ? stepBar(partner.display_name, partner.id) : "");

  $("broughtBox").innerHTML = ITEMS.map(item => {
    const mine = data.brought.find(b=>b.user_id===me.id && b.item_type===item.key && b.brought_date===t);
    const theirs = partner && data.brought.find(b=>b.user_id===partner.id && b.item_type===item.key && b.brought_date===t);
    return `<div class="brought-item"><div class="icon">${item.icon}</div><strong>${item.name}</strong>
      ${mine ? `<p>✅ أنت جبتها (+1)</p><button class="btn small" data-undo="${mine.id}">تراجع</button>`
        : theirs ? `<p>${esc(partner.display_name)} جابها (+1 له)</p>`
        : `<button class="btn primary" data-bring="${item.key}">أنا أجيبها</button>`}
    </div>`;
  }).join("");
  document.querySelectorAll("[data-bring]").forEach(b => b.onclick = async () => {
    const { error } = await sb.from("brought_items")
      .insert({ user_id:me.id, item_type:b.dataset.bring, brought_date:todayStr() });
    $("challengeMsg").textContent = error ? "خطأ: " + arErr(error.message) : "انحسبت لك نقطة ✅";
    loadAll();
  });
  document.querySelectorAll("[data-undo]").forEach(b => b.onclick = async () => {
    await sb.from("brought_items").delete().eq("id", b.dataset.undo); loadAll();
  });
}

async function saveCheckin(photoData) {
  const { error } = await sb.from("checkins")
    .upsert({ user_id:me.id, checkin_date:todayStr(), photo_data:photoData }, { onConflict:"user_id,checkin_date" });
  $("challengeMsg").textContent = error ? "خطأ: " + arErr(error.message) : "تم تأكيد الحضور +10 ✅";
  loadAll();
}
let camStream = null;
$("camStartBtn").addEventListener("click", async () => {
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:"environment" } });
    $("camVideo").srcObject = camStream;
    $("camVideo").classList.remove("hidden");
    $("camShotBtn").classList.remove("hidden");
  } catch { $("challengeMsg").textContent = "ما قدرت أفتح الكاميرا، استخدم زر التصوير من الجوال."; }
});
$("camShotBtn").addEventListener("click", async () => {
  const v = $("camVideo"), c = document.createElement("canvas");
  c.width = v.videoWidth; c.height = v.videoHeight;
  c.getContext("2d").drawImage(v, 0, 0);
  camStream?.getTracks().forEach(t=>t.stop());
  $("camVideo").classList.add("hidden"); $("camShotBtn").classList.add("hidden");
  saveCheckin(await compressImage(c));
});
$("checkinFile").addEventListener("change", async e => {
  if (e.target.files[0]) saveCheckin(await compressImage(e.target.files[0]));
});
$("stepsForm").addEventListener("submit", async e => {
  e.preventDefault();
  const proof = $("stepsProof").files[0] ? await compressImage($("stepsProof").files[0]) : null;
  const row = { user_id:me.id, log_date:todayStr(), steps:Number($("stepsInput").value) };
  if (proof) row.proof_photo = proof;
  const { error } = await sb.from("step_logs").upsert(row, { onConflict:"user_id,log_date" });
  $("challengeMsg").textContent = error ? "خطأ: " + arErr(error.message) : "انحفظت خطواتك ✅";
  loadAll();
});

// ---------- الجدول ----------
function renderSchedule() {
  const wd = new Date().getDay();
  $("scheduleBox").innerHTML = DAYS.map((d,i) =>
    `<div class="schedule-row ${i===wd?"today":""}"><span>${d}${i===wd?" (اليوم)":""}</span>
     <input id="sched-${i}" value="${esc(workoutOf(data.schedule,i))}"></div>`).join("");
}
$("saveScheduleBtn").addEventListener("click", async () => {
  const rows = DAYS.map((_,i) => ({ user_id:me.id, weekday:i, workout:$("sched-"+i).value.trim() || "راحة" }));
  const { error } = await sb.from("weekly_schedule").upsert(rows, { onConflict:"user_id,weekday" });
  alert(error ? "خطأ: " + arErr(error.message) : "انحفظ الجدول ✅");
  loadAll();
});

// ---------- القياسات ----------
function renderMeasures() {
  const table = (label, rows) => rows.length
    ? `<h3>${esc(label)}</h3><table><tr><th>التاريخ</th><th>الوزن</th><th>الطول</th><th>الدهون</th></tr>
       ${rows.map(m=>`<tr><td>${m.measured_at}</td><td>${m.weight_kg??"—"}</td><td>${m.height_cm??"—"}</td><td>${m.body_fat_pct??"—"}%</td></tr>`).join("")}</table>`
    : `<p class="muted">${esc(label)}: ما سجّل قياسات بعد.</p>`;
  $("measureBox").innerHTML = table(myProfile.display_name, data.measures)
    + (partner ? table(partner.display_name, data.partnerMeasures) : "");
  $("mDate").value = todayStr();
}
$("measureForm").addEventListener("submit", async e => {
  e.preventDefault();
  const num = id => $(id).value === "" ? null : Number($(id).value);
  const { error } = await sb.from("body_measurements").insert({
    user_id:me.id, measured_at:$("mDate").value,
    weight_kg:num("mWeight"), height_cm:num("mHeight"), body_fat_pct:num("mFat")
  });
  if (error) alert("خطأ: " + arErr(error.message));
  loadAll();
});

function renderAll() { renderCompare(); renderToday(); renderChallenge(); renderSchedule(); renderMeasures(); }
