// DATOS DE MUESTRA del piloto: no son la red real ni salen de la base.
// ponytail: en producción esto lo sirve la API pública de vecindario; acá es un objeto global para abrir por file://.
window.SINAPSIS_MUESTRA = {
  'julia-rossetti': {
    nombre: 'Julia Rossetti', aka: 'Látigx', tipo: 'ENTIDAD', subtipo: 'creadxr',
    resumen: 'Proyectos seleccionados', obras: 8, colaboradorxs: 3,
    vecinos: ['Carta a Salomé', 'Deambulatoria', 'Litoralennials', 'Nocturnas'],
  },
  'carta-a-salome': { nombre: 'Carta a Salomé', tipo: 'OBRA', subtipo: 'obra', resumen: '2026', obras: 0, colaboradorxs: 2, vecinos: ['Julia Rossetti'] },
  'deambulatoria': { nombre: 'Deambulatoria', tipo: 'OBRA', subtipo: 'obra', resumen: '2026', obras: 0, colaboradorxs: 1, vecinos: ['Julia Rossetti'] },
  'litoralennials': { nombre: 'Litoralennials', tipo: 'OBRA', subtipo: 'obra', resumen: '2025', obras: 0, colaboradorxs: 3, vecinos: ['Julia Rossetti'] },
  'suspiratorio': { nombre: 'Suspiratorio', tipo: 'OBRA', subtipo: 'obra', resumen: '2025', obras: 0, colaboradorxs: 1, vecinos: ['Julia Rossetti'] },
  'horizontes-paralelos': { nombre: 'Horizontes Paralelos', tipo: 'OBRA', subtipo: 'obra', resumen: '2025', obras: 0, colaboradorxs: 2, vecinos: ['Julia Rossetti'] },
  'las-fuerzas-del-suelo': { nombre: 'Las fuerzas del suelo / Manifestaciones', tipo: 'OBRA', subtipo: 'obra', resumen: '2024', obras: 0, colaboradorxs: 4, vecinos: ['Julia Rossetti'] },
  'anios-chinos': { nombre: 'Años Chinos', tipo: 'OBRA', subtipo: 'obra', resumen: '2023', obras: 0, colaboradorxs: 1, vecinos: ['Julia Rossetti'] },
  'nocturnas': { nombre: 'Nocturnas', tipo: 'OBRA', subtipo: 'obra', resumen: '2022', obras: 0, colaboradorxs: 1, vecinos: ['Julia Rossetti'] },
  'muestra-untref': { nombre: 'Obra en la UNTREF (muestra)', tipo: 'OBRA', subtipo: 'obra', resumen: 'El sitio de la UNTREF no está conectado; la marca la pone el sitio de Julia', obras: 0, colaboradorxs: 2, vecinos: ['Julia Rossetti'] },

  'abelardo-morell': {
    nombre: 'Abelardo Morell', tipo: 'ENTIDAD', subtipo: 'creadxr',
    resumen: 'Fotografía', obras: 6, colaboradorxs: 0,
    vecinos: ['Camera Obscura', 'Tent Camera', 'Books', 'Paper'],
  },
  'camera-obscura': { nombre: 'Camera Obscura', tipo: 'OBRA', subtipo: 'serie', resumen: 'Serie subida como una sola obra', obras: 0, colaboradorxs: 0, vecinos: ['Abelardo Morell'] },
  'tent-camera': { nombre: 'Tent Camera', tipo: 'OBRA', subtipo: 'serie', resumen: 'Serie subida como una sola obra', obras: 0, colaboradorxs: 0, vecinos: ['Abelardo Morell'] },
  'books': { nombre: 'Books', tipo: 'OBRA', subtipo: 'serie', resumen: 'Serie subida como una sola obra', obras: 0, colaboradorxs: 0, vecinos: ['Abelardo Morell'] },
  'paper': { nombre: 'Paper', tipo: 'OBRA', subtipo: 'serie', resumen: 'Serie subida como una sola obra', obras: 0, colaboradorxs: 0, vecinos: ['Abelardo Morell'] },
  'flowers': { nombre: 'Flowers', tipo: 'OBRA', subtipo: 'serie', resumen: 'Serie subida como una sola obra', obras: 0, colaboradorxs: 0, vecinos: ['Abelardo Morell'] },
  'cameras-in-a-room': { nombre: 'A Camera in a Room', tipo: 'OBRA', subtipo: 'serie', resumen: 'Serie subida como una sola obra', obras: 0, colaboradorxs: 0, vecinos: ['Abelardo Morell'] },
};
