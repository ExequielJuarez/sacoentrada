// Fechas de las funciones, en la hora de Argentina.
const ZONA = "America/Argentina/Buenos_Aires";
const OFFSET = "-03:00";

const formato = (f, opciones) => new Date(f).toLocaleString("es-AR", { timeZone: ZONA, ...opciones });

// "sáb 20 dic"
const dia = (f) => { const t = formato(f, { weekday: "short", day: "numeric", month: "short" }).replace(",", "").replace(/\./g, ""); return t.charAt(0).toUpperCase() + t.slice(1); };
// "21:00"
const hora = (f) => formato(f, { hour: "2-digit", minute: "2-digit", hour12: false });
// "sábado 20 de diciembre de 2026, 21:00"
const larga = (f) => formato(f, { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
// Para el calendario de las tarjetas: { dia: "20", mes: "dic" }
const calendario = (f) => ({ dia: formato(f, { day: "numeric" }), mes: formato(f, { month: "short" }).replace(".", "") });

// Valor para <input type="datetime-local">: "2026-12-20T21:00"
function paraInput(f) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(f))
      .map((x) => [x.type, x.value])
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// "2026-12-20T21:00" (hora de Argentina) → Date, o null si no es válida
function desdeInput(v) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(v || ""))) return null;
  const f = new Date(`${v}:00${OFFSET}`);
  return Number.isNaN(f.getTime()) ? null : f;
}

module.exports = { dia, hora, larga, calendario, paraInput, desdeInput };
