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
const DEFAULT_DEVICES = [
  ["بنش برس جهاز","صدر علوي","فراشة","تراي كيبل","تراي جهاز"],
  ["سحب علوي","تجديف جهاز","سحب أرضي","باي كيبل","باي دمبل"],
  ["كتف جهاز","رفرفة جانبي","كتف خلفي","بطن جهاز"],
  ["بنش برس","فراشة","سحب علوي","تجديف جهاز"],
  ["ليق برس","تمديد أرجل","ثني أرجل","سمانة جهاز","باي وتراي كيبل"],
  [], []
];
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
let data = { schedule:[], invites:[], checkins:[], steps:[], brought:[], measures:[], weights:[], weightsError:null, nutritionGoals:[], nutritionLogs:[], nutritionError:null };


// ---------- مقدمة أول مرة ----------
const ONBOARDING_SLIDES = [
  {icon:"🏋️", title:"أهلًا في صمله", text:"تحدي النادي مع أصحابك. مين الأثبت ومين «أرجل»؟ النقاط والستريك يحسمونها."},
  {icon:"👥", title:"اربط أصحابك إلى ٤", text:"ابحث بيوزر صاحبك أو كود الدعوة وارسل طلب ربط. تقدر تتحدى إلى ٤ شركاء وتشوفون ترتيب بعض."},
  {icon:"📷", title:"حضور بصورة", text:"أكّد حضورك بصورة مباشرة من النادي (+10 نقاط)، والذكاء الاصطناعي يتحقق إن الصورة داخل نادي فعلًا."},
  {icon:"👟", title:"خطوات ١٠ آلاف", text:"هدفك ١٠٬٠٠٠ خطوة يوميًا. سجّل خطواتك مع سكرين شوت صحتي أو ساعتك، والذكاء يتحقق من الصورة قبل النقاط."},
  {icon:"🔥", title:"الستريك", text:"ستريكك الفردي: أيام حضورك المتتالية، ويزيد كل يوم تحضر فيه.\nستريككم سوا: يزيد بس إذا الكل حضروا بنفس اليوم وقبلوا دعوة اليوم — المرسِل محسوب، والمستقبِل لازم يقبل. غاب واحد أو ما قبل الدعوة؟ ينكسر الستريك المشترك."},
  {icon:"💪", title:"أوزان الأجهزة", text:"سجّل وزنك لكل جهاز في «جدولي»، وبجنب كل جهاز يظهر «فلان أقوى» حسب أعلى وزن مسجل بينكم."},
  {icon:"🍗", title:"إقفال الاحتياج", text:"احسب بروتينك وسعراتك في الحاسبة، وسجّل أكلك يوميًا. تقفّل بروتينك وسعراتك وكاربك وتاخذ +2 عن كل إقفال."},
  {icon:"🔔", title:"عشان توصلك دعوة صاحبك فعّل الإشعارات", text:"فعّلها من الشريط الصغير فوق صفحة الرئيسية، وكذا توصلك دعوة التمرين والتذكير اليومي كإشعار.\nآيفون: ثبّت صمله على الشاشة الرئيسية أول، وافتحه من الأيقونة، بعدين فعّل الإشعارات."},
  {icon:"📱", title:"ثبّت صمله على شاشتك", text:"آيفون: افتح الرابط في سفاري ← زر المشاركة ← «إضافة إلى الشاشة الرئيسية».\nأندرويد: افتح الرابط في كروم ← القائمة ⋮ ← «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».\nكذا يصير عندك كتطبيق وتوصلك الإشعارات."}
];
let obIndex = 0;
function renderOnboarding(){
  const sl = ONBOARDING_SLIDES[obIndex];
  $("obIcon").textContent = sl.icon;
  $("obTitle").textContent = sl.title;
  $("obText").textContent = sl.text;
  $("obDots").innerHTML = ONBOARDING_SLIDES.map((_,i)=>`<span class="${i===obIndex?"active":""}"></span>`).join("");
  $("obNext").textContent = obIndex === ONBOARDING_SLIDES.length-1 ? "يلا نبدأ 💪" : "التالي";
  $("obSkip").style.visibility = obIndex === ONBOARDING_SLIDES.length-1 ? "hidden" : "visible";
}
function openOnboarding(){ obIndex = 0; renderOnboarding(); $("onboarding").classList.remove("hidden"); document.body.style.overflow="hidden"; }
function closeOnboarding(){
  try { localStorage.setItem("samlah_onboarding_seen","1"); } catch {}
  $("onboarding").classList.add("hidden"); document.body.style.overflow="";
}
$("obSkip")?.addEventListener("click", closeOnboarding);
$("obNext")?.addEventListener("click", () => {
  if (obIndex < ONBOARDING_SLIDES.length-1) { obIndex++; renderOnboarding(); }
  else closeOnboarding();
});
$("replayIntroBtn")?.addEventListener("click", openOnboarding);
$("helpBtn")?.addEventListener("click", openOnboarding);
try { if (!localStorage.getItem("samlah_onboarding_seen")) openOnboarding(); } catch {}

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
  updatePushBanner();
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
  const [sched, invites, checkins, steps, brought, measures, weights, nutGoals, nutLogs] = await Promise.all([
    sb.from("weekly_schedule").select("*").in("user_id", ids),
    sb.from("gym_invites").select("*").or(`sender_id.in.(${ids.join(",")}),receiver_id.in.(${ids.join(",")})`).order("created_at", { ascending:false }).limit(1000),
    sb.from("checkins").select("*").in("user_id", ids),
    sb.from("step_logs").select("*").in("user_id", ids),
    sb.from("brought_items").select("*").in("user_id", ids),
    sb.from("body_measurements").select("*").in("user_id", ids).order("measured_at", { ascending:false }),
    sb.from("exercise_weights").select("*").in("user_id", ids),
    sb.from("nutrition_goals").select("*").in("user_id", ids),
    sb.from("nutrition_logs").select("*").in("user_id", ids)
  ]);
  data.schedule = (sched.data||[]).filter(r=>r.user_id===me.id);
  data.invites = invites.data || [];
  data.checkins = checkins.data || [];
  data.steps = steps.data || [];
  data.brought = brought.data || [];
  data.measures = measures.data||[];
  data.weights = weights.data || [];
  data.weightsError = weights.error || null;
  data.nutritionGoals = nutGoals.data || [];
  data.nutritionLogs = nutLogs.data || [];
  data.nutritionError = nutGoals.error || nutLogs.error || null;
  await migrateLocalGoal();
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
// ---------- إقفال الاحتياج: بروتين/سعرات/كارب ----------
const NUTRITION_PTS = 2; // نقاط كل إقفال
const nutritionGoalOf = uid => data.nutritionGoals.find(g => g.user_id === uid) || null;
// حالة إقفال سجل يوم واحد مقابل هدفه (الهدف محفوظ مع السجل وقت التسجيل عشان تغيير الهدف لاحقًا ما يغيّر نقاط الأيام الماضية)
function nutritionStatus(log, goal) {
  if (!log) return null;
  const pt = Number(log.protein_target ?? goal?.protein_target) || 0;
  const ct = Number(log.calories_target ?? goal?.calories_target) || 0;
  const kt = Number(log.carbs_target ?? goal?.carbs_target) || 0;
  const within10 = (actual, target) => target > 0 && actual >= target * 0.9 && actual <= target * 1.1;
  const protein = pt > 0 && Number(log.protein_g) >= pt * 0.95;
  const calories = within10(Number(log.calories), ct);
  const carbs = within10(Number(log.carbs_g), kt);
  return { protein, calories, carbs,
           proteinTarget: pt, caloriesTarget: ct, carbsTarget: kt,
           pts: (protein + calories + carbs) * NUTRITION_PTS };
}
function nutritionPtsFor(uid) {
  const goal = nutritionGoalOf(uid);
  return data.nutritionLogs.filter(l => l.user_id === uid)
    .reduce((sum, l) => sum + (nutritionStatus(l, goal)?.pts || 0), 0);
}

function pointsFor(uid) {
  const checkinPts = data.checkins.filter(c=>c.user_id===uid).length * 10;
  const stepPts = data.steps.filter(s=>s.user_id===uid)
    .reduce((sum,s)=>sum + Math.min(10, Math.floor(s.steps/1000)), 0);
  const broughtPts = data.brought.filter(b=>b.user_id===uid).length;
  const nutritionPts = nutritionPtsFor(uid);
  return { checkinPts, stepPts, broughtPts, nutritionPts,
           total: checkinPts + stepPts + broughtPts + nutritionPts };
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
  const ids = new Set(all.map(m=>m.id));
  const attended = all.map(m=>new Set(data.checkins.filter(c=>c.user_id===m.id).map(c=>c.checkin_date)));
  // يوم الستريك المشترك: الكل حضروا + كل واحد قبل دعوة اليوم (المرسِل يعتبر مقبولًا له)
  const inviteOk = (uid, day) => data.invites.some(inv =>
    inv.invite_date === day && ids.has(inv.sender_id) && ids.has(inv.receiver_id) &&
    (inv.sender_id === uid || (inv.receiver_id === uid && inv.status === "accepted")));
  const qualifies = day => all.every((m,i)=> attended[i].has(day) && inviteOk(m.id, day));
  let streak=0; const d=new Date(); const fmt=x=>x.toISOString().slice(0,10);
  if(!qualifies(fmt(d))) d.setDate(d.getDate()-1);
  while(qualifies(fmt(d))){streak++; d.setDate(d.getDate()-1);}
  return streak;
}
function renderCompare() {
  const ranked = members().map(m=>({ prof:m, pts:pointsFor(m.id), streak:streakFor(m.id) }))
    .sort((a,b)=>b.pts.total-a.pts.total);
  const streakLines = `🔥 ستريككم سوا: ${jointStreak()} يوم<br><span class="muted small">يزيد بس إذا الكل حضروا وقبلوا دعوة اليوم (المرسِل محسوب)</span><br>` +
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
    ${row("🍗 إقفال الاحتياج (نقاط)", r=>r.pts.nutritionPts)}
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
    ? "<h3>الدعوات</h3>" + data.invites.slice(0,20).map(inv => {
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
async function enablePush(msgEl) {
  const msg = msgEl || $("pushMsg");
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
    if (!error) { $("pushBtn").textContent = "🔔 الإشعارات مفعّلة"; $("pushBanner")?.classList.add("hidden"); }
  } catch (e) {
    msg.textContent = "ما قدرت أفعّل الإشعارات: " + e.message;
  }
}
if ($("pushBtn")) $("pushBtn").addEventListener("click", () => enablePush());
if ($("pushBannerBtn")) $("pushBannerBtn").addEventListener("click", () => enablePush($("pushBannerMsg")));
async function updatePushBanner() {
  const banner = $("pushBanner"); if (!banner) return;
  try {
    let enabled = false;
    if ("Notification" in window && Notification.permission === "granted" && "serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      enabled = !!(reg && await reg.pushManager.getSubscription());
    }
    banner.classList.toggle("hidden", enabled);
    if (enabled && $("pushBtn")) $("pushBtn").textContent = "🔔 الإشعارات مفعّلة";
  } catch { banner.classList.remove("hidden"); }
}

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
    const badge = st?.steps_verified === true ? ' <span class="pill ok">🤖 متحقق</span>'
      : st?.steps_verified === false ? ' <span class="pill wait">⚠️ غير متحقق</span>' : "";
    return `<p>${esc(m.display_name)}: <strong>${n.toLocaleString("ar")}</strong> / 10,000 خطوة${badge}</p>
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
      ${mine ? `<p class="brought-status">✅ أنت جبتها (+1)</p><button class="btn small" data-undo="${mine.id}">تراجع</button>`
        : bringer ? `<p class="brought-status">${esc(bringerProf?.display_name || "واحد من المجموعة")} جابها (+1 له)</p>`
        : `<p class="brought-status muted">ما حد جابها</p><button class="btn primary small" data-bring="${item.key}">أنا أجيبها</button>`}
    </div>`;
  }).join("");
  document.querySelectorAll("[data-bring]").forEach(b => b.onclick = async () => {
    const { error } = await sb.from("brought_items")
      .insert({ user_id:me.id, item_type:b.dataset.bring, brought_date:todayStr() });
    $("broughtMsg").textContent = error ? "خطأ: " + arErr(error.message) : "انحسبت لك نقطة ✅";
    loadAll();
  });
  document.querySelectorAll("[data-undo]").forEach(b => b.onclick = async () => {
    await sb.from("brought_items").delete().eq("id", b.dataset.undo); loadAll();
  });
  renderNutrition();
}


// ---------- عرض إقفال الاحتياج وحفظه ----------
function renderNutrition() {
  const box = $("nutritionBox"); if (!box || !myProfile) return;
  const t = todayStr();
  const myGoal = nutritionGoalOf(me.id);
  const myLog = data.nutritionLogs.find(l => l.user_id === me.id && l.log_date === t);
  const btn = $("nutritionSaveBtn");
  if (data.nutritionError) {
    box.innerHTML = `<p class="msg">⚠️ جداول إقفال الاحتياج غير مهيأة بعد في قاعدة البيانات (schema-nutrition.sql).</p>`;
    if (btn) btn.disabled = true;
    return;
  }
  if (btn) btn.disabled = !myGoal;
  if (!myGoal) $("nutritionMsg").textContent = "احسب احتياجك أول في حاسبة «جدولي» عشان يصير عندك هدف تقفّله.";
  else if (myLog && !$("nutProtein").value) {
    $("nutProtein").value = myLog.protein_g; $("nutCalories").value = myLog.calories; $("nutCarbs").value = myLog.carbs_g;
  }
  const pill = (icon, name, closed, actual, target, unit) =>
    `<span class="pill ${closed ? "ok" : "no"}">${icon} ${name}: ${closed ? "قفّل ✅" : "ما قفّل"} (${actual}/${target}${unit})</span>`;
  box.innerHTML = members().map(m => {
    const goal = nutritionGoalOf(m.id);
    const log = data.nutritionLogs.find(l => l.user_id === m.id && l.log_date === t);
    const who = m.id === me.id ? "أنت" : esc(m.display_name);
    if (!goal && !log) return `<p>⏳ <strong>${who}</strong>: ما حدد هدفه بعد (من حاسبة جدولي).</p>`;
    if (!log) return `<p>⏳ <strong>${who}</strong>: ما سجّل أكله اليوم — هدفه بروتين ${goal.protein_target}غ · سعرات ${Number(goal.calories_target).toLocaleString("ar")} · كارب ${goal.carbs_target}غ.</p>`;
    const st = nutritionStatus(log, goal);
    return `<div class="nutrition-row"><strong>${who}</strong> <span class="pill ${st.pts ? "ok" : "wait"}">+${st.pts} نقاط اليوم</span>
      <div class="nutrition-pills">
        ${pill("🍗", "بروتين", st.protein, log.protein_g, st.proteinTarget, "غ")}
        ${pill("🔥", "سعرات", st.calories, Number(log.calories).toLocaleString("ar"), Number(st.caloriesTarget).toLocaleString("ar"), "")}
        ${pill("🍚", "كارب", st.carbs, log.carbs_g, st.carbsTarget, "غ")}
      </div></div>`;
  }).join("");
}
$("nutritionForm")?.addEventListener("submit", async e => {
  e.preventDefault();
  const goal = nutritionGoalOf(me.id);
  if (!goal) return ($("nutritionMsg").textContent = "احسب احتياجك أول في حاسبة «جدولي».");
  const row = { user_id: me.id, log_date: todayStr(),
    protein_g: Number($("nutProtein").value), calories: Number($("nutCalories").value),
    carbs_g: Number($("nutCarbs").value),
    protein_target: goal.protein_target, calories_target: goal.calories_target, carbs_target: goal.carbs_target,
    updated_at: new Date().toISOString() };
  const { error } = await sb.from("nutrition_logs").upsert(row, { onConflict: "user_id,log_date" });
  if (error) { $("nutritionMsg").textContent = "خطأ: " + arErr(error.message); return; }
  const st = nutritionStatus(row, goal);
  const closed = [st.protein && "بروتينك", st.calories && "سعراتك", st.carbs && "كاربك"].filter(Boolean);
  $("nutritionMsg").textContent = closed.length
    ? `قفّلت ${closed.join(" و")} ✅ +${st.pts} نقاط`
    : "انحفظ تسجيلك، بس ما قفّلت شي اليوم — قرّب من هدفك أكثر.";
  loadAll();
});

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
async function loadGymClassifier(progress = gymProgress) {
  if (!gymClassifierPromise) {
    gymClassifierPromise = (async () => {
      progress("🤖 أول مرة: جاري تحميل موديل التحقق من الصورة (قد ياخذ وقت حسب النت)…", 5);
      const { pipeline, env } = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2/dist/transformers.min.js");
      env.allowLocalModels = false;
      return pipeline("zero-shot-image-classification", "Xenova/clip-vit-base-patch32", {
        dtype: "q8",
        progress_callback: (pr) => {
          if (pr.status === "progress" && pr.total) {
            progress("🤖 تحميل موديل التحقق… " + Math.round(pr.loaded / pr.total * 100) + "%", pr.loaded / pr.total * 100);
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


// ---------- التحقق من صورة إثبات الخطوات (نفس CLIP) ----------
const STEPS_LABELS = [
  "a smartphone screenshot of a health or fitness app showing a step count",
  "a phone screen with activity rings and walking step statistics",
  "a fitness tracker app screenshot with numbers and a steps graph"
];
const NOT_STEPS_LABELS = [
  "a gym interior with exercise equipment",
  "a selfie of a person",
  "food on a table",
  "a street or nature photo outdoors",
  "a living room or bedroom at home"
];
function stepsProgress(msg, pct) {
  const box = $("stepsCheckBox");
  if (box) box.classList.remove("hidden");
  if ($("stepsCheckMsg")) $("stepsCheckMsg").textContent = msg;
  if ($("stepsCheckBar") && pct != null) $("stepsCheckBar").style.width = Math.min(100, Math.max(0, pct)) + "%";
}
// يرجع {ok, verified, score} — ok=false يعني الصورة مرفوضة (مو سكرين شوت خطوات)
async function verifyStepsPhoto(photoData) {
  try {
    const classifier = await loadGymClassifier(stepsProgress);
    stepsProgress("🤖 جاري تحليل صورة الإثبات والتأكد إنها سكرين شوت خطوات…", 100);
    const out = await classifier(photoData, [...STEPS_LABELS, ...NOT_STEPS_LABELS]);
    const stepsScore = out.filter(r => STEPS_LABELS.includes(r.label)).reduce((sum, r) => sum + r.score, 0);
    return { ok: stepsScore >= 0.45, verified: true, score: stepsScore };
  } catch (e) {
    // فشل التحميل/التحليل لا يكسر التطبيق: تُحفظ الخطوات وتُسجَّل غير متحققة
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
  if (!$("stepsProof").files[0]) {
    stepsProgress("❌ صورة الإثبات إجبارية: ارفع سكرين شوت خطواتك من صحتي أو ساعتك.", 0);
    $("challengeMsg").textContent = "ما انحسبت الخطوات: بدون صورة إثبات.";
    return;
  }
  const proof = await compressImage($("stepsProof").files[0]);
  const v = await verifyStepsPhoto(proof);
  if (!v.ok) {
    stepsProgress("❌ الصورة ما تبين إنها سكرين شوت تطبيق صحتي/خطوات. ارفع صورة واضحة لعدد خطواتك وحاول مرة ثانية، ما انحسبت الخطوات.", 0);
    $("challengeMsg").textContent = "ما انحسبت الخطوات: صورة الإثبات غير مقبولة.";
    return;
  }
  const row = { user_id:me.id, log_date:todayStr(), steps:Number($("stepsInput").value),
    proof_photo:proof, steps_verified:v.verified, steps_score:v.score };
  let { error } = await sb.from("step_logs").upsert(row, { onConflict:"user_id,log_date" });
  if (error && /steps_verified|steps_score|column/.test(error.message || "")) {
    // أعمدة التحقق لسا ما انضافت في قاعدة البيانات: احفظ بدونها
    delete row.steps_verified; delete row.steps_score;
    ({ error } = await sb.from("step_logs").upsert(row, { onConflict:"user_id,log_date" }));
  }
  if (!error) stepsProgress(v.verified ? "✅ تم التحقق: صورة الإثبات سكرين شوت خطوات."
    : "⚠️ ما قدرنا نتحقق من الصورة (مشكلة تحميل/نت)، انحسبت خطواتك وسُجِّلت غير متحققة.", 100);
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

// ---------- أوزان الأجهزة ومن الأقوى ----------
const customDevicesKey = () => "samlah_custom_devices_" + (me?.id || "");
function loadCustomDevices() {
  try { return JSON.parse(localStorage.getItem(customDevicesKey()) || "{}"); } catch { return {}; }
}
function saveCustomDevices(c) { try { localStorage.setItem(customDevicesKey(), JSON.stringify(c)); } catch {} }
function devicesForDay(wd) {
  const custom = loadCustomDevices();
  const hidden = new Set(custom["hidden_" + wd] || []);
  const list = [];
  const add = name => { if (name && !hidden.has(name) && !list.includes(name)) list.push(name); };
  (DEFAULT_DEVICES[wd] || []).forEach(add);
  (custom[wd] || []).forEach(add);
  // أجهزة أضافها أي واحد من المجموعة وسجّل وزنها تظهر للكل
  data.weights.filter(w => w.weekday === wd).forEach(w => add(w.device));
  return list;
}
function strongestFor(device) {
  const entries = members().map(m => {
    const w = data.weights.find(x => x.user_id === m.id && x.device === device);
    return w ? { prof:m, weight:Number(w.weight_kg) } : null;
  }).filter(Boolean);
  if (!entries.length) return { label:"ما سجّل أحد بعد", entries };
  const max = Math.max(...entries.map(e => e.weight));
  const top = entries.filter(e => e.weight === max);
  const label = top.length > 1
    ? `متعادلين 🤝 ${top.map(e=>esc(e.prof.display_name)).join(" و")} (${max} كجم)`
    : `${esc(top[0].prof.display_name)} أقوى 💪 (${max} كجم)`;
  return { label, entries };
}
function renderWeights() {
  const box = $("weightsBox"); if (!box || !myProfile) return;
  const wdToday = new Date().getDay();
  box.innerHTML = (data.weightsError
    ? `<p class="msg">⚠️ جدول الأوزان غير مهيأ بعد في قاعدة البيانات (schema-weights.sql).</p>` : "")
    + [wdToday, ...DAYS.map((_, wd) => wd).filter(wd => wd !== wdToday)].map(wd => {
      const d = DAYS[wd];
      const devices = devicesForDay(wd);
      if (!devices.length && wd >= 5) return "";
      const rows = devices.map(device => {
        const mine = data.weights.find(x => x.user_id === me.id && x.device === device);
        const strong = strongestFor(device);
        const perMember = members().map(m => {
          const w = data.weights.find(x => x.user_id === m.id && x.device === device);
          return `${esc(m.display_name)}: ${w ? Number(w.weight_kg) + " كجم" : "—"}`;
        }).join(" · ");
        return `<div class="device-row">
          <div class="device-head"><strong>${esc(device)}</strong>
            <span class="pill ok">${strong.label}</span></div>
          <div class="muted small">${perMember}</div>
          <div class="row">
            <input type="number" step="0.5" min="0" max="1000" placeholder="وزنك كجم"
              value="${mine ? Number(mine.weight_kg) : ""}" data-weight-input="${esc(device)}">
            <button class="btn small primary" data-weight-save="${esc(device)}" data-weekday="${wd}">احفظ وزني</button>
            <button class="btn small ghost" data-device-rename="${esc(device)}" data-weekday="${wd}" title="تعديل اسم الجهاز">✏️</button>
            <button class="btn small ghost" data-device-delete="${esc(device)}" data-weekday="${wd}" title="حذف الجهاز من قائمتك">🗑️</button>
          </div>
        </div>`;
      }).join("");
      const inner = `${rows || '<p class="muted small">ما فيه أجهزة لهذا اليوم.</p>'}
        <form class="row" data-add-device="${wd}">
          <input type="text" placeholder="أضف جهاز جديد لهذا اليوم" maxlength="60" required>
          <button class="btn small" type="submit">➕ أضف جهاز</button>
        </form>`;
      if (wd === wdToday)
        return `<div class="today-devices"><h3>🔥 اليوم ${d} — ${esc(workoutOf(data.schedule, wd))}</h3>${inner}</div>`;
      return `<details class="other-day"><summary>${d} — ${esc(workoutOf(data.schedule, wd))}</summary>${inner}</details>`;
    }).join("");

  box.querySelectorAll("[data-weight-save]").forEach(b => b.onclick = async () => {
    const device = b.dataset.weightSave;
    const input = box.querySelector(`[data-weight-input="${CSS.escape(device)}"]`);
    const weight = Number(input.value);
    if (!weight || weight <= 0) return ($("weightsMsg").textContent = "اكتب وزن صحيح بالكيلو.");
    const { error } = await sb.from("exercise_weights").upsert(
      { user_id:me.id, device, weekday:Number(b.dataset.weekday), weight_kg:weight, updated_at:new Date().toISOString() },
      { onConflict:"user_id,device" });
    $("weightsMsg").textContent = error ? "خطأ: " + arErr(error.message)
      : `انحفظ وزنك في ${device}: ${weight} كجم ✅`;
    loadAll();
  });
  box.querySelectorAll("[data-add-device]").forEach(f => f.addEventListener("submit", e => {
    e.preventDefault();
    const wd = f.dataset.addDevice, name = f.querySelector("input").value.trim();
    if (!name) return;
    const custom = loadCustomDevices();
    custom[wd] = [...new Set([...(custom[wd] || []), name])];
    custom["hidden_" + wd] = (custom["hidden_" + wd] || []).filter(x => x !== name);
    saveCustomDevices(custom);
    $("weightsMsg").textContent = `انضاف جهاز ${name} ✅ سجّل وزنك فيه ويظهر لشركائك.`;
    renderWeights();
  }));
  box.querySelectorAll("[data-device-rename]").forEach(b => b.onclick = async () => {
    const oldName = b.dataset.deviceRename, wd = b.dataset.weekday;
    const newName = (prompt("اسم الجهاز الجديد:", oldName) || "").trim();
    if (!newName || newName === oldName) return;
    const custom = loadCustomDevices();
    custom[wd] = [...new Set([...(custom[wd] || []).filter(x => x !== oldName), newName])];
    if ((DEFAULT_DEVICES[wd] || []).includes(oldName))
      custom["hidden_" + wd] = [...new Set([...(custom["hidden_" + wd] || []), oldName])];
    saveCustomDevices(custom);
    const mine = data.weights.find(x => x.user_id === me.id && x.device === oldName);
    if (mine) {
      const { error } = await sb.from("exercise_weights")
        .update({ device:newName, weekday:Number(wd), updated_at:new Date().toISOString() }).eq("id", mine.id);
      if (error) { $("weightsMsg").textContent = "خطأ: " + arErr(error.message); return; }
    }
    $("weightsMsg").textContent = `صار اسم الجهاز ${newName} ✅`;
    loadAll();
  });
  box.querySelectorAll("[data-device-delete]").forEach(b => b.onclick = async () => {
    const device = b.dataset.deviceDelete, wd = b.dataset.weekday;
    if (!confirm(`تحذف ${device} من قائمتك ووزنك المسجل فيه؟`)) return;
    const custom = loadCustomDevices();
    custom[wd] = (custom[wd] || []).filter(x => x !== device);
    if ((DEFAULT_DEVICES[wd] || []).includes(device))
      custom["hidden_" + wd] = [...new Set([...(custom["hidden_" + wd] || []), device])];
    saveCustomDevices(custom);
    const mine = data.weights.find(x => x.user_id === me.id && x.device === device);
    if (mine) await sb.from("exercise_weights").delete().eq("id", mine.id);
    loadAll();
  });
}



// ---------- حاسبة الاحتياج: بروتين وسعرات ----------
const calcKey = () => "samlah_nutrition_" + (me?.id || "");
let calcRestored = false;
const GOALS = {
  lose:     { name:"نزول وزن", delta:-500, proteinPerKg:2.2 },
  maintain: { name:"ثبات",     delta:0,    proteinPerKg:1.8 },
  gain:     { name:"رفع وزن",  delta:300,  proteinPerKg:2.0 }
};
function latestOwnMeasure() {
  // data.measures مرتبة من الأحدث للأقدم
  const mine = data.measures.filter(x => x.user_id === me?.id);
  return {
    weight: mine.find(x => x.weight_kg != null)?.weight_kg ?? null,
    height: mine.find(x => x.height_cm != null)?.height_cm ?? null
  };
}
function calcInputs() {
  return {
    weight: Number($("calcWeight").value), height: Number($("calcHeight").value),
    age: Number($("calcAge").value), sex: $("calcSex").value,
    activity: Number($("calcActivity").value), goal: $("calcGoal").value
  };
}
function computeNutrition(inp) {
  // Mifflin-St Jeor
  const bmr = 10*inp.weight + 6.25*inp.height - 5*inp.age + (inp.sex === "male" ? 5 : -161);
  const tdee = bmr * inp.activity;
  const g = GOALS[inp.goal] || GOALS.maintain;
  const floor = inp.sex === "male" ? 1500 : 1200;
  const calories = Math.max(floor, Math.round(tdee + g.delta));
  const protein = Math.round(inp.weight * g.proteinPerKg);
  const fat = Math.round(inp.weight * 0.8);
  const carbs = Math.max(0, Math.round((calories - protein*4 - fat*9) / 4));
  const weeklyKg = Math.round(Math.abs(g.delta) * 7 / 7700 * 100) / 100;
  return { bmr: Math.round(bmr), tdee: Math.round(tdee), calories, protein, fat, carbs,
           goalName: g.name, delta: g.delta, proteinPerKg: g.proteinPerKg, weeklyKg,
           floored: Math.round(tdee + g.delta) < floor };
}
function renderCalcResult(r, savedAt) {
  const deltaTxt = r.delta < 0 ? `عجز ${Math.abs(r.delta)} سعرة — نزول متوقع ~${r.weeklyKg} كجم بالأسبوع`
                 : r.delta > 0 ? `فائض ${r.delta} سعرة — زيادة متوقعة ~${r.weeklyKg} كجم بالأسبوع`
                 : "بدون عجز أو فائض — ثبات على وزنك";
  $("calcResult").innerHTML = `
    <div class="calc-grid">
      <div class="calc-item main"><div class="num">${r.calories.toLocaleString("ar-EG")}</div>سعرة باليوم<br><span class="muted small">${esc(r.goalName)}</span></div>
      <div class="calc-item main"><div class="num">${r.protein}غ</div>بروتين باليوم<br><span class="muted small">${r.proteinPerKg}غ لكل كجم</span></div>
      <div class="calc-item"><div class="num">${r.carbs}غ</div>كارب باليوم</div>
      <div class="calc-item"><div class="num">${r.fat}غ</div>دهون باليوم</div>
      <div class="calc-item"><div class="num">${r.tdee.toLocaleString("ar-EG")}</div>سعرات الثبات (TDEE)</div>
      <div class="calc-item"><div class="num">${r.bmr.toLocaleString("ar-EG")}</div>معدل الحرق الأساسي (BMR)</div>
    </div>
    <p class="muted small">${deltaTxt}.${r.floored ? " السعرات ما نزلت عن الحد الآمن." : ""} أرقام تقريبية للبداية — عدّل حسب تغيّر وزنك أسبوعيًا.${savedAt ? " آخر حساب محفوظ: " + esc(savedAt) : ""}</p>`;
}
function renderCalculator() {
  if (!$("calcForm")) return;
  // استرجاع آخر حساب محفوظ محليًا مرة وحدة
  if (!calcRestored) {
    calcRestored = true;
    try {
      const saved = JSON.parse(localStorage.getItem(calcKey()) || "null");
      if (saved?.inputs) {
        $("calcWeight").value = saved.inputs.weight ?? "";
        $("calcHeight").value = saved.inputs.height ?? "";
        $("calcAge").value = saved.inputs.age ?? "";
        $("calcSex").value = saved.inputs.sex || "male";
        $("calcActivity").value = String(saved.inputs.activity || 1.55);
        $("calcGoal").value = saved.inputs.goal || "maintain";
      }
      if (saved?.result) renderCalcResult(saved.result, saved.savedAt);
    } catch {}
  }
  // تعبئة الوزن/الطول من آخر قياسات إن الخانة فاضية
  const m = latestOwnMeasure();
  if (!$("calcWeight").value && m.weight != null) $("calcWeight").value = m.weight;
  if (!$("calcHeight").value && m.height != null) $("calcHeight").value = m.height;
}
$("calcFromMeasuresBtn")?.addEventListener("click", () => {
  const m = latestOwnMeasure();
  if (m.weight == null && m.height == null) { $("calcMsg").textContent = "ما عندك قياسات مسجلة بعد — سجّلها في تبويب المقارنة."; return; }
  if (m.weight != null) $("calcWeight").value = m.weight;
  if (m.height != null) $("calcHeight").value = m.height;
  $("calcMsg").textContent = "تعبّت من آخر قياساتك ✅";
});
async function saveNutritionGoal(result, inp) {
  if (!sb || !me) return false;
  const { error } = await sb.from("nutrition_goals").upsert({
    user_id: me.id, calories_target: result.calories, protein_target: result.protein,
    carbs_target: result.carbs, fat_target: result.fat, goal: inp?.goal || null,
    updated_at: new Date().toISOString()
  }, { onConflict: "user_id" });
  return !error;
}
// من حسب احتياجه قبل هالتحديث (محفوظ محليًا) ينتقل هدفه لقاعدة البيانات تلقائيًا
async function migrateLocalGoal() {
  if (!me || data.nutritionError || nutritionGoalOf(me.id)) return;
  try {
    const saved = JSON.parse(localStorage.getItem(calcKey()) || "null");
    if (saved?.result?.calories && saved?.result?.protein) {
      if (await saveNutritionGoal(saved.result, saved.inputs)) {
        const { data:g } = await sb.from("nutrition_goals").select("*").eq("user_id", me.id);
        if (g?.length) data.nutritionGoals = [...data.nutritionGoals.filter(x=>x.user_id!==me.id), ...g];
      }
    }
  } catch {}
}
$("calcForm")?.addEventListener("submit", async e => {
  e.preventDefault();
  const inp = calcInputs();
  if (!(inp.weight >= 30 && inp.weight <= 300) || !(inp.height >= 100 && inp.height <= 250) || !(inp.age >= 10 && inp.age <= 100)) {
    $("calcMsg").textContent = "تأكد من الوزن والطول والعمر."; return;
  }
  const result = computeNutrition(inp);
  const savedAt = todayStr();
  try { localStorage.setItem(calcKey(), JSON.stringify({ inputs: inp, result, savedAt })); } catch {}
  renderCalcResult(result, savedAt);
  const savedDb = await saveNutritionGoal(result, inp);
  $("calcMsg").textContent = savedDb
    ? "انحفظ حسابك وهدفك ✅ شركاؤك يشوفون إقفالك في تبويب التحدي."
    : "انحفظ حسابك محليًا ✅ (هدف قاعدة البيانات غير مهيأ بعد — schema-nutrition.sql)";
  if (savedDb) loadAll();
});

function renderAll() { renderCompare(); renderToday(); renderChallenge(); renderSchedule(); renderMeasures(); renderWeights(); renderCalculator(); }
