import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';
type Status = 'waiting' | 'inside' | 'done' | 'absent' | 'cancelled';
interface Appointment { id: string; date: string; name: string; phone: string; serial: number; status: Status; calledAt?: number }
interface Database { info: Record<string, string>; list: Appointment[] }
const PORT = process.env.PORT || 3000, PASS = process.env.ADMIN_PASSWORD, STAFF = process.env.STAFF_PASSWORD;
const DB = path.join(process.env.DATA_DIR || __dirname, 'data.json');
const INFO = {
  name: 'ডা. হাসান মাহবুব',
  title: 'ক্লিনিক্যাল ও ইন্টারভেনশনাল কার্ডিওলজিস্ট (হৃদরোগ বিশেষজ্ঞ)',
  degrees: 'এমবিবিএস, বিসিএস, এমডি (কার্ডিওলজি)',
  workplace: 'রংপুর মেডিকেল কলেজ হাসপাতাল',
  about: 'হৃদরোগ নির্ণয় ও চিকিৎসায় ১৫ বছরের বেশি অভিজ্ঞতা।',
  services: 'হৃদরোগ প্রতিরোধ\nহার্ট ফেইলিউর চিকিৎসা\nঅ্যাডভান্সড কার্ডিয়াক প্রসিডিউর',
  chamber: 'ইসলামী ব্যাংক কমিউনিটি হাসপাতাল, রুম ৩০৯ (৩য় তলা), জি. এল. রায় রোড, ধাপ, রংপুর',
  time: 'বিকাল ৪টা - রাত ৯টা',
  phone: '01750908297', assistant: '01712057769',
  newFee: '৭০০', oldFee: '৬০০',
  limit: '30', closed: '5', holidays: '', notice: '', photo: ''
};
const load = (): Database => {
  const d = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB, 'utf8')) : {};
  return { info: { ...INFO, ...d.info }, list: d.list || [] };
};
const save = (d: Database) => { fs.writeFileSync(DB + '.tmp', JSON.stringify(d)); fs.renameSync(DB + '.tmp', DB); };
const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
const send = (res: http.ServerResponse, code: number, body: unknown, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body as Buffer);
};
function book(db: Database, b: any, byAdmin?: boolean): [number, object] {
  const i = db.info, name = String(b.name || '').trim().slice(0, 60);
  const phone = String(b.phone || '').replace(/[০-৯]/g, c => String('০১২৩৪৫৬৭৮৯'.indexOf(c))).replace(/[\s-]/g, '');
  if (!name) return [400, { error: 'রোগীর নাম লিখুন' }];
  if (!/^01[3-9]\d{8}$/.test(phone)) return [400, { error: '১১ ডিজিটের সঠিক মোবাইল নম্বর দিন' }];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date) || b.date < day(0) || b.date > day(7))
    return [400, { error: 'আজ থেকে ৭ দিনের মধ্যে তারিখ দিন' }];
  const closed = i.closed.split(',').includes(String(new Date(b.date).getUTCDay())) || i.holidays.includes(b.date);
  if (closed && !byAdmin) return [409, { error: 'ওই দিন চেম্বার বন্ধ' }];
  const list = db.list.filter(a => a.date === b.date), active = list.filter(a => a.status !== 'cancelled');
  if (active.some(a => a.phone === phone && a.name === name)) return [409, { error: 'এই রোগীর সিরিয়াল আগেই নেওয়া আছে' }];
  if (!byAdmin && active.length >= +i.limit) return [409, { error: 'ওই দিনের সব সিরিয়াল শেষ' }];
  const item: Appointment = { id: Date.now().toString(36), date: b.date, name, phone, serial: list.length + 1, status: 'waiting' };
  db.list.push(item); save(db);
  return [201, { ...item, doctor: i.name, time: i.time }];
}
let fails = 0;
setInterval(() => fails = 0, 60000).unref();
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x'), p = url.pathname;
  if (req.method === 'GET' && (p === '/' || p === '/admin'))
    return send(res, 200, fs.readFileSync(path.join(__dirname, 'public', p === '/' ? 'index.html' : 'admin.html')), 'text/html');
  if (p === '/index.js' || p === '/admin.js') return send(res, 200, fs.readFileSync(path.join(__dirname, 'public', p.slice(1))), 'text/javascript');
  if (p === '/style.css') return send(res, 200, fs.readFileSync(path.join(__dirname, 'public', 'style.css')), 'text/css');
  if (req.method === 'GET' && p === '/api/public') {
    const db = load();
    const last = db.list.filter(a => a.date === day(0) && a.calledAt && a.status !== 'cancelled').sort((a, b) => b.calledAt - a.calledAt)[0];
    return send(res, 200, { info: db.info, today: day(0), max: day(7), now: last ? last.serial : null,
      total: db.list.filter(a => a.date === day(0) && a.status !== 'cancelled').length,
      done: db.list.filter(a => a.date === day(0) && a.status === 'done').length });
  }
  const admin = p.startsWith('/api/admin');
  const is = pw => !!pw && req.headers['x-password'] === encodeURIComponent(pw);
  const role = is(PASS) ? 'doctor' : is(STAFF) ? 'staff' : null;
  const ownerOnly = p === '/api/admin/info' || p === '/api/admin/restore';
  if (admin && role && ownerOnly && role !== 'doctor') return send(res, 403, { error: 'শুধু ডাক্তার এটি বদলাতে পারবেন' });
  if (admin && (!role || fails > 20)) {
    fails++;
    return send(res, 401, { error: 'পাসওয়ার্ড ভুল' });
  }
  if (req.method === 'GET' && p === '/api/admin') {
    const db = load(), date = url.searchParams.get('date');
    return send(res, 200, date === 'all' ? { ...db, role } : db.list.filter(a => a.date === date));
  }
  if (req.method !== 'POST') return send(res, 404, { error: 'পাওয়া যায়নি' });
  let raw = '';
  req.on('data', c => { raw += c; if (raw.length > (admin ? 5e6 : 5000)) req.destroy(); });
  req.on('end', () => {
    try {
      const b = JSON.parse(raw), db = load();
      if (p === '/api/book') return send(res, ...book(db, b));
      if (p === '/api/admin/book') return send(res, ...book(db, b, true));
      if (p === '/api/admin/info') {
        for (const k in INFO) if (typeof b[k] === 'string') db.info[k] = b[k];
        save(db); return send(res, 200, {});
      }
      if (p === '/api/admin/restore' && b.info && Array.isArray(b.list)) { save(b); return send(res, 200, {}); }
      const a = db.list.find(x => x.id === b.id);
      if (p === '/api/admin/status' && a && ['waiting', 'inside', 'done', 'absent', 'cancelled'].includes(b.status)) {
        if (b.status === 'inside') {
          if (a.date !== day(0)) return send(res, 400, { error: 'শুধু আজকের রোগী ভিতরে নেওয়া যাবে' });
          db.list.forEach(x => { if (x.date === a.date && x.status === 'inside') x.status = 'done'; });
          a.calledAt = Date.now();
        } else if (b.status !== 'done') delete a.calledAt;
        a.status = b.status; save(db); return send(res, 200, {});
      }
      send(res, 404, { error: 'পাওয়া যায়নি' });
    } catch { send(res, 400, { error: 'অনুরোধটি ঠিক নেই' }); }
  });
}).listen(PORT, () => console.log('http://localhost:' + PORT));
