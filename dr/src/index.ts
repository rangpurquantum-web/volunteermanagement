export {};
const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
const bn = n => n.toLocaleString('bn-BD');
let slip, first = true;
async function refresh() {
  const d = await (await fetch('/api/public')).json(), i = d.info;
  document.querySelectorAll<HTMLAnchorElement>('[data-k]').forEach(e => e.textContent = i[e.dataset.k]);
  document.querySelectorAll<HTMLAnchorElement>('[data-tel]').forEach(e => { e.textContent = i[e.dataset.tel]; e.href = 'tel:' + i[e.dataset.tel]; });
  $('notice').hidden = !i.notice;
  $('photo').hidden = !i.photo; if (i.photo) $('photo').src = i.photo;
  $('services').replaceChildren(...i.services.split('\n').filter(Boolean).map(t => Object.assign(document.createElement('li'), { textContent: t })));
  $('idle').hidden = !!d.now; $('running').hidden = !d.now;
  $('now').textContent = d.now ? bn(d.now) : '';
  $('counts').textContent = 'মোট ' + bn(d.total) + ' জন, দেখা হয়েছে ' + bn(d.done) + ' জন';
  Object.assign($('date'), { min: d.today, max: d.max });
  if (first) { $('date').value = d.today; first = false; }
}
refresh(); setInterval(refresh, 5000);
$('f').onsubmit = async e => {
  e.preventDefault();
  const btn = (e.target as HTMLFormElement).querySelector('button');
  btn.disabled = true; $('msg').textContent = ''; $('slip').hidden = true;
  try {
    const r = await fetch('/api/book', { method: 'POST', body: JSON.stringify({ date: $('date').value, name: $('name').value, phone: $('phone').value }) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    slip = d; $('no').textContent = bn(d.serial); $('slip').hidden = false; $('slip').scrollIntoView();
  } catch (err) { $('msg').textContent = err.message; }
  btn.disabled = false;
};
$('dl').onclick = async () => {
  await document.fonts.load('40px "Hind Siliguri"', 'অ').catch(() => {});
  const c = Object.assign(document.createElement('canvas'), { width: 800, height: 900 }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 800, 900); x.fillStyle = '#14365c'; x.textAlign = 'center';
  [[slip.doctor, 100, 50], ['সিরিয়াল নম্বর', 190, 36], [bn(slip.serial), 430, 230], ['রোগী: ' + slip.name, 570, 46], ['মোবাইল: ' + slip.phone, 650, 40], ['তারিখ: ' + slip.date, 730, 38], [slip.time, 800, 38]]
    .forEach(([t, y, s]) => { x.font = s + 'px "Hind Siliguri", sans-serif'; x.fillText(t, 400, y, 740); });
  Object.assign(document.createElement('a'), { href: c.toDataURL(), download: 'serial-' + slip.serial + '.png' }).click();
};
