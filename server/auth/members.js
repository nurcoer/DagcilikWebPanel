// Panel access for board members (Yönetim / Denetim Kurulu, Teknik Birim).
// A member's record can get a panel password. The account lives in data/admin.json (never in the public
// content file) with ref "board:<id>"; the member signs in with their e-mail + password + the 6-digit code.
// The account follows the record: a changed e-mail is taken over, a deleted record removes the account.
"use strict";
const { EMAIL_RE } = require("../lib/validate");
const { readContent } = require("../modules/content");
const { readAdmins, writeAdmins } = require("./accounts");
const { renameSessions, dropUserSessions } = require("./sessions");

const MEMBER_SECTIONS = { board: "Yönetim Kurulu", audit: "Denetim Kurulu", technical: "Teknik Birim" };
const isMemberSection = (key) => Object.prototype.hasOwnProperty.call(MEMBER_SECTIONS, key);

function memberOf(ref) {
  const m = /^(board|audit|technical):([a-z0-9]{6,20})$/.exec(String(ref || ""));
  if (!m) return null;
  const it = (readContent()[m[1]] || []).find((x) => x.id === m[2]);
  return it ? { section: m[1], item: it } : null;
}

// After a board section is saved: follow e-mail changes, remove accounts of deleted members
function syncMemberAccounts() {
  const admins = readAdmins();
  let changed = false;
  const keep = admins.filter((a) => {
    if (!a.ref) return true;
    const m = memberOf(a.ref);
    if (!m) {
      if (admins.length === 1) { delete a.ref; changed = true; return true; } // never remove the last account
      dropUserSessions(a.user);
      console.log(`Kurul kaydı silindiği için panel hesabı kaldırıldı: ${a.user}`);
      changed = true;
      return false;
    }
    const email = EMAIL_RE.test(m.item.email || "") ? m.item.email.toLowerCase() : "";
    if (a.name !== m.item.name) { a.name = m.item.name; changed = true; }
    if (email !== (a.email || "")) {
      a.email = email;
      if (email && !admins.some((o) => o !== a && o.user.toLowerCase() === email)) { renameSessions(a.user, email); a.user = email; }
      changed = true;
    }
    return true;
  });
  if (changed) writeAdmins(keep);
}

module.exports = { MEMBER_SECTIONS, isMemberSection, memberOf, syncMemberAccounts };
