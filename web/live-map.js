// In-app map and road routing (browser I/O only). Arrival time and reroute rules live in C++.
import L from 'leaflet';
const ROUTERS = {
  walking: ['https://routing.openstreetmap.de/routed-foot/route/v1/driving/'],
  vehicle: ['https://routing.openstreetmap.de/routed-car/route/v1/driving/', 'https://router.project-osrm.org/route/v1/driving/'],
};
// Free OpenStreetMap routers. They are meant for light demo use and never block SOS or Accept.
export async function fetchRoute(from, to, mode) {
  for (const base of ROUTERS[mode] || []) {
    const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 6000);
    try {
      const url = `${base}${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`;
      const data = await (await fetch(url, { signal: abort.signal })).json();
      const route = data.code === 'Ok' && data.routes?.[0];
      if (route) return { km: route.distance / 1000, minutes: route.duration / 60, coords: route.geometry.coordinates.map(([lon, lat]) => [lat, lon]) };
    } catch {} finally { clearTimeout(timer); }
  }
  return null;
}
const pin = (kind, label) => L.divIcon({ className: 'pin pin-' + kind, html: `<i></i><b>${label}</b>`, iconSize: [26, 26], iconAnchor: [13, 13] });
export function createMap(element) {
  const map = L.map(element, { zoomControl: true, attributionControl: true, scrollWheelZoom: false });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
  }).addTo(map);
  let sender, responder, road, straight, touched = false, framedKey = '';
  map.on('dragstart zoomstart', e => { if (e.originalEvent || e.type === 'dragstart') touched = true; });
  return {
    show({ to, from, coords, live }) {
      const target = [to.lat, to.lon];
      sender = sender ? sender.setLatLng(target) : L.marker(target, { icon: pin('sender', 'SOS'), keyboard: false }).addTo(map);
      if (from) {
        const here = [from.lat, from.lon];
        responder = responder ? responder.setLatLng(here) : L.marker(here, { icon: pin('responder', ''), keyboard: false }).addTo(map);
        responder.getElement()?.classList.toggle('is-live', !!live);
      } else if (responder) { responder.remove(); responder = null; }
      if (road) { road.remove(); road = null; }
      if (straight) { straight.remove(); straight = null; }
      if (from && coords?.length) road = L.polyline(coords, { color: '#25aae0', weight: 6, opacity: .9, lineCap: 'round' }).addTo(map);
      else if (from) straight = L.polyline([[from.lat, from.lon], target], { color: '#ff0505', weight: 3, dashArray: '6 8' }).addTo(map);
      // Frame once per new shape unless the viewer has moved the map themselves.
      const key = (from ? 'two' : 'one') + (coords?.length ? 'road' : '');
      if (!touched && key !== framedKey) {
        framedKey = key;
        const bounds = road ? road.getBounds() : from ? L.latLngBounds([target, [from.lat, from.lon]]) : null;
        if (bounds) map.fitBounds(bounds.pad(0.25), { maxZoom: 17 }); else map.setView(target, 16);
      }
      map.invalidateSize();
    },
    destroy() { map.remove(); },
  };
}
