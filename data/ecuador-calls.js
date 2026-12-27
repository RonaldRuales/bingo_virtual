/**
 * Diccionario jocoso oficial del 1 al 90 (estilo tradicional Ecuador).
 * Totalmente editable, activable/desactivable, exportable e importable desde
 * Configuración → Diccionario Jocoso y Voz Ecuatoriana (CRUD completo).
 *
 * Nota institucional: en eventos escolares o familiares puedes editar o desactivar
 * cualquier frase picaresca en 1 clic sin modificar código.
 */
const RAW_ECUADOR_PHRASES = [
  [1, 'El solitario, el que no tiene pareja.'],
  [2, 'El patito feo pero simpático.'],
  [3, 'El que tiene y no es... ¡tres!'],
  [4, 'Las patas de la cama donde nadie duerme.'],
  [5, 'Por el... ¡brinco!'],
  [6, 'Media docena, ni uno más ni uno menos.'],
  [7, 'La muleta del cojo / El hacha.'],
  [8, 'El Chavo del Ocho / La señora bien gordita.'],
  [9, 'El que no se mueve... ¡nueve!'],
  [10, 'El palo y la pelota / La diez de la Tri.'],
  [11, 'Las canillas de cualquier jugador / Las patas de mi abuela.'],
  [12, 'La docena completa.'],
  [13, 'La mala suerte, ¡ni te cases ni te embarques!'],
  [14, 'El chuchaqui / El borracho del barrio.'],
  [15, 'La niña bonita, la quinceañera.'],
  [16, 'El anillo de compromiso.'],
  [17, 'La desgracia del que no marcó.'],
  [18, 'Ya es mayor de edad, ya puede sacar cédula.'],
  [19, 'San José, el que casi llega a veinte.'],
  [20, 'La fiesta completa... ¡veinte!'],
  [21, 'Veintiuno, como este no hay ninguno.'],
  [22, 'Los dos patitos... ¡cuac, cuac!'],
  [23, 'El melón bien maduro / La de Michael Jordan.'],
  [24, 'Nochebuena, ¡a comer pavo!'],
  [25, 'Navidad, ¡abra su regalo!'],
  [26, 'La misa de domingo.'],
  [27, 'El que no tiene quien le escriba... ¡veintisiete!'],
  [28, 'Día de los Inocentes, ¡no te dejes engañar!'],
  [29, 'San Pedro, el último de los veinte.'],
  [30, 'Treinta y no aparenta.'],
  [31, 'Fin de año, ¡a quemar el año viejo!'],
  [32, 'El billete, la plata... ¡treinta y dos!'],
  [33, 'La edad de Cristo, ¡amén!'],
  [34, 'Treinta y cuatro, el que no marca paga el pato.'],
  [35, 'Treinta y cinco, ¡pegue un brinco!'],
  [36, 'Tres docenas cabalitas.'],
  [37, 'Treinta y siete, el que se mete.'],
  [38, '¡El que no juega!... treinta y ocho.'],
  [39, 'Casi cuarenta, ¡ya huele a fiestas de Quito!'],
  [40, '¡Dos por guapo y dos por shunsho!... el cuarenta.'],
  [41, 'Cuarenta y uno, no queda ninguno.'],
  [42, 'La zapatilla... cuarenta y dos.'],
  [43, 'Cuarenta y tres, míralo al revés.'],
  [44, 'Las dos sillas para que te sientes a esperar.'],
  [45, 'Medio tiempo de fútbol, ¡a tomar agüita!'],
  [46, 'Cuarenta y seis, ¡ya lo veis!'],
  [47, 'El muerto que no habla... cuarenta y siete.'],
  [48, 'El borrego del barrio... ¡beee!'],
  [49, 'Casi medio siglo, ya le duelen las rodillas.'],
  [50, 'Medio siglo, ¡la media teja!'],
  [51, 'Cincuenta y uno, se quedó sin ninguno.'],
  [52, 'Cincuenta y dos, ¡ay mi Dios!'],
  [53, 'Cincuenta y tres, ¡otra vez!'],
  [54, 'La vaca lechera... cincuenta y cuatro.'],
  [55, '¡Los dos gringos!... cinco y cinco, cincuenta y cinco.'],
  [56, 'Cincuenta y seis, ¡no os canséis!'],
  [57, 'El jorobado... cincuenta y siete.'],
  [58, 'Cincuenta y ocho, ¡qué tremendo bizcocho!'],
  [59, 'Casi sesenta, ¡ya mismo se jubila!'],
  [60, 'La jubilación, ¡a cobrar el bono!'],
  [61, 'Sesenta y uno, aquí no gana ninguno.'],
  [62, 'Sesenta y dos, ¡vámonos los dos!'],
  [63, 'El casamiento... sesenta y tres.'],
  [64, 'Sesenta y cuatro, el garabato.'],
  [65, 'La tercera edad, ¡a hacer fila preferencial!'],
  [66, 'Las dos panzonas, las embarazadas.'],
  [67, 'Sesenta y siete, el que apriete.'],
  [68, 'Sesenta y ocho, ¡otro bizcocho!'],
  [69, 'Arriba y abajo, ¡patas arriba, patas abajo!'],
  [70, 'Setenta, ¡el que no corre, vuela!'],
  [71, 'Setenta y uno, ¡sigue sin salir ninguno!'],
  [72, 'Setenta y dos, ¡adiós, adiós!'],
  [73, 'Setenta y tres, te piso los pies.'],
  [74, 'Setenta y cuatro, el gato.'],
  [75, 'Tres cuartos de siglo, ¡el abuelito joven!'],
  [76, 'Setenta y seis, ¡no me piséis!'],
  [77, 'Las dos muletas juntas / El par de hachas.'],
  [78, 'Setenta y ocho, el más mocho.'],
  [79, 'Casi ochenta, ¡ya no aguanta ni un baile!'],
  [80, 'Ochenta, ¡el que no se sienta, revienta!'],
  [81, 'Ochenta y uno, no queda ninguno.'],
  [82, 'Ochenta y dos, ¡válgame Dios!'],
  [83, 'Ochenta y tres, míralo bien.'],
  [84, 'Ochenta y cuatro, ¡vámonos al cuarto!'],
  [85, 'Ochenta y cinco, ¡pega otro brinco!'],
  [86, 'Ochenta y seis, ¡ya veréis!'],
  [87, 'Ochenta y siete, el que se mete.'],
  [88, 'Las dos gordas / Los lentes de la abuela.'],
  [89, 'Casi noventa, ¡ya mismo se acaba!'],
  [90, '¡El abuelo, el viejo, el último y nos vamos!'],
];

export const DEFAULT_ECUADOR_CALLS = Object.freeze(
  RAW_ECUADOR_PHRASES.map(([number, phrase]) =>
    Object.freeze({
      number,
      phrase,
      enabled: true,
    })
  )
);

export function cloneDefaultEcuadorCalls() {
  return RAW_ECUADOR_PHRASES.map(([number, phrase]) => ({
    number,
    phrase,
    enabled: true,
  }));
}

export function getCallEntry(num, callsList = DEFAULT_ECUADOR_CALLS) {
  const n = Number(num);
  if (!Number.isInteger(n) || n < 1 || n > 90) return null;
  const list = Array.isArray(callsList) ? callsList : DEFAULT_ECUADOR_CALLS;
  return list.find((c) => Number(c.number) === n) || null;
}

export function getActiveCallPhrase(num, callsList = DEFAULT_ECUADOR_CALLS) {
  const entry = getCallEntry(num, callsList);
  if (!entry || entry.enabled === false || !String(entry.phrase || '').trim()) return '';
  return String(entry.phrase).trim();
}
