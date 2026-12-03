/* =====================================================================
 * js/feat-qc.js — feature "qc" (QC ประจำวัน): the daily equipment QC done in the app and written into the machine's
 * official Google Sheet by the server (R7-SPEC §2, §4.3, §7.2). Uses only App.core (the developer note of the registry in
 * js/app.js), UiKit and window.QcEngine (js/qc-engine.js, pure). Everything is gated on core.serverHas('qc') (Code.gs 3.6):
 * on an older server there is no entry, no card on วันนี้, no line in ของฉันวันนี้, no banner and no request.
 *
 *  id 'qc' · title "QC ประจำวัน" · icon check-circle · nav เมนู → ของฉัน (order 40) · parent 'menu'.
 *
 * R7 §11 LINK MODE (the owner's decision for v3.6 — binding): a machine is in link mode whenever !config.canWrite or its
 * write switch is off (write mode = config.canWrite && machine.write && a template: the in-app form below, kept dormant).
 * Link mode = the unit sheet [data-qc-sheet="mark"]: the steps box [data-qc-steps] (+ the small hint [data-qc-step-hint]),
 * [data-qc-open-sheet] — a REAL <a target="_blank" rel="noopener"> (data-qc-open-sheet = loading | ready | error | forbidden)
 * whose href is getQcLink {machineId, date}.url, fetched when the sheet opens and kept in memory only (linkMem; never
 * persisted, never logged; only docs.google.com/spreadsheets urls are used; iOS: no window.open after an await — a tap while
 * loading opens nothing), or [data-qc-nolink] "ยังไม่ได้ตั้งลิงก์ชีตของเครื่องนี้ — แจ้ง Supervisor" (today.units[].link false or
 * url ''; marking still possible); [data-qc-act="mark-pass"] "ติ๊กแล้ว · ผ่าน" → saveQc {machineId, date, manual: true,
 * result: 'pass', note: '', baseVersion: 0}; [data-qc-act="mark-fail"] "มีข้อไม่ผ่าน" → the required note [data-qc-in="note"]
 * "ข้อที่ไม่ผ่าน และสิ่งที่แก้ไข" (1–300) + "อย่าลืมกรอก Corrective action ในชีตด้วย" → [data-qc-act="mark-fail-save"] saveQc
 * {…, result: 'fail', note}; [data-qc-act="mark-back"]. Done: [data-qc-mark-done="pass|fail"] "ทำแล้ว · ผ่าน — <ชื่อ> HH:MM"
 * (+ [data-qc-mark-note]), the open-sheet anchor for people who may do it, [data-qc-act="unmark"] "ยกเลิกรายการ" → cancelQc
 * {machineId, date, baseVersion} for the doer today and the Supervisor. Only canDo people and the Supervisor get buttons
 * ([data-qc-mark-status] for the others). Status everywhere reads record.result (QcEngine.resultOf): ผ่าน / ไม่ผ่าน / ยังไม่ทำ /
 * รอ Supervisor บันทึกการจัดคน (state 'waiting'). Settings in link mode: "เครื่องและลิงก์ชีต" (per year: วางลิงก์ / เปลี่ยนลิงก์ →
 * the link sheet [data-qc-in="link-label|link-year|link"] → [data-qc-act="link-save"] = linkQcFile {machineId | null, label?,
 * year, link} — no probe, no fp; เปิดดู [data-qc-open-file] from getQcAdmin, memory only) and "จุด QC". Hidden unless
 * config.canWrite: write switches, ทดลองเขียน, the QC names card, อัปเดตจากชีต, probe details, retry / sync texts, auto-push.
 *
 * Data: core.domain('qc', {persist: true}) = {version, config, today, records, range} — getQc {from: the 1st of the previous
 * month, to: the last day of this month (of the server's today once known, else the device's), knownVersion?} (knownVersion
 * only when the stored range is that range). Fetched on show, when the heartbeat's versions.qc differs (onStale), on login
 * (the first heartbeat) and on 'online'; '' remote = no QC configuration: nothing is fetched unless the screen is shown, and
 * stored data of an older version is emptied. A getData answer of a server without 'qc' empties the domain. Own writes apply
 * their answer with touch(); the next heartbeat's versions.qc refetches. "Today" is ALWAYS domain.today.date (the server's
 * Bangkok date), never the device clock. A month outside the domain range (รายเดือน) is fetched into memory only
 * (getQc {from, to} of that month). Sheet ids exist only in memory (getQcAdmin, Supervisor, settings) — never in the domain,
 * a draft, or another screen.
 *
 * Screen (#tab-qc [data-qc-screen] data-seg="today|month|settings" data-state="loading|ready|missing|off"):
 *  - segments วันนี้ · รายเดือน · ตั้งค่า (Supervisor) as chips [data-qc-seg="today|month|settings"].
 *  - วันนี้: the day card ([data-qc-head]: date, "ทำแล้ว X จาก Y จุด", a non-working-day note [data-qc-holiday]); before the
 *    Supervisor saved the day Staff see [data-qc-waiting] "รอ Supervisor บันทึกการจัดคนของวันนี้ — ยังทำ QC ไม่ได้" and the
 *    Supervisor a hint [data-qc-waiting="sup"]. Cards per unit grouped IPD / Portable / ER / อื่นๆ ([data-qc-group="<g>"]):
 *    [data-qc-unit="<id>"] data-state (QcEngine.statusOf state), the machine, the state chip [data-qc-chip], responsible
 *    names [data-qc-who], done-by + time [data-qc-done], the sync chip [data-qc-sync]; buttons ทำ QC (do) · ดู (view) ·
 *    ลองเขียนอีกครั้ง (retry) / เขียนลงชีตตอนนี้ (sync); a unit whose machine has no template says so [data-qc-nofile].
 *  - รายเดือน: [data-qc-month="<YYYY-MM>"] with the unit select [data-qc-in="month-unit"], ‹ month › (month-prev /
 *    month-next), a legend, the day grid [data-qc-grid] of [data-qc-day="<date>"] data-state (QcEngine.monthGrid), the summary
 *    [data-qc-month-summary]; a day with a record opens its detail; Supervisor: "อัปเดตจากชีต" (month-sync =
 *    syncQc {machineId, month: 'YYYY-MM'}).
 *  - ตั้งค่า (Supervisor, the card / draft / save pattern of js/feat-plan-settings.js): [data-qc-admin] (the write
 *    permission of this spreadsheet, getQcAdmin.writeHome); cards [data-qc-card="units|machines|names"] with parts
 *    [data-qc-part="head|body|foot"], the pill [data-qc-dirty], [data-qc-error], save / discard ([data-qc-act="save" |
 *    "discard"][data-card]). Drafts in core.store.draft('qc:units' | 'qc:machines' | 'qc:names') (never a sheet id).
 *    units: rows [data-qc-set-unit="<key>"] (up / down / edit / remove, inactive ones can be returned), "เพิ่มจุด QC" →
 *    the unit sheet → saveQcConfig {units}. machines: rows [data-qc-set-machine="<id>"] with the write switch
 *    [data-qc-act="write"] (role switch), years [data-qc-year="<year>"] (file name, confirmed at / by, "เปิดไฟล์",
 *    "แทนที่" → the link sheet, "ลบ" → saveQcConfig {removeFiles} at once after a confirmation), "ผูกไฟล์ปี …", ทดลองเขียน
 *    (dry = syncQc {machineId, date: today, dryRun: true} of today's record → the dry sheet), rename / ปิดใช้งาน; "เพิ่มเครื่อง"
 *    → the link sheet with a label → saveQcConfig {machines} for label / active / write / sort (turning write on asks first).
 *    names: one English QC name per active staff member [data-qc-in="qcname"][data-name], proposals from the last probe's
 *    matches ([data-qc-act="use-match"], "ใช้ชื่อที่แนะนำทั้งหมด" = use-matches) → saveQcConfig {names} (changed only).
 *  - The link sheet ([data-qc-sheet="link"]): label (new machine) [data-qc-in="link-label"], the pasted link
 *    [data-qc-in="link"], ตรวจไฟล์ (probe = probeQc {link}) → the file's facts or the Thai reason of `fail`; year select
 *    [data-qc-in="link-year"] (default yearGuess) → ยืนยันผูกไฟล์ (link = linkQcFile {machineId | null, label?, year, link,
 *    fp}). The pasted link lives in this sheet's input only.
 *
 * QC sheet ([data-qc-sheet="form"]) built from the machine's template (machine.file.tpl): ผ่านทั้งหมด (all-pass: every
 * item to its default), groups [data-qc-group-head="<gi>"] (collapsible, data-qc-act="group"), items
 * [data-qc-item="<i>"] data-value="Y|N|A|" with a 3-way toggle (44 px buttons [data-qc-val="Y|N|A"], role radio; a failed
 * item is tinted and says "ไม่ผ่าน"), the warm-up steps + [data-qc-in="warm"], Corrective action [data-qc-in="corrective"]
 * (appears and is required while any item is N), the second person [data-qc-in="by2"] (active staff with a QC name when
 * the server tells — config.named, or the Supervisor's names map — else every active staff member; never me or the doer),
 * the notice [data-qc-noname] when I have no QC name (saving still allowed), [data-qc-error], บันทึก QC (save). The
 * in-progress answers live in core.store.draft('qc:form') until saved (restored for the same machine, day and template).
 * The view sheet ([data-qc-sheet="view"]): chips, the sync explanation [data-qc-sync-text] (Thai text per sync state /
 * blocked code; the Supervisor also sees sync_note), who / when, failed items, corrective, warm-up, every answer (in a
 * <details>), แก้ไข (edit: same day, source app, by the doer or the Supervisor), ลองเขียนอีกครั้ง / เขียนลงชีต (retry /
 * sync), Supervisor: ยกเลิกรายการนี้ (cancel = cancelQc {machineId, date, baseVersion}; an 'undo' answer is followed by
 * syncQc). The unit sheet [data-qc-sheet="unit"] ([data-qc-uf="label|group|rule|machine|days"], apply) and the dry sheet
 * [data-qc-sheet="dry"] ([data-qc-dry-row]) complete the set; all kinds share ONE element on <body> ([data-qc-sheet]).
 *
 * Saving: saveQc {machineId, date: today, answers, tpl: template hash, warmup, corrective, by2, baseVersion (0 = new)} with
 * a requestId kept for the same payload (a retry after a lost answer is replayed, never stored twice). A VALIDATION with
 * details.tpl (the template changed) adopts the new template, carries the answers by label and asks to check again; a
 * CONFLICT with details.record shows that record; FORBIDDEN / NOT_FOUND refetch. A saved record with sync 'pending' is
 * pushed at once: syncQc {machineId, date} with {attempts: 1} ("กำลังเขียนลงชีต…"); 'syncing' → getQc every 5 s for at
 * most 60 s (core.poll). Other devices never push by themselves, except a responsible person / the Supervisor when a
 * today's record has been pending (or failed, tries < 5) for more than 2 minutes on this device (0–20 s jitter, once per
 * record state). Opening the QC sheet of a unit of today without a record (online) pulls once per machine per 10 minutes:
 * syncQc {machineId, date} → 'adopted' shows the sheet's entry instead ("ทำแล้วในชีต").
 *
 * Reminders (signature pattern of syncClashes in js/feat-roster.js; recomputed on 'data', 'login', 'role' and by the badge):
 * banner 'qc-due' (my required units of today without a record whose machine has a template: "QC วันนี้ยังไม่ได้ทำ: …",
 * action ทำ QC = the QC sheet of the first one; screens station + qc) · 'qc-team' (Supervisor, device date = today and
 * device time ≥ 09:00: "QC วันนี้ยังไม่ครบ N จุด") · 'qc-attn' (Supervisor: today's records with an N, conflict, blocked or
 * failed) · the badge = my due units (Supervisor: + attention).
 * Services: core.provide('qc.myDay', (date, name) → plan lines of today only: {icon: 'check-circle', tone 'warn'|'neutral',
 * main 'QC <unit> (<machine>)', sub}) — js/app.js myPlanLines appends them while serverHas('qc') · core.provide('qc',
 * {open(unitId) → bool}) (the QC sheet, or the detail when done). Station panel core.station.addPanel({id: 'qc', order: 30})
 * "QC วันนี้" ([data-qc-panel] with [data-qc-unit] rows, ทำ QC where allowed, "ดูทั้งหมด" = open-screen) — only while the
 * selected date equals the server's today.
 * Offline: the cached domain is shown read-only (caption [data-qc-cached]); every write goes through core.requireInternet().
 *
 * DOM hooks for tests (keep stable): [data-qc-screen] (data-seg, data-state) · [data-qc-seg] · [data-qc-unit="<id>"]
 * (data-state) · [data-qc-act] = do · view · edit · save · all-pass · group · sync · retry · cancel · month-sync ·
 * month-prev · month-next · probe · link · dry · write · add-unit · add-machine · add-year · replace-file · remove-file ·
 * rename-machine · toggle-machine · use-match · use-matches · save · discard · toggle · reload · open-screen · apply-unit ·
 * u-up · u-down · u-edit · u-remove · u-return · m-up · m-down · probe-again · close · [data-qc-item="<i>"] (data-value) ·
 * [data-qc-val] · [data-qc-sheet] (= form | view | unit | link | dry) · [data-qc-panel] · [data-qc-day="<date>"] (data-state)
 * · [data-banner="qc-due"] (core) · [data-qc-in="…"] · [data-qc-card] / [data-qc-part] · [data-qc-sync-text].
 * Every async flow runs through core.spawn / core.track and re-checks core.alive() after each await.
 * ===================================================================== */
(function () {
  'use strict';

  const App = window.App;
  if (!App || typeof App.register !== 'function' || !App.core) return;   // app.js did not start (boot guard)
  const QE = window.QcEngine;
  if (!QE) return;   // the engine did not load: no screen (the core shows no QC line without the services)

  const ID = 'qc';
  const SEGS = [{ id: 'today', label: 'วันนี้' }, { id: 'month', label: 'รายเดือน' }, { id: 'settings', label: 'ตั้งค่า', sup: true }];
  const EMPTY = { version: '', config: null, today: null, records: [], range: null };
  const POLL_MS = 5000;
  const POLL_MAX_MS = 60000;
  const PULL_EVERY_MS = 10 * 60 * 1000;
  const STALE_MS = 2 * 60 * 1000;
  const JITTER_MS = 20000;
  const TEAM_HOUR = 9;
  const LABEL_MAX = 40;
  const MIN_YEAR = 2020;
  const MAX_YEAR = 2100;
  const CARDS = ['units', 'machines', 'names'];
  const DRAFT_FORM = 'qc:form';
  const DRAFT_PREFIX = 'qc:';
  const BANNER_DUE = 'qc-due';
  const BANNER_TEAM = 'qc-team';
  const BANNER_ATTN = 'qc-attn';
  const BANNER_LINKS = 'qc-links';   // fix round 1 (UX n9): next year's links missing (Supervisor, from 15 December)
  const LATE_DAYS = 62;              // fix round 1 (S3): the Supervisor may mark a day up to 62 days back
  const PREF_PANEL = 'qc.panelOpen'; // fix round 1 (UX M1): the วันนี้ panel expanded (per device)
  const PREF_ACK = 'qc.attnAck';     // fix round 1 (UX m11): the acknowledged fail banner (date | machines)
  const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
  const YMD = /^\d{4}-\d{2}-\d{2}$/;
  const RULE_LINES = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const WEEK_HEAD = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
  const MONTHS_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

  const MSG = {
    title: 'QC ประจำวัน',
    waiting: 'รอ Supervisor บันทึกการจัดคนของวันนี้ — ยังทำ QC ไม่ได้',
    waitingSup: 'ยังไม่ได้บันทึกการจัดคนของวันนี้ — ระบบยังไม่เตือนใคร (Supervisor ทำ QC แทนได้ทุกจุด)',
    holiday: 'วันนี้ไม่ใช่วันทำการ — ไม่บังคับทำ QC (ทำได้ถ้าต้องการ)',
    noConfig: 'ยังไม่ได้ตั้งค่าจุด QC',
    noConfigSup: 'เพิ่มเครื่องกับลิงก์ไฟล์ชีต แล้วตั้งจุด QC ในแท็บ ตั้งค่า',
    noConfigStaff: 'รอ Supervisor ตั้งค่าจุด QC',
    noFile: 'เครื่องนี้ยังไม่ได้ผูกไฟล์ชีต — ยังทำ QC ในแอปไม่ได้',
    noQcName: 'ยังไม่มีชื่อของคุณในรายชื่อ QC ของชีต — แจ้ง Supervisor',
    noQcNameSub: 'บันทึกได้ตามปกติ แต่จะเขียนลงชีตได้เมื่อ Supervisor ตั้งชื่อให้',
    allPass: 'ผ่านทั้งหมด',
    needAll: n => 'ยังไม่ได้ตอบ ' + n + ' ข้อ — ตอบให้ครบทุกข้อ (หรือกด ผ่านทั้งหมด)',
    needCorrective: 'มีข้อไม่ผ่าน — กรุณาใส่ Corrective action (1–300 ตัวอักษร)',
    correctiveLong: 'Corrective action ยาวได้ไม่เกิน 300 ตัวอักษร',
    saving: 'กำลังบันทึก…',
    saved: '✅ บันทึก QC แล้ว',
    savedSync: '✅ บันทึก QC แล้ว — กำลังเขียนลงชีต…',
    cached: 'ข้อมูลที่บันทึกไว้ในเครื่อง (ยังไม่ได้อัปเดต)',
    loadFailed: 'โหลดข้อมูล QC ไม่สำเร็จ',
    connection: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ — ลองอีกครั้ง',
    maybeSaved: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ — กด บันทึก QC อีกครั้งได้ (ระบบไม่บันทึกซ้ำ)',
    syncLater: 'บันทึกในแอปแล้ว แต่ยังเขียนลงชีตไม่ได้ตอนนี้ — แอปจะลองเขียนให้อีกครั้ง',
    tplChanged: 'แบบฟอร์มในชีตเปลี่ยน — ตรวจรายการอีกครั้งแล้วกดบันทึก',
    conflict: 'มีคนบันทึก QC ของเครื่องนี้วันนี้แล้ว — แสดงรายการล่าสุด',
    goneForm: 'มีคนบันทึก QC ของเครื่องนี้วันนี้แล้ว',
    pulled: 'มีคนบันทึก QC วันนี้ไว้ในชีตแล้ว — แอปดึงมาแสดง',
    netFail: 'บันทึกไม่สำเร็จเพราะเชื่อมต่อเซิร์ฟเวอร์ไม่ได้ — การแก้ไขยังอยู่ กด "บันทึก" อีกครั้ง',
    unsaved: 'ยังไม่ได้บันทึก',
    leave: names => 'ยังไม่ได้บันทึก: ' + names.join(', ') + '\nการแก้ไขยังเก็บไว้ในเครื่องนี้ — ออกจากหน้านี้หรือไม่?',
    adminFailed: 'โหลดข้อมูลไฟล์ชีตไม่สำเร็จ',
    writeHomeOn: 'สเปรดชีตนี้ได้รับอนุญาตให้เขียนไฟล์ QC จริงแล้ว — เครื่องที่เปิด "เขียนลงชีต" จะเขียนลงไฟล์ของเครื่องนั้น',
    writeHomeOff: 'สเปรดชีตนี้ยังเขียนได้เฉพาะไฟล์สำเนา (ชื่อไฟล์มีคำว่า สำเนา หรือ copy) — เจ้าของระบบเปิดสิทธิ์ใน Apps Script ก่อนใช้กับไฟล์จริง',
    writeOnConfirm: names => 'เปิด "เขียนลงชีต" ของ ' + names.join(', ') + '\nแอปจะเขียนผล QC ลงไฟล์ชีตของปีนี้ของเครื่องนั้น (เฉพาะช่องของวันนี้)',
    writeNeedsFile: label => label + ': ต้องผูกไฟล์ของปีนี้ก่อนเปิด "เขียนลงชีต"',
    removeLinkConfirm: (label, y) => 'ลบลิงก์ปี ' + (y + 543) + ' ของเครื่อง ' + label + '\nไฟล์ชีตไม่ถูกลบหรือแก้ไข — ผู้ตรวจจะเปิดชีตจากแอปไม่ได้จนกว่าจะวางลิงก์ใหม่',
    removeFileConfirm: (label, y) => 'ลบไฟล์ปี ' + (y + 543) + ' ออกจากเครื่อง ' + label + '\nรายการ QC ที่บันทึกแล้วยังอยู่ ไฟล์ชีตไม่ถูกแก้',
    cancelConfirmSheet: 'ลบรายการนี้ออกจากแอป (ไฟล์ชีตไม่ถูกแก้)',
    cancelConfirmApp: 'ลบรายการนี้ และคืนช่องในชีตที่แอปเคยเขียนให้เหมือนก่อนเขียน\nช่องที่มีคนแก้ในชีตภายหลังจะไม่ถูกแตะ',
    dryNeedRecord: 'ต้องมีรายการ QC ของวันนี้ของเครื่องนี้ก่อน',
    linked: (label, y) => '✅ ผูกไฟล์ปี ' + (y + 543) + ' กับเครื่อง ' + label + ' แล้ว',
    probeHint: 'ระบบเปิดไฟล์เพื่อตรวจว่าเป็นแบบฟอร์ม QC เท่านั้น (อ่านอย่างเดียว ไม่แก้ไฟล์)',
    needLink: 'วางลิงก์ของไฟล์ Google Sheet ก่อน',
    needLabel: 'ใส่ชื่อเครื่อง (ไม่เกิน 40 ตัวอักษร)',
    namesHint: 'ชื่อภาษาอังกฤษตามรายชื่อในแท็บ Data ของชีต (คอลัมน์ Name) — ใช้ลงช่อง QC RT Initial',
    unitsHint: 'จุดที่ต้องทำ QC ทุกวัน ผู้รับผิดชอบ (คนที่อยู่ Station หรือสาย Portable นั้นในวันที่บันทึกการจัดคนแล้ว) และเครื่องที่ใช้',
    machinesHint: 'เครื่องละ 1 ไฟล์ต่อปี — วางลิงก์แล้วระบบตรวจว่าเป็นแบบฟอร์ม QC · "เขียนลงชีต" เริ่มต้นปิด',
    cancelHint: 'ยกเลิกรายการที่ลงผิด: เปิดรายการจากแท็บ วันนี้ หรือ รายเดือน แล้วกด "ยกเลิกรายการ"',
    // R7 §11 link mode
    step1: '1. กด เปิดชีต QC แล้วติ๊กในชีตตามปกติ (Quick Check List Box, Tube Warm Up, เลือกชื่อผู้ตรวจ)',
    step2: '2. กลับมาที่แอป แล้วกด ติ๊กแล้ว · ผ่าน (หรือ มีข้อไม่ผ่าน)',   // fix round 1 n7
    step3: 'ชีตจะเปิดที่ช่องติ๊ก Quick Check ของวันนี้ · ถ้าเดือนนี้ถูกพับอยู่ ให้กดปุ่มกางแถวที่ขอบซ้ายของชีตก่อน',
    openSheet: 'เปิดชีต QC',
    linkLoading: 'กำลังเตรียมลิงก์…',
    linkError: 'โหลดลิงก์ไม่สำเร็จ — แตะเพื่อลองใหม่',
    linkForbidden: 'เปิดลิงก์ไม่ได้ (ไม่ได้รับผิดชอบจุดนี้วันนี้) — แตะเพื่อลองใหม่',
    noLink: 'ยังไม่ได้ตั้งลิงก์ชีตของเครื่องนี้ — แจ้ง Supervisor',
    noLinkShort: 'ยังไม่ได้ตั้งลิงก์ชีตของเครื่องนี้',
    markPass: 'ติ๊กแล้ว · ผ่าน',
    markFail: 'มีข้อไม่ผ่าน',
    noteLabel: 'ข้อที่ไม่ผ่าน และสิ่งที่แก้ไข',
    noteHint: 'อย่าลืมกรอก Corrective action ในชีตด้วย',
    needNote: 'กรุณาเขียนข้อที่ไม่ผ่าน และสิ่งที่แก้ไข (1–300 ตัวอักษร)',
    saveFail: 'บันทึก · ไม่ผ่าน',
    back: 'ย้อนกลับ',
    savedPass: '✅ บันทึกแล้ว — QC ผ่าน',
    savedFail: '✅ บันทึกแล้ว — QC ไม่ผ่าน (Supervisor จะเห็นแจ้งเตือน)',
    unmark: 'ยกเลิกรายการ',
    unmarkConfirm: 'ยกเลิกรายการ QC นี้ในแอป\nชีตไม่ถูกแก้ — ถ้าติ๊กในชีตผิด ให้แก้ในชีตเอง',
    unmarked: '🗑️ ยกเลิกรายการแล้ว',
    notMine: 'ยังไม่ทำ — ทำได้เฉพาะผู้รับผิดชอบหรือ Supervisor',
    linkModeNote: 'แอปเปิดชีต QC ให้ที่ช่องของวันนี้ แล้วผู้ตรวจติ๊กในชีตเอง — แอปไม่เขียนลงชีต',
    linkModeMachinesHint: 'เครื่องละ 1 ไฟล์ต่อปี — วางลิงก์ไฟล์ชีต QC ของเครื่อง แอปจะเปิดชีตที่ช่องของวันนั้นให้ผู้ตรวจ (ใส่ลิงก์ของปีหน้าล่วงหน้าได้)',
    linkHint: 'เปิดแท็บ Form 1_DAILY_QC ของไฟล์ แล้วคัดลอกลิงก์จากช่องที่อยู่ (หรือจากปุ่มแชร์) มาวาง — ระบบเก็บไว้ใช้เปิดชีตให้ผู้ตรวจ ไม่แก้ไฟล์',
    saveLink: 'บันทึกลิงก์',
    staleDay: 'กำลังโหลด QC ของวันนี้ — ลองอีกครั้งในอีกสักครู่',
    // fix round 2
    machineOffConfirm: (label, units) => 'ปิดใช้งาน ' + label + '\n' + (units.length
      ? 'จุด QC ที่ใช้เครื่องนี้ (' + units.join(', ') + ') จะไม่เตือนใครจนกว่าจะเปิดใช้งานอีกครั้งหรือเปลี่ยนเครื่องของจุด'
      : 'ตอนนี้ไม่มีจุด QC ที่ใช้เครื่องนี้'),
    lateHint: 'แตะวันที่ไม่ได้ทำเพื่อลงย้อนหลัง (ไม่เกิน 62 วัน)',
    // fix round 1 (UX review / §13)
    passWarn: 'ยังไม่ได้เปิดชีต QC จากแอป — ถ้าติ๊กในชีตเรียบร้อยแล้ว กด ติ๊กแล้ว · ผ่าน อีกครั้ง',
    maybeSavedMark: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ — กดปุ่มเดิมอีกครั้งได้ (ระบบไม่บันทึกซ้ำ)',
    machineInactive: 'เครื่องนี้ปิดใช้งาน — แจ้ง Supervisor',
    lateLine: 'ลงย้อนหลังโดย Supervisor — ตรวจในชีตก่อนว่าวันนั้นทำแล้วจริง',
    lateLimit: 'ลงย้อนหลังได้ไม่เกิน 62 วัน',
    latePass: 'บันทึกย้อนหลัง · ผ่าน',
    lateSaveFail: 'บันทึกย้อนหลัง · ไม่ผ่าน',
    linkSaved: (label, y) => '✅ ตั้งลิงก์ปี ' + (y + 543) + ' ของเครื่อง ' + label + ' แล้ว — กด เปิดดู เพื่อตรวจว่าเป็นไฟล์ของเครื่องนี้'
  };
  const TITLES = { units: 'จุด QC', machines: 'เครื่องและไฟล์ชีต', names: 'ชื่อผู้ตรวจในชีต' };
  const SAVED = { units: '✅ บันทึกจุด QC แล้ว', machines: '✅ บันทึกการตั้งค่าเครื่องแล้ว', names: '✅ บันทึกชื่อผู้ตรวจแล้ว' };
  const DRY_CLASS = {
    pristine: 'ช่องของวันนี้ในชีตยังว่าง — จะเขียนตามรายการด้านล่าง',
    ours: 'ช่องของวันนี้เป็นค่าที่แอปเคยเขียน — จะเขียนเฉพาะที่ต่าง',
    foreign: 'มีคนบันทึกของวันนี้ในชีตแล้ว — แอปจะไม่เขียน (ต้องแก้ไข)'
  };
  /** State chip tones (UiKit.pill) and the month cells — complete class literals (css build). */
  const STATE_TONE = { none: 'neutral', todo: 'pending', waiting: 'neutral', pass: 'ok', fail: 'danger', syncing: 'pending', attention: 'danger', sheet: 'partial', missed: 'rejected' };
  const SYNC_TONE = { ok: 'ok', off: 'neutral', pending: 'pending', undo: 'pending', conflict: 'danger', blocked: 'danger', failed: 'danger' };
  const CELL = {
    pass: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    fail: 'bg-coral-50 border-coral-300 text-coral-700',
    attention: 'bg-sun-100 border-sun-300 text-amber-900',
    syncing: 'bg-sun-50 border-sun-200 text-amber-800',
    sheet: 'bg-accent-50 border-accent-200 text-accent-800',
    missed: 'bg-white border-dashed border-coral-300 text-coral-700',
    todo: 'bg-white border-accent-400 text-ink-800',
    none: 'bg-ink-50 border-ink-100 text-slate-500',
    future: 'bg-white border-ink-100 text-ink-700'
  };
  const CELL_ICON = { pass: 'check', fail: 'alert-triangle', attention: 'alert-triangle', syncing: 'clock', sheet: 'check-circle', missed: 'minus' };
  const TOGGLE_BASE = 'inline-flex items-center justify-center w-11 h-11 shrink-0 rounded-xl border-2 font-display text-sm font-semibold leading-5 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 disabled:opacity-50';
  const TOGGLE_ON = { Y: 'bg-emerald-700 border-emerald-700 text-white', N: 'bg-coral-600 border-coral-600 text-white', A: 'bg-ink-600 border-ink-600 text-white' };
  const TOGGLE_OFF = 'bg-white border-ink-200 text-ink-700 active:bg-ink-50';
  const ITEM_ROW = 'flex items-center gap-2 px-3 py-1.5 min-h-[56px]';
  const ITEM_FAILED = 'bg-coral-50';
  const SWITCH_ON = 'bg-emerald-50 border-emerald-300 text-emerald-800';
  const SWITCH_OFF = 'bg-white border-ink-200 text-ink-700';

  let C = null;                 // App.core (set in init)
  let dom = null;               // core.domain('qc')
  let root = null;              // the screen's <section>
  let memo = { ref: undefined, val: null };
  /** fix round 2 (R2-1): the DEVICE day of the last getQc answer ('' = none since login). A cached earlier day reminds nobody
   *  until getQc has answered on this device day — also for an app left open overnight. */
  let freshDay = '';

  /** Screen state (memory only). */
  const ui = { seg: '', month: '', unitId: '', open: {}, machineOpen: {} };
  /** A month outside the domain range (รายเดือน): fetched into memory. */
  const monthMem = { key: '', seq: 0, loading: false, error: null, records: null };
  /** Holidays of months the plan does not cover (plan.fetchStats), month → 'loading' | Map. */
  const holMem = new Map();
  /** Sync orchestration (memory). */
  const sync = { inflight: new Set(), pollCancel: null, pollUntil: 0, pollKeys: new Set(), pulled: new Map(), seen: new Map(), timers: new Map(), tried: new Set() };
  /** The one sheet element and its current content. */
  const sheet = { el: null, kind: '', machineId: '', date: '', unitId: '', notice: '' };
  /** The QC form (null while no form is open). */
  let form = null;
  /** R7 §11: the unit sheet of link mode (null while closed). */
  let mark = null;
  /** R7 §11: getQcLink urls, machine|date → {state: loading|ready|none|error|forbidden, url} — memory only. */
  const linkMem = new Map();
  /** getQcAdmin (Supervisor; memory only — the only place sheet ids live). */
  const admin = { data: null, loading: false, error: null, seq: 0 };
  /** Settings: drafts per card, busy / error per card. */
  const set = { user: '', draft: { units: null, machines: null, names: null }, busy: {}, error: {}, newSeq: 0 };
  /** The last probe's name proposals (memory): staff name → QC name. */
  let matches = {};
  /** The link / unit / dry sheets. */
  const link = { machineId: '', year: 0, text: '', label: '', busy: '', result: null, error: '', seq: 0 };
  const unitEd = { key: '', fields: null, error: '', groupTouched: false };
  const dry = { machineId: '', busy: false, result: null, error: '' };
  /** Reminder signatures. */
  const sig = { due: null, team: null, attn: null, links: null };

  /* ---------------------------------------------------------------- small helpers */
  const U = () => C.U;
  const K = () => C.Kit.cls;
  const kit = () => C.Kit;
  const esc = s => C.esc(s);
  const icon = (n, c) => C.Kit.icon(n, c || 'w-5 h-5');
  const me = () => (C ? C.myName() : '');
  function isSup() { return !!C && C.isSup(); }
  function on() { return !!C && !!C.state.session && C.serverHas('qc'); }
  function deviceOffline() { return navigator.onLine === false; }
  function sessionError(e) { return !!e && (e.code === 'AUTH_REQUIRED' || e.code === 'PASSWORD_CHANGE_REQUIRED'); }
  function apiCode(e) { return e && e.name === 'ApiError' ? e.code : ''; }
  function s(v, max) { return typeof v === 'string' ? v.slice(0, max || 200) : ''; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function own(o, k) { return !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k); }
  function isYmd(v) { return typeof v === 'string' && YMD.test(v) && U().isValidYmd(v); }
  function intOf(v, dflt) { const n = Number(v); return Number.isInteger(n) ? n : dflt; }
  function json(v) { return JSON.stringify(v === undefined ? null : v); }
  function clone(v) { return v === undefined || v === null ? v : JSON.parse(JSON.stringify(v)); }
  function norm(v) { return QE.collapse(v); }
  function dateText(d) { return U().thaiDateShort(d, { weekday: true }); }
  function monthText(m) { return /^\d{4}-\d{2}$/.test(m) ? MONTHS_FULL[+m.slice(5, 7) - 1] + ' ' + (+m.slice(0, 4) + 543) : '-'; }
  function stationName(id) { const st = U().stationById(id); return st ? st.name : id; }
  function ruleText(rule) {
    if (!rule) return '-';
    if (rule.kind === 'line') return 'Portable สาย ' + rule.line;
    return rule.station ? 'Station ' + stationName(rule.station) : 'ยังไม่ได้เลือก';
  }
  function cssEsc(v) { return window.CSS && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&'); }
  function errText(e) {
    if (!e) return '';
    if (e.name !== 'ApiError') return (e && e.message) || 'เกิดข้อผิดพลาด';
    if (C.Api.isTransient(e)) return e.code === 'BUSY' ? e.message : MSG.connection;
    return e.message || 'เกิดข้อผิดพลาด';
  }
  function toastError(e) {
    if (sessionError(e)) return;
    if (e && e.name !== 'ApiError') console.error('[qc]', e);
    C.toast('⚠️ ' + errText(e), 0, { error: true });
  }
  function nowYear() { const t = todayDate() || U().todayStr(); return +t.slice(0, 4); }
  function staffNames() { return C.staff().map(x => x.name); }

  /* ---------------------------------------------------------------- cleaning (server answers, persisted copies) */
  function cleanTpl(t) {
    if (!t || typeof t !== 'object') return null;
    const groups = arr(t.groups).map(g => (g && typeof g === 'object' ? {
      name: s(g.name, 80),
      items: arr(g.items).filter(it => it && typeof it.label === 'string' && it.label).slice(0, 60).map(it => ({ label: s(it.label, 120), def: it.def === 'A' ? 'A' : 'Y' }))
    } : null)).filter(g => g && g.items.length).slice(0, 20);
    if (!groups.length) return null;
    return { hash: s(t.hash, 64), groups, warmup: arr(t.warmup).filter(x => typeof x === 'string' && x).map(x => s(x, 80)).slice(0, 12) };
  }
  function cleanHeader(h) {
    const o = h && typeof h === 'object' ? h : {};
    const v = x => (typeof x === 'number' && isFinite(x) ? String(x) : s(x, 120));
    return { no: v(o.no), model: v(o.model), sn: v(o.sn), site: v(o.site) };
  }
  function cleanMachine(m) {
    if (!m || typeof m !== 'object' || !ID_RE.test(String(m.id || ''))) return null;
    const f = m.file && typeof m.file === 'object' ? m.file : null;
    const tpl = f ? cleanTpl(f.tpl) : null;
    return {
      id: String(m.id), label: s(m.label, LABEL_MAX) || String(m.id), active: m.active !== false, write: m.write === true,
      sort: Number(m.sort) || 0, version: intOf(m.version, 0),
      years: arr(m.years).map(y => intOf(y, 0)).filter(y => y >= MIN_YEAR && y <= MAX_YEAR).sort(),
      file: f && tpl ? { year: intOf(f.year, 0), header: cleanHeader(f.header), tpl } : null,
      // R7 §11: a File (verified or not) exists for the server's current year (an older server: any year)
      link: m.link === true || (m.link === undefined && arr(m.years).length > 0)
    };
  }
  function cleanRule(r) {
    const o = r && typeof r === 'object' ? r : {};
    if (o.kind === 'line') { const n = intOf(o.line, 0); if (n >= 1 && n <= 9) return { kind: 'line', line: n }; }
    const st = typeof o.station === 'string' && U().stationById(o.station) ? o.station : '';
    return { kind: 'station', station: st };
  }
  function cleanUnit(u) {
    if (!u || typeof u !== 'object' || !ID_RE.test(String(u.id || ''))) return null;
    return {
      id: String(u.id), label: s(u.label, LABEL_MAX) || String(u.id), group: QE.GROUPS.indexOf(u.group) >= 0 ? u.group : 'other',
      rule: cleanRule(u.rule), machineId: s(u.machineId, 40), days: u.days === 'all' ? 'all' : 'work', active: u.active !== false,
      sort: Number(u.sort) || 0, version: intOf(u.version, 0)
    };
  }
  function cleanNames(n) {
    if (!n || typeof n !== 'object' || Array.isArray(n)) return null;
    const out = {};
    Object.keys(n).forEach(k => { if (k && typeof n[k] === 'string' && n[k]) out[k] = n[k].slice(0, 40); });
    return out;
  }
  function cleanConfig(c) {
    if (!c || typeof c !== 'object') return null;
    const machines = arr(c.machines).map(cleanMachine).filter(Boolean);
    const units = arr(c.units).map(cleanUnit).filter(Boolean);
    return {
      machines: machines.sort((a, b) => a.sort - b.sort), units: units.sort((a, b) => a.sort - b.sort),
      myQcName: s(c.myQcName, 40), names: cleanNames(c.names),
      named: Array.isArray(c.named) ? c.named.filter(x => typeof x === 'string' && x).slice(0, 200) : null,
      canWrite: c.canWrite === true,  // R7 §11: the dormant write engine may be used (QC_WRITE_HOME); false = link mode
      start: isYmd(c.start) ? c.start : ''   // fix round 1 (S7 / UX m6): the day the system was first used ('' = no unit yet)
    };
  }
  function cleanToday(t) {
    if (!t || typeof t !== 'object' || !isYmd(t.date)) return null;
    return {
      date: t.date, working: t.working === true, saved: t.saved === true,
      units: arr(t.units).filter(u => u && typeof u === 'object' && ID_RE.test(String(u.unitId || ''))).map(u => ({
        unitId: String(u.unitId), machineId: s(u.machineId, 40), required: u.required === true,
        who: arr(u.who).filter(x => typeof x === 'string' && x).slice(0, 20), canDo: u.canDo === true,
        link: u.link !== false   // R7 §11: the machine has a File for today's year (absent: ask getQcLink)
      }))
    };
  }
  function cleanRecord(r) {
    if (!r || typeof r !== 'object' || !isYmd(r.date) || !ID_RE.test(String(r.machineId || ''))) return null;
    return {
      date: r.date, machineId: String(r.machineId), unitId: s(r.unitId, 40),
      answers: typeof r.answers === 'string' && /^[YNA?]{0,200}$/.test(r.answers) ? r.answers : '',
      tpl: s(r.tpl, 64), corrective: s(r.corrective, 600), warmup: r.warmup === true, by: s(r.by, 100), by2: s(r.by2, 100),
      at: s(r.at, 40), source: r.source === 'sheet' || r.source === 'manual' ? r.source : 'app', sync: s(r.sync, 40), syncNote: s(r.syncNote, 200),
      sheetPass: r.sheetPass === 'Pass' || r.sheetPass === 'Fail' ? r.sheetPass : '', sheetStamp: s(r.sheetStamp, 40),
      flag: r.flag === 'stamp-mismatch' ? 'stamp-mismatch' : '', version: Math.max(0, intOf(r.version, 0)),
      tries: Math.max(0, intOf(r.tries, 0)),
      result: r.result === 'pass' || r.result === 'fail' ? r.result : '',   // R7 §11
      late: r.late === true   // fix round 1 (S3): marked for a past day by the Supervisor
    };
  }
  function cleanRecords(list) {
    const out = [], keys = new Set();
    arr(list).forEach(x => {
      const r = cleanRecord(x);
      if (!r) return;
      const k = r.machineId + '|' + r.date;
      if (!keys.has(k)) { keys.add(k); out.push(r); }
    });
    return out;
  }
  function cleanRange(r) { return r && typeof r === 'object' && isYmd(r.from) && isYmd(r.to) ? { from: r.from, to: r.to } : null; }

  /** The domain's data, cleaned (memoised per data object — every write replaces it). */
  function data() {
    const raw = dom ? dom.data : null;
    if (memo.ref === raw && memo.val) return memo.val;
    const d = raw && typeof raw === 'object' ? raw : {};
    memo = { ref: raw, val: { config: cleanConfig(d.config), today: cleanToday(d.today), records: cleanRecords(d.records), range: cleanRange(d.range) } };
    return memo.val;
  }
  function todayDate() { const t = data().today; return t ? t.date : ''; }
  /** fix round 1 (UX m2): the cached "today" is an earlier day and getQc has not answered in this session yet. */
  function staleDay() { const t = data().today; const now = U().todayStr(); return !!t && t.date !== now && freshDay !== now; }
  function cfg() { return data().config; }
  function activeUnits() { const c = cfg(); return c ? c.units.filter(u => u.active) : []; }
  function unitOf(id) { const c = cfg(); return c ? c.units.filter(u => u.id === id)[0] || null : null; }
  function machineOf(id) { const c = cfg(); return c ? c.machines.filter(m => m.id === id)[0] || null : null; }
  function tplOf(machineId) { const m = machineOf(machineId); return m && m.file ? m.file.tpl : null; }
  function entryOf(unitId) {
    const t = data().today;
    const u = unitOf(unitId);
    const e = t ? t.units.filter(x => x.unitId === unitId)[0] : null;
    return e || { unitId, machineId: u ? u.machineId : '', required: false, who: [], canDo: false, link: true };
  }
  /** R7 §11: the dormant write engine may be used on this server (config.canWrite). */
  function canWrite() { const c = cfg(); return !!c && c.canWrite === true; }
  /** R7 §11: write mode = canWrite AND the machine's write switch on AND a template; everything else is link mode. */
  function writeMode(machineId) { const m = machineOf(machineId); return canWrite() && !!m && m.write && !!(m.file && m.file.tpl); }
  /** R7 §11: the unit can be opened in its official sheet today (today.units[].link and the machine's link). */
  function hasLink(unitId) {
    const u = unitOf(unitId);
    const m = u ? machineOf(u.machineId) : null;
    return !!m && m.link && entryOf(unitId).link !== false;
  }
  /** R7 §11: the doer (today) or the Supervisor (any day) may cancel a manual record. */
  function canUnmark(r) { return !!r && r.source === 'manual' && (isSup() || (!!r.by && r.by === me() && r.date === todayDate())); }
  /** The record of a machine on a date: the domain, else the month in memory. */
  function recordOf(machineId, date) {
    return QE.recordFor(data().records, machineId, date) || (monthMem.records ? QE.recordFor(monthMem.records, machineId, date) : null);
  }
  function editable(r) {
    return !!r && r.source === 'app' && r.date === todayDate() && QE.syncFamily(r.sync) !== 'undo' && (isSup() || (!!r.by && r.by === me())) &&
      !!tplOf(r.machineId);
  }
  function responsibleFor(machineId) {
    const t = data().today;
    return !!t && t.units.some(u => u.machineId === machineId && u.who.indexOf(me()) >= 0);
  }
  /** Who may push / retry this record now (R7-SPEC §4.3 table). */
  function retryKind(r) {
    if (!r || r.source !== 'app' || !canWrite()) return '';   // R7 §11: no sync wording in link mode
    const f = QE.syncFamily(r.sync);
    const today = r.date === todayDate();
    if (isSup()) {
      if (f === 'undo') return 'undo';
      if (f === 'pending') return 'sync';
      if (f === 'failed' || f === 'conflict' || f === 'blocked') return 'retry';
      return '';
    }
    if (!today || !(responsibleFor(r.machineId) || r.by === me())) return '';
    if (f === 'pending') return 'sync';
    if (f === 'failed' && r.tries < QE.MAX_TRIES) return 'retry';
    return '';
  }
  function keyOf(machineId, date) { return machineId + '|' + date; }

  /* ---------------------------------------------------------------- domain loading */
  function wantRange() { return QE.monthRangeOf(todayDate() || U().todayStr()); }
  function rangeIsCurrent(r) { const w = wantRange(); return !!r && !!w && r.from === w.from && r.to === w.to; }
  function screenWants() { return !!C && (C.current() === ID || (!!sheet.el && kit().sheet.isOpen(sheet.el))); }
  function hasData() { const d = data(); return !!dom && (dom.version !== '' || !!d.range); }
  /** A heartbeat said "no QC configuration" ('') while the domain holds data of an older version: empty it. */
  function maybeClear() {
    if (!dom || !C.state.lastSync || dom.remote !== '' || dom.version === '' || screenWants()) return;
    dom.commit(dom.begin(), '', () => clone(EMPTY));
  }
  /**
   * The default range: fetched when the remote version differs from the stored one, the stored range is not the current
   * one, or force. → Promise<bool> (true when the domain holds current data; never rejects).
   */
  function loadDomain(force, full) {
    if (!on() || (C.state.user && C.state.user.mustChangePassword)) return Promise.resolve(false);
    const remote = dom.remote;
    const d = data();
    const current = rangeIsCurrent(d.range);
    if (!force && current && dom.version !== '' && dom.version === remote) return Promise.resolve(true);
    if (!force && !remote && !screenWants()) { maybeClear(); return Promise.resolve(!dom.error); }
    return dom.load(version => {
      const w = wantRange();
      const params = { from: w.from, to: w.to };
      if (current && version && !full) params.knownVersion = version;
      return C.call('getQc', params).then(r => {
        if (!r || typeof r !== 'object') throw new Error('bad answer');
        freshDay = U().todayStr();
        if (r.unchanged === true) return null;
        const v = typeof r.version === 'string' ? r.version : '';
        return { version: v, data: { version: v, config: cleanConfig(r.config), today: cleanToday(r.today), records: cleanRecords(r.records), range: { from: w.from, to: w.to } } };
      });
    }).then(ok => {
      // the server's today may differ from the device's: the range follows it (one more request at most)
      const t = todayDate();
      if (ok && t && !rangeIsCurrent(data().range)) return loadDomain(true);
      return !dom.error;
    }, () => false);
  }
  function refetch() { if (C) C.spawn(() => loadDomain(true)); }
  /** R7-IT BUG 1: after a config write the today block (who / required / canDo / link) must be the server's — a full getQc. */
  function refetchFull() { if (C) C.spawn(() => loadDomain(true, true)); }

  /* ---------------------------------------------------------------- applying writes */
  function withData(fn) {
    dom.touch(raw => {
      const base = raw && typeof raw === 'object' ? raw : clone(EMPTY);
      return fn(Object.assign({}, base));
    });
  }
  function applyRecord(raw) {
    const r = cleanRecord(raw);
    if (!r) return null;
    withData(d => {
      d.records = arr(d.records).filter(x => !(x && x.machineId === r.machineId && x.date === r.date)).concat([r]);
      return d;
    });
    if (monthMem.records) monthMem.records = monthMem.records.filter(x => !(x.machineId === r.machineId && x.date === r.date)).concat([r]);
    afterChange();
    return r;
  }
  function dropRecord(machineId, date) {
    withData(d => { d.records = arr(d.records).filter(x => !(x && x.machineId === machineId && x.date === date)); return d; });
    if (monthMem.records) monthMem.records = monthMem.records.filter(x => !(x.machineId === machineId && x.date === date));
    afterChange();
  }
  function applyConfig(raw) {
    const c = cleanConfig(raw);
    if (!c) return false;
    const old = cfg();
    if (old && !c.names && old.names) c.names = old.names;
    withData(d => { d.config = c; return d; });
    afterChange();
    return true;
  }
  function applyMachine(raw) {
    const m = cleanMachine(raw);
    if (!m) return null;
    withData(d => {
      const c = cleanConfig(d.config) || { machines: [], units: [], myQcName: '', names: null, named: null };
      c.machines = c.machines.filter(x => x.id !== m.id).concat([m]).sort((a, b) => a.sort - b.sort);
      d.config = c;
      return d;
    });
    afterChange();
    return m;
  }
  /** After any local write: reminders, the open sheet (touch emits no 'data' event). */
  function afterChange() {
    if (!C) return;
    syncReminders(C);
    refreshSheet();
  }

  /* ---------------------------------------------------------------- a month outside the domain range */
  function monthInDomain(month) {
    const r = data().range;
    return !!r && month + '-01' >= r.from && month + '-01' <= r.to;
  }
  function monthRecords(month) { return monthInDomain(month) ? data().records : (monthMem.key === month ? monthMem.records : null); }
  function loadMonth(month, force) {
    if (!on() || monthInDomain(month)) return;
    if (!force && monthMem.key === month && (monthMem.records || monthMem.loading || monthMem.error)) return;
    const days = QE.monthDays(month);
    if (!days.length) return;
    const my = ++monthMem.seq;
    if (monthMem.key !== month) monthMem.records = null;
    monthMem.key = month;
    monthMem.loading = true;
    monthMem.error = null;
    const alive = C.alive();
    C.spawn(async () => {
      try {
        const r = await C.call('getQc', { from: days[0], to: days[days.length - 1] });
        if (!alive() || my !== monthMem.seq) return;
        monthMem.records = cleanRecords(r && r.records);
      } catch (e) {
        if (!alive() || my !== monthMem.seq) return;
        monthMem.error = e;
      } finally {
        if (alive() && my === monthMem.seq) { monthMem.loading = false; C.render(); }
      }
    });
  }
  /** The holidays of a month: the plan's, plus a month the plan does not cover (plan.fetchStats, memory). */
  function monthHolidays(month) {
    const p = C.use('plan');
    const out = new Map();
    if (!p || typeof p.holidays !== 'function') return out;
    p.holidays().forEach((v, d) => out.set(d, v));
    const days = QE.monthDays(month);
    if (!days.length) return out;
    const covered = typeof p.covers === 'function' && p.covers(days[0], days[days.length - 1]);
    if (covered) return out;
    const got = holMem.get(month);
    if (got instanceof Map) { got.forEach((v, d) => out.set(d, v)); return out; }
    const retry = !!got && typeof got === 'object' && got.failedAt && Date.now() - got.failedAt > 60000;   // fix round 1 (UX m6)
    if ((!got || retry) && C.serverHas('plan') && typeof p.fetchStats === 'function') {
      holMem.set(month, 'loading');
      const alive = C.alive();
      C.spawn(async () => {
        let m = null;
        try { const r = await p.fetchStats(days[0], days[days.length - 1]); if (r && r.holidays instanceof Map) m = r.holidays; } catch (e) { m = null; }
        if (!alive()) return;
        holMem.set(month, m || { failedAt: Date.now() });   // a failure is never stored as "no holidays"
        if (m) C.render();
      });
    }
    return out;
  }

  /* ---------------------------------------------------------------- pushing to the sheet */
  /** syncQc {machineId, date} — push / pull / retry. opts {quiet, pull}. → the answer | null. */
  async function startSync(machineId, date, opts) {
    const o = opts || {};
    const key = keyOf(machineId, date);
    if (!on() || sync.inflight.has(key)) return null;
    if (deviceOffline()) { if (!o.quiet) C.requireInternet(); return null; }
    sync.inflight.add(key);
    rerender();
    const alive = C.alive();
    let res = null, err = null;
    try { res = await C.call('syncQc', { machineId, date }, { attempts: 1 }); } catch (e) { err = e; }
    if (!alive()) return null;
    sync.inflight.delete(key);
    if (err) {
      if (!o.quiet && !o.pull) {
        if (C.Api.isTransient(err)) C.toast('⚠️ ' + MSG.syncLater, 0, { error: true });
        else toastError(err);
      }
      if (apiCode(err) === 'FORBIDDEN' || apiCode(err) === 'NOT_FOUND') refetch();
      rerender();
      return null;
    }
    applySyncAnswer(machineId, date, res, o);
    return res;
  }
  function applySyncAnswer(machineId, date, res, o) {
    const st = res && typeof res === 'object' ? res.state : '';
    let r = null;
    if (res && res.record) r = applyRecord(res.record);
    if (st === 'removed') dropRecord(machineId, date);
    if (st === 'syncing' || (r && QE.syncFamily(r.sync) === 'pending')) startPoll(keyOf(machineId, date));
    const quiet = o.quiet || (o.pull && st !== 'adopted');
    const text = quiet ? '' : QE.serverStateText(st, res);
    if (text) {
      const bad = st === 'conflict' || st === 'blocked' || st === 'failed';
      C.toast(text, bad ? 0 : 4000, bad ? { error: true } : undefined);
    }
    rerender();
  }
  /** 'syncing' (another request holds the lease): getQc every 5 s for at most 60 s, until the record leaves 'pending'. */
  function startPoll(key) {
    sync.pollKeys.add(key);
    sync.pollUntil = Date.now() + POLL_MAX_MS;
    if (sync.pollCancel) return;
    sync.pollCancel = C.poll.every('qc-sync', POLL_MS, () => {
      const waiting = Array.from(sync.pollKeys).filter(k => {
        const p = k.split('|');
        const r = recordOf(p[0], p[1]);
        return !!r && QE.syncFamily(r.sync) === 'pending';
      });
      sync.pollKeys = new Set(waiting);
      if (!waiting.length || Date.now() > sync.pollUntil) { stopPoll(); return undefined; }
      return loadDomain(true);
    });
  }
  function stopPoll() {
    if (sync.pollCancel) { sync.pollCancel(); sync.pollCancel = null; }
    sync.pollKeys.clear();
  }
  /** Opening the QC sheet of a unit of today without a record: one pull per machine per 10 minutes. */
  function maybePull(machineId) {
    const t = todayDate();
    const m = machineOf(machineId);
    if (!t || !m || deviceOffline() || m.years.indexOf(+t.slice(0, 4)) < 0 || recordOf(machineId, t)) return;
    const k = keyOf(machineId, t);
    const last = sync.pulled.get(k) || 0;
    if (Date.now() - last < PULL_EVERY_MS) return;
    sync.pulled.set(k, Date.now());
    C.spawn(() => startSync(machineId, t, { pull: true }));
  }
  /**
   * Other devices: a responsible person / the Supervisor pushes a today's record that has been pending (or failed with
   * tries < 5) for more than 2 minutes on this device — after a 0–20 s jitter, once per record state.
   */
  function autoSync() {
    if (!on() || deviceOffline() || !C.state.user || !canWrite()) return;
    const d = data();
    if (!d.today) return;
    const now = Date.now();
    d.records.forEach(r => {
      if (r.date !== d.today.date || r.source !== 'app') return;
      const f = QE.syncFamily(r.sync);
      if (f !== 'pending' && !(f === 'failed' && r.tries < QE.MAX_TRIES)) return;
      if (!isSup() && !responsibleFor(r.machineId)) return;
      const key = keyOf(r.machineId, r.date);
      const state = key + '|' + r.version + '|' + r.sync + '|' + r.tries;
      if (sync.tried.has(state) || sync.inflight.has(key) || sync.timers.has(key)) return;
      if (!sync.seen.has(state)) sync.seen.set(state, now);
      const wait = Math.max(0, sync.seen.get(state) + STALE_MS - now) + Math.floor(Math.random() * JITTER_MS);
      const alive = C.alive();
      sync.timers.set(key, setTimeout(() => {
        sync.timers.delete(key);
        if (!alive() || !C) return;
        const cur = recordOf(r.machineId, r.date);
        if (!cur || keyOf(cur.machineId, cur.date) + '|' + cur.version + '|' + cur.sync + '|' + cur.tries !== state) { autoSync(); return; }
        sync.tried.add(state);
        C.spawn(() => startSync(cur.machineId, cur.date, { quiet: true }));
      }, wait));
    });
  }
  function clearTimers() {
    sync.timers.forEach(t => clearTimeout(t));
    sync.timers.clear();
  }

  /* ---------------------------------------------------------------- reminders (banners + badge) */
  function dueNow(d) {
    if (!d.today || !d.config) return [];
    // R7 §11: in link mode a unit can always be marked (even without a link); write mode needs the template
    return QE.dueUnits(d.today, d.records, me()).filter(u => !!unitOf(u.unitId) && (!writeMode(u.machineId) || !!tplOf(u.machineId)));
  }
  /** Banners qc-due / qc-team / qc-attn follow the data; → the badge count. */
  /** fix round 1 (UX m11): the signature of today's fail banner — acknowledged per device for that date and those units. */
  function attnSig(d, attn) { return d.today ? d.today.date + '|' + attn.map(r => r.machineId).sort().join(',') : ''; }
  function attnAcked(d, attn) { return !!attn.length && C.store.prefs.get(PREF_ACK, '') === attnSig(d, attn); }
  /**
   * fix round 1 (n9) / round 2 (N5): the links banner. Any day: active machines used by an active unit without a File for the
   * CURRENT year; from 15 December also active machines without a File for next year. → [{year, list}] (current year first).
   */
  function linksMissing(d) {
    if (!d.today || !d.config) return [];
    const y = +d.today.date.slice(0, 4);
    const used = new Set(d.config.units.filter(u => u.active).map(u => u.machineId));
    const out = [{ year: y, list: d.config.machines.filter(m => m.active && used.has(m.id) && m.years.indexOf(y) < 0) }];
    if (d.today.date.slice(5) >= '12-15') out.push({ year: y + 1, list: d.config.machines.filter(m => m.active && m.years.indexOf(y + 1) < 0) });
    return out.filter(x => x.list.length);
  }
  function syncReminders(c) {
    let due = [], team = [], attn = [], links = null, saved = true, acked = false;
    if (on() && c.state.user && !c.state.user.mustChangePassword && !staleDay()) {
      const d = data();
      if (d.today && d.config) {
        saved = d.today.saved;
        due = dueNow(d);
        if (c.isSup()) {
          const devToday = U().todayStr() === d.today.date && new Date().getHours() >= TEAM_HOUR;
          team = devToday ? QE.teamDue(d.today, d.records).filter(u => !!unitOf(u.unitId)) : [];
          attn = QE.attention(d.records, d.today.date);
          acked = attnAcked(d, attn);
          const lm = linksMissing(d);
          if (lm.length) links = lm;
        }
      }
    }
    const conf = cfg();
    if (acked) attn = [];
    const sDue = json(due.map(u => u.unitId).concat(due.map(u => (unitOf(u.unitId) || {}).label)));
    if (sDue !== sig.due) {
      sig.due = sDue;
      c.banners.set(BANNER_DUE, due.length ? {
        text: QE.dueBannerText(due, conf), tone: 'warn', icon: 'check-circle', order: 30, screens: ['station', ID],
        actionLabel: 'ทำ QC',
        action: () => { const now = dueNow(data()); if (now.length) openUnit(now[0].unitId); }
      } : null);
    }
    const sTeam = json(team.map(u => u.unitId).concat([saved]));
    if (sTeam !== sig.team) {
      sig.team = sTeam;
      c.banners.set(BANNER_TEAM, team.length ? {
        text: QE.teamBannerText(team.length, saved), tone: 'info', icon: 'clock', order: 31, screens: ['station', ID],
        actionLabel: 'ดู', action: cc => { ui.seg = 'today'; cc.go(ID); }
      } : null);
    }
    const sAttn = json(attn.map(r => [r.machineId, r.sync, QE.resultOf(r)]).concat([canWrite()]));
    if (sAttn !== sig.attn) {
      sig.attn = sAttn;
      // link mode: "QC ไม่ผ่านวันนี้ N จุด" + "<unit> (<machine>)"; [รับทราบ] hides it for this date and these units (m11)
      c.banners.set(BANNER_ATTN, attn.length ? {
        text: canWrite() ? QE.attnBannerText(attn, conf) : QE.failBannerText(attn, conf), tone: 'danger', icon: 'alert-triangle', order: 32, screens: ['station', ID],
        actionLabel: 'รับทราบ', action: cc => { ackAttn(); syncReminders(cc); cc.render(); }   // R7-IT BUG 2: the nav badges too
      } : null);
    }
    const sLinks = links ? json(links.map(x => [x.year, x.list.map(m => m.id)])) : '';
    if (sLinks !== sig.links) {
      sig.links = sLinks;
      c.banners.set(BANNER_LINKS, links ? {
        text: QE.linksBannerLines(links.map(x => ({ year: x.year, n: x.list.length }))), tone: 'info', icon: 'table', order: 33, screens: ['station', ID],
        actionLabel: 'ตั้งค่า', action: cc => { ui.seg = 'settings'; ui.open.machines = true; cc.go(ID, { seg: 'settings' }); }
      } : null);
    }
    return due.length + attn.length;
  }
  /** [รับทราบ] of the fail banner: remembered per device for today's date and the failed units of now. */
  function ackAttn() {
    const d = data();
    if (!d.today) return;
    C.store.prefs.set(PREF_ACK, attnSig(d, QE.attention(d.records, d.today.date)));
    sig.attn = null;
  }

  /* ---------------------------------------------------------------- services */
  function myDay(date, name) {
    if (!on()) return [];
    const d = data();
    if (!d.today || !d.config || date !== d.today.date) return [];
    return QE.myDayLines(d.today, d.config, d.records, name || me());
  }
  const service = Object.freeze({
    /** The QC sheet of a unit (or its detail when done). → bool */
    open(unitId) { return C && on() ? openUnit(unitId) : false; }
  });

  /* ---------------------------------------------------------------- chips */
  function stateChip(state, extra) {
    const label = QE.stateLabel(state);
    return label ? `<span data-qc-chip="${esc(state)}"${extra || ''}>${kit().pill(label, STATE_TONE[state] || 'neutral', state === 'pass' || state === 'sheet' ? 'check' : state === 'fail' || state === 'attention' ? 'alert-triangle' : state === 'waiting' ? 'clock' : '')}</span>` : '';
  }
  function syncChip(r) {
    if (!r) return '';
    const label = QE.syncLabel(r);
    const f = r.source === 'sheet' ? 'sheet' : QE.syncFamily(r.sync);
    return label ? `<span data-qc-sync="${esc(f)}">${kit().pill(label, f === 'sheet' ? 'partial' : SYNC_TONE[f] || 'neutral')}</span>` : '';
  }
  function doneLine(r) {
    if (!r) return '';
    const t = QE.timeText(r.source === 'sheet' && r.sheetStamp ? r.sheetStamp : r.at);
    const who = r.by ? (r.by === me() ? 'คุณ' : r.by) : (r.source === 'sheet' ? 'ในชีต' : '');
    if (QE.isLate(r)) return QE.lateText(r, me());   // fix round 2 (R2-4): "ลงย้อนหลังโดย <name> เมื่อ <d MMM HH:MM น.>"
    return ['ทำโดย ' + (who || '-') + (r.by2 ? ' กับ ' + (r.by2 === me() ? 'คุณ' : r.by2) : ''), t].filter(Boolean).join(' · ');
  }

  /* ---------------------------------------------------------------- the screen */
  function renderScreen(el) {
    if (!el || !C) return;
    const k = K();
    if (!on()) { paint(el, `<div class="space-y-3" data-qc-screen data-seg="${esc(ui.seg)}" data-state="off"></div>`); return; }
    if (!ui.seg || (ui.seg === 'settings' && !isSup())) ui.seg = 'today';
    const d = data();
    let state = 'ready';
    let body = '';
    if (!d.config && !d.today) {
      if (dom.loading || (!dom.error && !hasData())) { state = 'loading'; body = `<div class="${k.card}">${kit().skeleton(5)}</div>`; }
      else { state = 'missing'; body = errorCard(dom.error); }
    }
    let html = segChips();
    if (state === 'ready') {
      if (dom.error && hasData()) html += `<p class="flex items-center gap-2 px-1 ${k.textCaption}" data-qc-cached>${icon('cloud-off', 'w-4 h-4 shrink-0')}<span>${esc(MSG.cached)}</span></p>`;
      if (ui.seg === 'month') body = monthHtml();
      else if (ui.seg === 'settings') body = settingsHtml();
      else body = todayHtml();
    }
    paint(el, `<div class="space-y-3 md:max-w-2xl md:mx-auto min-w-0" data-qc-screen data-seg="${esc(ui.seg)}" data-state="${state}">${html}${body}</div>`);
  }
  function segChips() {
    const k = K();
    return `<div class="flex gap-2 overflow-x-auto overscroll-x-contain pb-1" role="group" aria-label="มุมมอง QC">` +
      SEGS.filter(x => !x.sup || isSup()).map(x => {
        const sel = x.id === ui.seg;
        return `<button type="button" class="${k.chip} ${sel ? k.chipOn : k.chipOff} shrink-0" data-qc-seg="${x.id}" aria-pressed="${sel}">${esc(x.label)}</button>`;
      }).join('') + `</div>`;
  }
  function errorCard(e) {
    const k = K();
    return `<div class="${k.card} space-y-3" data-qc-error-card>` + kit().empty({ icon: 'cloud-off', title: MSG.loadFailed, hint: errText(e) || MSG.connection }) +
      `<button type="button" class="${k.btn} ${k.btnSecondary} w-full" data-qc-act="reload">${icon('refresh')}ลองอีกครั้ง</button></div>`;
  }
  /** setHtml keeping the focus (and the caret) on the control the user was in (same data-qc-* attributes). */
  function paint(el, html) {
    if (!el) return;
    const a = document.activeElement;
    let sel = '', start = null, end = null;
    if (a && el.contains(a)) {
      const attrs = ['data-qc-in', 'data-qc-seg', 'data-qc-act', 'data-qc-day'];
      for (const n of attrs) {
        if (a.hasAttribute(n)) {
          sel = '[' + n + '="' + cssEsc(a.getAttribute(n)) + '"]';
          ['data-name', 'data-id', 'data-card', 'data-key', 'data-year'].forEach(x => { if (a.hasAttribute(x)) sel += '[' + x + '="' + cssEsc(a.getAttribute(x)) + '"]'; });
          break;
        }
      }
      try { if (typeof a.selectionStart === 'number') { start = a.selectionStart; end = a.selectionEnd; } } catch (e) { /* not a text field */ }
    }
    C.setHtml(el, html);
    if (sel && !el.contains(document.activeElement)) {
      const n = el.querySelector(sel);
      if (n) {
        try { n.focus({ preventScroll: true }); if (start !== null && typeof n.setSelectionRange === 'function') n.setSelectionRange(start, end); } catch (e) { /* ignore */ }
      }
    }
  }
  function rerender() {
    if (!C) return;
    C.render();
    refreshSheet();
  }

  /* ---- วันนี้ */
  function todayHtml() {
    const k = K();
    const d = data();
    const t = d.today;
    const units = activeUnits();
    if (!d.config || !units.length) {
      const sup = isSup();
      return `<div class="${k.card} space-y-2" data-qc-empty="config">` + kit().empty({ icon: 'check-circle', title: MSG.noConfig, hint: sup ? MSG.noConfigSup : MSG.noConfigStaff }) +
        (sup ? `<button type="button" class="${k.btn} ${k.btnTonal} w-full" data-qc-seg="settings">${icon('sliders')}ไปที่ตั้งค่า</button>` : '') + `</div>`;
    }
    const date = t ? t.date : '';
    const done = units.filter(u => !!recordOf(u.machineId, date)).length;
    let head = `<section class="${k.card} space-y-3" data-qc-head>` +
      `<div class="flex items-start gap-3"><span class="${k.listIcon} ${k.listIconBrand}">${icon('check-circle')}</span>` +
      `<div class="min-w-0 flex-1"><h2 class="${k.titleCard}">QC วันนี้</h2>` +
      `<p class="${k.textMeta}">${esc(t ? dateText(t.date) : '-')} · <span class="whitespace-nowrap" data-qc-count="${done}/${units.length}">ทำแล้ว ${done} จาก ${units.length} จุด</span></p></div></div>`;
    if (t && !t.working) head += `<p class="${k.note}" data-qc-holiday>${icon('calendar-off', 'w-5 h-5 shrink-0 mt-0.5 text-ink-500')}<span class="min-w-0">${esc(MSG.holiday)}</span></p>`;
    if (t && !t.saved && t.units.some(e => e.required === true)) {   // fix round 2 (N2): only on a required day
      head += isSup()
        ? `<p class="${k.banner} ${k.bannerInfo}" data-qc-waiting="sup">${icon('info', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">${esc(MSG.waitingSup)}</span></p>`
        : `<p class="${k.banner} ${k.bannerWarn}" data-qc-waiting>${icon('clock', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">${esc(MSG.waiting)}</span></p>`;
    }
    head += `</section>`;
    const groups = QE.unitsByGroup(units).map(g =>
      `<section class="space-y-2" data-qc-group="${esc(g.group)}"><h3 class="${k.sectionLabel} pb-0">${esc(g.label)}</h3>` +
      g.units.map(u => unitCardHtml(u, date)).join('') + `</section>`).join('');
    return head + groups + `<p class="px-1 ${k.textCaption}">${esc(MSG.cancelHint)}</p>`;
  }
  function unitCardHtml(u, date) {
    const k = K();
    const e = entryOf(u.id);
    const m = machineOf(u.machineId);
    const r = date ? recordOf(u.machineId, date) : null;
    const t = data().today;
    const st = QE.statusOf(r, e.required, t ? t.saved : undefined);
    const wm = writeMode(u.machineId);
    const tpl = m && m.file ? m.file.tpl : null;
    const who = e.who.length ? e.who.map(n => (n === me() ? n + ' (คุณ)' : n)).join(', ') : (t && !t.saved ? 'รอการจัดคน' : '-');
    let html = `<article class="${k.card} space-y-2" data-qc-unit="${esc(u.id)}" data-state="${st.state}">` +
      `<div class="flex items-start gap-2"><div class="min-w-0 flex-1"><h4 class="${k.titleCard} break-words">${esc(u.label)}</h4>` +
      `<p class="${k.textMeta} break-words">เครื่อง ${esc(m ? m.label : '-')}</p></div>` +
      `<div class="shrink-0 pt-0.5">${stateChip(st.state)}</div></div>` +
      `<p class="flex items-start gap-1.5 ${k.textMeta}" data-qc-who>${icon('users', 'w-4 h-4 shrink-0 mt-0.5')}<span class="min-w-0 break-words">ผู้รับผิดชอบ: ${esc(who)}</span></p>`;
    if (r) {
      const nFail = QE.failedCount(r.answers);
      // the sync chip only when it says more than the state chip (pass / fail + "เขียนลงชีตแล้ว" / "ยังไม่ได้เขียนลงชีต")
      const sc = QE.syncLabel(r) !== QE.stateLabel(st.state) ? syncChip(r) : '';
      const extra = sc + (nFail && st.state !== 'fail' ? kit().pill('ไม่ผ่าน ' + nFail + ' ข้อ', 'danger') : '');
      html += `<p class="${k.textBody} break-words" data-qc-done>${esc(doneLine(r))}</p>` +
        (extra ? `<div class="flex flex-wrap items-center gap-1.5">${extra}</div>` : '') +
        (r.source === 'manual' && r.corrective ? `<p class="${k.textMeta} break-words line-clamp-2" data-qc-note>${esc(r.corrective)}</p>` : '') +
        (st.state === 'attention' && canWrite() ? `<p class="text-xs font-medium leading-4 text-coral-700 line-clamp-2" data-qc-why>${esc(QE.syncText(r))}</p>` : '');
    } else if (wm && !tpl && (e.canDo || isSup())) {
      html += `<p class="flex items-start gap-1.5 ${k.textMeta}" data-qc-nofile>${icon('alert-triangle', 'w-4 h-4 shrink-0 mt-0.5 text-amber-700')}<span class="min-w-0">${esc(MSG.noFile)}</span></p>`;
    } else if (!wm && machineInactive(u.machineId)) {   // fix round 1 (S2): a unit of an inactive machine is nobody's
      html += `<p class="flex items-start gap-1.5 ${k.textMeta}" data-qc-inactive>${icon('info', 'w-4 h-4 shrink-0 mt-0.5 text-accent-700')}<span class="min-w-0">${esc(MSG.machineInactive)}</span></p>`;
    } else if (!wm && !hasLink(u.id) && (e.canDo || isSup())) {
      html += `<p class="flex items-start gap-1.5 ${k.textMeta}" data-qc-nolink>${icon('info', 'w-4 h-4 shrink-0 mt-0.5 text-accent-700')}<span class="min-w-0">${esc(MSG.noLinkShort)}</span></p>`;
    }
    const btns = [];
    if (r) {
      const rk = retryKind(r);
      btns.push(`<button type="button" class="${k.btn} ${k.btnSecondary} ${rk ? 'shrink-0' : 'flex-1'}" data-qc-act="view" data-machine="${esc(u.machineId)}" data-date="${esc(date)}">${icon('eye')}ดู</button>`);
      if (rk) btns.push(retryBtn(r, rk, 'flex-1 min-w-0 whitespace-nowrap'));
    } else if (e.canDo && (wm ? !!tpl : true) && !staleDay()) {   // fix round 1 (m2): no ทำ QC on a cached earlier day
      btns.push(`<button type="button" class="${k.btn} ${k.btnPrimary} flex-1" data-qc-act="do" data-unit="${esc(u.id)}">${icon('check-circle')}ทำ QC</button>`);
    }
    if (btns.length) html += `<div class="flex flex-wrap gap-2">${btns.join('')}</div>`;
    return html + `</article>`;
  }
  function retryBtn(r, kind, extra) {
    const k = K();
    const busy = sync.inflight.has(keyOf(r.machineId, r.date));
    const label = busy ? 'กำลังเขียนลงชีต…' : kind === 'undo' ? 'ยกเลิกในชีตต่อ' : kind === 'sync' ? 'เขียนลงชีตตอนนี้' : 'ลองเขียนอีกครั้ง';
    return `<button type="button" class="${k.btn} ${k.btnTonal} ${extra || ''}" data-qc-act="${kind === 'retry' ? 'retry' : 'sync'}" data-machine="${esc(r.machineId)}" data-date="${esc(r.date)}"` +
      (busy ? ' disabled aria-busy="true"' : '') + `>${busy ? '' : icon('refresh')}${esc(label)}</button>`;
  }

  /* ---- รายเดือน */
  function monthHtml() {
    const k = K();
    const units = activeUnits();
    if (!units.length) return todayHtml();
    const today = todayDate() || U().todayStr();
    const thisMonth = QE.monthOf(today);
    if (!ui.month || ui.month > thisMonth) ui.month = thisMonth;
    if (!units.some(u => u.id === ui.unitId)) ui.unitId = QE.unitsByGroup(units)[0].units[0].id;
    const unit = unitOf(ui.unitId);
    const startMonth = (cfg() && cfg().start) ? cfg().start.slice(0, 7) : thisMonth;
    if (ui.month < startMonth) ui.month = startMonth;
    const month = ui.month;
    const recs = monthRecords(month);
    if (!recs) loadMonth(month, false);
    const opts = QE.unitsByGroup(units).map(g => `<optgroup label="${esc(g.label)}">` +
      g.units.map(u => `<option value="${esc(u.id)}"${u.id === ui.unitId ? ' selected' : ''}>${esc(u.label)}</option>`).join('') + `</optgroup>`).join('');
    const start = (cfg() && cfg().start) || '';
    const minMonth = start ? start.slice(0, 7) : thisMonth;   // fix round 1 (UX m6 / S7)
    if (ui.month < minMonth) ui.month = minMonth;
    let html = `<section class="${k.card} space-y-3" data-qc-month="${esc(month)}">` +
      `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">` +
      `<div class="min-w-0"><label class="${k.label}" for="qcMonthUnit">จุด QC</label><select id="qcMonthUnit" class="${k.select}" data-qc-in="month-unit">${opts}</select></div>` +
      `<div class="min-w-0"><span class="${k.label}" id="qcMonthLabel">เดือน</span><div class="flex items-center gap-1" role="group" aria-labelledby="qcMonthLabel">` +
      `<button type="button" class="${k.iconBtnRound}" data-qc-act="month-prev" aria-label="เดือนก่อน"${month <= minMonth ? ' disabled' : ''}>${icon('chevron-left')}</button>` +
      `<span class="flex-1 min-w-0 text-center font-display text-sm font-medium leading-5 text-ink-900" data-qc-month-name>${esc(monthText(month))}</span>` +
      `<button type="button" class="${k.iconBtnRound}" data-qc-act="month-next" aria-label="เดือนถัดไป"${month >= thisMonth ? ' disabled' : ''}>${icon('chevron-right')}</button></div></div></div>`;
    const m = unit ? machineOf(unit.machineId) : null;
    html += `<p class="${k.textMeta}">เครื่อง ${esc(m ? m.label : '-')} · ${esc(unit && unit.days === 'all' ? 'ต้องทำทุกวัน' : 'ต้องทำวันทำการ (จันทร์–ศุกร์ ไม่รวมวันหยุด)')}</p>`;
    if (!recs) {
      html += monthMem.error && monthMem.key === month && !monthMem.loading
        ? `<div class="space-y-2"><p class="${k.fieldError}">${icon('alert-triangle', 'w-4 h-4 shrink-0 mt-0.5')}<span>${esc(errText(monthMem.error))}</span></p>` +
          `<button type="button" class="${k.btn} ${k.btnSecondary} w-full" data-qc-act="reload-month">${icon('refresh')}ลองอีกครั้ง</button></div>`
        : kit().skeleton(4);
      return html + `</section>`;
    }
    const cells = QE.monthGrid(month, unit, recs, monthHolidays(month), today, start);
    const sum = QE.monthSummary(cells);
    html += legendHtml() + `<div class="-mx-2.5" data-qc-grid>` +
      `<div class="grid grid-cols-7 gap-0.5 pb-1" aria-hidden="true">${WEEK_HEAD.map((w, i) => `<span class="text-center ${k.textCaption}${i === 0 ? ' text-coral-700' : ''}">${w}</span>`).join('')}</div>` +
      QE.weeks(cells).map(row => `<div class="grid grid-cols-7 gap-0.5 mb-0.5">${row.map(c => (c ? cellHtml(c, today, unit) : '<span></span>')).join('')}</div>`).join('') + `</div>` +
      `<p class="${k.textMeta}" data-qc-month-summary>ทำแล้ว ${sum.done} วัน · ไม่ผ่าน ${sum.fail} · ไม่ได้ทำ ${sum.missed} (จากวันที่ต้องทำ ${sum.required} วัน)</p>` +
      (isSup() && unit && !writeMode(unit.machineId) ? `<p class="${k.textCaption}" data-qc-late-hint>${esc(MSG.lateHint)}</p>` : '');   // fix round 2 (R2-5)
    if (isSup() && canWrite() && m && m.years.length) {   // R7 §11: อัปเดตจากชีต needs the write engine
      html += `<button type="button" class="${k.btn} ${k.btnSecondary} w-full" data-qc-act="month-sync" data-machine="${esc(m.id)}"${sync.inflight.has('month|' + m.id + '|' + month) ? ' disabled aria-busy="true"' : ''}>` +
        `${icon('refresh')}อัปเดตจากชีต</button><p class="${k.textCaption}">ดึงวันที่มีคนติ๊กในชีตโดยตรงเข้ามาในแอป (ไม่เขียนลงชีต)</p>`;
    }
    return html + `</section>`;
  }
  function legendHtml() {
    const k = K();
    const items = canWrite() ? [['pass', 'ผ่าน'], ['fail', 'ไม่ผ่าน'], ['attention', 'ต้องแก้ไข'], ['sheet', 'ทำในชีต'], ['missed', 'ไม่ได้ทำ'], ['none', 'ไม่ต้องทำ']]
      : [['pass', 'ผ่าน'], ['fail', 'ไม่ผ่าน'], ['missed', 'ไม่ได้ทำ'], ['none', 'ไม่ต้องทำ']];   // R7 §11 link mode
    return `<ul class="flex flex-wrap gap-x-3 gap-y-1" aria-label="ความหมายของสี">` + items.map(x =>
      `<li class="inline-flex items-center gap-1.5 ${k.textCaption}"><span class="inline-flex items-center justify-center w-5 h-5 rounded-md border ${CELL[x[0]]}">${CELL_ICON[x[0]] ? icon(CELL_ICON[x[0]], 'w-3.5 h-3.5') : ''}</span>${esc(x[1])}</li>`).join('') + `</ul>`;
  }
  function cellHtml(c, today, unit) {
    const k = K();
    const label = U().thaiDateShort(c.date, { year: false }) + ' — ' + QE.cellLabel(c) + (c.holiday ? ' (วันหยุด)' : '');
    const ring = c.date === today ? ' ring-2 ring-accent-400 ring-offset-1' : '';
    const inner = `<span class="absolute top-1 left-1.5 text-xs font-semibold leading-4 tabular-nums${c.weekday === 0 && c.state !== 'todo' ? ' text-coral-700' : ''}">${c.day}</span>` +
      (CELL_ICON[c.state] ? `<span class="absolute bottom-1 right-1">${icon(CELL_ICON[c.state], 'w-4 h-4')}</span>` : c.state === 'todo' ? `<span class="absolute bottom-1 inset-x-0 text-center text-[0.625rem] font-semibold leading-3">วันนี้</span>` : '');
    const cls = `relative block w-full min-w-0 h-[52px] rounded-xl border text-left ${CELL[c.state] || CELL.future}${ring}`;
    if (c.record) {
      return `<button type="button" class="${cls} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400" data-qc-day="${c.date}" data-state="${c.state}" data-qc-act="view" data-machine="${esc(c.record.machineId)}" data-date="${c.date}" aria-label="${esc(label)}">${inner}</button>`;
    }
    // fix round 1 (S3): the Supervisor opens a past day without a record → the "ลงย้อนหลัง" unit sheet (link mode)
    // fix round 2 (R2-5 / N3): only within 62 days — an older day is a plain cell
    if (isSup() && unit && c.date < today && U().daysBetweenInclusive(c.date, today) - 1 <= LATE_DAYS && !writeMode(unit.machineId)) {
      return `<button type="button" class="${cls} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400" data-qc-day="${c.date}" data-state="${c.state}" data-qc-act="late" data-unit="${esc(unit.id)}" data-date="${c.date}" aria-label="${esc(label + ' — ลงย้อนหลัง')}">${inner}</button>`;
    }
    return `<span class="${cls}" data-qc-day="${c.date}" data-state="${c.state}" role="img" aria-label="${esc(label)}">${inner}</span>`;
  }

  /* ---- ตั้งค่า (Supervisor) */
  function loadAdmin(force) {
    if (!on() || !isSup() || admin.loading || (!force && (admin.data || admin.error))) return;
    const my = ++admin.seq;
    admin.loading = true;
    admin.error = null;
    const alive = C.alive();
    C.spawn(async () => {
      try {
        const r = await C.call('getQcAdmin', {});
        if (!alive() || my !== admin.seq) return;
        admin.data = cleanAdmin(r);
      } catch (e) {
        if (!alive() || my !== admin.seq) return;
        admin.error = e;
      } finally {
        if (alive() && my === admin.seq) { admin.loading = false; C.render(); }
      }
    });
  }
  function cleanAdmin(r) {
    const files = {};
    const src = r && r.files && typeof r.files === 'object' ? r.files : {};
    Object.keys(src).forEach(mid => {
      if (!ID_RE.test(mid) || !src[mid] || typeof src[mid] !== 'object') return;
      files[mid] = {};
      Object.keys(src[mid]).forEach(y => {
        const f = src[mid][y];
        if (!/^\d{4}$/.test(y) || !f || typeof f !== 'object') return;
        files[mid][y] = { sheetId: /^[-\w]{25,60}$/.test(String(f.sheetId || '')) ? String(f.sheetId) : '', name: s(f.name, 200), b3: s(String(f.b3 === undefined || f.b3 === null ? '' : f.b3), 40),
          confirmedAt: s(f.confirmedAt, 40), confirmedBy: s(f.confirmedBy, 100),
          gid: Number.isInteger(Number(f.gid)) && Number(f.gid) >= 0 && f.gid !== '' && f.gid !== null ? Number(f.gid) : null, verified: f.verified === true };   // R7 §11
      });
    });
    return { files, writeHome: !!(r && r.writeHome === true) };
  }
  function dropAdmin() { admin.seq++; admin.data = null; admin.loading = false; admin.error = null; }

  /* drafts */
  function loadDrafts() {
    const u = me();
    if (set.user === u) return;
    set.user = u;
    CARDS.forEach(card => {
      const v = C.store.draft.get(DRAFT_PREFIX + card);
      set.draft[card] = cleanDraft(card, v);
    });
    if (set.draft.machines) setDraft('machines', null);   // fix round 1 (m7): machine changes are saved at once (no draft)
  }
  function cleanDraft(card, v) {
    if (card === 'names') {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
      const out = {};
      Object.keys(v).forEach(n => { if (typeof v[n] === 'string') out[n] = v[n].slice(0, 40); });
      return Object.keys(out).length ? out : null;
    }
    if (!Array.isArray(v)) return null;
    if (card === 'units') {
      return v.filter(x => x && typeof x === 'object' && typeof x.key === 'string').map(x => ({
        key: x.key.slice(0, 40), id: ID_RE.test(String(x.id || '')) ? String(x.id) : null, label: s(x.label, LABEL_MAX), group: QE.GROUPS.indexOf(x.group) >= 0 ? x.group : 'other',
        rule: cleanRule(x.rule), machineId: s(x.machineId, 40), days: x.days === 'all' ? 'all' : 'work', active: x.active !== false, version: intOf(x.version, 0)
      }));
    }
    return v.filter(x => x && typeof x === 'object' && ID_RE.test(String(x.id || ''))).map(x => ({
      id: String(x.id), label: s(x.label, LABEL_MAX), active: x.active !== false, write: x.write === true, version: intOf(x.version, 0)
    }));
  }
  function storedUnits() {
    const c = cfg();
    return c ? c.units.map(u => ({ key: u.id, id: u.id, label: u.label, group: u.group, rule: clone(u.rule), machineId: u.machineId, days: u.days, active: u.active, version: u.version })) : [];
  }
  function storedMachines() {
    const c = cfg();
    return c ? c.machines.map(m => ({ id: m.id, label: m.label, active: m.active, write: m.write, version: m.version })) : [];
  }
  function storedNames() { const c = cfg(); return (c && c.names) || {}; }
  function unitsList() { return set.draft.units || storedUnits(); }
  function machinesList() {
    const d = set.draft.machines;
    if (!d) return storedMachines();
    // machines added since the draft was made (a link) join it at the end
    const ids = d.map(x => x.id);
    return d.filter(x => !!machineOf(x.id)).concat(storedMachines().filter(x => ids.indexOf(x.id) < 0));
  }
  function nameOf(staff) { const d = set.draft.names; return d && own(d, staff) ? d[staff] : (storedNames()[staff] || ''); }
  function unitKey(list) { return json(list.map(u => [u.id, norm(u.label), u.group, u.rule, u.machineId, u.days, u.active])); }
  function machineKey(list) { return json(list.map(m => [m.id, norm(m.label), m.active, m.write])); }
  function isDirty(card) {
    if (card === 'units') return !!set.draft.units && unitKey(set.draft.units) !== unitKey(storedUnits());
    if (card === 'machines') return !!set.draft.machines && machineKey(machinesList()) !== machineKey(storedMachines());
    if (card === 'names') {
      const d = set.draft.names;
      if (!d) return false;
      const st = storedNames();
      return Object.keys(d).some(n => norm(d[n]) !== (st[n] || ''));
    }
    return false;
  }
  function setDraft(card, value) {
    set.draft[card] = value;
    if (value === null) C.store.draft.remove(DRAFT_PREFIX + card);
    else C.store.draft.set(DRAFT_PREFIX + card, value);
  }
  function editDraft(card, fn) {
    const base = card === 'units' ? clone(unitsList()) : card === 'machines' ? clone(machinesList()) : Object.assign({}, set.draft.names || {});
    const next = fn(base);
    setDraft(card, next === undefined ? base : next);
    if (!isDirty(card)) setDraft(card, null);
    set.error[card] = null;
  }
  /** R7 §11: the QC names card only while the write engine may be used. */
  /** fix round 1 (UX m7): "จุด QC" (the everyday change) first; the QC names card only with the write engine. */
  function visibleCards() { return ['units', 'machines'].concat(canWrite() ? ['names'] : []); }
  function titleOf(card) { return card === 'machines' && !canWrite() ? 'เครื่องและลิงก์ชีต' : TITLES[card]; }
  function dirtyCards() { return visibleCards().filter(isDirty); }
  function cardOpen(card) {
    if (own(ui.open, card)) return !!ui.open[card];
    if (isDirty(card)) return true;
    const c = cfg();
    // m7: the machine list stays collapsed once every active machine has this year's link
    if (card === 'machines') { const y = nowYear(); return !c || !c.machines.length || c.machines.some(m => m.active && m.years.indexOf(y) < 0); }
    if (card === 'units') return !!c && c.machines.length > 0 && !c.units.length;
    return false;
  }

  function settingsHtml() {
    if (!isSup()) return todayHtml();
    loadDrafts();
    loadAdmin(false);
    const k = K();
    let html = '';
    if (!canWrite()) {
      html += `<p class="${k.banner} ${k.bannerInfo}" data-qc-admin="link">${icon('info', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">${esc(MSG.linkModeNote)}</span></p>`;
      if (admin.error && !admin.loading) {
        html += `<div class="${k.banner} ${k.bannerWarn} flex-wrap" data-qc-admin="error">${icon('cloud-off', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0 flex-1">${esc(MSG.adminFailed + ' — ' + errText(admin.error))}</span>` +
          `<button type="button" class="${k.btn} ${k.btnSecondary} ${k.btnCompact}" data-qc-act="reload-admin">ลองอีกครั้ง</button></div>`;
      }
    } else if (admin.data) {
      const ok = admin.data.writeHome;
      html += `<p class="${k.banner} ${ok ? k.bannerOk : k.bannerInfo}" data-qc-admin="${ok ? 'home' : 'copies'}">${icon(ok ? 'check-circle' : 'info', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">${esc(ok ? MSG.writeHomeOn : MSG.writeHomeOff)}</span></p>`;
    } else if (admin.error && !admin.loading) {
      html += `<div class="${k.banner} ${k.bannerWarn} flex-wrap" data-qc-admin="error">${icon('cloud-off', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0 flex-1">${esc(MSG.adminFailed + ' — ' + errText(admin.error))}</span>` +
        `<button type="button" class="${k.btn} ${k.btnSecondary} ${k.btnCompact}" data-qc-act="reload-admin">ลองอีกครั้ง</button></div>`;
    }
    html += visibleCards().map(cardHtml).join('');
    return html + `<p class="px-1 ${k.textCaption}">${esc(MSG.cancelHint)}</p>`;
  }
  function cardHtml(card) {
    const k = K();
    const open = cardOpen(card);
    return `<section class="${k.card} space-y-3" data-qc-card="${card}">` +
      `<div data-qc-part="head">${cardHead(card, open)}</div>` +
      (open ? `<div data-qc-part="body" class="space-y-3" id="qcCardBody-${card}">${cardBody(card)}</div><div data-qc-part="foot" class="space-y-2">${cardFoot(card)}</div>` : '') +
      `</section>`;
  }
  function cardHead(card, open) {
    const k = K();
    const ICONS = { units: ['check-circle', k.listIconBrand], machines: ['table', k.listIconInfo], names: ['users', k.listIconLilac] };
    return `<div class="flex items-center gap-2"><h2 class="min-w-0 flex-1">` +
      `<button type="button" class="flex items-center gap-3 w-full min-h-[56px] text-left rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400" data-qc-act="toggle" data-card="${card}" aria-expanded="${open}"${open ? ` aria-controls="qcCardBody-${card}"` : ''}>` +
      `<span class="${k.listIcon} ${ICONS[card][1]}">${icon(ICONS[card][0])}</span>` +
      `<span class="min-w-0 flex-1"><span class="block ${k.titleCard}">${esc(titleOf(card))}</span><span class="block ${k.textMeta} break-words">${esc(summaryLine(card))}</span></span>` +
      icon(open ? 'chevron-up' : 'chevron-down', 'w-5 h-5 shrink-0 text-ink-400') + `</button></h2>` +
      (isDirty(card) ? `<span class="shrink-0" data-qc-dirty="${card}">${kit().pill(MSG.unsaved, 'pending')}</span>` : '') + `</div>`;
  }
  function summaryLine(card) {
    if (card === 'units') { const l = unitsList(); return l.filter(u => u.active).length + ' จุด' + (l.some(u => !u.active) ? ' · ปิดใช้งาน ' + l.filter(u => !u.active).length : ''); }
    if (card === 'machines') {
      const l = machinesList();
      const y = nowYear();
      const withFile = l.filter(x => { const m = machineOf(x.id); return m && m.years.indexOf(y) >= 0; }).length;
      if (!canWrite()) return l.length + ' เครื่อง · มีลิงก์ปี ' + (y + 543) + ' ' + withFile + ' เครื่อง';
      return l.length + ' เครื่อง · มีไฟล์ปี ' + (y + 543) + ' ' + withFile + ' · เปิดเขียนลงชีต ' + l.filter(x => x.write).length;
    }
    const names = staffNames();
    return 'ตั้งแล้ว ' + names.filter(n => !!norm(nameOf(n))).length + ' จาก ' + names.length + ' คน';
  }
  function cardBody(card) {
    if (card === 'units') return unitsBody();
    if (card === 'machines') return machinesBody();
    return namesBody();
  }
  function cardFoot(card) {
    const k = K(), busy = !!set.busy[card], dirty = isDirty(card), e = set.error[card];
    const errLine = `<p class="${k.fieldError}${e ? '' : ' hidden'}" role="alert" data-qc-error="${card}">` + (e ? icon('alert-triangle', 'w-4 h-4 shrink-0 mt-0.5') + `<span class="min-w-0 break-words">${esc(e)}</span>` : '') + `</p>`;
    if (card === 'machines') return errLine;   // m7: every machine change is saved at once
    return errLine +
      `<div class="flex flex-wrap gap-2">` +
      (dirty && !busy ? `<button type="button" class="${k.btn} ${k.btnGhost} flex-1 whitespace-nowrap" data-qc-act="discard" data-card="${card}">ยกเลิกการแก้ไข</button>` : '') +
      `<button type="button" class="${k.btn} ${k.btnPrimary} flex-1 whitespace-nowrap" data-qc-act="save" data-card="${card}"${busy ? ' disabled aria-busy="true"' : dirty ? '' : ' disabled'}>` +
      (busy ? 'กำลังบันทึก…' : icon('check') + 'บันทึก') + `</button></div>`;
  }
  /** Repaints the head + foot of a card (after typing: no full render, the field keeps its composition). */
  function paintCardChrome(card) {
    if (!root) return;
    const sec = root.querySelector('[data-qc-card="' + card + '"]');
    if (!sec) return;
    const head = sec.querySelector('[data-qc-part="head"]'), foot = sec.querySelector('[data-qc-part="foot"]');
    if (head) C.setHtml(head, cardHead(card, cardOpen(card)));
    if (foot) C.setHtml(foot, cardFoot(card));
  }

  function unitsBody() {
    const k = K();
    const list = unitsList();
    const active = list.filter(u => u.active), inactive = list.filter(u => !u.active);
    const rows = active.map((u, i) => {
      const m = machineOf(u.machineId);
      const meta = [QE.GROUP_LABEL[u.group] || 'อื่นๆ', 'ผู้รับผิดชอบ: ' + ruleText(u.rule), 'เครื่อง ' + (m ? m.label : 'ยังไม่ได้เลือก'), u.days === 'all' ? 'ทุกวัน' : 'วันทำการ'].join(' · ');
      return `<li class="py-2 space-y-1" data-qc-set-unit="${esc(u.key)}">` +
        `<div class="flex flex-wrap items-center gap-1"><span class="min-w-0 flex-1 basis-24 text-sm font-medium leading-6 text-ink-900 break-words">${esc(u.label || '(ไม่มีชื่อ)')}</span>` +
        `<span class="flex items-center gap-0.5 ml-auto shrink-0">` +
        `<button type="button" class="${k.iconBtn}" data-qc-act="u-up" data-key="${esc(u.key)}" aria-label="${esc('เลื่อน ' + u.label + ' ขึ้น')}"${i === 0 ? ' disabled' : ''}>${icon('chevron-up')}</button>` +
        `<button type="button" class="${k.iconBtn}" data-qc-act="u-down" data-key="${esc(u.key)}" aria-label="${esc('เลื่อน ' + u.label + ' ลง')}"${i === active.length - 1 ? ' disabled' : ''}>${icon('chevron-down')}</button>` +
        `<button type="button" class="${k.iconBtn}" data-qc-act="u-edit" data-key="${esc(u.key)}" aria-label="${esc('แก้ไข ' + u.label)}">${icon('pencil')}</button>` +
        `<button type="button" class="${k.iconBtn}" data-qc-act="u-remove" data-key="${esc(u.key)}" aria-label="${esc((u.id ? 'ปิดใช้งาน ' : 'นำออก ') + u.label)}">${icon('trash')}</button></span></div>` +
        `<p class="${k.textMeta} break-words">${esc(meta)}${!m || !u.machineId ? ' <span class="text-coral-700">(เลือกเครื่อง)</span>' : ''}</p></li>`;
    }).join('');
    let html = rows ? `<ol class="divide-y divide-brand-100">${rows}</ol>` : `<p class="${k.textMeta}" data-qc-empty="units">ยังไม่มีจุด QC</p>`;
    if (inactive.length) {
      html += `<div class="space-y-1"><p class="${k.textCaption}">ปิดใช้งาน</p><ul class="divide-y divide-brand-100">` + inactive.map(u =>
        `<li class="flex flex-wrap items-center gap-2 py-1.5" data-qc-set-unit="${esc(u.key)}"><span class="min-w-0 flex-1 ${k.textMeta} break-words">${esc(u.label)}</span>` +
        `<button type="button" class="${k.btn} ${k.btnGhost} ${k.btnCompact}" data-qc-act="u-return" data-key="${esc(u.key)}">เปิดใช้อีกครั้ง</button></li>`).join('') + `</ul></div>`;
    }
    const noMachine = !machinesList().length;
    return `<p class="${k.textMeta}">${esc(MSG.unitsHint)}</p>` + html +
      `<button type="button" class="${k.btn} ${k.btnTonal} w-full" data-qc-act="add-unit"${noMachine ? ' disabled' : ''}>${icon('check-circle')}เพิ่มจุด QC</button>` +
      (noMachine ? `<p class="${k.textCaption}">เพิ่มเครื่องก่อน แล้วจึงเพิ่มจุด QC</p>` : '');
  }
  function machinesBody() {
    const k = K();
    const list = machinesList();
    const y = nowYear();
    const t = todayDate();
    const cw = canWrite();   // R7 §11: write switch, dry run, template details only when the write engine may be used
    const rows = list.map((x, i) => {
      const m = machineOf(x.id);
      if (!m) return '';
      const files = admin.data && admin.data.files[x.id] ? admin.data.files[x.id] : {};
      const years = m.years.slice();
      [y, y + 1].forEach(v => { if (years.indexOf(v) < 0) years.push(v); });   // this year and next year can always be set
      years.sort();
      const yearRows = years.map(yy => {
        const has = m.years.indexOf(yy) >= 0;
        const f = files[String(yy)];
        const meta = has ? [cw && f && f.name ? f.name : (cw ? 'มีไฟล์แล้ว' : 'ตั้งลิงก์แล้ว'), cw && f && f.b3 ? 'ปีในไฟล์ ' + f.b3 : '',
          f && f.verified ? 'ตรวจแบบฟอร์มแล้ว' : '',
          f && f.confirmedAt ? 'ตั้งเมื่อ ' + U().thaiStampShort(f.confirmedAt) + (f.confirmedBy ? ' โดย ' + f.confirmedBy : '') : ''].filter(Boolean).join(' · ') : (cw ? 'ยังไม่มีไฟล์' : 'ยังไม่ตั้งลิงก์');
        const url = f && f.sheetId ? 'https://docs.google.com/spreadsheets/d/' + f.sheetId + '/edit' + (f.gid !== null && f.gid !== undefined ? '#gid=' + f.gid : '') : '';
        return `<li class="py-1.5 space-y-1" data-qc-year="${yy}" data-set="${has}">` +
          `<div class="flex flex-wrap items-center gap-x-2 gap-y-1"><span class="text-sm font-medium leading-6 text-ink-900 whitespace-nowrap">ปี ${yy + 543}</span>` +
          `<span class="min-w-0 flex-1 basis-40 ${k.textMeta} break-words ${k.wrapAnywhere}">${esc(meta)}</span></div>` +
          `<div class="flex flex-wrap gap-1">` +
          (url ? `<a class="${k.btn} ${k.btnGhost} ${k.btnCompact}" href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-qc-open-file>${icon('table', 'w-4 h-4')}${cw ? 'เปิดไฟล์' : 'เปิดดู'}</a>` : '') +
          `<button type="button" class="${k.btn} ${k.btnGhost} ${k.btnCompact}" data-qc-act="${has ? 'replace-file' : 'add-year'}" data-id="${esc(x.id)}" data-year="${yy}">${icon('upload', 'w-4 h-4')}${has ? (cw ? 'แทนที่' : 'เปลี่ยนลิงก์') : (cw ? 'ผูกไฟล์' : 'วางลิงก์')}</button>` +
          (has ? `<button type="button" class="${k.btn} ${k.btnGhostDanger} ${k.btnCompact}" data-qc-act="remove-file" data-id="${esc(x.id)}" data-year="${yy}">${icon('trash', 'w-4 h-4')}ลบ</button>` : '') +
          `</div></li>`;
      }).join('');
      const tpl = m.file ? m.file.tpl : null;
      const tplText = tpl ? 'แบบฟอร์ม: ' + QE.count(tpl) + ' รายการใน ' + tpl.groups.length + ' หมวด' + (tpl.warmup.length ? ' · warm up ' + tpl.warmup.length + ' ขั้น' : '') : 'ยังไม่มีแบบฟอร์ม (ผูกไฟล์ก่อน)';
      const hasToday = !!(t && recordOf(x.id, t));
      const used = activeUnits().filter(u => u.machineId === x.id).map(u => u.label);
      const more = !!ui.machineOpen[x.id];
      const setNow = m.years.indexOf(y) >= 0;
      const fileText = (cw ? 'ไฟล์ปี ' : 'ลิงก์ปี ') + (y + 543) + ': ' + (setNow ? (cw ? 'มีแล้ว' : 'ตั้งแล้ว') : (cw ? 'ยังไม่มี' : 'ยังไม่ตั้ง')) +
        (m.years.filter(v => v > y).length ? ' · ปีหน้าพร้อมแล้ว' : '');
      const sw = cw ? `<button type="button" role="switch" aria-checked="${x.write}" class="inline-flex items-center gap-2 h-11 px-3 rounded-2xl border-2 text-sm font-medium leading-5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${x.write ? SWITCH_ON : SWITCH_OFF}" data-qc-act="write" data-id="${esc(x.id)}">` +
        `<span class="relative inline-block w-9 h-5 rounded-full ${x.write ? 'bg-emerald-600' : 'bg-ink-200'}" aria-hidden="true"><span class="absolute top-0.5 ${x.write ? 'left-[18px]' : 'left-0.5'} w-4 h-4 rounded-full bg-white"></span></span>` +
        `เขียนลงชีต</button>` : (setNow ? '' : kit().pill('ยังไม่ตั้งลิงก์', 'pending'));
      return `<li class="py-3 space-y-2" data-qc-set-machine="${esc(x.id)}" data-active="${x.active}" data-link="${setNow}">` +
        `<div class="flex flex-wrap items-center gap-2"><span class="min-w-0 flex-1 basis-28 font-display text-base font-medium leading-6 text-ink-900 break-words">${esc(x.label)}</span>` +
        (x.active ? '' : kit().pill('ปิดใช้งาน', 'neutral')) + sw + `</div>` +
        `<div class="flex items-start gap-2"><p class="min-w-0 flex-1 ${k.textMeta} break-words" data-qc-machine-summary>${esc(fileText)}${used.length ? ' · ใช้กับ ' + esc(used.join(', ')) : ''}</p>` +
        `<button type="button" class="${k.btn} ${k.btnGhost} ${k.btnCompact} shrink-0 -mr-2" data-qc-act="machine-more" data-id="${esc(x.id)}" aria-expanded="${more}"${more ? ` aria-controls="qcMachine-${esc(x.id)}"` : ''}>จัดการ${icon(more ? 'chevron-up' : 'chevron-down', 'w-4 h-4')}</button></div>` +
        (more ? `<div class="space-y-2" id="qcMachine-${esc(x.id)}">` + (cw ? `<p class="${k.textMeta}">${esc(tplText)}</p>` : '') +
        `<ul class="divide-y divide-brand-50 border-y border-brand-50">${yearRows}</ul>` +
        `<div class="flex flex-wrap gap-1.5">` +
        (cw ? `<button type="button" class="${k.btn} ${k.btnSecondary} ${k.btnCompact}" data-qc-act="dry" data-id="${esc(x.id)}"${hasToday ? '' : ` disabled title="${esc(MSG.dryNeedRecord)}"`}>${icon('eye', 'w-4 h-4')}ทดลองเขียน</button>` : '') +
        `<button type="button" class="${k.btn} ${k.btnGhost} ${k.btnCompact}" data-qc-act="rename-machine" data-id="${esc(x.id)}">${icon('pencil', 'w-4 h-4')}แก้ชื่อ</button>` +
        `<button type="button" class="${k.btn} ${k.btnGhost} ${k.btnCompact}" data-qc-act="toggle-machine" data-id="${esc(x.id)}">${x.active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}</button>` +
        `<button type="button" class="${k.iconBtn}" data-qc-act="m-up" data-id="${esc(x.id)}" aria-label="${esc('เลื่อน ' + x.label + ' ขึ้น')}"${i === 0 ? ' disabled' : ''}>${icon('chevron-up')}</button>` +
        `<button type="button" class="${k.iconBtn}" data-qc-act="m-down" data-id="${esc(x.id)}" aria-label="${esc('เลื่อน ' + x.label + ' ลง')}"${i === list.length - 1 ? ' disabled' : ''}>${icon('chevron-down')}</button>` +
        `</div>` + (cw && !hasToday ? `<p class="${k.textCaption}">ทดลองเขียน: ${esc(MSG.dryNeedRecord)}</p>` : '') + `</div>` : '') + `</li>`;
    }).join('');
    return `<p class="${k.textMeta}">${esc(cw ? MSG.machinesHint : MSG.linkModeMachinesHint)}</p>` +
      (rows ? `<ul class="divide-y divide-brand-100">${rows}</ul>` : `<p class="${k.textMeta}" data-qc-empty="machines">ยังไม่มีเครื่อง</p>`) +
      `<button type="button" class="${k.btn} ${k.btnTonal} w-full" data-qc-act="add-machine">${icon('upload')}เพิ่มเครื่อง (วางลิงก์ไฟล์ชีต)</button>`;
  }
  function namesBody() {
    const k = K();
    const c = cfg();
    if (!c || !c.names) return `<p class="${k.textMeta}">${esc('กำลังโหลดรายชื่อ…')}</p>`;
    const names = staffNames();
    const proposals = names.filter(n => matches[n] && norm(nameOf(n)) !== matches[n]);
    let html = `<p class="${k.textMeta}">${esc(MSG.namesHint)}</p>`;
    if (proposals.length) {
      html += `<button type="button" class="${k.btn} ${k.btnTonal} w-full" data-qc-act="use-matches">${icon('wand')}ใช้ชื่อที่จับคู่จากชีตทั้งหมด (${proposals.length} คน)</button>`;
    }
    html += `<ul class="divide-y divide-brand-100">` + names.map((n, i) => {
      const v = nameOf(n);
      const bad = !!norm(v) && !QE.qcNameOk(norm(v));
      const prop = matches[n] && norm(v) !== matches[n] ? matches[n] : '';
      return `<li class="py-2 space-y-1" data-qc-set-name="${esc(n)}"><div class="flex items-center gap-3">` +
        `<label class="w-24 shrink-0 text-sm font-medium leading-5 text-ink-900 break-words" for="qcName-${i}">${esc(n)}</label>` +
        `<input type="text" id="qcName-${i}" class="${k.input} min-w-0 flex-1" data-qc-in="qcname" data-name="${esc(n)}" value="${esc(v)}" maxlength="40" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="ชื่อภาษาอังกฤษตามชีต"${bad ? ' aria-invalid="true"' : ''}></div>` +
        `<p class="${k.fieldError}${bad ? '' : ' hidden'}" data-qc-name-error="${esc(n)}">ใช้ตัวอักษรภาษาอังกฤษ (เว้นวรรค . ' - ได้) ไม่เกิน 40 ตัว</p>` +
        (prop ? `<button type="button" class="${k.btn} ${k.btnGhost} ${k.btnCompact} -ml-2" data-qc-act="use-match" data-name="${esc(n)}">${icon('wand', 'w-4 h-4')}ใช้ "${esc(prop)}" (จากชีต)</button>` : '') +
        `</li>`;
    }).join('') + `</ul>`;
    return html;
  }

  /* ---------------------------------------------------------------- the station panel "QC วันนี้" */
  function renderPanel(el, c) {
    if (!el._qcBound) { el._qcBound = true; el.addEventListener('click', onPanelClick); }
    const html = panelHtml(c);
    el.hidden = !html;
    c.setHtml(el, html);
  }
  function panelHtml(c) {
    if (!on() || !c.state.user) return '';
    const d = data();
    const units = activeUnits();
    if (!d.today || !d.config || !units.length || c.selectedDate() !== d.today.date) return '';
    const k = K();
    const t = d.today;
    const done = units.filter(u => !!recordOf(u.machineId, t.date)).length;
    // fix round 1 (UX M1): hidden on a day that is not required and has no record; header only when it has records
    const required = t.units.some(e => e.required === true);
    if (!required && !done) return '';
    // fix round 2 (N1): such a day reads "QC วันนี้ · ทำแล้ว n จุด" (no "/m") and still expands
    const open = C.store.prefs.get(PREF_PANEL, false) === true;
    const pills = [];
    if (required && !t.saved && !isSup()) {
      pills.push(`<span data-qc-panel-pill="waiting" data-qc-waiting>${kit().pill(QE.stateLabel('waiting'), 'neutral')}</span>`);
    }
    const fails = units.filter(u => QE.resultOf(recordOf(u.machineId, t.date)) === 'fail').length;
    if (fails) pills.push(`<span data-qc-panel-pill="fail">${kit().pill('ไม่ผ่าน ' + fails, 'danger')}</span>`);
    if (isSup() && U().todayStr() === t.date && new Date().getHours() >= TEAM_HOUR) {
      const left = QE.teamDue(t, d.records).filter(e => !!unitOf(e.unitId)).length;
      if (left) pills.push(`<span data-qc-panel-pill="todo">${kit().pill('ยังไม่ทำ ' + left, 'pending')}</span>`);
    }
    let html = `<section class="${k.cardLilac} px-3 py-1.5 space-y-1" data-qc-panel data-done="${done}" data-total="${units.length}" data-open="${open}" data-mode="${required ? 'toggle' : 'free'}">` +
      // one header row: the title and the pills wrap inside the first column, the toggle keeps the right edge (375 px)
      `<div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 min-h-[48px]">` +
      `<div class="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0"><h2 class="min-w-0 font-display text-base font-medium leading-6 text-ink-900">QC วันนี้<span class="font-body text-sm font-normal text-slate-500"> · ทำแล้ว ${required ? done + '/' + units.length : done + ' จุด'}</span></h2>` +
      (pills.length ? `<span class="flex flex-wrap items-center gap-1.5" data-qc-panel-pills>${pills.slice(0, 2).join('')}</span>` : '') + `</div>` +
      (`<button type="button" class="inline-flex items-center gap-1 min-h-[44px] px-1.5 -mr-1.5 rounded-xl font-display text-sm font-medium leading-5 text-brand-700 whitespace-nowrap active:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400" data-qc-act="panel-toggle" aria-expanded="${open}"${open ? ' aria-controls="qcPanelRows"' : ''}>` +
        `${open ? 'ย่อ' : 'ดูทุกจุด'}${icon(open ? 'chevron-up' : 'chevron-down', 'w-4 h-4')}</button>`) + `</div>`;
    if (!open) return html + `</section>`;
    html += `<ul class="divide-y divide-lilac-100 border-t border-lilac-100" id="qcPanelRows">` + QE.unitsByGroup(units).map(g => g.units.map(u => {
      const e = entryOf(u.id);
      const r = recordOf(u.machineId, t.date);
      const st = QE.statusOf(r, e.required, t.saved);
      const sub = r ? doneLine(r) : (e.who.length ? 'ผู้รับผิดชอบ: ' + e.who.join(', ') : '');
      const can = !r && e.canDo && (writeMode(u.machineId) ? !!tplOf(u.machineId) : true);
      return `<li class="flex flex-wrap items-center gap-x-2 gap-y-1 py-2 min-h-[48px]" data-qc-unit="${esc(u.id)}" data-state="${st.state}">` +
        `<button type="button" class="min-w-0 flex-1 basis-36 text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400" data-qc-act="${r ? 'view' : 'open-unit'}" data-unit="${esc(u.id)}" data-machine="${esc(u.machineId)}" data-date="${esc(t.date)}" aria-label="${esc(u.label + ' — ' + QE.stateLabel(st.state))}">` +
        `<span class="block text-sm font-medium leading-6 text-ink-900 break-words">${esc(u.label)}</span>` +
        (sub ? `<span class="block ${k.textMeta} break-words">${esc(sub)}</span>` : '') + `</button>` +
        `<span class="flex items-center gap-2 ml-auto shrink-0">${stateChip(st.state)}` +
        (can ? `<button type="button" class="${k.btn} ${k.btnPrimary} ${k.btnCompact}" data-qc-act="do" data-unit="${esc(u.id)}">ทำ QC</button>` : '') + `</span></li>`;
    }).join('')).join('') + `</ul>` +
      `<button type="button" class="${k.btn} ${k.btnGhost} ${k.btnCompact} -ml-2" data-qc-act="open-screen">ดูทั้งหมด${icon('chevron-right', 'w-4 h-4')}</button></section>`;
    return html;
  }
  function onPanelClick(e) {
    const b = e.target && e.target.closest ? e.target.closest('[data-qc-act]') : null;
    if (!b || b.disabled || !C) return;
    const a = b.dataset.qcAct;
    if (a === 'do' || a === 'open-unit') openUnit(b.dataset.unit);
    else if (a === 'view') openRecord(b.dataset.machine, b.dataset.date);
    else if (a === 'open-screen') { ui.seg = 'today'; C.go(ID); }
    else if (a === 'panel-toggle') {
      C.store.prefs.set(PREF_PANEL, b.getAttribute('aria-expanded') !== 'true');
      const el = b.closest('[data-panel]');
      if (el) renderPanel(el, C);
      const nb = el && el.querySelector('[data-qc-act="panel-toggle"]');
      if (nb) { try { nb.focus({ preventScroll: true }); } catch (e2) { /* ignore */ } }
    }
  }

  /* ---------------------------------------------------------------- the sheet (one element, several kinds) */
  function ensureSheet() {
    if (sheet.el && sheet.el.isConnected) return sheet.el;
    const k = K();
    const el = document.createElement('div');
    el.className = k.sheetWrap + ' md:p-4';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'qcSheetTitle');
    el.dataset.qcSheet = '';
    el.addEventListener('click', onSheetClick);
    el.addEventListener('change', onSheetChange);
    el.addEventListener('input', onSheetInput);
    document.body.appendChild(el);
    sheet.el = el;
    return el;
  }
  function openSheet(kind, title, body, actions) {
    const k = K();
    const el = ensureSheet();
    const wasOpen = kit().sheet.isOpen(el);
    el.dataset.qcSheet = kind;
    sheet.kind = kind;
    el.innerHTML = `<div class="uk-safe-b ${k.sheetFrame}" data-sheet-panel><div class="${k.sheetGrabber}" aria-hidden="true"></div>` +
      `<div class="${k.sheetHead}"><h2 id="qcSheetTitle" class="flex-1 min-w-0 outline-none break-words ${k.sheetTitle}" data-sheet-title tabindex="-1">${esc(title)}</h2>` +
      `<button type="button" class="${k.iconBtn}" data-sheet-close aria-label="ปิด">${icon('chevron-down')}</button></div>` +
      `<div class="${k.sheetScroll}" data-qc-body>${body}</div><div class="${k.sheetActions} flex-wrap" data-qc-actions>${actions}</div></div>`;
    if (!wasOpen) kit().sheet.open(el, { initialFocus: '[data-sheet-title]', onClose: onSheetClosed });
    else { const t = el.querySelector('[data-sheet-title]'); if (t) { try { t.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }
  }
  function onSheetClosed() {
    sheet.kind = '';
    sheet.notice = '';
    form = null;
    mark = null;
    link.seq++;
  }
  function sheetOpen() { return !!sheet.el && kit().sheet.isOpen(sheet.el); }
  function closeSheet() { if (sheetOpen()) kit().sheet.close(sheet.el, 'api'); sheet.kind = ''; form = null; mark = null; }
  function sheetPart(sel) { return sheet.el ? sheet.el.querySelector(sel) : null; }
  /** After a data change: the open view shows the new state; a form whose record appeared elsewhere becomes the view. */
  function refreshSheet() {
    if (!sheetOpen()) return;
    if (sheet.kind === 'view') {
      const r = recordOf(sheet.machineId, sheet.date);
      if (!r) { closeSheet(); return; }
      paintView();
    } else if (sheet.kind === 'form' && form) {
      const r = recordOf(form.machineId, form.date);
      if (r && form.baseVersion === 0 && !form.busy) {
        if (r.source !== 'sheet') C.toast(MSG.goneForm, 4000);
        openView(form.machineId, form.date, r.source === 'sheet' ? MSG.pulled : '');
      }
      else paintFormMeta();
    } else if (sheet.kind === 'dry') paintDry();
    else if (sheet.kind === 'mark') {
      const r = mark ? recordOf(mark.machineId, mark.date) : null;
      if (r && r.source !== 'manual') { openView(mark.machineId, mark.date); return; }
      paintMarkIfChanged();   // fix round 1 (UX m5): an unrelated refresh never rebuilds the note box
    }
  }

  /* ---------------------------------------------------------------- opening a unit */
  /** The QC sheet of a unit (allowed + no record), the detail when done, else a short explanation. → bool */
  function openUnit(unitId) {
    const u = unitOf(unitId);
    const t = todayDate();
    if (!u || !t) return false;
    if (staleDay()) { C.toast(MSG.staleDay, 4000); refetch(); return false; }   // fix round 1 (UX m2)
    const r = recordOf(u.machineId, t);
    // R7 §11: link mode (no canWrite, or the machine's write switch off) — the unit sheet: open the sheet, mark the result
    if (!writeMode(u.machineId)) return r && r.source !== 'manual' ? (openView(u.machineId, t), true) : openMark(unitId, t);
    if (r) { openView(u.machineId, t); return true; }
    const e = entryOf(unitId);
    if (!tplOf(u.machineId)) { C.toast(MSG.noFile, 4000); return false; }
    if (!e.canDo) {
      const today = data().today;
      C.toast(today && !today.saved && !isSup() ? MSG.waiting : 'คุณไม่ได้อยู่ในจุดนี้วันนี้ — ทำได้เฉพาะผู้รับผิดชอบหรือ Supervisor', 4000);
      return false;
    }
    openForm(unitId, null);
    return true;
  }

  /* ---------------------------------------------------------------- R7 §11 link mode: the unit sheet (open the sheet, mark) */
  /** The url of getQcLink per machine|date — MEMORY ONLY (never persisted, never logged): {state, url, inflight}. */
  function linkKeyOf(machineId, date) { return machineId + '|' + date; }
  const LINK_URL = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[-\w]{25,60}(?:\/|$)/;
  /**
   * fix round 1 (UX M2) / round 2 (R2-3): machine|date keys where the [เปิดชีต QC] anchor was tapped — kept in the draft store
   * ('qc:opened', per user, removed at logout) so an iOS reload while the person is in Sheets keeps it; never a link; only
   * today's keys are kept.
   */
  const OPENED_DRAFT = 'qc:opened';
  const OPENED_KEY = /^[A-Za-z0-9_-]{1,40}\|\d{4}-\d{2}-\d{2}$/;
  function openedKeys() {
    const v = C.store.draft.get(OPENED_DRAFT);
    const day = todayDate();
    return Array.isArray(v) ? v.filter(k => typeof k === 'string' && OPENED_KEY.test(k) && k.slice(-10) === day) : [];
  }
  function rememberOpened(key) {
    const list = openedKeys();
    if (list.indexOf(key) < 0) list.push(key);
    C.store.draft.set(OPENED_DRAFT, list.slice(-40));
  }
  function machineInactive(machineId) { const m = machineOf(machineId); return !!m && !m.active; }
  /** The unit sheet's date is the server's today. */
  function markToday() { return !!mark && mark.date === todayDate(); }
  /** fix round 1 (S3): the Supervisor's sheet of a past day ("ลงย้อนหลัง"). */
  function lateMode() { return !!mark && isSup() && !!todayDate() && mark.date < todayDate(); }
  function lateAllowed() { return lateMode() && U().daysBetweenInclusive(mark.date, todayDate()) - 1 <= LATE_DAYS; }
  /** A link can be asked for: today → the unit's link; a past day (Supervisor) → the machine has a File for that year. */
  function linkPossible() {
    if (!mark) return false;
    if (markToday()) return hasLink(mark.unitId);
    const m = machineOf(mark.machineId);
    return !!m && m.years.indexOf(+mark.date.slice(0, 4)) >= 0;
  }
  /** Who may open the official sheet from here: the Supervisor (any day), canDo people today. */
  function mayOpenLink() { return !!mark && (isSup() || (markToday() && entryOf(mark.unitId).canDo === true)); }
  /** Who may mark: canDo people / the Supervisor today; the Supervisor up to 62 days back (S3). Staff never another day. */
  function mayMark() {
    if (!mark) return false;
    if (markToday()) return isSup() || entryOf(mark.unitId).canDo === true;
    return lateAllowed();
  }
  function linkState() {
    if (!mark) return { state: 'none', url: '' };
    if (!linkPossible()) return { state: 'unset', url: '' };
    return linkMem.get(linkKeyOf(mark.machineId, mark.date)) || { state: 'loading', url: '' };
  }
  /** Before the anchor was tapped (and a link exists), the anchor is the primary action and pass needs a second tap (M2). */
  function openFirst() {
    if (!mark || mark.opened || lateMode() || !markToday()) return false;
    const st = linkState().state;
    return st !== 'unset' && st !== 'none';
  }
  /**
   * getQcLink {machineId, date} at EVERY opening of the sheet (fix round 1 m1: a corrected link is used at once); a url already
   * held stays the href while the new answer loads. A stale day (VALIDATION "เปิดลิงก์ได้เฉพาะของวันนี้ — กรุณาโหลดใหม่") → toast,
   * close the sheet, refetch getQc.
   */
  function ensureLink(machineId, date) {
    const key = linkKeyOf(machineId, date);
    const cur = linkMem.get(key);
    if (cur && cur.inflight) return;
    if (deviceOffline()) { if (!cur || !cur.url) linkMem.set(key, { state: 'error', url: '' }); return; }
    linkMem.set(key, { state: cur && cur.url ? 'ready' : 'loading', url: cur ? cur.url || '' : '', inflight: true });
    const alive = C.alive();
    C.spawn(async () => {
      let st = 'error', url = '', stale = null;
      try {
        const r = await C.call('getQcLink', { machineId, date });
        url = r && typeof r.url === 'string' && LINK_URL.test(r.url) ? r.url : '';
        st = url ? 'ready' : 'none';
      } catch (e) {
        const code = apiCode(e);
        st = code === 'FORBIDDEN' ? 'forbidden' : 'error';
        if (code === 'VALIDATION') stale = e;
      }
      if (!alive()) return;
      if (st === 'error' && cur && cur.url) { st = 'ready'; url = cur.url; }   // a transient failure keeps the url held
      linkMem.set(key, { state: st, url });
      if (stale) {
        linkMem.delete(key);
        C.toast('⚠️ ' + (stale.message || MSG.staleDay), 0, { error: true });
        if (sheet.kind === 'mark' && mark && mark.machineId === machineId && mark.date === date) closeSheet();
        refetch();
        return;
      }
      if (sheet.kind === 'mark' && mark && mark.machineId === machineId && mark.date === date) paintMarkIfChanged();
    });
  }
  /** Opens the unit sheet of link mode for a unit (default: today) — everyone sees the status, only canDo / the Supervisor act. */
  function openMark(unitId, date) {
    const u = unitOf(unitId);
    const d = date || todayDate();
    if (!u || !d) return false;
    const r = recordOf(u.machineId, d);
    if (r && r.source !== 'manual') { openView(u.machineId, d); return true; }
    form = null;
    mark = { unitId: u.id, machineId: u.machineId, date: d, mode: 'choose', note: '', busy: '', error: '', rid: '', ridFor: '',
      opened: openedKeys().indexOf(linkKeyOf(u.machineId, d)) >= 0, passWarn: false, sig: '' };
    sheet.machineId = u.machineId; sheet.date = d; sheet.unitId = u.id; sheet.notice = '';
    const title = 'QC ' + u.label + (d !== todayDate() ? ' · ' + U().thaiDateShort(d) : '');
    openSheet('mark', title, markBodyHtml(), markActionsHtml());
    mark.sig = markSig();
    markOpenedAttr();
    if (mayOpenLink() && linkPossible()) ensureLink(u.machineId, d);
    return true;
  }
  /** A record's sheet: manual → the unit sheet; app / sheet → the detail view. */
  function openRecord(machineId, date) {
    const r = recordOf(machineId, date);
    if (!r) return false;
    if (r.source === 'manual') {
      const u = unitOf(r.unitId) || activeUnits().filter(x => x.machineId === machineId)[0] || (cfg() ? cfg().units.filter(x => x.machineId === machineId)[0] : null);
      if (u) return openMark(u.id, date);
    }
    openView(machineId, date);
    return true;
  }
  /** fix round 1 (UX m5): what the unit sheet shows — a refresh repaints only when this changes (the note box is kept). */
  function markSig() {
    if (!mark) return '';
    const r = recordOf(mark.machineId, mark.date);
    const t = data().today;
    const ls = linkState();
    return json([r ? [r.version, r.result, r.corrective, r.late, r.by, r.at] : null, entryOf(mark.unitId).canDo, t ? t.saved : null, todayDate(),
      ls.state, ls.url, mark.opened, mark.mode, mark.busy, mark.error, mark.passWarn, isSup(), machineInactive(mark.machineId)]);
  }
  function markOpenedAttr() { if (sheet.el && mark) sheet.el.dataset.qcOpened = String(!!mark.opened); }
  function paintMark() {
    if (sheet.kind !== 'mark' || !mark) return;
    const b = sheetPart('[data-qc-body]'), a = sheetPart('[data-qc-actions]');
    if (b) paint(b, markBodyHtml());
    if (a) C.setHtml(a, markActionsHtml());
    mark.sig = markSig();
    markOpenedAttr();
  }
  function paintMarkIfChanged() { if (sheet.kind === 'mark' && mark && markSig() !== mark.sig) paintMark(); }
  function openSheetHtml(primary) {
    const k = K();
    const ls = linkState();
    if (ls.state === 'unset' || ls.state === 'none') {
      return `<p class="${k.note}" data-qc-nolink>${icon('info', 'w-5 h-5 shrink-0 mt-0.5 text-accent-700')}<span class="min-w-0">${esc(MSG.noLink)}</span></p>`;
    }
    if (ls.state === 'ready') {
      // a REAL anchor (iOS: never window.open after an await); data-qc-act="open-sheet" only records the tap (M2)
      return `<a class="${k.btn} ${primary ? k.btnPrimary : k.btnSecondary} w-full h-12 text-base" href="${esc(ls.url)}" target="_blank" rel="noopener noreferrer" data-qc-open-sheet="ready" data-qc-act="open-sheet">${icon('table')}${esc(MSG.openSheet)}</a>`;
    }
    if (ls.state === 'error' || ls.state === 'forbidden') {
      return `<button type="button" class="${k.btn} ${k.btnSecondary} w-full h-12" data-qc-act="link-retry" data-qc-open-sheet="${ls.state}">${icon('refresh')}${esc(ls.state === 'forbidden' ? MSG.linkForbidden : MSG.linkError)}</button>`;
    }
    // loading: a real anchor without href (iOS: a tap opens nothing until the url is there; no window.open after an await)
    return `<a class="${k.btn} ${primary ? k.btnPrimary : k.btnSecondary} w-full h-12 opacity-60 pointer-events-none" role="link" aria-disabled="true" data-qc-open-sheet="loading">${esc(MSG.linkLoading)}</a>`;
  }
  function noteBoxHtml() {
    const k = K();
    const len = norm(mark.note).length;
    return `<div class="space-y-1" data-qc-note-box><label class="${k.label}" for="qcMarkNote">${esc(MSG.noteLabel)} <span class="text-coral-700">(จำเป็น)</span></label>` +
      `<textarea id="qcMarkNote" class="${k.textarea} min-h-[96px] resize-none" rows="3" maxlength="300" data-qc-in="note" placeholder="เช่น Hand switch กดไม่ติด แจ้งช่างแล้ว ใช้สวิตช์สำรอง"${mark.busy ? ' disabled' : ''}>${esc(mark.note)}</textarea>` +
      `<div class="flex items-start gap-2"><p class="min-w-0 flex-1 ${k.textCaption} text-amber-800" data-qc-note-hint>${esc(MSG.noteHint)}</p>` +
      `<p class="${len > 300 ? k.dialogCountDanger : k.dialogCount}" data-qc-note-count>${len}/300</p></div></div>`;
  }
  function markBodyHtml() {
    const k = K();
    const mk = mark;
    const m = machineOf(mk.machineId);
    const r = recordOf(mk.machineId, mk.date);
    const t = data().today;
    const e = entryOf(mk.unitId);
    let html = `<p class="${k.textMeta}">เครื่อง ${esc(m ? m.label : '-')} · ${esc(dateText(mk.date))}</p>`;
    if (machineInactive(mk.machineId) && !isSup()) {
      html += `<p class="${k.note}" data-qc-inactive>${icon('info', 'w-5 h-5 shrink-0 mt-0.5 text-accent-700')}<span class="min-w-0">${esc(MSG.machineInactive)}</span></p>`;
    }
    if (r) {
      const res = QE.resultOf(r);
      html += `<div class="${k.statusBox} ${res === 'fail' ? k.statusBoxRejected : k.statusBoxOk}" data-qc-mark-done="${esc(res)}"${r.source === 'manual' && r.late ? ' data-qc-late-record' : ''}>` +
        icon(res === 'fail' ? 'alert-triangle' : 'check-circle', 'w-5 h-5 shrink-0 mt-0.5 ' + (res === 'fail' ? 'text-coral-700' : 'text-emerald-700')) +
        `<span class="min-w-0"><span class="block font-medium text-ink-900">${esc(QE.doneText(r, me()))}</span>` +
        (r.corrective ? `<span class="block whitespace-pre-wrap break-words ${k.textMeta}" data-qc-mark-note>${esc(r.corrective)}</span>` : '') + `</span></div>`;
      if (mayOpenLink() && linkPossible()) html += openSheetHtml(false);
      if (canUnmark(r)) html += `<div class="pt-2 border-t border-brand-100"><button type="button" class="${k.btn} ${k.btnGhostDanger} -ml-2" data-qc-act="unmark"${mk.busy ? ' disabled' : ''}>${icon('trash')}${esc(MSG.unmark)}</button></div>`;
    } else if (lateMode()) {
      // fix round 1 (S3): the Supervisor marks a past day by hand
      if (lateAllowed()) {
        html += `<p class="${k.banner} ${k.bannerInfo}" data-qc-late>${icon('clock', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">${esc(MSG.lateLine)}</span></p>` +
          (linkPossible() ? openSheetHtml(false) : '') + (mk.mode === 'fail' ? noteBoxHtml() : '');
      } else {
        html += `<p class="${k.note}" data-qc-late-limit>${icon('info', 'w-5 h-5 shrink-0 mt-0.5 text-accent-700')}<span class="min-w-0">${esc(MSG.lateLimit)}</span></p>`;
      }
    } else {
      if (t && !t.saved && !isSup() && markToday()) {
        html += `<p class="${k.banner} ${k.bannerWarn}" data-qc-waiting>${icon('clock', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">${esc(MSG.waiting)}</span></p>`;
      } else if (!mayMark() && !(machineInactive(mk.machineId) && !isSup())) {
        html += `<p class="${k.note}" data-qc-mark-status>${icon('info', 'w-5 h-5 shrink-0 mt-0.5 text-accent-700')}<span class="min-w-0">${esc(MSG.notMine + (e.who.length ? ' (ผู้รับผิดชอบ: ' + e.who.join(', ') + ')' : ''))}</span></p>`;
      }
      if (mayMark()) {
        html += `<ol class="space-y-1 p-3 rounded-2xl bg-cream-50 border-2 border-cream-100 text-sm leading-6 text-slate-700" data-qc-steps><li>${esc(MSG.step1)}</li><li>${esc(MSG.step2)}</li><li class="${k.textCaption} leading-5" data-qc-step-hint>${esc(MSG.step3)}</li></ol>` +
          openSheetHtml(openFirst());
        if (mk.passWarn) html += `<p class="${k.banner} ${k.bannerWarn}" role="status" data-qc-pass-warn>${icon('alert-triangle', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">${esc(MSG.passWarn)}</span></p>`;
        if (mk.mode === 'fail') html += noteBoxHtml();
      }
    }
    html += `<p class="${k.fieldError}${mk.error ? '' : ' hidden'}" role="alert" data-qc-error>${mk.error ? icon('alert-triangle', 'w-4 h-4 shrink-0 mt-0.5') + `<span class="min-w-0">${esc(mk.error)}</span>` : ''}</p>`;
    return html;
  }
  function markActionsHtml() {
    const k = K();
    const mk = mark;
    const r = mk ? recordOf(mk.machineId, mk.date) : null;
    if (!mk || r || !mayMark()) return `<button type="button" class="${k.btn} ${k.btnSecondary} flex-1" data-sheet-close>ปิด</button>`;
    const busy = mk.busy;
    const late = lateMode();
    if (mk.mode === 'fail') {
      return `<button type="button" class="${k.btn} ${k.btnSecondary} flex-1" data-qc-act="mark-back"${busy ? ' disabled' : ''}>${esc(MSG.back)}</button>` +
        `<button type="button" class="${k.btn} ${k.btnDanger} flex-1" data-qc-act="mark-fail-save"${busy ? ' disabled aria-busy="true"' : ''}>${busy === 'fail' ? esc(MSG.saving) : icon('alert-triangle') + esc(late ? MSG.lateSaveFail : MSG.saveFail)}</button>`;
    }
    const first = openFirst();   // M2: before the anchor was tapped, both result buttons are secondary
    return `<button type="button" class="${k.btn} ${k.btnSecondary} flex-1" data-qc-act="mark-fail"${busy ? ' disabled' : ''}>${esc(MSG.markFail)}</button>` +
      `<button type="button" class="${k.btn} ${first ? k.btnSecondary : k.btnPrimary} flex-1 whitespace-nowrap" data-qc-act="mark-pass" data-weight="${first ? 'secondary' : 'primary'}"${busy ? ' disabled aria-busy="true"' : ''}>${busy === 'pass' ? esc(MSG.saving) : icon('check') + esc(late ? MSG.latePass : MSG.markPass)}</button>`;
  }
  /** [เปิดชีต QC] was tapped: remembered for machine|date; the default navigation is kept (a new tab / the Sheets app). */
  function markOpened() {
    if (!mark) return;
    rememberOpened(linkKeyOf(mark.machineId, mark.date));
    mark.opened = true;
    mark.passWarn = false;
    setTimeout(() => {   // after the anchor's own activation
      if (!mark) return;
      paintMark();
      // fix round 2 (N6): the repaint replaced the anchor — keyboard focus returns to it
      const a = sheetPart('[data-qc-act="open-sheet"]');
      if (a) { try { a.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }, 0);
  }
  /** [ติ๊กแล้ว · ผ่าน]: before the sheet was opened from the app, the first tap only shows the inline note (M2). */
  function tapPass() {
    if (!mark || mark.busy) return;
    if (openFirst() && !mark.passWarn) { mark.passWarn = true; paintMark(); return; }
    C.spawn(() => submitMark('pass'));
  }
  function markRequestId(p) {
    const key = json(p);
    if (mark.rid && mark.ridFor === key) return mark.rid;
    mark.rid = C.Api.newId();
    mark.ridFor = key;
    return mark.rid;
  }
  /** saveQc {machineId, date, manual: true, result, note, baseVersion: 0} (a past date: the Supervisor, S3). */
  async function submitMark(result) {
    const mk = mark;
    if (!mk || mk.busy || !on() || !mayMark() || recordOf(mk.machineId, mk.date)) return;
    let note = '';
    if (result === 'fail') {
      note = norm(mk.note);
      if (!QE.correctiveOk(note)) {
        mk.error = MSG.needNote;
        paintMark();
        const ta = sheetPart('[data-qc-in="note"]');
        if (ta) { try { ta.focus(); } catch (e) { /* ignore */ } }
        return;
      }
    }
    if (!C.requireInternet()) return;
    const alive = C.alive();
    const p = { machineId: mk.machineId, date: mk.date, manual: true, result, note, baseVersion: 0 };
    mk.busy = result;
    mk.error = '';
    paintMark();
    let res = null, err = null;
    try { res = await C.userCall('saveQc', p, { requestId: markRequestId(p) }); } catch (e) { err = e; }
    if (!alive()) return;
    mk.busy = '';
    if (err) {
      const code = apiCode(err);
      if (code === 'CONFLICT' && err.details && err.details.record) {
        applyRecord(err.details.record);
        C.toast('⚠️ ' + MSG.conflict, 0, { error: true });
      } else {
        if (code === 'FORBIDDEN' || code === 'NOT_FOUND' || (code === 'VALIDATION' && mk.date !== U().todayStr())) refetch();
        // inline only (n6); a lost answer names the buttons of link mode (m3)
        if (!sessionError(err)) mk.error = err && err.name === 'ApiError' && C.Api.isTransient(err) && err.code !== 'BUSY' ? MSG.maybeSavedMark : errText(err);
      }
      if (mark === mk) paintMark();
      return;
    }
    const r = applyRecord(res && res.record);
    if (!r) refetch();
    C.toast(result === 'fail' ? MSG.savedFail : MSG.savedPass, 4000);
    if (mark === mk) { mk.mode = 'choose'; mk.note = ''; mk.passWarn = false; paintMark(); }
  }
  /** cancelQc {machineId, date, baseVersion} of a manual record (the doer today, the Supervisor). */
  async function unmark() {
    const mk = mark;
    const r = mk ? recordOf(mk.machineId, mk.date) : null;
    if (!r || !canUnmark(r) || mk.busy) return;
    const alive = C.alive();
    const ok = await C.confirm(MSG.unmarkConfirm, { title: MSG.unmark, danger: true, okLabel: MSG.unmark, cancelLabel: 'ไม่ยกเลิก', icon: 'trash' });
    if (!alive() || !ok || !C.requireInternet()) return;
    mk.busy = 'unmark';
    paintMark();
    let res = null, err = null;
    try { res = await C.userCall('cancelQc', { machineId: r.machineId, date: r.date, baseVersion: r.version }); } catch (e) { err = e; }
    if (!alive()) return;
    mk.busy = '';
    if (err) {
      if (apiCode(err) === 'CONFLICT' && err.details && err.details.record) applyRecord(err.details.record);
      if (apiCode(err) === 'NOT_FOUND') dropRecord(r.machineId, r.date);
      if (apiCode(err) === 'FORBIDDEN') refetch();
      toastError(err);
      if (mark === mk) paintMark();
      return;
    }
    const next = cleanRecord(res && res.record);
    if (next) applyRecord(next); else dropRecord(r.machineId, r.date);
    C.toast(MSG.unmarked, 3000);
    if (mark === mk) paintMark();
  }

  /* ---------------------------------------------------------------- the QC form */
  function openForm(unitId, record) {
    const u = unitOf(unitId) || (record ? { id: record.unitId, label: (unitOf(record.unitId) || {}).label || '', machineId: record.machineId } : null);
    const machineId = record ? record.machineId : u && u.machineId;
    const tpl = tplOf(machineId);
    const t = todayDate();
    if (!u || !tpl || !t) return;
    const n = QE.count(tpl);
    let answers = new Array(n).fill('');
    let warmup = false, corrective = '', by2 = '', notice = '';
    if (record) {
      if (record.tpl === tpl.hash && record.answers.length === n) answers = record.answers.split('').map(x => (QE.ANSWERS.indexOf(x) >= 0 ? x : ''));
      else notice = MSG.tplChanged;   // the record belongs to an older template: every item is answered again
      warmup = record.warmup; corrective = record.corrective; by2 = record.by2;
    } else {
      const dr = C.store.draft.get(DRAFT_FORM);
      if (dr && dr.machineId === machineId && dr.date === t && dr.tpl === tpl.hash && Array.isArray(dr.answers) && dr.answers.length === n) {
        answers = dr.answers.map(x => (QE.ANSWERS.indexOf(x) >= 0 ? x : ''));
        warmup = dr.warmup === true; corrective = s(dr.corrective, 600); by2 = s(dr.by2, 100);
      }
    }
    form = {
      unitId: u.id, label: u.label, machineId, date: t, tpl, answers, warmup, corrective, by2,
      baseVersion: record ? record.version : 0, doer: record ? record.by : me(), rid: '', ridFor: '', busy: false, error: '', notice,
      collapsed: new Set()
    };
    const m = machineOf(machineId);
    openSheet('form', 'QC ' + u.label, formBodyHtml(m), formActionsHtml());
    sheet.machineId = machineId; sheet.date = t; sheet.unitId = u.id;
    paintFormMeta();
    if (!record) maybePull(machineId);
  }
  function formBodyHtml(m) {
    const k = K();
    const f = form;
    const c = cfg();
    let html = `<p class="${k.textMeta}">เครื่อง ${esc(m ? m.label : '-')} · ${esc(dateText(f.date))}${f.baseVersion ? ' · แก้ไขรายการของ ' + esc(f.doer === me() ? 'คุณ' : f.doer || '-') : ''}</p>`;
    if (f.notice) html += `<p class="${k.banner} ${k.bannerWarn}" data-qc-notice>${icon('alert-triangle', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">${esc(f.notice)}</span></p>`;
    if (c && !c.myQcName && f.doer === me()) {
      html += `<div class="${k.note}" data-qc-noname>${icon('info', 'w-5 h-5 shrink-0 mt-0.5 text-accent-700')}<span class="min-w-0"><span class="block font-medium text-ink-900">${esc(MSG.noQcName)}</span><span class="block ${k.textMeta}">${esc(MSG.noQcNameSub)}</span></span></div>`;
    }
    html += `<div class="flex flex-wrap items-center gap-2"><button type="button" class="${k.btn} ${k.btnTonal} flex-1 basis-40" data-qc-act="all-pass">${icon('check')}${esc(MSG.allPass)}</button>` +
      `<p class="${k.textMeta} tabular-nums whitespace-nowrap" data-qc-progress aria-live="polite"></p></div>`;
    html += f.tpl.groups.map((g, gi) => groupHtml(g, gi)).join('');
    html += warmHtml() + correctiveHtml() + by2Html() +
      `<p class="${k.fieldError} hidden" role="alert" data-qc-error></p>`;
    return html;
  }
  function groupHtml(g, gi) {
    const k = K();
    const items = QE.itemsFlat(form.tpl).filter(it => it.gi === gi);
    const open = !form.collapsed.has(gi);
    return `<section class="rounded-2xl border-2 border-brand-100 overflow-hidden" data-qc-group-box="${gi}">` +
      `<button type="button" class="flex items-center gap-2 w-full min-h-[48px] px-3 text-left bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-400" data-qc-act="group" data-qc-group-head="${gi}" aria-expanded="${open}" aria-controls="qcGroup-${gi}">` +
      `<span class="min-w-0 flex-1 font-display text-sm font-medium leading-5 text-ink-900 break-words">${esc(g.name || 'รายการตรวจ')}</span>` +
      `<span class="shrink-0" data-qc-group-state="${gi}"></span>` + icon(open ? 'chevron-up' : 'chevron-down', 'w-5 h-5 shrink-0 text-ink-400') + `</button>` +
      `<ul id="qcGroup-${gi}" class="divide-y divide-brand-50${open ? '' : ' hidden'}">` + items.map(itemHtml).join('') + `</ul></section>`;
  }
  function itemHtml(it) {
    const v = form.answers[it.i] || '';
    return `<li class="${ITEM_ROW}${v === 'N' ? ' ' + ITEM_FAILED : ''}" data-qc-item="${it.i}" data-value="${v}">` +
      `<span class="min-w-0 flex-1 text-sm leading-5 text-ink-900 break-words" id="qcItem-${it.i}">${esc(it.label)}` +
      `<span class="block text-xs font-semibold leading-4 text-coral-700${v === 'N' ? '' : ' hidden'}" data-qc-item-fail>ไม่ผ่าน</span>` +
      (it.def === 'A' ? `<span class="block ${K().textCaption}">ค่าปกติ N/A</span>` : '') + `</span>` +
      `<span class="flex items-center gap-1 shrink-0" role="radiogroup" aria-labelledby="qcItem-${it.i}">` +
      QE.ANSWERS.map(a => `<button type="button" role="radio" aria-checked="${v === a}" aria-label="${a === 'Y' ? 'ผ่าน (Y)' : a === 'N' ? 'ไม่ผ่าน (N)' : 'ไม่เกี่ยวข้อง (N/A)'}" class="${TOGGLE_BASE} ${v === a ? TOGGLE_ON[a] : TOGGLE_OFF}" data-qc-val="${a}">${esc(QE.ANSWER_LABEL[a])}</button>`).join('') +
      `</span></li>`;
  }
  function warmHtml() {
    const k = K();
    const steps = form.tpl.warmup;
    return `<section class="rounded-2xl border-2 border-brand-100 p-3 space-y-2" data-qc-warm>` +
      `<h3 class="font-display text-sm font-medium leading-5 text-ink-900">Tube warm up</h3>` +
      (steps.length ? `<ol class="flex flex-wrap gap-1.5">${steps.map(x => `<li class="${k.tag} h-auto min-h-[24px] whitespace-normal">${esc(x)}</li>`).join('')}</ol>` : '') +
      `<label class="flex items-center gap-3 min-h-[44px] cursor-pointer"><input type="checkbox" class="w-6 h-6 shrink-0 accent-brand-600" data-qc-in="warm"${form.warmup ? ' checked' : ''}>` +
      `<span class="text-sm font-medium leading-6 text-ink-900">Tube warm up แล้ว</span></label></section>`;
  }
  function correctiveHtml() {
    const k = K();
    return `<div class="space-y-1 hidden" data-qc-corrective><label class="${k.label}" for="qcCorrective">Corrective action <span class="text-coral-700" data-qc-corrective-req>(จำเป็นเมื่อมีข้อไม่ผ่าน)</span></label>` +
      `<textarea id="qcCorrective" class="${k.textarea} min-h-[88px] resize-none" rows="3" maxlength="300" data-qc-in="corrective" placeholder="เช่น แจ้งช่าง เปลี่ยนสายแล้ว ใช้เครื่องสำรอง">${esc(form.corrective)}</textarea>` +
      `<p class="${k.dialogCount}" data-qc-corrective-count aria-live="off"></p></div>`;
  }
  function by2Options() {
    const c = cfg();
    let list = staffNames().filter(n => n !== me() && n !== form.doer);
    if (c && c.named) list = list.filter(n => c.named.indexOf(n) >= 0);
    else if (c && c.names) list = list.filter(n => !!c.names[n]);
    if (form.by2 && list.indexOf(form.by2) < 0) list.unshift(form.by2);
    return list;
  }
  function by2Html() {
    const k = K();
    const list = by2Options();
    return `<div><label class="${k.label}" for="qcBy2">ผู้ตรวจคนที่ 2 (ไม่บังคับ)</label>` +
      `<select id="qcBy2" class="${k.select}" data-qc-in="by2"><option value="">— ไม่มี —</option>` +
      list.map(n => `<option value="${esc(n)}"${n === form.by2 ? ' selected' : ''}>${esc(n)}</option>`).join('') + `</select></div>`;
  }
  function formActionsHtml() {
    const k = K();
    const busy = form && form.busy;
    return `<button type="button" class="${k.btn} ${k.btnSecondary} flex-1" data-sheet-close${busy ? ' disabled' : ''}>ยกเลิก</button>` +
      `<button type="button" class="${k.btn} ${k.btnPrimary} flex-1" data-qc-act="save"${busy ? ' disabled aria-busy="true"' : ''}>${busy ? esc(MSG.saving) : icon('check') + 'บันทึก QC'}</button>`;
  }
  function anyN() { return form.answers.indexOf('N') >= 0; }
  /** One item row after a tap (no full repaint: the scroll position and the focus stay). */
  function paintItem(i) {
    const row = sheetPart('[data-qc-item="' + i + '"]');
    if (!row) return;
    const v = form.answers[i] || '';
    row.dataset.value = v;
    row.className = ITEM_ROW + (v === 'N' ? ' ' + ITEM_FAILED : '');
    const fl = row.querySelector('[data-qc-item-fail]');
    if (fl) fl.classList.toggle('hidden', v !== 'N');
    row.querySelectorAll('[data-qc-val]').forEach(b => {
      const a = b.dataset.qcVal;
      b.setAttribute('aria-checked', String(v === a));
      b.className = TOGGLE_BASE + ' ' + (v === a ? TOGGLE_ON[a] : TOGGLE_OFF);
    });
  }
  /** Progress, the groups' N / open counts, the corrective field, the error and the actions. */
  function paintFormMeta() {
    if (!form || !sheet.el) return;
    const k = K();
    const n = form.answers.length;
    const answered = form.answers.filter(Boolean).length;
    const prog = sheetPart('[data-qc-progress]');
    if (prog) prog.textContent = 'ตอบแล้ว ' + answered + '/' + n;
    const items = QE.itemsFlat(form.tpl);
    form.tpl.groups.forEach((g, gi) => {
      const el = sheetPart('[data-qc-group-state="' + gi + '"]');
      if (!el) return;
      const mine = items.filter(it => it.gi === gi);
      const nN = mine.filter(it => form.answers[it.i] === 'N').length;
      const left = mine.filter(it => !form.answers[it.i]).length;
      C.setHtml(el, nN ? kit().pill('ไม่ผ่าน ' + nN, 'danger') : left ? `<span class="${k.textCaption}">${left === mine.length ? mine.length + ' ข้อ' : 'เหลือ ' + left}</span>` : kit().pill('ครบ', 'ok', 'check'));
    });
    const box = sheetPart('[data-qc-corrective]');
    if (box) {
      const need = anyN();
      box.classList.toggle('hidden', !need && !norm(form.corrective));
      const req = box.querySelector('[data-qc-corrective-req]');
      if (req) { req.textContent = need ? '(จำเป็นเมื่อมีข้อไม่ผ่าน)' : '(ไม่บังคับ)'; req.className = need ? 'text-coral-700' : 'text-slate-500 font-normal'; }
      const cnt = box.querySelector('[data-qc-corrective-count]');
      if (cnt) { const len = norm(form.corrective).length; cnt.textContent = len + '/300'; cnt.className = len > 300 ? k.dialogCountDanger : k.dialogCount; }
    }
    const err = sheetPart('[data-qc-error]');
    if (err) {
      err.classList.toggle('hidden', !form.error);
      C.setHtml(err, form.error ? icon('alert-triangle', 'w-4 h-4 shrink-0 mt-0.5') + `<span class="min-w-0">${esc(form.error)}</span>` : '');
    }
    const acts = sheetPart('[data-qc-actions]');
    if (acts) C.setHtml(acts, formActionsHtml());
    if (sheet.el) sheet.el.querySelectorAll('[data-qc-val], [data-qc-act="all-pass"], [data-qc-in]').forEach(x => { x.disabled = !!form.busy; });
  }
  function saveFormDraft() {
    if (!form || form.baseVersion) return;
    if (!form.answers.some(Boolean) && !form.warmup && !norm(form.corrective) && !form.by2) { C.store.draft.remove(DRAFT_FORM); return; }
    C.store.draft.set(DRAFT_FORM, { machineId: form.machineId, date: form.date, tpl: form.tpl.hash, answers: form.answers, warmup: form.warmup, corrective: form.corrective, by2: form.by2 });
  }
  function setAnswer(i, v) {
    if (!form || form.busy || i < 0 || i >= form.answers.length || QE.ANSWERS.indexOf(v) < 0) return;
    form.answers[i] = v;
    if (form.error) form.error = '';
    paintItem(i);
    paintFormMeta();
    saveFormDraft();
  }
  function allPass() {
    if (!form || form.busy) return;
    const def = QE.defaults(form.tpl).split('');
    form.answers = def;
    form.error = '';
    def.forEach((_, i) => paintItem(i));
    paintFormMeta();
    saveFormDraft();
  }
  function toggleGroup(gi) {
    if (!form) return;
    if (form.collapsed.has(gi)) form.collapsed.delete(gi); else form.collapsed.add(gi);
    const open = !form.collapsed.has(gi);
    const head = sheetPart('[data-qc-group-head="' + gi + '"]');
    const list = sheetPart('#qcGroup-' + gi);
    if (head) {
      head.setAttribute('aria-expanded', String(open));
      const svg = head.querySelector('svg:last-child');
      if (svg) svg.outerHTML = icon(open ? 'chevron-up' : 'chevron-down', 'w-5 h-5 shrink-0 text-ink-400');
    }
    if (list) list.classList.toggle('hidden', !open);
  }
  function formPayload() {
    return {
      machineId: form.machineId, date: form.date, answers: form.answers.join(''), tpl: form.tpl.hash, warmup: !!form.warmup,
      corrective: norm(form.corrective), by2: form.by2 || '', baseVersion: form.baseVersion
    };
  }
  /** The requestId of this payload: the same payload sent again after a lost answer is replayed by the server. */
  function formRequestId(p) {
    const key = json(p);
    if (form.rid && form.ridFor === key) return form.rid;
    form.rid = C.Api.newId();
    form.ridFor = key;
    return form.rid;
  }
  function validateForm() {
    const left = form.answers.filter(x => !x).length;
    if (left) {
      const first = form.answers.indexOf('');
      return { msg: MSG.needAll(left), focus: '[data-qc-item="' + first + '"] [data-qc-val="Y"]', group: QE.itemsFlat(form.tpl)[first].gi };
    }
    const text = norm(form.corrective);
    if (text.length > QE.CORRECTIVE_MAX) return { msg: MSG.correctiveLong, focus: '[data-qc-in="corrective"]' };
    if (anyN() && !QE.correctiveOk(text)) return { msg: MSG.needCorrective, focus: '[data-qc-in="corrective"]' };
    return null;
  }
  async function submitForm() {
    if (!form || form.busy || !on()) return;
    const bad = validateForm();
    if (bad) {
      form.error = bad.msg;
      if (bad.group !== undefined && form.collapsed.has(bad.group)) toggleGroup(bad.group);
      paintFormMeta();
      const el = sheetPart(bad.focus);
      if (el) { try { el.focus(); el.scrollIntoView({ block: 'center' }); } catch (e) { /* ignore */ } }
      return;
    }
    if (!C.requireInternet()) return;
    const alive = C.alive();
    const f = form;
    const p = formPayload();
    f.busy = true;
    f.error = '';
    paintFormMeta();
    let res = null, err = null;
    try { res = await C.userCall('saveQc', p, { requestId: formRequestId(p) }); } catch (e) { err = e; }
    if (!alive()) return;
    if (err) { formFailed(f, err); f.busy = false; if (form === f) paintFormMeta(); return; }
    f.busy = false;
    if (form === f) form = null;   // the sheet becomes the view of the saved record (refreshSheet leaves it alone)
    const r = applyRecord(res && res.record);
    if (f.baseVersion === 0) C.store.draft.remove(DRAFT_FORM);
    if (!r) { C.toast(MSG.saved); closeSheet(); refetch(); return; }
    const pending = QE.syncFamily(r.sync) === 'pending';
    C.toast(pending ? MSG.savedSync : MSG.saved, 3000);
    if (sheet.kind === 'form' && sheetOpen()) openView(r.machineId, r.date);
    if (pending) C.spawn(() => startSync(r.machineId, r.date));
  }
  function formFailed(f, e) {
    const code = apiCode(e);
    if (sessionError(e)) return;
    if (code === 'VALIDATION' && e.details && e.details.tpl) {
      const tpl = cleanTpl(e.details.tpl);
      if (tpl && form === f) {
        const m = machineOf(f.machineId);
        if (m) {
          withData(d => {
            const c = cleanConfig(d.config);
            if (c) c.machines = c.machines.map(x => (x.id === m.id ? Object.assign({}, x, { file: Object.assign({}, x.file || { year: 0, header: cleanHeader(null) }, { tpl }) }) : x));
            d.config = c;
            return d;
          });
        }
        const answers = QE.remap(f.tpl, f.answers, tpl);
        f.tpl = tpl; f.answers = answers; f.notice = MSG.tplChanged; f.error = MSG.tplChanged; f.rid = ''; f.busy = false;
        openSheet('form', 'QC ' + f.label, formBodyHtml(m), formActionsHtml());
        paintFormMeta();
        return;
      }
    }
    if (code === 'CONFLICT' && e.details && e.details.record) {
      if (form === f) form = null;
      const r = applyRecord(e.details.record);
      C.toast('⚠️ ' + MSG.conflict, 0, { error: true });
      if (r && sheet.kind === 'form' && sheetOpen()) openView(r.machineId, r.date);
      return;
    }
    if (code === 'FORBIDDEN' || code === 'NOT_FOUND' || code === 'CONFLICT') refetch();
    if (form === f) f.error = e && e.name === 'ApiError' && C.Api.isTransient(e) && e.code !== 'BUSY' ? MSG.maybeSaved : errText(e);
    if (!(e && e.name === 'ApiError' && C.Api.isTransient(e))) toastError(e);
  }

  /* ---------------------------------------------------------------- the view sheet */
  function openView(machineId, date, notice) {
    const r = recordOf(machineId, date);
    if (!r) return;
    const u = unitOf(r.unitId) || (cfg() ? cfg().units.filter(x => x.machineId === machineId)[0] : null);
    sheet.machineId = machineId; sheet.date = date; sheet.unitId = u ? u.id : '';
    sheet.notice = notice || '';
    form = null;
    openSheet('view', 'QC ' + (u ? u.label : (machineOf(machineId) || {}).label || ''), viewBodyHtml(r), viewActionsHtml(r));
  }
  function paintView() {
    const r = recordOf(sheet.machineId, sheet.date);
    if (!r) return;
    const b = sheetPart('[data-qc-body]'), a = sheetPart('[data-qc-actions]');
    if (b) C.setHtml(b, viewBodyHtml(r));
    if (a) C.setHtml(a, viewActionsHtml(r));
  }
  function viewBodyHtml(r) {
    const k = K();
    const m = machineOf(r.machineId);
    const tplNow = tplOf(r.machineId);
    const st = QE.statusOf(r, true);
    const tone = st.state === 'attention' ? k.statusBoxRejected : st.state === 'syncing' ? k.statusBoxPending : r.source === 'sheet' ? k.statusBoxPartial : st.syncState === 'off' ? k.statusBoxPartial : k.statusBoxOk;
    let html = `<p class="${k.textMeta}">เครื่อง ${esc(m ? m.label : '-')} · ${esc(dateText(r.date))}</p>`;
    if (sheet.notice) html += `<p class="${k.banner} ${k.bannerInfo}" data-qc-notice>${icon('info', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">${esc(sheet.notice)}</span></p>`;
    html += `<div class="flex flex-wrap items-center gap-1.5" data-qc-view-chips>${stateChip(st.result === 'fail' ? 'fail' : r.source === 'sheet' ? 'sheet' : 'pass')}${r.source === 'sheet' ? '' : syncChip(r)}</div>`;
    const rk = retryKind(r);
    html += `<div class="${k.statusBox} ${tone} flex-wrap" data-qc-sync-text>${icon(st.state === 'attention' ? 'alert-triangle' : st.state === 'syncing' ? 'clock' : 'info', 'w-5 h-5 shrink-0 mt-0.5')}` +
      `<span class="min-w-0 flex-1 basis-48">${esc(QE.syncText(r))}` +
      (isSup() && r.syncNote ? `<span class="block ${k.textMeta} break-words ${k.wrapAnywhere}" data-qc-sync-note>รายละเอียด: ${esc(r.syncNote)}</span>` : '') + `</span>` +
      (rk ? `<span class="w-full">${retryBtn(r, rk, 'w-full')}</span>` : '') + `</div>`;
    const rows = [['ทำโดย', (r.by ? (r.by === me() ? r.by + ' (คุณ)' : r.by) : (r.source === 'sheet' ? 'ในชีต (ไม่ทราบบัญชี)' : '-'))]];
    if (r.by2) rows.push(['ผู้ตรวจคนที่ 2', r.by2]);
    const at = QE.timeText(r.at);
    if (at && r.source === 'app') rows.push(['บันทึกในแอป', at]);
    if (r.sheetStamp) rows.push(['ชีตลงเวลา', U().thaiStampShort(r.sheetStamp)]);
    if (r.sheetPass) rows.push(['ชีตแสดงผล', r.sheetPass]);
    rows.push(['Tube warm up', r.warmup ? 'ทำแล้ว' : 'ไม่ได้ติ๊ก']);
    html += `<dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm leading-6" data-qc-view-meta>` +
      rows.map(x => `<dt class="text-slate-500 whitespace-nowrap">${esc(x[0])}</dt><dd class="min-w-0 text-ink-900 break-words">${esc(x[1])}</dd>`).join('') + `</dl>`;
    if (r.flag === 'stamp-mismatch') html += `<p class="${k.banner} ${k.bannerWarn}" data-qc-flag>${icon('alert-triangle', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">วันที่ที่ชีตลงเวลาไว้ไม่ตรงกับวันของช่องนี้ — ตรวจในชีต</span></p>`;
    const sameTpl = !!tplNow && r.tpl === tplNow.hash && r.answers.length === QE.count(tplNow);
    const failedLabels = sameTpl ? QE.failed(tplNow, r.answers) : [];
    const nFail = QE.failedCount(r.answers);
    if (nFail) {
      html += `<div class="rounded-2xl border-2 border-coral-200 bg-coral-50 p-3 space-y-1" data-qc-failed><p class="font-display text-sm font-medium leading-5 text-coral-700">ข้อที่ไม่ผ่าน (${nFail})</p>` +
        (failedLabels.length ? `<ul class="list-disc pl-5 text-sm leading-6 text-ink-900">${failedLabels.map(l => `<li class="break-words">${esc(l)}</li>`).join('')}</ul>` : '') + `</div>`;
    }
    if (r.corrective) html += `<div data-qc-view-corrective><p class="${k.label}">Corrective action</p><p class="${k.textBody} whitespace-pre-wrap break-words">${esc(r.corrective)}</p></div>`;
    if (sameTpl) {
      html += `<details class="group rounded-2xl border-2 border-brand-100" data-qc-all><summary class="flex items-center gap-2 min-h-[48px] px-3 cursor-pointer select-none font-display text-sm font-medium leading-5 text-ink-900">` +
        `<span class="flex-1">ดูทุกรายการ (${QE.count(tplNow)})</span>${icon('chevron-down', 'w-5 h-5 shrink-0 text-ink-400 transition-transform group-open:rotate-180')}</summary>` +
        `<div class="px-3 pb-3 space-y-3">` + tplNow.groups.map((g, gi) => `<div><p class="${k.textCaption} pb-1">${esc(g.name)}</p><ul class="divide-y divide-brand-50">` +
          QE.itemsFlat(tplNow).filter(it => it.gi === gi).map(it => {
            const v = r.answers.charAt(it.i);
            return `<li class="flex items-center gap-2 py-1.5" data-qc-view-item="${it.i}" data-value="${esc(v)}"><span class="min-w-0 flex-1 text-sm leading-5 text-ink-900 break-words">${esc(it.label)}</span>` +
              kit().pill(QE.answerText(v), v === 'N' ? 'danger' : v === 'Y' ? 'ok' : 'neutral') + `</li>`;
          }).join('') + `</ul></div>`).join('') + `</div></details>`;
    } else if (r.answers) {
      html += `<p class="${k.textCaption}">แบบฟอร์มในชีตเปลี่ยนไปหลังบันทึก — แสดงเฉพาะผลรวม</p>`;
    }
    if (isSup()) {
      html += `<div class="pt-2 border-t border-brand-100"><button type="button" class="${k.btn} ${k.btnGhostDanger} -ml-2" data-qc-act="cancel">${icon('trash')}ยกเลิกรายการ</button></div>`;
    }
    return html;
  }
  function viewActionsHtml(r) {
    const k = K();
    return `<button type="button" class="${k.btn} ${k.btnSecondary} flex-1" data-sheet-close>ปิด</button>` +
      (editable(r) ? `<button type="button" class="${k.btn} ${k.btnPrimary} flex-1" data-qc-act="edit">${icon('pencil')}แก้ไข</button>` : '');
  }
  async function cancelRecord() {
    const r = recordOf(sheet.machineId, sheet.date);
    if (!r || !isSup()) return;
    const alive = C.alive();
    const written = r.source === 'app' && QE.syncFamily(r.sync) !== 'off';
    const ok = await C.confirm(r.source === 'sheet' || !written ? MSG.cancelConfirmSheet : MSG.cancelConfirmApp, { title: 'ยกเลิกรายการ QC', danger: true, okLabel: 'ยกเลิกรายการ', cancelLabel: 'ไม่ยกเลิก', icon: 'trash' });
    if (!alive() || !ok || !C.requireInternet()) return;
    let res = null, err = null;
    try { res = await C.userCall('cancelQc', { machineId: r.machineId, date: r.date, baseVersion: r.version }); } catch (e) { err = e; }
    if (!alive()) return;
    if (err) {
      if (apiCode(err) === 'CONFLICT' && err.details && err.details.record) applyRecord(err.details.record);
      if (apiCode(err) === 'NOT_FOUND') dropRecord(r.machineId, r.date);
      toastError(err);
      if (apiCode(err) === 'FORBIDDEN') refetch();
      return;
    }
    const next = cleanRecord(res && res.record);
    if (!next) {
      dropRecord(r.machineId, r.date);
      closeSheet();
      C.toast(QE.serverStateText('removed'), 3000);
      return;
    }
    applyRecord(next);
    if (QE.syncFamily(next.sync) === 'undo') C.spawn(() => startSync(next.machineId, next.date));
  }

  /* ---------------------------------------------------------------- settings: unit sheet */
  function openUnitEditor(key) {
    const list = unitsList();
    const u = key ? list.filter(x => x.key === key)[0] : null;
    const firstMachine = machinesList().filter(m => m.active)[0];
    unitEd.key = u ? u.key : '';
    unitEd.fields = u ? clone(u) : { key: '', id: null, label: '', group: 'ipd', rule: { kind: 'station', station: 'ipd' }, machineId: firstMachine ? firstMachine.id : '', days: 'work', active: true, version: 0 };
    unitEd.error = '';
    unitEd.groupTouched = !!u && u.group !== groupOfRule(u.rule);   // fix round 1 (UX n8)
    openSheet('unit', u ? 'แก้ไขจุด QC' : 'เพิ่มจุด QC', unitEditorBody(), unitEditorActions());
  }
  function unitEditorBody() {
    const k = K();
    const f = unitEd.fields;
    const ruleVal = f.rule.kind === 'line' ? 'line:' + f.rule.line : 'station:' + (f.rule.station || '');
    const ruleOpts = `<optgroup label="คนที่อยู่ Station">` + U().STATIONS.map(st => `<option value="station:${st.id}"${ruleVal === 'station:' + st.id ? ' selected' : ''}>Station ${esc(st.name)}</option>`).join('') + `</optgroup>` +
      `<optgroup label="เทคสาย Portable">` + RULE_LINES.map(n => `<option value="line:${n}"${ruleVal === 'line:' + n ? ' selected' : ''}>Portable สาย ${n}</option>`).join('') + `</optgroup>`;
    const machines = machinesList();
    const mOpts = `<option value="">— เลือกเครื่อง —</option>` + machines.map(m => `<option value="${esc(m.id)}"${m.id === f.machineId ? ' selected' : ''}>${esc(m.label)}${m.active ? '' : ' (ปิดใช้งาน)'}</option>`).join('');
    return `<div><label class="${k.label}" for="qcUfLabel">ชื่อจุด</label><input type="text" id="qcUfLabel" class="${k.input}" data-qc-uf="label" maxlength="${LABEL_MAX}" value="${esc(f.label)}" placeholder="เช่น Portable สาย 1"></div>` +
      `<div><label class="${k.label}" for="qcUfGroup">กลุ่ม</label><select id="qcUfGroup" class="${k.select}" data-qc-uf="group">` +
      QE.GROUPS.map(g => `<option value="${g}"${g === f.group ? ' selected' : ''}>${esc(QE.GROUP_LABEL[g])}</option>`).join('') + `</select></div>` +
      `<div><label class="${k.label}" for="qcUfRule">ผู้รับผิดชอบ</label><select id="qcUfRule" class="${k.select}" data-qc-uf="rule">${ruleOpts}</select>` +
      `<p class="${k.textMeta} mt-1">สาย Portable: เทคของสายนั้นตามตารางสาย (ถ้าวันนั้นไม่มีตารางสาย ใช้ทุกคนที่อยู่ Station Portable)</p></div>` +
      `<div><label class="${k.label}" for="qcUfMachine">เครื่อง</label><select id="qcUfMachine" class="${k.select}" data-qc-uf="machine">${mOpts}</select></div>` +
      `<div><label class="${k.label}" for="qcUfDays">ต้องทำ</label><select id="qcUfDays" class="${k.select}" data-qc-uf="days">` +
      `<option value="work"${f.days === 'work' ? ' selected' : ''}>วันทำการ (จันทร์–ศุกร์ ไม่รวมวันหยุด)</option><option value="all"${f.days === 'all' ? ' selected' : ''}>ทุกวัน</option></select></div>` +
      `<p class="${k.fieldError}${unitEd.error ? '' : ' hidden'}" role="alert" data-qc-uf-error>${unitEd.error ? icon('alert-triangle', 'w-4 h-4 shrink-0 mt-0.5') + `<span>${esc(unitEd.error)}</span>` : ''}</p>`;
  }
  /** fix round 1 (UX n8): the group a rule implies (station ipd → IPD, a line or station portable → Portable, er → ER;
   *  R8: station cancer → CANCER CENTER). */
  function groupOfRule(rule) {
    if (!rule) return 'other';
    if (rule.kind === 'line') return 'portable';
    return rule.station === 'ipd' ? 'ipd' : rule.station === 'er' ? 'er' : rule.station === 'portable' ? 'portable' :
      rule.station === 'cancer' ? 'cancer' : 'other';
  }
  function unitEditorActions() {
    const k = K();
    return `<button type="button" class="${k.btn} ${k.btnSecondary} flex-1" data-sheet-close>ยกเลิก</button>` +
      `<button type="button" class="${k.btn} ${k.btnPrimary} flex-1" data-qc-act="apply-unit">${icon('check')}ใช้</button>`;
  }
  function readUnitEditor() {
    const f = unitEd.fields;
    const v = sel => { const el = sheetPart('[data-qc-uf="' + sel + '"]'); return el ? el.value : ''; };
    f.label = norm(v('label')).slice(0, LABEL_MAX);
    f.group = QE.GROUPS.indexOf(v('group')) >= 0 ? v('group') : 'other';
    const rv = v('rule');
    f.rule = /^line:\d$/.test(rv) ? { kind: 'line', line: +rv.slice(5) } : cleanRule({ kind: 'station', station: rv.slice(8) });
    f.machineId = v('machine');
    f.days = v('days') === 'all' ? 'all' : 'work';
  }
  function applyUnit() {
    readUnitEditor();
    const f = unitEd.fields;
    let err = '';
    if (!f.label) err = 'ใส่ชื่อจุด (ไม่เกิน 40 ตัวอักษร)';
    else if (!f.machineId || !machineOf(f.machineId)) err = 'เลือกเครื่องของจุดนี้';
    else if (f.rule.kind === 'station' && !f.rule.station) err = 'เลือกผู้รับผิดชอบ';
    if (err) {
      unitEd.error = err;
      const b = sheetPart('[data-qc-body]');
      if (b) b.innerHTML = unitEditorBody();
      return;
    }
    editDraft('units', list => {
      if (unitEd.key) return list.map(x => (x.key === unitEd.key ? Object.assign({}, x, f, { key: x.key, id: x.id, version: x.version }) : x));
      const key = 'new-' + Date.now().toString(36) + '-' + (++set.newSeq);
      return list.concat([Object.assign({}, f, { key, id: null, version: 0, active: true })]);
    });
    ui.open.units = true;
    closeSheet();
    C.render();
  }

  /* ---------------------------------------------------------------- settings: link a file (probe → confirm → link) */
  function openLink(machineId, year) {
    link.machineId = machineId || '';
    link.year = year || nowYear();
    link.text = '';
    link.label = '';
    link.busy = '';
    link.result = null;
    link.error = '';
    link.seq++;
    const m = machineId ? machineOf(machineId) : null;
    openSheet('link', m ? (canWrite() ? 'ผูกไฟล์ชีต — ' : 'ลิงก์ชีต QC — ') + m.label : 'เพิ่มเครื่อง', linkBody(), linkActions());
  }
  function paintLink() {
    const b = sheetPart('[data-qc-body]'), a = sheetPart('[data-qc-actions]');
    if (b) b.innerHTML = linkBody();
    if (a) a.innerHTML = linkActions();
  }
  function yearOptions(selected, guess) {
    const y = nowYear();
    const list = [y - 1, y, y + 1];
    if (guess && list.indexOf(guess) < 0 && guess >= MIN_YEAR && guess <= MAX_YEAR) list.push(guess);
    if (selected && list.indexOf(selected) < 0) list.push(selected);
    return list.filter(x => x >= MIN_YEAR && x <= MAX_YEAR).sort().map(x => `<option value="${x}"${x === selected ? ' selected' : ''}>${x + 543} (ค.ศ. ${x})</option>`).join('');
  }
  function linkBody() {
    if (!canWrite()) return linkOnlyBody();
    const k = K();
    const m = link.machineId ? machineOf(link.machineId) : null;
    const busy = !!link.busy;
    let html = '';
    if (!link.result || !link.result.ok) {
      if (!m) html += `<div><label class="${k.label}" for="qcLinkLabel">ชื่อเครื่อง</label><input type="text" id="qcLinkLabel" class="${k.input}" data-qc-in="link-label" maxlength="${LABEL_MAX}" value="${esc(link.label)}" placeholder="เช่น Port#10"${busy ? ' disabled' : ''}></div>`;
      html += `<div><label class="${k.label}" for="qcLinkText">ลิงก์ไฟล์ชีต QC</label>` +
        `<textarea id="qcLinkText" class="${k.textarea} min-h-[72px] resize-none ${k.wrapAnywhere}" rows="2" data-qc-in="link" autocomplete="off" spellcheck="false" placeholder="วางลิงก์ https://docs.google.com/spreadsheets/d/…"${busy ? ' disabled' : ''}>${esc(link.text)}</textarea>` +
        `<p class="${k.textMeta} mt-1">${esc(MSG.probeHint)}</p></div>`;
      if (link.result && !link.result.ok) {
        html += `<p class="${k.banner} ${k.bannerDanger}" data-qc-probe-fail="${esc(link.result.fail)}">${icon('alert-triangle', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">${esc(QE.probeFailText(link.result.fail))}</span></p>`;
      }
    } else {
      const f = link.result.file;
      const rows = [['ชื่อไฟล์', f.name], ['Machine Number (B2)', f.header.no], ['รุ่น', f.header.model], ['S/N', f.header.sn], ['Site', f.header.site],
        ['ปีในไฟล์ (B3)', f.b3 || '-'], ['รายการตรวจ', QE.count(f.tpl) + ' ข้อ ใน ' + f.tpl.groups.length + ' หมวด'],
        ['รายชื่อผู้ตรวจในชีต', f.names === 'range' ? 'อ่านจากแท็บ Data ได้' : f.names === 'list' ? 'เป็นรายการในช่อง' : 'ไม่มีรายการให้เลือก'],
        ['จับคู่ชื่ออัตโนมัติ', Object.keys(f.matches).length + ' คน']].filter(x => x[1] !== '');
      html += `<p class="${k.statusBox} ${k.statusBoxOk}" data-qc-probe-ok>${icon('check-circle', 'w-5 h-5 shrink-0 mt-0.5 text-emerald-700')}<span class="min-w-0">เป็นแบบฟอร์ม QC ที่รองรับ — ตรวจข้อมูลแล้วกดยืนยัน</span></p>` +
        `<dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm leading-6" data-qc-probe-file>` +
        rows.map(x => `<dt class="text-slate-500">${esc(x[0])}</dt><dd class="min-w-0 text-ink-900 break-words ${k.wrapAnywhere}">${esc(x[1])}</dd>`).join('') + `</dl>`;
      if (!m) html += `<div><label class="${k.label}" for="qcLinkLabel2">ชื่อเครื่อง</label><input type="text" id="qcLinkLabel2" class="${k.input}" data-qc-in="link-label" maxlength="${LABEL_MAX}" value="${esc(link.label)}"${busy ? ' disabled' : ''}></div>`;
      html += `<div><label class="${k.label}" for="qcLinkYear">ใช้กับปี</label><select id="qcLinkYear" class="${k.select}" data-qc-in="link-year"${busy ? ' disabled' : ''}>${yearOptions(link.year, f.yearGuess)}</select></div>`;
      if (f.yearGuess && f.yearGuess !== link.year) html += `<p class="${k.banner} ${k.bannerWarn}" data-qc-year-warn>${icon('alert-triangle', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">ปีในไฟล์ (B3) คือ ${f.yearGuess + 543} — ตรวจว่าเลือกปีถูกต้อง</span></p>`;
      if (m && m.years.indexOf(link.year) >= 0) html += `<p class="${k.note}">${icon('info', 'w-5 h-5 shrink-0 mt-0.5 text-accent-700')}<span class="min-w-0">เครื่องนี้มีไฟล์ของปี ${link.year + 543} อยู่แล้ว — ยืนยันแล้วจะใช้ไฟล์นี้แทน</span></p>`;
      if (admin.data && !admin.data.writeHome && !/สำเนา|copy/i.test(f.name)) html += `<p class="${k.textCaption}">${esc(MSG.writeHomeOff)}</p>`;
    }
    if (link.error) html += `<p class="${k.fieldError}" role="alert" data-qc-link-error>${icon('alert-triangle', 'w-4 h-4 shrink-0 mt-0.5')}<span class="min-w-0">${esc(link.error)}</span></p>`;
    return html;
  }
  /** R7 §11 link mode: label (new machine), year, the pasted link — no probe, no fingerprint. */
  function linkOnlyBody() {
    const k = K();
    const m = link.machineId ? machineOf(link.machineId) : null;
    const busy = !!link.busy;
    let html = '';
    if (!m) html += `<div><label class="${k.label}" for="qcLinkLabel">ชื่อเครื่อง</label><input type="text" id="qcLinkLabel" class="${k.input}" data-qc-in="link-label" maxlength="${LABEL_MAX}" value="${esc(link.label)}" placeholder="เช่น Port#10"${busy ? ' disabled' : ''}></div>`;
    html += `<div><label class="${k.label}" for="qcLinkYear">ปี</label><select id="qcLinkYear" class="${k.select}" data-qc-in="link-year"${busy ? ' disabled' : ''}>${yearOptions(link.year, 0)}</select></div>` +
      `<div><label class="${k.label}" for="qcLinkText">ลิงก์ไฟล์ชีต QC</label>` +
      `<textarea id="qcLinkText" class="${k.textarea} min-h-[72px] resize-none ${k.wrapAnywhere}" rows="2" data-qc-in="link" autocomplete="off" spellcheck="false" placeholder="วางลิงก์ https://docs.google.com/spreadsheets/d/…"${busy ? ' disabled' : ''}>${esc(link.text)}</textarea>` +
      `<p class="${k.textMeta} mt-1">${esc(MSG.linkHint)}</p></div>`;
    if (m && m.years.indexOf(link.year) >= 0) html += `<p class="${k.note}">${icon('info', 'w-5 h-5 shrink-0 mt-0.5 text-accent-700')}<span class="min-w-0">เครื่องนี้มีลิงก์ของปี ${link.year + 543} อยู่แล้ว — บันทึกแล้วจะใช้ลิงก์นี้แทน</span></p>`;
    if (link.error) html += `<p class="${k.fieldError}" role="alert" data-qc-link-error>${icon('alert-triangle', 'w-4 h-4 shrink-0 mt-0.5')}<span class="min-w-0">${esc(link.error)}</span></p>`;
    return html;
  }
  /** linkQcFile {machineId | null, label?, year, link} (R7 §11.2: a scope-less server stores an unverified link). */
  async function saveLinkOnly() {
    if (link.busy || !isSup()) return;
    readLinkInputs();
    const label = norm(link.label).slice(0, LABEL_MAX);
    if (!link.machineId && !label) { link.error = MSG.needLabel; paintLink(); return; }
    if (!QE.parseLink(link.text)) { link.error = norm(link.text) ? QE.probeFailText('link') : MSG.needLink; paintLink(); return; }
    if (!(link.year >= MIN_YEAR && link.year <= MAX_YEAR)) { link.error = 'เลือกปีของไฟล์'; paintLink(); return; }
    if (!C.requireInternet()) return;
    const alive = C.alive(), my = link.seq;
    const params = { machineId: link.machineId || null, year: link.year, link: link.text.trim() };
    if (!link.machineId) params.label = label;
    link.busy = 'link';
    link.error = '';
    paintLink();
    let res = null, err = null;
    try { res = await C.userCall('linkQcFile', params); } catch (e) { err = e; }
    if (!alive() || my !== link.seq) return;
    link.busy = '';
    if (err) {
      link.error = apiCode(err) === 'VALIDATION' && err.details && err.details.fail ? QE.probeFailText(err.details.fail) : errText(err);
      paintLink();
      if (apiCode(err) === 'FORBIDDEN' || apiCode(err) === 'CONFLICT') C.handleError(err);
      return;
    }
    const m = applyMachine(res && res.machine);
    const year = link.year;
    closeSheet();
    C.toast(MSG.linkSaved(m ? m.label : label, year), 4000);
    ui.open.machines = true;
    if (m) ui.machineOpen[m.id] = true;
    linkMem.clear();
    loadAdmin(true);
    refetchFull();   // R7-IT BUG 1: linkQcFile answers {machine} only
    C.render();
  }
  function linkActions() {
    const k = K();
    const busy = link.busy;
    if (!canWrite()) {
      return `<button type="button" class="${k.btn} ${k.btnSecondary} flex-1" data-sheet-close${busy ? ' disabled' : ''}>ยกเลิก</button>` +
        `<button type="button" class="${k.btn} ${k.btnPrimary} flex-1" data-qc-act="link-save"${busy ? ' disabled aria-busy="true"' : ''}>${busy === 'link' ? 'กำลังบันทึก…' : icon('check') + esc(MSG.saveLink)}</button>`;
    }
    if (link.result && link.result.ok) {
      return `<button type="button" class="${k.btn} ${k.btnSecondary} flex-1" data-qc-act="probe-again"${busy ? ' disabled' : ''}>ตรวจไฟล์อื่น</button>` +
        `<button type="button" class="${k.btn} ${k.btnPrimary} flex-1" data-qc-act="link"${busy ? ' disabled aria-busy="true"' : ''}>${busy === 'link' ? 'กำลังผูกไฟล์…' : icon('check') + 'ยืนยันผูกไฟล์'}</button>`;
    }
    return `<button type="button" class="${k.btn} ${k.btnSecondary} flex-1" data-sheet-close${busy ? ' disabled' : ''}>ยกเลิก</button>` +
      `<button type="button" class="${k.btn} ${k.btnPrimary} flex-1" data-qc-act="probe"${busy ? ' disabled aria-busy="true"' : ''}>${busy === 'probe' ? 'กำลังตรวจไฟล์…' : icon('search') + 'ตรวจไฟล์'}</button>`;
  }
  function cleanProbe(r) {
    if (!r || typeof r !== 'object') return null;
    if (r.ok !== true) return { ok: false, fail: ['link', 'open', 'tab', 'header', 'blocks', 'items', 'data', 'scope'].indexOf(r.fail) >= 0 ? r.fail : 'open' };
    const f = r.file && typeof r.file === 'object' ? r.file : {};
    const tpl = cleanTpl(f.tpl);
    if (!tpl) return { ok: false, fail: 'items' };
    const mt = {};
    const src = f.matches && typeof f.matches === 'object' ? f.matches : {};
    Object.keys(src).forEach(n => { if (typeof src[n] === 'string' && QE.qcNameOk(src[n])) mt[n] = src[n]; });
    const yg = intOf(f.yearGuess, 0);
    return {
      ok: true,
      file: { name: s(f.name, 200), b3: s(String(f.b3 === undefined || f.b3 === null ? '' : f.b3), 40), yearGuess: yg >= MIN_YEAR && yg <= MAX_YEAR ? yg : 0,
        header: cleanHeader(f.header), tpl, fp: s(f.fp, 64), names: f.names === 'range' || f.names === 'list' ? f.names : 'none', matches: mt }
    };
  }
  function readLinkInputs() {
    const t = sheetPart('[data-qc-in="link"]'), l = sheetPart('[data-qc-in="link-label"]'), y = sheetPart('[data-qc-in="link-year"]');
    if (t) link.text = t.value;
    if (l) link.label = l.value;
    if (y) link.year = intOf(y.value, link.year);
  }
  async function probe() {
    if (link.busy || !isSup()) return;
    readLinkInputs();
    if (!link.machineId && !norm(link.label)) { link.error = MSG.needLabel; paintLink(); return; }
    if (!QE.parseLink(link.text)) { link.error = norm(link.text) ? QE.probeFailText('link') : MSG.needLink; paintLink(); return; }
    if (!C.requireInternet()) return;
    const alive = C.alive(), my = link.seq;
    link.busy = 'probe';
    link.error = '';
    paintLink();
    let res = null, err = null;
    try { res = await C.userCall('probeQc', { link: link.text.trim() }); } catch (e) { err = e; }
    if (!alive() || my !== link.seq) return;
    link.busy = '';
    if (err) { link.error = errText(err); paintLink(); if (!sessionError(err) && apiCode(err) === 'FORBIDDEN') C.handleError(err); return; }
    link.result = cleanProbe(res) || { ok: false, fail: 'open' };
    if (link.result.ok) {
      const g = link.result.file.yearGuess;
      if (g && !(link.machineId && machineOf(link.machineId) && link.year !== nowYear())) link.year = g;
      matches = Object.assign({}, matches, link.result.file.matches);
    }
    paintLink();
  }
  async function doLink() {
    if (link.busy || !link.result || !link.result.ok || !isSup()) return;
    readLinkInputs();
    const label = norm(link.label).slice(0, LABEL_MAX);
    if (!link.machineId && !label) { link.error = MSG.needLabel; paintLink(); return; }
    if (!(link.year >= MIN_YEAR && link.year <= MAX_YEAR)) { link.error = 'เลือกปีของไฟล์'; paintLink(); return; }
    if (!C.requireInternet()) return;
    const alive = C.alive(), my = link.seq;
    const params = { machineId: link.machineId || null, year: link.year, link: link.text.trim(), fp: link.result.file.fp };
    if (!link.machineId) params.label = label;
    link.busy = 'link';
    link.error = '';
    paintLink();
    let res = null, err = null;
    try { res = await C.userCall('linkQcFile', params); } catch (e) { err = e; }
    if (!alive() || my !== link.seq) return;
    link.busy = '';
    if (err) {
      link.error = errText(err);
      if (apiCode(err) === 'VALIDATION' && err.details && err.details.fail) link.error = QE.probeFailText(err.details.fail);
      paintLink();
      if (apiCode(err) === 'FORBIDDEN' || apiCode(err) === 'CONFLICT') C.handleError(err);
      return;
    }
    const m = applyMachine(res && res.machine);
    const year = link.year;
    closeSheet();
    C.toast(MSG.linked(m ? m.label : label, year), 4000);
    if (Object.keys(link.result.file.matches).length) ui.open.names = true;
    ui.open.machines = true;
    loadAdmin(true);
    refetchFull();   // R7-IT BUG 1
    C.render();
  }

  /* ---------------------------------------------------------------- settings: dry run */
  function openDry(machineId) {
    const t = todayDate();
    const r = t ? recordOf(machineId, t) : null;
    const m = machineOf(machineId);
    if (!r || !m) { C.toast(MSG.dryNeedRecord, 4000); return; }
    dry.machineId = machineId;
    dry.result = null;
    dry.error = '';
    dry.busy = true;
    openSheet('dry', 'ทดลองเขียน — ' + m.label, dryBody(), dryActions());
    C.spawn(async () => {
      if (!C.requireInternet()) { dry.busy = false; dry.error = MSG.connection; paintDry(); return; }
      const alive = C.alive();
      let res = null, err = null;
      try { res = await C.call('syncQc', { machineId, date: t, dryRun: true }, { attempts: 1 }); } catch (e) { err = e; }
      if (!alive() || dry.machineId !== machineId) return;
      dry.busy = false;
      if (err) dry.error = errText(err);
      else dry.result = res && typeof res === 'object' ? res : { state: '' };
      if (res && res.record) applyRecord(res.record);
      paintDry();
    });
  }
  function paintDry() {
    if (sheet.kind !== 'dry') return;
    const b = sheetPart('[data-qc-body]'), a = sheetPart('[data-qc-actions]');
    if (b) C.setHtml(b, dryBody());
    if (a) C.setHtml(a, dryActions());
  }
  function dryBody() {
    const k = K();
    let html = `<p class="${k.note}">${icon('info', 'w-5 h-5 shrink-0 mt-0.5 text-accent-700')}<span class="min-w-0">ทดลองเท่านั้น — อ่านไฟล์ของวันนี้แล้วแสดงช่องที่แอปจะเขียน ไม่มีการเขียนจริง</span></p>`;
    if (dry.busy) return html + `<div data-qc-dry="loading">${kit().skeleton(4)}</div>`;
    if (dry.error) return html + `<p class="${k.fieldError}" role="alert">${icon('alert-triangle', 'w-4 h-4 shrink-0 mt-0.5')}<span class="min-w-0">${esc(dry.error)}</span></p>`;
    const r = dry.result || {};
    if (r.state !== 'dry') {
      const t = QE.serverStateText(r.state, r) || 'ทดลองเขียนไม่ได้ในตอนนี้';
      return html + `<p class="${k.banner} ${k.bannerWarn}" data-qc-dry="${esc(r.state || 'none')}">${icon('alert-triangle', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">${esc(t)}</span></p>`;
    }
    const diff = arr(r.diff).filter(x => x && typeof x === 'object').slice(0, 60);
    const cls = typeof r.class === 'string' ? r.class : '';
    html += `<p class="${k.banner} ${cls === 'foreign' ? k.bannerDanger : k.bannerOk}" data-qc-dry="${esc(cls)}">${icon(cls === 'foreign' ? 'alert-triangle' : 'check-circle', 'w-5 h-5 shrink-0 mt-0.5')}<span class="min-w-0">${esc(DRY_CLASS[cls] || cls)}</span></p>`;
    if (!diff.length) return html + `<p class="${k.textMeta}">ไม่มีช่องที่ต้องเขียน (ช่องในชีตตรงกับรายการแล้ว)</p>`;
    const cell = v => (v === true ? 'ติ๊ก' : v === false ? 'ไม่ติ๊ก' : v === '' || v === null || v === undefined ? '(ว่าง)' : String(v));
    html += `<div class="overflow-x-auto overscroll-x-contain -mx-1"><table class="w-full text-sm leading-5 border-collapse" data-qc-dry-table><thead><tr class="text-left ${k.textCaption}"><th class="py-1 px-1 font-medium">ช่อง</th><th class="py-1 px-1 font-medium">ตอนนี้</th><th class="py-1 px-1 font-medium">จะเขียน</th></tr></thead><tbody>` +
      diff.map(x => `<tr class="border-t border-brand-50 align-top" data-qc-dry-row="${esc(s(x.key, 40))}"><td class="py-1.5 px-1 text-ink-900 break-words">${esc(s(x.label, 120) || s(x.key, 40))}</td>` +
        `<td class="py-1.5 px-1 text-slate-500 break-words">${esc(cell(x.from))}</td><td class="py-1.5 px-1 font-medium text-ink-900 break-words">${esc(cell(x.to))}</td></tr>`).join('') + `</tbody></table></div>`;
    return html;
  }
  function dryActions() { const k = K(); return `<button type="button" class="${k.btn} ${k.btnSecondary} flex-1" data-sheet-close>ปิด</button>`; }

  /* ---------------------------------------------------------------- settings: saving a card */
  function prepare(card) {
    if (card === 'units') {
      const list = unitsList();
      const stored = storedUnits();
      const byId = new Map(stored.map(u => [u.id, u]));
      const order = list.filter(u => u.active).concat(list.filter(u => !u.active));
      for (const u of order) {
        if (!norm(u.label)) return { error: 'จุด QC ทุกจุดต้องมีชื่อ' };
        if (u.active && (!u.machineId || !machineOf(u.machineId))) return { error: '"' + u.label + '" ยังไม่ได้เลือกเครื่อง' };
      }
      const out = [];
      order.forEach((u, i) => {
        const row = { id: u.id || null, label: norm(u.label).slice(0, LABEL_MAX), group: u.group, rule: clone(u.rule), machineId: u.machineId, days: u.days, active: u.active, sort: i + 1, baseVersion: u.id ? u.version : 0 };
        const old = u.id ? byId.get(u.id) : null;
        const oldSort = old ? (unitOf(old.id) || {}).sort : null;
        if (!old || json([old.label, old.group, old.rule, old.machineId, old.days, old.active]) !== json([row.label, row.group, row.rule, row.machineId, row.days, row.active]) || oldSort !== row.sort) out.push(row);
      });
      if (!out.length) return null;
      return { send: () => C.userCall('saveQcConfig', { units: out }) };
    }
    if (card === 'machines') {
      const list = machinesList();
      const y = nowYear();
      for (const x of list) {
        if (!norm(x.label)) return { error: MSG.needLabel };
        const m = machineOf(x.id);
        if (x.write && m && !m.write && m.years.indexOf(y) < 0) return { error: MSG.writeNeedsFile(x.label) };
      }
      const out = [];
      const turnedOn = [];
      list.forEach((x, i) => {
        const m = machineOf(x.id);
        if (!m) return;
        const row = { id: x.id, label: norm(x.label).slice(0, LABEL_MAX), active: x.active, write: x.write, sort: i + 1, baseVersion: m.version };
        if (row.label !== m.label || row.active !== m.active || row.write !== m.write || row.sort !== m.sort) out.push(row);
        if (row.write && !m.write) turnedOn.push(row.label);
      });
      if (!out.length) return null;
      return { confirm: turnedOn.length ? MSG.writeOnConfirm(turnedOn) : '', send: () => C.userCall('saveQcConfig', { machines: out }) };
    }
    const d = set.draft.names || {};
    const st = storedNames();
    const out = {};
    for (const n of Object.keys(d)) {
      const v = norm(d[n]);
      if (v === (st[n] || '')) continue;
      if (v && !QE.qcNameOk(v)) return { error: 'ชื่อ QC ของ ' + n + ' ต้องเป็นตัวอักษรภาษาอังกฤษ ไม่เกิน 40 ตัว' };
      out[n] = v;
    }
    if (!Object.keys(out).length) return null;
    return { send: () => C.userCall('saveQcConfig', { names: out }) };
  }
  async function saveCard(card) {
    if (!on() || set.busy[card] || !isSup()) return;
    const prep = prepare(card);
    if (!prep) { setDraft(card, null); C.render(); return; }
    if (prep.error) { set.error[card] = prep.error; C.render(); C.toast('⚠️ ' + prep.error, 0, { error: true }); return; }
    const alive = C.alive();
    if (prep.confirm) {
      const ok = await C.confirm(prep.confirm, { title: 'เปิดเขียนลงชีต', okLabel: 'เปิดเขียนลงชีต', icon: 'table' });
      if (!alive() || !ok) return;
    }
    if (!C.requireInternet()) return;
    set.busy[card] = true;
    set.error[card] = null;
    C.render();
    let res = null, err = null;
    try { res = await prep.send(); } catch (e) { err = e; }
    if (!alive()) return;
    set.busy[card] = false;
    if (err) cardFailed(card, err);
    else {
      if (res && res.config) applyConfig(res.config);
      setDraft(card, null);
      refetchFull();   // R7-IT BUG 1: saveQcConfig answers {config} only — today.units comes with getQc
      C.toast(SAVED[card], 4000);
    }
    C.render();
  }
  function cardFailed(card, e) {
    if (sessionError(e)) return;
    let msg;
    if (!e || e.name !== 'ApiError') { msg = 'เกิดข้อผิดพลาด: ' + ((e && e.message) || String(e)); C.toast(msg, 0, { error: true }); }
    else if (C.Api.isTransient(e)) { msg = e.code === 'BUSY' ? e.message : MSG.netFail; C.handleError(e, { write: true }); }
    else if (e.code === 'CONFLICT') {
      msg = (e.message || 'มีการแก้ไขจากเครื่องอื่น') + ' — แสดงข้อมูลล่าสุดแล้ว ตรวจแล้วแก้ใหม่';
      if (e.details && e.details.config) applyConfig(e.details.config); else refetch();
      setDraft(card, null);
      C.toast('⚠️ ' + msg, 0, { error: true });
    } else if (e.code === 'FORBIDDEN') { msg = e.message || 'บันทึกไม่สำเร็จ'; C.handleError(e); }
    else { msg = e.message || 'บันทึกไม่สำเร็จ'; C.toast('⚠️ ' + msg, 0, { error: true }); if (e.code === 'VALIDATION') refetch(); }
    set.error[card] = msg;
  }
  async function removeFile(machineId, year) {
    const m = machineOf(machineId);
    if (!m || !isSup()) return;
    const alive = C.alive();
    const lm = !canWrite();   // fix round 1 (UX m8): link mode removes a LINK, never a file
    const ok = await C.confirm(lm ? MSG.removeLinkConfirm(m.label, year) : MSG.removeFileConfirm(m.label, year),
      { title: lm ? 'ลบลิงก์ของปี' : 'ลบไฟล์ของปี', danger: true, okLabel: lm ? 'ลบลิงก์' : 'ลบไฟล์', icon: 'trash' });
    if (!alive() || !ok || !C.requireInternet()) return;
    let res = null, err = null;
    try { res = await C.userCall('saveQcConfig', { removeFiles: [{ machineId, year }] }); } catch (e) { err = e; }
    if (!alive()) return;
    if (err) { cardFailed('machines', err); C.render(); return; }
    if (res && res.config) applyConfig(res.config);
    refetchFull();   // R7-IT BUG 1: the units of that machine may have lost their link
    C.toast((lm ? '🗑️ ลบลิงก์ปี ' : '🗑️ ลบไฟล์ปี ') + (year + 543) + ' แล้ว', 3000);
    linkMem.clear();
    loadAdmin(true);
    C.render();
  }
  /** fix round 1 (UX m7): a machine row of saveQcConfig {machines} with a change. */
  function machineRow(m, patch) { return Object.assign({ id: m.id, label: m.label, active: m.active, write: m.write, sort: m.sort, baseVersion: m.version }, patch || {}); }
  /** Rename / ปิดใช้งาน / ขึ้น-ลง / the write switch: ONE saveQcConfig {machines: rows} at once (like the links). */
  async function saveMachines(rows, okText, confirm) {
    if (!rows.length || set.busy.machines || !isSup()) return;
    const alive = C.alive();
    if (confirm) {
      const opts = typeof confirm === 'string' ? { text: confirm, title: 'เปิดเขียนลงชีต', okLabel: 'เปิดเขียนลงชีต', icon: 'table' } : confirm;
      const ok = await C.confirm(opts.text, { title: opts.title, okLabel: opts.okLabel, icon: opts.icon, danger: !!opts.danger });
      if (!alive() || !ok) return;
    }
    if (!C.requireInternet()) return;
    set.busy.machines = true;
    set.error.machines = null;
    ui.open.machines = true;
    C.render();
    let res = null, err = null;
    try { res = await C.userCall('saveQcConfig', { machines: rows }); } catch (e) { err = e; }
    if (!alive()) return;
    set.busy.machines = false;
    if (err) cardFailed('machines', err);
    else {
      if (res && res.config) applyConfig(res.config);
      refetchFull();   // R7-IT BUG 1
      C.toast(okText, 3000);
    }
    C.render();
  }
  async function renameMachine(id) {
    const m = machineOf(id);
    if (!m) return;
    const alive = C.alive();
    const v = await C.prompt('ชื่อเครื่อง', m.label, { title: 'แก้ชื่อเครื่อง', okLabel: 'ใช้', maxLength: LABEL_MAX, data: { qcRename: id } });
    if (!alive() || v === null || v === undefined) return;
    const label = norm(v).slice(0, LABEL_MAX);
    if (!label || label === m.label) return;
    await saveMachines([machineRow(m, { label })], '✅ เปลี่ยนชื่อเครื่องเป็น ' + label + ' แล้ว');
  }
  function toggleMachine(id) {
    const m = machineOf(id);
    if (!m) return Promise.resolve();
    if (!m.active) return saveMachines([machineRow(m, { active: true })], '✅ เปิดใช้งานเครื่อง ' + m.label + ' แล้ว');   // ON: at once
    // fix round 2 (R2-2): OFF stops the reminders of the QC points that use the machine — ask first
    const used = activeUnits().filter(u => u.machineId === m.id).map(u => u.label);
    return saveMachines([machineRow(m, { active: false })], '✅ ปิดใช้งานเครื่อง ' + m.label + ' แล้ว', {
      title: 'ปิดใช้งานเครื่อง', okLabel: 'ปิดใช้งาน', icon: 'alert-triangle', danger: true,
      text: MSG.machineOffConfirm(m.label, used)
    });
  }
  function toggleWrite(id) {
    const m = machineOf(id);
    if (!m) return Promise.resolve();
    const on2 = !m.write;
    if (on2 && m.years.indexOf(nowYear()) < 0) { set.error.machines = MSG.writeNeedsFile(m.label); C.render(); return Promise.resolve(); }
    return saveMachines([machineRow(m, { write: on2 })], on2 ? '✅ เปิดเขียนลงชีตของ ' + m.label + ' แล้ว' : '✅ ปิดเขียนลงชีตของ ' + m.label + ' แล้ว', on2 ? MSG.writeOnConfirm([m.label]) : '');
  }
  function moveMachine(id, delta) {
    const list = (cfg() ? cfg().machines : []).slice();
    const i = list.findIndex(m => m.id === id);
    const moved = moveIn(list, i, delta);
    if (moved === list) return Promise.resolve();
    const rows = moved.map((m, k2) => (m.sort !== k2 + 1 ? machineRow(m, { sort: k2 + 1 }) : null)).filter(Boolean);
    return saveMachines(rows, '✅ บันทึกลำดับเครื่องแล้ว');
  }
  function moveIn(list, i, delta) {
    const j = i + delta;
    if (i < 0 || j < 0 || j >= list.length) return list;
    const out = list.slice();
    const t = out[i]; out[i] = out[j]; out[j] = t;
    return out;
  }

  /* ---------------------------------------------------------------- events */
  function act(t) { return t && t.closest ? t.closest('[data-qc-act]') : null; }
  function onRootClick(e) {
    if (!C) return;
    const sg = e.target && e.target.closest ? e.target.closest('[data-qc-seg]') : null;
    if (sg) {
      const id = sg.dataset.qcSeg;
      if (SEGS.some(x => x.id === id && (!x.sup || isSup()))) { ui.seg = id; if (id === 'settings') loadAdmin(false); C.render(); }
      return;
    }
    const b = act(e.target);
    if (!b || b.disabled) return;
    const a = b.dataset.qcAct;
    const id = b.dataset.id;
    switch (a) {
      case 'do': openUnit(b.dataset.unit); break;
      case 'view': openRecord(b.dataset.machine, b.dataset.date); break;
      case 'late': if (isSup()) openMark(b.dataset.unit, b.dataset.date); break;
      case 'sync': case 'retry': C.spawn(() => startSync(b.dataset.machine, b.dataset.date)); break;
      case 'reload': C.spawn(() => loadDomain(true)); C.render(); break;
      case 'reload-month': loadMonth(ui.month, true); C.render(); break;
      case 'reload-admin': loadAdmin(true); C.render(); break;
      case 'month-prev': ui.month = QE.addMonth(ui.month, -1); C.render(); break;
      case 'month-next': ui.month = QE.addMonth(ui.month, 1); C.render(); break;
      case 'month-sync': C.spawn(() => monthSync(b.dataset.machine, ui.month)); break;
      case 'toggle': ui.open[b.dataset.card] = !cardOpen(b.dataset.card); C.render(); break;
      case 'save': C.spawn(() => saveCard(b.dataset.card)); break;
      case 'discard': setDraft(b.dataset.card, null); set.error[b.dataset.card] = null; C.render(); break;
      case 'add-unit': openUnitEditor(''); break;
      case 'u-edit': openUnitEditor(b.dataset.key); break;
      case 'u-up': case 'u-down': {
        const key = b.dataset.key;
        editDraft('units', list => {
          const act2 = list.filter(u => u.active), rest = list.filter(u => !u.active);
          return moveIn(act2, act2.findIndex(u => u.key === key), a === 'u-up' ? -1 : 1).concat(rest);
        });
        C.render();
        break;
      }
      case 'u-remove': {
        const key = b.dataset.key;
        editDraft('units', list => list.filter(u => u.key !== key || !!u.id).map(u => (u.key === key ? Object.assign({}, u, { active: false }) : u)));
        C.render();
        break;
      }
      case 'u-return': {
        const key = b.dataset.key;
        editDraft('units', list => list.map(u => (u.key === key ? Object.assign({}, u, { active: true }) : u)));
        C.render();
        break;
      }
      case 'add-machine': openLink('', nowYear()); break;
      case 'add-year': case 'replace-file': openLink(id, intOf(b.dataset.year, nowYear())); break;
      case 'remove-file': C.spawn(() => removeFile(id, intOf(b.dataset.year, 0))); break;
      // fix round 1 (UX m7): saved at once
      case 'write': C.spawn(() => toggleWrite(id)); break;
      case 'toggle-machine': C.spawn(() => toggleMachine(id)); break;
      case 'rename-machine': C.spawn(() => renameMachine(id)); break;
      case 'm-up': case 'm-down': C.spawn(() => moveMachine(id, a === 'm-up' ? -1 : 1)); break;
      case 'dry': openDry(id); break;
      case 'machine-more': ui.machineOpen[id] = !ui.machineOpen[id]; C.render(); break;
      case 'use-match': {
        const n = b.dataset.name;
        if (matches[n]) { editDraft('names', d => Object.assign(d, { [n]: matches[n] })); C.render(); }
        break;
      }
      case 'use-matches': {
        editDraft('names', d => { staffNames().forEach(n => { if (matches[n]) d[n] = matches[n]; }); return d; });
        C.render();
        break;
      }
      default: break;
    }
  }
  function onRootChange(e) {
    const t = e.target;
    if (!t || !t.dataset || !C) return;
    const k = t.dataset.qcIn;
    if (k === 'month-unit') { ui.unitId = t.value; C.render(); return; }
    if (k === 'qcname') { nameInput(t); C.render(); }
  }
  function onRootInput(e) {
    const t = e.target;
    if (!t || !t.dataset || t.dataset.qcIn !== 'qcname' || !C) return;
    nameInput(t);
    paintCardChrome('names');
    const n = t.dataset.name;
    const v = norm(t.value);
    const bad = !!v && !QE.qcNameOk(v);
    t.toggleAttribute('aria-invalid', bad);
    const err = root && root.querySelector('[data-qc-name-error="' + cssEsc(n) + '"]');
    if (err) err.classList.toggle('hidden', !bad);
  }
  function nameInput(t) {
    const n = t.dataset.name;
    if (!n) return;
    const d = Object.assign({}, set.draft.names || {});
    d[n] = t.value.slice(0, 40);
    setDraft('names', d);
    if (!isDirty('names')) setDraft('names', null);
    set.error.names = null;
  }
  async function monthSync(machineId, month) {
    if (!isSup() || !machineId || !/^\d{4}-\d{2}$/.test(month) || !C.requireInternet()) return;
    const key = 'month|' + machineId + '|' + month;
    if (sync.inflight.has(key)) return;
    sync.inflight.add(key);
    C.render();
    const alive = C.alive();
    let res = null, err = null;
    try { res = await C.userCall('syncQc', { machineId, month }, { attempts: 1 }); } catch (e) { err = e; }
    if (!alive()) return;
    sync.inflight.delete(key);
    if (err) toastError(err);
    else {
      const text = QE.serverStateText(res && res.state === 'month' ? 'month' : res && res.state, res);
      if (text) C.toast(text, 4000);
      if (monthInDomain(month)) await loadDomain(true); else loadMonth(month, true);
      if (!alive()) return;
    }
    C.render();
  }

  function onSheetClick(e) {
    const b = act(e.target);
    if (!C) return;
    const v = e.target && e.target.closest ? e.target.closest('[data-qc-val]') : null;
    if (v && !v.disabled && sheet.kind === 'form') {
      const row = v.closest('[data-qc-item]');
      if (row) setAnswer(intOf(row.dataset.qcItem, -1), v.dataset.qcVal);
      return;
    }
    if (!b || b.disabled) return;
    const a = b.dataset.qcAct;
    switch (a) {
      case 'all-pass': allPass(); break;
      case 'group': toggleGroup(intOf(b.dataset.qcGroupHead, -1)); break;
      case 'save': C.spawn(submitForm); break;
      case 'edit': { const r = recordOf(sheet.machineId, sheet.date); if (r && editable(r)) openForm(r.unitId || sheet.unitId, r); break; }
      case 'sync': case 'retry': C.spawn(() => startSync(b.dataset.machine, b.dataset.date)); break;
      case 'cancel': C.spawn(cancelRecord); break;
      case 'apply-unit': applyUnit(); break;
      case 'probe': C.spawn(probe); break;
      case 'probe-again': readLinkInputs(); link.result = null; link.error = ''; paintLink(); break;
      case 'link': C.spawn(doLink); break;
      case 'link-save': C.spawn(saveLinkOnly); break;
      // R7 §11 link mode
      case 'mark-pass': tapPass(); break;
      case 'open-sheet': markOpened(); break;
      case 'mark-fail': if (mark) { mark.mode = 'fail'; mark.error = ''; paintMark(); const ta = sheetPart('[data-qc-in="note"]'); if (ta) { try { ta.focus(); } catch (e2) { /* ignore */ } } } break;
      case 'mark-back': if (mark) { mark.mode = 'choose'; mark.error = ''; paintMark(); } break;
      case 'mark-fail-save': C.spawn(() => submitMark('fail')); break;
      case 'unmark': C.spawn(unmark); break;
      case 'link-retry': if (mark) { linkMem.delete(linkKeyOf(mark.machineId, mark.date)); ensureLink(mark.machineId, mark.date); paintMark(); } break;
      default: break;
    }
  }
  function onSheetChange(e) {
    const t = e.target;
    if (!t || !t.dataset || !C) return;
    const k = t.dataset.qcIn;
    if (sheet.kind === 'form' && form) {
      if (k === 'warm') { form.warmup = !!t.checked; saveFormDraft(); }
      else if (k === 'by2') { form.by2 = t.value; saveFormDraft(); }
      return;
    }
    if (sheet.kind === 'link' && k === 'link-year') { readLinkInputs(); paintLink(); }
    if (sheet.kind === 'unit' && unitEd.fields) {
      const uf = t.dataset.qcUf;
      if (uf === 'group') unitEd.groupTouched = true;
      if (uf === 'rule' && !unitEd.groupTouched) {
        const rv = t.value;
        const g = groupOfRule(/^line:\d$/.test(rv) ? { kind: 'line', line: +rv.slice(5) } : { kind: 'station', station: rv.slice(8) });
        const sel = sheetPart('[data-qc-uf="group"]');
        if (sel) sel.value = g;
      }
    }
  }
  function onSheetInput(e) {
    const t = e.target;
    if (!t || !t.dataset || !C) return;
    if (sheet.kind === 'mark' && mark && t.dataset.qcIn === 'note') {
      mark.note = t.value.slice(0, 300);
      if (mark.error === MSG.needNote && QE.correctiveOk(mark.note)) {
        mark.error = '';
        const er = sheetPart('[data-qc-error]');
        if (er) { er.classList.add('hidden'); er.innerHTML = ''; }
      }
      const cnt = sheetPart('[data-qc-note-count]');
      if (cnt) { const len = norm(mark.note).length; cnt.textContent = len + '/300'; cnt.className = len > 300 ? K().dialogCountDanger : K().dialogCount; }
      return;
    }
    if (sheet.kind === 'form' && form && t.dataset.qcIn === 'corrective') {
      form.corrective = t.value.slice(0, 600);
      if (form.error === MSG.needCorrective && QE.correctiveOk(form.corrective)) form.error = '';
      paintFormMeta();
      saveFormDraft();
    }
  }

  /* ---------------------------------------------------------------- registration */
  App.register({
    id: ID,
    title: MSG.title,
    icon: 'check-circle',
    nav: { place: 'menu', section: 'mine', order: 40 },
    parent: 'menu',
    visible: c => c.serverHas('qc'),
    // my due units of today (Supervisor: + today's records that need attention); it also keeps the banners in step
    badge: c => syncReminders(c),
    badgeLabel: n => 'QC ที่ต้องทำหรือตรวจ ' + n + ' รายการ',
    init(c) {
      C = c;
      dom = c.domain('qc', { persist: true, empty: EMPTY });
      dom.onStale(() => { C.spawn(() => loadDomain(false)); });
      c.provide('qc.myDay', myDay);
      c.provide('qc', service);
      c.station.addPanel({ id: 'qc', order: 30, render: renderPanel });
      c.on('data', p => {
        if (p && typeof p === 'object' && Object.prototype.hasOwnProperty.call(p, 'changed') && c.serverMode() !== '' && !c.serverHas('qc')) {
          // a server without 'qc' (3.5, e.g. rolled back): nothing of the QC may be shown or kept
          if (dom.version !== '' || data().range) dom.commit(dom.begin(), '', () => clone(EMPTY));
          stopPoll(); clearTimers(); closeSheet();
        } else if (p && p.domain !== 'qc') {
          maybeClear();
          // after a heartbeat: the versions may have arrived before the user (a first login) — fetch what is stale now
          if (Object.prototype.hasOwnProperty.call(p, 'changed') && on() && dom.remote && dom.remote !== dom.version && !dom.loading) C.spawn(() => loadDomain(false));
        }
        syncReminders(c);
        autoSync();
        if (p && p.domain === 'qc') refreshSheet();
      });
      c.on('login', () => { freshDay = ''; sig.due = sig.team = sig.attn = sig.links = null; syncReminders(c); });
      c.on('role', () => {
        sig.due = sig.team = sig.attn = sig.links = null;
        dropAdmin();
        linkMem.clear();
        if (!c.isSup() && ui.seg === 'settings') ui.seg = 'today';
        if (sheet.kind === 'link' || sheet.kind === 'unit' || sheet.kind === 'dry') closeSheet();
        syncReminders(c);
        C.spawn(() => loadDomain(true));
      });
      c.on('online', () => { if (on()) { C.spawn(() => loadDomain(false)); autoSync(); } });
      c.on('logout', () => { freshDay = ''; closeSheet(); stopPoll(); clearTimers(); dropAdmin(); linkMem.clear(); });
      // R8 fix round 1 (m6): after a rename the core has rewritten the name inside the stored drafts ('qc:<card>'): read them
      // again; the admin data (names map) and the reminders are fetched / computed again
      c.on('rename', () => { set.user = ''; sig.due = sig.team = sig.attn = sig.links = null; dropAdmin(); syncReminders(c); });
    },
    mount(el) {
      root = el;
      el.addEventListener('click', onRootClick);
      el.addEventListener('change', onRootChange);
      el.addEventListener('input', onRootInput);
    },
    render(el) { renderScreen(el); },
    show(c, params) {
      const prm = params && typeof params === 'object' ? params : {};
      if (prm.seg && SEGS.some(x => x.id === prm.seg && (!x.sup || c.isSup()))) ui.seg = prm.seg;
      if (!ui.seg) ui.seg = 'today';
      if (typeof prm.month === 'string' && /^\d{4}-\d{2}$/.test(prm.month)) ui.month = prm.month;
      if (typeof prm.unit === 'string') ui.unitId = prm.unit;
      C.spawn(() => loadDomain(false).then(() => { if (prm.open && typeof prm.unit === 'string' && C.current() === ID) openUnit(prm.unit); }));
      if (ui.seg === 'settings') loadAdmin(false);
    },
    hide() {
      if (sheet.kind === 'unit' || sheet.kind === 'link' || sheet.kind === 'dry') closeSheet();
    },
    canLeave() {
      const d = dirtyCards();
      return d.length ? MSG.leave(d.map(titleOf)) : true;
    },
    reset() {
      closeSheet();
      if (sheet.el) { sheet.el.remove(); sheet.el = null; }
      sheet.kind = ''; sheet.machineId = ''; sheet.date = ''; sheet.unitId = ''; sheet.notice = '';
      form = null;
      mark = null;
      linkMem.clear();
      stopPoll();
      clearTimers();
      sync.inflight.clear(); sync.pulled.clear(); sync.seen.clear(); sync.tried.clear();
      dropAdmin();
      monthMem.seq++; monthMem.key = ''; monthMem.loading = false; monthMem.error = null; monthMem.records = null;
      holMem.clear();
      set.user = ''; set.draft = { units: null, machines: null, names: null }; set.busy = {}; set.error = {};
      matches = {};
      link.seq++; link.result = null; link.text = ''; link.busy = '';
      dry.machineId = ''; dry.result = null;
      unitEd.fields = null;
      ui.seg = ''; ui.month = ''; ui.unitId = ''; ui.open = {}; ui.machineOpen = {};
      sig.due = sig.team = sig.attn = sig.links = null;
      freshDay = '';
      memo = { ref: undefined, val: null };
      if (root) { root.innerHTML = ''; root._html = ''; }
    }
  });
})();
