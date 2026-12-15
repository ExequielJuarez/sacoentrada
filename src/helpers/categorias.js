// Categorías de eventos (la clave es la que se guarda en la base y va en la URL)
const LISTA = [
  { clave: "teatro", nombre: "Teatro" },
  { clave: "musical", nombre: "Musicales" },
  { clave: "comedia", nombre: "Stand-up y comedia" },
  { clave: "concierto", nombre: "Conciertos" },
  { clave: "danza", nombre: "Danza" },
  { clave: "infantil", nombre: "Infantiles" },
  { clave: "otros", nombre: "Otros" },
];
const CLAVES = LISTA.map((c) => c.clave);
const nombre = (clave) => (LISTA.find((c) => c.clave === clave) || {}).nombre || clave;

module.exports = { LISTA, CLAVES, valida: (c) => CLAVES.includes(c), nombre };
