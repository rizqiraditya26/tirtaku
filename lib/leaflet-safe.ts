import L from "leaflet";

// Guard L.DomUtil.getPosition and setPosition terhadap undefined element.
// Di Next.js / React 19, saat unmount atau navigasi halaman ketika animasi/transisi pan
// masih berjalan, elemen DOM (_mapPane / _icon) dapat dilepas sebelum callback Leaflet
// selesai, memicu error: "Cannot read properties of undefined (reading '_leaflet_pos')".
if (typeof window !== "undefined" && L && L.DomUtil) {
  const origGetPosition = L.DomUtil.getPosition;
  L.DomUtil.getPosition = function (el: HTMLElement) {
    if (!el) {
      return new L.Point(0, 0);
    }
    try {
      return origGetPosition ? origGetPosition.call(L.DomUtil, el) : ((el as unknown as { _leaflet_pos?: L.Point })._leaflet_pos || new L.Point(0, 0));
    } catch {
      return new L.Point(0, 0);
    }
  };

  const origSetPosition = L.DomUtil.setPosition;
  L.DomUtil.setPosition = function (el: HTMLElement, point: L.Point) {
    if (!el) return;
    try {
      if (origSetPosition) {
        origSetPosition.call(L.DomUtil, el, point);
      } else {
        (el as unknown as { _leaflet_pos: L.Point })._leaflet_pos = point;
      }
    } catch {
      // ignore
    }
  };
}

export default L;
