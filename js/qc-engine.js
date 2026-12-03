/* =====================================================================
 * js/qc-engine.js — pure helpers of the daily equipment QC (R7-SPEC §7.1) → window.QcEngine
 *
 * Rules: classic script, one IIFE, ES2019. Pure functions only: no DOM, network, storage, Date.now() or zero-argument
 * new Date(); inputs are never mutated; the same input gives an equal output. Dates are 'YYYY-MM-DD' strings computed in
 * UTC (no time-zone effects); only timeText() reads the device's local clock offset to show an ISO stamp as "08:12 น.".
 * Needs nothing else (loaded after js/training-engine.js, before js/app.js; js/feat-qc.js checks it).
 *
 * Shapes (R7-SPEC §3 / §4.3, as js/feat-qc.js cleans them from the server's answers):
 *   Tpl      {hash, groups: [{name, items: [{label, def: 'Y'|'A'}]}], warmup: [string]}      ('A' = N/A)
 *   Record   {date, machineId, unitId, answers, tpl, corrective, warmup, by, by2, at, source: 'app'|'sheet'|'manual', sync,
 *            syncNote, sheetPass, sheetStamp, flag, version, tries, result: 'pass'|'fail'|''}   answers = one char per item:
 *            Y | N | A (| ? unreadable); R7 §11 link mode: a 'manual' record (the person ticked the sheet by hand and marked
 *            it in the app) has answers '', corrective = the note, sync 'off' and its own result
 *   Unit     {id, label, group, rule, machineId, days: 'work'|'all', active, sort, version}
 *   Machine  {id, label, active, write, sort, version, years: [int], file: null | {year, header, tpl}}
 *   Today    {date, working, saved, units: [{unitId, machineId, required, who: [names], canDo}]}
 *   Config   {machines: [Machine], units: [Unit], myQcName, names}
 *
 * EXPORTS (window.QcEngine, frozen)
 *   GROUPS ['ipd','portable','er','cancer','other'] · GROUP_LABEL {group: 'IPD'|'Portable'|'ER'|'CANCER CENTER'|'อื่นๆ'}
 *       (R8: the group cancer = Station CANCER CENTER, between ER and อื่นๆ) · MAX_TRIES 5
 *   ANSWERS ['Y','N','A'] · ANSWER_LABEL {Y: 'Y', N: 'N', A: 'N/A'} · SYNC_CODES (the blocked codes of §3.4 + R7 §11 'scope')
 *   itemsFlat(tpl) → [{i, gi, group, label, def}]   (template order; [] for a bad template)
 *   count(tpl) → number of items · defaults(tpl) → answers string of the defaults ('Y' / 'A')
 *   validAnswers(tpl, answers) → bool   /^[YNA]+$/ of exactly count(tpl) characters
 *   passOf(answers) → bool   non-empty and no 'N' · failedCount(answers) → number of 'N'
 *   resultOf(record) → 'pass'|'fail'|''   R7 §11: record.result when the server sent one, else derived — 'app': an N →
 *       'fail', else 'pass'; 'sheet': sheetPass Pass / Fail; 'manual' without a result: ''
 *   failed(tpl, answers) → [labels]   the items answered 'N'
 *   remap(fromTpl, answers, toTpl) → [answer | '']   answers carried to another template by (group, label); '' unknown
 *   syncFamily(sync) → 'ok'|'off'|'pending'|'conflict'|'blocked'|'failed'|'undo'|''   · syncCode(sync) → blocked code | ''
 *   needsAttention(record) → bool   result 'fail', conflict, blocked:* or failed (what the Supervisor must look at)
 *   statusOf(record | null, required, saved?) → {state, syncState, result, code}
 *       state: 'waiting' (no record, required, saved === false: the Supervisor has not saved the day) · 'none' (no record,
 *       not required) · 'todo' (no record, required) · 'syncing' (pending / undo) · 'attention' (conflict / blocked /
 *       failed) · 'fail' (resultOf 'fail') · 'sheet' (adopted from the sheet) · 'pass'
 *       syncState = syncFamily(record.sync) ('' without a record) · result = resultOf · code = syncCode
 *   doneText(record, me) → "ทำแล้ว · ผ่าน — <ชื่อ | คุณ> 08:12 น." (R7 §11 done state). Fix round 2 (R2-4): a back-filled record
 *       (source 'manual' AND late — the server sets late on every record saved on another day) reads
 *       "ทำแล้ว · ผ่าน — ลงย้อนหลังโดย <ชื่อ | คุณ> เมื่อ <d MMM HH:MM น.>" (the entry time is never shown as the QC time)
 *   lateText(record, me) → "ลงย้อนหลังโดย <ชื่อ | คุณ> เมื่อ 1 ธ.ค. 09:30 น." ('' unless manual + late) · isLate(record)
 *   stampText(iso) → "1 ธ.ค. 09:30 น." in Asia/Bangkok ('' when invalid)
 *   recordFor(records, machineId, date) → Record | null   (one record per machine and date)
 *   unitFor(config, unitId) / machineFor(config, machineId) → the row | null
 *   holidaySet(h) → Set<date> (string[] | {date}[] | Set | Map | {[date]: name}) · isWorkingDay(date, h) → Mon–Fri, not h
 *   dueUnits(today, records, me) → today's unit entries that are required, have no record for their machine and name
 *       `me` among `who` (and canDo is not false) — nobody before the Supervisor saved the day (who is empty then)
 *   teamDue(today, records) → today's unit entries that are required and have no record (whoever is responsible)
 *   attention(records, date?) → the records (of `date` when given) for which needsAttention holds
 *   monthGrid(month, unit, records, holidays, todayDate, start?) → [{date, day, weekday (0 = Sunday), state, required,
 *       holiday, before, record}] for every day of month 'YYYY-MM': a record of the unit (unitId, else the unit's machine) →
 *       statusOf's state; else 'future' after todayDate, 'todo' / 'none' on todayDate, 'missed' / 'none' before it (required
 *       = unit.days 'all' or a working day). Fix round 1 (UX m6): a day before `start` (config.start) without a record is
 *       'none' with before: true and required: false ("ก่อนเริ่มใช้ระบบ")
 *   cellLabel(cell) → the spoken state of a month cell ("ผ่าน", "ไม่ต้องทำ", "ก่อนเริ่มใช้ระบบ", …; n4: never "…วันนี้")
 *   weeks(cells) → [[cell | null], 7 per row]   Sunday-first calendar rows of monthGrid's cells
 *   monthSummary(cells) → {required, done, pass, fail, missed, attention}
 *   myDayLines(today, config, records, me) → plan lines [{icon: 'check-circle', tone: 'warn'|'neutral', main:
 *       'QC <unit> (<machine>)', sub}] of the units `me` is responsible for (required, or already done) on today.date
 *   unitsByGroup(units) → [{group, label, units}] in GROUPS order, units by sort then label
 *   monthRangeOf(date) → {from: first day of the previous month, to: last day of date's month} | null
 *   monthOf(date) → 'YYYY-MM' · addMonth(month, n) → 'YYYY-MM' · monthDays(month) → ['YYYY-MM-DD']
 *   collapse(text) → single-line text (whitespace runs → one space, trimmed) · correctiveOk(text) → 1–300 after collapse
 *   qcNameOk(name) → /^[A-Za-z][A-Za-z .'-]{0,39}$/ · parseLink(text) → sheet id ('' when none): the [-\w]{25,60} after
 *       "/d/", or the whole trimmed string when it is such an id
 *   Thai texts: STATE_LABEL · stateLabel(state) · syncLabel(record) (the short chip) · syncText(record) (the explanation)
 *       · blockedText(code) · serverStateText(state, extra) (a syncQc answer as a toast) · probeFailText(code) ·
 *       dueBannerText(units, config) · teamBannerText(n) · attnBannerText(records, config) · timeText(iso) → "08:12 น."
 *       · answerText(char) → 'Y' | 'N' | 'N/A' | '?' · failBannerText(records, config) (link mode: "QC ไม่ผ่านวันนี้ N จุด" +
 *       "<unit> (<machine>)" lines) · linksBannerText(year, n) · linksBannerLines([{year, n}]) (fix round 2: one line per year,
 *       as given — the current year first) · unitMachineText(unit, machine) ("<unit> (<machine>)", the machine left out when
 *       its label equals the unit's)
 *   Fix round 1: timeText formats in Asia/Bangkok (n5); teamBannerText(n, saved) names the reason on an unsaved day (m11);
 *   the not-done line of myDayLines points at the banner's ทำ QC (m10) and leaves out a machine named like its unit (n2).
 * ===================================================================== */
(function (global) {
  'use strict';

  // R8 (R8-SPEC §2): the group cancer (Station CANCER CENTER) — the server's QC_GROUPS_ in the same order
  const GROUPS = Object.freeze(['ipd', 'portable', 'er', 'cancer', 'other']);
  const GROUP_LABEL = Object.freeze({ ipd: 'IPD', portable: 'Portable', er: 'ER', cancer: 'CANCER CENTER', other: 'อื่นๆ' });
  const ANSWERS = Object.freeze(['Y', 'N', 'A']);
  const ANSWER_LABEL = Object.freeze({ Y: 'Y', N: 'N', A: 'N/A' });
  const SYNC_CODES = Object.freeze(['no-file', 'not-home', 'open', 'file-changed', 'name', 'protected', 'stale-day', 'scope']);
  const MAX_TRIES = 5;
  const CORRECTIVE_MAX = 300;
  const QC_NAME = /^[A-Za-z][A-Za-z .'-]{0,39}$/;
  const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
  const YM = /^(\d{4})-(\d{2})$/;
  const DAY_MS = 86400000;

  const STATE_LABEL = Object.freeze({
    none: 'ไม่ต้องทำวันนี้', todo: 'ยังไม่ทำ', waiting: 'รอ Supervisor บันทึกการจัดคน', pass: 'ผ่าน', fail: 'ไม่ผ่าน', syncing: 'กำลังเขียนลงชีต…',
    attention: 'ต้องแก้ไข', sheet: 'ทำแล้วในชีต', missed: 'ไม่ได้ทำ', future: ''
  });
  const SYNC_CHIP = Object.freeze({
    ok: 'เขียนลงชีตแล้ว', off: 'ยังไม่ได้เขียนลงชีต', pending: 'กำลังเขียนลงชีต…', undo: 'กำลังยกเลิกในชีต…',
    conflict: 'ต้องแก้ไข', blocked: 'ต้องแก้ไข', failed: 'ต้องแก้ไข'
  });
  const BLOCKED_TEXT = Object.freeze({
    'no-file': 'ยังไม่ได้ผูกไฟล์ชีตของปีนี้กับเครื่องนี้ — Supervisor เพิ่มลิงก์ไฟล์ในตั้งค่า แล้วกด "ลองเขียนอีกครั้ง"',
    'not-home': 'แอปชุดนี้ยังไม่ได้รับอนุญาตให้เขียนไฟล์ QC จริง (เขียนได้เฉพาะไฟล์สำเนา) — เจ้าของระบบต้องเปิดสิทธิ์ก่อน',
    'open': 'เปิดไฟล์ชีตไม่ได้ — ตรวจว่าไฟล์ยังอยู่และแชร์ให้แก้ไขได้ แล้วกด "ลองเขียนอีกครั้ง"',
    'file-changed': 'แบบฟอร์มในชีตเปลี่ยนไปจากที่ยืนยันไว้ — Supervisor ผูกลิงก์ไฟล์ใหม่ในตั้งค่า',
    'name': 'ชื่อผู้ตรวจ (QC RT Initial) ไม่มีในรายชื่อของชีต — Supervisor ตั้งชื่อ QC ให้ตรงกับชีต',
    'protected': 'ช่องในชีตถูกล็อกไว้ — ให้เจ้าของไฟล์ปลดล็อก แล้วกด "ลองเขียนอีกครั้ง"',
    'stale-day': 'เลยวันแล้วแต่ยังไม่ได้เขียนลงชีต — Supervisor กด "เขียนลงชีต" (ชีตจะลงเวลาปัจจุบัน)',
    'scope': 'สคริปต์ยังไม่มีสิทธิ์เปิดไฟล์ QC — ให้ผู้ตรวจเปิดชีตแล้วติ๊กเอง'
  });
  const PROBE_FAIL = Object.freeze({
    link: 'ลิงก์ไม่ถูกต้อง — คัดลอกลิงก์ของไฟล์ Google Sheet มาวางทั้งลิงก์',
    open: 'เปิดไฟล์นี้ไม่ได้ — ตรวจว่าแชร์แบบ "ทุกคนที่มีลิงก์" แก้ไขได้ และไฟล์ยังอยู่',
    tab: 'ไม่พบแท็บ "Form 1_DAILY_QC" ในไฟล์นี้',
    header: 'หัวฟอร์ม (Machine Number / Year) ไม่ตรงกับแบบฟอร์ม QC',
    blocks: 'หาบล็อกของเดือนหรือแถวของแบบฟอร์มไม่ครบ — ไฟล์นี้ไม่ใช่แบบฟอร์ม QC ที่รองรับ',
    items: 'อ่านรายการตรวจไม่ได้ (ไม่พบสูตรของ Quick Check)',
    data: 'แท็บ Data ไม่ตรงกับแบบฟอร์ม (ไม่พบหัวคอลัมน์ ชื่อ / Name)',
    scope: 'สคริปต์ยังไม่มีสิทธิ์เปิดไฟล์ QC อื่น (เจ้าของระบบต้องเปิดสิทธิ์ก่อน) — ตรวจแบบฟอร์มไม่ได้'
  });

  /* ---------------------------------------------------------------- small helpers */
  function str(v) { return typeof v === 'string' ? v : ''; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function isYmd(s) {
    const m = YMD.exec(str(s));
    if (!m) return false;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const d = new Date(t);
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }
  function utc(s) { const m = YMD.exec(s); return Date.UTC(+m[1], +m[2] - 1, +m[3]); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function ymdOf(t) { const d = new Date(t); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()); }
  function weekday(date) { return new Date(utc(date)).getUTCDay(); }
  function collapse(text) { return String(text === undefined || text === null ? '' : text).replace(/\s+/g, ' ').trim(); }
  function labelKey(group, label) { return collapse(group) + '\u0001' + collapse(label); }

  /* ---------------------------------------------------------------- months */
  function monthOf(date) { return isYmd(date) ? date.slice(0, 7) : ''; }
  function addMonth(month, n) {
    const m = YM.exec(str(month));
    if (!m) return '';
    const total = +m[1] * 12 + (+m[2] - 1) + (Number(n) || 0);
    return Math.floor(total / 12) + '-' + p2((total % 12) + 1);
  }
  function monthDays(month) {
    const m = YM.exec(str(month));
    if (!m || +m[2] < 1 || +m[2] > 12) return [];
    const out = [];
    const end = Date.UTC(+m[1], +m[2], 1);
    for (let t = Date.UTC(+m[1], +m[2] - 1, 1); t < end; t += DAY_MS) out.push(ymdOf(t));
    return out;
  }
  function monthRangeOf(date) {
    if (!isYmd(date)) return null;
    const prev = monthDays(addMonth(date.slice(0, 7), -1));
    const cur = monthDays(date.slice(0, 7));
    return { from: prev[0], to: cur[cur.length - 1] };
  }

  /* ---------------------------------------------------------------- template and answers */
  function itemsFlat(tpl) {
    const out = [];
    arr(tpl && tpl.groups).forEach((g, gi) => {
      arr(g && g.items).forEach(it => {
        if (!it || typeof it.label !== 'string') return;
        out.push({ i: out.length, gi, group: str(g.name), label: it.label, def: it.def === 'A' ? 'A' : 'Y' });
      });
    });
    return out;
  }
  function count(tpl) { return itemsFlat(tpl).length; }
  function defaults(tpl) { return itemsFlat(tpl).map(it => it.def).join(''); }
  function validAnswers(tpl, answers) {
    const n = count(tpl);
    return n > 0 && typeof answers === 'string' && answers.length === n && /^[YNA]+$/.test(answers);
  }
  function passOf(answers) { return typeof answers === 'string' && answers.length > 0 && answers.indexOf('N') < 0; }
  function failedCount(answers) { return typeof answers === 'string' ? answers.split('').filter(c => c === 'N').length : 0; }
  function failed(tpl, answers) {
    const a = str(answers);
    return itemsFlat(tpl).filter(it => a.charAt(it.i) === 'N').map(it => it.label);
  }
  function remap(fromTpl, answers, toTpl) {
    const a = Array.isArray(answers) ? answers : str(answers).split('');
    const known = new Map();
    itemsFlat(fromTpl).forEach(it => {
      const v = a[it.i];
      const key = labelKey(it.group, it.label);
      if (ANSWERS.indexOf(v) >= 0 && !known.has(key)) known.set(key, v);
    });
    return itemsFlat(toTpl).map(it => known.get(labelKey(it.group, it.label)) || '');
  }
  function answerText(c) { return ANSWER_LABEL[c] || '?'; }

  /* ---------------------------------------------------------------- record states */
  function syncFamily(sync) {
    const s = str(sync);
    if (s === 'ok' || s === 'off' || s === 'pending' || s === 'conflict' || s === 'failed' || s === 'undo') return s;
    if (s.indexOf('blocked:') === 0) return 'blocked';
    return '';
  }
  function syncCode(sync) {
    const s = str(sync);
    return s.indexOf('blocked:') === 0 ? s.slice(8) : '';
  }
  function resultOf(r) {
    if (!r || typeof r !== 'object') return '';
    if (r.result === 'pass' || r.result === 'fail') return r.result;
    if (r.source === 'sheet') return r.sheetPass === 'Pass' ? 'pass' : r.sheetPass === 'Fail' ? 'fail' : '';
    if (r.source === 'manual') return '';
    return str(r.answers).indexOf('N') >= 0 ? 'fail' : 'pass';
  }
  function needsAttention(r) {
    if (!r || typeof r !== 'object') return false;
    const f = syncFamily(r.sync);
    return f === 'conflict' || f === 'blocked' || f === 'failed' || resultOf(r) === 'fail';
  }
  function statusOf(record, required, saved) {
    if (!record || typeof record !== 'object') return { state: required ? (saved === false ? 'waiting' : 'todo') : 'none', syncState: '', result: '', code: '' };
    const syncState = syncFamily(record.sync);
    const result = resultOf(record);
    let state;
    if (syncState === 'pending' || syncState === 'undo') state = 'syncing';
    else if (syncState === 'conflict' || syncState === 'blocked' || syncState === 'failed') state = 'attention';
    else if (result === 'fail') state = 'fail';
    else if (record.source === 'sheet') state = 'sheet';
    else state = 'pass';
    return { state, syncState, result, code: syncCode(record.sync) };
  }
  function recordFor(records, machineId, date) {
    if (!machineId || !date) return null;
    return arr(records).filter(r => r && r.machineId === machineId && r.date === date)[0] || null;
  }
  function unitFor(config, unitId) { return arr(config && config.units).filter(u => u && u.id === unitId)[0] || null; }
  function machineFor(config, machineId) { return arr(config && config.machines).filter(m => m && m.id === machineId)[0] || null; }

  /* ---------------------------------------------------------------- working days */
  function holidaySet(h) {
    if (h instanceof Set) return new Set(Array.from(h).filter(isYmd));
    if (h instanceof Map) return new Set(Array.from(h.keys()).filter(isYmd));
    if (Array.isArray(h)) return new Set(h.map(x => (x && typeof x === 'object' ? x.date : x)).filter(isYmd));
    if (h && typeof h === 'object') return new Set(Object.keys(h).filter(isYmd));
    return new Set();
  }
  function isWorkingDay(date, h) {
    if (!isYmd(date)) return false;
    const wd = weekday(date);
    if (wd === 0 || wd === 6) return false;
    return !(h instanceof Set ? h : holidaySet(h)).has(date);
  }

  /* ---------------------------------------------------------------- reminders */
  function todayUnits(today) { return today && typeof today === 'object' && isYmd(today.date) ? arr(today.units).filter(u => u && u.unitId) : []; }
  function dueUnits(today, records, me) {
    if (!me) return [];
    return todayUnits(today).filter(u => u.required === true && u.canDo !== false && arr(u.who).indexOf(me) >= 0 &&
      !recordFor(records, u.machineId, today.date));
  }
  function teamDue(today, records) {
    return todayUnits(today).filter(u => u.required === true && !recordFor(records, u.machineId, today.date));
  }
  function attention(records, date) {
    return arr(records).filter(r => r && (!date || r.date === date) && needsAttention(r));
  }

  /* ---------------------------------------------------------------- the month grid */
  function monthGrid(month, unit, records, holidays, todayDate, start) {
    const hs = holidaySet(holidays);
    const u = unit && typeof unit === 'object' ? unit : {};
    const mine = arr(records).filter(r => r && ((u.id && r.unitId === u.id) || (u.machineId && r.machineId === u.machineId)));
    return monthDays(month).map(date => {
      const of = mine.filter(r => r.date === date);
      const record = of.filter(r => r.unitId === u.id)[0] || of[0] || null;
      const holiday = hs.has(date);
      const before = !record && isYmd(start) && date < start;
      const required = !before && (u.days === 'all' || isWorkingDay(date, hs));
      let state;
      if (record) state = statusOf(record, required).state;
      else if (before) state = 'none';
      else if (isYmd(todayDate) && date > todayDate) state = 'future';
      else if (date === todayDate) state = required ? 'todo' : 'none';
      else state = required ? 'missed' : 'none';
      return { date, day: +date.slice(8, 10), weekday: weekday(date), state, required, holiday, before, record };
    });
  }
  function cellLabel(c) {
    if (!c) return '';
    if (c.before) return 'ก่อนเริ่มใช้ระบบ';
    if (c.state === 'none') return 'ไม่ต้องทำ';
    if (c.state === 'future') return 'ยังไม่ถึง';
    return STATE_LABEL[c.state] || '';
  }
  function weeks(cells) {
    const list = arr(cells);
    if (!list.length) return [];
    const out = [];
    let row = new Array(list[0].weekday).fill(null);
    list.forEach(c => {
      row.push(c);
      if (row.length === 7) { out.push(row); row = []; }
    });
    if (row.length) { while (row.length < 7) row.push(null); out.push(row); }
    return out;
  }
  function monthSummary(cells) {
    const s = { required: 0, done: 0, pass: 0, fail: 0, missed: 0, attention: 0 };
    arr(cells).forEach(c => {
      if (c.required && c.state !== 'future') s.required++;
      if (c.record) {
        s.done++;
        const st = statusOf(c.record, c.required);
        if (st.result === 'fail') s.fail++; else s.pass++;
        if (st.state === 'attention') s.attention++;
      } else if (c.state === 'missed') s.missed++;
    });
    return s;
  }

  /* ---------------------------------------------------------------- "ของฉันวันนี้" lines */
  let bkk = null;
  let bkkDay = null;
  const MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  /** "1 ธ.ค. 09:30 น." in Asia/Bangkok (fix round 2, R2-4). */
  function stampText(iso) {
    const time = timeText(iso);
    if (!time) return '';
    const d = new Date(iso);
    let day = d.getDate(), month = d.getMonth();
    try {
      if (!bkkDay) bkkDay = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'numeric' });
      const parts = bkkDay.formatToParts(d);
      const dd = parts.filter(x => x.type === 'day')[0], mm = parts.filter(x => x.type === 'month')[0];
      if (dd && mm) { day = +dd.value; month = +mm.value - 1; }
    } catch (e) { /* the device's calendar */ }
    return day + ' ' + MONTHS_SHORT[month] + ' ' + time;
  }
  function timeText(iso) {
    if (typeof iso !== 'string' || !iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      // n5: the department's clock (Asia/Bangkok), whatever the phone's time zone
      if (!bkk) bkk = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false });
      const parts = bkk.formatToParts(d);
      const h = parts.filter(x => x.type === 'hour')[0], m = parts.filter(x => x.type === 'minute')[0];
      if (h && m) return p2(+h.value % 24) + ':' + p2(+m.value) + ' น.';
    } catch (e) { /* no Intl time zones: the device's clock */ }
    return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ' น.';
  }
  function unitMachineText(unit, machine) {
    const u = unit && unit.label ? unit.label : '';
    const m = machine && machine.label ? machine.label : '';
    return m && collapse(m) !== collapse(u) ? u + ' (' + m + ')' : u;
  }
  function syncLabel(record) {
    if (!record || record.source === 'manual') return '';   // R7 §11: ticked by hand in the sheet — nothing to sync
    if (record.source === 'sheet') return STATE_LABEL.sheet;
    return SYNC_CHIP[syncFamily(record.sync)] || '';
  }
  function myDayLines(today, config, records, me) {
    if (!me) return [];
    const out = [];
    todayUnits(today).forEach(u => {
      if (arr(u.who).indexOf(me) < 0) return;
      const rec = recordFor(records, u.machineId, today.date);
      if (!rec && u.required !== true) return;
      const unit = unitFor(config, u.unitId);
      const machine = machineFor(config, u.machineId);
      if (!unit) return;
      const main = 'QC ' + unitMachineText(unit, machine);
      if (!rec) { out.push({ icon: 'check-circle', tone: 'warn', main, sub: 'ยังไม่ได้ทำ — กด ทำ QC ที่แถบเตือนด้านบน' }); return; }
      const st = statusOf(rec, u.required);
      const parts = [STATE_LABEL[st.result] || STATE_LABEL[st.state]];
      const sl = syncLabel(rec);
      if (sl && sl !== parts[0]) parts.push(sl);
      if (rec.by) parts.push('โดย ' + (rec.by === me ? 'คุณ' : rec.by));
      const t = timeText(rec.source === 'sheet' && rec.sheetStamp ? rec.sheetStamp : rec.at);
      if (t) parts.push(t);
      out.push({ icon: 'check-circle', tone: st.state === 'attention' || st.result === 'fail' ? 'warn' : 'neutral', main, sub: parts.join(' · ') });
    });
    return out;
  }

  /* ---------------------------------------------------------------- grouping */
  function unitsByGroup(units) {
    const list = arr(units).filter(u => u && u.id);
    const cmp = (a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0) || (str(a.label) < str(b.label) ? -1 : str(a.label) > str(b.label) ? 1 : 0);
    return GROUPS.map(g => ({ group: g, label: GROUP_LABEL[g], units: list.filter(u => (GROUPS.indexOf(u.group) >= 0 ? u.group : 'other') === g).sort(cmp) }))
      .filter(x => x.units.length);
  }

  /* ---------------------------------------------------------------- inputs */
  function correctiveOk(text) { const t = collapse(text); return t.length >= 1 && t.length <= CORRECTIVE_MAX; }
  function qcNameOk(name) { return typeof name === 'string' && QC_NAME.test(name); }
  function parseLink(text) {
    const s = str(text).trim();
    if (!s) return '';
    const m = /\/d\/([-\w]{25,60})(?![-\w])/.exec(s);
    if (m) return m[1];
    return /^[-\w]{25,60}$/.test(s) ? s : '';
  }

  /* ---------------------------------------------------------------- Thai texts */
  function stateLabel(state) { return Object.prototype.hasOwnProperty.call(STATE_LABEL, state) ? STATE_LABEL[state] : ''; }
  function blockedText(code) { return BLOCKED_TEXT[code] || 'เขียนลงชีตไม่ได้ — Supervisor ตรวจในตั้งค่า'; }
  function isLate(record) { return !!record && record.source === 'manual' && record.late === true; }
  function lateText(record, me) {
    if (!isLate(record)) return '';
    const who = record.by ? (me && record.by === me ? 'คุณ' : record.by) : '-';
    const st = stampText(record.at);
    return 'ลงย้อนหลังโดย ' + who + (st ? ' เมื่อ ' + st : '');
  }
  function doneText(record, me) {
    if (!record) return '';
    const res = resultOf(record);
    const head = 'ทำแล้ว' + (res ? ' · ' + STATE_LABEL[res] : '');
    if (isLate(record)) return head + ' — ' + lateText(record, me);   // R2-4: never the entry time as the QC time
    const who = record.by ? (me && record.by === me ? 'คุณ' : record.by) : '';
    const t = timeText(record.source === 'sheet' && record.sheetStamp ? record.sheetStamp : record.at);
    return head + ((who || t) ? ' — ' + [who, t].filter(Boolean).join(' ') : '');
  }
  function syncText(record) {
    if (!record || record.source === 'manual') return '';
    if (record.source === 'sheet') return 'มีคนบันทึกไว้ในชีตโดยตรง — แอปดึงมาแสดง (แก้ในแอปไม่ได้)';
    const f = syncFamily(record.sync);
    const tries = Number(record.tries) || 0;
    switch (f) {
      case 'ok': {
        const t = timeText(record.sheetStamp);
        return 'เขียนลงชีตแล้ว' + (t ? ' — ชีตลงเวลา ' + t : '');
      }
      case 'off': return 'เครื่องนี้ยังไม่เปิด "เขียนลงชีต" — รายการเก็บไว้ในแอปเท่านั้น';
      case 'pending': return 'กำลังเขียนลงชีต… (ถ้าค้างนาน แอปจะลองเขียนให้อีกครั้ง)';
      case 'undo': return 'Supervisor สั่งยกเลิก — กำลังคืนช่องในชีตให้เหมือนก่อนเขียน';
      case 'conflict': return 'ในชีตมีคนบันทึกของวันนี้ไว้แล้วและไม่ตรงกับในแอป — แอปไม่เขียนทับ ให้ Supervisor ตรวจในชีต';
      case 'failed':
        return tries >= MAX_TRIES ? 'เขียนลงชีตไม่สำเร็จ ' + MAX_TRIES + ' ครั้ง — Supervisor ตรวจแล้วกด "ลองเขียนอีกครั้ง"'
          : 'เขียนลงชีตไม่สำเร็จ' + (tries ? ' (ลองแล้ว ' + tries + ' ครั้ง)' : '') + ' — กด "ลองเขียนอีกครั้ง"';
      case 'blocked': return blockedText(syncCode(record.sync));
      default: return '';
    }
  }
  function serverStateText(state, extra) {
    const e = extra && typeof extra === 'object' ? extra : {};
    switch (state) {
      case 'ok': return '✅ เขียนลงชีตแล้ว';
      case 'syncing': return 'กำลังเขียนลงชีต…';
      case 'adopted': return 'มีคนบันทึก QC วันนี้ไว้ในชีตแล้ว — แอปดึงมาแสดง';
      case 'off': return '✅ บันทึก QC แล้ว (เครื่องนี้ยังไม่เปิดเขียนลงชีต)';
      case 'conflict': return '⚠️ ในชีตมีคนบันทึกไว้แล้ว — แอปไม่เขียนทับ';
      case 'blocked': return '⚠️ ' + blockedText(syncCode(e.record && e.record.sync) || str(e.code));
      case 'failed': return '⚠️ เขียนลงชีตไม่สำเร็จ — ลองอีกครั้งภายหลัง';
      case 'removed': return '🗑️ ยกเลิกรายการ QC แล้ว';
      case 'month': return '✅ อัปเดตจากชีตแล้ว' + (Number(e.adopted) > 0 ? ' — ดึงมาใหม่ ' + Number(e.adopted) + ' วัน' : ' — ไม่มีรายการใหม่');
      default: return '';
    }
  }
  function probeFailText(code) { return PROBE_FAIL[code] || 'ไฟล์นี้ใช้ไม่ได้'; }
  function unitLabels(list, config) {
    return arr(list).map(u => { const x = unitFor(config, u.unitId); return x ? x.label : ''; }).filter(Boolean);
  }
  function dueBannerText(units, config) { return 'QC วันนี้ยังไม่ได้ทำ: ' + unitLabels(units, config).join(', '); }
  function teamBannerText(n, saved) {
    return 'QC วันนี้ยังไม่ครบ ' + n + ' จุด' + (saved === false ? ' — ยังไม่ได้บันทึกการจัดคน ระบบจึงยังไม่เตือนใคร' : '');
  }
  function failBannerText(records, config) {
    const list = arr(records);
    const lines = list.slice(0, 4).map(r => {
      const u = unitFor(config, r.unitId) || arr(config && config.units).filter(x => x && x.machineId === r.machineId)[0] || null;
      const m = machineFor(config, r.machineId);
      return u ? unitMachineText(u, m) : (m ? m.label : 'QC');
    });
    if (list.length > 4) lines.push('และอีก ' + (list.length - 4) + ' จุด');
    return 'QC ไม่ผ่านวันนี้ ' + list.length + ' จุด\n' + lines.join('\n');
  }
  function linksBannerText(year, n) { return 'ยังไม่ได้ตั้งลิงก์ชีต QC ปี ' + (Number(year) + 543) + ' ของ ' + n + ' เครื่อง'; }
  function linksBannerLines(items) { return arr(items).filter(x => x && x.n > 0).map(x => linksBannerText(x.year, x.n)).join('\n'); }
  function attnBannerText(records, config) {
    const list = arr(records);
    const lines = list.slice(0, 4).map(r => {
      const u = unitFor(config, r.unitId);
      const m = machineFor(config, r.machineId);
      const name = u ? u.label : m ? m.label : 'QC';
      const st = statusOf(r, true);
      const why = st.state === 'attention' ? (st.syncState === 'conflict' ? 'ในชีตมีคนบันทึกไว้แล้ว' : 'เขียนลงชีตไม่ได้') : 'ไม่ผ่าน';
      return name + ' — ' + why + (st.state === 'attention' && st.result === 'fail' ? ' (ไม่ผ่าน)' : '');
    });
    if (list.length > 4) lines.push('และอีก ' + (list.length - 4) + ' รายการ');
    return 'QC วันนี้ต้องตรวจ ' + list.length + ' รายการ\n' + lines.join('\n');
  }

  global.QcEngine = Object.freeze({
    GROUPS, GROUP_LABEL, ANSWERS, ANSWER_LABEL, SYNC_CODES, MAX_TRIES, CORRECTIVE_MAX, STATE_LABEL,
    itemsFlat, count, defaults, validAnswers, passOf, failedCount, failed, remap, answerText, resultOf, doneText,
    syncFamily, syncCode, needsAttention, statusOf, recordFor, unitFor, machineFor,
    holidaySet, isWorkingDay, dueUnits, teamDue, attention,
    monthGrid, weeks, monthSummary, myDayLines, unitsByGroup,
    monthOf, addMonth, monthDays, monthRangeOf, collapse, correctiveOk, qcNameOk, parseLink,
    stateLabel, syncLabel, syncText, blockedText, serverStateText, probeFailText, dueBannerText, teamBannerText, attnBannerText,
    timeText, cellLabel, unitMachineText, failBannerText, linksBannerText, linksBannerLines, stampText, lateText, isLate
  });
})(window);
