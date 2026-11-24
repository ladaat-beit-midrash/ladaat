  // ---------- a profile photo in a member's circle (a member's request, שלמה יעקב; Moshe 24.11.2026: "כרגע לא, אבל תבנה אינטגרציה עתידית,
  // עם מתג בהנהלה כדי לפתוח את זה") ----------
  // The whole ability was built long ago and kept behind PROFILE_PHOTOS (04-utils-dom): the photo in the circle wherever a member appears,
  // the upload in the profile's editing (14) and in the joining form (31), a square of 192 pixels made in the browser (readPhoto, 30),
  // the bucket "photos" (2MB at most, JPEG/PNG/WebP only; a member writes only into his own folder; update-4, update-13).
  // Here the switch moves into ניהול: settings "profile_photos" { on }. Off unless the management turns it on: then nothing on the site
  // changes and no photo can be uploaded; a member without a photo keeps his initials either way.
  var PHOTOS = { asked: false, t: 0 };
  function photosApply(on) {
    on = !!on;
    if (PROFILE_PHOTOS === on) return;
    PROFILE_PHOTOS = on;
    if (state && state.me) render();
  }
  function photosLoad() {
    if (PHOTOS.asked) { clearInterval(PHOTOS.t); return; }
    if (!state || !state.me) return;
    PHOTOS.asked = true; clearInterval(PHOTOS.t);
    if (!LIVE) { photosApply(state.photosOn === true); return; }
    if (!window.LADAAT_DB || !window.LADAAT_DB.client) return;
    window.LADAAT_DB.client.from("settings").select("value").eq("key", "profile_photos").maybeSingle().then(function (r) {
      if (r && !r.error) photosApply(!!(r.data && r.data.value && r.data.value.on));
    }, function () {});
  }
  // the management's switch (ניהול › אתר והגדרות › מתגים באתר)
  function photosSet(on) {
    on = !!on;
    if (!LIVE) { state.photosOn = on; photosApply(on); return; }
    window.LADAAT_DB.client.from("settings").upsert({ key: "profile_photos", value: { on: on } }).then(function (r) {
      if (r && r.error) { toast(calmErr(r.error, "settings", "המתג לא נשמר. נסה שוב בעוד רגע.")); return; }
      photosApply(on);
    }, function (e) { toast(calmErr(e, "settings", "המתג לא נשמר. נסה שוב בעוד רגע.")); });
  }
  PHOTOS.t = setInterval(photosLoad, 1500);
