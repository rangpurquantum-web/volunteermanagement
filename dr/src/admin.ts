export {};
const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
const F = { name: 'নাম', title: 'পদবি', degrees: 'ডিগ্রি', workplace: 'কর্মস্থল', about: 'পরিচিতি', services: 'সেবা (প্রতি লাইনে একটি)', chamber: 'চেম্বারের ঠিকানা', time: 'সময়', phone: 'সিরিয়াল ফোন', assistant: 'সহকারীর ফোন', newFee: 'নতুন রোগীর ফি', oldFee: 'পুরাতন রোগীর ফি', limit: 'দিনে সর্বোচ্চ সিরিয়াল', closed: 'সাপ্তাহিক বন্ধ (0=রবি ... 5=শুক্র, 6=শনি)', holidays: 'ছুটির তারিখ (2027-01-05, ...)', notice: 'নোটিশ' };
let photo;
async function api(p: string, body?: object) {
  const r = await fetch('/api/admin' + p, { headers: { 'x-password': encodeURIComponent($('pw').value) }, ...(body && { method: 'POST', body: JSON.stringify(body) }) });
  const d = await r.json();
  $('msg').textContent = r.ok ? '' : d.error;
  if (!r.ok) throw new Error(d.error);
  return d;
}
async function show() {
  const db = await api('?date=all'), today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
  const data = db.list.filter(a => a.date === $('date').value);
  const missed = a => a.status === 'absent' || (a.status === 'waiting' && a.date < today);
  const count = f => data.filter(f).length.toLocaleString('bn-BD');
  $('owner').hidden = db.role !== 'doctor';
  document.querySelector<HTMLElement>('[data-go="owner"]').hidden = db.role !== 'doctor';
  const inside = data.find(a => a.status === 'inside'), waiting = data.filter(a => a.status === 'waiting').sort((a, b) => a.serial - b.serial)[0];
  $('current').textContent = 'ভিতরে: ' + (inside ? inside.serial + '. ' + inside.name : 'কেউ নেই') + ' | পরের জন: ' + (waiting ? waiting.serial + '. ' + waiting.name : 'নেই');
  $('next').disabled = !waiting || $('date').value !== today;
  $('next').onclick = async () => { $('next').disabled = true; await api('/status', { id: waiting.id, status: 'inside' }); show(); };
  $('stats').replaceChildren(...([['মোট সিরিয়াল', a => a.status !== 'cancelled'], ['দেখা হয়েছে', a => a.status === 'done'], ['অপেক্ষায় / ভিতরে', a => !missed(a) && ['waiting', 'inside'].includes(a.status)], ['আসেননি', missed], ['বাতিল', a => a.status === 'cancelled']] as [string, (a: any) => boolean][]).map(([t, f]) => {
    const d = document.createElement('div'); d.append(Object.assign(document.createElement('b'), { textContent: count(f) }), t); return d;
  }));
  const people: Record<string, { name: string; phone: string; seen: Set<string>; missed: number; last: string }> = {};
  db.list.forEach(a => {
    const r = people[a.phone + a.name] ||= { name: a.name, phone: a.phone, seen: new Set(), missed: 0, last: '' };
    if (a.status === 'done') { r.seen.add(a.date); if (a.date > r.last) r.last = a.date; }
    if (missed(a)) r.missed++;
  });
  const q = $('q').value.trim().toLowerCase();
  $('history').replaceChildren(...Object.values(people).filter(r => (r.name + ' ' + r.phone).toLowerCase().includes(q)).sort((a, b) => b.last.localeCompare(a.last)).slice(0, 100).map(r => {
    const tr = document.createElement('tr');
    [r.name, r.phone, r.seen.size, r.missed, r.last || '—'].forEach(v => tr.insertCell().textContent = String(v));
    return tr;
  }));
  $('list').replaceChildren(...data.sort((a, b) => a.serial - b.serial).map(a => {
    const li = document.createElement('li'), btn = document.createElement('button'), s = document.createElement('select');
    li.className = 'card';
    li.textContent = a.serial + '. ' + a.name + ', ' + a.phone;
    const set = status => api('/status', { id: a.id, status }).then(show);
    btn.textContent = 'ভিতরে ঢুকেছে'; btn.hidden = a.status !== 'waiting'; btn.onclick = () => set('inside');
    [['waiting','অপেক্ষায়'],['inside','ভিতরে আছে'],['done','দেখা হয়েছে'],['absent','আসেননি'],['cancelled','বাতিল']].forEach(([v, t]) => s.add(new Option(t, v)));
    s.value = a.status; s.onchange = () => set(s.value);
    li.append(btn, s); return li;
  }));
}
$('login').onsubmit = async e => {
  e.preventDefault();
  const db = await api('?date=all');
  $('fields').replaceChildren(...Object.entries(F).map(([k, t]) => {
    const l = document.createElement('label'), el = document.createElement(['about','services','notice'].includes(k) ? 'textarea' : 'input');
    el.name = k; el.value = db.info[k]; l.append(t, el); return l;
  }));
  $('date').value = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
  $('login').hidden = true; $('panel').hidden = false; show();
};
setInterval(() => { if (!$('panel').hidden && !$('list').contains(document.activeElement)) show(); }, 10000);
$('date').onchange = show;
$('q').oninput = show;
function tab(k) {
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach(e => e.hidden = e.dataset.tab !== k);
  document.querySelectorAll<HTMLElement>('[data-go]').forEach(e => e.setAttribute('aria-current', String(e.dataset.go === k)));
  scrollTo(0, 0);
}
document.querySelectorAll<HTMLElement>('[data-go]').forEach(e => e.onclick = () => tab(e.dataset.go));
tab('home');
$('add').onsubmit = async e => { e.preventDefault(); await api('/book', { date: $('date').value, name: $('name').value, phone: $('phone').value }); (e.target as HTMLFormElement).reset(); show(); };
$('file').onchange = async e => {
  const img = await createImageBitmap((e.target as HTMLInputElement).files[0]), s = Math.min(img.width, img.height);
  const c = Object.assign(document.createElement('canvas'), { width: 400, height: 400 });
  c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 400, 400);
  photo = c.toDataURL('image/jpeg', .85);
};
$('info').onsubmit = async e => { e.preventDefault(); await api('/info', { ...Object.fromEntries(new FormData(e.target as HTMLFormElement)), ...(photo && { photo }) }); $('msg').textContent = 'সেভ হয়েছে'; scrollTo(0, 0); };
$('backup').onclick = async () => {
  const b = new Blob([JSON.stringify(await api('?date=all'))], { type: 'application/json' });
  Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: 'backup.json' }).click();
};
$('restore').onchange = async e => {
  if (!(e.target as HTMLInputElement).files[0]) return;
  await api('/restore', JSON.parse(await (e.target as HTMLInputElement).files[0].text())); $('msg').textContent = 'ফিরিয়ে আনা হয়েছে';
};
