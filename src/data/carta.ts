/**
 * Carta de partida del restaurante. Desde el primer cambio hecho en /panel/carta
 * manda la base de datos, y este archivo queda como respaldo si la base no responde.
 */
export const SECCIONES = [
  { id: 'entradas', nombre: 'Entradas', nota: '' },
  { id: 'fondos', nombre: 'Platos de fondo', corto: 'Fondos', nota: '' },
  { id: 'pizzas', nombre: 'Pizzas artesanales', corto: 'Pizzas', nota: '' },
  { id: 'sandwiches', nombre: 'Sándwiches', nota: 'Todos incluyen papas fritas.' },
] as const;

export type SeccionId = (typeof SECCIONES)[number]['id'];

/** hay: se ve normal. no-hay: se ve marcado «No disponible». oculto: no aparece en la carta. */
export const ESTADOS = { hay: 'Hay', 'no-hay': 'No hay', oculto: 'Ocultar' } as const;
export type Estado = keyof typeof ESTADOS;

export type Plato = {
  id: string;
  seccion: SeccionId;
  nombre: string;
  descripcion: string;
  /** Pesos chilenos. Sin precio, la carta dice «Consultar». */
  precio: number | null;
  estado: Estado;
};

const lista = (seccion: SeccionId, filas: [string, string, string, number | null, Estado?][]): Plato[] =>
  filas.map(([id, nombre, descripcion, precio, estado = 'hay']) => ({ id, seccion, nombre, descripcion, precio, estado }));

export const PLATOS_BASE: Plato[] = [
  ...lista('entradas', [
    ['empanaditas', 'Trilogía de empanaditas fritas', '6 unidades: 2 camarón-queso, 2 salame-queso y 2 queso.', 8500],
    ['pilpil-entrada', 'Camarones al pilpil', 'Camarones al ajo, aceite de cacho de cabra y vino blanco; versión picante o suave. Acompañados de pan amasado.', 9500],
    ['papas-cargadas', 'Papas cargadas Monchito', 'Papas fritas con pollo salteado, choclo, salame ahumado y queso gauda fundido. Salsa de ajo aparte.', 8500],
    ['bocaditos-merluza', 'Bocaditos de merluza', 'Trozos de merluza apanados y fritos, con salsa para acompañar y limón.', 8500],
    ['camarones-panko', 'Camarones crocantes en panko', '10 camarones apanados en panko, con salsa de ajo y limón.', null],
  ]),
  ...lista('fondos', [
    ['merluza-frita', 'Merluza frita tradicional', 'Filete de merluza frito, acompañado de papas fritas y ensalada fresca.', 12500],
    ['merluza-mantequilla', 'Merluza a la mantequilla', 'Merluza a la plancha con mantequilla, ajo, limón y perejil. A elección: arroz o papas doradas.', 13500],
    ['merluza-pobre', 'Merluza frita a lo pobre', 'Merluza frita, papas fritas, huevo frito y cebolla dorada.', 14500],
    ['pilpil-fondo', 'Camarones al pilpil', 'Camarones salteados con ajo, aceite de cacho de cabra, vino blanco y perejil. Picantes o suaves, con papas doradas.', 15500],
    ['carne-olla', 'Carne a la olla al vino tinto', 'Asiento de vacuno cocinado lentamente al vino tinto, con su jugo reducido. Acompañamiento: puré cremoso.', 16500],
    ['congrio-mantequilla', 'Congrio a la mantequilla', 'Congrio a la plancha con mantequilla, ajo, vino blanco y perejil. A elección: papas doradas o puré.', 17500],
    ['pollo-limon', 'Pechuga de pollo al limón con champiñones', 'Pollo a la plancha con champiñones, mantequilla, ajo y salsa suave de limón. A elección: arroz o papas doradas.', 14500],
    ['pollo-parmesana', 'Pollo crocante a la parmesana', 'Pechuga apanada con parmesano, frita y terminada al horno. Acompañada de papas fritas y ensalada.', 13500],
    ['noquis', 'Ñoquis salteados con champiñones', 'Ñoquis salteados en mantequilla con champiñones, crema y parmesano.', 13500],
    ['tortilla', 'Tortilla de huerta', 'Tortilla de papas, cebolla y verduras de temporada, con ensalada fresca y salsa de la casa.', 12000],
    // De la carta anterior: ocultos, se vuelven a mostrar con un toque en el panel.
    ['bistec-pobre', 'Bistec a lo pobre', '', 13000, 'oculto'],
    ['chuletas', 'Chuletas de cerdo', 'Con dos agregados a elección.', 12000, 'oculto'],
  ]),
  ...lista('pizzas', [
    ['pizza-4-quesos', '4 Quesos', 'Salsa de tomate, gauda, azul, camembert y philadelphia.', 12500],
    ['pizza-camarones', 'Camarones', 'Salsa de tomate, gauda, camarones, queso philadelphia y palmitos.', 14000],
    ['pizza-vegetariana', 'Vegetariana', 'Salsa de tomate, gauda, champiñón, palmito y choclo.', 12000],
    ['pizza-choclosa', 'Choclosa', 'Salsa de tomate, gauda, pollo, choclo y salame ahumado.', 12500],
    ['pizza-campera', 'Campera', 'Salsa de tomate, gauda, pollo salteado, choclo y cebolla caramelizada.', 12500],
    ['pizza-fresca', 'Fresca', 'Salsa de tomate, gauda, palmitos, philadelphia y ciboulette.', 12000],
    ['pizza-salame', 'Salame', 'Salsa de tomate, gauda y abundantes láminas de salame ahumado.', 12000],
    ['pizza-pepperoni', 'Pepperoni', 'Salsa de tomate, gauda y abundantes láminas de pepperoni.', 12000],
    ['pizza-carne', 'Carne', 'Salsa de tomate, gauda, carne de vacuno, cebolla morada y pimentón rojo.', 12500, 'oculto'],
  ]),
  ...lista('sandwiches', [
    ['burger-clasica', 'Burger Clásica', 'Cheddar, lechuga, cebolla morada, tomate y salsa.', 9500],
    ['burger-italiana', 'Burger Italiana', 'Cheddar, palta, tomate y salsa.', 9000],
    ['burger-monchito', 'Burger Monchito', 'Cheddar, dill, lechuga, cebolla frita y salsa.', 9000],
    ['burger-fungi', 'Burger Fungi', 'Cheddar, champiñón, dill, tomate y salsa.', 9500],
    ['burger-doble', 'Burger Doble', 'Doble carne, doble cheddar y salsa.', 9500],
  ]),
];

export const pesos = (n: number | null) =>
  n === null ? 'Consultar' : '$' + String(n).replace(/\B(?=(\d{3})+$)/g, '.');
