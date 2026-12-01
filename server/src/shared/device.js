// A short, human description of the customer's phone for the activity log ("iPhone · Safari").
// Helps support: "it doesn't work" is often one browser or an in-app browser (Instagram, Facebook).
export function deviceOf(req) {
  const ua = String(req.get?.('user-agent') || '');
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Unknown device';
  const browser = /Instagram/.test(ua) ? 'Instagram app' : /FBAN|FBAV/.test(ua) ? 'Facebook app' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /EdgA?\//.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari' : 'Other browser';
  return `${os} · ${browser}`;
}
