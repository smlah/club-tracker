"use strict";

function arErr(m){m=String(m||"");
 const sec=m.match(/after (\d+) seconds?/);
 if(m.includes("only request this after")) return "انتظر "+(sec?sec[1]:"")+" ثانية ثم حاول مرة ثانية.";
 if(m.includes("Invalid login credentials")) return "الإيميل أو كلمة المرور غلط.";
 if(m.includes("Email not confirmed")) return "أكّد بريدك أول من الرابط اللي وصلك.";
 if(m.includes("already registered")||m.includes("already been registered")) return "هذا الإيميل مسجل من قبل، سجّل دخول.";
 if(m.includes("Password should be")) return "كلمة المرور قصيرة، خلها ٦ أحرف أو أكثر.";
 if(m.includes("rate limit")||m.includes("Too many")) return "محاولات كثيرة، انتظر شوي وحاول.";
 if(m.includes("partner limit")) return "وصل حد ٤ شركاء.";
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

let me = null, myProfile = null, partners = [], partnerships = [], allPartnerships = [], pendingProfiles = {};
const MAX_PARTNERS = 4;
const members = () => [myProfile, ...partners].filter(Boolean);
let data = { schedule:[], invites:[], checkins:[], steps:[], brought:[], measures:[] };

if (!configured) $("setupNotice").classList.remove("hidden");


// ---------- التبويبات ----------
document.querySelectorAll("#bottomNav [data-tab]").forEach(b => b.onclick = () => {
  document.querySelectorAll("#bottomNav [data-tab]").forEach(x=>x.classList.toggle("active", x===b));
  document.querySelectorAll(".tab-page").forEach(pg=>pg.classList.toggle("hidden", pg.dataset.page!==b.dataset.tab));
  window.scrollTo(0,0);
});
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

const validUsername = u => /^[A-Za-z0-9_]{3,20}$/.test(u||"");
const nameWithUser = prof => prof ? (prof.display_name + (prof.username ? ` <span dir="ltr">@${esc(prof.username)}</span>` : "")) : "";
// ---------- المصادقة ----------
$("authForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!sb) return ($("authMsg").textContent = "أعدّ Supabase أولًا (شوف README).");
  const { error } = await sb.auth.signInWithPassword({ email:$("authEmail").value.trim(), password:$("authPassword").value });
  $("authMsg").textContent = error ? "خطأ: " + arErr(error.message) : "";
});
$("signupBtn").addEventListener("click", async () => {
  if (!sb) return ($("authMsg").textContent = "أعدّ Supabase أولًا (شوف README).");
  const username = $("authUsername").value.trim().replace(/^@/, "");
  if (!validUsername(username)) return ($("authMsg").textContent = "اكتب يوزر صحيح: إنجليزي/أرقام/شرطة سفلية، ٣-٢٠ حرف.");
  const name = $("authName").value.trim() || username;
  const { data:d, error } = await sb.auth.signUp({
    email:$("authEmail").value.trim(), password:$("authPassword").value,
    options:{ data:{ display_name:name, username } }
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
$("accountBtn").addEventListener("click",()=>$("accountPanel").classList.toggle("hidden"));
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
  $("bottomNav").classList.remove("hidden");
  $("userBox").classList.remove("hidden");
  await loadAll();
}

async function loadAll() {
  const { data:prof } = await sb.from("profiles").select("*").eq("id", me.id).single();
  myProfile = prof;
  $("userName").innerHTML = "👤 " + (prof ? nameWithUser(prof) : esc(me.email)); renderUsernameBox();
  $("myCode").textContent = prof?.invite_code || "—";

  const { data:parts } = await sb.from("partnerships").select("*")
    .or(`requester_id.eq.${me.id},partner_id.eq.${me.id}`).order("created_at", { ascending:false });
  allPartnerships = parts || [];
  partnerships = allPartnerships.filter(p => p.status === "accepted").slice(0, MAX_PARTNERS);
  const otherId = p => p.requester_id === me.id ? p.partner_id : p.requester_id;
  const partnerIds = partnerships.map(otherId);
  const pendingIds = allPartnerships.filter(p=>p.status==="pending").map(otherId);
  const profIds = [...new Set([...partnerIds, ...pendingIds])];
  let profMap = {};
  if (profIds.length) {
    const { data:pps } = await sb.from("profiles").select("*").in("id", profIds);
    profMap = Object.fromEntries((pps||[]).map(x=>[x.id,x]));
  }
  partners = partnerIds.map(id=>profMap[id]).filter(Boolean);
  pendingProfiles = profMap;
  renderPartner(allPartnerships);

  const ids = [me.id, ...partners.map(x=>x.id)];
  const [sched, invites, checkins, steps, brought, measures] = await Promise.all([
    sb.from("weekly_schedule").select("*").in("user_id", ids),
    sb.from("gym_invites").select("*").order("created_at", { ascending:false }).limit(20),
    sb.from("checkins").select("*").in("user_id", ids),
    sb.from("step_logs").select("*").in("user_id", ids),
    sb.from("brought_items").select("*").in("user_id", ids),
    sb.from("body_measurements").select("*").in("user_id", ids).order("measured_at", { ascending:false })
  ]);
  data.schedule = (sched.data||[]).filter(r=>r.user_id===me.id);
  data.invites = invites.data || [];
  data.checkins = checkins.data || [];
  data.steps = steps.data || [];
  data.brought = brought.data || [];
  data.measures = measures.data||[];
  renderAll();
}

function renderUsernameBox(){
  const box=$("usernameBox"); if(!box||!myProfile) return;
  if(myProfile.username){ box.innerHTML=`<p>يوزرك: <strong dir="ltr">@${esc(myProfile.username)}</strong></p>`; return; }
  box.innerHTML=`<form id="usernameForm" class="row"><input id="usernameInput" type="text" dir="ltr" placeholder="اختر يوزرك username" pattern="[A-Za-z0-9_]{3,20}" required><button class="btn primary" type="submit">احفظ اليوزر</button></form><p id="usernameMsg" class="msg"></p>`;
  $("usernameForm").addEventListener("submit", async e=>{
    e.preventDefault();
    const username=$("usernameInput").value.trim().replace(/^@/,"");
    if(!validUsername(username)) return ($("usernameMsg").textContent="يوزر غير صحيح: إنجليزي/أرقام/شرطة سفلية، ٣-٢٠ حرف.");
    const {error}=await sb.from("profiles").update({username}).eq("id",me.id);
    if(error){ $("usernameMsg").textContent = /duplicate|unique/i.test(error.message) ? "هذا اليوزر مأخوذ، اختر غيره." : "خطأ: "+arErr(error.message); return; }
    myProfile.username=username; renderUsernameBox(); loadAll();
  });
}
// ---------- الشركاء (إلى ٤) ----------
function renderPartner(parts) {
  $("partnerCount").textContent = `(${partners.length}/${MAX_PARTNERS})`;
  $("partnerInfo").innerHTML = partners.length
    ? partners.map(pt => {
        const rel = partnerships.find(x=>x.requester_id===pt.id||x.partner_id===pt.id);
        return `<p>✅ <strong>${nameWithUser(pt)}</strong>
          <button class="btn small" data-unlink="${rel?.id}">فك الربط</button></p>`;
      }).join("")
    : `<p class="muted">ما ربطت أصحابك بعد. عطهم كود الدعوة حقك أو ابحث عنهم تحت (إلى ${MAX_PARTNERS} شركاء).</p>`;
  document.querySelectorAll("[data-unlink]").forEach(b => b.onclick = async () => {
    if (!confirm("تفك الربط؟")) return;
    await sb.from("partnerships").delete().eq("id", b.dataset.unlink); loadAll();
  });
  const full = partners.length >= MAX_PARTNERS;
  $("partnerAddBtn").disabled = full;
  $("partnerSearch").disabled = full;
  if (full) $("partnerMsg").textContent = `وصلت حد ${MAX_PARTNERS} شركاء.`;
  const pending = parts.filter(p => p.status === "pending");
  $("partnerRequests").innerHTML = pending.length
    ? "<h3>طلبات ربط</h3>" + pending.map(p => {
        const incoming = p.partner_id === me.id;
        const other = pendingProfiles[incoming ? p.requester_id : p.partner_id];
        const who = other ? nameWithUser(other) : "شخص";
        return `<p>${incoming ? `وصلك طلب ربط من <strong>${who}</strong>` : `طلبك إلى <strong>${who}</strong> بانتظار القبول`}
          ${incoming ? `<button class="btn small primary" data-accept="${p.id}">قبول</button>
                        <button class="btn small" data-reject="${p.id}">رفض</button>` : ""}</p>`;
      }).join("")
    : "";
  document.querySelectorAll("[data-accept]").forEach(b => b.onclick = async () => {
    if (partners.length >= MAX_PARTNERS) { $("partnerMsg").textContent = `وصلت حد ${MAX_PARTNERS} شركاء.`; return; }
    const { error } = await sb.from("partnerships").update({ status:"accepted" }).eq("id", b.dataset.accept);
    if (error) $("partnerMsg").textContent = "خطأ: " + arErr(error.message);
    loadAll();
  });
  document.querySelectorAll("[data-reject]").forEach(b => b.onclick = async () => {
    await sb.from("partnerships").update({ status:"rejected" }).eq("id", b.dataset.reject); loadAll();
  });
}
$("copyCodeBtn").addEventListener("click", () => {
  navigator.clipboard?.writeText(myProfile?.invite_code || "");
  $("partnerMsg").textContent = "اننسخ الكود ✅ عطه أصحابك.";
});
$("partnerForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (partners.length >= MAX_PARTNERS) return ($("partnerMsg").textContent = `وصلت حد ${MAX_PARTNERS} شركاء.`);
  const q = $("partnerSearch").value.trim();
  const { data:found } = await sb.from("profiles").select("*")
    .or(`invite_code.eq.${q.toUpperCase()},email.eq.${q},display_name.eq.${q},username.eq.${q.replace(/^@/, "")}`).neq("id", me.id).limit(1);
  if (!found?.length) return ($("partnerMsg").textContent = "ما لقيت شخص بهاليوزر/الكود/الإيميل/الاسم. تأكد إنه سجّل حساب.");
  const existing = allPartnerships.find(x=>x.requester_id===found[0].id||x.partner_id===found[0].id);
  if (existing && existing.status !== "rejected")
    return ($("partnerMsg").textContent = existing.status==="accepted" ? "هذا شريكك أصلًا ✅" : "فيه طلب ربط معلق معه.");
  if (existing) await sb.from("partnerships").delete().eq("id", existing.id);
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
  const all = members(); if (all.length < 2) return 0;
  const sets = all.map(m=>new Set(data.checkins.filter(c=>c.user_id===m.id).map(c=>c.checkin_date)));
  let streak=0; const d=new Date(); const fmt=x=>x.toISOString().slice(0,10);
  if(!sets.every(x=>x.has(fmt(d)))) d.setDate(d.getDate()-1);
  while(sets.every(x=>x.has(fmt(d)))){streak++; d.setDate(d.getDate()-1);}
  return streak;
}
function renderCompare() {
  const ranked = members().map(m=>({ prof:m, pts:pointsFor(m.id), streak:streakFor(m.id) }))
    .sort((a,b)=>b.pts.total-a.pts.total);
  const streakLines = `🔥 ستريككم سوا: ${jointStreak()} يوم<br>` +
    ranked.map(r=>`🔥 ${esc(r.prof.display_name)}: ${r.streak} يوم`).join(" — ");
  if (!partners.length) {
    $("bannerText").textContent = "اربط أصحابك عشان يبدأ التحدي 💪";
    $("bannerScore").innerHTML = `${streakLines}<br>${esc(myProfile.display_name)}: ${ranked[0].pts.total} نقطة`;
    $("compareBox").innerHTML = `<p class="muted">نقاطك الحين ${ranked[0].pts.total}. اربط أصحابك (إلى ${MAX_PARTNERS}) وتظهر المقارنة هنا.</p>`;
    return;
  }
  const top = ranked[0], second = ranked[1];
  $("bannerText").textContent = top.pts.total === second.pts.total
    ? "متعادلين في الصدارة 🤝 من يكسّر التعادل؟"
    : `${top.prof.display_name} أرجل من الكل 🔥`;
  $("bannerScore").innerHTML = `${streakLines}<br>` +
    ranked.map(r=>`${esc(r.prof.display_name)} ${r.pts.total}`).join(" — ");
  const todaySteps = uid => data.steps.find(x=>x.user_id===uid && x.log_date===todayStr())?.steps ?? 0;
  const row = (label, fn) => `<tr><td>${label}</td>${ranked.map(r=>`<td>${fn(r)}</td>`).join("")}</tr>`;
  $("compareBox").innerHTML = `<table>
    <tr><th>الترتيب</th>${ranked.map((r,i)=>`<th>${i+1}. ${nameWithUser(r.prof)}</th>`).join("")}</tr>
    ${row("المجموع", r=>r.pts.total)}
    ${row("حضور (نقاط)", r=>r.pts.checkinPts)}
    ${row("خطوات (نقاط)", r=>r.pts.stepPts)}
    ${row("خطوات اليوم", r=>todaySteps(r.prof.id).toLocaleString("ar"))}
    ${row("أشياء جابها", r=>r.pts.broughtPts)}
    ${row("🔥 الستريك (أيام)", r=>r.streak)}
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
  $("inviteBtn").disabled = !partners.length;
  $("inviteBtn").textContent = partners.length
    ? "موعد النادي اليوم — ارسل دعوة"
    : "اربط أصحابك أولًا عشان ترسل دعوة";
  $("inviteTargets").innerHTML = partners.length
    ? `<p class="muted small">الدعوة تروح لـ:</p>` + partners.map(pt =>
        `<label class="invite-target"><input type="checkbox" data-invite-target="${pt.id}" checked> ${nameWithUser(pt)}</label>`).join("")
    : "";
  const nameOf = id => id===me.id ? "أنت" : (partners.find(x=>x.id===id)?.display_name || "صاحبك");
  const statusPill = st => st==="accepted" ? '<span class="pill ok">مقبولة</span>'
    : st==="rejected" ? '<span class="pill no">مرفوضة</span>' : '<span class="pill wait">معلقة</span>';
  $("invitesList").innerHTML = data.invites.length
    ? "<h3>الدعوات</h3>" + data.invites.map(inv => {
        const mine = inv.sender_id === me.id;
        return `<p>${mine ? `أرسلت دعوة إلى ${esc(nameOf(inv.receiver_id))}` : `وصلك دعوة من ${esc(nameOf(inv.sender_id))}`} — ${esc(inv.workout||"تمرين")} (${inv.invite_date}) ${statusPill(inv.status)}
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
  const targets = [...document.querySelectorAll("[data-invite-target]:checked")].map(x=>x.dataset.inviteTarget);
  if (!targets.length) return ($("inviteMsg").textContent = "اختر واحد على الأقل.");
  let sent = 0, dup = 0, failed = 0;
  for (const rid of targets) {
    const { data:inv, error } = await sb.from("gym_invites").insert({
      sender_id:me.id, receiver_id:rid, invite_date:todayStr(),
      workout: workoutOf(data.schedule, new Date().getDay())
    }).select("id").single();
    if (error) { error.message.includes("duplicate") ? dup++ : failed++; continue; }
    sent++;
    if (inv) sb.functions.invoke("send-invite-push", { body:{ invite_id: inv.id } }).catch(()=>{});
  }
  $("inviteMsg").textContent =
    (sent ? `انرسلت الدعوة إلى ${sent} ✅ ` : "") +
    (dup ? `(${dup} أرسلت لهم اليوم خلاص) ` : "") +
    (failed ? `(${failed} فشلت)` : "");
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
    msg.textContent = error ? "خطأ: " + arErr(error.message) : "فعّلت الإشعارات ✅ بتوصلك دعوات أصحابك.";
    if (!error) $("pushBtn").textContent = "🔔 الإشعارات مفعّلة";
  } catch (e) {
    msg.textContent = "ما قدرت أفعّل الإشعارات: " + e.message;
  }
}
if ($("pushBtn")) $("pushBtn").addEventListener("click", enablePush);

// ---------- التحدي ----------
function renderChallenge() {
  const t = todayStr();
  $("checkinBox").innerHTML = members().map(m => {
    const c = data.checkins.find(x=>x.user_id===m.id && x.checkin_date===t);
    const who = m.id===me.id ? "أنت" : esc(m.display_name);
    return `<p>${c ? "✅" : "⏳"} ${who}: ${c ? "حضر اليوم" : "ما حضر بعد"}${m.id===me.id && !c ? " (+10 نقاط)" : ""}${c?.photo_data && m.id===me.id ? `<img class="photo" src="${c.photo_data}">` : ""}</p>`;
  }).join("");

  const stepBar = m => {
    const st = data.steps.find(x=>x.user_id===m.id && x.log_date===t);
    const n = st?.steps ?? 0;
    return `<p>${esc(m.display_name)}: <strong>${n.toLocaleString("ar")}</strong> / 10,000 خطوة</p>
      <div class="progress"><div style="width:${Math.min(100,n/100)}%"></div></div>
      ${st?.proof_photo && m.id===me.id ? `<img class="photo" src="${st.proof_photo}">` : ""}`;
  };
  $("stepsBox").innerHTML = members().map(stepBar).join("");

  $("broughtBox").innerHTML = ITEMS.map(item => {
    const todays = data.brought.filter(b=>b.item_type===item.key && b.brought_date===t);
    const mine = todays.find(b=>b.user_id===me.id);
    const bringer = todays[0];
    const bringerProf = bringer && members().find(m=>m.id===bringer.user_id);
    return `<div class="brought-item"><div class="icon">${item.icon}</div><strong>${item.name}</strong>
      ${mine ? `<p>✅ أنت جبتها (+1)</p><button class="btn small" data-undo="${mine.id}">تراجع</button>`
        : bringer ? `<p>${esc(bringerProf?.display_name || "واحد من المجموعة")} جابها (+1 له)</p>`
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


// ---------- التحقق من صورة النادي (CLIP داخل المتصفح) ----------
// يتحمل الموديل كسولًا عند أول صورة حضور فقط، ويُخزَّن في كاش المتصفح بعدها.
let gymClassifierPromise = null;
const GYM_LABELS = [
  "a gym interior with exercise equipment and weight machines",
  "a person working out with dumbbells or barbells in a gym",
  "a fitness center with treadmills and workout benches"
];
const NOT_GYM_LABELS = [
  "a living room or bedroom at home",
  "an office with desks and computers",
  "a street or road outdoors",
  "food on a table",
  "a car interior"
];
function gymProgress(msg, pct) {
  const box = $("gymCheckBox");
  if (box) box.classList.remove("hidden");
  if ($("gymCheckMsg")) $("gymCheckMsg").textContent = msg;
  if ($("gymCheckBar") && pct != null) $("gymCheckBar").style.width = Math.min(100, Math.max(0, pct)) + "%";
}
async function loadGymClassifier() {
  if (!gymClassifierPromise) {
    gymClassifierPromise = (async () => {
      gymProgress("🤖 أول مرة: جاري تحميل موديل التحقق من الصورة (قد ياخذ وقت حسب النت)…", 5);
      const { pipeline, env } = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2/dist/transformers.min.js");
      env.allowLocalModels = false;
      return pipeline("zero-shot-image-classification", "Xenova/clip-vit-base-patch32", {
        dtype: "q8",
        progress_callback: (pr) => {
          if (pr.status === "progress" && pr.total) {
            gymProgress("🤖 تحميل موديل التحقق… " + Math.round(pr.loaded / pr.total * 100) + "%", pr.loaded / pr.total * 100);
          }
        }
      });
    })();
    gymClassifierPromise.catch(() => { gymClassifierPromise = null; });
  }
  return gymClassifierPromise;
}
// يرجع {ok, verified, score} — ok=false يعني الصورة مرفوضة (مو نادي)
async function verifyGymPhoto(photoData) {
  try {
    const classifier = await loadGymClassifier();
    gymProgress("🤖 جاري تحليل الصورة والتأكد إنها داخل نادي…", 100);
    const out = await classifier(photoData, [...GYM_LABELS, ...NOT_GYM_LABELS]);
    const gymScore = out.filter(r => GYM_LABELS.includes(r.label)).reduce((sum, r) => sum + r.score, 0);
    return { ok: gymScore >= 0.45, verified: true, score: gymScore };
  } catch (e) {
    // فشل التحميل/التحليل لا يكسر التطبيق: يُسمح بالحضور ويُسجَّل غير متحقق
    return { ok: true, verified: false, score: null };
  }
}

async function saveCheckin(photoData) {
  const v = await verifyGymPhoto(photoData);
  if (!v.ok) {
    gymProgress("❌ الصورة ما تبين إنها داخل نادي. صوّر الأجهزة أو مكان التمرين وحاول مرة ثانية، ما انحسب الحضور.", 0);
    $("challengeMsg").textContent = "ما انحسب الحضور: الصورة غير مقبولة كنادي.";
    return;
  }
  const row = { user_id:me.id, checkin_date:todayStr(), photo_data:photoData, gym_verified:v.verified, gym_score:v.score };
  let { error } = await sb.from("checkins").upsert(row, { onConflict:"user_id,checkin_date" });
  if (error && /gym_verified|gym_score|column/.test(error.message || "")) {
    // أعمدة التحقق لسا ما انضافت في قاعدة البيانات: احفظ بدونها
    delete row.gym_verified; delete row.gym_score;
    ({ error } = await sb.from("checkins").upsert(row, { onConflict:"user_id,checkin_date" }));
  }
  if (!error) gymProgress(v.verified ? "✅ تم التحقق: الصورة داخل نادي." : "⚠️ ما قدرنا نتحقق من الصورة (مشكلة تحميل/نت)، انحسب حضورك وسُجِّل غير متحقق.", 100);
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
  const table = m => {
    const rows = data.measures.filter(x=>x.user_id===m.id);
    return rows.length
      ? `<h3>${nameWithUser(m)}</h3><table><tr><th>التاريخ</th><th>الوزن</th><th>الطول</th><th>الدهون</th></tr>
         ${rows.map(x=>`<tr><td>${x.measured_at}</td><td>${x.weight_kg??"—"}</td><td>${x.height_cm??"—"}</td><td>${x.body_fat_pct??"—"}%</td></tr>`).join("")}</table>`
      : `<p class="muted">${esc(m.display_name)}: ما سجّل قياسات بعد.</p>`;
  };
  $("measureBox").innerHTML = members().map(table).join("");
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
