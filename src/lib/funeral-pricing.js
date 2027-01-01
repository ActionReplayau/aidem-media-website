// Funeral booking prices. Used by the booking page (live estimate) AND the
// server form handler (functions/api/funeral-booking.js), so the price shown
// and the price emailed are always worked out the same way.
//
// All prices are in Australian dollars and include GST.
// To change a price, change it here only.

export const SERVICES = [
  { id: 'recorded-1', group: 'Recorded service', label: 'Single camera', price: 450 },
  { id: 'recorded-2', group: 'Recorded service', label: 'Two cameras', price: 650 },
  { id: 'recorded-3', group: 'Recorded service', label: 'Three cameras', price: 850 },
  { id: 'recorded-4', group: 'Recorded service', label: 'Four cameras', price: 1050 },
  { id: 'live-1', group: 'Live streaming', label: 'Single camera', price: 500 },
  { id: 'live-2', group: 'Live streaming', label: 'Two cameras', price: 700 },
  { id: 'live-3', group: 'Live streaming', label: 'Three cameras', price: 900 },
];

export const SECOND_LOCATION_PRICE = 200;
export const USB_PRICE = 20;
export const USB_MAX = 50;

export const DURATIONS = ['Up to 1 hour', '1 to 1.5 hours', '1.5 to 2 hours', '2 to 3 hours', 'More than 3 hours'];

export function money(n) {
  return '$' + n.toLocaleString('en-AU', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function moneyCents(n) {
  return '$' + n.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// selection: { service, secondLocation (bool), usbs (number), travel (bool) }
// Returns null if no valid service is chosen.
export function quote({ service, secondLocation, usbs, travel }) {
  const svc = SERVICES.find((s) => s.id === service);
  if (!svc) return null;
  const lines = [{ label: `${svc.group}, ${svc.label.toLowerCase()}`, amount: svc.price }];
  if (secondLocation) lines.push({ label: 'Second location', amount: SECOND_LOCATION_PRICE });
  const n = Math.max(0, Math.min(USB_MAX, Math.floor(Number(usbs) || 0)));
  if (n > 0) lines.push({ label: `USB keepsake copies (${n} × ${money(USB_PRICE)})`, amount: n * USB_PRICE });
  const total = lines.reduce((t, l) => t + l.amount, 0);
  return {
    service: svc,
    lines,
    total,
    gst: Math.round((total / 11) * 100) / 100,
    travelPending: !!travel,
  };
}

// Current date and time in Melbourne as "YYYY-MM-DDTHH:MM".
export function melbourneNow(now = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(now).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// Hours from now (Melbourne time) until the service starts. Negative = in the past.
export function hoursUntil(date, time, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return NaN;
  const a = Date.parse(`${melbourneNow(now)}:00Z`);
  const b = Date.parse(`${date}T${time}:00Z`);
  return (b - a) / 3600000;
}
