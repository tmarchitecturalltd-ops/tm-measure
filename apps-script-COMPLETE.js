/**
 * TM Measure — submission backend. COMPLETE FILE.
 * ===============================================
 *
 * HOW TO USE THIS FILE
 *   Apps Script editor → Code.gs → click in the code → Ctrl+A → Delete
 *   → paste this entire file → Save (disk icon) →
 *   Deploy → Manage deployments → pencil → Version: New version → Deploy.
 *
 * This is the whole backend, not a patch. Replacing everything with it
 * is the correct action.
 *
 * Receives JSON POSTs from the TM Measure mobile/web app. Appends one
 * row per room to the bound Google Sheet, uploads photos to Drive, and
 * emails an HTML summary to the address in CONFIG.
 *
 * Author: TM Architectural Designs Ltd.
 */

// ─── CONFIG ────────────────────────────────────────────────
const CONFIG = {
  // Goes to the Gmail account directly.
  //
  // This used to be inquiries@tmdesignsltd.com. MailApp accepted every
  // message and the send quota decremented, but nothing was ever
  // delivered — a search of that label found only three emails, all
  // from April. So no submission notification had ever arrived, while
  // the sheet and Drive were filling up correctly the whole time.
  //
  // Point this back at inquiries@ once that address is confirmed to
  // deliver; test with emailDiagnostic() before trusting it.
  recipientEmail: 'tmarchitecturalltd@gmail.com',
  sheetName: 'Submissions',
  companyName: 'TM Architectural Designs Ltd.',
  photoMaxBytes: 5 * 1024 * 1024,
  photoAllowedMimes: ['image/jpeg', 'image/png', 'image/webp'],
  // Voice memos are short and already compressed; 10 MB is a generous
  // ceiling for a few minutes of speech. The MIME list covers what
  // MediaRecorder actually emits: Chrome/Android give audio/webm,
  // iOS Safari gives audio/mp4, Firefox may give audio/ogg.
  audioMaxBytes: 10 * 1024 * 1024,
  audioAllowedMimes: ['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav'],
  // The CAD floor plan the app generates at submit time. DXF is plain
  // text, so a whole house is tens of kilobytes; 5 MB is far more than
  // it can plausibly need and still small enough to catch a runaway.
  drawingMaxBytes: 5 * 1024 * 1024,
  drawingAllowedMimes: ['application/dxf', 'image/vnd.dxf', 'text/plain'],
};

/**
 * Architect secret. Set in Project Settings → Script Properties as
 * ADMIN_SECRET.
 */
function adminSecret_() {
  const value = PropertiesService.getScriptProperties().getProperty('ADMIN_SECRET');
  return value || null;
}

/** Constant-time compare so timing can't probe the secret. */
function safeEqual_(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Gate on the architect secret. Fails CLOSED.
 *
 * This used to return early when ADMIN_SECRET was unset, which meant a
 * missing or mistyped Script Property silently published every
 * submission the business holds — customer names, email addresses,
 * property details and photo links — to anyone who had the /exec URL.
 * That URL is not a secret: it travels in the app bundle and is
 * pasted into the console on any device the architect uses. The
 * failure mode of a misconfiguration must be "nothing works", not
 * "everything is readable".
 */
function requireAdminSecret_(provided) {
  const expected = adminSecret_();
  if (expected === null) {
    console.error('ADMIN_SECRET is not set — refusing architect request.');
    throw new Error(
      'Server not configured: ADMIN_SECRET is not set in Script Properties. ' +
      'Set it, redeploy, then try again.'
    );
  }
  if (!safeEqual_(provided, expected)) {
    throw new Error('Unauthorised. Provide the correct admin secret.');
  }
}

/** Coarse anti-abuse limiter: cap submissions per UTC hour. */
/**
 * Abuse limits.
 *
 * The endpoint is unauthenticated by design — a homeowner should not
 * need an account to send a survey — and its URL ships inside a public
 * app bundle, so it must be assumed known. That is an acceptable trade
 * only if abuse cannot deny service to real customers.
 *
 * The previous limit was a single global counter of 60 per hour. It
 * capped the damage to the sheet and, in doing so, handed anyone a
 * trivial denial of service: sixty scripted requests and every genuine
 * customer for the rest of the hour is turned away with "rate limit
 * reached". The protection was the attack.
 *
 * Now the tight limit is per device and the global ceiling is a
 * backstop set high enough that one abuser cannot reach it before
 * their own per-device limit stops them. A flood from one source
 * exhausts its own allowance, not everyone's.
 *
 * deviceId is client-supplied and therefore trivially rotated. This
 * raises the cost of casual abuse rather than preventing determined
 * abuse; without authentication nothing here can do more than that,
 * and pretending otherwise would be worse than saying so.
 */
const RATE_PER_DEVICE_HOUR = 12;
const RATE_GLOBAL_HOUR = 400;

function checkSubmissionRate_(payload) {
  const cache = CacheService.getScriptCache();
  const hourBucket = String(Math.floor(Date.now() / 3600000));

  const bump = function (key, limit, message) {
    const current = parseInt(cache.get(key) || '0', 10);
    if (current >= limit) throw new Error(message);
    cache.put(key, String(current + 1), 3700);
  };

  const rawId = (payload && payload.deviceId) ? String(payload.deviceId) : '';
  // Only the shape we issue. An arbitrary client string would let
  // someone spray unique ids and fill the cache.
  const deviceId = /^[A-Za-z0-9-]{8,64}$/.test(rawId) ? rawId : 'unknown';

  bump(
    'tm.submit.dev.' + deviceId + '.' + hourBucket,
    RATE_PER_DEVICE_HOUR,
    'You have sent several surveys in a short time. Please try again in an hour, '
      + 'or reply to your confirmation email if you need to send more.'
  );

  bump(
    'tm.submit.all.' + hourBucket,
    RATE_GLOBAL_HOUR,
    'The service is unusually busy. Please try again shortly.'
  );
}

// ─── HTTP ENDPOINTS ────────────────────────────────────────

/**
 * POST /exec
 *
 * Handles survey submissions and every action that carries a secret or
 * personal data, so neither ends up in a URL query string.
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error('Empty request body.');
    }
    const payload = JSON.parse(e.postData.contents);
    const action = String(payload.action || '').toLowerCase();

    // Customer status lookup. Needs BOTH the submission ID and the
    // email on it, so no admin secret is required.
    if (action === 'status') {
      return jsonResponse_({
        ok: true,
        status: getStatusForCustomer_(
          String(payload.id || ''),
          String(payload.email || '')
        ),
      });
    }

    // Architect endpoints. Secret travels in the body, never the URL.
    if (action === 'list') {
      requireAdminSecret_(payload.secret);
      return jsonResponse_({ ok: true, submissions: listSubmissions_() });
    }
    if (action === 'detail') {
      requireAdminSecret_(payload.secret);
      return jsonResponse_({
        ok: true,
        submission: getSubmission_(String(payload.id || '')),
      });
    }
    // Jobs created from labelled email. Same secret as the rest of
    // the console: these carry clients' drawings.
    if (action === 'jobs') {
      requireAdminSecret_(payload.secret);
      return jsonResponse_({ ok: true, jobs: listJobs_() });
    }
    if (action === 'job_file') {
      requireAdminSecret_(payload.secret);
      return jsonResponse_({
        ok: true,
        file: jobFile_(String(payload.id || ''), String(payload.name || '')),
      });
    }
    if (action === 'job_save') {
      requireAdminSecret_(payload.secret);
      return jsonResponse_({
        ok: true,
        saved: saveJobFile_(
          String(payload.id || ''),
          String(payload.name || 'drawing.dxf'),
          String(payload.base64 || ''),
          String(payload.mimeType || 'application/dxf')
        ),
      });
    }
    if (action === 'job_status') {
      requireAdminSecret_(payload.secret);
      return jsonResponse_({
        ok: true,
        updated: setJobStatus_(
          String(payload.id || ''),
          String(payload.status || ''),
          payload.notes == null ? null : String(payload.notes)
        ),
      });
    }
    // Pull anything labelled right now, rather than waiting for the
    // quarter-hour trigger: the dashboard calls this on open so a
    // thread labelled a minute ago is already there.
    if (action === 'ingest') {
      requireAdminSecret_(payload.secret);
      return jsonResponse_(ingestLabelledEmails());
    }
    if (action === 'approve') {
      requireAdminSecret_(payload.secret);
      return jsonResponse_({
        ok: true,
        approvedAt: approveSubmission_(String(payload.id || '')),
      });
    }

    // No action → a survey submission.
    validatePayload_(payload);
    checkSubmissionRate_(payload);

    const submissionId = Utilities.getUuid().slice(0, 8).toUpperCase();
    uploadPhotos_(payload, submissionId);
    appendRows_(payload, submissionId);

    /*
     * A failed notification is not a failed submission.
     *
     * This used to be a bare call. The survey was already in the sheet
     * and the photos already in Drive by the time it ran, so when the
     * mail threw, the customer was told the whole thing had failed and
     * pressed Send again -- writing the same survey a second time under
     * a new id. Two identical rows in the sheet, one anxious customer,
     * and the actual fault (the mail) invisible behind a message that
     * pointed at the submission.
     *
     * The work that matters is done above. If the notification fails,
     * that is our problem to see in the log, not the customer's problem
     * to solve by resubmitting.
     */
    let emailed = true;
    try {
      sendEmail_(payload, submissionId);
    } catch (mailErr) {
      emailed = false;
      console.error('Submission ' + submissionId + ' saved, email failed: ' + mailErr);
    }

    return jsonResponse_({ ok: true, submissionId: submissionId, emailed: emailed });
  } catch (err) {
    console.error(err);
    return jsonResponse_({ ok: false, error: String(err.message || err) });
  }
}

/**
 * GET /exec — health check, plus legacy read endpoints.
 *
 * The app now uses POST for status, list and detail. These GET forms
 * are kept so nothing breaks mid-rollout; they can be deleted once the
 * updated app is live everywhere.
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const action = String(params.action || '').toLowerCase();
    if (!action) {
      return jsonResponse_({
        ok: true,
        service: 'TM Measure submission endpoint',
        note: 'Use POST to submit. GET supports ?action=status only; list and detail are POST-only.',
      });
    }
    if (action === 'status') {
      return jsonResponse_({
        ok: true,
        status: getStatusForCustomer_(String(params.id || ''), String(params.email || '')),
      });
    }
    // list/detail are POST-only. They used to be reachable here with
    // ?secret=… in the query string, which contradicts the rule stated
    // in doPost that the secret never travels in a URL — and a URL is
    // the worst place for it: Apps Script records the full request in
    // the execution log, and it lands in browser history and in the
    // Referer header of anything the page subsequently loads. Every
    // caller in the app already POSTs, so nothing is lost by refusing.
    if (action === 'list' || action === 'detail') {
      throw new Error(
        'Use POST for ' + action + '. Query-string secrets are not accepted.'
      );
    }
    throw new Error('Unknown action: ' + action);
  } catch (err) {
    console.error(err);
    return jsonResponse_({ ok: false, error: String(err.message || err) });
  }
}

// ─── ARCHITECT READ ENDPOINTS ──────────────────────────────

function listSubmissions_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.sheetName);
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const lastCol = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  const idxOf = function (h) { return headers.indexOf(h); };
  const cSubmitted = idxOf('Submitted At');
  const cId = idxOf('Submission ID');
  const cName = idxOf('Customer Name');
  const cEmail = idxOf('Email');
  const cProject = idxOf('Project Name');
  const cApproved = idxOf('Approved At');

  const byId = {};
  rows.forEach(function (row) {
    const id = String(row[cId] || '');
    if (!id) return;
    if (!byId[id]) {
      byId[id] = {
        id: id,
        submittedAt: row[cSubmitted] ? new Date(row[cSubmitted]).toISOString() : null,
        customerName: row[cName] || '',
        email: row[cEmail] || '',
        projectName: row[cProject] || '',
        roomCount: 0,
        approvedAt: cApproved >= 0 && row[cApproved]
          ? (row[cApproved] instanceof Date ? row[cApproved].toISOString() : String(row[cApproved]))
          : null,
      };
    }
    byId[id].roomCount += 1;
  });
  return Object.keys(byId)
    .map(function (k) { return byId[k]; })
    .sort(function (a, b) { return (b.submittedAt || '').localeCompare(a.submittedAt || ''); });
}

function getStatusForCustomer_(id, email) {
  if (!id) throw new Error('Missing submission ID.');
  if (!email) throw new Error('Missing email.');
  if (!validEmail_(email)) throw new Error('Invalid email.');
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.sheetName);
  if (!sheet) throw new Error('No matching submission found.');
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) throw new Error('No matching submission found.');
  const lastCol = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const cId = headers.indexOf('Submission ID');
  const cEmail = headers.indexOf('Email');
  const cProject = headers.indexOf('Project Name');
  const cSubmitted = headers.indexOf('Submitted At');
  const cApproved = headers.indexOf('Approved At');
  const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  const target = email.trim().toLowerCase();
  const wantId = String(id || '').trim().toUpperCase();
  const match = rows.find(function (r) {
    return String(r[cId] || '').trim().toUpperCase() === wantId &&
      String(r[cEmail] || '').toLowerCase().trim() === target;
  });
  if (!match) throw new Error('No matching submission found.');
  return {
    submissionId: id,
    projectName: match[cProject] || '',
    submittedAt: match[cSubmitted] ? new Date(match[cSubmitted]).toISOString() : null,
    approvedAt: cApproved >= 0 && match[cApproved]
      ? (match[cApproved] instanceof Date ? match[cApproved].toISOString() : String(match[cApproved]))
      : null,
    state: cApproved >= 0 && match[cApproved] ? 'approved' : 'pending',
  };
}

function getSubmission_(id) {
  if (!id) throw new Error('Missing id.');
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.sheetName);
  if (!sheet) throw new Error('No Submissions sheet found.');
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) throw new Error('Submission not found: ' + id);
  const lastCol = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const cId = headers.indexOf('Submission ID');
  const cRaw = headers.indexOf('Raw payload');
  const cApproved = headers.indexOf('Approved At');
  const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  /*
   * Compared loosely, because the comparison is not the point.
   *
   * This was an exact string match, and a submission that the list
   * endpoint had just displayed came back "Submission not found" --
   * the id in the cell carried a space, which a list renders
   * invisibly and an === finds immediately. Case is folded for the
   * same reason: these ids are typed and pasted by people, and a
   * lookup that fails on a capital letter is a lookup that teaches
   * everyone the tool is broken.
   */
  const want = String(id || '').trim().toUpperCase();
  const match = rows.find(function (r) {
    return String(r[cId] || '').trim().toUpperCase() === want;
  });
  if (!match) throw new Error('Submission not found: ' + id);
  let parsed = null;
  if (cRaw >= 0 && match[cRaw]) {
    try { parsed = JSON.parse(String(match[cRaw])); } catch (err) { parsed = null; }
  }
  if (!parsed) throw new Error('Raw payload missing or corrupt for ' + id);
  parsed.submissionId = id;
  parsed.approvedAt = cApproved >= 0 && match[cApproved]
    ? (match[cApproved] instanceof Date ? match[cApproved].toISOString() : String(match[cApproved]))
    : null;
  return parsed;
}

function approveSubmission_(id) {
  if (!id) throw new Error('Missing id.');
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.sheetName);
  if (!sheet) throw new Error('No Submissions sheet found.');
  let lastCol = sheet.getLastColumn();
  let headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  let cApproved = headers.indexOf('Approved At');
  if (cApproved < 0) {
    sheet.insertColumnAfter(lastCol);
    sheet.getRange(1, lastCol + 1).setValue('Approved At')
      .setFontWeight('bold').setBackground('#1c1c1a').setFontColor('#fcf9f5');
    cApproved = lastCol;
    lastCol = sheet.getLastColumn();
    headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  }
  const cId = headers.indexOf('Submission ID');
  const now = new Date();
  const lastRow = sheet.getLastRow();
  const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  let touched = 0;
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][cId] || '').trim().toUpperCase() === String(id).trim().toUpperCase()) {
      sheet.getRange(i + 2, cApproved + 1).setValue(now);
      touched++;
    }
  }
  if (!touched) throw new Error('Submission not found: ' + id);
  return now.toISOString();
}

// ─── PHOTO UPLOAD ──────────────────────────────────────────

/**
 * Upload every photo carrying a dataUri to a per-submission Drive
 * folder and replace the inline base64 with a link.
 *
 * Covers room photos, per-wall photos, exterior elevations and
 * proposal sketches. The last two used to be skipped entirely, so
 * their base64 survived into the sheet's "Raw payload" cell — and
 * Sheets caps a cell at 50,000 characters, which one photo exceeds
 * several times over. dataUri is now dropped on every path, including
 * failures, so an oversized string can never reach the sheet.
 */
function uploadPhotos_(payload, submissionId) {
  const rooms = Array.isArray(payload.rooms) ? payload.rooms : [];
  const exterior = (payload.exterior && typeof payload.exterior === 'object')
    ? payload.exterior : {};
  const sketches = (payload.proposal && Array.isArray(payload.proposal.sketches))
    ? payload.proposal.sketches : [];

  const anyWithData = function (list) {
    return (list || []).some(function (p) { return p && p.dataUri; });
  };

  if (payload.floorPlanDxf && payload.floorPlanDxf.dataUri) {
    // A submission can legitimately have no photos at all but still
    // carry a floor plan, and the early return below would have skipped
    // creating the folder — silently dropping the drawing.
    var forceFolder = true;
  }

  let hasData = forceFolder === true || rooms.some(function (r) {
    if (anyWithData(r.photos)) return true;
    if (anyWithData(r.voiceMemos)) return true;
    if ((r.stairs || []).some(function (st) { return anyWithData(st.photos); })) return true;
    return (r.walls || []).some(function (w) { return anyWithData(w.photos); });
  });
  if (!hasData) {
    hasData = Object.keys(exterior).some(function (side) {
      return anyWithData(exterior[side]);
    }) || anyWithData(sketches);
  }
  if (!hasData) return;

  const root = findOrCreateFolder_(DriveApp.getRootFolder(), 'TM Measure Submissions');
  const folder = root.createFolder(submissionId + ' — ' + (payload.projectName || 'project'));

  const safeFilename = function (raw, fallback) {
    let name = String(raw || fallback || 'photo');
    name = name.replace(/[\\/\x00-\x1f]/g, '_');
    name = name.replace(/^\.+/, '');
    name = name.replace(/[^A-Za-z0-9_-]/g, '_');
    if (!name.length) name = fallback || 'photo';
    if (name.length > 120) name = name.substring(0, 120);
    return name;
  };

  const allowedMimes = CONFIG.photoAllowedMimes;
  const extByMime = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };

  const audioAllowedMimes = CONFIG.audioAllowedMimes;
  const drawingAllowedMimes = CONFIG.drawingAllowedMimes;
  const audioExtByMime = {
    'audio/webm': 'webm',
    'audio/mp4': 'm4a',
    'audio/mpeg': 'mp3',
    'audio/ogg': 'ogg',
    'audio/wav': 'wav',
  };

  /**
   * Generic media upload. `kind` only changes the allowlist, size cap,
   * extension table and log wording — the important part is that
   * dataUri is deleted on EVERY exit path, so an unhandled file can
   * never leak its base64 into the sheet's Raw payload cell.
   */
  const drawingExtByMime = {
    'application/dxf': 'dxf',
    'image/vnd.dxf': 'dxf',
    'text/plain': 'dxf',
  };

  const uploadMedia = function (item, fallbackName, kind) {
    if (!item || !item.dataUri) return;
    const isAudio = kind === 'audio';
    const isDrawing = kind === 'drawing';
    const allowed = isAudio ? audioAllowedMimes
      : isDrawing ? drawingAllowedMimes
      : allowedMimes;
    const maxBytes = isAudio ? CONFIG.audioMaxBytes
      : isDrawing ? CONFIG.drawingMaxBytes
      : CONFIG.photoMaxBytes;
    const extTable = isAudio ? audioExtByMime
      : isDrawing ? drawingExtByMime
      : extByMime;
    try {
      // Tolerate MIME parameters. MediaRecorder emits data URIs like
      // "data:audio/webm;codecs=opus;base64,…" — a regex anchored on
      // ";base64," straight after the MIME type does not match those,
      // so every Chrome and Android voice memo was being discarded as
      // malformed before it could be looked at.
      const match = String(item.dataUri).match(/^data:([^;,]+)(;[^,]*)?;base64,(.+)$/);
      if (!match) {
        console.warn('Skipping ' + kind + ' with malformed data URI:', fallbackName);
        delete item.dataUri;
        return;
      }
      const mime = String(match[1]).toLowerCase();
      if (allowed.indexOf(mime) === -1) {
        console.warn('Rejected ' + kind + ' with disallowed MIME:', mime, fallbackName);
        delete item.dataUri;
        return;
      }
      const bytes = Utilities.base64Decode(match[3]);
      if (bytes.length > maxBytes) {
        console.warn('Rejected oversized ' + kind + ':', bytes.length, 'bytes', fallbackName);
        delete item.dataUri;
        return;
      }
      const ext = extTable[mime] || 'bin';
      const safeName = safeFilename(item.name, fallbackName);
      const file = folder.createFile(Utilities.newBlob(bytes, mime, safeName + '.' + ext));
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      item.driveUrl = file.getUrl();
      delete item.dataUri;
    } catch (err) {
      console.error(kind + ' upload failed', err);
      try { delete item.dataUri; } catch (ignored) {}
    }
  };

  const uploadPhoto = function (photo, fallbackName) {
    uploadMedia(photo, fallbackName, 'photo');
  };

  rooms.forEach(function (room, ri) {
    (room.photos || []).forEach(function (photo, pi) {
      uploadPhoto(photo, 'room-' + (ri + 1) + '-photo-' + (pi + 1));
    });
    (room.walls || []).forEach(function (wall, wi) {
      (wall.photos || []).forEach(function (photo, pi) {
        uploadPhoto(photo, 'room-' + (ri + 1) + '-wall-' + (wi + 1) + '-photo-' + (pi + 1));
      });
    });
    /*
     * Photographs of a staircase.
     *
     * The app attaches these to the flight, not to the room, because
     * the flight is what they are evidence of -- the scan refuses to
     * measure a staircase, so the going, the rise, the turn and what
     * sits underneath are all read off these afterwards. Nothing here
     * consumed them, which would have left them stuck in the payload
     * and counted against safeRaw_'s cap, exactly as the voice memos
     * below once were.
     */
    (room.stairs || []).forEach(function (st, si) {
      (st.photos || []).forEach(function (photo, pi) {
        uploadPhoto(photo, 'room-' + (ri + 1) + '-stairs-' + (si + 1) + '-photo-' + (pi + 1));
      });
    });
    // Voice memos were never uploaded. The app base64s them into the
    // payload exactly like photos, but nothing here consumed them, so
    // the audio survived into safeRaw_ — where a single 120 KB memo
    // blows the 45k cap and truncates the whole Raw payload cell,
    // taking every field after it with it. The memo itself was lost
    // either way, and the customer had no idea.
    (room.voiceMemos || []).forEach(function (memo, mi) {
      uploadMedia(memo, 'room-' + (ri + 1) + '-voice-' + (mi + 1), 'audio');
    });
  });

  Object.keys(exterior).forEach(function (side) {
    (exterior[side] || []).forEach(function (photo, pi) {
      uploadPhoto(photo, 'exterior-' + side + '-' + (pi + 1));
    });
  });

  sketches.forEach(function (photo, pi) {
    uploadPhoto(photo, 'proposal-sketch-' + (pi + 1));
  });

  // The generated CAD floor plan. Uploaded last so it sits at the
  // bottom of the folder listing, next to the photos it was drawn from.
  if (payload.floorPlanDxf) {
    uploadMedia(payload.floorPlanDxf, submissionId + '-floor-plan', 'drawing');
    // The plain-outline companion. Uploaded separately rather than
    // nested-and-forgotten: a second drawing that never leaves the
    // payload is worse than not generating one, because the app reports
    // it as sent.
    if (payload.floorPlanDxf.plain) {
      uploadMedia(
        payload.floorPlanDxf.plain,
        submissionId + '-floor-plan-outline',
        'drawing'
      );
    }
  }
}

function findOrCreateFolder_(parent, name) {
  const folders = parent.getFoldersByName(name);
  if (folders.hasNext()) return folders.next();
  return parent.createFolder(name);
}

// ─── SHEET ─────────────────────────────────────────────────

const HEADERS = [
  'Submitted At',
  'Submission ID',
  'Customer Name',
  'Email',
  'Project Name',
  'Project Type',
  'Unit',
  'Room',
  'Walls (m)',
  'Ceiling (m)',
  'Doors',
  'Windows',
  'Irregular notes',
  'Room notes',
  'Photo filenames',
  'Connections',
  'Floor',
  'Position X (m)',
  'Position Z (m)',
  'Rotation (°)',
  'Voice memos',
  'Floor plan (DXF)',
  'Exterior photos',
  'Proposal',
  'Proposal sketches',
  'Raw payload',
];

/** Defuse spreadsheet formula injection. */
function csvSafe_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v !== 'string') return v;
  if (!v.length) return v;
  const first = v.charAt(0);
  if (first === '=' || first === '+' || first === '-' || first === '@' || first === '\t' || first === '\r') {
    return "'" + v;
  }
  return v;
}

/** "front: name → url; back: …" for the sheet cell. */
function exteriorSummary_(payload) {
  const exterior = (payload.exterior && typeof payload.exterior === 'object')
    ? payload.exterior : {};
  const parts = [];
  Object.keys(exterior).forEach(function (side) {
    const list = exterior[side] || [];
    if (!list.length) return;
    const items = list.map(function (p) {
      return p.driveUrl ? (p.name || 'photo') + ' → ' + p.driveUrl : (p.name || 'photo');
    }).join(', ');
    parts.push(side + ': ' + items);
  });
  return parts.join('\n');
}

function sketchesSummary_(payload) {
  const sketches = (payload.proposal && Array.isArray(payload.proposal.sketches))
    ? payload.proposal.sketches : [];
  return sketches.map(function (p) {
    return p.driveUrl ? (p.name || 'sketch') + ' → ' + p.driveUrl : (p.name || 'sketch');
  }).join('\n');
}

/**
 * Serialise the payload for the "Raw payload" cell without exceeding
 * the Sheets per-cell limit. A backstop: better a truncated record
 * than appendRow throwing and losing the submission.
 */
function safeRaw_(payload) {
  const LIMIT = 45000;
  let raw;
  try {
    raw = JSON.stringify(payload);
  } catch (err) {
    return '(payload could not be serialised: ' + String(err) + ')';
  }
  if (raw.length <= LIMIT) return raw;
  console.warn('Raw payload truncated at ' + LIMIT + ' of ' + raw.length + ' chars.');
  return raw.substring(0, LIMIT) +
    '\n…TRUNCATED (' + raw.length + ' chars total). Photos are in Drive.';
}

function appendRows_(payload, submissionId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.sheetName);
    sheet.appendRow(HEADERS);
    const header = sheet.getRange(1, 1, 1, HEADERS.length);
    header.setFontWeight('bold').setBackground('#1c1c1a').setFontColor('#fcf9f5');
    sheet.setFrozenRows(1);
    sheet.setColumnWidths(1, HEADERS.length, 160);
  } else {
    migrateHeaders_(sheet);
  }

  const submittedAt = payload.submittedAt || new Date().toISOString();
  const rooms = Array.isArray(payload.rooms) ? payload.rooms : [];
  const connections = Array.isArray(payload.connections) ? payload.connections : [];
  const connectionsStr = connectionsSummary_(connections);
  const exteriorStr = exteriorSummary_(payload);
  const proposalText = (payload.proposal && payload.proposal.description)
    ? String(payload.proposal.description) : '';
  const sketchesStr = sketchesSummary_(payload);
  // Repeated on every room row of a submission on purpose: the plan
  // covers the whole property, and whichever row is being read should
  // link to it rather than sending the reader hunting for row one.
  const dxfParts = [];
  if (payload.floorPlanDxf && payload.floorPlanDxf.driveUrl) {
    dxfParts.push((payload.floorPlanDxf.name || 'floor-plan.dxf') + ' → ' + payload.floorPlanDxf.driveUrl);
  }
  if (payload.floorPlanDxf && payload.floorPlanDxf.plain && payload.floorPlanDxf.plain.driveUrl) {
    dxfParts.push((payload.floorPlanDxf.plain.name || 'outline.dxf') + ' → ' + payload.floorPlanDxf.plain.driveUrl);
  }
  const dxfStr = dxfParts.join('\n');
  const raw = safeRaw_(payload);

  /**
   * Build a row from a header→value map so it cannot drift out of
   * alignment with HEADERS.
   *
   * The no-rooms branch below used to be a hand-counted array with runs
   * of bare '' placeholders. Adding a column anywhere left of the end
   * silently shifted every later value one cell to the left, so the
   * Raw payload would land in Proposal sketches and so on — with no
   * error, because the row was still an array of the wrong length.
   */
  const rowFrom = function (values) {
    return HEADERS.map(function (h) {
      return Object.prototype.hasOwnProperty.call(values, h) ? values[h] : '';
    });
  };

  if (rooms.length === 0) {
    sheet.appendRow(rowFrom({
      'Submitted At': submittedAt,
      'Submission ID': submissionId,
      'Customer Name': csvSafe_(payload.customerName || ''),
      'Email': csvSafe_(payload.email || ''),
      'Project Name': csvSafe_(payload.projectName || ''),
      'Project Type': csvSafe_(payload.projectType || ''),
      'Unit': csvSafe_(payload.unitPreference || ''),
      'Room': '(no rooms submitted)',
      'Connections': csvSafe_(connectionsStr),
      'Floor plan (DXF)': csvSafe_(dxfStr),
      'Exterior photos': csvSafe_(exteriorStr),
      'Proposal': csvSafe_(proposalText),
      'Proposal sketches': csvSafe_(sketchesStr),
      'Raw payload': raw,
    }));
    return;
  }

  rooms.forEach(function (room) {
    const walls = Array.isArray(room.walls) ? room.walls : [];
    const wallsStr = walls
      .map(function (w) { return formatMeters_(w.lengthM); })
      .filter(Boolean)
      .join(', ');

    const ceiling = room.ceilingHeightM != null ? formatMeters_(room.ceilingHeightM) : '';

    const doorsStr = (room.doors || [])
      .map(function (d) {
        return formatMeters_(d.widthM) + (d.note ? ' (' + d.note + ')' : '');
      })
      .join('; ');

    const windowsStr = (room.windows || [])
      .map(function (w) {
        return formatMeters_(w.widthM) + (w.note ? ' (' + w.note + ')' : '');
      })
      .join('; ');

    const photoLine = function (p, label) {
      const name = label || p.name || 'photo';
      return p.driveUrl ? name + ' → ' + p.driveUrl : name;
    };
    // Per-wall photos were uploaded to Drive but their links appeared
    // nowhere — not the sheet, not the email. The files sit in the
    // submission folder under the customer's own camera filenames, so
    // there was no way to tell which wall any of them showed. Prefix
    // each with its wall label so the cell is actually usable.
    const wallPhotos = (room.walls || []).reduce(function (acc, w, wi) {
      (w.photos || []).forEach(function (p) {
        acc.push(photoLine(p, (w.label || ('Wall ' + (wi + 1))) + ': ' + (p.name || 'photo')));
      });
      return acc;
    }, []);
    const photos = (room.photos || []).map(function (p) { return photoLine(p); })
      .concat(wallPhotos)
      .filter(Boolean).join('\n');

    const voice = (room.voiceMemos || []).map(function (m, i) {
      const label = m.name || ('Voice memo ' + (i + 1));
      const secs = (typeof m.durationMs === 'number' && isFinite(m.durationMs))
        ? ' (' + Math.round(m.durationMs / 1000) + 's)' : '';
      return m.driveUrl ? label + secs + ' → ' + m.driveUrl : label + secs;
    }).filter(Boolean).join('\n');

    const placement = room.placement;
    const hasPlacement = placement && placement.positionM &&
      typeof placement.positionM.x === 'number' &&
      typeof placement.positionM.z === 'number';
    const floorCell = hasPlacement ? placement.floor : '';
    const posXCell = hasPlacement ? Number(placement.positionM.x).toFixed(2) : '';
    const posZCell = hasPlacement ? Number(placement.positionM.z).toFixed(2) : '';
    const rotationCell = hasPlacement ? (placement.rotationDeg || 0) + '°' : '';

    sheet.appendRow(rowFrom({
      'Submitted At': submittedAt,
      'Submission ID': submissionId,
      'Customer Name': csvSafe_(payload.customerName || ''),
      'Email': csvSafe_(payload.email || ''),
      'Project Name': csvSafe_(payload.projectName || ''),
      'Project Type': csvSafe_(payload.projectType || ''),
      'Unit': csvSafe_(payload.unitPreference || ''),
      'Room': csvSafe_(room.name || room.label || ''),
      'Walls (m)': csvSafe_(wallsStr),
      'Ceiling (m)': csvSafe_(ceiling),
      'Doors': csvSafe_(doorsStr),
      'Windows': csvSafe_(windowsStr),
      'Irregular notes': csvSafe_(room.irregularShapeNotes || ''),
      'Room notes': csvSafe_(room.notes || ''),
      'Photo filenames': csvSafe_(photos),
      'Connections': csvSafe_(connectionsStr),
      'Floor': floorCell,
      'Position X (m)': posXCell,
      'Position Z (m)': posZCell,
      'Rotation (°)': rotationCell,
      'Voice memos': csvSafe_(voice),
      'Floor plan (DXF)': csvSafe_(dxfStr),
      'Exterior photos': csvSafe_(exteriorStr),
      'Proposal': csvSafe_(proposalText),
      'Proposal sketches': csvSafe_(sketchesStr),
      'Raw payload': raw,
    }));
  });
}

/** Insert any headers the sheet is missing, at the right position. */
function migrateHeaders_(sheet) {
  const lastCol = Math.max(1, sheet.getLastColumn());
  const existing = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  for (let i = 0; i < HEADERS.length; i++) {
    const want = HEADERS[i];
    if (existing[i] === want) continue;
    if (existing.indexOf(want) === -1) {
      sheet.insertColumnBefore(i + 1);
      sheet.getRange(1, i + 1).setValue(want)
        .setFontWeight('bold').setBackground('#1c1c1a').setFontColor('#fcf9f5');
      existing.splice(i, 0, want);
    }
  }
}

function connectionsSummary_(connections) {
  if (!connections || !connections.length) return '';
  return connections.map(function (c) {
    return describeConnection_(c);
  }).join('; ');
}

function describeConnection_(c) {
  const a = c.roomAName || '(room)';
  if (c.kind === 'external') {
    return a + ' → external wall' + (c.notes ? ' (' + c.notes + ')' : '');
  }
  const b = c.roomBName || '(room)';
  const verb =
    c.kind === 'door' ? 'door' :
    c.kind === 'opening' ? 'opening' :
    c.kind === 'stairs' ? 'stairs' :
    'shared wall';
  const width = (typeof c.widthM === 'number' && isFinite(c.widthM))
    ? ' ' + c.widthM.toFixed(2) + ' m' : '';
  const notes = c.notes ? ' · ' + c.notes : '';
  return a + ' ↔ ' + b + ' (' + verb + width + ')' + notes;
}

// ─── EMAIL ─────────────────────────────────────────────────

function sendEmail_(payload, submissionId) {
  const subject = 'TM Measure — ' +
    (payload.projectName || 'New project') + ' — ' +
    (payload.customerName || 'Customer');

  /*
   * The plan images, attached so the HTML can point at them.
   *
   * Gmail strips an inline <svg> entirely, which is why this email
   * has carried a drawing nobody has ever seen. A PNG referenced by
   * content id renders everywhere, so the app rasterises the plan
   * and sends one image per storey.
   */
  const inline = planInlineImages_(payload);

  MailApp.sendEmail({
    to: CONFIG.recipientEmail,
    replyTo: validEmail_(payload.email) ? payload.email : CONFIG.recipientEmail,
    subject: subject,
    htmlBody: buildHtmlEmail_(payload, submissionId),
    body: buildPlainTextEmail_(payload, submissionId),
    inlineImages: inline,
  });
}

/**
 * Turn payload.planImages into blobs keyed by content id.
 *
 * One per storey, named plan0, plan1 ... in the order they were
 * sent, which is lowest storey first. An image that will not decode
 * is dropped rather than throwing: a missing picture is a worse
 * email, a thrown error is no email at all.
 */
function planInlineImages_(payload) {
  const out = {};
  const list = Array.isArray(payload.planImages) ? payload.planImages : [];
  for (let i = 0; i < list.length; i++) {
    try {
      const uri = list[i] && list[i].dataUri;
      if (!uri) continue;
      const match = /^data:(image\/png);base64,(.+)$/i.exec(String(uri));
      if (!match) continue;
      const bytes = Utilities.base64Decode(match[2]);
      // A plan of a house is tens of kilobytes. Anything far past
      // that is not a plan.
      if (bytes.length > 4 * 1024 * 1024) continue;
      out['plan' + i] = Utilities.newBlob(
        bytes,
        'image/png',
        (list[i].name || ('plan-' + i + '.png'))
      ).setName('plan' + i);
    } catch (err) {
      console.error('plan image ' + i + ' could not be attached', err);
    }
  }
  return out;
}

/**
 * Send a test email and report what the script can actually see.
 *
 * The CONFIG comment above has told you to "test with
 * emailDiagnostic()" for some time, and the function did not exist —
 * so the one instruction left for the next person to hit this problem
 * was a dead end. Run it from the Apps Script editor: pick
 * emailDiagnostic from the function list, Run, then read the log.
 *
 * What it distinguishes:
 *
 *   - Deployment drift. It logs the recipient this *deployed* script
 *     is using. If that reads inquiries@tmdesignsltd.com then the
 *     editor has the new code and the deployment does not, which is
 *     the commonest cause of "I changed it and nothing happened" and
 *     is fixed by Deploy → Manage deployments → pencil → New version.
 *   - Quota. MailApp silently does nothing once the daily allowance is
 *     spent, so the remaining count is worth seeing before blaming
 *     anything else.
 *   - Delivery. If this arrives and a real submission does not, the
 *     problem is in the submission path, not in the mail.
 *     If neither arrives, check spam and the Gmail filters.
 */
function emailDiagnostic() {
  const quota = MailApp.getRemainingDailyQuota();
  const stamp = new Date().toISOString();
  Logger.log('Recipient in the DEPLOYED script: ' + CONFIG.recipientEmail);
  Logger.log('Remaining MailApp quota today: ' + quota);
  if (quota <= 0) {
    Logger.log('QUOTA EXHAUSTED — no mail will send until it resets.');
    return;
  }
  try {
    MailApp.sendEmail({
      to: CONFIG.recipientEmail,
      subject: 'TM Measure — email diagnostic ' + stamp,
      body:
        'If you are reading this, the deployed script can send mail to ' +
        CONFIG.recipientEmail +
        '.\n\nSent at ' +
        stamp +
        '\nRemaining quota when sent: ' +
        quota +
        '\n\nA submission that reaches the script sends the same way. If ' +
        'this arrived and a real submission did not, the submission never ' +
        'got to the script — check the app is pointed at the current ' +
        '/exec URL.',
    });
    Logger.log('Sent. Check the inbox, and the spam folder.');
  } catch (err) {
    Logger.log('sendEmail threw: ' + err);
  }
}

function buildHtmlEmail_(payload, submissionId) {
  const gold = '#b89650';
  const cream = '#fcf9f5';
  const dark = '#1c1c1a';
  const mid = '#6e6a63';
  const border = '#e8e2d5';

  const when = payload.submittedAt
    ? new Date(payload.submittedAt).toLocaleString('en-GB', {
        dateStyle: 'long', timeStyle: 'short',
      })
    : new Date().toLocaleString('en-GB');

  const rooms = Array.isArray(payload.rooms) ? payload.rooms : [];

  const roomsHtml = rooms.map(function (room) {
    const walls = (room.walls || [])
      .map(function (w, i) {
        // Wall photos are uploaded but were never linked from anywhere.
        // Hang them off the wall they belong to, which is the only place
        // they mean anything.
        const shots = (w.photos || []).filter(function (p) { return p && p.driveUrl; });
        const shotsHtml = shots.length
          ? '<div style="margin-top:4px;">' +
              shots.map(function (p) {
                return '<a href="' + p.driveUrl + '" style="color:' + gold + ';text-decoration:none;font-size:12px;">' +
                  escapeHtml_(p.name || 'photo') + '</a>';
              }).join('<span style="color:' + mid + ';font-size:12px;"> · </span>') +
            '</div>'
          : '';
        return '<tr>' +
          '<td style="padding:6px 12px;color:' + mid + ';font-size:13px;">' +
            (w.label || ('Wall ' + (i + 1))) +
          '</td>' +
          '<td style="padding:6px 12px;font-family:monospace;font-size:14px;color:' + dark + ';text-align:right;">' +
            formatDual_(w.lengthM) + shotsHtml +
          '</td>' +
        '</tr>';
      })
      .join('');

    const ceilingRow = room.ceilingHeightM != null
      ? '<tr>' +
          '<td style="padding:6px 12px;color:' + mid + ';font-size:13px;">Ceiling height</td>' +
          '<td style="padding:6px 12px;font-family:monospace;font-size:14px;color:' + dark + ';text-align:right;">' +
            formatDual_(room.ceilingHeightM) +
          '</td>' +
        '</tr>'
      : '';

    const doors = (room.doors || []);
    const doorsRow = doors.length
      ? '<tr>' +
          '<td style="padding:6px 12px;color:' + mid + ';font-size:13px;vertical-align:top;">Doors</td>' +
          '<td style="padding:6px 12px;font-size:13px;color:' + dark + ';text-align:right;">' +
            doors.map(function (d) {
              return formatDual_(d.widthM) + (d.note ? ' <span style="color:' + mid + ';">(' + escapeHtml_(d.note) + ')</span>' : '');
            }).join('<br>') +
          '</td>' +
        '</tr>'
      : '';

    const windows = (room.windows || []);
    const windowsRow = windows.length
      ? '<tr>' +
          '<td style="padding:6px 12px;color:' + mid + ';font-size:13px;vertical-align:top;">Windows</td>' +
          '<td style="padding:6px 12px;font-size:13px;color:' + dark + ';text-align:right;">' +
            windows.map(function (w) {
              return formatDual_(w.widthM) + (w.note ? ' <span style="color:' + mid + ';">(' + escapeHtml_(w.note) + ')</span>' : '');
            }).join('<br>') +
          '</td>' +
        '</tr>'
      : '';

    const notes = [room.irregularShapeNotes, room.notes].filter(Boolean);
    const notesBlock = notes.length
      ? '<div style="margin-top:12px;padding:10px 12px;background:' + cream + ';border-left:3px solid ' + gold + ';color:' + dark + ';font-size:13px;line-height:1.5;">' +
          notes.map(escapeHtml_).join('<br><br>') +
        '</div>'
      : '';

    const uploadedPhotos = (room.photos || []).filter(function (p) { return p && p.driveUrl; });
    const photosBlock = uploadedPhotos.length
      ? '<div style="margin-top:12px;padding:0 12px;">' +
          '<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:' + mid + ';margin-bottom:4px;">Reference photos (' + uploadedPhotos.length + ')</div>' +
          uploadedPhotos.map(function (p) {
            return '<div style="font-size:13px;line-height:1.5;">→ <a href="' + p.driveUrl + '" style="color:' + gold + ';text-decoration:none;">' + escapeHtml_(p.name || 'photo') + '</a></div>';
          }).join('') +
        '</div>'
      : '';

    const uploadedMemos = (room.voiceMemos || []).filter(function (m) { return m && m.driveUrl; });
    const voiceBlock = uploadedMemos.length
      ? '<div style="margin-top:12px;padding:0 12px;">' +
          '<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:' + mid + ';margin-bottom:4px;">Voice notes (' + uploadedMemos.length + ')</div>' +
          uploadedMemos.map(function (m, i) {
            const secs = (typeof m.durationMs === 'number' && isFinite(m.durationMs))
              ? ' · ' + Math.round(m.durationMs / 1000) + 's' : '';
            return '<div style="font-size:13px;line-height:1.5;">→ <a href="' + m.driveUrl + '" style="color:' + gold + ';text-decoration:none;">' +
              escapeHtml_(m.name || ('Voice memo ' + (i + 1))) + '</a><span style="color:' + mid + ';">' + secs + '</span></div>';
          }).join('') +
        '</div>'
      : '';

    // room.name, not room.label — the app sends name, so every room in
    // the email used to be headed simply "Room".
    return '<div style="margin-top:20px;border:1px solid ' + border + ';border-radius:8px;overflow:hidden;">' +
      '<div style="padding:12px 16px;background:' + dark + ';color:' + cream + ';font-weight:600;font-size:15px;">' +
        escapeHtml_(room.name || room.label || 'Room') +
      '</div>' +
      '<table style="width:100%;border-collapse:collapse;">' +
        walls + ceilingRow + doorsRow + windowsRow +
      '</table>' +
      (notesBlock ? '<div style="padding:0 12px 12px 12px;">' + notesBlock + '</div>' : '') +
      (photosBlock ? '<div style="padding:0 0 12px 0;">' + photosBlock + '</div>' : '') +
      (voiceBlock ? '<div style="padding:0 0 12px 0;">' + voiceBlock + '</div>' : '') +
    '</div>';
  }).join('');

  return '' +
    '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Helvetica,Arial,sans-serif;background:#f4efe5;padding:32px 16px;">' +
      '<div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.06);">' +

        '<div style="padding:24px 28px;border-bottom:1px solid ' + border + ';">' +
          '<div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:' + gold + ';font-weight:700;">TM Measure</div>' +
          '<h1 style="margin:4px 0 0 0;font-size:22px;color:' + dark + ';font-weight:600;">New measurement submission</h1>' +
        '</div>' +

        '<div style="padding:20px 28px;background:' + cream + ';border-bottom:1px solid ' + border + ';">' +
          '<table style="width:100%;border-collapse:collapse;font-size:14px;color:' + dark + ';">' +
            row_('Customer', escapeHtml_(payload.customerName || '—'), mid) +
            row_('Email', '<a href="mailto:' + encodeURIComponent(payload.email || '') + '" style="color:' + gold + ';text-decoration:none;">' + escapeHtml_(payload.email || '—') + '</a>', mid) +
            row_('Project', escapeHtml_(payload.projectName || '—'), mid) +
            // The customer picks loft / extension / garage on the home
            // screen and it shapes how the job is quoted, but it was
            // collected and then never shown anywhere.
            (payload.projectType
              ? row_('Project type', escapeHtml_(String(payload.projectType)), mid)
              : '') +
            row_('Unit preference', (payload.unitPreference || 'metric'), mid) +
            row_('Submitted', when, mid) +
            row_('Submission ID', submissionId, mid) +
          '</table>' +
        '</div>' +

        '<div style="padding:8px 28px 24px 28px;">' +
          '<h2 style="margin:20px 0 0 0;font-size:16px;color:' + dark + ';font-weight:600;">Rooms (' + rooms.length + ')</h2>' +
          roomsHtml +
        '</div>' +

        connectionsHtmlBlock_(payload, gold, cream, dark, mid, border) +

        dxfHtmlBlock_(payload, gold, cream, dark, mid, border) +

        proposalHtmlBlock_(payload, gold, cream, dark, mid, border) +

        floorPlanHtmlBlock_(payload, gold, cream, dark, mid, border) +

        elevationsHtmlBlock_(payload, gold, cream, dark, mid, border) +

        '<div style="padding:16px 28px;border-top:1px solid ' + border + ';background:#fafafa;font-size:12px;color:' + mid + ';">' +
          'This submission was sent automatically from the TM Measure app. The full row is stored in your Submissions sheet. Reply to this email to contact the customer directly.' +
        '</div>' +

      '</div>' +
    '</div>';
}

/**
 * The customer's description of the work, plus sketches and exterior
 * elevations. All three used to be discarded entirely.
 */
/**
 * The generated CAD floor plan, near the top of the email.
 *
 * Placed above the proposal block deliberately: this is the file the
 * person drawing the house opens first, and burying it under photo
 * links would mean it goes unnoticed and the plan gets redrawn by hand
 * anyway — which is the entire thing it exists to prevent.
 */
function dxfHtmlBlock_(payload, gold, cream, dark, mid, border) {
  const dxf = payload.floorPlanDxf;
  if (!dxf || !dxf.driveUrl) return '';
  const kb = (typeof dxf.sizeBytes === 'number' && isFinite(dxf.sizeBytes))
    ? ' · ' + Math.max(1, Math.round(dxf.sizeBytes / 1024)) + ' KB' : '';
  return '<div style="padding:0 28px 8px 28px;">' +
    '<div style="margin-top:20px;border:1px solid ' + gold + ';border-radius:8px;overflow:hidden;">' +
      '<div style="padding:12px 16px;background:' + dark + ';color:' + cream + ';font-weight:600;font-size:15px;">' +
        'CAD floor plan' +
      '</div>' +
      '<div style="padding:14px 16px;">' +
        '<div style="font-size:13px;line-height:1.6;color:' + dark + ';">' +
          'Generated from the submitted measurements. Millimetres, ready to open in CAD.' +
        '</div>' +
        '<div style="margin-top:8px;font-size:13px;">→ ' +
          '<a href="' + dxf.driveUrl + '" style="color:' + gold + ';text-decoration:none;font-weight:600;">' +
            escapeHtml_(dxf.name || 'floor-plan.dxf') +
          '</a>' +
          '<span style="color:' + mid + ';">' + kb + ' · walls, doors, windows, stairs</span>' +
        '</div>' +
        ((dxf.plain && dxf.plain.driveUrl)
          ? '<div style="margin-top:4px;font-size:13px;">→ ' +
              '<a href="' + dxf.plain.driveUrl + '" style="color:' + gold + ';text-decoration:none;">' +
                escapeHtml_(dxf.plain.name || 'outline.dxf') +
              '</a>' +
              '<span style="color:' + mid + ';"> · plain outline to build on</span>' +
            '</div>'
          : '') +
      '</div>' +
    '</div>' +
  '</div>';
}

function proposalHtmlBlock_(payload, gold, cream, dark, mid, border) {
  const description = (payload.proposal && payload.proposal.description)
    ? String(payload.proposal.description) : '';
  const sketches = (payload.proposal && Array.isArray(payload.proposal.sketches))
    ? payload.proposal.sketches.filter(function (p) { return p && p.driveUrl; })
    : [];
  const exterior = (payload.exterior && typeof payload.exterior === 'object')
    ? payload.exterior : {};
  const sidesWithPhotos = Object.keys(exterior).filter(function (s) {
    return (exterior[s] || []).some(function (p) { return p && p.driveUrl; });
  });

  if (!description && !sketches.length && !sidesWithPhotos.length) return '';

  let inner = '';

  if (description) {
    inner +=
      '<div style="padding:14px 16px;">' +
        '<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:' + mid + ';margin-bottom:6px;">What the customer wants</div>' +
        '<div style="white-space:pre-wrap;font-size:14px;line-height:1.6;color:' + dark + ';padding:10px 12px;background:' + cream + ';border-left:3px solid ' + gold + ';">' +
          escapeHtml_(description) +
        '</div>' +
      '</div>';
  }

  if (sketches.length) {
    inner +=
      '<div style="padding:0 16px 14px 16px;">' +
        '<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:' + mid + ';margin-bottom:4px;">Sketches / inspiration (' + sketches.length + ')</div>' +
        sketches.map(function (p) {
          return '<div style="font-size:13px;line-height:1.5;">→ <a href="' + p.driveUrl + '" style="color:' + gold + ';text-decoration:none;">' + escapeHtml_(p.name || 'sketch') + '</a></div>';
        }).join('') +
      '</div>';
  }

  if (sidesWithPhotos.length) {
    inner +=
      '<div style="padding:0 16px 14px 16px;">' +
        '<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:' + mid + ';margin-bottom:4px;">Exterior elevations</div>' +
        sidesWithPhotos.map(function (side) {
          const links = (exterior[side] || [])
            .filter(function (p) { return p && p.driveUrl; })
            .map(function (p) {
              return '<a href="' + p.driveUrl + '" style="color:' + gold + ';text-decoration:none;">' + escapeHtml_(p.name || 'photo') + '</a>';
            }).join(', ');
          return '<div style="font-size:13px;line-height:1.6;">' +
            '<span style="color:' + mid + ';text-transform:capitalize;">' + escapeHtml_(side) + ':</span> ' + links +
          '</div>';
        }).join('') +
      '</div>';
  }

  return '<div style="padding:0 28px 24px 28px;">' +
    '<div style="margin-top:20px;border:1px solid ' + border + ';border-radius:8px;overflow:hidden;">' +
      '<div style="padding:12px 16px;background:' + dark + ';color:' + cream + ';font-weight:600;font-size:15px;">' +
        'Proposal &amp; exterior' +
      '</div>' +
      inner +
    '</div>' +
  '</div>';
}

function connectionsHtmlBlock_(payload, gold, cream, dark, mid, border) {
  const conns = Array.isArray(payload.connections) ? payload.connections : [];
  if (!conns.length) return '';

  const rows = conns.map(function (c) {
    const desc = describeConnection_(c);
    const badge = c.kind === 'external' ? 'EXT' :
                  c.kind === 'door' ? 'DOOR' :
                  c.kind === 'opening' ? 'OPEN' : 'WALL';
    return '<tr>' +
      '<td style="padding:6px 12px;font-size:12px;color:' + gold + ';font-weight:700;letter-spacing:0.5px;vertical-align:top;width:60px;">' +
        badge +
      '</td>' +
      '<td style="padding:6px 12px;font-size:13px;color:' + dark + ';line-height:1.5;">' +
        escapeHtml_(desc) +
      '</td>' +
    '</tr>';
  }).join('');

  return '<div style="padding:0 28px 24px 28px;">' +
    '<div style="margin-top:20px;border:1px solid ' + border + ';border-radius:8px;overflow:hidden;">' +
      '<div style="padding:12px 16px;background:' + dark + ';color:' + cream + ';font-weight:600;font-size:15px;">' +
        'Room connections (' + conns.length + ')' +
      '</div>' +
      '<table style="width:100%;border-collapse:collapse;">' + rows + '</table>' +
    '</div>' +
  '</div>';
}

function row_(label, value, mutedColor) {
  return '<tr>' +
    '<td style="padding:4px 0;width:140px;color:' + mutedColor + ';font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">' + label + '</td>' +
    '<td style="padding:4px 0;">' + value + '</td>' +
  '</tr>';
}

function floorLabel_(index) {
  const fixed = {
    '-2': 'Sub-basement',
    '-1': 'Basement',
    '0': 'Ground floor',
    '1': 'First floor',
    '2': 'Second floor',
    '3': 'Third floor',
    '4': 'Fourth floor',
  };
  const key = String(index);
  if (fixed[key]) return fixed[key];
  if (index < 0) return 'Basement ' + (-index);
  return 'Floor ' + index;
}

function floorPlanHtmlBlock_(payload, gold, cream, dark, mid, border) {
  const rooms = Array.isArray(payload.rooms) ? payload.rooms : [];
  const placed = rooms.filter(function (r) {
    return r.placement && r.placement.positionM &&
      typeof r.placement.positionM.x === 'number' &&
      typeof r.placement.positionM.z === 'number';
  });
  if (!placed.length) return '';

  const byFloor = {};
  placed.forEach(function (r) {
    const f = (r.placement && typeof r.placement.floor === 'number') ? r.placement.floor : 0;
    if (!byFloor[f]) byFloor[f] = [];
    byFloor[f].push(r);
  });
  const floors = Object.keys(byFloor)
    .map(function (k) { return Number(k); })
    .sort(function (a, b) { return a - b; });

  const sections = floors.map(function (floor) {
    const floorRooms = byFloor[floor];
    const svg = renderFloorSvg_(floorRooms, gold, cream, dark, mid);
    const listing = floorRooms.map(function (r) {
      const size = roomFootprint_(r);
      const p = r.placement;
      const name = escapeHtml_(r.name || 'Room');
      return '<tr>' +
        '<td style="padding:4px 12px;font-size:13px;color:' + dark + ';font-weight:600;">' +
          name +
        '</td>' +
        '<td style="padding:4px 12px;font-family:monospace;font-size:12px;color:' + mid + ';text-align:right;white-space:nowrap;">' +
          'at (' + p.positionM.x.toFixed(2) + ', ' + p.positionM.z.toFixed(2) + ') m · ' +
          size.widthM.toFixed(2) + ' × ' + size.lengthM.toFixed(2) + ' m · ' +
          (p.rotationDeg || 0) + '°' +
        '</td>' +
      '</tr>';
    }).join('');

    return '<div style="margin-top:20px;border:1px solid ' + border + ';border-radius:8px;overflow:hidden;">' +
      '<div style="padding:12px 16px;background:' + dark + ';color:' + cream + ';font-weight:600;font-size:15px;">' +
        escapeHtml_(floorLabel_(floor)) + ' (' + floorRooms.length + ' room' + (floorRooms.length === 1 ? '' : 's') + ')' +
      '</div>' +
      '<div style="padding:16px;background:' + cream + ';text-align:center;">' +
        planPicture_(payload, floor, svg) +
      '</div>' +
      '<table style="width:100%;border-collapse:collapse;border-top:1px solid ' + border + ';">' +
        listing +
      '</table>' +
    '</div>';
  }).join('');

  return '<div style="padding:0 28px 24px 28px;">' +
    '<h2 style="margin:20px 0 0 0;font-size:16px;color:' + dark + ';font-weight:600;">' +
      'Floor plan (' + floors.length + ' floor' + (floors.length === 1 ? '' : 's') + ')' +
    '</h2>' +
    '<p style="margin:6px 0 0 0;font-size:12px;color:' + mid + ';">' +
      'Wall lengths and floor areas are on the drawing, in metres. ' +
      'The coordinates below are exact — x and z are in metres from the floor origin.' +
    '</p>' +
    sections +
  '</div>';
}

/**
 * The drawing for one storey: a real image where there is one.
 *
 * The app sends a PNG per storey, rasterised from the same geometry
 * as the DXF. Where it is present it is referenced by content id,
 * because that is the only form of image every mail client renders.
 * The old inline SVG stays as the fallback for a submission sent by
 * an older build -- it shows in a few clients and costs nothing in
 * the rest.
 */
function planPicture_(payload, floor, svgFallback) {
  const list = Array.isArray(payload.planImages) ? payload.planImages : [];
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (!it || !it.dataUri) continue;
    if (it.kind === 'elevation') continue;
    if (Number(it.floor) === Number(floor)) {
      return '<img src="cid:plan' + i + '" alt="Floor plan" ' +
        'style="max-width:100%;height:auto;border:0;display:block;margin:0 auto;">';
    }
  }
  return svgFallback;
}

/**
 * The elevations: the faces of the house, one picture each.
 *
 * Below the plans, because a plan is what gets read first, and
 * above the proposal, because these are the drawings a draughtsman
 * works from. Each says on it which part is measured and which part
 * is the assumed roof, so the note here does not have to repeat it.
 *
 * Nothing is rendered when the submission carries no elevations --
 * an older build of the app, or a survey with no rooms placed.
 */
function elevationsHtmlBlock_(payload, gold, cream, dark, mid, border) {
  const list = Array.isArray(payload.planImages) ? payload.planImages : [];
  const faces = [];
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (it && it.kind === 'elevation' && it.dataUri) faces.push({ i: i, side: it.label || '' });
  }
  if (!faces.length) return '';

  const blocks = faces.map(function (f) {
    const name = f.side
      ? f.side.charAt(0).toUpperCase() + f.side.slice(1) + ' elevation'
      : 'Elevation';
    return '<div style="margin-top:16px;border:1px solid ' + border + ';border-radius:8px;overflow:hidden;">' +
      '<div style="padding:10px 16px;background:' + dark + ';color:' + cream + ';font-weight:600;font-size:14px;">' +
        escapeHtml_(name) +
      '</div>' +
      '<div style="padding:14px;background:#ffffff;text-align:center;">' +
        '<img src="cid:plan' + f.i + '" alt="' + escapeHtml_(name) + '" ' +
          'style="max-width:100%;height:auto;border:0;display:block;margin:0 auto;">' +
      '</div>' +
    '</div>';
  }).join('');

  return '<div style="padding:0 28px 24px 28px;">' +
    '<h2 style="margin:20px 0 0 0;font-size:16px;color:' + dark + ';font-weight:600;">' +
      'Elevations (' + faces.length + ')' +
    '</h2>' +
    '<p style="margin:6px 0 0 0;font-size:12px;color:' + mid + ';">' +
      'Built from the scan: every opening is at its measured width and position. ' +
      'The roof is assumed and marked as such on each drawing.' +
    '</p>' +
    blocks +
  '</div>';
}

function roomFootprint_(room) {
  const walls = Array.isArray(room.walls) ? room.walls : [];
  const w = walls[0] ? Number(walls[0].lengthM) : NaN;
  const l = walls[1] ? Number(walls[1].lengthM) : NaN;
  return {
    widthM: isFinite(w) && w > 0 ? w : 3,
    lengthM: isFinite(l) && l > 0 ? l : 3,
  };
}

function renderFloorSvg_(floorRooms, gold, cream, dark, mid) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  const bboxes = [];
  for (let i = 0; i < floorRooms.length; i++) {
    const r = floorRooms[i];
    const size = roomFootprint_(r);
    const p = r.placement;
    const rot = p.rotationDeg || 0;
    // Rotation about the top-left anchor, matching the editor's
    // rotate(deg 0 0). SVG rotates clockwise in this z-down system, so
    // 90° sends the far corner down and to the LEFT.
    let dx, dz;
    if (rot === 90)      { dx = -size.lengthM; dz = size.widthM;   }
    else if (rot === 180){ dx = -size.widthM;  dz = -size.lengthM; }
    else if (rot === 270){ dx = size.lengthM;  dz = -size.widthM;  }
    else                 { dx = size.widthM;   dz = size.lengthM;  }
    const x1 = p.positionM.x, z1 = p.positionM.z;
    const x2 = x1 + dx,       z2 = z1 + dz;
    const bb = {
      minX: Math.min(x1, x2), maxX: Math.max(x1, x2),
      minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2),
    };
    bboxes.push(bb);
    if (bb.minX < minX) minX = bb.minX;
    if (bb.maxX > maxX) maxX = bb.maxX;
    if (bb.minZ < minZ) minZ = bb.minZ;
    if (bb.maxZ > maxZ) maxZ = bb.maxZ;
  }
  const padM = 1;
  const viewX = minX - padM;
  const viewZ = minZ - padM;
  const viewW = Math.max(8, (maxX - minX) + padM * 2);
  const viewH = Math.max(8, (maxZ - minZ) + padM * 2);

  const roomsSvg = floorRooms.map(function (r) {
    const size = roomFootprint_(r);
    const p = r.placement;
    const rot = p.rotationDeg || 0;
    const transform = 'translate(' + p.positionM.x + ',' + p.positionM.z + ') rotate(' + rot + ' 0 0)';
    const name = escapeHtml_(r.name || 'Room');
    return '<g transform="' + transform + '">' +
      '<rect x="0" y="0" width="' + size.widthM + '" height="' + size.lengthM + '" ' +
        'fill="#fff8ea" fill-opacity="0.92" stroke="' + gold + '" stroke-width="1.6" ' +
        'vector-effect="non-scaling-stroke" rx="0.05"/>' +
      '<text x="' + (size.widthM / 2) + '" y="' + (size.lengthM / 2 - 0.05) + '" ' +
        'font-size="0.42" fill="' + dark + '" font-weight="600" text-anchor="middle" ' +
        'font-family="Helvetica,Arial,sans-serif">' + name + '</text>' +
      '<text x="' + (size.widthM / 2) + '" y="' + (size.lengthM / 2 + 0.45) + '" ' +
        'font-size="0.3" fill="' + mid + '" text-anchor="middle" ' +
        'font-family="Helvetica,Arial,sans-serif">' +
        size.widthM.toFixed(2) + ' × ' + size.lengthM.toFixed(2) + ' m</text>' +
    '</g>';
  }).join('');

  const gridPath = [];
  for (let gx = Math.ceil(viewX); gx <= viewX + viewW; gx++) {
    gridPath.push('M ' + gx + ' ' + viewZ + ' L ' + gx + ' ' + (viewZ + viewH));
  }
  for (let gz = Math.ceil(viewZ); gz <= viewZ + viewH; gz++) {
    gridPath.push('M ' + viewX + ' ' + gz + ' L ' + (viewX + viewW) + ' ' + gz);
  }

  return '<svg xmlns="http://www.w3.org/2000/svg" ' +
    'viewBox="' + viewX + ' ' + viewZ + ' ' + viewW + ' ' + viewH + '" ' +
    'preserveAspectRatio="xMidYMid meet" ' +
    'style="width:100%;max-width:560px;height:auto;background:' + cream + ';">' +
    '<rect x="' + viewX + '" y="' + viewZ + '" width="' + viewW + '" height="' + viewH + '" fill="' + cream + '"/>' +
    '<path d="' + gridPath.join(' ') + '" stroke="#c9c0ab" stroke-width="0.02" fill="none"/>' +
    roomsSvg +
  '</svg>';
}

function buildPlainTextEmail_(payload, submissionId) {
  const lines = [];
  lines.push('TM Measure — new submission');
  lines.push('');
  lines.push('Customer: ' + (payload.customerName || '—'));
  lines.push('Email: ' + (payload.email || '—'));
  lines.push('Project: ' + (payload.projectName || '—'));
  lines.push('Unit: ' + (payload.unitPreference || 'metric'));
  lines.push('Submission ID: ' + submissionId);
  lines.push('');
  (payload.rooms || []).forEach(function (room) {
    lines.push('— ' + (room.name || room.label || 'Room') + ' —');
    (room.walls || []).forEach(function (w, i) {
      lines.push('  ' + (w.label || 'Wall ' + (i + 1)) + ': ' + formatDual_(w.lengthM));
    });
    if (room.ceilingHeightM != null) {
      lines.push('  Ceiling: ' + formatDual_(room.ceilingHeightM));
    }
    if (room.notes) lines.push('  Notes: ' + room.notes);
    lines.push('');
  });
  const conns = Array.isArray(payload.connections) ? payload.connections : [];
  if (conns.length) {
    lines.push('— Room connections —');
    conns.forEach(function (c) { lines.push('  • ' + describeConnection_(c)); });
    lines.push('');
  }

  const placed = (payload.rooms || []).filter(function (r) {
    return r.placement && r.placement.positionM &&
      typeof r.placement.positionM.x === 'number' &&
      typeof r.placement.positionM.z === 'number';
  });
  if (placed.length) {
    const byFloor = {};
    placed.forEach(function (r) {
      const f = (r.placement && typeof r.placement.floor === 'number') ? r.placement.floor : 0;
      if (!byFloor[f]) byFloor[f] = [];
      byFloor[f].push(r);
    });
    const floors = Object.keys(byFloor)
      .map(function (k) { return Number(k); })
      .sort(function (a, b) { return a - b; });
    lines.push('— Floor plan —');
    floors.forEach(function (floor) {
      lines.push('  ' + floorLabel_(floor) + ':');
      byFloor[floor].forEach(function (r) {
        const size = roomFootprint_(r);
        const p = r.placement;
        lines.push(
          '    ' + (r.name || 'Room') +
          ' at (' + p.positionM.x.toFixed(2) + ', ' + p.positionM.z.toFixed(2) + ') m' +
          ' · ' + size.widthM.toFixed(2) + ' × ' + size.lengthM.toFixed(2) + ' m' +
          ' · ' + (p.rotationDeg || 0) + '°'
        );
      });
    });
    lines.push('');
  }

  // The customer's own description of the work. Previously omitted.
  if (payload.proposal && payload.proposal.description) {
    lines.push('— What the customer wants —');
    lines.push('  ' + payload.proposal.description);
    lines.push('');
  }

  return lines.join('\n');
}

// ─── FORMATTING HELPERS ────────────────────────────────────

function formatMeters_(m) {
  const n = Number(m);
  if (!isFinite(n)) return '';
  return n.toFixed(2) + ' m';
}

function formatImperial_(m) {
  const n = Number(m);
  if (!isFinite(n)) return '';
  const totalInches = n * 39.3700787;
  const feet = Math.floor(totalInches / 12);
  const inches = Math.round(totalInches - feet * 12);
  if (inches === 12) return (feet + 1) + "' 0\"";
  return feet + "' " + inches + '"';
}

function formatDual_(m) {
  const met = formatMeters_(m);
  const imp = formatImperial_(m);
  if (!met && !imp) return '—';
  if (!met) return imp;
  if (!imp) return met;
  return met + ' · ' + imp;
}

function escapeHtml_(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ─── VALIDATION ────────────────────────────────────────────

function validEmail_(s) {
  if (typeof s !== 'string') return false;
  if (s.length > 254) return false;
  if (/[\r\n,;<>]/.test(s)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

/**
 * Shape and size checks.
 *
 * The previous version checked four things and nothing about size, so
 * a payload claiming five hundred rooms was accepted and turned into
 * five hundred spreadsheet rows and an email nobody could read. None of
 * these limits should ever be reached by a real survey: a large house
 * is a dozen rooms, and a name is not two hundred characters.
 *
 * Rejecting with a specific message matters — a customer who hits one
 * of these needs to know which field to fix, not that "submission
 * failed".
 */
const LIMITS = {
  rooms: 60,
  openingsPerRoom: 40,
  wallsPerRoom: 40,
  stairsPerRoom: 6,
  nameChars: 200,
  emailChars: 254,
  notesChars: 5000,
};

function validatePayload_(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Payload is not an object.');
  }
  if (!payload.email || typeof payload.email !== 'string') {
    throw new Error('Missing email.');
  }
  if (payload.email.length > LIMITS.emailChars || !validEmail_(payload.email)) {
    throw new Error('That email address does not look valid.');
  }
  if (!payload.customerName || typeof payload.customerName !== 'string') {
    throw new Error('Missing customer name.');
  }
  if (payload.customerName.length > LIMITS.nameChars) {
    throw new Error('Customer name is too long.');
  }
  if (payload.projectName && String(payload.projectName).length > LIMITS.nameChars) {
    throw new Error('Project name is too long.');
  }
  if (!Array.isArray(payload.rooms)) {
    throw new Error('Missing rooms array.');
  }
  if (payload.rooms.length > LIMITS.rooms) {
    throw new Error(
      'That is more than ' + LIMITS.rooms + ' rooms. Please send them as separate surveys.'
    );
  }

  payload.rooms.forEach(function (r, i) {
    const where = 'Room ' + (i + 1);
    if (!r || typeof r !== 'object') throw new Error(where + ' is not valid.');
    if (Array.isArray(r.walls) && r.walls.length > LIMITS.wallsPerRoom) {
      throw new Error(where + ' has too many walls.');
    }
    ['doors', 'windows'].forEach(function (k) {
      if (Array.isArray(r[k]) && r[k].length > LIMITS.openingsPerRoom) {
        throw new Error(where + ' has too many ' + k + '.');
      }
    });
    if (Array.isArray(r.stairs) && r.stairs.length > LIMITS.stairsPerRoom) {
      throw new Error(where + ' has too many flights of stairs.');
    }
    if (r.notes && String(r.notes).length > LIMITS.notesChars) {
      throw new Error(where + ' notes are too long.');
    }
  });

  if (
    payload.proposal &&
    payload.proposal.description &&
    String(payload.proposal.description).length > LIMITS.notesChars
  ) {
    throw new Error('The project description is too long.');
  }
}

// ─── UTIL ──────────────────────────────────────────────────

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ─── DAILY BACKUP ──────────────────────────────────────────

/**
 * Daily snapshot of the Submissions sheet. Set up once as a
 * time-driven trigger: Triggers → Add trigger → dailyBackup →
 * Time-driven → Day timer → 02:00–03:00.
 */
function dailyBackup() {
  const source = SpreadsheetApp.getActiveSpreadsheet();
  const sourceFile = DriveApp.getFileById(source.getId());
  const folder = findOrCreateFolder_(DriveApp.getRootFolder(), 'TM Measure Backups');
  const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const name = 'TM Measure — Submissions — ' + stamp;
  const existing = folder.getFilesByName(name);
  if (existing.hasNext()) {
    console.log('Backup for ' + stamp + ' already exists.');
    return;
  }
  sourceFile.makeCopy(name, folder);
  console.log('Backup created: ' + name);

  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.getDateCreated() < ninetyDaysAgo) {
      f.setTrashed(true);
      console.log('Trashed old backup: ' + f.getName());
    }
  }
}

/** Find the bound spreadsheet. Run manually to confirm the binding. */
function whereIsTheSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  console.log('Name: ' + ss.getName());
  console.log('URL:  ' + ss.getUrl());
}

/** Run manually to test the sheet + email path without the app. */
function testSubmission() {
  const fake = {
    version: 1,
    submittedAt: new Date().toISOString(),
    customerName: 'Test Customer',
    email: 'test@example.com',
    projectName: 'Kitchen extension (test)',
    unitPreference: 'metric',
    rooms: [
      {
        id: 'r1',
        name: 'Kitchen',
        walls: [
          { id: 'w1', label: 'North wall', lengthM: 4.2 },
          { id: 'w2', label: 'East wall', lengthM: 3.1 },
          { id: 'w3', label: 'South wall', lengthM: 4.2 },
          { id: 'w4', label: 'West wall', lengthM: 3.1 },
        ],
        ceilingHeightM: 2.4,
        doors: [{ id: 'd1', widthM: 0.9, note: 'to hallway' }],
        windows: [{ id: 'wn1', widthM: 1.6, note: 'bay' }],
        irregularShapeNotes: 'Chimney breast on south wall, ~40cm deep.',
        notes: 'Radiator under window.',
        photos: [],
        placement: { floor: 0, rotationDeg: 0, positionM: { x: 0, z: 0 } },
      },
    ],
    connections: [],
    exterior: { front: [], back: [], left: [], right: [] },
    proposal: {
      description: 'Rear single-storey extension, open onto the garden.',
      sketches: [],
    },
  };
  appendRows_(fake, 'TEST1234');
  sendEmail_(fake, 'TEST1234');
}

// ─── JOBS FROM EMAIL ───────────────────────────────────────
/*
 * A job starts as an email.
 *
 * Most work does not arrive through the app. It arrives as a message
 * with the client's own drawings attached -- an estate agent's floor
 * plan, a previous architect's set, a measured sketch issued for
 * quotation. Those PDFs are usually vector, which means the geometry
 * is already in them and the dashboard can read it.
 *
 * Ingest is deliberately opt-in: a thread becomes a job when someone
 * puts the label on it, and not before. The alternative -- every
 * inbound PDF -- fills the board with council letters, invoices and
 * quotes nobody asked for, and a dashboard that is mostly noise stops
 * being read.
 */
const JOBS = {
  sheetName: 'Jobs',
  // Applied by hand to a thread to queue it.
  label: 'TM/job',
  // Applied by this script once the thread has been taken, so a
  // second run cannot create the same job twice.
  doneLabel: 'TM/imported',
  folderName: 'TM Measure Jobs',
  maxAttachmentBytes: 25 * 1024 * 1024,
};

/* Column 10 arrived after the sheet did, so a sheet created by an
 * older version is widened in place rather than left a column short
 * -- a header that disagrees with the row writer is a silent way to
 * lose data, and this one would lose exactly the links the column
 * was added for. */
const JOB_HEADERS = [
  'Job ID', 'Created', 'Client', 'Client email', 'Address',
  'Thread', 'Files', 'Status', 'Notes', 'Links',
];

function jobsSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(JOBS.sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(JOBS.sheetName);
    sheet
      .getRange(1, 1, 1, JOB_HEADERS.length)
      .setValues([JOB_HEADERS])
      .setFontWeight('bold');
    sheet.setFrozenRows(1);
    return sheet;
  }
  if (sheet.getLastColumn() < JOB_HEADERS.length) {
    sheet
      .getRange(1, 1, 1, JOB_HEADERS.length)
      .setValues([JOB_HEADERS])
      .setFontWeight('bold');
  }
  return sheet;
}

/**
 * Links in the thread, and any PDF behind one of them.
 *
 * A client who has a floor plan but nothing to attach sends a link:
 * an agent's e-brochure, a Dropbox folder, a WeTransfer. Until now
 * that link sat in the thread where the dashboard could not see it,
 * and the job arrived looking empty.
 *
 * Two things happen here. Every link that is not plumbing is written
 * to the row, so the card can offer it. And a link that answers with
 * an actual PDF is pulled into the job folder, so it becomes a file
 * like any other and can be traced -- many agent brochures expose
 * one directly. Plenty will not: a site may block the fetch, need a
 * sign-in, or serve a page that only builds the plan in a browser.
 * That is recorded as a reason beside the link rather than swallowed,
 * because "we could not take it" and "there was nothing there" lead
 * to different next moves.
 */
const LINK_NOISE = [
  /unsubscribe/i,
  /\/track(ing)?\//i,
  /googleusercontent|gstatic|doubleclick|googleadservices/i,
  /\.(png|gif|jpe?g|svg|css|js|ico)($|\?)/i,
  /mailchimp|sendgrid|hubspot|constantcontact|klaviyo/i,
  /tmdesignsltd\.com/i,
  /mail\.google\.com/i,
  /^https?:\/\/(www\.)?(facebook|instagram|twitter|x|linkedin|youtube)\.com/i,
];

function linksInThread_(messages) {
  const seen = {};
  const out = [];
  for (const message of messages) {
    let body = '';
    try {
      body = message.getPlainBody() || '';
    } catch (err) {
      body = '';
    }
    const found = body.match(/https?:\/\/[^\s<>"')\]]+/gi) || [];
    for (const raw of found) {
      const url = raw.replace(/[.,;:!?)\]]+$/, '');
      if (!url || seen[url]) continue;
      if (LINK_NOISE.some(function (re) { return re.test(url); })) continue;
      seen[url] = true;
      out.push(url);
      // A thread of forwards and replies repeats the same footer a
      // dozen times; twelve is already more than anyone will read.
      if (out.length >= 12) return out;
    }
  }
  return out;
}

/**
 * Draw the job, with nobody watching.
 *
 * ── Why this is here and not in the dashboard ────────────────────
 *
 * The sweep already ran on a timer; the drawing did not. A thread
 * tagged on a Friday evening became a row in a spreadsheet and then
 * waited for somebody to open a browser tab and press a button,
 * which for an office of two is a tool with a person wired into the
 * middle of it. Everything the generator needs is arithmetic on
 * numbers and strings, so it is bundled into this project as a
 * second file and called from the same trigger that found the
 * email.
 *
 * ── What it is allowed to decide ─────────────────────────────────
 *
 * Only what the email said, and it says so. A width read out of
 * "approx 8.4 x 6.2" is parsed; a storey height nobody mentioned is
 * the practice default. Both end up on the row as assumptions, and
 * the pack is a first issue for Charlie to correct on the dashboard
 * -- not an answer to send a client. A drawing of the right shape
 * and the wrong size looks finished, which is the whole reason the
 * guesses are written down beside it.
 *
 * ── Why it never throws ──────────────────────────────────────────
 *
 * A job that could not be drawn is still a job. If the generator is
 * missing, or the brief is too thin, or a gate fails, that is a
 * status and a note on the row. Losing the ingest because a drawing
 * did not come out would be trading the thing that works for the
 * thing that is new.
 */
function drawPack_(job, folder) {
  const none = { saved: [], status: 'new', notes: '' };
  // The generator is a separate file in this project. Without it the
  // ingest carries on exactly as it did before.
  if (typeof TMGEN === 'undefined' || !TMGEN || !TMGEN.packFromEmail) {
    return { saved: [], status: 'new', notes: 'No generator in this project; drawings not attempted.' };
  }
  try {
    const out = TMGEN.packFromEmail(job);
    if (!out.ok) return { saved: [], status: 'new', notes: 'Drawing failed: ' + (out.error || 'unknown') };

    const saved = [];
    const sub = findOrCreateFolder_(folder, 'Drawings');
    for (const f of out.files) {
      const blob =
        f.base64 != null
          ? Utilities.newBlob(Utilities.base64Decode(f.base64), mimeFor_(f.name), f.name)
          : Utilities.newBlob(f.text, mimeFor_(f.name), f.name);
      const file = sub.createFile(blob);
      saved.push(f.name + ' ' + file.getUrl());
    }

    const notes = [];
    if (out.assumptions.length) notes.push('Assumed: ' + out.assumptions.join('; '));
    if (!out.passed) notes.push('Checks failed: ' + out.failures.join(' | '));
    return {
      saved: saved,
      // "drawn" rather than "issued": nobody has looked at it.
      status: out.passed ? 'drawn' : 'drawn with problems',
      notes: notes.join('\n'),
    };
  } catch (err) {
    return { saved: none.saved, status: 'new', notes: 'Drawing failed: ' + String(err).slice(0, 200) };
  }
}

/**
 * Draw the jobs that have not been drawn.
 *
 * The sweep draws a job as it arrives, which leaves two kinds of
 * job undrawn: the ones that came in before any of this existed,
 * and the ones a run ran out of time for. Both sit on the sheet as
 * "new", so they are easy to find and easy to finish. Safe to run
 * as often as you like -- a job that has been drawn is no longer
 * "new" and is skipped.
 *
 * Worth having on its own trigger, every hour or so, as the thing
 * that catches whatever the fast path missed.
 */
function drawPendingJobs() {
  const sheet = jobsSheet_();
  if (sheet.getLastRow() < 2) return { ok: true, drawn: 0 };
  const startedAt = Date.now();
  const root = findOrCreateFolder_(DriveApp.getRootFolder(), JOBS.folderName);
  const jobs = listJobs_();
  let drawn = 0;
  const summary = { drawn: 0, needSizes: 0, failed: 0, jobs: [], folderUrl: root.getUrl() };

  for (const job of jobs) {
    if (job.status !== 'new') continue;
    // Four minutes, for the reason given in the sweep.
    if (Date.now() - startedAt > 4 * 60 * 1000) break;
    try {
      const folder = findOrCreateFolder_(
        root,
        job.jobId + ' ' + (job.address || job.client || ''),
      );
      const out = drawPack_(
        { jobId: job.jobId, client: job.client, address: job.address, body: job.address },
        folder,
      );
      if (!out.saved.length) continue;
      const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
      for (let i = 0; i < rows.length; i += 1) {
        if (String(rows[i][0]) !== String(job.jobId)) continue;
        const at = i + 2;
        const existing = String(sheet.getRange(at, 7).getValue() || '');
        sheet.getRange(at, 7).setValue(
          (existing ? existing + '\n' : '') + out.saved.join('\n'),
        );
        sheet.getRange(at, 8).setValue(out.status);
        sheet.getRange(at, 9).setValue(out.notes);
        break;
      }
      drawn += 1;
      summary.drawn += 1;
      if (/not stated/i.test(out.notes || '')) summary.needSizes += 1;
      if (/Checks failed|Drawing failed/i.test(out.notes || '')) summary.failed += 1;
      summary.jobs.push({
        jobId: job.jobId,
        address: job.address,
        client: job.client,
        status: out.status,
        notes: out.notes,
      });
    } catch (err) {
      console.error('Could not draw ' + job.jobId + ': ' + err);
    }
  }
  notifySweep_(summary);
  return { ok: true, drawn: drawn };
}

/**
 * One email after a sweep, and only when there is something to say.
 *
 * ── Why this exists ──────────────────────────────────────────────
 *
 * Work that happens on a timer is work nobody knows happened. The
 * drawings appear in Drive, the status changes in a spreadsheet,
 * and Charlie finds out by going to look -- which means he goes to
 * look whether or not there is anything there, which is the chore
 * the automation was supposed to remove. An automation nobody is
 * told about is an automation nobody trusts, and one that is not
 * trusted gets checked by hand, which costs more than doing it by
 * hand would have.
 *
 * ── Why it is quiet ──────────────────────────────────────────────
 *
 * Nothing is sent when nothing happened. A daily "0 jobs" is how a
 * notification becomes a filter rule, and a filtered notification
 * is worse than none: it is the one that does not arrive on the
 * day it matters. So: new jobs, jobs that need sizes, and jobs
 * that failed their checks. Silence otherwise.
 *
 * The subject carries the whole message where it can, because that
 * is what gets read on a phone between site visits.
 */
function notifySweep_(summary) {
  if (!summary || (!summary.drawn && !summary.needSizes && !summary.failed)) return;
  const to = Session.getActiveUser().getEmail();
  if (!to) return;

  const bits = [];
  if (summary.drawn) bits.push(summary.drawn + ' drawn');
  if (summary.needSizes) bits.push(summary.needSizes + ' need sizes');
  if (summary.failed) bits.push(summary.failed + ' failed checks');
  const subject = 'TM Measure: ' + bits.join(', ');

  const lines = [];
  for (const j of summary.jobs || []) {
    lines.push(
      '• ' + (j.address || j.client || j.jobId) + ' — ' + j.status +
        (j.notes ? '\n    ' + String(j.notes).split('\n').join('\n    ') : ''),
    );
  }
  lines.push('');
  lines.push('Drawings: ' + (summary.folderUrl || 'TM Measure Jobs in Drive'));
  lines.push('Dashboard: https://tm-measure.pages.dev/architect/outputs');
  lines.push('');
  lines.push(
    'A job marked preliminary was drawn from whatever the email said. ' +
      'Correct the sizes on the dashboard and draw it again before it goes out.',
  );

  try {
    MailApp.sendEmail(to, subject, lines.join('\n'));
  } catch (err) {
    // A notification that fails must not fail the sweep.
    console.error('Could not send the sweep summary: ' + err);
  }
}

function mimeFor_(name) {
  if (/\.pdf$/i.test(name)) return 'application/pdf';
  if (/\.zip$/i.test(name)) return 'application/zip';
  if (/\.dxf$/i.test(name)) return 'application/dxf';
  return 'text/plain';
}

/** Fetch a link if, and only if, it answers with a PDF. */
function pdfFromLink_(url, folder, index) {
  try {
    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true,
      followRedirects: true,
      validateHttpsCertificates: true,
    });
    const code = res.getResponseCode();
    if (code >= 400) return { ok: false, why: 'HTTP ' + code };
    const type = String(res.getHeaders()['Content-Type'] || res.getHeaders()['content-type'] || '');
    if (!/application\/pdf/i.test(type)) {
      return { ok: false, why: 'not a PDF (' + (type.split(';')[0] || 'unknown') + ')' };
    }
    const blob = res.getBlob();
    if (blob.getBytes().length > JOBS.maxAttachmentBytes) {
      return { ok: false, why: 'too large' };
    }
    const name = 'linked-' + index + '.pdf';
    const file = folder.createFile(blob.setName(name));
    return { ok: true, name: name, url: file.getUrl() };
  } catch (err) {
    return { ok: false, why: String(err).slice(0, 80) };
  }
}

function labelNamed_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

/**
 * The address, guessed from the subject.
 *
 * Enquiry subjects nearly always carry it -- "Quotation request:
 * survey and drawings ... 65 Beverstone Road, Thornton Heath CR7 7LX".
 * A UK postcode is the one thing in that line that can be found
 * reliably, so the address is whatever surrounds it. When there is no
 * postcode the whole subject is kept and Charlie fixes it; a wrong
 * guess shown in a field is easier to correct than a blank.
 */
function addressFromSubject_(subject) {
  const s = String(subject || '').replace(/^(re|fwd):\s*/i, '').trim();
  const pc = s.match(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i);
  if (!pc) return s.slice(0, 120);
  const before = s.slice(0, pc.index).split(/[:–—,]\s*/).pop() || '';
  return (before.trim() + ' ' + pc[0].toUpperCase()).trim().slice(0, 120);
}

function jobId_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
}

/**
 * Turn every labelled thread into a job. Runs on a time trigger.
 *
 * Idempotent by construction: the queue label is removed and the done
 * label added in the same pass, so a run that overlaps the next one
 * cannot duplicate a job.
 */
function ingestLabelledEmails() {
  const queue = GmailApp.getUserLabelByName(JOBS.label);
  if (!queue) {
    labelNamed_(JOBS.label);
    labelNamed_(JOBS.doneLabel);
    return { ok: true, created: 0, note: 'Labels created. Apply ' + JOBS.label + ' to a thread.' };
  }
  const done = labelNamed_(JOBS.doneLabel);
  const sheet = jobsSheet_();
  const root = findOrCreateFolder_(DriveApp.getRootFolder(), JOBS.folderName);

  let created = 0;
  /*
   * Apps Script stops a run at six minutes, without warning and
   * without finishing what it was doing. Reading an email and
   * writing a row is fast; drawing a pack is not, and twenty-five
   * threads each wanting a set of elevations is well past the
   * limit. After four minutes the sweep keeps importing -- that is
   * the part that must not be lost -- and stops drawing. The jobs
   * it skipped are plain "new" rows, and the next run, or Charlie
   * on the dashboard, draws them.
   */
  const startedAt = Date.now();
  const DRAW_BUDGET_MS = 4 * 60 * 1000;
  /* Collected as we go and sent once at the end, so a sweep that
   * takes five threads sends one email and not five. */
  const summary = { drawn: 0, needSizes: 0, failed: 0, jobs: [], folderUrl: root.getUrl() };

  const threads = queue.getThreads(0, 25);
  for (const thread of threads) {
    try {
      const messages = thread.getMessages();
      const first = messages[0];
      const id = jobId_();
      const folder = findOrCreateFolder_(root, id + ' ' + addressFromSubject_(thread.getFirstMessageSubject()));

      const saved = [];
      for (const message of messages) {
        for (const att of message.getAttachments()) {
          if (att.getSize() > JOBS.maxAttachmentBytes) continue;
          const file = folder.createFile(att.copyBlob().setName(att.getName()));
          saved.push(att.getName() + ' ' + file.getUrl());
        }
      }

      /* Links, and anything downloadable behind one.
       *
       * Only attempted when the thread brought no drawing of its
       * own: when the client attached the plans there is no reason
       * to go fetching a second copy of them off the internet. */
      const links = [];
      const hasDrawing = saved.some(function (s) { return /\.(pdf|dxf|dwg) /i.test(s); });
      let linkIndex = 0;
      for (const url of linksInThread_(messages)) {
        linkIndex += 1;
        if (hasDrawing) {
          links.push(url);
          continue;
        }
        const got = pdfFromLink_(url, folder, linkIndex);
        if (got.ok) {
          saved.push(got.name + ' ' + got.url);
          links.push(url + ' — saved as ' + got.name);
        } else {
          links.push(url + ' — ' + got.why);
        }
      }

      const from = first.getFrom();
      const email = (from.match(/<([^>]+)>/) || [null, from])[1];
      const name = from.replace(/<[^>]*>/, '').replace(/"/g, '').trim() || email;

      sheet.appendRow([
        id,
        new Date(),
        name,
        email,
        addressFromSubject_(thread.getFirstMessageSubject()),
        thread.getPermalink(),
        saved.join('\n'),
        'new',
        '',
        links.join('\n'),
      ]);
      created += 1;

      thread.addLabel(done);
      thread.removeLabel(queue);

      /*
       * Draw it -- after the job exists, and never before.
       *
       * This ran before the row was written, which meant a drawing
       * that failed took the whole job with it: the first real
       * thread through left a Drive folder with the attachments in
       * it, no row in the sheet, and nothing to tell anyone the
       * email had ever arrived. The job is the record; the drawing
       * is a convenience on top of it, and a convenience must not
       * be able to destroy the record.
       *
       * So the row is written and the thread relabelled first, and
       * the drawing updates the row afterwards. If this throws, the
       * outer catch logs it and the job is still there, as "new",
       * which is exactly what it would have been before any of this
       * existed.
       */
      const drawn =
        Date.now() - startedAt > DRAW_BUDGET_MS
          ? { saved: [], status: 'new', notes: 'Not drawn: the sweep ran out of time. It will be drawn on the next run.' }
          : drawPack_(
              {
                jobId: id,
                client: name,
                address: addressFromSubject_(thread.getFirstMessageSubject()),
                body: first.getPlainBody(),
              },
              folder,
            );
      if (drawn.saved.length || drawn.notes) {
        const row = sheet.getLastRow();
        if (drawn.saved.length) {
          sheet.getRange(row, 7).setValue(saved.concat(drawn.saved).join('\n'));
        }
        sheet.getRange(row, 8).setValue(drawn.status);
        sheet.getRange(row, 9).setValue(drawn.notes);
      }

      if (drawn.saved.length) summary.drawn += 1;
      if (/not stated/i.test(drawn.notes || '')) summary.needSizes += 1;
      if (/Checks failed|Drawing failed/i.test(drawn.notes || '')) summary.failed += 1;
      summary.jobs.push({
        jobId: id,
        address: addressFromSubject_(thread.getFirstMessageSubject()),
        client: name,
        status: drawn.status,
        notes: drawn.notes,
      });
    } catch (err) {
      // One bad thread must not stop the rest. It keeps its queue
      // label, so the next run tries again.
      console.error('Ingest failed for a thread: ' + err);
    }
  }
  notifySweep_(summary);
  return { ok: true, created: created };
}

/** Every job, newest first. Read by the dashboard. */
function listJobs_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(JOBS.sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const width = Math.max(sheet.getLastColumn(), JOB_HEADERS.length);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, width).getValues();
  return rows
    .filter(function (r) { return r[0]; })
    .map(function (r) {
      return {
        jobId: String(r[0]),
        createdAt: r[1] ? new Date(r[1]).toISOString() : '',
        client: String(r[2] || ''),
        clientEmail: String(r[3] || ''),
        address: String(r[4] || ''),
        threadUrl: String(r[5] || ''),
        files: String(r[6] || '')
          .split('\n')
          .filter(Boolean)
          .map(function (line) {
            const i = line.lastIndexOf(' http');
            return i < 0
              ? { name: line, url: '' }
              : { name: line.slice(0, i), url: line.slice(i + 1) };
          }),
        status: String(r[7] || 'new'),
        notes: String(r[8] || ''),
        // Rows written before the Links column existed simply have
        // none; an older row must not read as a broken one.
        links: String(r[9] || '')
          .split('\n')
          .filter(Boolean),
      };
    })
    .reverse();
}

/**
 * One job's PDF, as base64, so the browser can parse it locally.
 *
 * The extraction runs in the dashboard, not here: Apps Script has no
 * business reading drawing geometry, and a client's plans should not
 * be shuttled around more than they have to be.
 */
function jobFile_(jobId, name) {
  const job = listJobs_().filter(function (j) { return j.jobId === jobId; })[0];
  if (!job) throw new Error('Job not found: ' + jobId);
  const wanted = job.files.filter(function (f) { return !name || f.name === name; })[0];
  if (!wanted || !wanted.url) throw new Error('No such file on that job.');
  const fileId = (wanted.url.match(/[-\w]{25,}/) || [])[0];
  if (!fileId) throw new Error('Could not read the file id.');
  const blob = DriveApp.getFileById(fileId).getBlob();
  return {
    name: wanted.name,
    mimeType: blob.getContentType(),
    base64: Utilities.base64Encode(blob.getBytes()),
  };
}

function setJobStatus_(jobId, status, notes) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(JOBS.sheetName);
  if (!sheet) throw new Error('No Jobs sheet yet.');
  const ids = sheet.getRange(2, 1, Math.max(sheet.getLastRow() - 1, 1), 1).getValues();
  for (let i = 0; i < ids.length; i += 1) {
    if (String(ids[i][0]) === String(jobId)) {
      if (status) sheet.getRange(i + 2, 8).setValue(status);
      if (notes != null) sheet.getRange(i + 2, 9).setValue(notes);
      return true;
    }
  }
  throw new Error('Job not found: ' + jobId);
}

/**
 * Install the trigger. Run once, by hand, from the editor.
 *
 * Fifteen minutes is often enough that labelling a thread feels
 * immediate and rare enough to stay far inside the Gmail read quota.
 */
function installJobTrigger() {
  const existing = ScriptApp.getProjectTriggers();
  for (const t of existing) {
    if (t.getHandlerFunction() === 'ingestLabelledEmails') ScriptApp.deleteTrigger(t);
  }
  ScriptApp.newTrigger('ingestLabelledEmails').timeBased().everyMinutes(15).create();
  labelNamed_(JOBS.label);
  labelNamed_(JOBS.doneLabel);
  return 'Trigger installed. Apply the "' + JOBS.label + '" label to a thread.';
}

/**
 * Put a drawing back on the job.
 *
 * A job that produces a file and keeps no record of it is a job
 * nobody can audit: "what did we send them?" has to be answerable
 * six months later, and the Drive folder is where the rest of the
 * job already lives. Saving the DXF there and stamping the status
 * closes that loop.
 */
function saveJobFile_(jobId, name, base64, mimeType) {
  const job = listJobs_().filter(function (j) { return j.jobId === jobId; })[0];
  if (!job) throw new Error('Job not found: ' + jobId);

  const root = findOrCreateFolder_(DriveApp.getRootFolder(), JOBS.folderName);
  const folder = findOrCreateFolder_(
    root,
    jobId + ' ' + (job.address || job.client || '')
  );

  const blob = Utilities.newBlob(
    Utilities.base64Decode(base64),
    mimeType || 'application/dxf',
    name
  );
  const file = folder.createFile(blob);

  // Record it on the row so the dashboard can list it.
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(JOBS.sheetName);
  const ids = sheet.getRange(2, 1, Math.max(sheet.getLastRow() - 1, 1), 1).getValues();
  for (let i = 0; i < ids.length; i += 1) {
    if (String(ids[i][0]) === String(jobId)) {
      const cell = sheet.getRange(i + 2, 7);
      const existing = String(cell.getValue() || '');
      cell.setValue((existing ? existing + '\n' : '') + name + ' ' + file.getUrl());
      sheet.getRange(i + 2, 8).setValue('drawings issued');
      break;
    }
  }

  return { name: name, url: file.getUrl() };
}
