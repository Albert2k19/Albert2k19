/** Halaman admin sederhana (satu file, tanpa build). Token disimpan di sessionStorage. */
export const ADMIN_HTML = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Moodis Admin</title>
<style>
  :root{--espresso:#1D1914;--ivory:#F8F4ED;--sand:#D8CEBE;--linen:#DDD2C2;--taupe:#847666;--mist:#EFE8DD}
  *{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:var(--ivory);color:var(--espresso)}
  header{background:var(--espresso);color:var(--ivory);padding:16px 24px;display:flex;gap:16px;align-items:center}
  header b{font-size:20px}nav button{background:none;border:0;color:var(--sand);font-size:14px;cursor:pointer;padding:6px 10px;border-radius:8px}
  nav button.on{background:#3a332b;color:var(--ivory)}main{padding:24px;max-width:1200px;margin:auto}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px}
  .card{background:var(--mist);border-radius:14px;padding:14px}.num{font-size:28px;font-weight:800}
  table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:8px;border-bottom:1px solid var(--linen)}
  img{width:64px;height:64px;object-fit:contain;background:var(--mist);border-radius:8px}
  input,select{font:inherit;padding:6px 8px;border:1px solid var(--linen);border-radius:8px;background:#fff}
  button.act{background:var(--espresso);color:var(--ivory);border:0;border-radius:999px;padding:6px 14px;cursor:pointer}
  .muted{color:var(--taupe);font-size:13px}
</style></head><body>
<header><b>Moodis Admin</b><nav id="nav"></nav><span style="flex:1"></span><button class="act" id="logout">Keluar</button></header>
<main id="main"></main>
<script>
const tabs={summary:"Ringkasan",items:"Koreksi tag",inspo:"Inspo",payouts:"Pencairan"};
let tab="summary";
const token=()=>sessionStorage.getItem("moodis_admin")||"";
async function api(path,opt={}){const r=await fetch("/admin/api"+path,{...opt,headers:{"content-type":"application/json",authorization:"Bearer "+token(),...(opt.headers||{})}});
 const j=await r.json().catch(()=>({}));if(r.status===401){sessionStorage.removeItem("moodis_admin");render();throw new Error("401")}
 if(!r.ok)throw new Error(j.error?.message||r.status);return j}
const rp=n=>"Rp"+Math.round(n).toLocaleString("id-ID");
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function nav(){document.getElementById("nav").innerHTML=Object.entries(tabs).map(([k,v])=>'<button class="'+(k===tab?"on":"")+'" data-t="'+k+'">'+v+'</button>').join("");
 document.querySelectorAll("[data-t]").forEach(b=>b.onclick=()=>{tab=b.dataset.t;render()})}
async function render(){const m=document.getElementById("main");nav();
 if(!token()){m.innerHTML='<div class="card" style="max-width:360px"><p>Masukkan token admin</p><input id="tk" type="password" style="width:100%"><p><button class="act" id="go">Masuk</button></p></div>';
  document.getElementById("go").onclick=()=>{sessionStorage.setItem("moodis_admin",document.getElementById("tk").value);render()};return}
 m.innerHTML='<p class="muted">Memuat…</p>';
 try{
 if(tab==="summary"){const s=await api("/summary?days=30");
  m.innerHTML='<h2>30 hari terakhir</h2><div class="grid">'+[["Pengguna",s.users],["Pengguna aktif",s.activeUsers],["Klik affiliate",s.affiliateClicks],["Pelanggan Moodis+",s.plusSubscribers],["Biaya AI",rp(s.aiCostIdr)],["Biaya AI / pengguna aktif",rp(s.aiCostPerActiveUserIdr)]].map(([k,v])=>'<div class="card"><div class="muted">'+k+'</div><div class="num">'+v+'</div></div>').join("")+
  '</div><h3>Biaya per tugas AI</h3><table><tr><th>Tugas</th><th>Panggilan</th><th>Gagal</th><th>Biaya</th></tr>'+s.byTask.map(r=>'<tr><td>'+esc(r.task)+'</td><td>'+r.calls+'</td><td>'+r.failed+'</td><td>'+rp(r.costIdr)+'</td></tr>').join("")+'</table>'}
 if(tab==="items"){const s=await api("/items");
  m.innerHTML='<h2>Katalog</h2><p class="muted">Ubah tag lalu tekan Simpan. Item yang dikoreksi akan diproses ulang (embedding).</p><table><tr><th></th><th>Nama</th><th>Kategori</th><th>Warna</th><th>Acara</th><th>Status</th><th></th></tr>'+
  s.items.map(i=>'<tr data-id="'+i.id+'"><td><img src="'+esc(i.cutoutUrl||i.imageUrl||"")+'"></td><td><input name="name" value="'+esc(i.name)+'"></td><td><input name="category" value="'+esc(i.category)+'" size="8"></td><td><input name="colors" value="'+esc(i.colors.join(","))+'" size="10"></td><td><input name="occasions" value="'+esc(i.occasions.join(","))+'"></td><td>'+i.status+'</td><td><button class="act" data-save>Simpan</button></td></tr>').join("")+'</table>';
  m.querySelectorAll("[data-save]").forEach(b=>b.onclick=async()=>{const tr=b.closest("tr");const v=n=>tr.querySelector('[name="'+n+'"]').value;
   try{await api("/items/"+tr.dataset.id,{method:"PATCH",body:JSON.stringify({name:v("name"),category:v("category"),colors:v("colors").split(",").map(s=>s.trim()).filter(Boolean),occasions:v("occasions").split(",").map(s=>s.trim()).filter(Boolean)})});b.textContent="Tersimpan"}catch(e){alert(e.message)}})}
 if(tab==="inspo"){const s=await api("/inspo");
  m.innerHTML='<h2>Kartu inspo</h2><table><tr><th>Judul</th><th>Acara</th><th>Gaya</th><th>Item</th><th>Aktif</th></tr>'+s.cards.map(c=>'<tr><td>'+esc(c.title)+'</td><td>'+esc(c.occasion)+'</td><td>'+esc(c.style)+'</td><td class="muted">'+esc(c.itemIds.join(", "))+'</td><td>'+(c.active?"Ya":"Tidak")+'</td></tr>').join("")+'</table>'+
  '<h3>Tambah kartu</h3><p><input id="it" placeholder="Judul"> <input id="io" placeholder="acara (mis. kondangan)"> <input id="is" placeholder="gaya (mis. modest)"> <input id="ii" placeholder="id item, dipisah koma" size="40"> <button class="act" id="ia">Tambah</button></p>';
  document.getElementById("ia").onclick=async()=>{try{await api("/inspo",{method:"POST",body:JSON.stringify({title:it.value,occasion:io.value,style:is.value,itemIds:ii.value.split(",").map(s=>s.trim()).filter(Boolean)})});render()}catch(e){alert(e.message)}}}
 if(tab==="payouts"){const s=await api("/payouts");
  m.innerHTML='<h2>Pencairan komisi referral</h2><table><tr><th>Tanggal</th><th>Pengguna</th><th>Jumlah</th><th>E-wallet</th><th>Nomor</th><th>Status</th><th></th></tr>'+s.payouts.map(p=>'<tr><td>'+new Date(p.createdAt).toLocaleString("id-ID")+'</td><td class="muted">'+esc(p.userId)+'</td><td>'+rp(p.amountIdr)+'</td><td>'+esc(p.ewallet)+'</td><td>'+esc(p.accountNumber)+'</td><td>'+p.status+'</td><td>'+(p.status==="requested"?'<button class="act" data-pay="'+p.id+'">Tandai dibayar</button>':"")+'</td></tr>').join("")+'</table>';
  m.querySelectorAll("[data-pay]").forEach(b=>b.onclick=async()=>{await api("/payouts/"+b.dataset.pay,{method:"POST",body:JSON.stringify({status:"paid"})});render()})}
 }catch(e){if(e.message!=="401")m.innerHTML='<p>Gagal: '+esc(e.message)+'</p>'}}
document.getElementById("logout").onclick=()=>{sessionStorage.removeItem("moodis_admin");render()};
render();
</script></body></html>`;
